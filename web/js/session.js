// Oturum anahtarı: kullanıcı cüzdan görmez. Mühürleri bu anahtar imzalar.
// Nonce yerelde tutulur, böylece bir işlemin cevabını beklemeden sıradaki imzalanabilir.
// Gönderim eth_sendRawTransactionSync ile yapılır: makbuz tek çağrıda döner.
import { encodeFunctionData } from 'https://esm.sh/viem@2';
import { generatePrivateKey, privateKeyToAccount } from 'https://esm.sh/viem@2/accounts';
import { publicClient } from './chain.js';
import { CHAIN, SEALCAST_ADDRESS } from './config.js';
import { SEALCAST_ABI } from './abi.js';

const KEY = 'sealcast.sessionKey';

export class Session {
  constructor(pk) {
    this.account = privateKeyToAccount(pk);
    this.address = this.account.address;
    this.nonce = null;
    this.maxFeePerGas = null;
  }

  /** Aynı tarayıcıda tek anahtar. Kayıt sahibi bu adres olur. */
  static load() {
    let pk = null;
    try { pk = localStorage.getItem(KEY); } catch {}
    if (!pk) {
      pk = generatePrivateKey();
      try { localStorage.setItem(KEY, pk); } catch {}
    }
    return new Session(pk);
  }

  async init() {
    try {
      const res = await fetch(`/api/account-state?address=${this.address}`, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const d = await res.json();
        this.nonce = Number(d.nonce);
        this.maxFeePerGas = BigInt(d.gasPrice) * 2n;
        this.maxPriorityFeePerGas = 2_000_000_000n;
        this._lastBalance = BigInt(d.balance);
        return;
      }
    } catch {}
    const [nonce, gp] = await Promise.all([
      publicClient.getTransactionCount({ address: this.address, blockTag: 'pending' }),
      publicClient.getGasPrice(),
    ]);
    this.nonce = nonce;
    this.maxFeePerGas = gp * 2n; // tavan: ani artışlara pay, ödenen bu değil
    // Bahşiş küçük tutulur: Monad gaz limitine göre ücret aldığı için
    // yüksek bahşiş her mühürün maliyetini katlar.
    this.maxPriorityFeePerGas = 2_000_000_000n; // 2 gwei
  }

  async balance() {
    try {
      const res = await fetch(`/api/account-state?address=${this.address}`, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const d = await res.json();
        return BigInt(d.balance);
      }
    } catch {}
    return publicClient.getBalance({ address: this.address });
  }

  /**
   * Kontrat çağrısını imzalar ve gönderir.
   * @returns {Promise<{receipt:any, ms:number}>} makbuz ve onay süresi
   */
  async call(functionName, args, gas) {
    if (this.nonce === null) await this.init();
    const nonce = this.nonce++;
    const data = encodeFunctionData({ abi: SEALCAST_ABI, functionName, args });
    const serialized = await this.account.signTransaction({
      chainId: CHAIN.id,
      type: 'eip1559',
      to: SEALCAST_ADDRESS,
      data,
      nonce,
      gas,
      maxFeePerGas: this.maxFeePerGas,
      maxPriorityFeePerGas: this.maxPriorityFeePerGas,
    });
    const t0 = performance.now();
    try {
      let receipt;
      try {
        receipt = await publicClient.request({ method: 'eth_sendRawTransactionSync', params: [serialized] });
      } catch (e) {
        // RPC sync yöntemini desteklemiyorsa klasik gönderim + makbuz bekleme
        if (e?.code !== -32601 && !/method not found/i.test(e?.message || '')) throw e;
        const hash = await publicClient.request({ method: 'eth_sendRawTransaction', params: [serialized] });
        receipt = await publicClient.waitForTransactionReceipt({ hash, pollingInterval: 150 });
      }
      const ms = Math.round(performance.now() - t0);
      if (receipt.status !== '0x1' && receipt.status !== 'success') throw new Error(`${functionName} reddedildi`);
      return { receipt, ms };
    } catch (e) {
      // Nonce kaymasın: zincirdeki değeri yeniden oku
      this.nonce = null;
      throw e;
    }
  }
}
