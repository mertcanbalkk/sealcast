# Teknik notlar

Kontrat fonksiyonları için [contracts/README.md](../contracts/README.md).

## Doğrulama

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

## Tehdit modeli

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

## Sınırlar

- Sealcast videonun **dürüst** olduğunu kanıtlar. Videoda görünen olayın yorumu izleyene kalır.
- WhatsApp gibi uygulamalar videoyu yeniden sıkıştırır. Orijinal dosya ya da Sealcast linki paylaşılmalı.
- Satıcı sicili, aynı kişinin ikinci bir cüzdanla kendine sahte "sağlam" kargo göndermesine açık. Kimlik (passkey) ve platform entegrasyonu sonraki aşama.
- Hukuki geçerlilik iddia etmiyoruz. Satıcıya ve platforma sunulabilecek, herkesin doğrulayabileceği bir kanıt üretiyoruz.

## Gaz ve ölçek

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
