export function formatConfirmationTime(saved) {
  const candidate =
    saved?.checkedInAt ??
    saved?.updatedAt ??
    saved?.dchConfirmedAt ??
    saved?.updatedAtMillis ??
    saved?.dchConfirmedAtMillis ??
    null;

  if (!candidate) return '';
  if (typeof candidate === 'number' && Number.isFinite(candidate)) {
    return new Date(candidate).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  if (typeof candidate.toDate === 'function') {
    return candidate.toDate().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  if (candidate instanceof Date && !Number.isNaN(candidate.getTime())) {
    return candidate.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }
  return '';
}

export function formatConfirmationMethod(saved) {
  const method = String(saved?.method || saved?.source || '').trim().toLowerCase();
  if (method === 'manual_code') return 'Manual Assembly Code';
  if (method === 'qr') return 'Assembly QR Scan';
  if (method === 'teacher') return 'Teacher Assisted';
  if (method === 'peer') return 'Peer Assisted';
  return '1-Tap Confirmation';
}
