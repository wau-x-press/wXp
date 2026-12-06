/**
 * File operations the desktop app lets the screens do, limited to folders the user has chosen.
 * Pure Node (no Electron import) so the same code is unit-tested.
 * The renderer never gets a raw path it can wander with: every call is checked against the allowed roots.
 */
const fs = require('node:fs/promises');
const path = require('node:path');

const within = (root, target) => {
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};

/** Resolves symlinks of the deepest existing parent so a link cannot point outside the chosen folder. */
async function realish(p) {
  let cur = path.resolve(p); const tail = [];
  for (;;) {
    try { return path.join(await fs.realpath(cur), ...tail.reverse()); }
    catch (e) {
      const up = path.dirname(cur);
      if (up === cur) throw e;
      tail.push(path.basename(cur)); cur = up;
    }
  }
}

function makeFsOps(getRoots) {
  const check = async (p) => {
    if (typeof p !== 'string' || !p) throw new Error('No path given');
    const abs = path.resolve(p);
    const real = await realish(abs);
    for (const r of getRoots()) {
      const rr = await realish(r).catch(() => path.resolve(r));
      if (within(rr, real)) return abs;
    }
    throw new Error('wXp may only use the folder you chose.');
  };
  const kindOf = (st) => (st.isDirectory() ? 'directory' : 'file');
  return {
    check,
    async stat(p) {
      const a = await check(p);
      try { const st = await fs.stat(a); return { kind: kindOf(st), size: st.size, mtimeMs: st.mtimeMs }; } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; }
    },
    async list(p) {
      const a = await check(p);
      const out = [];
      for (const d of await fs.readdir(a, { withFileTypes: true })) {
        if (d.isDirectory()) out.push({ name: d.name, kind: 'directory', size: 0, mtimeMs: 0 });
        else if (d.isFile()) { const st = await fs.stat(path.join(a, d.name)); out.push({ name: d.name, kind: 'file', size: st.size, mtimeMs: st.mtimeMs }); }
      }
      return out;
    },
    async read(p) {
      const a = await check(p);
      const [data, st] = await Promise.all([fs.readFile(a), fs.stat(a)]);
      return { data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), mtimeMs: st.mtimeMs };
    },
    /** Writes to a temp file first, then renames, so a crash never leaves a half-written backup. */
    async write(p, data) {
      const a = await check(p);
      await fs.mkdir(path.dirname(a), { recursive: true });
      const tmp = `${a}.wxp-tmp-${process.pid}-${Date.now()}`;
      try { await fs.writeFile(tmp, Buffer.from(data.buffer ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : data)); await fs.rename(tmp, a); }
      catch (e) { await fs.rm(tmp, { force: true }).catch(() => {}); throw e; }
      return true;
    },
    async mkdir(p) { await fs.mkdir(await check(p), { recursive: true }); return true; },
    async remove(p, recursive = false) { await fs.rm(await check(p), { recursive: !!recursive, force: false }); return true; },
  };
}

module.exports = { makeFsOps, within };
