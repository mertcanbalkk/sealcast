// Sahibi: Enes
// Kamera + MediaRecorder. Parçalar hiç yeniden kodlanmaz: indirilen dosya = parçaların birleşimi.
import { RECORDING } from './config.js';

const MIME_CANDIDATES = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4'];

export function pickMime() {
  return MIME_CANDIDATES.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

export async function openCamera(videoEl, facingMode = 'environment') {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Kamera bu adreste açılamıyor. Siteyi https:// ile aç.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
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
  /**
   * @param {(bytes:Uint8Array, index:number)=>(void|Promise<void>)} onChunk
   * @param {(reason:Error|null)=>void} onEnded kayıt biz istemeden durursa (kamera kapandı, hata)
   */
  constructor(stream, onChunk, onEnded = () => {}) {
    this.stream = stream;
    this.onChunk = onChunk;
    this.chunks = [];
    this.error = null;
    this.mime = pickMime();
    this.rec = new MediaRecorder(stream, this.mime ? { mimeType: this.mime } : undefined);
    // Parçaları sırayla işle: hash zinciri sıraya bağlı
    let q = Promise.resolve();
    this.rec.ondataavailable = (e) => {
      if (!e.data || e.data.size === 0) return;
      const index = this.chunks.length;
      this.chunks.push(e.data);
      q = q
        .then(async () => this.onChunk(new Uint8Array(await e.data.arrayBuffer()), index))
        .catch((err) => { this.error ??= err; });
    };
    this.rec.onerror = (e) => { this.error ??= e.error || new Error('Kayıt hatası'); };

    // onstop baştan bağlı: kamera kendiliğinden kapanırsa stop() sonsuza dek beklemesin
    this.stopped = new Promise((resolve) => {
      this.rec.onstop = async () => {
        await q;
        this.stream.getTracks().forEach((t) => t.stop());
        document.removeEventListener('visibilitychange', this._relock);
        this.lock?.release?.().catch(() => {});
        resolve(new Blob(this.chunks, { type: this.rec.mimeType }));
        if (!this.stopping) onEnded(this.error);
      };
    });

    // Sekme arka plana gidince ekran kilidi düşer, dönünce yeniden al
    this._relock = () => { if (document.visibilityState === 'visible') this.wakeLock(); };
  }

  start() {
    this.wakeLock();
    document.addEventListener('visibilitychange', this._relock);
    this.rec.start(RECORDING.chunkMs);
  }

  /** @returns {Promise<Blob>} son parça da işlendikten sonra dosyanın tamamı */
  stop() {
    this.stopping = true;
    if (this.rec.state !== 'inactive') this.rec.stop();
    return this.stopped;
  }

  get extension() {
    return (this.rec.mimeType || '').includes('mp4') ? 'mp4' : 'webm';
  }

  async wakeLock() {
    try { this.lock = await navigator.wakeLock?.request('screen'); } catch {}
  }
}
