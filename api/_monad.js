// Paylaşılan Monad Testnet RPC istemcisi ve kontrat ABI (Vercel /api/* fonksiyonları için).
// Gerçek zincir verisi okur; hiç sahte/demo veri içermez.
import { createPublicClient, http, fallback, defineChain, parseAbi, parseAbiItem } from 'viem';

export const SEALCAST_ADDRESS = '0x6D3Fb8aCd8814fBDC3B674EC56FB3BAFF44dAcC4';

export const monad = defineChain({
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

export function getTransport() {
  return fallback([
    http(process.env.RPC_URL || 'https://testnet-rpc.monad.xyz', { retryCount: 3, retryDelay: 250 }),
    http('https://rpc-testnet.monadinfra.com', { retryCount: 3, retryDelay: 250 }),
  ]);
}

export const publicClient = createPublicClient({ chain: monad, transport: getTransport() });

export const ABI = parseAbi([
  'function nextId() view returns (uint256)',
  'function getRecording(uint256 id) view returns ((address owner, uint8 role, bool finished, uint32 sealCount, uint64 codeBlock, uint64 startBlock, uint64 lastSealBlock, uint64 startedAt, uint64 finishedAt, uint64 totalBytes, bytes32 codeHash, bytes32 head, bytes32 shipmentId))',
  'function getShipment(bytes32 shipmentId) view returns ((address seller, uint256 packingId, uint256 unboxingId, uint8 outcome, uint64 reportedAt) s, (address owner, uint8 role, bool finished, uint32 sealCount, uint64 codeBlock, uint64 startBlock, uint64 lastSealBlock, uint64 startedAt, uint64 finishedAt, uint64 totalBytes, bytes32 codeHash, bytes32 head, bytes32 shipmentId) packing, (address owner, uint8 role, bool finished, uint32 sealCount, uint64 codeBlock, uint64 startBlock, uint64 lastSealBlock, uint64 startedAt, uint64 finishedAt, uint64 totalBytes, bytes32 codeHash, bytes32 head, bytes32 shipmentId) unboxing, (uint32 shipped, uint32 intact, uint32 damaged) seller)',
]);

export const SEALED_EVENT = parseAbiItem(
  'event Sealed(uint256 indexed id, uint256 indexed index, bytes32 hash, uint32 size)',
);

export function serializeRecording(id, r) {
  return {
    id: String(id),
    owner: r.owner,
    role: Number(r.role),
    finished: Boolean(r.finished),
    sealCount: Number(r.sealCount),
    codeBlock: String(r.codeBlock),
    startBlock: String(r.startBlock),
    lastSealBlock: String(r.lastSealBlock),
    startedAt: Number(r.startedAt),
    finishedAt: Number(r.finishedAt),
    totalBytes: String(r.totalBytes),
    codeHash: r.codeHash,
    head: r.head,
    shipmentId: r.shipmentId,
  };
}
