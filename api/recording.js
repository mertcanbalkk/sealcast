// GET /api/recording?id=<N>[&seals=1] — Monad Testnet'ten gerçek kayıt ve (istenirse) mühür olayları.
import { publicClient, SEALCAST_ADDRESS, ABI, SEALED_EVENT, serializeRecording } from './_monad.js';

const LOG_STEP = 100n;

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const idStr = String(req.query?.id || '').trim();
  if (!/^\d+$/.test(idStr)) return res.status(400).json({ error: 'Geçersiz kayıt numarası' });

  try {
    const id = BigInt(idStr);
    const r = await publicClient.readContract({
      address: SEALCAST_ADDRESS,
      abi: ABI,
      functionName: 'getRecording',
      args: [id],
    });
    if (/^0x0+$/.test(r.owner)) return res.status(404).json({ error: `${idStr} numaralı kayıt bulunamadı.` });

    const payload = { recording: serializeRecording(id, r) };

    if (req.query?.seals === '1' && Number(r.sealCount) > 0) {
      const seals = [];
      let from = BigInt(r.startBlock);
      const latest = BigInt(r.lastSealBlock || (await publicClient.getBlockNumber()));
      while (from <= latest) {
        const to = from + LOG_STEP - 1n > latest ? latest : from + LOG_STEP - 1n;
        const logs = await publicClient.getLogs({
          address: SEALCAST_ADDRESS,
          event: SEALED_EVENT,
          args: { id },
          fromBlock: from,
          toBlock: to,
        });
        for (const l of logs) {
          seals.push({
            index: Number(l.args.index),
            hash: l.args.hash,
            size: Number(l.args.size),
            blockNumber: String(l.blockNumber),
          });
        }
        from = to + 1n;
      }
      seals.sort((a, b) => a.index - b.index);
      payload.seals = seals;
    }

    // Kapanmış kayıtlar zincirde değişmez: uzun edge cache ile hızlanır
    res.setHeader('cache-control', r.finished ? 's-maxage=300, stale-while-revalidate=600' : 's-maxage=5');
    return res.status(200).json(payload);
  } catch (e) {
    return res.status(502).json({ error: e?.shortMessage || e?.message || 'Kayıt okunamadı' });
  }
}
