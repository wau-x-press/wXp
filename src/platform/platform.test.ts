import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { upgradeBackup, looksLikeBackup, UnsupportedBackupError, CURRENT_SCHEMA } from './schema';
import { saveFile, getFile, isLocalFileUrl, fileIdFromUrl } from './files';
import { kv, kvReady, flushNow } from './kv';
import { idbEntries } from './idb';
import { capChangeLog } from '../lib/changeLog';

describe('schema', () => {
  it('treats Zite-era files (no schemaVersion) as schema 1 and stamps the current one', () => {
    const r = upgradeBackup({ version: 'v3a', session: { project: {} } });
    expect(r.from).toBe(1); expect(r.data.schemaVersion).toBe(CURRENT_SCHEMA); expect(r.data.version).toBe('v3a');
  });
  it('refuses files from a newer app and non-backups', () => {
    expect(() => upgradeBackup({ version: 'v3a', schemaVersion: 999, session: {} })).toThrow(UnsupportedBackupError);
    expect(looksLikeBackup({ foo: 1 })).toBe(false);
    expect(() => upgradeBackup({ foo: 1 } as any)).toThrow(UnsupportedBackupError);
  });
});

describe('kv (IndexedDB-backed, sync API)', () => {
  it('reads back synchronously and persists to IndexedDB', async () => {
    await kvReady;
    kv.setItem('a', '1'); kv.setItem('b', '2'); kv.removeItem('b');
    expect(kv.getItem('a')).toBe('1'); expect(kv.getItem('b')).toBeNull();
    await flushNow();
    const rows = Object.fromEntries(await idbEntries<string>('kv'));
    expect(rows).toEqual({ a: '1' });
  });
  it('stores a 20 MB value (far beyond the localStorage quota)', async () => {
    const big = 'x'.repeat(20 * 1024 * 1024);
    kv.setItem('big', big); await flushNow();
    expect(Object.fromEntries(await idbEntries<string>('kv')).big.length).toBe(big.length);
  });
});

describe('file store', () => {
  it('stores identical content once and returns a relative wxp-files url', async () => {
    const a = await saveFile(new Blob(['hello'], { type: 'text/plain' }), 'a.txt');
    const b = await saveFile(new Blob(['hello'], { type: 'text/plain' }), 'copy.txt');
    expect(a.id).toBe(b.id); expect(isLocalFileUrl(a.url)).toBe(true); expect(fileIdFromUrl(a.url)).toBe(a.id);
    expect((await getFile(a.id))?.name).toBe('a.txt');
    expect((await idbEntries('files')).length).toBe(1);
  });
});

describe('change log cap', () => {
  it('keeps the newest 100 steps and restore points on the newest 6', () => {
    const log: any[] = Array.from({ length: 400 }, (_, i) => ({ id: 'e' + i, label: 'x', at: i, snapshot: { project: {} } }));
    const c = capChangeLog(log);
    expect(c.length).toBe(100); expect(c[99].id).toBe('e399'); expect(c.filter(e => e.snapshot).length).toBe(6);
  });
});
