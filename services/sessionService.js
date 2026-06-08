import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
    writeBatch,
} from 'firebase/firestore';
import { db } from '../src/services/firebase';

const USERS = 'users';
const SESSIONS = 'sessions';

export function makeSessionId(userA, userB) {
  const a = String(userA || '').trim();
  const b = String(userB || '').trim();
  if (!a || !b) return '';
  return [a, b].sort().join('_');
}

export async function getUserActiveSessionId(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return null;
  const snap = await getDoc(doc(db, USERS, uid));
  if (!snap.exists()) return null;
  return snap.data()?.activeSessionId || null;
}

export function subscribeToUserActiveSessionId(userId, callback) {
  const uid = String(userId || '').trim();
  if (!uid) {
    callback(null);
    return () => {};
  }

  return onSnapshot(
    doc(db, USERS, uid),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      callback(snap.data()?.activeSessionId || null);
    },
    (err) => {
      console.log('subscribeToUserActiveSessionId error:', err?.message || err);
      callback(null);
    }
  );
}

async function deactivateSession(sessionId, endedBy) {
  if (!sessionId) return;
  await updateDoc(doc(db, SESSIONS, sessionId), {
    active: false,
    endedAt: serverTimestamp(),
    endedBy: endedBy ? String(endedBy) : null,
  }).catch(() => {});
}

export async function activateSessionForUsers({ userA, userB, activatedBy } = {}) {
  const a = String(userA || '').trim();
  const b = String(userB || '').trim();
  if (!a || !b) throw new Error('activateSessionForUsers: ids required');
  if (a === b) throw new Error('activateSessionForUsers: cannot create session with self');

  const sessionId = makeSessionId(a, b);
  const sessionRef = doc(db, SESSIONS, sessionId);

  const [aSnap, bSnap] = await Promise.all([getDoc(doc(db, USERS, a)), getDoc(doc(db, USERS, b))]);
  const prevA = aSnap.exists() ? aSnap.data()?.activeSessionId || null : null;
  const prevB = bSnap.exists() ? bSnap.data()?.activeSessionId || null : null;

  // End any previous active session(s) (history stays)
  await Promise.all([deactivateSession(prevA, activatedBy || a), deactivateSession(prevB, activatedBy || a)]);

  const batch = writeBatch(db);

  batch.set(
    sessionRef,
    {
      id: sessionId,
      users: [a, b].sort(),
      active: true,
      createdAt: serverTimestamp(),
      activatedAt: serverTimestamp(),
      lastMessage: 'Session started',
      lastMessageAt: serverTimestamp(),
    },
    { merge: true }
  );

  batch.set(
    doc(db, USERS, a),
    {
      id: a,
      activeSessionId: sessionId,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );

  batch.set(
    doc(db, USERS, b),
    {
      id: b,
      activeSessionId: sessionId,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();
  return { ok: true, sessionId, prevA, prevB };
}

function firestoreTimeMs(value) {
  if (value == null) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value === 'number') return value;
  if (typeof value?.seconds === 'number') return value.seconds * 1000;
  return 0;
}

export function subscribeToUserSessions(userId, callback) {
  const uid = String(userId || '').trim();
  if (!uid) {
    callback([]);
    return () => {};
  }

  // Single constraint only — no composite index (users + lastMessageAt) required.
  const q = query(collection(db, SESSIONS), where('users', 'array-contains', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      items.sort((a, b) => firestoreTimeMs(b.lastMessageAt) - firestoreTimeMs(a.lastMessageAt));
      callback(items);
    },
    (err) => {
      console.log('subscribeToUserSessions error:', err?.message || err);
      callback([]);
    }
  );
}

export function subscribeToSessionMessages(sessionId, callback) {
  const sid = String(sessionId || '').trim();
  if (!sid) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, SESSIONS, sid, 'messages'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => {
      console.log('subscribeToSessionMessages error:', err?.message || err);
      callback([]);
    }
  );
}

export function subscribeToSessionStrokes(sessionId, callback) {
  const sid = String(sessionId || '').trim();
  if (!sid) {
    callback([]);
    return () => {};
  }

  const q = query(collection(db, SESSIONS, sid, 'strokes'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => {
      console.log('subscribeToSessionStrokes error:', err?.message || err);
      callback([]);
    }
  );
}

export async function upsertStrokePoints({
  sessionId,
  strokeId,
  senderId,
  color,
  strokeWidth,
  points,
} = {}) {
  const sid = String(sessionId || '').trim();
  const sidStroke = String(strokeId || '').trim();
  const sender = String(senderId || '').trim();
  if (!sid) throw new Error('upsertStrokePoints: sessionId required');
  if (!sidStroke) throw new Error('upsertStrokePoints: strokeId required');
  if (!sender) throw new Error('upsertStrokePoints: senderId required');
  if (!Array.isArray(points) || points.length < 1) throw new Error('upsertStrokePoints: points required');

  const ref = doc(db, SESSIONS, sid, 'strokes', sidStroke);
  await setDoc(
    ref,
    {
      senderId: sender,
      color: color || '#111827',
      strokeWidth: strokeWidth || 5,
      points,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function deleteStrokesBySender({ sessionId, senderId } = {}) {
  const sid = String(sessionId || '').trim();
  const sender = String(senderId || '').trim();
  if (!sid) throw new Error('deleteStrokesBySender: sessionId required');
  if (!sender) throw new Error('deleteStrokesBySender: senderId required');

  const q = query(collection(db, SESSIONS, sid, 'strokes'), where('senderId', '==', sender));
  const snap = await getDocs(q);

  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

export async function sendSessionMessage({ sessionId, text, senderId } = {}) {
  const sid = String(sessionId || '').trim();
  const sender = String(senderId || '').trim();
  const body = String(text || '').trim();
  if (!sid) throw new Error('sendSessionMessage: sessionId required');
  if (!sender) throw new Error('sendSessionMessage: senderId required');
  if (!body) throw new Error('sendSessionMessage: text required');

  await addDoc(collection(db, SESSIONS, sid, 'messages'), {
    text: body,
    senderId: sender,
    createdAt: serverTimestamp(),
    type: 'text',
  });

  await updateDoc(doc(db, SESSIONS, sid), {
    lastMessage: body,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch(() => {});
}

export async function getLatestSessionMessage(sessionId) {
  const sid = String(sessionId || '').trim();
  if (!sid) return null;
  const q = query(collection(db, SESSIONS, sid, 'messages'), orderBy('createdAt', 'desc'), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() };
}

