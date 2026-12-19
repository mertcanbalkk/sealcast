// GET /api/shipment?s=0x... — Monad Testnet'ten gerçek kargo, paketleme, açılış ve satıcı sicili.
import { publicClient, SEALCAST_ADDRESS, ABI, serializeRecording } from './_monad.js';

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const id = String(req.query?.s || '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(id)) return res.status(400).json({ error: 'Geçersiz kargo numarası' });

  try {
    const [s, packing, unboxing, seller] = await publicClient.readContract({
      address: SEALCAST_ADDRESS,
      abi: ABI,
      functionName: 'getShipment',
      args: [id],
    });
    if (s.packingId === 0n) return res.status(404).json({ error: 'Bu kargo Sealcast\'te kayıtlı değil.' });

    // Sonuç bildirildiyse değişmez: uzun cache
    res.setHeader('cache-control', Number(s.outcome) !== 0 ? 's-maxage=300, stale-while-revalidate=600' : 's-maxage=5');
    return res.status(200).json({
      shipment: {
        seller: s.seller,
        packingId: String(s.packingId),
        unboxingId: String(s.unboxingId),
        outcome: Number(s.outcome),
        reportedAt: Number(s.reportedAt),
      },
      packing: serializeRecording(s.packingId, packing),
      unboxing: serializeRecording(s.unboxingId, unboxing),
      seller: {
        shipped: Number(seller.shipped),
        intact: Number(seller.intact),
        damaged: Number(seller.damaged),
      },
    });
  } catch (e) {
    return res.status(502).json({ error: e?.shortMessage || e?.message || 'Kargo okunamadı' });
  }
}
