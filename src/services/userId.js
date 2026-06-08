import { useEffect, useState } from 'react';

const STORAGE_KEY = 'heartsyncapp:userId';

// Optional dependencies:
// - `@react-native-async-storage/async-storage`
// - `uuid`
//
// This hook is written to still work in dev even if those packages are not installed,
// but if you want real persistence you should install AsyncStorage.
const getAsyncStorage = () => {
  try {
    const mod = require('@react-native-async-storage/async-storage');
    return mod?.default ?? mod;
  } catch {
    return null;
  }
};

const getUuidV4 = () => {
  try {
    // uuid v4 generator
    const mod = require('uuid');
    return mod?.v4 ?? null;
  } catch {
    return null;
  }
};

let memoryUserId = null;

async function readStoredUserId() {
  const AsyncStorage = getAsyncStorage();
  if (!AsyncStorage) return memoryUserId;

  const existing = await AsyncStorage.getItem(STORAGE_KEY);
  return existing || null;
}

async function writeStoredUserId(uid) {
  const AsyncStorage = getAsyncStorage();
  memoryUserId = uid;
  if (!AsyncStorage) return;
  await AsyncStorage.setItem(STORAGE_KEY, uid);
}

function generateUserId() {
  const uuidv4 = getUuidV4();
  if (uuidv4) return uuidv4();

  // Fallback for environments without `uuid` installed.
  if (globalThis?.crypto?.randomUUID) return globalThis.crypto.randomUUID();

  return `user_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

async function getOrCreateUserId() {
  const existing = await readStoredUserId();
  if (existing) return existing;

  const uid = generateUserId();
  await writeStoredUserId(uid);
  return uid;
}

/**
 * Returns the persistent HeartSync user id.
 * - On first launch it generates a new UID and stores it.
 * - On future launches it loads the stored UID.
 *
 * Usage:
 *   const userId = useUserId();
 */
export function useUserId() {
  const [userId, setUserId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const uid = await getOrCreateUserId();
      if (!cancelled) setUserId(uid);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return userId;
}

/**
 * Non-hook helper (useful for service calls outside React components).
 */
export async function getUserId() {
  return await getOrCreateUserId();
}

