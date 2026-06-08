import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  PanResponder,
  ActivityIndicator,
} from 'react-native';

import { getDownloadURL, ref as storageRef, uploadString } from 'firebase/storage';
import { storage } from '../../src/services/firebase';
import { sendMessage } from '../../services/chatService';
import { usePairing } from '../../services/pairing';
import { useUserId } from '../../services/userId';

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

const tryLoadViewShot = () => {
  try {
    // eslint-disable-next-line global-require
    return require('react-native-view-shot');
  } catch {
    return null;
  }
};

export default function DrawScreen() {
  const uid = useUserId();
  const pairedUid = usePairing(uid);

  const [sending, setSending] = useState(false);
  const [paths, setPaths] = useState([]);
  const [previewPath, setPreviewPath] = useState(null);

  const canvasWrapperRef = useRef(null);
  const isDrawingRef = useRef(false);
  const currentPointsRef = useRef([]);

  const skia = useMemo(() => tryLoadSkia(), []);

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

  const skiaRenderPaths = useMemo(() => paths, [paths]);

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
        const next = { x: locationX, y: locationY };
        currentPointsRef.current = [...currentPointsRef.current, next];

        const path = createPathFromPoints(skia.Skia, currentPointsRef.current);
        if (!path) return;
        setPreviewPath(path);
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
    if (!uid || !pairedUid) return;
    if (sending) return;
    if (!paths.length) return;

    const viewShot = tryLoadViewShot();
    const captureRef = viewShot?.captureRef;
    if (!captureRef) {
      // MVP: keep app runnable even without view-shot.
      alert('react-native-view-shot is required to export the drawing image.');
      return;
    }

    try {
      setSending(true);

      // 1) Convert canvas to base64 image (PNG)
      const base64 = await captureRef(canvasWrapperRef, {
        format: 'png',
        quality: 1,
        result: 'base64',
      });

      // Some libs return a `data:image/png;base64,...` prefix.
      const base64Clean = typeof base64 === 'string' && base64.includes(',')
        ? base64.split(',')[1]
        : base64;

      // 2) Upload to Firebase Storage
      const filePath = `drawings/${uid}/${Date.now()}.png`;
      const imgRef = storageRef(storage, filePath);

      // Note: uploadString with format 'base64' expects base64 without data URL prefix.
      await uploadString(imgRef, base64Clean, 'base64');
      const imageUrl = await getDownloadURL(imgRef);

      // 3) Send message with type='drawing'
      await sendMessage(uid, pairedUid, imageUrl, 'drawing');

      // Optional: clear after successful send
      handleClear();
    } catch (e) {
      console.log('DrawScreen handleSend error:', e);
      alert('Failed to send drawing. Check console/logs.');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Draw</Text>
      <Text style={styles.subtitle}>Sketch and send a drawing</Text>

      <View style={styles.canvasFrame} ref={canvasWrapperRef} {...panResponder.panHandlers}>
        {skia?.Canvas && skia?.Path && skia?.Skia ? (
          <skia.Canvas style={styles.canvas}>
            {skiaRenderPaths
              .filter((p) => p?.path)
              .map((p, idx) => (
                <skia.Path
                  key={p.id || idx}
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
            <Text style={styles.fallbackText}>
              Skia not available. Install `@shopify/react-native-skia` to draw.
            </Text>
          </View>
        )}
      </View>

      <View style={styles.controls}>
        <TouchableOpacity style={[styles.btn, styles.clearBtn]} onPress={handleClear} disabled={sending}>
          <Text style={styles.btnText}>Clear</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btn, styles.sendBtn]} onPress={handleSend} disabled={!uid || !pairedUid || sending}>
          {sending ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Send</Text>}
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
  sendBtn: {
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

