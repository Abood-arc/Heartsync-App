import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getApp } from 'firebase/app';
import { signInAnonymously } from 'firebase/auth';
import { getDownloadURL, ref as storageRef, uploadString } from 'firebase/storage';
import { Platform } from 'react-native';
import { auth, db, storage } from '../src/services/firebase';

const DRAWING_EVENTS = 'drawingEvents';
const SESSIONS = 'sessions';

export function subscribeToUnseenDrawingCount({ userId, callback }) {
  const uid = String(userId || '').trim();
  if (!uid) {
    callback(0);
    return () => {};
  }

  const q = query(collection(db, DRAWING_EVENTS), where('receiverId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const n = snap.docs.filter((d) => d.data()?.seen === false).length;
      callback(n);
    },
    (err) => {
      console.log('subscribeToUnseenDrawingCount error:', err?.message || err);
      callback(0);
    }
  );
}

function createdAtMs(data) {
  const v = data?.createdAt;
  if (v == null) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v === 'number') return v;
  if (typeof v?.seconds === 'number') return v.seconds * 1000;
  return 0;
}

export function subscribeToUnseenDrawings({ userId, callback, max = 25 }) {
  const uid = String(userId || '').trim();
  if (!uid) {
    callback([]);
    return () => {};
  }

  const q = query(collection(db, DRAWING_EVENTS), where('receiverId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((row) => row.seen === false)
        .sort((a, b) => createdAtMs(b) - createdAtMs(a))
        .slice(0, max);
      callback(items);
    },
    (err) => {
      console.log('subscribeToUnseenDrawings error:', err?.message || err);
      callback([]);
    }
  );
}

export async function markDrawingEventSeen({ eventId } = {}) {
  const id = String(eventId || '').trim();
  if (!id) throw new Error('markDrawingEventSeen: eventId required');
  await updateDoc(doc(db, DRAWING_EVENTS, id), { seen: true, seenAt: serverTimestamp() });
}

export async function deleteDrawingEvent({ eventId } = {}) {
  const id = String(eventId || '').trim();
  if (!id) throw new Error('deleteDrawingEvent: eventId required');
  const { deleteDoc } = await import('firebase/firestore');
  await deleteDoc(doc(db, DRAWING_EVENTS, id));
}

function base64ToUint8Array(b64) {
  const raw = String(b64 || '').replace(/\s/g, '');
  if (typeof globalThis.atob !== 'function') {
    throw new Error('base64 decode is not available in this environment');
  }
  const binary = globalThis.atob(raw);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Firebase JS Storage uses multipart Blob uploads; React Native's Blob cannot mix
 * strings + Uint8Array ("Creating blobs from ArrayBuffer... are not supported").
 * Use the REST media upload with a raw byte body instead.
 */
async function uploadPngBytesNativeStorage(filePath, bytes) {
  const bucket = getApp().options?.storageBucket;
  if (!bucket) throw new Error('Firebase storageBucket is not configured');

  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }
  const idToken = await auth.currentUser.getIdToken();

  const nameParam = encodeURIComponent(filePath);
  const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?name=${nameParam}&uploadType=media`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'image/png',
    },
    body: bytes,
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Storage upload failed (${res.status}): ${text.slice(0, 200)}`);
  }

  let meta;
  try {
    meta = JSON.parse(text);
  } catch {
    throw new Error('Storage upload: invalid JSON response');
  }

  const token =
    typeof meta.downloadTokens === 'string' && meta.downloadTokens.length > 0
      ? meta.downloadTokens.split(',')[0].trim()
      : '';

  if (token) {
    const pathEnc = encodeURIComponent(filePath);
    return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o/${pathEnc}?alt=media&token=${encodeURIComponent(token)}`;
  }

  const imgRef = storageRef(storage, filePath);
  return getDownloadURL(imgRef);
}

async function getOtherUserIdFromSession({ sessionId, me }) {
  const sid = String(sessionId || '').trim();
  const uid = String(me || '').trim();
  if (!sid || !uid) return null;
  const snap = await getDoc(doc(db, SESSIONS, sid));
  if (!snap.exists()) return null;
  const users = snap.data()?.users || [];
  const other = users.find((u) => u && u !== uid) || null;
  return other ? String(other) : null;
}

export async function sendDrawingSnapshotEvent({
  sessionId,
  senderId,
  base64Png,
} = {}) {
  const sid = String(sessionId || '').trim();
  const sender = String(senderId || '').trim();
  const base64 = String(base64Png || '').trim();
  if (!sid) throw new Error('sendDrawingSnapshotEvent: sessionId required');
  if (!sender) throw new Error('sendDrawingSnapshotEvent: senderId required');
  if (!base64) throw new Error('sendDrawingSnapshotEvent: base64Png required');

  const receiverId = await getOtherUserIdFromSession({ sessionId: sid, me: sender });
  if (!receiverId) throw new Error('sendDrawingSnapshotEvent: receiverId not found (no paired user?)');

  const filePath = `drawingEvents/${sid}/${receiverId}/${Date.now()}_${sender}.png`;
  const imgRef = storageRef(storage, filePath);

  let imageUrl;
  if (Platform.OS === 'web') {
    await uploadString(imgRef, base64, 'base64');
    imageUrl = await getDownloadURL(imgRef);
  } else {
    const bytes = base64ToUint8Array(base64);
    imageUrl = await uploadPngBytesNativeStorage(filePath, bytes);
  }

  // Create event
  const created = await addDoc(collection(db, DRAWING_EVENTS), {
    sessionId: sid,
    senderId: sender,
    receiverId,
    imageUrl,
    seen: false,
    createdAt: serverTimestamp(),
  });

  // Update session preview + receiver count (best-effort, read-modify-write)
  try {
    const sessionSnap = await getDoc(doc(db, SESSIONS, sid));
    const current = sessionSnap.exists() ? sessionSnap.data()?.drawingCount || {} : {};
    const nextCount = Number(current?.[receiverId] || 0) + 1;
    await updateDoc(doc(db, SESSIONS, sid), {
      latestDrawingUrl: imageUrl,
      latestDrawingAt: serverTimestamp(),
      [`drawingCount.${receiverId}`]: nextCount,
    }).catch(() => {});
  } catch {
    // ignore
  }

  return { ok: true, eventId: created.id, receiverId, imageUrl };
}

export async function decrementDrawingCountForReceiver({ sessionId, receiverId } = {}) {
  const sid = String(sessionId || '').trim();
  const rid = String(receiverId || '').trim();
  if (!sid || !rid) return;
  try {
    const sessionSnap = await getDoc(doc(db, SESSIONS, sid));
    const current = sessionSnap.exists() ? sessionSnap.data()?.drawingCount || {} : {};
    const nextCount = Math.max(0, Number(current?.[rid] || 0) - 1);
    await updateDoc(doc(db, SESSIONS, sid), { [`drawingCount.${rid}`]: nextCount }).catch(() => {});
  } catch {
    // ignore
  }
}

