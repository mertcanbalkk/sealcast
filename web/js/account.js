// Kullanıcı hesabı (giriş / kayıt), deterministik oturum anahtarı ve üst çubuk bakiye rozeti.
// Kullanıcı adı + şifre ile başka cihazdan girilince aynı Monad adresi ve bakiye açılır (PBKDF2-SHA256).
import { privateKeyToAccount, generatePrivateKey } from 'https://esm.sh/viem@2/accounts';
import { publicClient } from './chain.js';
import { SEALCAST_ADDRESS, GAS_LIMITS } from './config.js';
import { SEALCAST_ABI } from './abi.js';

const KEY_SESSION = 'sealcast.sessionKey';
const KEY_PROFILE = 'sealcast.profile';
const KEY_USERS = 'sealcast.users';

const toHex = (bytes) => '0x' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Kullanıcı adı + şifreden 32 baytlık deterministik özel anahtar üretir. */
export async function derivePrivateKey(username, password) {
  const enc = new TextEncoder();
  const normUser = username.trim().toLowerCase();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = enc.encode(`sealcast-v1:${normUser}`);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 150_000, hash: 'SHA-256' },
    baseKey,
    256,
  );
  return toHex(new Uint8Array(bits));
}

export function getProfile() {
  try {
    const raw = localStorage.getItem(KEY_PROFILE);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getCurrentAddress() {
  let pk = null;
  try { pk = localStorage.getItem(KEY_SESSION); } catch {}
  if (!pk) {
    pk = generatePrivateKey();
    try { localStorage.setItem(KEY_SESSION, pk); } catch {}
  }
  return privateKeyToAccount(pk).address;
}

function getKnownUsers() {
  try { return JSON.parse(localStorage.getItem(KEY_USERS) || '{}'); }
  catch { return {}; }
}

function saveKnownUser(normUser, info) {
  try {
    const users = getKnownUsers();
    users[normUser] = info;
    localStorage.setItem(KEY_USERS, JSON.stringify(users));
  } catch {}
}

/** Yeni hesap oluşturur ve oturum açar. */
export async function registerUser({ name, username, password }) {
  const u = username.trim().toLowerCase();
  const displayName = (name || username).trim();
  if (!/^[a-z0-9._-]{3,24}$/.test(u)) {
    throw new Error('Kullanıcı adı 3–24 karakter olmalı (harf, rakam, . _ -).');
  }
  if ((password || '').length < 6) {
    throw new Error('Şifre en az 6 karakter olmalı.');
  }
  const known = getKnownUsers();
  if (known[u]) {
    throw new Error('Bu kullanıcı adı bu cihazda zaten kayıtlı. Giriş Yap sekmesini kullan.');
  }
  const pk = await derivePrivateKey(u, password);
  const address = privateKeyToAccount(pk).address;
  const r = await fetch('/api/profile', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: u, name: displayName, address }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (r && r.status === 409) {
    throw new Error('Bu kullanıcı adı zaten alınmış. Giriş Yap sekmesini kullan.');
  }
  const profile = { name: displayName, username: u, address, method: 'password', createdAt: Date.now() };
  localStorage.setItem(KEY_SESSION, pk);
  localStorage.setItem(KEY_PROFILE, JSON.stringify(profile));
  saveKnownUser(u, { name: displayName, address });
  return profile;
}

/** Mevcut hesapla giriş yapar (başka cihazdan girilse bile aynı cüzdanı ve profili açar). */
export async function loginUser({ username, password }) {
  const u = username.trim().toLowerCase();
  if (!u || !password) throw new Error('Kullanıcı adı ve şifre gerekli.');
  const pk = await derivePrivateKey(u, password);
  const address = privateKeyToAccount(pk).address;
  const remote = await fetch(`/api/profile?username=${encodeURIComponent(u)}`, { signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => d?.profile || null)
    .catch(() => null);
  const known = remote || getKnownUsers()[u];
  if (known && known.address.toLowerCase() !== address.toLowerCase()) {
    throw new Error('Şifre hatalı.');
  }
  const profile = { name: known?.name || u, username: u, address, method: 'password', loggedInAt: Date.now() };
  localStorage.setItem(KEY_SESSION, pk);
  localStorage.setItem(KEY_PROFILE, JSON.stringify(profile));
  saveKnownUser(u, { name: profile.name, address });
  return profile;
}

/** MetaMask imzasıyla tek tıkla giriş (aynı cüzdandan her zaman aynı oturum anahtarını üretir). */
export async function loginWithMetaMask() {
  if (!window.ethereum) throw new Error('Bu tarayıcıda MetaMask bulunamadı.');
  const [wallet] = await window.ethereum.request({ method: 'eth_requestAccounts' });
  const msg = `Sealcast oturum girişi\nCüzdan: ${wallet.toLowerCase()}\nBu imza yalnızca bu cihazda oturum anahtarını türetmek içindir, işlem ücreti yoktur.`;
  const sig = await window.ethereum.request({ method: 'personal_sign', params: [msg, wallet] });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sig));
  const pk = toHex(new Uint8Array(digest));
  const address = privateKeyToAccount(pk).address;
  const short = `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;
  const profile = { name: short, username: short, wallet, address, method: 'metamask', loggedInAt: Date.now() };
  localStorage.setItem(KEY_SESSION, pk);
  localStorage.setItem(KEY_PROFILE, JSON.stringify(profile));
  return profile;
}

/** Çıkış yapar ve misafir oturuma döner. */
export function logoutUser() {
  try {
    localStorage.removeItem(KEY_PROFILE);
    localStorage.setItem(KEY_SESSION, generatePrivateKey());
  } catch {}
}

export async function getBalance(address = getCurrentAddress()) {
  try {
    const res = await fetch(`/api/account-state?address=${address}`, { signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const d = await res.json();
      return BigInt(d.balance);
    }
  } catch {}
  return publicClient.getBalance({ address });
}

export async function getSellerRecord(address = getCurrentAddress()) {
  return publicClient.readContract({
    address: SEALCAST_ADDRESS,
    abi: SEALCAST_ABI,
    functionName: 'sellers',
    args: [address],
  });
}

export function fmtMon(wei, digits = 2) {
  return `${(Number(wei) / 1e18).toLocaleString('tr-TR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} MON`;
}

export function estimateSeconds(balanceWei, gasPriceWei = 50_000_000_000n) {
  const perSec = GAS_LIMITS.seal * (gasPriceWei * 2n);
  return perSec > 0n ? Number(balanceWei / perSec) : 0;
}

export function fmtDuration(sec) {
  if (sec <= 0) return '0 sn';
  if (sec < 60) return `${sec} sn`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m} dk ${s} sn` : `${m} dk`;
}

/**
 * Her sayfanın üst çubuğuna kullanıcı hesabı + kalan kayıt hakkı rozetini ekler.
 */
export function mountAccountNav() {
  if (!document.querySelector('link[rel="icon"]')) {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', type: 'image/svg+xml', href: 'icon.svg' }));
  }
  const header = document.querySelector('header.top');
  if (!header || header.querySelector('.acct-pill')) return;

  const existingLink = header.querySelector('a:not(.wordmark)');
  const nav = document.createElement('div');
  nav.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:flex-end';
  if (existingLink) {
    existingLink.replaceWith(nav);
    nav.append(existingLink);
  } else {
    header.append(nav);
  }

  const profile = getProfile();
  const address = getCurrentAddress();
  const pill = document.createElement('a');
  pill.href = 'account.html';
  pill.className = 'acct-pill';
  pill.style.cssText = 'display:inline-flex;align-items:center;gap:5px;padding:7px 13px;border-radius:999px;font-size:.84rem;font-weight:700;text-decoration:none;background:var(--surface);border:1px solid var(--border-strong);box-shadow:0 1px 2px rgba(20,18,30,.05)';
  if (document.body.classList.contains('dark')) {
    pill.style.background = 'rgba(255,255,255,.10)';
    pill.style.borderColor = 'rgba(255,255,255,.18)';
    pill.style.color = '#f2f3f7';
    pill.style.boxShadow = 'none';
  }
  const label = profile ? profile.name : 'Giriş yap';
  const balSpan = document.createElement('span');
  balSpan.className = 'acct-credit mono';
  balSpan.textContent = ' · … MON';
  pill.append(document.createTextNode(label), balSpan);
  nav.append(pill);

  getBalance(address)
    .then((b) => { balSpan.textContent = ` · ${fmtMon(b)}`; })
    .catch(() => { balSpan.textContent = ' · 0,00 MON'; });

  // Alt gezinme çubuğu (filigran tam ekranında gösterilmez)
  if (!document.body.classList.contains('watermark') && !document.querySelector('.bottom-nav')) {
    const page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const items = [
      ['index.html', '🏠', 'Ana Sayfa', page === 'index.html' || page === ''],
      ['record.html?mode=unboxing', '🎥', 'Kaydet', page === 'record.html'],
      ['verify.html', '✅', 'Doğrula', page === 'verify.html'],
      ['shipment.html', '📦', 'Kargo', page === 'shipment.html'],
      ['account.html', '👤', 'Hesabım', page === 'account.html'],
    ];
    const bar = document.createElement('nav');
    bar.className = 'bottom-nav';
    bar.setAttribute('aria-label', 'Alt menü');
    for (const [href, ico, text, active] of items) {
      const a = document.createElement('a');
      a.href = href;
      if (active) a.className = 'active';
      a.append(
        Object.assign(document.createElement('span'), { className: 'ico', textContent: ico, ariaHidden: 'true' }),
        Object.assign(document.createElement('span'), { textContent: text }),
      );
      bar.append(a);
    }
    document.body.classList.add('has-nav');
    document.body.append(bar);
  }
}
