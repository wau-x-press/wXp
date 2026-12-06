/**
 * The wXp folder (File System Access API). You pick ONE folder on your PC (e.g. Documents\wXp);
 * wXp creates everything else inside it:
 *     Projects/<Project name>/Drawings   original drawing files
 *     Projects/<Project name>/Final      finished Final Package PDFs (older copies in Final/Previous)
 *     Backups/                           wXp-Backup.json.gz (latest) + History/ (rotating copies)
 *     Exports/                           JSON exports
 *     Database/                          wxp-database.json.gz - quotes, price database, materials, notes (kept up to date)
 * Sync that folder with Google Drive Desktop and it is backed up online. Without it wXp still works: files stay in the app
 * and finished PDFs just download.
 */
import { idbGet, idbPut, idbDelete } from './idb';
import { getDesktop } from './electron';
import { NodeDirHandle } from './nodeFs';

const KEY = 'workspace-folder';
type Dir = any; // FileSystemDirectoryHandle (the DOM typings for the iteration helpers are incomplete)

export const fsSupported = () => typeof window !== 'undefined' && (!!getDesktop() || 'showDirectoryPicker' in window);
export const safeFolderName = (s: string) => (s || 'Untitled Project').replace(/[/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().replace(/\.+$/, '') || 'Untitled Project';

export async function getWorkspace(): Promise<Dir | null> {
  const desk = getDesktop();
  if (desk) { try { const p = await desk.workspace.get(); return p ? new NodeDirHandle(p) : null; } catch { return null; } }
  try { return (await idbGet<Dir>('snapshots', KEY)) || null; } catch { return null; }
}
export async function hasPermission(h: Dir, request = false): Promise<boolean> {
  try {
    const o = { mode: 'readwrite' };
    if ((await h.queryPermission(o)) === 'granted') return true;
    return request ? (await h.requestPermission(o)) === 'granted' : false;
  } catch { return false; }
}
/** Must be called from a click. */
export async function chooseWorkspace(): Promise<Dir | null> {
  if (!fsSupported()) return null;
  const desk = getDesktop();
  if (desk) { // Windows app: the normal "choose folder" window
    try { const p = await desk.workspace.choose(); if (!p) return null; const h = new NodeDirHandle(p); try { await ensureLayout(h); } catch { /* created later */ } return h; } catch { return null; }
  }
  try {
    const h: Dir = await (window as any).showDirectoryPicker({ id: 'wxp-projects', mode: 'readwrite', startIn: 'documents' });
    await idbPut('snapshots', KEY, h);
    try { await ensureLayout(h); } catch { /* created later */ }
    return h;
  } catch { return null; } // cancelled
}
export const forgetWorkspace = () => { const d = getDesktop(); return d ? d.workspace.forget() : idbDelete('snapshots', KEY); };

/** Full folder path (Windows app only; the browser never reveals it). */
export const workspacePath = (h: any): string | undefined => (h instanceof NodeDirHandle ? h.path : undefined);

/** "Pick a folder of drawings" (read only). Returns its files, or null if cancelled. Must be called from a click. */
export async function pickFilesFromFolder(): Promise<File[] | null> {
  const desk = getDesktop();
  const list: File[] = [];
  try {
    const dir: any = desk ? (await desk.fs.pickFolder().then(p => (p ? new NodeDirHandle(p) : null))) : await (window as any).showDirectoryPicker({ id: 'wxp-drawings', mode: 'read' });
    if (!dir) return null;
    for await (const [, h] of dir.entries()) if (h.kind === 'file') list.push(await h.getFile());
    return list;
  } catch { return null; }
}

export async function workspaceInfo(): Promise<{ supported: boolean; name?: string; path?: string; ready: boolean }> {
  const h = await getWorkspace();
  if (!h) return { supported: fsSupported(), ready: false };
  return { supported: true, name: h.name, path: workspacePath(h), ready: await hasPermission(h) };
}

export const LAYOUT = ['Projects', 'Backups', 'Backups/History', 'Exports', 'Database'];

/** Creates the standard sub-folders (safe to call any time). */
export async function ensureLayout(root: Dir): Promise<void> {
  for (const path of LAYOUT) {
    let d = root;
    for (const part of path.split('/')) d = await d.getDirectoryHandle(part, { create: true });
  }
}
/** The linked folder, only if it can be written to right now (never prompts). */
export async function readyRoot(request = false): Promise<Dir | null> {
  const root = await getWorkspace();
  if (!root || !(await hasPermission(root, request))) return null;
  return root;
}
/** A folder inside the wXp folder, e.g. dir('Backups/History'). */
export async function dir(path: string, create = true, request = false): Promise<Dir | null> {
  const root = await readyRoot(request);
  if (!root) return null;
  try {
    let d = root;
    for (const part of path.split('/').filter(Boolean)) d = await d.getDirectoryHandle(part, { create });
    return d;
  } catch { return null; }
}
export const projectDir = (projectName: string, sub: string, create = true, request = false) =>
  dir(`Projects/${safeFolderName(projectName)}${sub ? '/' + sub : ''}`, create, request);

export async function writeIn(path: string, fileName: string, blob: Blob, request = false): Promise<boolean> {
  const d = await dir(path, true, request);
  if (!d) return false;
  const w = await (await d.getFileHandle(fileName, { create: true })).createWritable();
  await w.write(blob); await w.close();
  return true;
}
export async function readIn(path: string, fileName: string): Promise<File | null> {
  const d = await dir(path, false);
  if (!d) return null;
  try { return await (await d.getFileHandle(fileName)).getFile(); } catch { return null; }
}
export async function listIn(path: string): Promise<File[]> {
  const d = await dir(path, false);
  if (!d) return [];
  const out: File[] = [];
  for await (const [, h] of d.entries()) if (h.kind === 'file') out.push(await h.getFile());
  return out;
}

export async function listProjectFiles(projectName: string, sub: string, request = false): Promise<File[]> {
  const d = await projectDir(projectName, sub, false, request);
  if (!d) return [];
  const out: File[] = [];
  for await (const [, h] of d.entries()) if (h.kind === 'file') out.push(await h.getFile());
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export async function writeProjectFile(projectName: string, sub: string, fileName: string, blob: Blob, request = true): Promise<string | null> {
  const d = await projectDir(projectName, sub, true, request);
  if (!d) return null;
  const fh = await d.getFileHandle(fileName, { create: true });
  const w = await fh.createWritable();
  await w.write(blob); await w.close();
  return `Projects/${safeFolderName(projectName)}/${sub}/${fileName}`;
}

/** Call right after a click. Re-asks the browser for access to the linked folder; false = nothing linked / refused. */
export async function ensureAccess(): Promise<'ok' | 'none' | 'denied'> {
  const h = await getWorkspace();
  if (!h) return 'none';
  if (!(await hasPermission(h, true))) return 'denied';
  try { await ensureLayout(h); } catch { /* ignore */ }
  return 'ok';
}
