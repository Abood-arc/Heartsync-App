// Basic Firebase setup for HeartSync chat app.
// Replace the config below with your real Firebase project config.
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: 'AIzaSyBUEiAfM-_cXtRIkexw3DC01qQZqdCNjA0',
  authDomain: 'heartsync-768d5.firebaseapp.com',
  projectId: 'heartsync-768d5',
  storageBucket: 'heartsync-768d5.firebasestorage.app',
  messagingSenderId: '983234188135',
  appId: '1:983234188135:web:a85bc496834cd6871295c2',
  measurementId: 'G-CGDWNL5WGY',
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// In dev/hot-reload, initializeAuth can throw if called twice for same app.
const auth =
  Platform.OS === 'web'
    ? getAuth(app)
    : (() => {
        try {
          return initializeAuth(app, {
            persistence: getReactNativePersistence(ReactNativeAsyncStorage),
          });
        } catch {
          return getAuth(app);
        }
      })();
const db =
  Platform.OS === 'web'
    ? (() => {
        try {
          // Long polling is more reliable on restrictive networks/proxies.
          return initializeFirestore(app, {
            experimentalForceLongPolling: true,
            useFetchStreams: false,
          });
        } catch {
          return getFirestore(app);
        }
      })()
    : getFirestore(app);
const storage = getStorage(app);

export { auth, db, storage };

