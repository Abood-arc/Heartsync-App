import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../src/services/firebase';

export function getRoomId(userIdA, userIdB) {
  if (!userIdA || !userIdB) return '';
  return [String(userIdA), String(userIdB)].sort().join('_');
}

// New API (room-based):
// sendMessage(roomId, { text, senderId })
//
// Backward compatibility:
// sendMessage(senderId, receiverId, content, type='text')
export async function sendMessage(arg1, arg2, arg3, arg4 = 'text') {
  // Room-based text message
  if (typeof arg2 === 'object' && arg2 !== null && !arg3) {
    const roomId = arg1;
    const message = arg2;
    if (!roomId) throw new Error('sendMessage: roomId is required');
    if (!message?.senderId) throw new Error('sendMessage: senderId is required');
    if (!message?.text || !String(message.text).trim()) {
      throw new Error('sendMessage: text is required');
    }

    return addDoc(collection(db, 'messages'), {
      roomId,
      text: String(message.text).trim(),
      senderId: String(message.senderId),
      timestamp: serverTimestamp(),
      type: 'text',
    });
  }

  // Legacy mode for existing drawing flow
  const senderId = arg1;
  const receiverId = arg2;
  const content = arg3;
  const type = arg4;

  if (!senderId) throw new Error('sendMessage: senderId is required');
  if (!receiverId) throw new Error('sendMessage: receiverId is required');
  if (!content || (typeof content === 'string' && !content.trim())) {
    throw new Error('sendMessage: content is required');
  }

  const payload =
    type === 'drawing'
      ? {
          senderId,
          receiverId,
          roomId: getRoomId(senderId, receiverId),
          type: 'drawing',
          imageUrl: content,
          timestamp: serverTimestamp(),
        }
      : {
          senderId,
          receiverId,
          roomId: getRoomId(senderId, receiverId),
          type: 'text',
          text: String(content).trim(),
          timestamp: serverTimestamp(),
        };

  return addDoc(collection(db, 'messages'), payload);
}

export function subscribeToMessages(roomId, callback) {
  if (!roomId) {
    callback([]);
    return () => {};
  }

  const q = query(
    collection(db, 'messages'),
    where('roomId', '==', roomId),
    orderBy('timestamp', 'asc')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const messages = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      callback(messages);
    },
    (error) => {
      console.log('subscribeToMessages error:', error?.message || error);
      callback([]);
    }
  );
}

