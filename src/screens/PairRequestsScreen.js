import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { getUserId } from '../../services/userService';
import {
  subscribeToIncomingPairRequests,
  acceptPairRequestAndCreateChat,
  respondToPairRequest,
} from '../../services/pairFlowService';
import { toFriendlyErrorMessage } from '../../services/friendlyError';

export default function PairRequestsScreen() {
  const router = useRouter();
  const [uid, setUid] = useState('');
  const [requests, setRequests] = useState([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const u = await getUserId();
      if (!mounted) return;
      setUid(u);
      const unsub = subscribeToIncomingPairRequests(u, setRequests);
      // store in closure for cleanup
      cleanup = unsub;
    })();
    let cleanup = () => {};
    return () => {
      mounted = false;
      cleanup();
    };
  }, []);

  const handleAccept = async (req) => {
    try {
      await acceptPairRequestAndCreateChat({
        requestId: req.id,
        fromId: req.fromId,
        toId: req.toId,
      });
      Alert.alert('Paired', 'Chat created successfully.');
      router.back();
    } catch (e) {
      Alert.alert('Error', toFriendlyErrorMessage(e, 'Failed to accept request.'));
    }
  };

  const handleReject = async (req) => {
    try {
      await respondToPairRequest(req.id, false);
    } catch (e) {
      Alert.alert('Error', toFriendlyErrorMessage(e, 'Failed to reject request.'));
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <Text style={styles.title}>Pair Requests</Text>
      {requests.length === 0 ? (
        <Text style={styles.empty}>No pending requests</Text>
      ) : (
        requests.map((r) => (
          <View key={r.id} style={styles.card}>
            <Text style={styles.label}>From: {r.fromId}</Text>
            <View style={styles.row}>
              <TouchableOpacity style={[styles.btn, styles.accept]} onPress={() => handleAccept(r)}>
                <Text style={styles.btnText}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.reject]} onPress={() => handleReject(r)}>
                <Text style={styles.btnText}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
    padding: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 12,
  },
  empty: {
    color: '#6B7280',
    marginTop: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#ECEFF3',
    marginBottom: 10,
  },
  label: {
    fontSize: 14,
    color: '#111827',
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accept: {
    backgroundColor: '#10B981',
  },
  reject: {
    backgroundColor: '#EF4444',
  },
  btnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});

