import { useEffect, useState } from 'react';

const FIXED_PAIRED_UID_FOR_MVP = 'paired_user_demo_uid';
const STORAGE_KEY_PREFIX = 'heartsyncapp:pairing:';

// AsyncStorage optional at runtime:
// Install `@react-native-async-storage/async-storage` for real persistence.
let memoryPairing = {};
function getAsyncStorage() {
  try {
    // CJS interop for React Native bundlers
    // eslint-disable-next-line global-require
    const mod = require('@react-native-async-storage/async-storage');
    return mod?.default ?? mod;
  } catch {
    return null;
  }
}

function getStorageKey(uid) {
  return `${STORAGE_KEY_PREFIX}${uid}`;
}

// MVP-only: return a fixed paired UID for testing.
// Later you can replace this with a server-side lookup or pairing algorithm.
function getPairedUidForMvp(/* uid */) {
  return FIXED_PAIRED_UID_FOR_MVP;
}

async function readPairedUidFromStorage(uid) {
  const AsyncStorage = getAsyncStorage();
  if (!AsyncStorage) return memoryPairing[uid] || null;

  const key = getStorageKey(uid);
  const value = await AsyncStorage.getItem(key);
  return value || null;
}

async function writePairedUidToStorage(uid, pairedUid) {
  memoryPairing[uid] = pairedUid;

  const AsyncStorage = getAsyncStorage();
  if (!AsyncStorage) return;

  const key = getStorageKey(uid);
  await AsyncStorage.setItem(key, pairedUid);
}

export function usePairing(uid) {
  const [pairedUid, setPairedUid] = useState(null);

  useEffect(() => {
    if (!uid) return;

    let cancelled = false;

    (async () => {
      // 1) Try stored pairing first.
      const existing = await readPairedUidFromStorage(uid);
      if (existing) {
        if (!cancelled) setPairedUid(existing);
        return;
      }

      // 2) MVP fallback: fixed paired UID.
      const nextPairedUid = getPairedUidForMvp(uid);
      await writePairedUidToStorage(uid, nextPairedUid);

      if (!cancelled) setPairedUid(nextPairedUid);
    })();

    return () => {
      cancelled = true;
    };
  }, [uid]);

  return pairedUid;
}

// Non-hook helper (useful when pairing outside components).
export async function getPairedUid(uid) {
  if (!uid) return null;
  const existing = await readPairedUidFromStorage(uid);
  if (existing) return existing;

  const nextPairedUid = getPairedUidForMvp(uid);
  await writePairedUidToStorage(uid, nextPairedUid);
  return nextPairedUid;
}

