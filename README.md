# Sealcast

Telefonla çekilen videoyu saniye saniye Monad'a mühürleyen web uygulaması. Videonun ne zaman çekildiğini ve sonradan değiştirilmediğini herkes kendi başına doğrulayabilir.

[Uygulama](https://sealcast-three.vercel.app) · [Kontrat](https://testnet.monadscan.com/address/0x6D3Fb8aCd8814fBDC3B674EC56FB3BAFF44dAcC4) · [Teknik notlar](docs/teknik.md)

## Neden

Kargodan kırık ürün çıktığında alıcının çektiği video çoğu zaman işe yaramaz. Satıcı videonun sonradan çekildiğini ya da kurgulandığını söyler, aksini göstermek zordur.

Sealcast'te satıcı paketlerken, alıcı da kutuyu açarken kayıt yapar. İki kayıt aynı kargo numarasına bağlanır ve mühürler zincirde durduğu için taraflardan biri ya da biz sonradan değiştiremeyiz.

## Nasıl çalışır

1. Kayıt, son Monad bloğundan üretilen bir kodla başlar. Video bu koddan önce çekilmiş olamaz.
2. Video yaklaşık birer saniyelik parçalara bölünür. Her parçanın hash'i bir öncekine bağlanır ve çekim sürerken zincire yazılır.
3. Doğrulama sayfası dosyadan aynı hash'leri yeniden hesaplar. Bir parça değişmişse hangi saniyeden itibaren bozulduğunu gösterir.

İstenirse kadraja ikinci bir ekran konur. Bu ekrandaki QR her blokta değişir ve videonun her saniyesini zamana bağlar.

Videolar zincire yazılmaz, çeken telefonda kalır. Kullanıcı isterse videoyu şifreleyip IPFS üzerinden link olarak paylaşabilir.

## Kurulum

```bash
git clone https://github.com/mertcanbalkk/sealcast.git
cd sealcast
npx serve .
```

Site `http://localhost:3000/web/` adresinde açılır. Telefonda kamera için HTTPS gerekir. `api/` altındaki fonksiyonlar Vercel'de çalışır ve şu ortam değişkenlerini kullanır:

| Değişken | Açıklama |
|---|---|
| `FUNDER_PRIVATE_KEY` | Yeni kullanıcılara test MON'u gönderen cüzdan. İsteğe bağlı. |
| `PINATA_JWT` | IPFS paylaşımı için Pinata anahtarı. İsteğe bağlı. |
| `PINATA_GATEWAY` | Pinata gateway adresi. İsteğe bağlı. |

Kontrat testleri için [Foundry](https://getfoundry.sh) gerekir:

```bash
cd contracts && forge test
```

## Dizinler

```
contracts/   Solidity kontratı ve testleri
web/         arayüz (HTML ve ES modülleri, derleme adımı yok)
api/         Vercel fonksiyonları
server/      bağımsız gaz servisi
docs/        teknik notlar
```

## Durum

Monad testnet üzerinde çalışan bir prototip. Sealcast videonun değişmediğini gösterir, videoda ne olduğunu yorumlamaz. Bilinen sınırlar [teknik notlarda](docs/teknik.md#sınırlar).

Monad Blitz Kayseri'de geliştirildi.
