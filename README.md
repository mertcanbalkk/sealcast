# 🔒 Sealcast

**Every second, sealed on Monad.**
Telefonla çektiğin videonun her saniyesini canlı olarak Monad'a mühürleyen web uygulaması. Videonun **ne zaman çekildiği** ve **sonradan değiştirilmediği**, satıcı ile alıcı dahil herkesin kendi başına doğrulayabileceği şekilde kanıtlanır.

Monad Blitz Kayseri · 19 Aralık 2026

**Canlı uygulama:** [sealcast-three.vercel.app](https://sealcast-three.vercel.app)  
**Kontrat (Monad testnet):** [`0x6D3Fb8aCd8814fBDC3B674EC56FB3BAFF44dAcC4`](https://testnet.monadscan.com/address/0x6D3Fb8aCd8814fBDC3B674EC56FB3BAFF44dAcC4)

---

## 1. Problem

İnternetten aldığın ürün kırık geliyor. Kargoyu açarken video çekmişsin, satıcıya gönderiyorsun. Cevap: *"Video sonradan çekilmiş, kurgulanmış, ürünü siz kırmışsınız."*

Video var ama **kanıt değeri yok**:
- Ne zaman çekildiği gösterilemiyor.
- Kesilip biçilmediği gösterilemiyor.
- Ürünün satıcıdan sağlam çıktığı da gösterilemiyor, o yüzden kavga alıcı ile satıcı arasında kilitleniyor ve kargonun sorumluluğu hiç konuşulmuyor.

**Kullanıcılar:** Online alışveriş yapan alıcılar, küçük e-ticaret satıcıları. İkinci aşamada araç kiralama, ev teslimi, kaza anı ve usta işleri.

## 2. Çözüm: üç katmanlı kanıt

| Katman | Ne yapılıyor | Ne kanıtlanıyor |
|---|---|---|
| **Başlangıç kodu** | Kayıt, Monad'ın son bloklarından birinin hash'inden üretilen bir kodla açılır (ör. `ERCİYES-4821`). Kullanıcı kodu kameraya okur. | Video bu bloktan **önce** çekilmiş olamaz. |
| **Saniyelik mühür** | Her video parçasının zincirlenmiş hash'i `h_i = sha256(h_{i-1} ‖ parça_i)` kayıt sırasında Monad'a yazılır. | Hiçbir parça, mühürlendiği bloktan **sonra** değiştirilemez. Bir saniye silinirse veya değişirse zincir o noktadan itibaren kırılır. |
| **Zincir filigranı** | Kadrajdaki ikinci ekran her yeni blokta (~0,3 sn) değişen bir QR gösterir. Doğrulayıcı her saniyeden bir kare okuyup QR'ı zincirle karşılaştırır. | Videonun **her saniyesi** iki yönden zamana kilitlenir. Önceden çekilmiş görüntü araya eklenemez. |

Ek olarak:
- **İki taraflı mühür:** Satıcı paketlerken kayıt yapar ve kontrat bir **kargo ID'si** üretir. Bu ID QR olarak koli bandına yapıştırılır. Alıcı aynı ID ile açılış kaydı yapar. Böylece "sağlam paketlendi → kutu açılmadan geldi → kamera önünde kırık çıktı" zinciri kurulur ve hasar **kargoda** oluşmuş olarak görünür.
- **Zincir üstü satıcı sicili:** Alıcı açılıştan sonra "sağlam / hasarlı" bildirir. Kontrat her satıcı için *gönderilen / sağlam / hasarlı* sayılarını tutar.

## 3. Neden blokzincir, neden Monad?

**Neden zincir:** Sealcast bir **tarafsız şahit**. Kayıtları kendi veritabanımızda tutsak satıcı "uygulama müşteriyle anlaşıp tarihleri değiştirmiş" der ve haklı olur. Monad'da **biz dahil** kimse yazılmış bir mühürü değiştiremez, geriye tarihleyemez ya da silemez. Herkes kontrat adresine bakıp kendisi doğrular. Zincir burada ödeme aracı değil, ürünün kendisi.

**Neden Monad:**
- **0,3 sn blok:** Filigran ancak bloklar saniyeden kısa sürede çıktığında anlamlı. 12 saniyelik blokla filigran 12 saniyede bir değişir ve işe yaramaz.
- **0,6 sn kesinlik + `eth_sendRawTransactionSync`:** Ekrandaki 🔒 sayacı gerçekten zincirden dönen onaylarla ilerler.
- **Yüksek kapasite:** Saniyede bir işlem atan binlerce eşzamanlı kayıt (bkz. bölüm 8).

## 4. Akışlar

### 4.1 Tek kayıt
1. Uygulama son bloğu okur ve `ERCİYES-4821` kodunu gösterir. Geri sayım: kod ~75 saniye geçerli (kontrat yalnızca son 256 bloğa bakabilir).
2. `start(codeBlock, false)` → kayıt ID'si.
3. `MediaRecorder` ~1 sn'lik parçalar üretir. Her parça hash'lenir ve `seal(id, i, h_i, boyut)` gönderilir. Ağ koparsa parçalar kuyrukta bekler ve sonra `sealBatch` ile toplu gönderilir.
4. `finish(id)`, ardından sertifika sayfası açılır.

### 4.2 Kargo (iki taraflı)
1. **Satıcı:** `start(codeBlock, true)` → kayıt + **kargo ID'si**. Ürünü sağlam gösterip paketler ve kaydı bitirir. Kargo ID'si QR etiketi olarak koliye yapıştırılır.
2. **Alıcı:** Kaydı, bant sağlamken QR'ı kameraya göstererek başlatır: `startUnboxing(codeBlock, kargoId)`. Satıcı kendi kargosunu açamaz ve bir kargo yalnızca bir kez açılabilir.
3. **Alıcı:** `finish`, ardından `reportOutcome(kargoId, hasarlı?)`.
4. **Herkes:** Kargo sayfasında iki video yan yana, doğrulama sonuçları ve satıcı sicili.

### 4.3 Şifreli IPFS paylaşımı (isteğe bağlı)
Sertifika sayfasındaki "Şifreli link oluştur" düğmesi videoyu telefonda AES-256-GCM ile şifreler ve yalnızca şifreli hâlini IPFS'e yükler. Anahtar linkin `#` kısmındadır, sunucuya gitmez. Linki açan kişinin tarayıcısı videoyu indirir, çözer ve Monad'daki mühürlerle karşılaştırır. Linki alan herkes videoyu izleyebilir. CID zincire yazılmaz, yalnızca linkte durur.

Vercel ortam değişkenleri: `PINATA_JWT` (zorunlu), `PINATA_GATEWAY` (önerilir, ör. `ornek.mypinata.cloud`). `PINATA_JWT` yoksa düğme görünmez.

### 4.4 Çekim rehberi ve barkod
Paketleme ve açılış kayıtlarında ekran 5 adımı sırayla gösterir (ürün her açıdan, ürün barkodu, kutulama, bantlama, kargo barkodu; alıcıda kapalı kutudan ürünün son hâline kadar). Barkod adımlarında barkod cihazda okunur. Satıcının okuttuğu kargo barkodu koli etiketine eklenir, alıcının okuttuğuyla karşılaştırılır. Adımları kullanıcı işaretler, uygulama görüntüyü yorumlamaz. Okunan barkod zincire ayrıca yazılmaz; barkodun göründüğü video mühürlüdür.

## 5. Doğrulama algoritması

Doğrulama sayfası tamamen istemci tarafında çalışır. Sunucuya güvenmek gerekmez.

1. **Kaydı bul:** Kayıt ID'si sertifika linkinden ya da indirilen dosyanın adından (`sealcast-<id>.webm`) gelir. Kullanıcı ID'yi bilmiyorsa, doğrulayıcı ilk parça hash'ini `recordingByFirstHash` ile eşleyerek kaydı bulabilir. Bu aynı zamanda aynı videonun ikinci bir kayıt olarak sunulmasını engeller.
2. **Mühür zinciri:** `Sealed` olayları `eth_getLogs` ile okunur (kaydın `startBlock` bloğundan itibaren). Dosya bu boyutlara göre bölünür ve zincir yeniden hesaplanır. İlk tutmayan parça → 🔴 *"N. saniyeden itibaren değiştirilmiş"*. Dosya boyutu `totalBytes` ile eşleşmeli ve son hash `head` ile aynı olmalı.
3. **Başlangıç kodu:** `codeHash` zincirden okunur ve aynı kelime-kod üretilir. İzleyen kişi videonun başında bu kodun söylendiğini görür.
4. **Filigran (otomatik):** Videonun her saniyesinden bir kare alınır ve QR okunur (jsQR). Okunan her `(blok b, hash öneki)` için:
   - `eth_getBlockByNumber(b)` hash öneki tutuyor mu? → filigran sahte değil.
   - `b ≥ codeBlock` mi? → kayıt başladıktan sonra çekilmiş.
   - `b ≤ ilgili parçanın mühür bloğu` mu (±1 parça tolerans)? → kare mühürden önce kaydedilmiş.
   - Bloklar zamanla artıyor mu, saniyede ~3 blok hızıyla mı? Geriye atlama ya da büyük boşluk → 🟠 *"N. saniyede kesinti / ekleme şüphesi"*.
   - Sonuç: *"86/90 saniye filigranla doğrulandı · 4 kare okunamadı"*.
5. **Kargo görünümü:** `getShipment(kargoId)` ile paketleme ve açılış kayıtları, sonuç ve satıcı sicili okunur.

### Filigran QR formatı
```
SC1|<blokNumarası>|<blokHash'inin ilk 16 hex karakteri>
```
Filigran ekranı, Monad'ın yeni blok aboneliğini (WebSocket `newHeads`) ya da kısa aralıklı yoklamayı kullanıp her blokta QR'ı yeniler. Ekranda ayrıca büyük harflerle blok numarası ve blok başına değişen bir renk gösterilir, böylece video insan gözüyle de kontrol edilebilir.

## 6. Tehdit modeli

| Saldırı | Savunma | Durum |
|---|---|---|
| Videoyu sonradan kesmek / bir saniyeyi değiştirmek | Hash zinciri kırılır, doğrulama ilk bozuk parçayı gösterir | ✅ |
| Videoyu sonradan çekip eski tarihli göstermek | Başlangıç kodu ve filigran blokları videonun içinde | ✅ |
| Kod okunduktan sonra önceden çekilmiş görüntü eklemek | Filigran: eklenen karelerde güncel blok QR'ı yok ya da sıralama bozuk | ✅ (filigran ekranı kadrajdaysa) |
| Aynı videoyu iki farklı kayıt olarak göstermek | `recordingByFirstHash`: ilk parça yalnızca bir kez mühürlenebilir | ✅ |
| Başkasının kaydına mühür eklemek | Yalnızca kayıt sahibinin anahtarı mühür atabilir | ✅ |
| Kayıt bittikten sonra ekleme | `finish` sonrası kontrat reddeder | ✅ |
| Satıcının kendi kargosunu "sağlam açıldı" diye kapatması | `SellerCannotUnbox` | ✅ (aynı kişinin ikinci cüzdanı hariç, bkz. sınırlar) |
| Mühür işlemlerini kesip kaydı bozmak (ağ kopması) | Telefonda kuyruk + `sealBatch` | ✅ |
| Gaz sunucusunun sahte mühür atması | Sunucu yalnızca gaz için küçük miktarda MON gönderir. Mühürleri telefondaki oturum anahtarı imzalar | ✅ |
| Kayıttan önce kırılmış ürün | Satıcının paketleme kaydı + bant QR'ı + kesintisiz açılış | ⚠️ Kutu dışarıdan ezildiyse sorumlu belirsiz |
| Ekranı filme çekmek (önceden hazırlanmış video + canlı kod) | Filigran ekranı ikinci cihazda, bloklar canlı değişiyor | ⚠️ Derin sahtecilik tamamen dışlanamaz |

## 7. Bilinen sınırlar (sunumda açıkça söylenecek)
- Sealcast videonun **dürüst** olduğunu kanıtlar. Videoda görünen olayın yorumu izleyene kalır.
- WhatsApp gibi uygulamalar videoyu yeniden sıkıştırır. Orijinal dosya ya da Sealcast linki paylaşılmalı.
- Satıcı sicili, aynı kişinin ikinci bir cüzdanla kendine sahte "sağlam" kargo göndermesine açık. Kimlik (passkey/mera) ve platform entegrasyonu sonraki aşama.
- Hukuki geçerlilik iddia etmiyoruz. Satıcıya ve platforma sunulabilecek, herkesin doğrulayabileceği bir kanıt üretiyoruz.

## 8. Gaz ve ölçek (ölçülen)

Foundry `--isolate` ile ölçüldü, işlem başı toplam gaz:

| İşlem | Gaz |
|---|---|
| `start` | ~100.700 |
| `seal` (tek parça) | ~44.000–47.000 |
| `sealBatch` (3 parça) | ~54.800 → parça başı ~18.300 |
| `finish` | ~37.600 |

Mühürler depolamaya değil **event** olarak yazılıyor. Depolamada yalnızca zincirin son hash'i tutuluyor.

Monad'ın ~500M gaz/sn kapasitesiyle teorik üst sınır: saniyede ~11.000 tekil mühür, 3'lü batch ile ~27.000 eşzamanlı kayıt. Bu, zincirin tamamının yalnızca Sealcast'e ayrıldığı varsayımıyla hesaplanmış teorik bir rakam. Ethereum L1'in ~5M gaz/sn kapasitesinde bu sayı ~100 kayıt.

> Not: Monad işlem ücretini harcanan gaz yerine **gaz limitine** göre alıyor. İstemci her mühür işlemi için gaz limitini ölçülen değere yakın sabitlemeli.

## 9. Mimari

```
┌──────────── Telefon (web) ────────────┐        ┌───────── Monad testnet ─────────┐
│ Kamera → MediaRecorder (~1 sn parça)  │        │ Sealcast.sol                    │
│ sha256 zinciri → mühür kuyruğu ───────┼──tx───▶│  start / startUnboxing          │
│ Oturum anahtarı (imza)                │        │  seal / sealBatch / finish      │
│ eth_sendRawTransactionSync            │◀─rcpt──┤  reportOutcome                  │
└───────────────────────────────────────┘        │  events: Started/Sealed/...     │
┌──── İkinci ekran: filigran ───────────┐        └──────────────▲──────────────────┘
│ newHeads → QR(SC1|blok|hash) her blok │◀── blok başlıkları ──┘
└───────────────────────────────────────┘
┌──── Doğrulama (tarayıcı) ─────────────┐   eth_getLogs, eth_getBlockByNumber
│ dosya → parçalar → hash zinciri       │──────────────────────▶ (sadece okuma)
│ kareler → jsQR → blok kontrolü        │
└───────────────────────────────────────┘
┌──── Gaz servisi (opsiyonel) ──────────┐
│ Yeni oturum anahtarına küçük MON      │  ← kanıtın parçası değil, sadece gaz
│ IP başına limit, günlük tavan         │
└───────────────────────────────────────┘
```

## 10. Ekranlar

| Ekran | İçerik |
|---|---|
| **Kayıt** | Mod seçimi (kargo aç / paketle / serbest + QR okut / manuel ID), kamera çevirme, başlangıç kodu ve geri sayım, 🔒 sayacı, mühür onay süresi (ms), kuyruk durumu |
| **Filigran** | Tam ekran QR + blok numarası + blok rengi, ikinci cihazda açılır |
| **Sertifika** | Tarih, mühür sayısı, toplam boyut, zincirdeki mühür listesi, JSON kanıt indirme, explorer linki, paylaşım linki, videoyu indir, kargo etiketi QR'ı (paketlemede) |
| **Doğrulama** | Sürükle-bırak / cihazdan hızlı seçim → 🟢 / 🔴 / 🟠, tıklanabilir saniye çizelgesi (mühür + filigran), 1 bayt kurgu testi |
| **Kargo** | QR okutma veya kargo ID ile paketleme ve açılış videoları yan yana, sağlam/hasarlı bildirimi, satıcı sicili |
| **Hesabım** | Kullanıcı girişi / kayıt (PBKDF2 deterministik oturum veya MetaMask), kalan mühürleme hakkı, satıcı sicili, bu cihazdaki kayıtlar |

## 11. Teknoloji

- **Kontrat:** Solidity 0.8.28, Foundry (`contracts/`)
- **Backend API:** Vercel Serverless Functions (`api/`), viem (gerçek Monad testnet verisi + edge cache, sıfır sahte veri)
- **Web:** Mobil öncelikli PWA (HTML + ES Modules), viem, jsQR, `qrcode` (`web/`)
- **Hash:** Tarayıcı WebCrypto SHA-256
- **Ağ:** Monad testnet (`eth_sendRawTransactionSync` + WebSocket `newHeads`)

## 12. Repo yapısı

```
sealcast/
├── index.html                 → web/ sayfasına yönlendirir
├── vercel.json                → Vercel `/` → `/web/index.html` yönlendirmesi
├── package.json               → Vercel serverless API bağımlılıkları (`viem`)
├── api/                       Vercel Serverless backend (gerçek zincir verisi)
│   ├── _monad.js              paylaşılan Monad RPC istemcisi + ABI
│   ├── stats.js               GET /api/stats — toplam kayıt, son kayıtlar, blok/gaz
│   ├── recording.js           GET /api/recording?id=N&seals=1 — kayıt + Sealed logları
│   ├── shipment.js            GET /api/shipment?s=0x... — kargo + satıcı sicili
│   ├── ipfs.js                GET/POST /api/ipfs — şifreli paylaşım için kısa ömürlü Pinata yükleme adresi
│   └── fund.js                GET/POST /api/fund — opsiyonel otomatik gaz sponsoru
├── contracts/                 Foundry projesi
│   ├── src/Sealcast.sol       kontrat
│   ├── test/Sealcast.t.sol    15 test
│   └── script/Deploy.s.sol    Monad testnet deploy
├── web/                       mobil öncelikli PWA, derleme adımı yok
│   ├── index.html             giriş: canlı blok mührü + son Monad kayıtları
│   ├── record.html            kayıt: mod seçici, kod, kamera, 🔒 sayacı, kuyruk
│   ├── watermark.html         ikinci ekran: blok QR'ı + renk
│   ├── certificate.html       sertifika, mühür listesi, JSON kanıt + koli etiketi QR'ı
│   ├── verify.html            sürükle-bırak doğrulama + çizelge + 1 bayt kurgu testi
│   ├── shipment.html          QR okutma, paketleme + açılış yan yana, satıcı sicili
│   ├── account.html           giriş/kayıt, kayıt hakkı, satıcı sicili, yerel kayıtlar
│   ├── icon.svg               uygulama ikonu (mühür mumu)
│   ├── manifest.webmanifest   ana ekrana ekleme (PWA)
│   ├── css/app.css            tek stil dosyası
│   └── js/                    ortak modüller (`account`, `chain`, `session`, `sealer`, `recorder`, `hashchain`, `evidence`, `guide`, `ipfs`, `wmscan`, `watermark`, `qrscan`, `videostore`, `code`, `config`, `abi`, `ui`)
├── server/                    bağımsız Node gaz servisi (alternatif)
└── scripts/export-abi.sh      kontrat değişince web/js/abi.js'i yeniler
```

**Kurallar:** Sayfalar ortak modülleri kullanır, zincir çağrısı sadece `chain.js`, `session.js` ve `api/` içinde yapılır. Kontrat değişirse `scripts/export-abi.sh` çalıştırılır. `.env` ve özel anahtarlar asla commit edilmez.

**Vercel kurulumu:** Repoyu Vercel'e bağlayıp deploy edin. Otomatik ücretsiz kayıt hakkı (`/api/fund`) için Vercel **Settings → Environment Variables** kısmına `FUNDER_PRIVATE_KEY` ekleyin.

**Yerelde çalıştırma:** `npx serve .` → `http://localhost:3000/web/`. Telefonda kamera için HTTPS gerekli.

## 13. Öncelikler (16:30 teslim)

| Öncelik | İş |
|---|---|
| **P0** (demo için şart) | Kontrat deploy · kayıt ekranı (kod, kamera, saniyelik mühür, sayaç) · doğrulama (hash zinciri, 🟢/🔴) |
| **P1** (fark yaratan) | Filigran ekranı + otomatik filigran doğrulaması · kargo akışı + satıcı sicili · mühür kuyruğu / `sealBatch` |
| **P2** (vakit kalırsa) | Gaz servisi · şifreli link paylaşımı (anahtar URL `#` kısmında) · passkey (mera) |

## 14. İş bölümü (3 kişi)

| Kişi | Görev |
|---|---|
| 1 | Kontrat deploy, viem istemcisi (`sealcast.js`: start/seal/sealBatch/finish/okuma), mühür kuyruğu, gaz servisi |
| 2 | Kayıt ekranı + filigran ekranı |
| 3 | Doğrulama + sertifika + kargo ekranı, demo videosu, teslim |

## 15. 90 saniyelik demo

| Süre | Ekranda |
|---|---|
| 0–10 sn | "Kırık ürün geldi, video çektim, satıcı 'kurgu' dedi." |
| 10–25 sn | Satıcı paketliyor: kod, sayaç, kargo QR etiketi koliye |
| 25–45 sn | Alıcı açıyor: arkada filigran ekranı, bant QR'ı gösteriliyor, kutu açılıyor, ürün kırık. Mühür sayacı ve onay süresi akıyor |
| 45–60 sn | Kargo sayfası: iki video, 🟢 iki kayıt da orijinal, "86/90 saniye filigranla doğrulandı", hasar bildirimi ve satıcı sicili |
| 60–75 sn | Videodan 1 saniye kesiliyor → 🔴 "8. saniyeden itibaren değiştirilmiş" |
| 75–85 sn | Explorer'da mühürler, gaz ve ölçek rakamı |
| 85–90 sn | "Herkesin cebinde bir kamera var, kimsenin cebinde bir şahit yok. Sealcast her videoya şahit ekler." |

## 16. Jüri kriterleriyle eşleşme

| Kriter | Karşılığı |
|---|---|
| Execution (%24) | Uçtan uca çalışan kayıt → mühür → doğrulama, 15 kontrat testi |
| On-chain necessity / Monad fit (%20) | Tarafsız şahit = zincir. Saniyelik mühür ve 0,3 sn filigran yalnızca Monad hızında anlamlı |
| Problem & promise (%16) | Herkesin yaşadığı kargo kavgası. Kargo ve satıcı sicili ile platform entegrasyonuna açık |
| Originality (%12) | Canlı saniyelik mühür + makinenin okuduğu blok filigranı + satıcı-alıcı eşleşmesi |
| Presentation (%8) | Bölüm 7'deki sınırlar videoda açıkça söyleniyor |

## Kontrat
Ayrıntılar ve deploy komutu: [`contracts/README.md`](contracts/README.md)
