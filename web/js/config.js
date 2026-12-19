// Tek yapılandırma dosyası. Deploy sonrası sadece SEALCAST_ADDRESS değişir.

export const CHAIN = {
  id: 10143, // Monad testnet. Docs'tan doğrulayın.
  name: 'Monad Testnet',
  rpcHttp: 'https://testnet-rpc.monad.xyz',
  rpcFallback: 'https://rpc-testnet.monadinfra.com', // MetaMask/Blitz'in kullandığı RPC
  // Yeni bloklar sorguyla değil abonelikle gelir: açık RPC'lerin hız sınırına takılmaz.
  rpcWs: ['wss://rpc-testnet.monadinfra.com', 'wss://testnet-rpc.monad.xyz'],
  explorer: 'https://testnet.monadscan.com',
  nativeSymbol: 'MON',
};

// Monad testnet'e Remix + MetaMask ile deploy edildi (19 Aralık 2026).
export const SEALCAST_ADDRESS = '0x6D3Fb8aCd8814fBDC3B674EC56FB3BAFF44dAcC4';

// Log aramalarında alt sınır. Deploy'dan hemen önceki faucet işleminin bloğu (güvenli alt sınır).
export const DEPLOY_BLOCK = 89_469_002n;

// Gaz servisi (opsiyonel). Boşsa kayıt ekranı kullanıcıdan MON göndermesini ister.
export const GAS_SERVICE_URL = '';

// Monad ücreti gaz limitine göre alır: limitleri ölçülen değerlere yakın tutun
// (forge test --isolate --gas-report).
export const GAS_LIMITS = {
  start: 130_000n,
  startUnboxing: 150_000n,
  seal: 60_000n,
  sealBatchBase: 40_000n, // + parça başına
  sealBatchPerChunk: 20_000n,
  finish: 60_000n,
  reportOutcome: 80_000n,
};

export const RECORDING = {
  chunkMs: 1000, // MediaRecorder timeslice
  maxBatch: 32, // kontrattaki MAX_BATCH ile aynı
  codeMaxAgeBlocks: 256, // kontrattaki MAX_CODE_AGE
  approxBlockMs: 400, // geri sayım için yaklaşık blok süresi
};

// Filigran QR formatı: SC1|<blok>|<hash'in ilk 16 hex'i>
export const WATERMARK = {
  prefix: 'SC1',
  hashPrefixLen: 16,
  sampleEverySec: 1,
};
