// Sahibi: Enes
// Çekilen video telefonda kalır: kayıt ekranı buraya bırakır, sertifika sayfası buradan okur.
// sessionStorage Blob tutamadığı için IndexedDB kullanılır.

const DB = 'sealcast';
const STORE = 'videos';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Doğrulama sayfası kayıt ID'sini bu addan okur. */
export const videoName = (id, ext) => `sealcast-${id}.${ext}`;

/** @param {bigint|number|string} id kayıt ID'si */
export const saveVideo = (id, blob, ext, meta = null) =>
  run('readwrite', (s) => s.put({ id: String(id), blob, name: videoName(id, ext), savedAt: Date.now(), meta }));

/** @returns {Promise<{id:string, blob:Blob, name:string, savedAt:number, meta?:object}|undefined>} */
export const loadVideo = (id) => run('readonly', (s) => s.get(String(id)));

/** Videoyu yalnızca bu cihazdan siler. Monad'daki mühürler ve oturum anahtarı etkilenmez. */
export const deleteVideo = (id) => run('readwrite', (s) => s.delete(String(id)));

/** Bu cihazda saklanan tüm kayıtlar (en yeni üstte). */
export async function listVideos() {
  const all = await run('readonly', (s) => s.getAll());
  return (all || []).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}
