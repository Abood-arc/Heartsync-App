import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  PanResponder,
  ActivityIndicator,
  Alert,
} from 'react-native';

import { getUserId } from '../../services/userService';
import { subscribeToUserActiveSessionId } from '../../services/sessionService';
import { sendDrawingSnapshotEvent } from '../../services/drawingEventService';
import { toFriendlyErrorMessage } from '../../services/friendlyError';

const tryLoadSkia = () => {
  try {
    // eslint-disable-next-line global-require
    return require('@shopify/react-native-skia');
  } catch {
    return null;
  }
};

const tryLoadViewShot = () => {
  try {
    // eslint-disable-next-line global-require
    return require('react-native-view-shot');
  } catch {
    return null;
  }
};

export default function DrawComposeScreen() {
  const [userId, setUserId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [sending, setSending] = useState(false);
  const [paths, setPaths] = useState([]);
  const [previewPath, setPreviewPath] = useState(null);

  const canvasWrapperRef = useRef(null);
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef([]);

  const skia = useMemo(() => tryLoadSkia(), []);
  const strokeWidth = 5;
  const strokeColor = '#111827';

  React.useEffect(() => {
    let unsub = () => {};
    let mounted = true;
    (async () => {
      const uid = await getUserId();
      if (!mounted) return;
      setUserId(uid || '');
      unsub = subscribeToUserActiveSessionId(uid, (sid) => setSessionId(sid || ''));
    })().catch(() => {});
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const createPathFromPoints = (Skia, points) => {
    if (!Skia || !points || points.length < 2) return null;
    const path = Skia.Path.Make();
    path.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) path.lineTo(points[i].x, points[i].y);
    return path;
  };

  const panResponder = useMemo(() => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,

      onPanResponderGrant: (evt) => {
        if (!skia?.Skia) return;
        isDrawingRef.current = true;
        const { locationX, locationY } = evt.nativeEvent;
        currentPointsRef.current = [{ x: locationX, y: locationY }];
        setPreviewPath(null);
      },
      onPanResponderMove: (evt) => {
        if (!skia?.Skia) return;
        if (!isDrawingRef.current) return;
        const { locationX, locationY } = evt.nativeEvent;
        currentPointsRef.current = [...currentPointsRef.current, { x: locationX, y: locationY }];
        const path = createPathFromPoints(skia.Skia, currentPointsRef.current);
        if (path) setPreviewPath(path);
      },
      onPanResponderRelease: () => {
        if (!skia?.Skia) return;
        if (!isDrawingRef.current) return;
        isDrawingRef.current = false;
        const finalPath = createPathFromPoints(skia.Skia, currentPointsRef.current);
        currentPointsRef.current = [];
        setPreviewPath(null);
        if (!finalPath) return;
        setPaths((prev) => [...prev, { id: String(Date.now()), path: finalPath }]);
      },
      onPanResponderTerminate: () => {
        isDrawingRef.current = false;
        currentPointsRef.current = [];
        setPreviewPath(null);
      },
    });
  }, [skia]);

  const handleClear = () => {
    currentPointsRef.current = [];
    isDrawingRef.current = false;
    setPaths([]);
    setPreviewPath(null);
  };

  const handleSend = async () => {
    if (!userId || !sessionId) {
      Alert.alert('Not connected', 'You must be in an active session to send a drawing.');
      return;
    }
    if (sending) return;
    if (!paths.length) return;

    const viewShot = tryLoadViewShot();
    const captureRef = viewShot?.captureRef;
    if (!captureRef) {
      Alert.alert('Missing dependency', '`react-native-view-shot` is required to export the drawing image.');
      return;
    }

    try {
      setSending(true);
      const base64 = await captureRef(canvasWrapperRef, {
        format: 'png',
        quality: 1,
        result: 'base64',
      });
      const base64Clean = typeof base64 === 'string' && base64.includes(',') ? base64.split(',')[1] : base64;
      await sendDrawingSnapshotEvent({ sessionId, senderId: userId, base64Png: base64Clean });
      Alert.alert('Sent', 'Your drawing was sent.');
      handleClear();
    } catch (e) {
      Alert.alert('Error', toFriendlyErrorMessage(e, 'Failed to send drawing.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Draw</Text>
      <Text style={styles.subtitle}>Draw and send as a snapshot</Text>

      <View style={styles.canvasFrame} ref={canvasWrapperRef} {...panResponder.panHandlers}>
        {skia?.Canvas && skia?.Path && skia?.Skia ? (
          <skia.Canvas style={styles.canvas}>
            {paths
              .filter((p) => p?.path)
              .map((p) => (
                <skia.Path
                  key={p.id}
                  path={p.path}
                  color={strokeColor}
                  style="stroke"
                  strokeWidth={strokeWidth}
                  strokeJoin="round"
                  strokeCap="round"
                />
              ))}
            {previewPath ? (
              <skia.Path
                path={previewPath}
                color={strokeColor}
                style="stroke"
                strokeWidth={strokeWidth}
                strokeJoin="round"
                strokeCap="round"
              />
            ) : null}
          </skia.Canvas>
        ) : (
          <View style={styles.fallback}>
            <Text style={styles.fallbackText}>Skia not available.</Text>
          </View>
        )}
      </View>

      <View style={styles.controls}>
        <TouchableOpacity style={[styles.btn, styles.clearBtn]} onPress={handleClear} disabled={sending}>
          <Text style={styles.btnText}>Clear</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, styles.sendBtn, (!userId || !sessionId || sending) && { opacity: 0.7 }]}
          onPress={handleSend}
          disabled={!userId || !sessionId || sending}
        >
          {sending ? <ActivityIndicator color="#fff" /> : <Text style={[styles.btnText, { color: '#fff' }]}>Send</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    padding: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    marginBottom: 2,
  },
  subtitle: {
    color: '#6B7280',
    marginBottom: 12,
  },
  canvasFrame: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  canvas: { flex: 1 },
  controls: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  btn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearBtn: { backgroundColor: '#E5E7EB' },
  sendBtn: { backgroundColor: '#FF4B6E' },
  btnText: { color: '#111827', fontWeight: '700' },
  fallback: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  fallbackText: { color: '#6B7280', textAlign: 'center' },
});

