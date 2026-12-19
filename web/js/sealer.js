// Sahibi: Enes
// Mühür kuyruğu: parçalar sırayla gönderilir. Ağ koparsa birikir ve sealBatch ile toplu gider.
import { GAS_LIMITS, RECORDING } from './config.js';
import { getRecording } from './chain.js';

// İlk mühür boş depolama alanlarını ilk kez yazar (head, totalBytes, recordingByFirstHash).
// Monad testnet'te eth_estimateGas ile ölçüldü: ilk mühür 103.762, sonrakiler 40.846 gaz.
const FIRST_SEAL_EXTRA = 65_000n;
const SEND_TIMEOUT_MS = 10_000;
const RETRY_MS = 1000;

export class Sealer {
  /**
   * @param {import('./session.js').Session} session
   * @param {bigint} recordingId
   * @param {(e:{sealed:number, queued:number, ms?:number, error?:Error, txHash?:string})=>void} onUpdate
   */
  constructor(session, recordingId, onUpdate = () => {}) {
    this.session = session;
    this.id = recordingId;
    this.queue = []; // {index, hash, size}
    this.nextIndex = 0; // zincirde onaylanmış sıradaki index
    this.busy = false;
    this.onUpdate = onUpdate;
    this.lastMs = null;
  }

  push(seal) {
    this.queue.push(seal);
    this.notify();
    this.pump();
  }

  get pending() {
    return this.queue.length;
  }

  notify(extra = {}) {
    this.onUpdate({ sealed: this.nextIndex, queued: this.queue.length, ...extra });
  }

  async pump() {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length) {
      try {
        const batch = this.queue.slice(0, RECORDING.maxBatch);
        const { receipt, ms } = await this.send(batch);
        this.confirm(batch.at(-1).index + 1);
        this.lastMs = ms;
        this.notify({ ms, txHash: receipt.transactionHash });
      } catch (error) {
        this.notify({ error });
        await waitForRetry();
        await this.reconcile();
      }
    }
    this.busy = false;
  }

  async send(batch) {
    const first = batch[0];
    let gas = first.index === 0 ? FIRST_SEAL_EXTRA : 0n;
    let call;
    if (batch.length === 1) {
      gas += GAS_LIMITS.seal;
      call = this.session.call('seal', [this.id, BigInt(first.index), first.hash, first.size], gas);
    } else {
      gas += GAS_LIMITS.sealBatchBase + GAS_LIMITS.sealBatchPerChunk * BigInt(batch.length);
      call = this.session.call(
        'sealBatch',
        [this.id, BigInt(first.index), batch.map((s) => s.hash), batch.map((s) => s.size)],
        gas,
      );
    }
    return withTimeout(call, SEND_TIMEOUT_MS);
  }

  /** Zincirde onaylanan parçaları kuyruktan düşürür. */
  confirm(count) {
    this.nextIndex = Math.max(this.nextIndex, count);
    while (this.queue.length && this.queue[0].index < this.nextIndex) this.queue.shift();
  }

  /**
   * İşlem zincire girip cevabı yolda kaybolmuş olabilir. Aynı parçayı tekrar yollarsak kontrat
   * WrongIndex ile hep reddeder, o yüzden tekrar denemeden önce gerçek sayıyı zincirden oku.
   */
  async reconcile() {
    this.session.nonce = null; // zaman aşımında yerel nonce kaymış olabilir
    try {
      const r = await getRecording(this.id);
      this.confirm(Number(r.sealCount));
      this.notify();
    } catch { /* hâlâ çevrimdışı: sıradaki denemede yeniden bakılır */ }
  }

  /** Kuyruk boşalana kadar bekler (finish öncesi). Süre dolsa da kuyruk arkada denemeye devam eder. */
  async drain(timeoutMs = 30000) {
    const t0 = Date.now();
    while (this.queue.length || this.busy) {
      if (Date.now() - t0 > timeoutMs) throw new Error('Mühür kuyruğu boşalmadı');
      await new Promise((r) => setTimeout(r, 150));
    }
  }
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Kısa bekleme, bağlantı geri gelirse hemen biter. */
function waitForRetry() {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); removeEventListener('online', done); resolve(); };
    const timer = setTimeout(done, RETRY_MS);
    addEventListener('online', done);
  });
}
