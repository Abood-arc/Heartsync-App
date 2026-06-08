import { useEffect, useState } from 'react';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';
import { db } from '../src/services/firebase';

/**
 * Subscribe to incoming messages for a user in real-time.
 * Filters Firestore `messages` collection where `receiverId === uid`.
 *
 * @param {string|null|undefined} uid
 * @returns {Array<object>} messages
 */
export function useIncomingMessages(uid) {
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    if (!uid) {
      setMessages([]);
      return;
    }

    const q = query(
      collection(db, 'messages'),
      where('receiverId', '==', uid),
      orderBy('timestamp', 'asc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const next = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        setMessages(next);
      },
      (err) => {
        // MVP: keep UI from crashing; log for debugging.
        console.log('useIncomingMessages onSnapshot error:', err?.message || err);
      }
    );

    return () => unsubscribe();
  }, [uid]);

  return messages;
}

