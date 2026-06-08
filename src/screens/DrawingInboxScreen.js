import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { getUserId } from '../../services/userService';
import { subscribeToUnseenDrawings } from '../../services/drawingEventService';

export default function DrawingInboxScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState('');
  const [items, setItems] = useState([]);

  useEffect(() => {
    let unsub = () => {};
    let mounted = true;
    (async () => {
      const uid = await getUserId();
      if (!mounted) return;
      setUserId(uid || '');
      unsub = subscribeToUnseenDrawings({
        userId: uid,
        callback: setItems,
        max: 50,
      });
    })().catch(() => {});

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const openItem = (event) => {
    router.push({
      pathname: '/drawing-viewer',
      params: { eventId: event.id, sessionId: event.sessionId },
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Text style={styles.title}>Drawings</Text>
      <Text style={styles.subtitle}>Unseen drawings: {items.length}</Text>

      <FlatList
        data={items}
        keyExtractor={(it) => it.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => openItem(item)} activeOpacity={0.85}>
            <Text style={styles.cardTitle}>From: {item.senderId}</Text>
            <Text style={styles.cardSub}>Tap to view</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No new drawings.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA', padding: 16 },
  title: { fontSize: 22, fontWeight: '800', color: '#111827' },
  subtitle: { marginTop: 6, color: '#6B7280', marginBottom: 12 },
  list: { paddingBottom: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ECEFF3',
    marginBottom: 10,
  },
  cardTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  cardSub: { marginTop: 6, color: '#6B7280' },
  empty: { paddingTop: 24, alignItems: 'center' },
  emptyText: { color: '#6B7280' },
});

