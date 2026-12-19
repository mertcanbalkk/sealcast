// GET/POST /api/meta — Kayıt parametrelerini (sipariş no, kargo firması, not, çözünürlük, onay süresi) Vercel DB'de saklar.
import { dbGet, dbSet, dbType } from './_db.js';

const clean = (v, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET') {
    const id = String(req.query?.id || '').trim();
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Geçersiz kayıt no' });
    try {
      const meta = await dbGet(`meta:${id}`);
      res.setHeader('cache-control', 's-maxage=30, stale-while-revalidate=120');
      return res.status(200).json({ ok: true, db: dbType(), meta });
    } catch (e) {
      return res.status(500).json({ error: e?.message || 'DB okuma hatası' });
    }
  }

  if (req.method === 'POST') {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const id = String(b.id || '').trim();
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Geçersiz kayıt no' });
    const meta = {
      orderNo: clean(b.orderNo, 64),
      carrier: clean(b.carrier, 48),
      note: clean(b.note, 200),
      resolution: clean(b.resolution, 24),
      codec: clean(b.codec, 64),
      camera: clean(b.camera, 20),
      avgConfirmMs: typeof b.avgConfirmMs === 'number' && Number.isFinite(b.avgConfirmMs) ? Math.round(b.avgConfirmMs) : null,
      savedAt: Date.now(),
    };
    try {
      const saved = await dbSet(`meta:${id}`, meta);
      return res.status(200).json({ ok: true, saved, db: dbType(), meta });
    } catch (e) {
      return res.status(500).json({ error: e?.message || 'DB yazma hatası' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
