import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { sendPairRequest } from '../../services/pairFlowService';
import { getPairedUserIdFromServer } from '../../services/pairStateService';
import { getUserId } from '../../services/userService';
import { toFriendlyErrorMessage } from '../../services/friendlyError';

export default function ConnectScreen() {
  const router = useRouter();
  const [partnerId, setPartnerId] = useState('');
  const [loading, setLoading] = useState(false);

  const withTimeout = (promise, ms = 15000) => {
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        const err = new Error('Connection request timed out. Please check internet and try again.');
        err.code = 'unavailable';
        setTimeout(() => reject(err), ms);
      }),
    ]);
  };

  const handleConnect = async () => {
    const value = partnerId.replace(/\s/g, '').trim();
    if (!value) {
      Alert.alert('Missing Partner ID', 'Please enter your partner ID.');
      return;
    }

    try {
      setLoading(true);
      const me = await getUserId();
      const currentPair = await getPairedUserIdFromServer(me);
      if (currentPair && String(currentPair).trim() !== value) {
        const ok = await new Promise((resolve) => {
          Alert.alert(
            'Already paired',
            `You are paired with ${currentPair}. Pairing with ${value} will end that connection when they accept.`,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Send request', onPress: () => resolve(true) },
            ]
          );
        });
        if (!ok) {
          return;
        }
      }
      const res = await withTimeout(sendPairRequest(me, value));
      if (res?.skipped) {
        Alert.alert('Already pending', `A pending request already exists with: ${value}`);
      } else {
        const extra =
          res?.targetFound === false
            ? '\n\nNote: we could not verify this ID on server yet. Ask them to open the app first.'
            : '';
        Alert.alert('Request sent', `Pair request sent to: ${value}\n\nAsk them to open "Pair Requests" and accept.${extra}`);
      }
      router.back();
    } catch (e) {
      console.log('ConnectScreen handleConnect error:', e?.code, e?.message, e);
      Alert.alert('Could not connect', toFriendlyErrorMessage(e, 'Failed to connect.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.card}>
        <Text style={styles.title}>Connect Partner</Text>
        <Text style={styles.subtitle}>Enter your partner user ID to pair.</Text>

        <TextInput
          style={styles.input}
          value={partnerId}
          onChangeText={setPartnerId}
          placeholder="user_xxxx"
          autoCapitalize="none"
          autoCorrect={false}
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleConnect}
          disabled={loading}
          activeOpacity={0.85}
        >
          <Text style={styles.buttonText}>{loading ? 'Connecting...' : 'Connect'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
    padding: 16,
  },
  card: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#ECEFF3',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
    color: '#6B7280',
    marginBottom: 14,
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    color: '#111827',
  },
  button: {
    marginTop: 12,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#FF4B6E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
});

