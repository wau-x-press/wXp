/**
 * HTML -> PDF in the browser (replaces the Zite server renderer).
 *
 * The page is laid out in a hidden iframe, each page is photographed with html2canvas and placed on a
 * PDF page of the right size with pdf-lib. That makes it one click on every device (no print dialog),
 * at the cost of the text being a picture rather than selectable text. The Electron app will later plug
 * in Chromium's real printToPDF behind this same function.
 *
 * What counts as "a page", in order:
 *   1. elements with data-sheet (Final Package documents)  2. elements with class "page" (3D drafts)
 *   3. otherwise the flow is cut to the @page size, at page-break markers and between rows, never mid-row.
 */
import { blobForUrl, isLocalFileUrl } from '../files';
import { getDesktop } from '../electron';

const PX_MM = 96 / 25.4;
const mmToPt = (mm: number) => (mm * 72) / 25.4;

const PAPERS: Record<string, [number, number]> = { a4: [210, 297], a3: [297, 420], letter: [215.9, 279.4] };

export interface PageBox { w: number; h: number; mt: number; mr: number; mb: number; ml: number }

/** Reads the unnamed @page rule: size and margins (mm). */
export function parsePageRule(html: string): PageBox {
  const box: PageBox = { w: 210, h: 297, mt: 0, mr: 0, mb: 0, ml: 0 };
  const rules = [...html.matchAll(/@page\s*([\w-]*)\s*\{([^}]*)\}/g)].filter(m => !m[1]);
  const body = rules.map(m => m[2]).join(';');
  const size = body.match(/size\s*:\s*([^;]+)/i)?.[1].trim().toLowerCase();
  if (size) {
    const nums = [...size.matchAll(/([\d.]+)\s*mm/g)].map(m => parseFloat(m[1]));
    if (nums.length >= 2) { box.w = nums[0]; box.h = nums[1]; }
    else {
      const name = Object.keys(PAPERS).find(k => size.includes(k));
      if (name) { [box.w, box.h] = PAPERS[name]; if (size.includes('landscape')) [box.w, box.h] = [box.h, box.w]; }
    }
  }
  const m = body.match(/margin\s*:\s*([^;]+)/i)?.[1].trim();
  if (m) {
    const v = m.split(/\s+/).map(s => (parseFloat(s) || 0));
    const [t, r = t, b = t, l = r] = v;
    Object.assign(box, { mt: t, mr: r, mb: b, ml: l });
  }
  return box;
}

const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(b); });

/** Local file URLs (wxp-files/…) mean nothing inside a fresh document, so they are inlined first. */
export async function inlineLocalImages(html: string): Promise<string> {
  const urls = new Set<string>();
  for (const m of html.matchAll(/(?:src=|url\()\s*["']?([^"')\s>]+)/g)) {
    const u = m[1].replace(/&amp;/g, '&');
    if (isLocalFileUrl(u) || (u as string).startsWith('blob:')) urls.add(u);
  }
  let out = html;
  for (const u of urls) {
    try {
      const blob = await blobForUrl(u);
      if (!blob) continue;
      out = out.split(u).join(await blobToDataUrl(blob));
    } catch { /* leave as is */ }
  }
  return out;
}

async function loadFrame(html: string, widthPx: number): Promise<HTMLIFrameElement> {
  const iframe = document.createElement('iframe');
  Object.assign(iframe.style, { position: 'fixed', left: '-20000px', top: '0', width: `${widthPx}px`, height: '1200px', border: '0', opacity: '0', pointerEvents: 'none' });
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  // Drop remote font links (offline-safe); the app's own bundled fonts are copied in below instead.
  const clean = html.replace(/<link[^>]+fonts\.googleapis[^>]*>/gi, '');
  doc.open(); doc.write(clean); doc.close();
  // Bundled fonts and Tailwind classes used inside the HTML
  document.querySelectorAll('link[rel="stylesheet"], style').forEach(n => {
    const c = n.cloneNode(true) as HTMLElement;
    if (c.tagName === 'LINK') (c as HTMLLinkElement).href = (n as HTMLLinkElement).href;
    doc.head.insertBefore(c, doc.head.firstChild);
  });
  const base = doc.createElement('style');
  base.textContent = 'html,body{background:#fff !important;} body{margin:0;} ';
  doc.head.appendChild(base);
  await new Promise<void>(r => { let n = 0; const t = () => (doc.readyState === 'complete' || n++ > 40 ? r() : setTimeout(t, 50)); t(); });
  try { await (doc as any).fonts?.ready; } catch { /* ignore */ }
  await Promise.all([...doc.images].map(im => (im.complete ? Promise.resolve() : new Promise<void>(r => { im.onload = im.onerror = () => r(); setTimeout(r, 8000); }))));
  // html2canvas ignores CSS `zoom`; a scale transform gives the same result
  doc.querySelectorAll<HTMLElement>('[style*="zoom"]').forEach(el => {
    const z = parseFloat(el.style.getPropertyValue('zoom') || (el.style as any).zoom);
    if (z && z !== 1) { (el.style as any).zoom = ''; el.style.transform = `scale(${z})`; el.style.transformOrigin = '0 0'; }
  });
  return iframe;
}

type Shot = { canvas: HTMLCanvasElement; wMm: number; hMm: number };

/** Chooses cut positions (px) for a long flow: page-break markers first, then never through a row/line. */
export function planCuts(totalH: number, pageH: number, breaks: number[], blocks: { top: number; bottom: number }[]): number[] {
  const cuts: number[] = [0];
  const starts = [...new Set([0, ...breaks.filter(b => b > 0 && b < totalH)])].sort((a, b) => a - b);
  for (let s = 0; s < starts.length; s++) {
    let y = starts[s];
    const end = s + 1 < starts.length ? starts[s + 1] : totalH;
    if (y !== 0) cuts.push(y);
    while (end - y > pageH + 1) {
      let cut = y + pageH;
      for (let guard = 0; guard < 50; guard++) {
        const span = blocks.find(b => b.top < cut - 1 && b.bottom > cut + 1 && b.top > y);
        if (!span) break;
        cut = span.top;
      }
      if (cut - y < pageH * 0.4) cut = y + pageH; // one huge block: hard cut
      cuts.push(cut); y = cut;
    }
  }
  return [...new Set(cuts)].sort((a, b) => a - b);
}

const pdfName = (fileName: string) => {
  const safe = (fileName || 'document').replace(/[/\\:*?"<>|]/g, '').trim() || 'document';
  return /\.pdf$/i.test(safe) ? safe : `${safe}.pdf`;
};

/** Number of Final-Package sheets in the html (each must come out as exactly one PDF page). */
export const countSheets = (html: string) => (html.match(/\sdata-sheet\s*=/g) || []).length;

/** Removes every `@media print{…}` block (brace-matched). */
export function stripPrintMedia(css: string): string {
  let out = '', i = 0;
  const re = /@media\s+print\b[^{]*\{/g;
  for (let m; (m = re.exec(css)); ) {
    out += css.slice(i, m.index);
    let depth = 1, j = re.lastIndex;
    while (j < css.length && depth) { const c = css[j++]; if (c === '{') depth++; else if (c === '}') depth--; }
    i = j; re.lastIndex = j;
  }
  return out + css.slice(i);
}

let stylesCache: { css: string; base: string } | null = null;
async function appStyles(): Promise<{ css: string; base: string }> {
  if (stylesCache) return stylesCache;
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
  let css = '';
  for (const l of links) { try { css += stripPrintMedia(await (await fetch(l.href)).text()) + '\n'; } catch { /* skip */ } }
  for (const st of document.querySelectorAll('style')) css += stripPrintMedia(st.textContent || '') + '\n';
  return (stylesCache = { css, base: links[0] ? new URL('./', links[0].href).href : document.baseURI });
}

/**
 * Windows app: Chromium's own printer. Text stays text (selectable, sharp, small files).
 * Returns null when it cannot be trusted (any error, or a sheet document whose page count is off),
 * so the caller falls back to the picture method below and nothing is ever lost.
 */
async function renderViaChromium(html: string, fileName: string, inlined: string, box: PageBox): Promise<{ url: string; fileName: string } | null> {
  const desk = getDesktop();
  if (!desk) return null;
  try {
    // The app's own stylesheets (bundled fonts, Tailwind classes) travel with the page, but WITHOUT the app's
    // @media print rules: those are written for printing the app screen and would add blank pages here.
    const { css, base } = await appStyles();
    const clean = inlined.replace(/<link[^>]+fonts\.googleapis[^>]*>/gi, '');
    const extra = `<base href="${base}"><style>${css}</style><style>html,body{background:#fff !important;}body{margin:0;}[data-sheet]{break-inside:avoid;}</style>`;
    const doc = /<\/head>/i.test(clean) ? clean.replace(/<head[^>]*>/i, m => m + extra) : `<!doctype html><html><head><meta charset="utf-8">${extra}</head><body>${clean}</body></html>`;
    const bytes = await desk.printToPDF({ html: doc, widthMm: box.w, heightMm: box.h });
    const { PDFDocument } = await import('pdf-lib');
    const pdf = await PDFDocument.load(bytes);
    const sheets = countSheets(html);
    if (sheets > 0 && pdf.getPageCount() !== sheets) { console.warn(`[pdf] Chromium gave ${pdf.getPageCount()} pages for ${sheets} sheets - using the picture method`); return null; }
    if (pdf.getPageCount() < 1) return null;
    pdf.setProducer('wXp');
    const out = await pdf.save();
    return { url: URL.createObjectURL(new Blob([out], { type: 'application/pdf' })), fileName: pdfName(fileName) };
  } catch (e) { console.warn('[pdf] Chromium printing failed - using the picture method', e); return null; }
}

export async function renderHtmlToPdf(html: string, fileName: string, opts: { scale?: number } = {}): Promise<{ url: string; fileName: string }> {
  const box = parsePageRule(html);
  const inlined = await inlineLocalImages(html);
  const real = await renderViaChromium(html, fileName, inlined, box);
  if (real) return real;
  const [{ default: html2canvas }, { PDFDocument }] = await Promise.all([import('html2canvas-pro'), import('pdf-lib')]);
  const contentWmm = box.w - box.ml - box.mr;
  const iframe = await loadFrame(inlined, Math.ceil(contentWmm * PX_MM));
  try {
    const doc = iframe.contentDocument!;
    const body = doc.body;
    const shots: Shot[] = [];
    const scaleFor = (wPx: number) => opts.scale ?? Math.min(3, Math.max(1.5, 2800 / wPx));
    const snap = async (el: HTMLElement, crop?: { y: number; h: number; x?: number; w?: number }) => {
      const r = el.getBoundingClientRect();
      const w = crop?.w ?? Math.ceil(r.width), h = crop?.h ?? Math.ceil(r.height);
      const canvas = await html2canvas(el, {
        scale: scaleFor(w), backgroundColor: '#ffffff', useCORS: true, logging: false,
        ...(crop ? { x: crop.x ?? 0, y: crop.y, width: w, height: h, scrollX: 0, scrollY: 0 } : {}),
        windowWidth: Math.ceil(Math.max(r.width, iframe.clientWidth)),
      });
      return canvas;
    };

    let sheets = [...doc.querySelectorAll<HTMLElement>('[data-sheet]')];
    if (!sheets.length) sheets = [...doc.querySelectorAll<HTMLElement>('.page')].filter(e => !e.parentElement?.closest('.page'));
    if (sheets.length) {
      for (const el of sheets) {
        const r = el.getBoundingClientRect();
        const canvas = await snap(el);
        shots.push({ canvas, wMm: r.width / PX_MM, hMm: r.height / PX_MM });
      }
    } else {
      // Flow content: cut to the page's content area
      const contentH = (box.h - box.mt - box.mb) * PX_MM;
      const totalH = Math.max(body.scrollHeight, body.getBoundingClientRect().height);
      const top0 = body.getBoundingClientRect().top;
      const breaks = [...doc.querySelectorAll<HTMLElement>('*')]
        .filter(e => e !== body && (/^always|^page$/.test(e.style.getPropertyValue('break-before')) || /always|page/.test(e.style.getPropertyValue('page-break-before')) || e.classList.contains('page-break-before')))
        .map(e => e.getBoundingClientRect().top - top0).filter(y => y > 4);
      const blocks = [...doc.querySelectorAll<HTMLElement>('tr, p, li, h1, h2, h3, h4, h5, h6, img, svg')]
        .map(e => { const r = e.getBoundingClientRect(); return { top: r.top - top0, bottom: r.bottom - top0 }; }).filter(b => b.bottom - b.top < contentH * 0.6);
      const cuts = planCuts(totalH, contentH, breaks, blocks);
      const wPx = Math.ceil(contentWmm * PX_MM);
      for (let i = 0; i < cuts.length; i++) {
        const y0 = cuts[i], y1 = i + 1 < cuts.length ? cuts[i + 1] : totalH;
        if (y1 - y0 < 2) continue;
        const canvas = await snap(body, { y: Math.floor(y0), h: Math.ceil(y1 - y0), w: wPx });
        shots.push({ canvas, wMm: box.w, hMm: box.h });
        (shots[shots.length - 1] as any).margins = box;
      }
    }

    const pdf = await PDFDocument.create();
    for (const s of shots) {
      const jpg = await pdf.embedJpg(await (await new Promise<Blob>(r => s.canvas.toBlob(b => r(b!), 'image/jpeg', 0.92))).arrayBuffer());
      const page = pdf.addPage([mmToPt(s.wMm), mmToPt(s.hMm)]);
      const m: PageBox | undefined = (s as any).margins;
      if (m) {
        const w = mmToPt(s.wMm - m.ml - m.mr), h = (s.canvas.height / s.canvas.width) * w;
        page.drawImage(jpg, { x: mmToPt(m.ml), y: mmToPt(s.hMm - m.mt) - h, width: w, height: h });
      } else page.drawImage(jpg, { x: 0, y: 0, width: mmToPt(s.wMm), height: mmToPt(s.hMm) });
      s.canvas.width = s.canvas.height = 0; // free memory
    }
    if (!shots.length) pdf.addPage([mmToPt(box.w), mmToPt(box.h)]);
    pdf.setProducer('wXp');
    const bytes = await pdf.save();
    return { url: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), fileName: pdfName(fileName) };
  } finally {
    iframe.remove();
  }
}
