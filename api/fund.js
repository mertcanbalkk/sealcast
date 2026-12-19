// Vercel Serverless Gaz Sponsoru: POST /api/fund { address }
// Yeni oturum cüzdanına otomatik test MON gönderir, böylece kullanıcı "MON gönder" ekranı görmez.
import { createWalletClient, createPublicClient, http, fallback, parseEther, isAddress, defineChain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const monad = defineChain({
  id: Number(process.env.CHAIN_ID || 10143),
  name: 'Monad Testnet',
  nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        process.env.RPC_URL || 'https://testnet-rpc.monad.xyz',
        'https://rpc-testnet.monadinfra.com',
      ],
    },
  },
});

const DRIP = parseEther(process.env.DRIP_MON || '0.5');
const MIN_BALANCE = parseEther(process.env.MIN_BALANCE_MON || '0.3');

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    return res.status(200).json({ enabled: Boolean(process.env.FUNDER_PRIVATE_KEY) });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const pk = process.env.FUNDER_PRIVATE_KEY;
  if (!pk) return res.status(503).json({ error: 'Gaz sponsoru yapılandırılmamış (FUNDER_PRIVATE_KEY eksik).' });

  const address = req.body?.address;
  if (!isAddress(address || '')) return res.status(400).json({ error: 'Geçersiz adres' });

  const transport = fallback([
    http(process.env.RPC_URL || 'https://testnet-rpc.monad.xyz', { retryCount: 3 }),
    http('https://rpc-testnet.monadinfra.com', { retryCount: 3 }),
  ]);
  const pub = createPublicClient({ chain: monad, transport });

  try {
    // Zaten yeterli bakiyesi varsa tekrar gönderme
    const bal = await pub.getBalance({ address });
    if (bal >= MIN_BALANCE) return res.status(200).json({ ok: true, already: true });

    const account = privateKeyToAccount(pk.startsWith('0x') ? pk : `0x${pk}`);
    const wallet = createWalletClient({ account, chain: monad, transport });
    const hash = await wallet.sendTransaction({ to: address, value: DRIP });
    await pub.waitForTransactionReceipt({ hash, pollingInterval: 250 });
    return res.status(200).json({ ok: true, hash });
  } catch (e) {
    return res.status(500).json({ error: e?.shortMessage || e?.message || 'Gönderim hatası' });
  }
}
