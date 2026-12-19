// Sahibi: Enes
// Videodaki blok filigranını okur ve her saniyeyi watermark.js kurallarıyla değerlendirir.
import { getBlockByNumber } from './chain.js';
import { decodeWatermark, judgeSecond } from './watermark.js';
import { createQrReader } from './qrscan.js';

const SPEED = 3;
const STALL_MS = 5000;

/**
 * MediaRecorder dosyalarında arama dizini olmadığı için video sarılmaz, hızlı oynatılıp kareler okunur.
 * @returns {Promise<Map<number,{decoded:object, time:number}>>} saniye → o saniyede okunan ilk filigran
 */
export function readWatermarks(video, onSecond = () => {}) {
  const read = createQrReader();
  const found = new Map();
  return new Promise((resolve, reject) => {
    let timer;
    let active = true;
    const cleanup = () => {
      active = false;
      clearTimeout(timer);
      video.removeEventListener('ended', done);
      video.pause();
    };
    const done = () => {
      cleanup();
      resolve(found);
    };
    const alive = () => { clearTimeout(timer); timer = setTimeout(done, STALL_MS); };
    // Tarayıcı, video ekranda görünmüyorsa kare sinyalini hiç göndermeyebilir: o zaman zamanlayıcıyla devam et
    const next = () => {
      let handle;
      const tick = setTimeout(() => {
        if (handle !== undefined) video.cancelVideoFrameCallback(handle);
        frame(video.currentTime);
      }, 100);
      handle = video.requestVideoFrameCallback?.((_, m) => { clearTimeout(tick); frame(m.mediaTime); });
    };
    const frame = (time) => {
      // Tarama bitip video başa sarılınca bekleyen kare sonucu ezmesin
      if (!active || video.ended) return;
      alive();
      const second = Math.floor(time);
      if (!found.has(second)) {
        const decoded = decodeWatermark(read(video));
        if (decoded) found.set(second, { decoded, time });
        onSecond(second);
      }
      next();
    };
    video.addEventListener('ended', done);
    video.muted = true;
    video.currentTime = 0;
    video.playbackRate = SPEED;
    alive();
    next();
    video.play().catch((err) => {
      cleanup();
      reject(err);
    });
  });
}

/** @returns {Promise<string[]>} her saniye için judgeSecond sonucu ya da 'unknown' (blok okunamadı) */
export async function judgeWatermarks(found, recording, seals) {
  const out = [];
  let prev = null;
  for (let s = 0; s < seals.length; s++) {
    const hit = found.get(s);
    if (!hit) { out.push('unreadable'); continue; }
    const { decoded, time } = hit;
    const sealBlock = seals[Math.min(s + 1, seals.length - 1)].blockNumber; // +1 parça tolerans
    let verdict;
    if (decoded.block < recording.codeBlock) verdict = 'before-start';
    else if (decoded.block > sealBlock) verdict = 'after-seal';
    else {
      try {
        // Sırayla sorulur: RPC aynı anda çok isteği reddediyor
        const { hash } = await getBlockByNumber(decoded.block);
        verdict = judgeSecond({
          decoded, realHash: hash, codeBlock: recording.codeBlock, sealBlock,
          prevBlock: prev?.block ?? null, dtSec: prev ? time - prev.time : 0,
        });
      } catch { verdict = 'unknown'; }
    }
    if (verdict === 'ok') prev = { block: decoded.block, time };
    out.push(verdict);
  }
  return out;
}
