import React, { useEffect, useRef, useState } from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getUserId } from '../../services/userService';
import { subscribeToPairedUserId } from '../../services/pairStateService';
import { subscribeToUnseenDrawingCount } from '../../services/drawingEventService';

export default function FloatingHeartButton({ bottomOffset }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [count, setCount] = useState(0);
  const [pairedUserId, setPairedUserId] = useState(null);
  const pairedRef = useRef(null);

  const handlePress = () => {
    router.push(count > 0 ? '/draw-inbox' : '/draw');
  };

  useEffect(() => {
    let unsubPair = () => {};
    let unsubDraw = () => {};
    let mounted = true;
    (async () => {
      const uid = await getUserId();
      if (!mounted) return;
      unsubPair = subscribeToPairedUserId(uid, (next) => {
        pairedRef.current = next || null;
        setPairedUserId(pairedRef.current);
        if (!pairedRef.current) setCount(0);
      });
      unsubDraw = subscribeToUnseenDrawingCount({
        userId: uid,
        callback: (n) => {
          if (!pairedRef.current) {
            setCount(0);
            return;
          }
          setCount(n);
        },
      });
    })().catch(() => {});

    return () => {
      mounted = false;
      unsubPair();
      unsubDraw();
    };
  }, []);

  if (!pairedUserId) {
    return null;
  }

  return (
    <TouchableOpacity
      style={[
        styles.button,
        { bottom: bottomOffset ?? insets.bottom + 16 },
        count > 0 ? styles.buttonActive : styles.buttonIdle,
      ]}
      onPress={handlePress}
      activeOpacity={0.9}
    >
      <Text style={styles.icon}>❤</Text>
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? '99+' : String(count)}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: 16,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  buttonIdle: {
    backgroundColor: '#9CA3AF', // grey when no drawings
  },
  buttonActive: {
    backgroundColor: '#FF4B6E', // red when unseen drawings exist
  },
  icon: {
    fontSize: 24,
    color: '#fff',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 11,
  },
});

