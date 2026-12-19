# 🔒 Sealcast

**Every second, sealed on Monad.**

Telefonla çektiğin videonun her saniyesini Monad'a mühürleyen web uygulaması. Videonun **ne zaman çekildiği** ve **sonradan değiştirilmediği** herkesin doğrulayabileceği şekilde kanıtlanır.

Monad Blitz Kayseri · 19 Aralık 2026

## Nasıl çalışır
1. **Zincir kodu:** Kayıt başlamadan Monad'ın son bloğundan bir kod üretilir (ör. ERCİYES-4821). Video bu koddan önce çekilmiş olamaz.
2. **Saniyelik mühür:** Her video parçasının hash'i bir öncekiyle zincirlenip Monad'a yazılır. Video mühürden sonra değiştirilmiş olamaz.
3. **Zincir filigranı:** Kadrajdaki ikinci ekran her blokta (0.3 sn) değişen kod gösterir.
4. **İki taraflı mühür:** Satıcı paketlerken, alıcı açarken aynı kargo ID'si ile kayıt yapar.
5. **Doğrulama:** Dosya yüklenir → 🟢 orijinal / 🔴 "N. saniyeden itibaren değiştirilmiş".

## Klasörler
- `contracts/` · Solidity kontratı (Monad testnet)
- `web/` · Kayıt, sertifika, doğrulama ve filigran ekranları
- `server/` · Kayıt cüzdanına test MON gönderen küçük servis

## Kamera testi
`web/kamera-test.html` dosyasını HTTPS üzerinden telefonda açın (kamera sadece HTTPS'te çalışır).
