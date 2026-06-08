import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import admin from 'firebase-admin';

if (!admin.apps.length) {
  admin.initializeApp();
}

export const onDrawingEventCreated = onDocumentCreated('drawingEvents/{eventId}', async (event) => {
  const data = event.data?.data?.();
  if (!data) return;

  const receiverId = String(data.receiverId || '').trim();
  const senderId = String(data.senderId || '').trim();
  const sessionId = String(data.sessionId || '').trim();
  const eventId = event.params?.eventId;
  const imageUrl = String(data.imageUrl || '').trim();

  if (!receiverId) return;

  try {
    const userSnap = await admin.firestore().doc(`users/${receiverId}`).get();
    const token = userSnap.exists ? userSnap.data()?.fcmToken : null;
    if (!token) {
      logger.info('No fcmToken for receiver', { receiverId });
      return;
    }

    const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : null;
    const time = createdAt
      ? createdAt.toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      : '';

    const message = {
      token,
      data: {
        type: 'drawing',
        sessionId: sessionId || '',
        eventId: eventId ? String(eventId) : '',
        senderId: senderId || '',
        from: senderId || '',
        time: time || '',
        imageUrl: imageUrl || '',
      },
      android: {
        priority: 'high',
      },
    };

    const res = await admin.messaging().send(message);
    logger.info('FCM sent', { receiverId, res, eventId });
  } catch (e) {
    logger.error('FCM send failed', { error: e?.message || String(e), receiverId, eventId });
  }
});

