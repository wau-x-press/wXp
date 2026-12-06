/**
 * Folder handles backed by real Windows folders (through the desktop shell).
 * They imitate the browser's FileSystemDirectoryHandle / FileSystemFileHandle closely enough that
 * workspace.ts, folderBackup.ts and the screens use ONE code path on web and desktop.
 */
import { getDesktop } from './electron';

const MIME: Record<string, string> = { pdf: 'application/pdf', json: 'application/json', gz: 'application/gzip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bin: 'application/octet-stream' };
const mimeOf = (n: string) => MIME[n.split('.').pop()?.toLowerCase() || ''] || '';
const sep = (base: string) => (base.includes('\\') ? '\\' : '/');
const join = (base: string, name: string) => base.replace(/[\\/]+$/, '') + sep(base) + name;
const notFound = (what: string) => Object.assign(new Error(`${what} not found`), { name: 'NotFoundError' });
const desk = () => { const d = getDesktop(); if (!d) throw new Error('Desktop folder access is not available here.'); return d; };

export class NodeFileHandle {
  readonly kind = 'file' as const;
  constructor(readonly path: string, readonly name: string) {}
  async getFile(): Promise<File> {
    const st = await desk().fs.stat(this.path);
    if (!st || st.kind !== 'file') throw notFound(this.name);
    const { data, mtimeMs } = await desk().fs.read(this.path);
    return new File([data as BlobPart], this.name, { lastModified: Math.round(mtimeMs), type: mimeOf(this.name) });
  }
  async createWritable() {
    const chunks: Uint8Array[] = []; const path = this.path;
    return {
      async write(d: Blob | ArrayBuffer | ArrayBufferView | string | { type: 'write'; data: any }) {
        const v: any = d && typeof d === 'object' && 'type' in d && (d as any).type === 'write' ? (d as any).data : d;
        const buf = v instanceof Blob ? new Uint8Array(await v.arrayBuffer()) : typeof v === 'string' ? new TextEncoder().encode(v)
          : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : new Uint8Array(v as ArrayBuffer);
        chunks.push(buf);
      },
      async close() {
        const total = chunks.reduce((n, c) => n + c.length, 0); const all = new Uint8Array(total); let o = 0;
        for (const c of chunks) { all.set(c, o); o += c.length; }
        await desk().fs.write(path, all);
      },
      async abort() { chunks.length = 0; },
    };
  }
  async isSameEntry(o: any) { return !!o && o.path === this.path; }
}

export class NodeDirHandle {
  readonly kind = 'directory' as const;
  readonly name: string;
  constructor(readonly path: string) { this.name = path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path; }
  async queryPermission() { return (await desk().fs.stat(this.path))?.kind === 'directory' ? 'granted' : 'denied'; }
  async requestPermission() { return this.queryPermission(); }
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    const p = join(this.path, name); const st = await desk().fs.stat(p);
    if (st && st.kind !== 'directory') throw Object.assign(new Error(`${name} is a file`), { name: 'TypeMismatchError' });
    if (!st) { if (!o?.create) throw notFound(name); await desk().fs.mkdir(p); }
    return new NodeDirHandle(p);
  }
  async getFileHandle(name: string, o?: { create?: boolean }) {
    const p = join(this.path, name); const st = await desk().fs.stat(p);
    if (st && st.kind !== 'file') throw Object.assign(new Error(`${name} is a folder`), { name: 'TypeMismatchError' });
    if (!st) { if (!o?.create) throw notFound(name); await desk().fs.write(p, new Uint8Array(0)); }
    return new NodeFileHandle(p, name);
  }
  async removeEntry(name: string, o?: { recursive?: boolean }) {
    const p = join(this.path, name);
    if (!(await desk().fs.stat(p))) throw notFound(name);
    await desk().fs.remove(p, !!o?.recursive);
  }
  async *entries(): AsyncGenerator<[string, NodeDirHandle | NodeFileHandle]> {
    for (const e of await desk().fs.list(this.path)) yield [e.name, e.kind === 'directory' ? new NodeDirHandle(join(this.path, e.name)) : new NodeFileHandle(join(this.path, e.name), e.name)];
  }
  async isSameEntry(o: any) { return !!o && o.path === this.path; }
}
