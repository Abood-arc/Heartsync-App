import { addDoc, collection } from 'firebase/firestore';
import { db } from '../src/services/firebase';

/**
 * Sends a drawing message by writing a doc to Firestore.
 *
 * Message structure:
 * {
 *   senderId,
 *   receiverId,
 *   type: 'drawing',
 *   imageUrl,
 *   timestamp
 * }
 */
export async function sendDrawingMessage(imageUrl, senderId, receiverId) {
  if (!imageUrl) throw new Error('sendDrawingMessage: imageUrl is required');
  if (!senderId) throw new Error('sendDrawingMessage: senderId is required');
  if (!receiverId) throw new Error('sendDrawingMessage: receiverId is required');

  const payload = {
    senderId,
    receiverId,
    type: 'drawing',
    imageUrl,
    timestamp: Date.now(),
  };

  // Create a new doc in `messages` collection.
  const docRef = await addDoc(collection(db, 'messages'), payload);
  return docRef; // resolves only after success
}

