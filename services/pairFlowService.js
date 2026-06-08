import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../src/services/firebase';
import { getRoomId } from './chatService';
import { commitPairedUsersOnServer, prepareExclusivePairBeforeLink } from './pairStateService';
import { setPairedUserId } from './pairService';
import { ensureUserOnServer } from './userService';
import { activateSessionForUsers } from './sessionService';

// Collection names
const PAIR_REQUESTS = 'pairRequests';
const CHATS = 'chats';
const USERS = 'users';

export async function sendPairRequest(fromId, toId) {
  const a = String(fromId || '').trim();
  const b = String(toId || '').trim();
  if (!a || !b) throw new Error('sendPairRequest: fromId and toId are required');
  if (a === b) throw new Error('sendPairRequest: cannot pair with yourself');

  // Fire-and-forget: never block request creation on profile sync.
  ensureUserOnServer(a).catch(() => {});
  const targetFound = null;

  // Write request directly to avoid connect-time hangs on reads/index/rules.
  await addDoc(collection(db, PAIR_REQUESTS), {
    fromId: a,
    toId: b,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  return { ok: true, skipped: false, targetFound };
}

export function subscribeToIncomingPairRequests(userId, callback) {
  if (!userId) {
    callback([]);
    return () => {};
  }
  // Single-field equality only — avoids composite index requirement for (toId + status).
  // Filter `pending` in memory so Pair Requests works even before indexes are deployed.
  const q = query(collection(db, PAIR_REQUESTS), where('toId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((row) => String(row?.status || '') === 'pending');
      callback(items);
    },
    (err) => {
      console.log('subscribeToIncomingPairRequests error:', err?.code, err?.message || err);
      callback([]);
    }
  );
}

async function findExistingActiveChat(userA, userB) {
  const roomId = getRoomId(userA, userB);
  const qChats = query(collection(db, CHATS), where('roomId', '==', roomId), where('active', '==', true));
  const snap = await getDocs(qChats);
  if (!snap.empty) {
    const docRef = snap.docs[0];
    return { id: docRef.id, ...docRef.data() };
  }
  return null;
}

export async function respondToPairRequest(requestId, accept) {
  if (!requestId) throw new Error('respondToPairRequest: requestId is required');

  const reqRef = doc(db, PAIR_REQUESTS, requestId);
  // We can't fetch inside updateDoc easily without read; do a client read via getDocs with id filter workaround
  // Simpler: rely on onSnapshot consumer providing the fields, but here we keep logic server-side enough:
  // For safety, attempt a lightweight get by querying (status pending) with id equality
  // However Firestore doesn't query by id easily; in practice UI should pass fromId,toId alongside.
  // To keep this self-contained, just set status; chat creation should be called with params variant:
  await updateDoc(reqRef, {
    status: accept ? 'accepted' : 'rejected',
    respondedAt: serverTimestamp(),
  });
  return { ok: true };
}

// Accept request with details, then create chat and user chat refs atomically (best-effort client-side)
async function rejectOtherPendingPairRequestsForReceiver(receiverId, acceptedFromId) {
  const rid = String(receiverId || '').trim();
  const from = String(acceptedFromId || '').trim();
  if (!rid || !from) return;
  const q = query(collection(db, PAIR_REQUESTS), where('toId', '==', rid));
  const snap = await getDocs(q);
  await Promise.all(
    snap.docs.map(async (d) => {
      const row = d.data() || {};
      if (String(row.status || '') !== 'pending') return;
      if (String(row.fromId || '').trim() === from) return;
      await updateDoc(d.ref, {
        status: 'rejected',
        respondedAt: serverTimestamp(),
        rejectReason: 'accepted_other',
      }).catch(() => {});
    })
  );
}

export async function acceptPairRequestAndCreateChat({ requestId, fromId, toId }) {
  const a = String(fromId || '').trim();
  const b = String(toId || '').trim();
  if (!a || !b) throw new Error('acceptPairRequestAndCreateChat: ids required');

  // One-to-one: clear any previous partners (and their mirrored pairing) before new session.
  await prepareExclusivePairBeforeLink(a, b, { endedBy: b });

  // PRD model: activate a single "session" (and end any previous active sessions)
  await activateSessionForUsers({ userA: a, userB: b, activatedBy: b }).catch(() => {});

  // Only one active chat per user pair
  const existing = await findExistingActiveChat(a, b);
  let chatId = existing?.id;
  const roomId = getRoomId(a, b);

  if (!existing) {
    // Create chat
    const chatRef = doc(collection(db, CHATS));
    chatId = chatRef.id;
    await setDoc(chatRef, {
      roomId,
      participants: [a, b].sort(),
      createdAt: serverTimestamp(),
      active: true,
    });
  }

  // Upsert per-user chat lists
  const userAChatRef = doc(db, USERS, a, 'chats', chatId);
  const userBChatRef = doc(db, USERS, b, 'chats', chatId);
  await Promise.all([
    setDoc(userAChatRef, {
      chatId,
      roomId,
      participantId: b,
      updatedAt: serverTimestamp(),
    }),
    setDoc(userBChatRef, {
      chatId,
      roomId,
      participantId: a,
      updatedAt: serverTimestamp(),
    }),
  ]);

  await commitPairedUsersOnServer(a, b);

  // Also set local paired user id for MVP screens that still read AsyncStorage
  // (This runs on the accepting device; the other device should rely on server subscription.)
  // On the acceptor device (toId), the paired user is fromId.
  await setPairedUserId(a).catch(() => {});

  await rejectOtherPendingPairRequestsForReceiver(b, a).catch(() => {});

  if (requestId) {
    await updateDoc(doc(db, PAIR_REQUESTS, requestId), {
      status: 'accepted',
      respondedAt: serverTimestamp(),
      chatId,
    });
  }

  return { ok: true, chatId, roomId };
}

export function subscribeToUserChats(userId, callback) {
  if (!userId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, USERS, userId, 'chats'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(items);
    },
    (err) => {
      console.log('subscribeToUserChats error:', err?.message || err);
      callback([]);
    }
  );
}

