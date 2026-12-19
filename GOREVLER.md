# Görev dağılımı · Monad Blitz Kayseri

Teslim: **16:30** (blitz.devnads.com). Kod dondurma: **15:30**.

## Kim ne yapıyor

### Mertcan · dal `mertcan` · altyapı + kargo
| Saat | İş | Bitti sayılır |
|---|---|---|
| 11:50–12:20 | Kontratı Monad testnet'e deploy et, adresi ve deploy bloğunu `web/js/config.js`'e yaz, `main`'e gönder | Explorer'da kontrat görünüyor |
| 12:20–12:30 | GitHub Pages'i aç, Enes ve Emirhan'ı collaborator ekle | Site HTTPS'te açılıyor |
| 12:30–13:30 | `watermark.html`: her blokta QR + blok numarası + renk | Laptopta açılınca QR saniyede ~3 kez değişiyor |
| 13:30–14:15 | `certificate.html`: kayıt bilgileri, explorer linki, videoyu indir, koli etiketi QR'ı | Paketleme sonrası etiket QR'ı çıkıyor |
| 14:15–15:00 | `shipment.html`: iki kayıt yan yana, sağlam/hasarlı bildirimi, satıcı sicili | Alıcı "hasarlı" deyince sicil güncelleniyor |
| Her saat başı | Dalları `main`'e birleştir, siteyi telefonda kontrol et | – |
| 16:00–16:30 | Teslim: repo linki, kontrat adresi, video | Form gönderildi |

### Enes · dal `enes` · kayıt
| Saat | İş | Bitti sayılır |
|---|---|---|
| 11:50–12:15 | `web/dev/kamera-test.html`'i kendi telefonunda dene (iPhone ve Android) | Parça boyutları ve 🟢 sonucu görüldü |
| 12:15–13:30 | `record.html` serbest kayıt: oturum anahtarı, bakiye, kod + geri sayım, `start`, kamera, hash, `Sealer`, 🔒 sayacı, onay süresi, `finish` | Telefonda 10 sn kayıt, explorer'da mühürler var |
| 13:30–14:30 | Paketleme ve açılış modları: koli QR'ını kamerayla okut (jsQR) → `startUnboxing` | Satıcı paketler, alıcı aynı kargoyu açar |
| 14:30–15:00 | Kopma testi: kayıt sırasında Wi-Fi kapat/aç, kuyruk ve `sealBatch` | Kayıt bozulmadan bitiyor |
| 15:00–15:30 | Hata mesajları, buton durumları, telefonda son test | – |

### Emirhan · dal `emirhan` · doğrulama
| Saat | İş | Bitti sayılır |
|---|---|---|
| 11:50–12:15 | `web/js/hashchain.js` ve `watermark.js`'i oku, `verify.html` akışını çıkar | – |
| 12:15–13:30 | `verify.html`: dosya seç → kayıt ID'si (link / dosya adı / ilk hash) → `getSeals` → `verifyFile` → 🟢/🔴 | Orijinal 🟢, 1 saniyesi kesilmiş dosya 🔴 |
| 13:30–14:00 | Özet kartı: başlangıç kodu, tarih, mühür sayısı, explorer; saniye saniye zaman çizelgesi | – |
| 14:00–15:00 | Filigran analizi: saniyede bir kare → jsQR → `decodeWatermark` → `judgeSecond` → "86/90 saniye doğrulandı" | Filigranlı videoda çizelge yeşil |
| 15:00–15:30 | Kesilmiş videonun hazırlanması (demo için, ör. `ffmpeg` ya da telefon editörü) | Demo dosyaları hazır |

## Ortak kontrol noktaları
| Saat | Ne olmalı |
|---|---|
| **13:30** | Telefonda kayıt yapılıyor, doğrulama sayfası aynı dosyaya 🟢 veriyor (P0 tamam) |
| **15:00** | Kargo akışı + filigran çalışıyor (P1) |
| **15:30** | Kod dondurma. Her şey `main`'de, site Pages'te |
| **15:30–16:00** | 90 sn demo videosunu çekin (senaryo: README §15) |
| **16:00–16:30** | Teslim |

## Kurallar
- Herkes kendi sayfalarını düzenler. `web/js/*`, `css/app.css`, `config.js` değişecekse önce gruba haber verin.
- Küçük ve sık commit, herkes kendi hesabıyla.
- 13:30'da P0 çalışmıyorsa P1'e geçilmez, herkes P0'a yardım eder.
- Özel anahtar, `.env` asla commit edilmez.
