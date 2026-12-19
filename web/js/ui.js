// Küçük yardımcılar: tüm sayfalarda ortak.
export const $ = (sel, root = document) => root.querySelector(sel);

export function toast(msg, kind = 'info', ms = 3000) {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

export const param = (name) => new URLSearchParams(location.search).get(name);

export const shortHex = (h, n = 6) => (h ? `${h.slice(0, 2 + n)}…${h.slice(-4)}` : '');

export function fmtTime(sec) {
  return new Date(Number(sec) * 1000).toLocaleString('tr-TR', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
