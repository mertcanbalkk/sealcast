// Zincirden okuma: blok, kayıt, mühür olayları, kargo. Tüm ekranlar buradan okur.
import { createPublicClient, http, webSocket, fallback, defineChain, parseAbiItem } from 'https://esm.sh/viem@2';
import { CHAIN, SEALCAST_ADDRESS, DEPLOY_BLOCK } from './config.js';
import { SEALCAST_ABI } from './abi.js';

export const monad = defineChain({
  id: CHAIN.id,
  name: CHAIN.name,
  nativeCurrency: { name: CHAIN.nativeSymbol, symbol: CHAIN.nativeSymbol, decimals: 18 },
  rpcUrls: { default: { http: [CHAIN.rpcHttp, CHAIN.rpcFallback] } },
  blockExplorers: { default: { name: 'Explorer', url: CHAIN.explorer } },
});

// Önce Vercel /api/rpc proxy'si (etkinlik Wi-Fi hız sınırına takılmaz), erişilemezse doğrudan RPC'ler.
const retry = { retryCount: 2, retryDelay: 250, timeout: 8_000 };
const transports = [
  ...(typeof location !== 'undefined' && /^https?:/.test(location.protocol) ? [http('/api/rpc', retry)] : []),
  http(CHAIN.rpcHttp, retry),
  http(CHAIN.rpcFallback, retry),
];
export const publicClient = createPublicClient({
  chain: monad,
  transport: fallback(transports),
});

// Blok aboneliği (eth_subscribe newHeads): tek bağlantı, sorgu yok.
const wsClient = createPublicClient({
  chain: monad,
  transport: fallback(CHAIN.rpcWs.map((u) => webSocket(u, { retryCount: 5 }))),
});

const contract = { address: SEALCAST_ADDRESS, abi: SEALCAST_ABI };

export const getLatestBlock = () => publicClient.getBlock({ blockTag: 'latest' });
export const getBlockByNumber = (n) => publicClient.getBlock({ blockNumber: BigInt(n) });

export const getRecording = (id) =>
  publicClient.readContract({ ...contract, functionName: 'getRecording', args: [BigInt(id)] });

export const getShipment = (shipmentId) =>
  publicClient.readContract({ ...contract, functionName: 'getShipment', args: [shipmentId] });

export const recordingByFirstHash = (hash) =>
  publicClient.readContract({ ...contract, functionName: 'recordingByFirstHash', args: [hash] });

const SEALED = parseAbiItem('event Sealed(uint256 indexed id, uint256 indexed index, bytes32 hash, uint32 size)');

/**
 * Bir kaydın tüm mühürleri, sırayla. RPC aralık limitine karşı parça parça okur.
 * @returns {Promise<{index:number,hash:string,size:number,blockNumber:bigint}[]>}
 */
export async function getSeals(id, fromBlock, toBlock, step = 1000n) {
  const latest = toBlock ?? (await publicClient.getBlockNumber());
  let from = BigInt(fromBlock ?? DEPLOY_BLOCK);
  const out = [];
  while (from <= latest) {
    const to = from + step - 1n > latest ? latest : from + step - 1n;
    const logs = await publicClient.getLogs({
      address: SEALCAST_ADDRESS, event: SEALED, args: { id: BigInt(id) }, fromBlock: from, toBlock: to,
    });
    for (const l of logs) {
      out.push({ index: Number(l.args.index), hash: l.args.hash, size: Number(l.args.size), blockNumber: l.blockNumber });
    }
    from = to + 1n;
  }
  return out.sort((a, b) => a.index - b.index);
}

/**
 * Yeni blokları dinler (filigran ekranı). Önce WebSocket aboneliği; o koparsa
 * saniyede bir HTTP sorgusuna düşer. Durdurmak için dönen fonksiyonu çağırın.
 */
export function watchBlocks(onBlock, _pollingInterval) {
  let stop = () => {};
  let polling = false;
  const toPolling = () => {
    if (polling) return;
    polling = true;
    stop();
    stop = publicClient.watchBlocks({ onBlock, pollingInterval: 1000, emitOnBegin: true });
  };
  try {
    stop = wsClient.watchBlocks({ onBlock, emitOnBegin: true, onError: toPolling });
  } catch {
    toPolling();
  }
  return () => stop();
}

/** Sadece blok numarası (giriş sayfasındaki canlı mühür). */
export function watchBlockNumber(onBlockNumber, onError) {
  let stop = () => {};
  let polling = false;
  const toPolling = () => {
    if (polling) return;
    polling = true;
    stop();
    stop = publicClient.watchBlockNumber({ onBlockNumber, onError, pollingInterval: 1000, emitOnBegin: true });
  };
  try {
    stop = wsClient.watchBlockNumber({ onBlockNumber, emitOnBegin: true, onError: toPolling });
  } catch {
    toPolling();
  }
  return () => stop();
}

export const txUrl = (hash) => `${CHAIN.explorer}/tx/${hash}`;
export const addressUrl = (a) => `${CHAIN.explorer}/address/${a}`;
