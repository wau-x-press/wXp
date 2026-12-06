/**
 * One IndexedDB database for the whole app.
 *   kv         small/medium JSON values (session, projects, notes, settings). Mirrored in memory by kv.ts.
 *   files      uploaded images / PDFs / signatures as Blobs, stored ONCE and referenced by id.
 *   snapshots  big restore-point lists (not mirrored in memory).
 * The service worker opens the same database to serve /wxp-files/<id> (see public sw template).
 */
// The beta web version keeps its own database, so testing can never touch real projects.
export const DB_NAME = (typeof __WXP_CHANNEL__ !== 'undefined' && __WXP_CHANNEL__ === 'beta') ? 'wxp-beta' : 'wxp';
export const DB_VERSION = 1;
export type StoreName = 'kv' | 'files' | 'snapshots';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ['kv', 'files', 'snapshots'] as StoreName[]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  return openDb().then(db => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve((req ? (req as IDBRequest).result : undefined) as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const idbGet = <T = unknown>(store: StoreName, key: string) => run<T | undefined>(store, 'readonly', s => s.get(key));
export const idbPut = (store: StoreName, key: string, value: unknown) => run<void>(store, 'readwrite', s => { s.put(value, key); });
export const idbDelete = (store: StoreName, key: string) => run<void>(store, 'readwrite', s => { s.delete(key); });
export const idbKeys = (store: StoreName) => run<string[]>(store, 'readonly', s => s.getAllKeys() as IDBRequest<string[]>);

/** Read every entry of a store as [key, value] pairs. */
export function idbEntries<T = unknown>(store: StoreName): Promise<[string, T][]> {
  return openDb().then(db => new Promise((resolve, reject) => {
    const out: [string, T][] = [];
    const req = db.transaction(store, 'readonly').objectStore(store).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) { out.push([String(c.key), c.value as T]); c.continue(); } else resolve(out);
    };
    req.onerror = () => reject(req.error);
  }));
}

/** Delete every entry (used by tests and "reset app data"). */
export const idbClear = (store: StoreName) => run<void>(store, 'readwrite', s => { s.clear(); });
