import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';

import { doc, getDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import {
  decrementDrawingCountForReceiver,
  deleteDrawingEvent,
  markDrawingEventSeen,
} from '../../services/drawingEventService';
import { getUserId } from '../../services/userService';
import { toFriendlyErrorMessage } from '../../services/friendlyError';

export default function DrawingViewerScreen() {
  const params = useLocalSearchParams();
  const eventId = String(params?.eventId || '').trim();

  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState(null);

  const didMarkSeenRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!eventId) throw new Error('Missing eventId');
      const snap = await getDoc(doc(db, 'drawingEvents', eventId));
      if (!mounted) return;
      if (!snap.exists()) throw new Error('Drawing not found (maybe already deleted).');
      setEvent({ id: snap.id, ...snap.data() });
      setLoading(false);
    })().catch((e) => {
      if (!mounted) return;
      setLoading(false);
      Alert.alert('Error', toFriendlyErrorMessage(e, 'Failed to load drawing.'));
    });

    return () => {
      mounted = false;
    };
  }, [eventId]);

  useEffect(() => {
    if (!event?.id) return;
    if (didMarkSeenRef.current) return;
    didMarkSeenRef.current = true;

    (async () => {
      try {
        const uid = await getUserId();
        await markDrawingEventSeen({ eventId: event.id });
        await decrementDrawingCountForReceiver({ sessionId: event.sessionId, receiverId: uid });
      } catch {
        // ignore
      }
    })();
  }, [event]);

  // Delete when user leaves the screen (after it has been seen)
  useEffect(() => {
    return () => {
      if (!event?.id) return;
      if (!didMarkSeenRef.current) return;
      deleteDrawingEvent({ eventId: event.id }).catch(() => {});
    };
  }, [event]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Text style={styles.title}>Drawing</Text>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      ) : !event?.imageUrl ? (
        <View style={styles.center}>
          <Text style={styles.empty}>No image.</Text>
        </View>
      ) : (
        <View style={styles.imageWrap}>
          <Image source={{ uri: event.imageUrl }} style={styles.image} resizeMode="contain" />
          <Text style={styles.meta}>From: {event.senderId}</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA', padding: 16 },
  title: { fontSize: 22, fontWeight: '800', color: '#111827', marginBottom: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { color: '#6B7280' },
  imageWrap: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#ECEFF3' },
  image: { flex: 1, width: '100%' },
  meta: { marginTop: 10, color: '#6B7280' },
});

