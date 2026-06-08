import * as Notifications from 'expo-notifications';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Platform } from 'react-native';
import { db } from '../src/services/firebase';

export async function registerForPushAndSaveToken(userId) {
  const uid = String(userId || '').trim();
  if (!uid) throw new Error('registerForPushAndSaveToken: userId required');

  if (Platform.OS === 'web') return { ok: false, skipped: true, reason: 'web' };

  const perm = await Notifications.getPermissionsAsync();
  let status = perm.status;
  if (status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    status = req.status;
  }
  if (status !== 'granted') {
    return { ok: false, skipped: true, reason: 'permission_denied' };
  }

  // This returns the native device push token (FCM on Android).
  const token = await Notifications.getDevicePushTokenAsync();
  const pushToken = token?.data ? String(token.data) : null;
  if (!pushToken) throw new Error('Failed to get device push token');

  await setDoc(
    doc(db, 'users', uid),
    {
      fcmToken: pushToken,
      fcmTokenUpdatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  return { ok: true, token: pushToken };
}

