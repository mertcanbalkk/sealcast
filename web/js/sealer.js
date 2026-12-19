// Sahibi: Enes
// Mühür kuyruğu: parçalar sırayla gönderilir. Ağ koparsa birikir ve sealBatch ile toplu gider.
import { GAS_LIMITS, RECORDING } from './config.js';

export class Sealer {
  /**
   * @param {import('./session.js').Session} session
   * @param {bigint} recordingId
   * @param {(e:{sealed:number, queued:number, ms?:number, error?:string, txHash?:string})=>void} onUpdate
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
    this.pump();
  }

  get pending() {
    return this.queue.length;
  }

  async pump() {
    if (this.busy || this.queue.length === 0) return;
    this.busy = true;
    try {
      while (this.queue.length) {
        const batch = this.queue.slice(0, RECORDING.maxBatch);
        let res;
        if (batch.length === 1) {
          const s = batch[0];
          res = await this.session.call('seal', [this.id, BigInt(s.index), s.hash, s.size], GAS_LIMITS.seal);
        } else {
          const gas = GAS_LIMITS.sealBatchBase + GAS_LIMITS.sealBatchPerChunk * BigInt(batch.length);
          res = await this.session.call(
            'sealBatch',
            [this.id, BigInt(batch[0].index), batch.map((s) => s.hash), batch.map((s) => s.size)],
            gas,
          );
        }
        this.queue.splice(0, batch.length);
        this.nextIndex = batch[batch.length - 1].index + 1;
        this.lastMs = res.ms;
        this.onUpdate({ sealed: this.nextIndex, queued: this.queue.length, ms: res.ms, txHash: res.receipt.transactionHash });
      }
    } catch (e) {
      this.onUpdate({ sealed: this.nextIndex, queued: this.queue.length, error: e.shortMessage || e.message });
      setTimeout(() => { this.busy = false; this.pump(); }, 1000); // tekrar dene
      return;
    }
    this.busy = false;
  }

  /** Kuyruk boşalana kadar bekler (finish öncesi). */
  async drain(timeoutMs = 30000) {
    const t0 = Date.now();
    while ((this.queue.length || this.busy) && Date.now() - t0 < timeoutMs) {
      await new Promise((r) => setTimeout(r, 150));
    }
    if (this.queue.length) throw new Error('Mühür kuyruğu boşalmadı');
  }
}
