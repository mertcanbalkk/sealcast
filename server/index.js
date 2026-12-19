// Sealcast gaz servisi (opsiyonel).
// Tek işi: yeni oturum adresine, bir kereliğine küçük miktarda test MON göndermek.
// Mühür ATMAZ, kanıtın parçası değildir. Mühürleri telefondaki oturum anahtarı imzalar.
import http from 'node:http';
import { createWalletClient, createPublicClient, http as rpc, parseEther, isAddress, defineChain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const env = process.env;
const chain = defineChain({
  id: Number(env.CHAIN_ID || 10143),
  name: 'Monad Testnet',
  nativeCurrency: { name: 'MON', symbol: 'MON', decimals: 18 },
  rpcUrls: { default: { http: [env.RPC_URL || 'https://testnet-rpc.monad.xyz'] } },
});
const account = privateKeyToAccount(env.FUNDER_PRIVATE_KEY);
const wallet = createWalletClient({ account, chain, transport: rpc() });
const pub = createPublicClient({ chain, transport: rpc() });

const DRIP = parseEther(env.DRIP_MON || '0.5');
const CAP = parseEther(env.DAILY_CAP_MON || '10');
const funded = new Set(); // adres başına bir kez
const perIp = new Map(); // IP başına günde 5
let spentToday = 0n;
let day = new Date().toDateString();

function json(res, code, body) {
  res.writeHead(code, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
  });
  res.end(JSON.stringify(body));
}

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  if (req.method !== 'POST' || req.url !== '/fund') return json(res, 404, { error: 'not found' });

  if (new Date().toDateString() !== day) { day = new Date().toDateString(); spentToday = 0n; perIp.clear(); }
  let body = '';
  for await (const c of req) body += c;
  let parsed;
  try { parsed = JSON.parse(body || '{}'); }
  catch { return json(res, 400, { error: 'geçersiz JSON' }); }
  const { address } = parsed;
  const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress;

  if (!isAddress(address || '')) return json(res, 400, { error: 'geçersiz adres' });
  if (funded.has(address.toLowerCase())) return json(res, 200, { ok: true, already: true });
  if ((perIp.get(ip) || 0) >= 5) return json(res, 429, { error: 'IP limiti' });
  if (spentToday + DRIP > CAP) return json(res, 429, { error: 'günlük tavan doldu' });

  try {
    const hash = await wallet.sendTransaction({ to: address, value: DRIP });
    await pub.waitForTransactionReceipt({ hash });
    funded.add(address.toLowerCase());
    perIp.set(ip, (perIp.get(ip) || 0) + 1);
    spentToday += DRIP;
    json(res, 200, { ok: true, hash });
  } catch (e) {
    json(res, 500, { error: e.shortMessage || e.message });
  }
}).listen(Number(env.PORT || 8787), () => console.log('gaz servisi hazır, adres:', account.address));
