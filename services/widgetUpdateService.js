import { NativeModules, Platform } from 'react-native';
import { subscribeToUnseenDrawings } from './drawingEventService';

function formatTs(ts) {
  if (!ts) return '—';
  const d =
    typeof ts?.toDate === 'function'
      ? ts.toDate()
      : typeof ts === 'number'
        ? new Date(ts)
        : ts instanceof Date
          ? ts
          : null;
  if (!d) return '—';
  return d.toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: '2-digit' });
}

export function startLatestDrawingWidgetSync({ userId } = {}) {
  const uid = String(userId || '').trim();
  if (!uid) return () => {};
  if (Platform.OS !== 'android') return () => {};

  const mod = NativeModules?.LatestDrawingWidget;
  if (!mod?.updateLatestDrawing) return () => {};

  return subscribeToUnseenDrawings({
    userId: uid,
    max: 1,
    callback: (items) => {
      const first = items?.[0];
      const imageUrl = first?.imageUrl || '';
      const from = first?.senderId || '—';
      const time = formatTs(first?.createdAt);
      mod.updateLatestDrawing(imageUrl, from, time);
    },
  });
}

