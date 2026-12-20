// Resize + compress photos in the browser before upload.
// Re-encoding through a canvas also strips EXIF metadata (GPS location, camera info).

const FULL_MAX = 1600;  // px on the long edge — sharp on any phone
const THUMB_MAX = 600;  // px — used in the gallery grid

async function decode(blob) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* fall back */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

function encode(src, max, quality) {
  const w0 = src.width; const h0 = src.height;
  const scale = Math.min(1, max / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale)); const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, w, h);
  return new Promise((resolve) => {
    canvas.toBlob((b) => {
      if (b && b.type === 'image/webp') return resolve(b);
      // Older Safari can't encode WebP — fall back to JPEG
      canvas.toBlob((j) => resolve(j), 'image/jpeg', quality);
    }, 'image/webp', quality);
  });
}

/** @returns {Promise<{full: Blob, thumb: Blob, ext: string}>} */
export async function compressImage(blob) {
  if (!blob.type.startsWith('image/')) throw new Error('Please choose an image file.');
  if (blob.size > 40 * 1024 * 1024) throw new Error('That photo is larger than 40 MB.');
  const src = await decode(blob);
  const full = await encode(src, FULL_MAX, 0.82);
  const thumb = await encode(src, THUMB_MAX, 0.78);
  src.close?.();
  return { full, thumb, ext: full.type === 'image/webp' ? 'webp' : 'jpg' };
}

export function base64ToBlob(b64, mime = 'image/png') {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
