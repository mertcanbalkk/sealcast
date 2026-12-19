// Evrensel Vercel DB katmanı: Postgres (POSTGRES_URL / DATABASE_URL) veya KV/Upstash Redis'i otomatik algılar.
// Sıfır sahte veri; DB bağlı değilse hata atmadan null döner.
import pg from 'pg';

const PG_URL = process.env.POSTGRES_URL || process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '';
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

let pool = null;
let tableReady = false;

export function dbType() {
  if (KV_URL && KV_TOKEN) return 'kv';
  if (PG_URL) return 'postgres';
  return 'none';
}

async function getPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: PG_URL,
      ssl: /localhost|127\.0\.0\.1/.test(PG_URL) ? false : { rejectUnauthorized: false },
      max: 3,
      connectionTimeoutMillis: 5000,
    });
  }
  if (!tableReady) {
    await pool.query(
      'CREATE TABLE IF NOT EXISTS sealcast_kv (k TEXT PRIMARY KEY, v JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())',
    );
    tableReady = true;
  }
  return pool;
}

export async function dbGet(key) {
  const kind = dbType();
  if (kind === 'none') return null;
  if (kind === 'kv') {
    const r = await fetch(`${KV_URL.replace(/\/$/, '')}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${KV_TOKEN}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const { result } = await r.json();
    if (result == null) return null;
    return typeof result === 'string' ? JSON.parse(result) : result;
  }
  const p = await getPool();
  const { rows } = await p.query('SELECT v FROM sealcast_kv WHERE k = $1', [key]);
  return rows[0]?.v ?? null;
}

export async function dbSet(key, value) {
  const kind = dbType();
  if (kind === 'none') return false;
  if (kind === 'kv') {
    const r = await fetch(`${KV_URL.replace(/\/$/, '')}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KV_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  }
  const p = await getPool();
  await p.query(
    'INSERT INTO sealcast_kv (k, v, updated_at) VALUES ($1, $2::jsonb, NOW()) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, updated_at = NOW()',
    [key, JSON.stringify(value)],
  );
  return true;
}
