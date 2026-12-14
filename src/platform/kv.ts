/**
 * kv — a drop-in replacement for `localStorage` (getItem / setItem / removeItem, string values)
 * that persists to IndexedDB instead of the browser's ~5 MB localStorage quota.
 *
 * Reads are synchronous (served from an in-memory mirror loaded once at start-up by `kvReady`),
 * writes update the mirror immediately and are flushed to IndexedDB in the background, newest value
 * per key winning. All the lifted wXp code is synchronous, so this keeps it unchanged.
 *
 * main.tsx awaits `kvReady` before rendering, so no code ever sees an un-hydrated store.
 */
import { idbEntries, idbPut, idbDelete } from './idb';

const mirror = new Map<string, string>();
const dirty = new Map<string, string | null>(); // null = delete
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing: Promise<void> = Promise.resolve();
const errorListeners = new Set<(e: unknown) => void>();

export const kvReady: Promise<void> = (async () => {
  try {
    for (const [k, v] of await idbEntries<string>('kv')) if (typeof v === 'string') mirror.set(k, v);
  } catch (e) {
    console.error('wXp: could not read IndexedDB — running from memory only', e);
    errorListeners.forEach(f => f(e));
  }
})();

function scheduleFlush(delay = 250) {
  if (flushTimer) return;
  flushTimer = setTimeout(() => { flushTimer = null; void flushNow(); }, delay);
}

/** Write everything pending to IndexedDB. Resolves when it is on disk. */
export function flushNow(): Promise<void> {
  if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
  flushing = flushing.then(async () => {
    const batch = [...dirty.entries()];
    dirty.clear();
    for (const [k, v] of batch) {
      try { if (v === null) await idbDelete('kv', k); else await idbPut('kv', k, v); }
      catch (e) {
        console.error('wXp: IndexedDB write failed for', k, e);
        if (!dirty.has(k)) dirty.set(k, v); // retry next flush
        errorListeners.forEach(f => f(e));
      }
    }
  });
  return flushing;
}

export const kv = {
  getItem(key: string): string | null {
    return mirror.has(key) ? (mirror.get(key) as string) : null;
  },
  setItem(key: string, value: string): void {
    const v = String(value);
    mirror.set(key, v); dirty.set(key, v); scheduleFlush();
  },
  removeItem(key: string): void {
    mirror.delete(key); dirty.set(key, null); scheduleFlush();
  },
  keys(): string[] { return [...mirror.keys()]; },
  /** Approximate stored size in bytes (string length ≈ bytes for the mostly-ASCII JSON we keep). */
  sizeOf(key: string): number { return mirror.get(key)?.length ?? 0; },
};

/** Called when a write could not be persisted (disk full, private mode…). Returns an unsubscribe. */
export function onStorageError(fn: (e: unknown) => void) { errorListeners.add(fn); return () => { errorListeners.delete(fn); }; }

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  // Don't lose the last edit when the tab closes / the app is backgrounded (Android, installed PWA).
  window.addEventListener('pagehide', () => { void flushNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flushNow(); });
}
