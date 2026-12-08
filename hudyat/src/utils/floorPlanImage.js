const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);

const DEFAULT_MAX_DIMENSION = 1200;
const MAX_DATA_URL_CHARS = 700_000; // Keep well below Firestore's 1 MiB document limit

/**
 * Pure helper to scale an image's dimensions down to fit within `maxWidth` x
 * `maxHeight` while preserving aspect ratio.
 */
export function computeScaledDimensions(
  naturalWidth,
  naturalHeight,
  { maxWidth = DEFAULT_MAX_DIMENSION, maxHeight = DEFAULT_MAX_DIMENSION } = {},
) {
  const w = Number(naturalWidth);
  const h = Number(naturalHeight);
  if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(h) || h <= 0) {
    return { width: 400, height: 520 };
  }

  const ratio = Math.min(1, maxWidth / w, maxHeight / h);
  return {
    width: Math.max(100, Math.round(w * ratio)),
    height: Math.max(100, Math.round(h * ratio)),
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Could not decode selected image file.'));
    img.src = src;
  });
}

/**
 * Compresses and resizes a selected floor plan image file via an offscreen
 * canvas so it fits safely inside Firestore document limits, returning a data
 * URL along with scaled `{ width, height }` preserving the image's aspect ratio.
 */
export async function compressFloorPlanImageFile(
  file,
  {
    maxWidth = DEFAULT_MAX_DIMENSION,
    maxHeight = DEFAULT_MAX_DIMENSION,
    quality = 0.78,
  } = {},
) {
  if (!file) {
    throw new Error('No image file selected.');
  }

  const mime = String(file.type || '').toLowerCase();
  if (mime && !ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    throw new Error(
      'Unsupported image format. Please select a PNG, JPEG, WebP, or SVG file.',
    );
  }

  if (mime === 'image/svg+xml') {
    const dataUrl = await readFileAsDataUrl(file);
    if (dataUrl.length > MAX_DATA_URL_CHARS) {
      throw new Error(
        'SVG file is too large for Firestore storage. Please simplify it or upload a PNG/JPEG.',
      );
    }
    try {
      const img = await loadImageElement(dataUrl);
      const dims = computeScaledDimensions(
        img.naturalWidth || img.width || 800,
        img.naturalHeight || img.height || 600,
        { maxWidth, maxHeight },
      );
      return { dataUrl, ...dims };
    } catch {
      return { dataUrl, width: 800, height: 600 };
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const dims = computeScaledDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      { maxWidth, maxHeight },
    );

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    let currentWidth = dims.width;
    let currentHeight = dims.height;
    let currentQuality = quality;
    let dataUrl = '';

    for (let attempt = 0; attempt < 4; attempt += 1) {
      canvas.width = currentWidth;
      canvas.height = currentHeight;
      ctx.clearRect(0, 0, currentWidth, currentHeight);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, currentWidth, currentHeight);
      ctx.drawImage(img, 0, 0, currentWidth, currentHeight);

      const webpUrl = canvas.toDataURL('image/webp', currentQuality);
      dataUrl = webpUrl.startsWith('data:image/webp')
        ? webpUrl
        : canvas.toDataURL('image/jpeg', currentQuality);

      if (dataUrl.length <= MAX_DATA_URL_CHARS) {
        return { dataUrl, width: currentWidth, height: currentHeight };
      }

      currentQuality = Math.max(0.45, currentQuality - 0.14);
      currentWidth = Math.max(240, Math.round(currentWidth * 0.8));
      currentHeight = Math.max(240, Math.round(currentHeight * 0.8));
    }

    if (dataUrl.length > MAX_DATA_URL_CHARS) {
      throw new Error(
        'Compressed image is still too large for Firestore storage. Please choose a smaller image.',
      );
    }

    return { dataUrl, width: currentWidth, height: currentHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
