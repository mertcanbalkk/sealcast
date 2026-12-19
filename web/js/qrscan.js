// Sahibi: Enes
// Video görüntüsünden QR okur: koli etiketi (kayıt) ve blok filigranı (doğrulama).
import jsQR from 'https://esm.sh/jsqr@1';

/** Etikette çıplak kargo ID'si ya da içinde ID geçen bir link olabilir. */
export function parseShipmentId(text) {
  return text?.match(/0x[0-9a-fA-F]{64}(?![0-9a-fA-F])/)?.[0].toLowerCase() ?? null;
}

/** Videonun o anki karesindeki QR metnini döndüren okuyucu. QR yoksa null. */
export function createQrReader(maxSide = 800) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  return (video) => {
    if (!video.videoWidth) return null;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(img.data, img.width, img.height)?.data || null;
  };
}

/**
 * Geçerli bir kargo QR'ı görülene kadar kareleri tarar.
 * @param {HTMLVideoElement} video
 * @param {AbortSignal} signal
 * @param {(text:string)=>void} onText kargo ID'si bulunan QR'ın tam metni
 * @returns {Promise<string|null>} kargo ID'si, iptal edilirse null
 */
export async function scanShipmentId(video, signal, onText = () => {}) {
  const read = createQrReader();
  while (!signal.aborted) {
    const text = read(video);
    const id = parseShipmentId(text);
    if (id) { onText(text); return id; }
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}
