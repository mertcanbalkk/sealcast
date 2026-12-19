// GET  /api/ipfs        → { enabled, gateways }
// POST /api/ipfs { id } → { url }: tek kullanımlık, kısa ömürlü Pinata yükleme adresi.
// Pinata anahtarı tarayıcıya hiç gitmez. Video sunucumuzdan geçmez, telefondan şifreli olarak doğrudan yüklenir.
import { publicClient, SEALCAST_ADDRESS, ABI } from './_monad.js';

const MAX_BYTES = 100_000_000; // Pinata tek istekte en fazla 100 MB alıyor
const OVERHEAD = 28; // AES-GCM: 12 bayt IV + 16 bayt etiket

const asUrl = (g) => (/^https?:\/\//.test(g) ? g : `https://${g}`).replace(/\/+$/, '');

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const jwt = (process.env.PINATA_JWT || '').trim();

  if (req.method === 'GET') {
    const own = (process.env.PINATA_GATEWAY || '').trim();
    const gateways = [...(own ? [asUrl(own)] : []), 'https://gateway.pinata.cloud', 'https://ipfs.io'];
    return res.status(200).json({ enabled: Boolean(jwt), gateways });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!jwt) return res.status(503).json({ error: 'IPFS paylaşımı yapılandırılmamış (PINATA_JWT eksik).' });

  const id = String(req.body?.id || '').trim();
  if (!/^\d{1,20}$/.test(id)) return res.status(400).json({ error: 'Geçersiz kayıt numarası' });

  try {
    // Yalnızca Monad'da kapatılmış kayıtlar, en fazla mühürlenen boyut kadar yüklenebilir
    const r = await publicClient.readContract({
      address: SEALCAST_ADDRESS, abi: ABI, functionName: 'getRecording', args: [BigInt(id)],
    });
    if (!r.finished) return res.status(404).json({ error: 'Bu kayıt yok ya da henüz kapatılmamış.' });
    const size = Number(r.totalBytes) + OVERHEAD;
    if (size > MAX_BYTES) return res.status(413).json({ error: 'Video IPFS paylaşımı için çok büyük (en fazla 100 MB).' });

    const up = await fetch('https://uploads.pinata.cloud/v3/files/sign', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${jwt}` },
      body: JSON.stringify({
        network: 'public',
        date: Math.floor(Date.now() / 1000),
        expires: 120,
        max_file_size: size,
        filename: `sealcast-${id}.enc`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const url = (await up.json().catch(() => null))?.data;
    if (!up.ok || typeof url !== 'string') {
      return res.status(502).json({ error: `IPFS servisi yükleme izni vermedi (${up.status}).` });
    }
    return res.status(200).json({ url });
  } catch (e) {
    return res.status(502).json({ error: e?.shortMessage || 'IPFS servisine ulaşılamadı.' });
  }
}
