// Şifreli IPFS paylaşımı. Video telefonda AES-256-GCM ile şifrelenir, IPFS'e yalnızca şifreli hâli gider.
// Anahtar linkin # kısmındadır; tarayıcı bu kısmı hiçbir sunucuya göndermez.

const IV = 12;
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
// Kayıt numarası şifreye bağlanır: link başka bir kaydınmış gibi kullanılamaz
const algo = (iv, id) => ({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(`sealcast-${id}`) });

export async function encryptVideo(id, blob) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const data = await crypto.subtle.encrypt(algo(iv, id), key, await blob.arrayBuffer());
  return { key: b64url(raw), blob: new Blob([iv, data], { type: 'application/octet-stream' }) };
}

export async function decryptVideo(id, key, buf) {
  const bytes = new Uint8Array(buf);
  const k = await crypto.subtle.importKey('raw', fromB64url(key), 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt(algo(bytes.slice(0, IV), id), k, bytes.subarray(IV));
}

export async function ipfsConfig() {
  const r = await fetch('/api/ipfs', { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('IPFS ayarı okunamadı.');
  return r.json();
}

/** Şifreler ve yükler. @returns {Promise<string>} linkin # kısmı */
export async function uploadEncrypted(id, blob, ext, onStep = () => {}) {
  onStep('Video telefonunda şifreleniyor…');
  const enc = await encryptVideo(id, blob);
  const s = await fetch('/api/ipfs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: String(id) }),
    signal: AbortSignal.timeout(20_000),
  });
  const signed = await s.json().catch(() => ({}));
  if (!s.ok) throw new Error(signed.error || 'IPFS yükleme izni alınamadı.');
  onStep('Şifreli video IPFS\'e yükleniyor…');
  const form = new FormData();
  form.append('file', enc.blob, `sealcast-${id}.enc`);
  form.append('network', 'public');
  const up = await fetch(signed.url, { method: 'POST', body: form, signal: AbortSignal.timeout(180_000) });
  const cid = (await up.json().catch(() => null))?.data?.cid;
  if (!up.ok || !cid) throw new Error(`IPFS yüklemesi başarısız oldu (${up.status}).`);
  return new URLSearchParams({ ipfs: cid, key: enc.key, ext }).toString();
}

/** Linkin # kısmını okur. Sealcast paylaşım linki değilse null. */
export function parseShare(hash) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const cid = p.get('ipfs'), key = p.get('key');
  if (!/^[a-zA-Z0-9]{40,100}$/.test(cid || '') || !/^[\w-]{43}$/.test(key || '')) return null;
  return { cid, key, ext: p.get('ext') === 'mp4' ? 'mp4' : 'webm' };
}

/** IPFS'ten indirir ve bu cihazda çözer. Bir ağ geçidi cevap vermezse sıradakini dener. */
export async function downloadShared(id, { cid, key, ext }) {
  const { gateways } = await ipfsConfig();
  let data = null;
  for (const g of gateways) {
    try {
      const r = await fetch(`${g}/ipfs/${cid}`, { signal: AbortSignal.timeout(60_000) });
      if (r.ok) { data = await r.arrayBuffer(); break; }
    } catch { /* sıradaki ağ geçidi */ }
  }
  if (!data) throw new Error('Video IPFS\'ten indirilemedi. Birazdan tekrar dene.');
  try {
    const plain = await decryptVideo(id, key, data);
    return new File([plain], `sealcast-${id}.${ext}`, { type: `video/${ext}` });
  } catch {
    throw new Error('Videonun şifresi çözülemedi. Link eksik kopyalanmış ya da başka bir kayda ait.');
  }
}
