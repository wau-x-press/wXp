/** PDF page -> picture (pdf.js). Used for drawing previews and thumbnails; the printed package keeps the real vector PDF. */
let ready: Promise<typeof import('pdfjs-dist')> | null = null;
async function pdfjs() {
  if (!ready) {
    ready = (async () => {
      const lib = await import('pdfjs-dist');
      try {
        const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        lib.GlobalWorkerOptions.workerSrc = worker;
      } catch { /* test environment: pdf.js falls back to a fake worker */ }
      return lib;
    })();
  }
  return ready;
}

export async function pdfPageCount(bytes: Uint8Array): Promise<number> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  const n = doc.numPages; await task.destroy(); return n;
}

/** Renders one page (1-based) so its longest side is `maxSide` px. */
export async function rasterizePdf(bytes: Uint8Array, opts: { page?: number; maxSide?: number; type?: 'image/png' | 'image/jpeg'; quality?: number } = {}): Promise<{ blob: Blob; width: number; height: number }> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(opts.page ?? 1);
    const v1 = page.getViewport({ scale: 1 });
    const k = (opts.maxSide ?? 2200) / Math.max(v1.width, v1.height);
    const viewport = page.getViewport({ scale: k });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
    const type = opts.type ?? 'image/png';
    const blob = await new Promise<Blob>(r => canvas.toBlob(b => r(b!), type, opts.quality ?? 0.9));
    const out = { blob, width: canvas.width, height: canvas.height };
    canvas.width = canvas.height = 0;
    return out;
  } finally { await task.destroy(); }
}
