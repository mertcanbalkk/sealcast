// Sahibi: Enes
// Kamera + MediaRecorder. Parçalar hiç yeniden kodlanmaz: indirilen dosya = parçaların birleşimi.
import { RECORDING } from './config.js';

const MIME_CANDIDATES = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'];

export function pickMime() {
  return MIME_CANDIDATES.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

export async function openCamera(videoEl) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: true,
  });
  if (videoEl) {
    videoEl.srcObject = stream;
    videoEl.muted = true;
    videoEl.playsInline = true;
    await videoEl.play().catch(() => {});
  }
  return stream;
}

export class Recorder {
  /** @param {(bytes:Uint8Array, index:number)=>void} onChunk */
  constructor(stream, onChunk) {
    this.stream = stream;
    this.onChunk = onChunk;
    this.chunks = [];
    this.mime = pickMime();
    this.rec = new MediaRecorder(stream, this.mime ? { mimeType: this.mime } : undefined);
    // Parçaları sırayla işle
    let q = Promise.resolve();
    this.rec.ondataavailable = (e) => {
      if (!e.data || e.data.size === 0) return;
      const index = this.chunks.length;
      this.chunks.push(e.data);
      q = q.then(async () => this.onChunk(new Uint8Array(await e.data.arrayBuffer()), index));
    };
    this._q = () => q;
  }

  start() {
    this.wakeLock();
    this.rec.start(RECORDING.chunkMs);
  }

  /** @returns {Promise<Blob>} */
  stop() {
    return new Promise((resolve) => {
      this.rec.onstop = async () => {
        await this._q();
        this.stream.getTracks().forEach((t) => t.stop());
        this.lock?.release?.().catch(() => {});
        resolve(new Blob(this.chunks, { type: this.rec.mimeType }));
      };
      this.rec.stop();
    });
  }

  get extension() {
    return (this.rec.mimeType || '').includes('mp4') ? 'mp4' : 'webm';
  }

  async wakeLock() {
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch {}
  }
}
