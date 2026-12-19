// Sahibi: Emirhan
// Video parçalarının hash zinciri: h_i = sha256(h_{i-1} || parça_i), h_{-1} = 0x00..00
// Kayıt ve doğrulama aynı fonksiyonu kullanır.

export const ZERO = new Uint8Array(32);

export async function chainHash(prev, bytes) {
  const buf = new Uint8Array(prev.length + bytes.length);
  buf.set(prev, 0);
  buf.set(bytes, prev.length);
  return new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
}

export const toHex = (b) => '0x' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Kayıt sırasında kullanılır: parça geldikçe sıradaki hash'i üretir. */
export class HashChain {
  constructor() {
    this.prev = ZERO;
    this.index = 0;
  }
  async push(bytes) {
    this.prev = await chainHash(this.prev, bytes);
    return { index: this.index++, hash: toHex(this.prev), size: bytes.length };
  }
}

/**
 * Doğrulama: dosyayı mühür boyutlarına göre böler ve zinciri yeniden hesaplar.
 * @param {Uint8Array} file
 * @param {{hash:string,size:number}[]} seals zincirden okunan sırayla
 * @returns {{ok:boolean, firstBad:number|null, sizeMismatch:boolean, checked:number}}
 */
export async function verifyFile(file, seals) {
  const total = seals.reduce((a, s) => a + s.size, 0);
  let h = ZERO;
  let off = 0;
  for (let i = 0; i < seals.length; i++) {
    const s = seals[i];
    if (off + s.size > file.length) return { ok: false, firstBad: i, sizeMismatch: true, checked: i };
    h = await chainHash(h, file.subarray(off, off + s.size));
    off += s.size;
    if (toHex(h) !== s.hash.toLowerCase()) return { ok: false, firstBad: i, sizeMismatch: false, checked: i };
  }
  const sizeMismatch = file.length !== total;
  return { ok: !sizeMismatch, firstBad: sizeMismatch ? seals.length : null, sizeMismatch, checked: seals.length };
}
