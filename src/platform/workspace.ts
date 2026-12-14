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
import { getJob } from '@/business/store';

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

export interface WorkspaceInfo { supported: boolean; name?: string; path?: string; ready: boolean; missing?: boolean }
/** v6.2: `missing` = a folder is remembered but it is no longer there (moved or renamed): pick it again; nothing in the app is lost. */
export async function workspaceInfo(): Promise<WorkspaceInfo> {
  const h = await getWorkspace();
  if (!h) return { supported: fsSupported(), ready: false };
  const ready = await hasPermission(h);
  const info: WorkspaceInfo = { supported: true, name: h.name, path: workspacePath(h), ready };
  if (h instanceof NodeDirHandle) { if (!ready) info.missing = true; return info; }
  if (ready) { try { for await (const _ of h.keys()) break; } catch { return { ...info, ready: false, missing: true }; } }
  return info;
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
/** v6.4: the project's job folder. The job can point at a folder whose name differs from the project's. */
export const projectFolderName = (projectName: string): string => safeFolderName(getJob(projectName)?.folder || projectName);
/** Original drawing files stay under the project's own name, so binding a job folder never loses sight of them. */
const folderFor = (projectName: string, sub: string) => (sub.startsWith('Drawings') ? safeFolderName(projectName) : projectFolderName(projectName));
export const projectDir = (projectName: string, sub: string, create = true, request = false) =>
  dir(`Projects/${folderFor(projectName, sub)}${sub ? '/' + sub : ''}`, create, request);

/** Folders already in wXp ▸ Projects. */
export async function listProjectFolders(): Promise<string[]> {
  const d = await dir('Projects', false);
  if (!d) return [];
  const out: string[] = [];
  for await (const [name, h] of d.entries()) if (h.kind === 'directory') out.push(name);
  return out.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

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
  return `Projects/${folderFor(projectName, sub)}/${sub}/${fileName}`;
}

/** Call right after a click. Re-asks the browser for access to the linked folder; false = nothing linked / refused. */
export async function ensureAccess(): Promise<'ok' | 'none' | 'denied'> {
  const h = await getWorkspace();
  if (!h) return 'none';
  if (!(await hasPermission(h, true))) return 'denied';
  try { await ensureLayout(h); } catch { /* ignore */ }
  return 'ok';
}

/* ------------------------------------------------------------- v6.2 project folders */
/** Sub-folders of one project folder (Projects/<name>/): the SketchUp extension writes sketchup/, views/ and cad/; the app writes packages/. */
export const PROJECT_LAYOUT = ['sketchup', 'views', 'cad', 'packages', 'Drawings', 'Final'];
export const PROJECT_RECORD = 'project.wxp.json';

/** Create (or complete) the project's folder and its project.wxp.json record. Returns its path for display, or null when no folder is ready. */
export async function createProjectFolder(projectName: string, record: Record<string, any> = {}, request = true): Promise<string | null> {
  const d = await projectDir(projectName, '', true, request);
  if (!d) return null;
  for (const sub of PROJECT_LAYOUT) await d.getDirectoryHandle(sub, { create: true });
  let prev: Record<string, any> = {};
  try { prev = JSON.parse(await (await (await d.getFileHandle(PROJECT_RECORD)).getFile()).text()) || {}; } catch { /* new */ }
  const now = new Date().toISOString();
  const rec = { ...prev, ...record, name: projectName, app: 'wXp', createdAt: prev.createdAt || now, updatedAt: now };
  const w = await (await d.getFileHandle(PROJECT_RECORD, { create: true })).createWritable();
  await w.write(new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' })); await w.close();
  const root = await getWorkspace();
  const base = workspacePath(root);
  return base ? `${base}\\Projects\\${projectFolderName(projectName)}` : `Projects/${projectFolderName(projectName)}`;
}
/** Does the project's folder exist yet (never creates or prompts)? */
export async function projectFolderExists(projectName: string): Promise<boolean> {
  return !!(await projectDir(projectName, '', false, false));
}
/** The newest SketchUp take-off file in Projects/<name>/sketchup/, if any. */
export async function newestTakeoffFile(projectName: string, request = false): Promise<File | null> {
  const files = (await listProjectFiles(projectName, 'sketchup', request)).filter(f => /\.wxptakeoff\.json$|\.wxptakeoff$/i.test(f.name));
  return files.sort((a, b) => b.lastModified - a.lastModified)[0] || null;
}
/** Picture files the extension exported to Projects/<name>/views/. */
export async function projectViews(projectName: string, request = false): Promise<File[]> {
  return (await listProjectFiles(projectName, 'views', request)).filter(f => /\.(png|jpe?g|webp)$/i.test(f.name));
}
