# Görev dağılımı · Monad Blitz Kayseri

Teslim: **16:30** (blitz.devnads.com). Kod dondurma: **15:30**.

## Altın kural: her dosyanın tek sahibi var

Herkes **sadece kendi dosyalarını** düzenler. Başkasının dosyasında değişiklik gerekiyorsa sahibine yaz, o yapsın. Böylece birleştirmede hiç çakışma olmaz.

| Dosya | Sahibi |
|---|---|
| `contracts/**` | Mertcan |
| `web/js/config.js`, `web/js/abi.js`, `web/js/chain.js`, `web/js/session.js`, `web/js/code.js`, `web/js/ui.js` | Mertcan |
| `web/css/app.css`, `web/index.html`, `web/manifest.webmanifest` | Mertcan |
| `web/watermark.html`, `web/certificate.html`, `web/shipment.html` | Mertcan |
| `server/**`, `scripts/**`, `README.md`, `GOREVLER.md` | Mertcan |
| `web/record.html` | **Enes** |
| `web/js/recorder.js`, `web/js/sealer.js` | **Enes** |
| `web/dev/kamera-test.html` | **Enes** |
| `web/verify.html` | **Emirhan** |
| `web/js/hashchain.js`, `web/js/watermark.js` | **Emirhan** |
| Demo için hazırlanan videolar (`demo/`) | **Emirhan** |

**Stil:** `app.css`'e dokunma. Sayfana özel stil gerekiyorsa kendi HTML dosyanın içine `<style>` bloğu olarak yaz.

**Yeni dosya:** Kendi alanında serbest (ör. Enes `web/js/qrscan.js` açabilir). Dosyanın başına sahibinin adını yorum olarak yaz.

## Dallar ve birleştirme

| Dal | Kim |
|---|---|
| `mertcan` | Mertcan |
| `enes` | Enes |
| `emirhan` | Emirhan |
| `main` | Sadece Mertcan birleştirir |

- **Birleştirme saatleri:** 13:00 · 14:00 · 15:00 · 15:30 (son). Bu saatlerde kendi dalını push'la, Mertcan Pull Request ile `main`'e alır.
- **Birleştirmeden sonra herkes:** `git pull origin main` → kendi dalına güncel `main` gelir.
- Commit mesajı: ne yaptığını yaz (ör. `kayıt: mühür sayacı`). Küçük ve sık commit at, herkes kendi GitHub hesabıyla.

```bash
git clone https://github.com/mertcanbalkk/sealcast && cd sealcast
git checkout enes            # kendi dalın
git pull origin main         # her birleştirmeden sonra
git add -A && git commit -m "kayıt: kamera açılıyor" && git push
```

## Kim ne yapıyor

### Mertcan · altyapı + kargo + birleştirme
| Saat | İş | Bitti sayılır |
|---|---|---|
| 12:00–12:20 | Kontratı deploy et, adres + deploy bloğunu `config.js`'e yaz, `main`'e push | Explorer'da kontrat görünüyor |
| 12:20–12:30 | GitHub Pages aç, Enes ve Emirhan'ı collaborator ekle | Site HTTPS'te açılıyor, canlı blok akıyor |
| 12:30–13:30 | `watermark.html`: her blokta QR + blok numarası + renk | Laptopta QR saniyede ~3 kez değişiyor |
| 13:30–14:15 | `certificate.html`: kayıt bilgileri, explorer linki, videoyu indir, koli etiketi QR'ı | Paketleme sonrası etiket çıkıyor |
| 14:15–15:00 | `shipment.html`: iki kayıt yan yana, sağlam/hasarlı, satıcı sicili | "Hasarlı" sonrası sicil güncel |
| Birleştirme saatleri | PR'ları `main`'e al, siteyi telefonda dene | – |
| 16:00–16:30 | Teslim: repo, kontrat adresi, video | Form gönderildi |

### Enes · kayıt
| Saat | İş | Bitti sayılır |
|---|---|---|
| 12:00–12:15 | `dev/kamera-test.html`'i telefonda dene (iPhone + Android) | 🟢 sonucu görüldü |
| 12:15–13:30 | `record.html` serbest kayıt: bakiye, kod + geri sayım, `start`, kamera, hash, `Sealer`, mühür şeridi, onay süresi, `finish` → `certificate.html?id=` | Telefonda 10 sn kayıt, explorer'da mühürler |
| 13:30–14:30 | Paketleme ve açılış modları: koli QR'ını okut → `startUnboxing` | Satıcı paketler, alıcı aynı kargoyu açar |
| 14:30–15:00 | Kopma testi: kayıt sırasında Wi-Fi kapat/aç | Kayıt bozulmadan bitiyor |
| 15:00–15:30 | Hata mesajları, son telefon testi | – |

### Emirhan · doğrulama
| Saat | İş | Bitti sayılır |
|---|---|---|
| 12:00–12:15 | `hashchain.js`, `watermark.js`, README §5'i oku | – |
| 12:15–13:30 | `verify.html`: dosya seç → kayıt ID'si → `getSeals` → `verifyFile` → damga (🟢 ORİJİNAL / 🔴 DEĞİŞTİRİLMİŞ) | Orijinal 🟢, kesilmiş dosya 🔴 |
| 13:30–14:00 | Özet: başlangıç kodu, tarih, mühür sayısı, explorer; saniye saniye çizelge | – |
| 14:00–15:00 | Filigran analizi: saniyede bir kare → jsQR → `judgeSecond` → "86/90 saniye doğrulandı" | Filigranlı videoda çizelge yeşil |
| 15:00–15:30 | Demo için 1 saniyesi kesilmiş video hazırla (`demo/`) | Dosyalar hazır |

## Kontrol noktaları
| Saat | Ne olmalı |
|---|---|
| **13:30** | P0: telefonda kayıt yapılıyor, doğrulama aynı dosyaya 🟢 veriyor. Olmadıysa herkes P0'a yardım eder |
| **15:00** | P1: kargo akışı + filigran çalışıyor |
| **15:30** | Kod dondurma, her şey `main`'de |
| **15:30–16:00** | 90 sn demo videosu (README §15) |
| **16:00–16:30** | Teslim |

## Yapılmayacaklar
- Başkasının dosyasını düzenlemek
- `main`'e doğrudan push (Mertcan hariç)
- Özel anahtar ya da `.env` commit etmek
- 15:30'dan sonra yeni özellik
