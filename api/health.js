// GET /api/health — Sistemin canlı sağlık durumu (Monad RPC, Gaz Sponsoru, Vercel DB).
import { publicClient, SEALCAST_ADDRESS } from './_monad.js';
import { dbType, dbGet } from './_db.js';

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 'no-store');
  const db = dbType();
  let rpcOk = false;
  let blockNumber = null;
  let dbOk = false;

  try {
    blockNumber = String(await publicClient.getBlockNumber());
    rpcOk = true;
  } catch {}

  if (db !== 'none') {
    try {
      await dbGet('_healthcheck');
      dbOk = true;
    } catch {}
  }

  return res.status(200).json({
    ok: rpcOk,
    contract: SEALCAST_ADDRESS,
    rpc: { ok: rpcOk, blockNumber },
    gasSponsor: { enabled: Boolean(process.env.FUNDER_PRIVATE_KEY) },
    db: { type: db, ok: dbOk },
  });
}
