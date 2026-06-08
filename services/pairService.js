const PAIRED_USER_ID_KEY = 'heartsyncapp:pairedUserId';

let memoryPairedUserId = null;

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

export async function getPairedUserId() {
  const AsyncStorage = getAsyncStorage();
  const localStorage = getLocalStorage();
  let value = memoryPairedUserId;
  if (AsyncStorage) {
    try {
      value = (await AsyncStorage.getItem(PAIRED_USER_ID_KEY)) || null;
    } catch {
      value = memoryPairedUserId;
    }
  } else if (localStorage) {
    try {
      value = localStorage.getItem(PAIRED_USER_ID_KEY) || memoryPairedUserId;
    } catch {
      value = memoryPairedUserId;
    }
  }
  return value || null;
}

// MVP: only one active pairing is supported.
// Saving a new partner ID replaces the previous one.
export async function setPairedUserId(pairedUserId) {
  const next = String(pairedUserId || '').trim();
  if (!next) throw new Error('setPairedUserId: pairedUserId is required');
  memoryPairedUserId = next;
  const AsyncStorage = getAsyncStorage();
  const localStorage = getLocalStorage();
  if (AsyncStorage) {
    try {
      await AsyncStorage.setItem(PAIRED_USER_ID_KEY, next);
    } catch {
      // ignore
    }
  } else if (localStorage) {
    try {
      localStorage.setItem(PAIRED_USER_ID_KEY, next);
    } catch {
      // ignore
    }
  }
  return next;
}

export async function clearPairedUserId() {
  memoryPairedUserId = null;
  const AsyncStorage = getAsyncStorage();
  const localStorage = getLocalStorage();
  if (AsyncStorage) {
    try {
      await AsyncStorage.removeItem(PAIRED_USER_ID_KEY);
    } catch {
      // ignore
    }
  } else if (localStorage) {
    try {
      localStorage.removeItem(PAIRED_USER_ID_KEY);
    } catch {
      // ignore
    }
  }
}

export async function clearPair() {
  memoryPairedUserId = null;
  const AsyncStorage = getAsyncStorage();
  const localStorage = getLocalStorage();
  if (AsyncStorage) {
    try {
      await AsyncStorage.removeItem(PAIRED_USER_ID_KEY);
    } catch {
      // ignore
    }
  } else if (localStorage) {
    try {
      localStorage.removeItem(PAIRED_USER_ID_KEY);
    } catch {
      // ignore
    }
  }
}
