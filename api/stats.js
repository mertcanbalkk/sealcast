// GET /api/stats — Monad Testnet'teki gerçek kontrat istatistikleri. Kişilerin kayıtlarını listelemez.
import { publicClient, SEALCAST_ADDRESS, ABI, monad } from './_monad.js';

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const [nextId, blockNumber, gasPrice] = await Promise.all([
      publicClient.readContract({ address: SEALCAST_ADDRESS, abi: ABI, functionName: 'nextId' }),
      publicClient.getBlockNumber(),
      publicClient.getGasPrice(),
    ]);

    const total = Number(nextId > 0n ? nextId - 1n : 0n);
    res.setHeader('cache-control', 's-maxage=10, stale-while-revalidate=30');
    return res.status(200).json({
      chainId: monad.id,
      contract: SEALCAST_ADDRESS,
      blockNumber: String(blockNumber),
      gasPriceGwei: Number(gasPrice) / 1e9,
      totalRecordings: total,
      gasSponsorEnabled: Boolean(process.env.FUNDER_PRIVATE_KEY),
    });
  } catch (e) {
    return res.status(502).json({ error: e?.shortMessage || e?.message || 'Zincir okunamadı' });
  }
}
