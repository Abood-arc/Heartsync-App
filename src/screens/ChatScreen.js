import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import FloatingHeartButton from '../components/FloatingHeartButton';
import { getUserId } from '../../services/userService';
import { disconnectFromPairedUser, subscribeToPairedUserId } from '../../services/pairStateService';
import { subscribeToSessionMessages, sendSessionMessage } from '../../services/sessionService';
import { toFriendlyErrorMessage } from '../../services/friendlyError';

export default function ChatScreen() {
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const heartBottomOffset = Math.max(insets.bottom, 10) + 68;
  const userName = params?.userName || 'Friend';
  const sessionId = String(params?.sessionId || '').trim();
  const [currentUserId, setCurrentUserId] = useState('');
  const [pairedUserId, setPairedUserId] = useState('');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const prevPairedRef = useRef('');

  const canChat = Boolean(sessionId && currentUserId);

  useEffect(() => {
    let mounted = true;
    let cleanup = () => {};
    (async () => {
      const uid = await getUserId();
      if (!mounted) return;
      setCurrentUserId(uid || '');
      const unsub = subscribeToPairedUserId(uid, (nextPaired) => {
        const next = nextPaired || '';
        setPairedUserId(next);
        const prev = prevPairedRef.current;
        prevPairedRef.current = next;
        if (prev && !next) {
          Alert.alert('Disconnected', 'Your partner disconnected.');
        }
      });
      cleanup = unsub;
    })();
    return () => {
      mounted = false;
      cleanup();
    };
  }, []);

  useEffect(() => {
    if (!sessionId) return () => {};
    const unsubscribe = subscribeToSessionMessages(sessionId, (nextMessages) => {
      setMessages(nextMessages);
    });
    return unsubscribe;
  }, [sessionId]);

  const handleSend = async () => {
    if (!text.trim()) return;
    if (!canChat) return;
    try {
      await sendSessionMessage({ sessionId, text: text.trim(), senderId: currentUserId });
      setText('');
    } catch (e) {
      Alert.alert('Error', toFriendlyErrorMessage(e, 'Failed to send message.'));
    }
  };

  const handleDisconnect = () => {
    if (!currentUserId || !pairedUserId) return;
    Alert.alert('Disconnect?', 'Are you sure you want to disconnect? You can pair with someone else afterwards.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: async () => {
          try {
            await disconnectFromPairedUser({ userId: currentUserId });
          } catch (e) {
            Alert.alert('Error', e?.message || 'Failed to disconnect.');
          }
        },
      },
    ]);
  };

  const formatTime = (ts) => {
    if (!ts) return '';
    const value =
      typeof ts?.toDate === 'function'
        ? ts.toDate()
        : typeof ts === 'number'
          ? new Date(ts)
          : ts instanceof Date
            ? ts
            : null;
    if (!value) return '';
    const date = value;
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const renderItem = ({ item }) => (
    <View
      style={[
        styles.messageBubble,
        item.senderId === currentUserId ? styles.messageMe : styles.messageOther,
      ]}
    >
      <Text style={styles.messageText}>{item.text || ''}</Text>
      <Text style={styles.timestamp}>{formatTime(item.createdAt || item.timestamp)}</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={styles.headerTitle}>{userName}</Text>
              <Text style={styles.headerSubtitle}>{pairedUserId ? 'connected' : 'not connected'}</Text>
            </View>
            {pairedUserId ? (
              <TouchableOpacity style={styles.headerDisconnectBtn} onPress={handleDisconnect} activeOpacity={0.85}>
                <Text style={styles.headerDisconnectText}>Disconnect</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <FlatList
          style={styles.list}
          contentContainerStyle={styles.listContent}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<Text style={styles.emptyText}>Start conversation</Text>}
        />

        <View style={[styles.inputRow, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder="Type a message..."
            placeholderTextColor="#9CA3AF"
            editable={canChat}
          />
          <TouchableOpacity style={[styles.sendButton, !canChat && { opacity: 0.5 }]} onPress={handleSend} activeOpacity={0.85} disabled={!canChat}>
            <Text style={styles.sendText}>Send</Text>
          </TouchableOpacity>
        </View>

        <FloatingHeartButton bottomOffset={heartBottomOffset} />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  header: {
    paddingTop: 6,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderColor: '#ECEFF3',
    backgroundColor: '#FFFFFF',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  headerDisconnectBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerDisconnectText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#111827',
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 13,
    color: '#10B981',
    textTransform: 'lowercase',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 110,
    flexGrow: 1,
  },
  emptyText: {
    marginTop: 20,
    textAlign: 'center',
    color: '#6B7280',
    fontSize: 14,
  },
  messageBubble: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    marginVertical: 5,
    maxWidth: '78%',
  },
  messageMe: {
    alignSelf: 'flex-end',
    backgroundColor: '#DCF8C6',
    borderBottomRightRadius: 6,
  },
  messageOther: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 6,
  },
  messageText: {
    fontSize: 15,
    color: '#111827',
    lineHeight: 20,
  },
  timestamp: {
    marginTop: 4,
    fontSize: 11,
    color: '#6B7280',
    alignSelf: 'flex-end',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#ECEFF3',
    backgroundColor: '#FFFFFF',
  },
  input: {
    flex: 1,
    minHeight: 42,
    borderRadius: 21,
    paddingHorizontal: 14,
    backgroundColor: '#F3F4F6',
    marginRight: 8,
    color: '#111827',
  },
  sendButton: {
    backgroundColor: '#FF4B6E',
    borderRadius: 21,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});

