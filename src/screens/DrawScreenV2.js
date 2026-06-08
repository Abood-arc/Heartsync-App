import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  deleteStrokesBySender,
  getUserActiveSessionId,
  sendSessionMessage,
  subscribeToSessionStrokes,
  subscribeToUserActiveSessionId,
  upsertStrokePoints,
} from '../../services/sessionService';

// Optional: these packages are expected for the full drawing experience.
const tryLoadSkia = () => {
  try {
    // @shopify/react-native-skia
    // eslint-disable-next-line global-require
    return require('@shopify/react-native-skia');
  } catch {
    return null;
  }
};

export default function DrawScreenV2() {
  const [userId, setUserId] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [strokes, setStrokes] = useState([]);
  const [paths, setPaths] = useState([]);
  const [previewPath, setPreviewPath] = useState(null);
  const [sendingSummary, setSendingSummary] = useState(false);

  const [skiaReady, setSkiaReady] = useState(false);

  const canvasWrapperRef = useRef(null);
  const isDrawingRef = useRef(false);
  const currentStrokeIdRef = useRef(null);
  const currentPointsRef = useRef([]);
  const lastWriteAtRef = useRef(0);

  const skia = useMemo(() => tryLoadSkia(), []);

  useEffect(() => {
    if (skia?.Skia) setSkiaReady(true);
  }, [skia]);

  useEffect(() => {
    let mounted = true;
    let unsubscribeActiveSession = () => {};
    (async () => {
      const uid = await getUserId();
      if (!mounted) return;
      setUserId(uid || '');

      // Prefer real-time updates for activeSessionId.
      unsubscribeActiveSession = subscribeToUserActiveSessionId(uid, async (nextSessionId) => {
        const sid = nextSessionId || '';
        setSessionId(sid);
      });
    })().catch((e) => {
      console.log('DrawScreenV2 user init error:', e);
      Alert.alert('Error', 'Failed to load your user ID.');
    });

    return () => {
      mounted = false;
      unsubscribeActiveSession();
    };
  }, []);

  useEffect(() => {
    let unsubscribeStrokes = () => {};
    if (!sessionId) {
      setStrokes([]);
      setPaths([]);
      setPreviewPath(null);
      return () => {};
    }

    unsubscribeStrokes = subscribeToSessionStrokes(sessionId, (items) => {
      setStrokes(items || []);
    });

    return () => {
      unsubscribeStrokes();
    };
  }, [sessionId]);

  const strokeWidth = 5;
  const strokeColor = '#111827'; // near-black

  const createPathFromPoints = (Skia, points) => {
    if (!Skia || !points || points.length < 2) return null;
    const path = Skia.Path.Make();
    path.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      path.lineTo(points[i].x, points[i].y);
    }
    return path;
  };

  useEffect(() => {
    if (!skia?.Skia) return;
    const next = [];
    for (const stroke of strokes) {
      const path = createPathFromPoints(skia.Skia, stroke?.points || []);
      if (!path) continue;
      next.push({ id: stroke.id, path });
    }
    setPaths(next);
  }, [strokes, skia]);

  const canDraw = Boolean(sessionId && userId && skia?.Skia);

  const panResponder = useMemo(() => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,

      onPanResponderGrant: (evt) => {
        if (!skia?.Skia) return;
        if (!sessionId) {
          Alert.alert('Not connected', 'Accept a pairing first so drawing can sync.');
          return;
        }

        isDrawingRef.current = true;
        const { locationX, locationY } = evt.nativeEvent;
        const strokeId = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
        currentStrokeIdRef.current = strokeId;
        currentPointsRef.current = [{ x: locationX, y: locationY }];
        lastWriteAtRef.current = 0;

        setPreviewPath(createPathFromPoints(skia.Skia, currentPointsRef.current));

        // Create stroke doc immediately so other device sees it.
        upsertStrokePoints({
          sessionId,
          strokeId,
          senderId: userId,
          color: strokeColor,
          strokeWidth,
          points: currentPointsRef.current,
        }).catch(() => {});
      },

      onPanResponderMove: (evt) => {
        if (!skia?.Skia) return;
        if (!isDrawingRef.current) return;
        if (!sessionId) return;

        const { locationX, locationY } = evt.nativeEvent;
        currentPointsRef.current = [...currentPointsRef.current, { x: locationX, y: locationY }];

        // Immediate local preview.
        const path = createPathFromPoints(skia.Skia, currentPointsRef.current);
        if (path) setPreviewPath(path);

        // Throttle writes to Firestore.
        const now = Date.now();
        if (now - lastWriteAtRef.current < 80) return;
        lastWriteAtRef.current = now;

        const strokeId = currentStrokeIdRef.current;
        if (!strokeId) return;

        upsertStrokePoints({
          sessionId,
          strokeId,
          senderId: userId,
          color: strokeColor,
          strokeWidth,
          points: currentPointsRef.current,
        }).catch(() => {});
      },

      onPanResponderRelease: () => {
        isDrawingRef.current = false;
        currentPointsRef.current = [];
        currentStrokeIdRef.current = null;
        setPreviewPath(null);
      },

      onPanResponderTerminate: () => {
        isDrawingRef.current = false;
        currentPointsRef.current = [];
        currentStrokeIdRef.current = null;
        setPreviewPath(null);
      },
    });
  }, [skia, sessionId, userId]);

  const handleClear = async () => {
    if (!sessionId || !userId) return;
    try {
      await deleteStrokesBySender({ sessionId, senderId: userId });
    } catch (e) {
      Alert.alert('Error', 'Failed to clear your drawing.');
    }
  };

  const handleDone = async () => {
    if (!sessionId || !userId) return;
    if (sendingSummary) return;
    setSendingSummary(true);
    try {
      await sendSessionMessage({
        sessionId,
        senderId: userId,
        text: '🎨 Drawing updated',
      });
    } catch (e) {
      Alert.alert('Error', 'Failed to update chat summary.');
    } finally {
      setSendingSummary(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Draw</Text>
      <Text style={styles.subtitle}>
        {sessionId ? 'Live drawing synced with your partner' : 'Connect to start a synced drawing'}
      </Text>

      <View style={styles.canvasFrame} ref={canvasWrapperRef} {...panResponder.panHandlers}>
        {skiaReady ? (
          <skia.Canvas style={styles.canvas}>
            {paths.map((p) => (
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
            <Text style={styles.fallbackText}>Skia not available. Install `@shopify/react-native-skia` to draw.</Text>
          </View>
        )}
      </View>

      <View style={styles.controls}>
        <TouchableOpacity style={[styles.btn, styles.clearBtn]} onPress={handleClear} disabled={!canDraw}>
          <Text style={styles.btnText}>Clear</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, styles.doneBtn, !canDraw && { opacity: 0.5 }]}
          onPress={handleDone}
          disabled={!canDraw || sendingSummary}
        >
          {sendingSummary ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Done</Text>}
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
  canvas: {
    flex: 1,
  },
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
  clearBtn: {
    backgroundColor: '#E5E7EB',
  },
  doneBtn: {
    backgroundColor: '#FF4B6E',
  },
  btnText: {
    color: '#111827',
    fontWeight: '700',
  },
  fallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  fallbackText: {
    color: '#6B7280',
    textAlign: 'center',
  },
});

