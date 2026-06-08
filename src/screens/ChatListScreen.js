import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getUserId } from '../../services/userService';
import { disconnectFromPairedUser, subscribeToPairedUserId } from '../../services/pairStateService';
import { subscribeToUserSessions } from '../../services/sessionService';
import { registerForPushAndSaveToken } from '../../services/pushTokenService';
import { startLatestDrawingWidgetSync } from '../../services/widgetUpdateService';

export default function ChatListScreen() {
  const router = useRouter();
  const [sessions, setSessions] = useState([]);
  const [sessionsListReady, setSessionsListReady] = useState(false);
  const [userId, setUserId] = useState('');
  const [pairedUserId, setPairedUserId] = useState(null);
  const prevPairedRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    let stopWidgetSync = () => {};
    (async () => {
      const uid = await getUserId();
      if (mounted) setUserId(uid);

      // Best-effort: register push token (FCM on Android) and save to Firestore.
      await registerForPushAndSaveToken(uid).catch(() => {});

      // Best-effort: keep Android widget updated with newest unseen drawing.
      stopWidgetSync = startLatestDrawingWidgetSync({ userId: uid });
    })();

    return () => {
      mounted = false;
      stopWidgetSync();
    };
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      let mounted = true;
      let unsubscribe = () => {};
      let unsubscribeSessions = () => {};
      (async () => {
        setSessionsListReady(false);
        const uid = await getUserId();
        if (!mounted) return;
        unsubscribe = subscribeToPairedUserId(uid, (nextPaired) => {
          setPairedUserId(nextPaired);
          const prev = prevPairedRef.current;
          prevPairedRef.current = nextPaired;
          if (prev && !nextPaired) {
            Alert.alert('Disconnected', 'Your partner disconnected.');
          }
        });

        unsubscribeSessions = subscribeToUserSessions(uid, (items) => {
          if (!mounted) return;
          setSessions(items || []);
          setSessionsListReady(true);
        });
      })();
      return () => {
        mounted = false;
        unsubscribe();
        unsubscribeSessions();
      };
    }, [])
  );

  const handleDisconnect = () => {
    if (!pairedUserId) return;
    Alert.alert('Disconnect?', 'Are you sure you want to disconnect? You can pair with someone else afterwards.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: async () => {
          try {
            await disconnectFromPairedUser({ userId });
          } catch (e) {
            Alert.alert('Error', e?.message || 'Failed to disconnect.');
          }
        },
      },
    ]);
  };

  const handleOpenChat = (session) => {
    const otherId = (session?.users || []).find((u) => u && u !== userId) || '';
    router.push({
      pathname: '/chat',
      params: { sessionId: session?.id, userId: otherId, userName: otherId },
    });
  };

  const getInitials = (name) => {
    const parts = String(name).trim().split(' ');
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
  };

  const renderItem = ({ item }) => (
    <TouchableOpacity style={styles.row} onPress={() => handleOpenChat(item)} activeOpacity={0.8}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {getInitials((item?.users || []).find((u) => u && u !== userId) || '?')}
        </Text>
      </View>
      <View style={styles.textContainer}>
        <Text style={styles.name}>{(item?.users || []).find((u) => u && u !== userId) || 'Unknown'}</Text>
        <Text style={styles.subtitle}>
          {item?.active ? 'Active session' : 'Past session'} • {item?.lastMessage ? String(item.lastMessage) : 'No messages yet'}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Text style={styles.title}>HeartSync Chats</Text>
      <Text style={styles.userIdText}>Your ID: {userId || '...'}</Text>
      {pairedUserId ? (
        <View style={styles.connectedRow}>
          <Text style={styles.connectedText}>Connected to: {pairedUserId}</Text>
          <TouchableOpacity style={styles.disconnectBtn} onPress={handleDisconnect} activeOpacity={0.85}>
            <Text style={styles.disconnectBtnText}>Disconnect</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.connectBtn} onPress={() => router.push('/connect')} activeOpacity={0.85}>
          <Text style={styles.connectBtnText}>Connect</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity style={[styles.connectBtn, { backgroundColor: '#2563EB' }]} onPress={() => router.push('/pair-requests')} activeOpacity={0.85}>
        <Text style={styles.connectBtnText}>Pair Requests</Text>
      </TouchableOpacity>
      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Text style={styles.emptyChats}>
            {!sessionsListReady
              ? 'Loading chats…'
              : pairedUserId
                ? 'No session found yet. Ask your partner to accept the request.'
                : 'No sessions yet. Tap Connect to pair.'}
          </Text>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    paddingHorizontal: 16,
    paddingTop: 8,
    marginBottom: 12,
    color: '#111827',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 110,
    paddingTop: 8,
  },
  emptyChats: {
    paddingHorizontal: 16,
    paddingTop: 18,
    color: '#6B7280',
    textAlign: 'center',
  },
  userIdText: {
    paddingHorizontal: 16,
    color: '#6B7280',
    fontSize: 13,
    marginBottom: 6,
  },
  connectedText: {
    color: '#059669',
    fontSize: 13,
    fontWeight: '600',
  },
  connectedRow: {
    marginHorizontal: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  disconnectBtn: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disconnectBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  connectBtn: {
    marginHorizontal: 16,
    marginBottom: 8,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111827',
  },
  connectBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 14,
    backgroundColor: '#DCE7FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#3F51B5',
    fontWeight: '700',
    fontSize: 16,
  },
  textContainer: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  subtitle: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 3,
  },
  separator: {
    height: 1,
    backgroundColor: '#ECEFF3',
    marginLeft: 64,
  },
});

