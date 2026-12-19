// Blok hash'inden sesli okunabilecek başlangıç kodu üretir: ör. "ERCİYES-4821".
// Kayıt ekranı ve doğrulama ekranı aynı fonksiyonu kullanır.

const WORDS = [
  'ERCİYES', 'KAPADOKYA', 'TALAS', 'HUNAT', 'SULTAN', 'MİMAR', 'PASTIRMA', 'MANTI',
  'YILDIZ', 'GÜNEŞ', 'DENİZ', 'TOPRAK', 'RÜZGAR', 'ORMAN', 'NEHİR', 'ÇINAR',
  'KARTAL', 'ŞAHİN', 'ATLAS', 'BULUT', 'GÖKKUŞAĞI', 'LALE', 'ZEYTİN', 'ÇAMLICA',
  'ANADOLU', 'TOROS', 'AKDENİZ', 'KARADAĞ', 'BOZKIR', 'ÇARŞI', 'KERVAN', 'HAN',
];

/** @param {string} blockHash 0x... */
export function codeFromHash(blockHash) {
  const h = blockHash.toLowerCase().replace(/^0x/, '');
  const word = WORDS[parseInt(h.slice(0, 2), 16) % WORDS.length];
  const num = (parseInt(h.slice(2, 8), 16) % 9000) + 1000;
  return `${word}-${num}`;
}
