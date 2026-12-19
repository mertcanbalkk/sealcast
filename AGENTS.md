# AGENTS.md · Sealcast

Kodlama asistanları için proje özeti. Ayrıntılar: `README.md` (ürün, doğrulama algoritması, tehdit modeli), `GOREVLER.md` (dosya sahipliği, dallar, saatler).

## Bağlam
- Monad Blitz Kayseri hackathonu, teslim **16:30**, kod dondurma **15:30**.
- Ürün: telefonda çekilen videonun her ~1 sn'lik parçasının zincirlenmiş SHA-256 hash'ini canlı olarak Monad testnet'e mühürleyen mobil web sitesi. Satıcı paketleme + alıcı açılış kayıtları kargo ID'siyle bağlanır.
- Jüri: çalışan demo (%24), zincir gerekliliği (%20), dürüst pitch kapısı. Çalışmayan özelliği çalışıyor gibi gösterme.

## Yapı
- `contracts/` Foundry. `Sealcast.sol` + 15 test. Mühürler `Sealed(id,index,hash,size)` event'i, depoda sadece zincir başı.
- `web/` derleme adımı olmayan statik site (GitHub Pages). ES modülleri, viem `https://esm.sh/viem@2`'den.
  - Ortak modüller `web/js/`: `config.js` (adres, gaz limitleri), `chain.js` (okuma), `session.js` (oturum anahtarı, yerel nonce, `eth_sendRawTransactionSync`), `sealer.js` (kuyruk + `sealBatch`), `recorder.js`, `hashchain.js`, `code.js`, `watermark.js`, `ui.js`.
  - Sayfalar: `index`, `record`, `watermark`, `certificate`, `verify`, `shipment`. İskeletlerdeki yorumlar yapılacakları anlatır.
- `server/` opsiyonel gaz servisi. `scripts/export-abi.sh` kontrat değişince `web/js/abi.js`'i yeniler.

## Kurallar
- **Dosya sahipliği `GOREVLER.md`'de.** Sadece çalıştığın kişinin dosyalarını değiştir. Sayfaya özel stil o sayfanın `<style>` bloğuna, `app.css`'e değil.
- Zincir çağrıları sadece `chain.js` ve `session.js` üzerinden.
- Hash formatı sabit: `h_i = sha256(h_{i-1} || parça_i)`, `h_{-1} = 32 sıfır bayt`. Kayıt ve doğrulama `hashchain.js`'i paylaşır, değiştirme.
- Filigran QR formatı sabit: `SC1|<blok>|<hash'in ilk 16 hex'i>`.
- Monad ücreti gaz **limitine** göre alır: `config.js`'teki `GAS_LIMITS`'i kullan.
- Özel anahtar, `.env` commit etme. Telefonda kamera için HTTPS gerekir.
- Arayüz metinleri Türkçe, sade, aktif cümle. Tasarım dili: kraft karton, koli bandı, mor mühür mumu (`app.css` değişkenleri).

## Komutlar
```bash
cd contracts && forge test                         # kontrat testleri
forge script script/Deploy.s.sol --rpc-url monad_testnet --private-key $PRIVATE_KEY --broadcast
./scripts/export-abi.sh                            # ABI'yi web'e aktar
npx serve .                                        # yerel: http://localhost:3000/web/
```

## Sıradaki işler (öncelik sırası)
1. P0: ~~Kontrat deploy~~ (bitti: `0x6D3Fb8aCd8814fBDC3B674EC56FB3BAFF44dAcC4`). `record.html` serbest kayıt uçtan uca. `verify.html` hash zinciri + damga.
2. P1: `watermark.html`, filigran analizi (jsQR), paketleme/açılış modları, `certificate.html`, `shipment.html`, kopma testi.
3. P2: gaz servisi, şifreli link paylaşımı, passkey.
