// GET/POST /api/profile — Gerçek kullanıcı profillerini (kullanıcı adı, ad soyad, Monad adresi) Vercel DB'de saklar.
import { isAddress } from 'viem';
import { dbGet, dbSet, dbType } from './_db.js';

const USER_RE = /^[a-z0-9._-]{3,24}$/;

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET') {
    const u = String(req.query?.username || '').trim().toLowerCase();
    if (!USER_RE.test(u)) return res.status(400).json({ error: 'Geçersiz kullanıcı adı' });
    try {
      const profile = await dbGet(`user:${u}`);
      res.setHeader('cache-control', 'no-store');
      return res.status(200).json({ ok: true, db: dbType(), profile });
    } catch (e) {
      return res.status(500).json({ error: e?.message || 'DB okuma hatası' });
    }
  }

  if (req.method === 'POST') {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const u = String(b.username || '').trim().toLowerCase();
    const name = String(b.name || u).trim().slice(0, 60);
    const address = String(b.address || '').trim();
    if (!USER_RE.test(u)) return res.status(400).json({ error: 'Kullanıcı adı 3–24 karakter olmalı.' });
    if (!isAddress(address)) return res.status(400).json({ error: 'Geçersiz cüzdan adresi.' });

    try {
      const existing = await dbGet(`user:${u}`);
      if (existing && existing.address.toLowerCase() !== address.toLowerCase()) {
        return res.status(409).json({ error: 'Bu kullanıcı adı zaten alınmış.' });
      }
      const profile = { username: u, name, address, createdAt: existing?.createdAt || Date.now() };
      const saved = await dbSet(`user:${u}`, profile);
      return res.status(200).json({ ok: true, saved, db: dbType(), profile });
    } catch (e) {
      return res.status(500).json({ error: e?.message || 'DB yazma hatası' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
