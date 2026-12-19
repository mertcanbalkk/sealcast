// Sahibi: Enes
// Koli etiketindeki QR'ı kamera görüntüsünden okur.
import jsQR from 'https://esm.sh/jsqr@1';

/** Etikette çıplak kargo ID'si ya da içinde ID geçen bir link olabilir. */
export function parseShipmentId(text) {
  return text?.match(/0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/)?.[0].toLowerCase() ?? null;
}

/**
 * Geçerli bir kargo QR'ı görülene kadar kareleri tarar.
 * @param {HTMLVideoElement} video
 * @param {AbortSignal} signal
 * @returns {Promise<string|null>} kargo ID'si, iptal edilirse null
 */
export async function scanShipmentId(video, signal) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  while (!signal.aborted) {
    if (video.videoWidth) {
      const scale = Math.min(1, 800 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const id = parseShipmentId(jsQR(img.data, img.width, img.height)?.data);
      if (id) return id;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}
