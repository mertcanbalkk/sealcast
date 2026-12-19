// GET /api/account-state?address=0x... — Tek istekte nonce, gasPrice ve balance (Vercel IP'sinden, hız sınırına takılmaz).
import { isAddress } from 'viem';
import { publicClient } from './_monad.js';

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const address = String(req.query?.address || '').trim();
  if (!isAddress(address)) return res.status(400).json({ error: 'Geçersiz adres' });

  try {
    const [nonce, gasPrice, balance] = await Promise.all([
      publicClient.getTransactionCount({ address, blockTag: 'pending' }),
      publicClient.getGasPrice(),
      publicClient.getBalance({ address }),
    ]);
    res.setHeader('cache-control', 'no-store');
    return res.status(200).json({
      nonce: Number(nonce),
      gasPrice: String(gasPrice),
      balance: String(balance),
    });
  } catch (e) {
    return res.status(502).json({ error: e?.shortMessage || e?.message || 'Hesap durumu okunamadı' });
  }
}
