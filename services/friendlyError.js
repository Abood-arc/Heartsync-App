export function toFriendlyErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback;
  const code = err?.code || err?.name || '';
  const message = String(err?.message || '').trim();

  // Firestore / network common cases
  if (code === 'permission-denied') {
    return 'Permission denied. Check your Firestore security rules.';
  }
  if (code === 'unavailable' || message.toLowerCase().includes('network')) {
    return 'Network error. Please check your internet connection and try again.';
  }
  if (code === 'not-found') {
    return 'Not found. Please check the ID and try again.';
  }
  if (code === 'failed-precondition' || /index/i.test(message)) {
    return 'Firestore needs an index or rules update. Run: firebase deploy --only firestore (from your project folder).';
  }

  return message || fallback;
}

