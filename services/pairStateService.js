import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../src/services/firebase';
import { clearPairedUserId } from './pairService';
import { getUserId } from './userService';
import { makeSessionId, sendSessionMessage } from './sessionService';

const USERS = 'users';
const SESSIONS = 'sessions';

export function subscribeToPairedUserId(userId, callback) {
  const uid = String(userId || '').trim();
  if (!uid) {
    callback(null);
    return () => {};
  }

  const ref = doc(db, USERS, uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const data = snap.data() || {};
      callback(data.pairedUserId || null);
    },
    (err) => {
      console.log('subscribeToPairedUserId error:', err?.message || err);
      callback(null);
    }
  );
}

export async function getPairedUserIdFromServer(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return null;
  const snap = await getDoc(doc(db, USERS, uid));
  if (!snap.exists()) return null;
  return snap.data()?.pairedUserId || null;
}

async function upsertPairedFields(userId, pairedWithId) {
  const uid = String(userId || '').trim();
  const other = String(pairedWithId || '').trim();
  const payload = { pairedUserId: other, pairedAt: serverTimestamp() };
  await updateDoc(doc(db, USERS, uid), payload).catch(async () => {
    const { setDoc } = await import('firebase/firestore');
    await setDoc(doc(db, USERS, uid), payload, { merge: true });
  });
}

async function deactivateSessionRecord(sessionId, endedBy, reason) {
  if (!sessionId) return;
  await updateDoc(doc(db, SESSIONS, sessionId), {
    active: false,
    endedAt: serverTimestamp(),
    endedBy: endedBy ? String(endedBy) : null,
    endedReason: reason || 'repaired',
  }).catch(() => {});
}

/**
 * End this user's previous exclusive pair (if any) before linking with `intendedPartner`.
 * Does not modify activeSessionId unless it still points at the old pair's session.
 */
export async function releasePriorExclusivePairForUser(userId, intendedPartner, { endedBy } = {}) {
  const uid = String(userId || '').trim();
  const next = String(intendedPartner || '').trim();
  if (!uid || !next) return;

  const meSnap = await getDoc(doc(db, USERS, uid));
  if (!meSnap.exists()) return;
  const oldOther = meSnap.data()?.pairedUserId || null;
  if (!oldOther) return;
  const old = String(oldOther).trim();
  if (old === next) return;

  const oldSessionId = makeSessionId(uid, old);
  const prevSession = meSnap.data()?.activeSessionId || null;
  const clearSessionOnMe = !prevSession || prevSession === oldSessionId;

  const myUpdates = {
    pairedUserId: null,
    unpairedAt: serverTimestamp(),
    unpairedReason: 'repaired',
  };
  if (clearSessionOnMe) myUpdates.activeSessionId = null;

  await updateDoc(doc(db, USERS, uid), myUpdates).catch(async () => {
    const { setDoc } = await import('firebase/firestore');
    await setDoc(doc(db, USERS, uid), myUpdates, { merge: true });
  });

  const partnerSnap = await getDoc(doc(db, USERS, old));
  if (partnerSnap.exists() && String(partnerSnap.data()?.pairedUserId || '').trim() === uid) {
    const prevOtherSession = partnerSnap.data()?.activeSessionId || null;
    const clearSessionOnOther = !prevOtherSession || prevOtherSession === oldSessionId;
    const otherUpdates = {
      pairedUserId: null,
      unpairedAt: serverTimestamp(),
      unpairedReason: 'partner_repaired',
    };
    if (clearSessionOnOther) otherUpdates.activeSessionId = null;
    await updateDoc(doc(db, USERS, old), otherUpdates).catch(async () => {
      const { setDoc } = await import('firebase/firestore');
      await setDoc(doc(db, USERS, old), otherUpdates, { merge: true });
    });
  }

  await deactivateSessionRecord(oldSessionId, endedBy || uid, 'repaired');
}

/** Clears any existing partners for both users so the link is strictly one-to-one. */
export async function prepareExclusivePairBeforeLink(userA, userB, { endedBy } = {}) {
  const a = String(userA || '').trim();
  const b = String(userB || '').trim();
  if (!a || !b || a === b) return;
  await releasePriorExclusivePairForUser(a, b, { endedBy });
  await releasePriorExclusivePairForUser(b, a, { endedBy });
}

/** Writes pairedUserId on both user docs only (call after sessions are correct). */
export async function commitPairedUsersOnServer(userA, userB) {
  const a = String(userA || '').trim();
  const b = String(userB || '').trim();
  if (!a || !b) throw new Error('commitPairedUsersOnServer: ids required');
  if (a === b) throw new Error('commitPairedUsersOnServer: cannot pair with yourself');
  await Promise.all([upsertPairedFields(a, b), upsertPairedFields(b, a)]);
}

export async function setPairedUsersOnServer(userA, userB) {
  const a = String(userA || '').trim();
  const b = String(userB || '').trim();
  if (!a || !b) throw new Error('setPairedUsersOnServer: ids required');
  if (a === b) throw new Error('setPairedUsersOnServer: cannot pair with yourself');

  await prepareExclusivePairBeforeLink(a, b, { endedBy: a });
  await commitPairedUsersOnServer(a, b);
}

async function findActiveChatDocIdByRoomId(roomId) {
  const qChats = query(collection(db, CHATS), where('roomId', '==', roomId), where('active', '==', true));
  const snap = await getDocs(qChats);
  if (snap.empty) return null;
  return snap.docs[0].id;
}

export async function disconnectFromPairedUser({ userId, reason = 'manual' } = {}) {
  const uid = String(userId || '').trim() || (await getUserId());
  if (!uid) throw new Error('disconnectFromPairedUser: userId required');

  const meSnap = await getDoc(doc(db, USERS, uid));
  const otherId = meSnap.exists() ? meSnap.data()?.pairedUserId || null : null;
  if (!otherId) {
    await clearPairedUserId(); // keep local state consistent
    return { ok: true, disconnected: false };
  }

  const other = String(otherId).trim();
  const sessionId = meSnap.exists() ? meSnap.data()?.activeSessionId || null : null;

  // Best-effort: clear both users' pairedUserId
  await Promise.all([
    updateDoc(doc(db, USERS, uid), {
      pairedUserId: null,
      activeSessionId: null,
      unpairedAt: serverTimestamp(),
      unpairedReason: reason,
    }).catch(
      () => {}
    ),
    updateDoc(doc(db, USERS, other), {
      pairedUserId: null,
      activeSessionId: null,
      unpairedAt: serverTimestamp(),
      unpairedReason: reason,
    }).catch(
      () => {}
    ),
    clearPairedUserId().catch(() => {}),
  ]);

  // Best-effort: deactivate active session (history still remains in messages)
  if (sessionId) {
    await updateDoc(doc(db, SESSIONS, sessionId), {
      active: false,
      endedAt: serverTimestamp(),
      endedBy: uid,
      endedReason: reason,
    }).catch(() => {});
  }

  // Best-effort: notify other user via session message
  if (sessionId) {
    await sendSessionMessage({
      sessionId,
      senderId: uid,
      text: 'Your partner disconnected.',
    }).catch(() => {});
  }

  return { ok: true, disconnected: true, otherUserId: other, sessionId };
}

