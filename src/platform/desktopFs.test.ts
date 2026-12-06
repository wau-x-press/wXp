// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripPrintMedia, countSheets } from './pdf/renderHtml';

const require = createRequire(import.meta.url);
const { makeFsOps } = require('../../electron/fsops.cjs');

let root: string; let NodeDirHandle: any; let ensureLayout: any;

beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'wxp-fs-'));
  const ops = makeFsOps(() => [root]);
  (globalThis as any).window = { wxpDesktop: { isDesktop: true, fs: { ...ops } } };
  ({ NodeDirHandle } = await import('./nodeFs'));
  ({ ensureLayout } = await import('./workspace'));
});
afterAll(() => { fs.rmSync(root, { recursive: true, force: true }); delete (globalThis as any).window; });

describe('desktop folder handles', () => {
  it('creates the standard wXp layout', async () => {
    await ensureLayout(new NodeDirHandle(root));
    for (const p of ['Projects', 'Backups/History', 'Exports', 'Database']) expect(fs.statSync(path.join(root, p)).isDirectory()).toBe(true);
  });
  it('writes, reads, lists and removes files like the browser handles do', async () => {
    const d = new NodeDirHandle(root);
    const dir = await d.getDirectoryHandle('Exports');
    const w = await (await dir.getFileHandle('a.json', { create: true })).createWritable();
    await w.write(new Blob(['{"x":1}'])); await w.close();
    const f = await (await dir.getFileHandle('a.json')).getFile();
    expect(await f.text()).toBe('{"x":1}'); expect(f.type).toBe('application/json');
    const names: string[] = []; for await (const [n, h] of dir.entries()) names.push(n + ':' + h.kind);
    expect(names).toEqual(['a.json:file']);
    await dir.removeEntry('a.json');
    await expect(dir.getFileHandle('a.json')).rejects.toMatchObject({ name: 'NotFoundError' });
  });
  it('getFileHandle(create) does not wipe an existing file', async () => {
    const dir = await new NodeDirHandle(root).getDirectoryHandle('Exports');
    const w = await (await dir.getFileHandle('keep.bin', { create: true })).createWritable(); await w.write(new Uint8Array([9, 9])); await w.close();
    await dir.getFileHandle('keep.bin', { create: true });
    expect((await (await dir.getFileHandle('keep.bin')).getFile()).size).toBe(2);
  });
  it('refuses anything outside the chosen folder', async () => {
    const ops = (globalThis as any).window.wxpDesktop.fs;
    await expect(ops.read(path.join(root, '..', 'etc-passwd'))).rejects.toThrow(/only use the folder/);
    await expect(ops.list(os.tmpdir())).rejects.toThrow(/only use the folder/);
    const link = path.join(root, 'escape'); fs.symlinkSync(os.tmpdir(), link);
    await expect(ops.list(link)).rejects.toThrow(/only use the folder/);
  });
  it('permission query reports a missing folder as denied', async () => {
    expect(await new NodeDirHandle(root).queryPermission()).toBe('granted');
    expect(await new NodeDirHandle(path.join(root, 'nope')).queryPermission()).toBe('denied');
  });
});

describe('real-PDF helpers', () => {
  it('strips @media print blocks (nested braces) but keeps the rest', () => {
    const css = '.a{color:red}@media print{body{x:1}@page{size:A4}.b{c:d}}.e{f:g}@media screen{.h{i:j}}';
    expect(stripPrintMedia(css)).toBe('.a{color:red}.e{f:g}@media screen{.h{i:j}}');
  });
  it('counts sheets', () => {
    expect(countSheets('<div data-sheet="a"></div><div class="x" data-sheet="b"></div><p>data-sheet</p>')).toBe(2);
  });
});
