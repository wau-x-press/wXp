import { inkBlack } from './inkBlack';
import { z } from 'zod';
import { renderHtmlToPdf } from './renderHtml';

const escapeHtml = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const paperEnum = z.enum(['A4', 'A3']);
const orientEnum = z.enum(['landscape', 'portrait']);

const dims = (p: 'A4' | 'A3', o: 'landscape' | 'portrait') => {
  const [short, long] = p === 'A3' ? [297, 420] : [210, 297];
  return o === 'landscape' ? { w: long, h: short } : { w: short, h: long };
};
const pageName = (p: 'A4' | 'A3', o: 'landscape' | 'portrait') => `${p.toLowerCase()}${o === 'landscape' ? 'l' : 'p'}`;
const scaleFor = (p: 'A4' | 'A3', o: 'landscape' | 'portrait') => (p === 'A3' ? (o === 'landscape' ? 1.35 : 1.3) : (o === 'landscape' ? 1 : 0.95));
const orientLabel = (o: string) => (o === 'landscape' ? 'Landscape' : 'Portrait');

// Keep in sync with draftCombinedLayout() in src/types.ts
function combinedLayout(count: number, pageW: number, pageH: number) {
  const best = (areaW: number, areaH: number) => {
    let pick = { cols: 1, rows: count, cellW: areaW, cellH: areaH / count, fit: 0 };
    for (let cols = 1; cols <= count; cols++) {
      const rows = Math.ceil(count / cols);
      const cellW = areaW / cols, cellH = areaH / rows;
      const fitW = Math.min(cellW, cellH * (4 / 3));
      if (fitW > pick.fit) pick = { cols, rows, cellW, cellH, fit: fitW };
    }
    return pick;
  };
  const right = { ...best(pageW * 0.8, pageH), panel: 'right' as const, areaW: pageW * 0.8, areaH: pageH };
  const bottom = { ...best(pageW, pageH * 0.8), panel: 'bottom' as const, areaW: pageW, areaH: pageH * 0.8 };
  return right.cellW >= 60 && right.fit >= bottom.fit * 0.9 ? right : bottom;
}


export async function generate3dDraftPdf(input: any): Promise<any> {
    const includeNotes = !!input.includeNotesPage;
    const fit = !!input.fitToPage && input.sketches.length > 0;
    const override = Math.floor(Number(input.imagesPerPage) || 0);
    const perPage = override >= 1 ? Math.min(8, override) : Math.max(1, Math.min(8, input.sketches.length));
    const pageCount = fit ? Math.ceil(input.sketches.length / perPage) : input.sketches.length;
    const total = pageCount + (includeNotes ? 1 : 0);
    const date = escapeHtml(input.projectDate);
    const client = escapeHtml(input.projectClient || '—');
    const logoMode = input.logoMode || 'each';
    const panel = input.showInfoPanel !== false;
    const gnBody = (input.generalNotesBody || '').trim();
    const noteLinesHtml = (body: string) => {
      const lns = body.split('\n').map(r => r.replace(/\s{2,}/g, ' ').trim());
      return lns.filter((t, i) => t || (i > 0 && lns[i - 1])).map(t => {
        if (!t) return '<div class="gap"></div>';
        const b = t.match(/^[-•*]\s+(.*)$/);
        return b ? `<div class="bl"><span>•</span><span>${escapeHtml(b[1])}</span></div>` : `<div>${escapeHtml(t)}</div>`;
      }).join('');
    };
    const gnHtml = gnBody ? `<div class="gn"><div class="lbl">${escapeHtml(input.generalNotesTitle || 'General Notes')}</div>${noteLinesHtml(gnBody)}</div>` : '';
    const lastImagePage = pageCount - 1;
    const gnEvery = input.generalNotesPlacement === 'every';
    const gnFor = (p: number) => (gnEvery || (!includeNotes && p === lastImagePage) ? gnHtml : '');
    /** Notes scroll/clip area, with contact pinned below so it never gets cut off */
    const notesWrap = (inner: string) => `<div class="nb">${inner}</div>${contactHtml}`;
    const ICON = {
      email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
      phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
      whatsapp: '<path d="M3 21l1.7-4.5A9 9 0 1 1 7.5 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
    } as const;
    const lines = input.contactLines || [];
    const contactHtml = lines.length ? `<div class="ct"><div class="lbl">Contact</div>${lines.map(l => `<a href="${escapeHtml(l.href)}"><svg viewBox="0 0 24 24" fill="none" stroke="#9ca3af" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[l.kind]}</svg><span>${escapeHtml(l.value)}</span></a>`).join('')}</div>` : '';
    const noteItems = (items: { n: number; title: string; notes: string }[]) =>
      items.map(it => `<div class="ni"><div class="nt">${it.n}. ${escapeHtml(it.title)}</div>${it.notes.trim() ? `<div>${escapeHtml(it.notes.trim())}</div>` : ''}</div>`).join('');

    const infoBlocks = (name: string, pageNum: number, title: string, notesHtml: string, sizeLabel: string) => `
      <div class="brand">wXp</div>
      <div class="sec"><div class="lbl">Project</div><div class="val">${escapeHtml(name || '—')}</div><div class="sub">${date}</div></div>
      <div class="sec"><div class="lbl">Client</div><div class="val">${client}</div></div>
      <div class="sec"><div class="lbl">Page</div><div class="val">${pageNum} of ${total}</div></div>
      <div class="sec"><div class="lbl">Title</div><div class="val">${escapeHtml(title)}</div></div>
      <div class="sec notes-sec"><div class="lbl">Notes</div><div class="notes">${notesWrap(notesHtml)}</div></div>
      <div class="foot"><span class="fb">wXp</span><span>${sizeLabel}</span></div>`;

    const combinedHtml = () => {
      const paper = input.notesPaperSize || 'A4';
      const orient = input.notesOrientation || 'landscape';
      const d = dims(paper, orient);
      const L0 = combinedLayout(perPage, d.w, d.h);
      const L = panel ? L0 : { ...L0, areaW: d.w, areaH: d.h, cellW: L0.cellW * (d.w / L0.areaW) };
      const posScale = L.cellW / (orient === 'landscape' ? d.w * 0.8 : d.w);
      const out: string[] = [];
      for (let p = 0; p < pageCount; p++) {
        const group = input.sketches.slice(p * perPage, (p + 1) * perPage);
        const start = p * perPage;
        const cells = group.map((sk, i) => {
          const zoom = Number(sk.position.zoom) || 1;
          const x = (Number(sk.position.x) || 0) * posScale;
          const y = (Number(sk.position.y) || 0) * posScale;
          const rot = Number(sk.rotation) || 0;
          return `<div class="cell">${logoMode === 'each' ? '<div class="cell-wm">wXp</div>' : ''}<div class="cell-img"><img src="${escapeHtml(sk.imageUrl)}" style="transform: translate(-50%, -50%) translate(${x}px, ${y}px) scale(${zoom}) rotate(${rot}deg);" /></div><div class="cap"><b>${start + i + 1}</b> · ${escapeHtml(sk.title || `Sketch ${start + i + 1}`)}</div></div>`;
        }).join('');
        const info = `
      <div class="brand">wXp</div>
      <div class="sec"><div class="lbl">Project</div><div class="val">${escapeHtml(input.projectName || '—')}</div><div class="sub">${date}</div></div>
      <div class="sec"><div class="lbl">Client</div><div class="val">${client}</div></div>
      <div class="sec"><div class="lbl">Page</div><div class="val">${p + 1} of ${total}</div></div>
      <div class="sec notes-sec"><div class="lbl">Notes</div><div class="notes">${notesWrap(noteItems(group.map((sk, i) => ({ n: start + i + 1, title: sk.title || `Sketch ${start + i + 1}`, notes: sk.notes || '' }))) + gnFor(p))}</div></div>
      <div class="foot"><span class="fb">wXp</span><span>${paper} ${orientLabel(orient)}</span></div>`;
        out.push(`
      <div class="page combined ${L.panel === 'right' ? 'landscape' : 'portrait'} ${L.panel}" style="page: ${pageName(paper, orient)}; width: ${d.w}mm; height: ${d.h}mm; --s: ${scaleFor(paper, orient)};">
        <div class="grid-area" style="width: ${L.areaW}mm; height: ${L.areaH}mm; grid-template-columns: repeat(${L.cols}, 1fr); grid-template-rows: repeat(${L.rows}, 1fr);">
          ${logoMode === 'top' ? '<div class="watermark">wXp</div>' : ''}${cells}
        </div>
        ${panel ? `<div class="side">${info}</div>` : ''}
      </div>`);
      }
      return out.join('');
    };

    const pagesHtml = fit ? combinedHtml() : input.sketches.map((sketch, i) => {
      const paper = sketch.paperSize || 'A4';
      const orient = sketch.orientation || 'landscape';
      const d = dims(paper, orient);
      const zoom = Number(sketch.position.zoom) || 1;
      const offsetX = Number(sketch.position.x) || 0;
      const offsetY = Number(sketch.position.y) || 0;
      const rotation = Number(sketch.rotation) || 0;
      const name = sketch.projectName || input.projectName;
      const info = infoBlocks(name, i + 1, sketch.title || `Sketch ${i + 1}`, noteItems([{ n: i + 1, title: sketch.title || `Sketch ${i + 1}`, notes: sketch.notes || '' }]) + gnFor(i), `${paper} ${orientLabel(orient)}`);
      const wm = logoMode === 'each' || (logoMode === 'top' && i === 0);

      return `
      <div class="page ${orient}${panel ? '' : ' nopanel'}" style="page: ${pageName(paper, orient)}; width: ${d.w}mm; height: ${d.h}mm; --s: ${scaleFor(paper, orient)};">
        <div class="image-area">
          ${wm ? '<div class="watermark">wXp</div>' : ''}
          <img src="${escapeHtml(sketch.imageUrl)}" style="transform: translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) scale(${zoom}) rotate(${rotation}deg);" />
        </div>
        ${panel ? `<div class="side">${info}</div>` : ''}
      </div>`;
    }).join('');

    let notesHtml = '';
    if (includeNotes) {
      const paper = input.notesPagePaperSize || input.notesPaperSize || 'A4';
      const orient = input.notesPageOrientation || input.notesOrientation || 'landscape';
      const d = dims(paper, orient);
      const lineCount = Math.max(8, Math.floor((d.h - 70) / (9 * scaleFor(paper, orient))));
      const lines = Array.from({ length: lineCount }, () => '<div class="rule"></div>').join('');
      notesHtml = `
      <div class="page notes-page" style="page: ${pageName(paper, orient)}; width: ${d.w}mm; height: ${d.h}mm; --s: ${scaleFor(paper, orient)};">
        <div class="np-head">
          <div><div class="np-brand">wXp</div><div class="np-title">Reviewer Notes</div></div>
          <div class="np-meta"><div class="val">${escapeHtml(input.projectName || '—')}</div><div class="sub">${date} · Page ${total} of ${total}</div></div>
        </div>
        ${gnEvery ? '' : gnHtml}
        <div class="rules">${lines}</div>
        <div class="sigs">
          <div class="sig"><div class="sigline"></div><div class="lbl">Reviewed by</div></div>
          <div class="sig"><div class="sigline"></div><div class="lbl">Signature</div></div>
          <div class="sig"><div class="sigline"></div><div class="lbl">Date</div></div>
        </div>
      </div>`;
    }

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: 297mm 210mm; margin: 0; }
  @page a4l { size: 297mm 210mm; margin: 0; }
  @page a4p { size: 210mm 297mm; margin: 0; }
  @page a3l { size: 420mm 297mm; margin: 0; }
  @page a3p { size: 297mm 420mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif; color: #000000; }
  .page { display: flex; overflow: hidden; break-after: page; page-break-after: always; }
  .page:last-child { break-after: auto; page-break-after: auto; }
  .page.landscape { flex-direction: row; }
  .page.portrait { flex-direction: column; }
  .image-area { background: linear-gradient(180deg, #e4e6e9 0%, #d9dadc 60%, #cfd0d2 100%); position: relative; overflow: hidden; }
  .landscape .image-area { width: 80%; height: 100%; }
  .portrait .image-area { width: 100%; height: 78%; }
  .image-area img { position: absolute; left: 50%; top: 50%; max-width: 100%; max-height: 100%; object-fit: contain; transform-origin: center center; }
  .watermark { position: absolute; top: 5mm; left: 6mm; font-size: calc(32px * var(--s)); font-weight: 900; letter-spacing: -0.05em; color: rgba(15,43,70,0.22); z-index: 2; line-height: 1; }
  .side { background: #fff; display: flex; }
  .landscape .side { width: 20%; height: 100%; border-left: 0.5px solid #e5e7eb; flex-direction: column; }
  .portrait .side { width: 100%; height: 22%; border-top: 0.5px solid #e5e7eb; flex-direction: row; flex-wrap: wrap; align-content: flex-start; }
  .portrait .side > * { border-right: 0.5px solid #f3f4f6; }
  .portrait .brand { width: 16%; }
  .portrait .sec { width: 16.8%; }
  .portrait .notes-sec { width: 32%; }
  .portrait .foot { width: 100%; border-right: none; }
  .brand { font-size: calc(22px * var(--s)); font-weight: 800; letter-spacing: -0.03em; color: #000000; padding: calc(4mm * var(--s)); border-bottom: 0.5px solid #f3f4f6; background: #f9fafb; }
  .sec { padding: calc(2.5mm * var(--s)) calc(4mm * var(--s)); border-bottom: 0.5px solid #f3f4f6; }
  .lbl { font-size: calc(9px * var(--s)); text-transform: uppercase; letter-spacing: 0.1em; color: #000000; font-weight: 600; }
  .val { font-size: calc(12px * var(--s)); font-weight: 600; color: #000000; margin-top: 0.5mm; word-wrap: break-word; }
  .sub { font-size: calc(10px * var(--s)); color: #000000; margin-top: 0.5mm; }
  .notes-sec { flex: 1; overflow: hidden; display: flex; flex-direction: column; }
  .portrait .notes-sec { flex: none; max-height: calc(34mm * var(--s)); }
  .notes { font-size: calc(10.5px * var(--s)); color: #000000; line-height: 1.45; white-space: pre-wrap; margin-top: 1mm; overflow: hidden; flex: 1; }
  .foot { padding: calc(2.5mm * var(--s)) calc(4mm * var(--s)); display: flex; justify-content: space-between; font-size: calc(9px * var(--s)); color: #000000; border-top: 0.5px solid #f3f4f6; }
  .fb { font-weight: 800; color: #000000; }
  .notes-page { flex-direction: column; padding: 12mm 14mm; background: #fff; }
  .np-head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1.5px solid #0f2b46; padding-bottom: calc(3mm * var(--s)); }
  .np-brand { font-size: calc(22pt * var(--s)); font-weight: 900; letter-spacing: -0.04em; color: #0f2b46; line-height: 1; }
  .np-title { font-size: calc(10.5pt * var(--s)); text-transform: uppercase; letter-spacing: 0.15em; color: #000000; margin-top: 1.5mm; font-weight: 600; }
  .np-meta { text-align: right; }
  .rules { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; padding: 4mm 0; }
  .rule { border-bottom: 0.5px solid #cbd5e1; height: 0; }
  .sigs { display: flex; gap: 10mm; padding-top: 4mm; }
  .sig { flex: 1; }
  .grid-area { background: linear-gradient(180deg, #e4e6e9 0%, #d9dadc 60%, #cfd0d2 100%); position: relative; overflow: hidden; display: grid; gap: 2mm; padding: 2mm; flex: none; }
  .combined .watermark { font-size: calc(32px * var(--s)); top: 3mm; left: 4mm; }
  .cell { position: relative; overflow: hidden; display: flex; flex-direction: column; min-height: 0; background: rgba(255,255,255,0.25); }
  .cell-img { position: relative; flex: 1; overflow: hidden; min-height: 0; }
  .cell-img img { position: absolute; left: 50%; top: 50%; max-width: 100%; max-height: 100%; object-fit: contain; transform-origin: center center; }
  .cap { font-size: calc(9px * var(--s)); color: #000000; padding: 0.6mm 1.2mm; background: rgba(255,255,255,0.8); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .combined.bottom .side { height: 20%; }
  .combined.bottom .brand { width: 14%; }
  .combined.bottom .sec { width: 18%; }
  .combined.bottom .notes-sec { width: 32%; max-height: none; }
  .nopanel .image-area { width: 100% !important; height: 100% !important; }
  .notes { white-space: normal; display: flex; flex-direction: column; min-height: 0; }
  .nb { flex: 1; min-height: 0; overflow: hidden; }
  .ct { flex-shrink: 0; }
  .ni { margin-bottom: 1.2mm; white-space: pre-wrap; }
  .nt { font-weight: 700; color: #000000; }
  .gn { margin-top: 2mm; padding-top: 1.5mm; border-top: 0.5px solid #e5e7eb; font-size: calc(10.5px * var(--s)); color: #000000; line-height: 1.45; }
  .gn .bl { display: grid; grid-template-columns: 0.9em 1fr; }
  .gn .gap { height: 1.2mm; }
  .ct { margin-top: 3.5mm; padding-top: 2mm; border-top: 0.5px solid #e5e7eb; }
  .ct .lbl { margin-bottom: 0.8mm; }
  .ct a { display: grid; grid-template-columns: 1.15em 1fr; column-gap: 1.6mm; align-items: center; margin-top: 0.9mm; color: #000000; font-weight: 500; font-size: calc(11.5px * var(--s)); text-decoration: none; }
  .ct svg { width: 1em; height: 1em; }
  .ct span { overflow-wrap: anywhere; }
  .cell-wm { position: absolute; top: 1mm; left: 1.5mm; font-size: calc(16px * var(--s)); font-weight: 900; color: rgba(15,43,70,0.22); z-index: 2; line-height: 1; }
  .sigline { border-bottom: 0.75px solid #0f2b46; height: calc(10mm * var(--s)); margin-bottom: 1.5mm; }
</style>
</head>
<body>
${pagesHtml}
${notesHtml}
</body>
</html>`;

    const { url } = await renderHtmlToPdf(inkBlack(html), `${(input.projectName || '3D Drafts').replace(/[/\\:*?"<>|]/g, '')}.pdf`);

    return { url };
}
