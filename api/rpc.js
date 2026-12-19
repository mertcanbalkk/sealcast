// POST /api/rpc — Monad Testnet JSON-RPC proxy (Vercel IP'sinden gönderir, etkinlik Wi-Fi hız sınırını aşar).
// Tüm işlemler telefonda imzalanmış ham (raw) işlemlerdir; bu katman veriyi değiştiremez.

const UPSTREAMS = [
  process.env.RPC_URL || 'https://testnet-rpc.monad.xyz',
  'https://rpc-testnet.monadinfra.com',
];

// Yalnızca hata alanına bakılır: başarılı cevaptaki hash'lerde de "429" geçebilir.
// Onu hız sınırı sanmak, zincire yazılmış işlemi yeniden gönderip kullanıcıya hata döndürür.
function isRateLimited(status, text) {
  if (status === 429) return true;
  const limited = (s) => /rate limit|too many requests|\b429\b/i.test(s);
  try {
    const body = JSON.parse(text);
    return (Array.isArray(body) ? body : [body]).some((r) => r?.error && limited(JSON.stringify(r.error)));
  } catch {
    return limited(text);
  }
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
  let lastStatus = 502;
  let lastText = JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'RPC erişilemedi' } });

  // Her iki RPC'yi dene; biri 429 veya 5xx verirse anında diğerine geç
  for (let round = 0; round < 2; round++) {
    for (const url of UPSTREAMS) {
      try {
        const r = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
          signal: AbortSignal.timeout(8_000),
        });
        const text = await r.text();
        lastStatus = r.status;
        lastText = text;
        if (r.ok && !isRateLimited(r.status, text)) {
          res.setHeader('content-type', 'application/json');
          res.setHeader('cache-control', 'no-store');
          return res.status(200).send(text);
        }
      } catch {}
    }
    if (round === 0) await new Promise((r) => setTimeout(r, 300));
  }

  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  return res.status(lastStatus).send(lastText);
}
