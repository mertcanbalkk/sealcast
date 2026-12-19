// Sahibi: Emirhan
// Filigran QR'ı: üretim (filigran ekranı) ve doğrulama kuralları (doğrulama ekranı).
import { WATERMARK } from './config.js';

export function encodeWatermark(blockNumber, blockHash) {
  const h = blockHash.toLowerCase().replace(/^0x/, '').slice(0, WATERMARK.hashPrefixLen);
  return `${WATERMARK.prefix}|${blockNumber}|${h}`;
}

/** @returns {{block:bigint, hashPrefix:string}|null} */
export function decodeWatermark(text) {
  if (!text) return null;
  const [p, b, h] = text.split('|');
  if (p !== WATERMARK.prefix || !/^\d+$/.test(b || '') || !/^[0-9a-f]+$/.test(h || '')) return null;
  return { block: BigInt(b), hashPrefix: h };
}

/** Blok rengi: insan gözüyle de değişim görülsün diye. */
export function colorForHash(blockHash) {
  const h = blockHash.replace(/^0x/, '');
  return `hsl(${parseInt(h.slice(0, 4), 16) % 360} 80% 55%)`;
}

/**
 * Bir saniyedeki filigranı değerlendirir.
 * @param {object} p
 * @param {{block:bigint,hashPrefix:string}|null} p.decoded  karede okunan QR
 * @param {string|null} p.realHash      eth_getBlockByNumber(decoded.block).hash
 * @param {bigint} p.codeBlock           kaydın başlangıç bloğu
 * @param {bigint|null} p.sealBlock      bu saniyeyi içeren parçanın mühür bloğu (+1 parça tolerans)
 * @param {bigint|null} p.prevBlock      bir önceki okunan filigran bloğu
 * @param {number} p.dtSec               önceki okumadan bu yana geçen video süresi
 * @returns {'ok'|'unreadable'|'fake'|'before-start'|'after-seal'|'jump'}
 */
export function judgeSecond({ decoded, realHash, codeBlock, sealBlock, prevBlock, dtSec }) {
  if (!decoded) return 'unreadable';
  if (!realHash || !realHash.toLowerCase().replace(/^0x/, '').startsWith(decoded.hashPrefix)) return 'fake';
  if (decoded.block < codeBlock) return 'before-start';
  if (sealBlock !== null && decoded.block > sealBlock) return 'after-seal';
  if (prevBlock !== null) {
    if (decoded.block < prevBlock) return 'jump';
    // ~2,5–3,3 blok/sn bekleniyor; geniş tolerans
    const maxExpected = BigInt(Math.ceil(dtSec * 5 + 6));
    if (decoded.block - prevBlock > maxExpected) return 'jump';
  }
  return 'ok';
}
