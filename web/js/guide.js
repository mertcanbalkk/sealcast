// Çekim rehberi: kayıt sırasında sırayla neyin gösterileceğini söyler ve barkod adımlarında barkodu okur.
// Yalnızca yönlendirir: görüntüyü yorumlamaz, kaydı durdurmaz. Barkod okunamazsa adım elle geçilir.

const STEPS = {
  packing: [
    { text: 'Ürünün önünü, arkasını ve yanlarını yakından göster', short: 'Ürün her açıdan' },
    { text: 'Ürünün barkodunu ya da seri numarasını göster (yoksa geç)', short: 'Ürün barkodu', scan: 'productCode' },
    { text: 'Ürünü kutuya koy, kutunun içini göster', short: 'Kutuya yerleştirme' },
    { text: 'Kutuyu kapat ve kamera önünde bantla', short: 'Bantlama' },
    { text: 'Kutunun üstündeki kargo barkodunu yakından göster', short: 'Kargo barkodu', scan: 'cargoCode' },
  ],
  unboxing: [
    { text: 'Kutudaki kargo barkodunu yakından göster', short: 'Kargo barkodu', scan: 'cargoCode' },
    { text: 'Kutunun tüm yüzlerini ve sağlam bandı göster', short: 'Kapalı kutu' },
    { text: 'Kutuyu kamera önünde aç, içini göster', short: 'Açılış' },
    { text: 'Ürünü çıkar, her açıdan yakından göster', short: 'Ürün her açıdan' },
    { text: 'Hasar ya da eksik varsa yakından göster, boş kutuyu da göster', short: 'Son durum' },
  ],
};

export const stepsFor = (mode) => STEPS[mode] || [];

// QR özellikle yok: kadrajdaki filigran ekranı barkod sanılmasın
const FORMATS = ['code_128', 'code_39', 'ean_13', 'ean_8', 'itf', 'upc_a', 'data_matrix'];
const cleanCode = (v) => (/^[\w .\-/+$%]{4,48}$/.test(v || '') ? v.trim() : null);

/** Koli etiketindeki linkten satıcının okuttuğu kargo barkodu. Yoksa null. */
export function labelBarcode(text) {
  try { return cleanCode(new URL(text).searchParams.get('barcode')); } catch { return null; }
}

let detector;
async function loadDetector() {
  const native = globalThis.BarcodeDetector;
  if (native && (await native.getSupportedFormats().catch(() => [])).includes('code_128')) {
    const ok = await native.getSupportedFormats();
    return new native({ formats: FORMATS.filter((f) => ok.includes(f)) });
  }
  // iPhone ve masaüstü tarayıcılar için
  const { BarcodeDetector } = await import('https://esm.sh/barcode-detector@3/ponyfill');
  return new BarcodeDetector({ formats: FORMATS });
}
const getDetector = () => (detector ??= loadDetector().catch((e) => { detector = null; throw e; }));

export class Guide {
  /** @param {{expected?:string|null}} o expected: satıcının okuttuğu kargo barkodu (alıcı tarafında karşılaştırılır) */
  constructor(el, video, mode, { expected = null } = {}) {
    this.el = el;
    this.video = video;
    this.steps = stepsFor(mode);
    this.expected = expected;
    this.at = 0;
    this.done = [];
    this.codes = {};
    this.running = false;
    if (this.steps.some((s) => s.scan)) getDetector().catch(() => {}); // çekim başlamadan yüklensin
  }

  get remaining() { return this.steps.length - this.at; }

  start() {
    if (!this.steps.length) return;
    this.t0 = Date.now();
    this.running = true;
    this.title = document.createElement('b');
    this.note = Object.assign(document.createElement('p'), { className: 'guide-note' });
    this.note.setAttribute('role', 'status');
    this.btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn secondary' });
    this.btn.onclick = () => this.next();
    this.el.replaceChildren(this.title, this.note, this.btn);
    this.el.hidden = false;
    this.show();
  }

  show(note = '') {
    const s = this.steps[this.at];
    this.note.textContent = note;
    this.note.classList.toggle('warn', note.includes('⚠️'));
    if (!s) {
      this.title.textContent = '✅ Tüm adımlar tamam. Kaydı bitirebilirsin.';
      this.btn.hidden = true;
      return;
    }
    this.title.textContent = `${this.at + 1}/${this.steps.length} · ${s.text}`;
    this.btn.textContent = this.at + 1 < this.steps.length ? 'Gösterdim, sıradaki' : 'Gösterdim';
    if (s.scan) this.scan(this.at, s.scan);
  }

  next(note) {
    if (!this.running || !this.steps[this.at]) return;
    this.done.push({ step: this.steps[this.at].short, sec: Math.round((Date.now() - this.t0) / 1000) });
    this.at++;
    this.show(note);
  }

  async scan(at, field) {
    let last = null;
    try {
      const d = await getDetector();
      while (this.running && this.at === at) {
        const hit = (await d.detect(this.video).catch(() => [])).map((x) => cleanCode(x.rawValue)).find(Boolean) || null;
        if (!this.running || this.at !== at) return;
        // Yanlış okumaya karşı aynı değer iki kez görülmeli
        if (hit && hit === last) {
          this.codes[field] = hit;
          let note = `Barkod okundu: ${hit}`;
          if (field === 'cargoCode' && this.expected) {
            note += this.expected === hit ? ' · satıcınınkiyle aynı ✅' : ` · ⚠️ satıcının barkodu farklı: ${this.expected}`;
          }
          this.next(note);
          return;
        }
        last = hit;
        await new Promise((r) => setTimeout(r, 400));
      }
    } catch {
      if (this.running && this.at === at) this.note.textContent = 'Barkod otomatik okunamıyor. Net göster ve elle geç; videoda görünmesi yeterli.';
    }
  }

  /** @returns sertifikada gösterilecek özet */
  stop() {
    this.running = false;
    this.el.hidden = true;
    if (!this.steps.length) return {};
    return {
      ...this.codes,
      expectedCargoCode: this.expected,
      steps: this.done,
      stepCount: this.steps.length,
    };
  }
}
