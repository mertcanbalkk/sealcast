// Sahibi: Enes
// Doğrulama, sertifika ve kargo sayfalarının ortak parçaları: kaydı ve mühürleri okuma, dosya kontrolü, bilgi satırları.
import { getRecording, getSeals, addressUrl } from './chain.js';
import { verifyFile } from './hashchain.js';
import { codeFromHash } from './code.js';
import { CHAIN, SEALCAST_ADDRESS } from './config.js';
import { fmtTime, shortHex } from './ui.js';

export const ROLE = { single: 0, packing: 1, unboxing: 2 };
export const ROLE_NAMES = ['Serbest kayıt', 'Paketleme (satıcı)', 'Kargo açılışı (alıcı)'];

// Monad'ın herkese açık RPC'leri tek sorguda en fazla 100 blokluk log veriyor
const LOG_STEP = 100n;

/** Kayıt yoksa null döner. */
export async function findRecording(id) {
  const r = await getRecording(id);
  return /^0x0+$/.test(r.owner) ? null : r;
}

/** Dosyayı kaydın zincirdeki mühürleriyle karşılaştırır. Hesap bu cihazda yapılır. */
export async function checkFile(id, recording, file) {
  if (!recording.sealCount) throw new Error('Bu kayıtta hiç mühür yok.');
  let seals = null;
  try {
    const res = await fetch(`/api/recording?id=${encodeURIComponent(id)}&seals=1`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.seals)) seals = data.seals.map((s) => ({ ...s, blockNumber: BigInt(s.blockNumber) }));
    }
  } catch {}
  if (!seals) seals = await getSeals(id, recording.startBlock, recording.lastSealBlock, LOG_STEP);
  // RPC eksik liste döndürdüyse dosyayı haksız yere "değiştirilmiş" sayma
  if (seals.length !== Number(recording.sealCount) || seals.at(-1).hash !== recording.head) {
    throw new Error('Mühürlerin hepsi okunamadı, birazdan tekrar dene.');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { seals, ...(await verifyFile(bytes, seals)) };
}

/** Kontrol sonucunu kullanıcı diliyle anlatır. */
export function describe({ ok, firstBad, seals }) {
  if (ok) return 'Dosya, çekim sırasında mühürlenen videoyla birebir aynı.';
  if (firstBad === 0) return 'Bu dosya mühürlenen dosyanın kendisi değil. Düzenlenmiş, yeniden sıkıştırılmış (ör. WhatsApp) ya da başka bir video olabilir.';
  if (firstBad >= seals.length) return 'Mühürlenen videonun sonuna sonradan veri eklenmiş.';
  return `İlk ${firstBad} saniye mühürlerle aynı, ${firstBad + 1}. saniyeden itibaren dosya farklı.`;
}

export function link(text, href) {
  const a = Object.assign(document.createElement('a'), { textContent: text, href });
  if (!href.startsWith(location.origin)) { a.target = '_blank'; a.rel = 'noopener'; }
  return a;
}
export const page = (name, params) => new URL(`${name}.html?${new URLSearchParams(params)}`, location.href).href;
export const blockLink = (n) => link(Number(n).toLocaleString('tr-TR'), `${CHAIN.explorer}/block/${n}`);
export const contractLink = () => link(shortHex(SEALCAST_ADDRESS), addressUrl(SEALCAST_ADDRESS));

/** Etiket/değer satırları. Değer metin ya da DOM düğümü olabilir. */
export function rows(el, items) {
  const dl = document.createElement('dl');
  dl.style.cssText = 'display:grid;grid-template-columns:minmax(7.5em,auto) 1fr;gap:6px 14px;margin:0';
  for (const [label, value] of items) {
    const dt = Object.assign(document.createElement('dt'), { textContent: label, className: 'muted' });
    const dd = document.createElement('dd');
    dd.style.cssText = 'margin:0;font-weight:600;overflow-wrap:anywhere';
    dd.append(value);
    dl.append(dt, dd);
  }
  el.replaceChildren(dl);
}

export const recordingRows = (id, r) => [
  ['Kayıt no', String(id)],
  ['Tür', ROLE_NAMES[r.role]],
  ['Başlangıç kodu', codeFromHash(r.codeHash)],
  ['Başladı', fmtTime(r.startedAt)],
  ['Bitti', r.finished ? fmtTime(r.finishedAt) : 'Kayıt kapatılmamış'],
  ['Mühür', String(r.sealCount)],
  ['İlk blok', blockLink(r.startBlock)],
];

export function explainError(e) {
  const m = `${e?.details || ''} ${e?.shortMessage || ''} ${e?.message || ''}`;
  if (/insufficient (balance|funds)/i.test(m)) return 'İşlem ücreti için MON yetmiyor.';
  if (/rate limit|429/i.test(m)) return 'Monad ağı şu an yoğun, birazdan tekrar dene.';
  if (/timeout|timed out|took too long|failed to fetch|network|HTTP request failed/i.test(m)) return 'Monad\'a ulaşılamıyor. Bağlantını kontrol et.';
  return e?.shortMessage || e?.message || 'Bilinmeyen hata.';
}
