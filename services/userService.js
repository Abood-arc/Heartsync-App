import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { db } from '../src/services/firebase';

const USER_ID_KEY = 'heartsyncapp:userId';

let memoryUserId = null;

function getAsyncStorage() {
  try {
    // eslint-disable-next-line global-require
    const mod = require('@react-native-async-storage/async-storage');
    return mod?.default ?? mod;
  } catch {
    return null;
  }
}

function getLocalStorage() {
  try {
    if (typeof globalThis?.localStorage !== 'undefined') return globalThis.localStorage;
    return null;
  } catch {
    return null;
  }
}

export function generateUserId() {
  const prefix = Platform.OS === 'web' ? 'web' : 'mob';
  return `user_${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function ensureUserOnServer(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return;
  await setDoc(
    doc(db, 'users', uid),
    {
      id: uid,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function getUserId() {
  const AsyncStorage = getAsyncStorage();
  const localStorage = getLocalStorage();
  let savedId = memoryUserId;
  if (AsyncStorage) {
    try {
      savedId = (await AsyncStorage.getItem(USER_ID_KEY)) || null;
    } catch {
      // If AsyncStorage is present but broken (web/native mismatch), ignore and fall back.
      savedId = memoryUserId;
    }
  } else if (localStorage) {
    try {
      savedId = localStorage.getItem(USER_ID_KEY) || memoryUserId;
    } catch {
      savedId = memoryUserId;
    }
  }
  if (savedId) {
    // Do not block UI id assignment on network/firestore latency.
    ensureUserOnServer(savedId).catch(() => {});
    return savedId;
  }

  const newId = generateUserId();
  memoryUserId = newId;
  if (AsyncStorage) {
    try {
      await AsyncStorage.setItem(USER_ID_KEY, newId);
    } catch {
      // ignore
    }
  } else if (localStorage) {
    try {
      localStorage.setItem(USER_ID_KEY, newId);
    } catch {
      // ignore
    }
  }
  // Fire-and-forget server sync so `Your ID` appears instantly.
  ensureUserOnServer(newId).catch(() => {});
  return newId;
}

