/** Backups, archives and the always-current database file, all inside the linked wXp folder (see workspace.ts). */
import { kv } from './kv';
import { blobForUrl, getFile, saveFile } from './files';
import { dir, listIn, readIn, readyRoot, writeIn } from './workspace';
import { mergeDatabaseFiles } from './rollover';

export const KEEP_KEY = 'wxp_backup_keep';
export type KeepMode = 'rotate' | 'overwrite';
export const getKeepMode = (): KeepMode => (kv.getItem(KEEP_KEY) === 'overwrite' ? 'overwrite' : 'rotate');
export const setKeepMode = (m: KeepMode) => kv.setItem(KEEP_KEY, m);
export const KEEP_COUNT = 10;
export const NO_FOLDER = 'No wXp folder linked yet — choose one under File ▸ Projects folder…';

export async function gzip(text: string): Promise<Blob> {
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(s).blob();
}
export async function gunzip(file: Blob): Promise<string> {
  const s = file.stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).text();
}
/** Same data = same fingerprint (the export time itself is ignored). */
export async function fingerprint(text: string): Promise<string> {
  const norm = text.replace(/"(exportedAt|at)":"[^"]*"/g, '');
  const d = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(norm));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const stamp = (d = new Date()) => d.toISOString().slice(0, 16).replace(/[T:]/g, '-');
const need = async (request = true) => { const r = await readyRoot(request); if (!r) throw new Error(NO_FOLDER); return r; };
const textOf = async (fileUrl: string) => { const b = await blobForUrl(fileUrl); if (!b) throw new Error('The backup data could not be read.'); return b.text(); };

/** Pictures and drawings live once in Backups/Files/<id>; the backup JSON only refers to them. */
const FILE_REF = /(?:wxp-files\/|local:)([0-9a-f]{40})/g;
async function syncFiles(text: string) {
  const ids = [...new Set([...text.matchAll(FILE_REF)].map(m => m[1]))];
  if (!ids.length) return 0;
  const d = await dir('Backups/Files', true, true);
  if (!d) return 0;
  const have = new Set<string>();
  for await (const [n] of d.entries()) have.add(n);
  let n = 0;
  for (const id of ids) {
    if (have.has(id)) continue;
    const f = await getFile(id); if (!f) continue;
    const w = await (await d.getFileHandle(id, { create: true })).createWritable();
    await w.write(new Blob([JSON.stringify({ name: f.name, type: f.type })])); await w.close();
    const w2 = await (await d.getFileHandle(`${id}.bin`, { create: true })).createWritable();
    await w2.write(f.blob); await w2.close(); n++;
  }
  return n;
}
/** Puts back any backed-up pictures/drawings this device is missing. */
export async function restoreFiles() {
  const d = await dir('Backups/Files', false);
  if (!d) return 0;
  let n = 0;
  for await (const [name, h] of d.entries()) {
    if (!name.endsWith('.bin') || (await getFile(name.slice(0, -4)))) continue;
    try {
      const meta = JSON.parse(await (await (await d.getFileHandle(name.slice(0, -4))).getFile()).text());
      await saveFile(new Blob([await (await h.getFile()).arrayBuffer()], { type: meta.type }), meta.name); n++;
    } catch { /* skip unreadable */ }
  }
  return n;
}

export async function backup(fileUrl: string) {
  await need();
  const text = await textOf(fileUrl);
  const fp = await fingerprint(text);
  if (kv.getItem('wxp_backup_fp') === fp && (await readIn('Backups', 'wXp-Backup.json.gz'))) return { success: true, fileId: 'unchanged', message: 'Nothing changed since the last backup — skipped' };
  await writeIn('Backups', 'wXp-Backup.json.gz', await gzip(text), true);
  const files = await syncFiles(text);
  kv.setItem('wxp_backup_fp', fp);
  return { success: true, fileId: 'Backups/wXp-Backup.json.gz', message: `Backup saved to the wXp folder (Backups)${files ? ` · ${files} new picture/drawing file(s)` : ''}` };
}

export async function archive(fileUrl: string) {
  await need();
  if (getKeepMode() === 'overwrite') return { success: true, fileId: '', fileName: '', message: 'Overwrite mode — no extra copy kept' };
  const text = await textOf(fileUrl);
  const fp = await fingerprint(text);
  if (kv.getItem('wxp_archive_fp') === fp) return { success: true, fileId: '', fileName: '', message: 'Unchanged — no new copy' };
  const name = `wXp-${stamp()}.json.gz`;
  await writeIn('Backups/History', name, await gzip(text), true);
  kv.setItem('wxp_archive_fp', fp);
  const d = await dir('Backups/History', false);
  const names: string[] = [];
  for await (const [n, h] of d.entries()) if (h.kind === 'file' && /\.json\.gz$/.test(n)) names.push(n);
  names.sort().reverse();
  for (const n of names.slice(KEEP_COUNT)) await d.removeEntry(n).catch(() => {});
  return { success: true, fileId: name, fileName: name, message: `Copy kept in Backups/History (last ${KEEP_COUNT})` };
}

export async function latest() {
  const f = await readIn('Backups', 'wXp-Backup.json.gz');
  if (!f) return { exists: false, device: null, exportedAt: null, method: null, modifiedTime: null as string | null };
  let device: string | null = null, exportedAt: string | null = null, method: string | null = null;
  try { const j = JSON.parse(await gunzip(f)); device = j.exportedFrom?.device ?? null; exportedAt = j.exportedFrom?.at ?? null; method = j.exportedFrom?.method ?? null; } catch { /* unreadable header */ }
  return { exists: true, device, exportedAt, method, modifiedTime: new Date(f.lastModified).toISOString() };
}
export async function restoreLatest() {
  const f = await readIn('Backups', 'wXp-Backup.json.gz');
  if (!f) return { found: false, dataJson: null, message: 'No backup in the wXp folder yet' };
  await restoreFiles();
  return { found: true, dataJson: await gunzip(f), message: 'ok' };
}
export async function listArchives() {
  const files = (await listIn('Backups/History')).filter(f => /\.json\.gz$/.test(f.name)).sort((a, b) => b.name.localeCompare(a.name));
  return { archives: files.map(f => ({ id: f.name, name: f.name, modifiedTime: new Date(f.lastModified).toISOString(), size: String(f.size) })) };
}
export async function restoreArchiveFile(name: string) {
  const f = await readIn('Backups/History', name);
  if (!f) return { found: false, dataJson: null, message: 'Archive not found' };
  await restoreFiles();
  return { found: true, dataJson: await gunzip(f), message: 'ok' };
}

/** The database file the wXp folder holds (null if none / no folder / not allowed right now). Never prompts. */
export async function readDatabaseFile(): Promise<any | null> {
  try {
    if (!(await readyRoot(false))) return null;
    const f = await readIn('Database', 'wxp-database.json.gz');
    return f ? JSON.parse(await gunzip(f)) : null;
  } catch { return null; }
}

/**
 * Quietly keeps Database/wxp-database.json.gz current (quotes, prices, materials, notes, deletion marks). Never prompts.
 * The file is a ROLLOVER database: what it already holds is merged with what the app has, so it only ever grows
 * (apart from things you deleted yourself) - a freshly installed, still-empty app can never wipe it.
 */
let dbTimer: ReturnType<typeof setTimeout> | undefined; let lastDbFp = '';
export function scheduleDatabaseSave(getData: () => object, delay = 15000) {
  clearTimeout(dbTimer);
  dbTimer = setTimeout(async () => {
    try {
      if (!(await readyRoot(false))) return;
      const existing = await readDatabaseFile();
      const { report: _r, ...data } = mergeDatabaseFiles(getData(), existing);
      const text = JSON.stringify(data);
      const fp = await fingerprint(text);
      if (fp === lastDbFp) return;
      await writeIn('Database', 'wxp-database.json.gz', await gzip(text), false);
      lastDbFp = fp;
    } catch { /* silent: backup problems must never interrupt work */ }
  }, delay);
}

/** Copies a manual JSON export into Exports/ (silent if no folder). */
export async function saveExportCopy(name: string, blob: Blob): Promise<boolean> {
  try { return await writeIn('Exports', name, blob, true); } catch { return false; }
}
