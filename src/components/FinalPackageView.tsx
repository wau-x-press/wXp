import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useUpload } from '@/platform/upload';
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { toast } from 'sonner';
import { X, GripVertical, PackageCheck, Loader2, AlertTriangle, OctagonAlert, CheckCircle2, ExternalLink, FileSearch, Pencil, TextCursorInput, Download, CloudUpload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { AppState } from '../types';
import { coverPageDims, resolveCoverSettings, defaultDraftSettings, resolveDraftPage, draftExtras, draftGeneralNotesBlock, draftContactLines } from '../types';
import type { PackageDocKey } from './PrintView';
import { PackageDocSheets, MM, type SheetCtx } from './PackagePages';
import QuoteRefsPicker from './QuoteRefsPicker';
import SheetViewer from './SheetViewer';
import PackageFindBar from './PackageFindBar';
import { editPackageDoc, DOC_LABELS, getPackageSettings, applyEstimateSource, docStatus, preflight, sourceLabel, docPaper, packageHash, stampPackageDates, type FinalPackageSettings, type DocStatus, type DocPaper, type PackageDocRow } from '../lib/finalPackage';
import { getGrandTotal } from '../engine';
import { buildDrawingPdfInput } from '../lib/drawingSheet';
import { withDriveRetry } from '../lib/driveGuard';
import { generateGenericPdf, generateDrawingPdf, generate3dDraftPdf, mergeFinalPackage, savePackageToDrive, countPdfPages } from '@/platform/api';
import { mergedDrawings } from '../lib/sketchDrawings';
import { focusRecord, flashField } from '../lib/focusRecord';

/** Skipped for now — survives closing the package, comes back on the next Scan. */
let snoozedChecks: string[] = [];
import { fixPrompt, appPromptFor, type Check } from '../lib/finalPackage';
import { Copy, EyeOff, Eye, Info, ScanSearch } from 'lucide-react';

const HTML_DOCS: PackageDocKey[] = ['cover', 'transmittal', 'summary', 'full', 'timber', 'materials', 'invoice'];
const K = (n: number) => `K ${n.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mb = (n: number) => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim();

const BADGE: Record<DocStatus, string> = {
  ready: 'bg-success/15 text-success border-success/30',
  missing: 'bg-warning/15 text-warning border-warning/30',
  empty: 'bg-muted text-muted-foreground border-border',
};
const BADGE_TEXT: Record<DocStatus, string> = { ready: 'Ready', missing: 'Missing info', empty: 'Empty' };

interface Props { state: AppState; onChange: (p: Partial<AppState>) => void; onClose: () => void }

export default function FinalPackageView({ state: rawState, onChange, onClose }: Props) {
  const settings = getPackageSettings(rawState);
  const state = useMemo(() => settings.overrideDates ? stampPackageDates(rawState) : rawState, [rawState, settings.overrideDates]);
  const save = (p: Partial<FinalPackageSettings>) => onChange({ finalPackage: { ...settings, ...p } });
  const priced = useMemo(() => applyEstimateSource(state, settings.source), [state, settings.source]);
  const labelOf = (k: PackageDocKey) => settings.docTitles?.[k]?.trim() || DOC_LABELS[k];
  const included = settings.order.filter(k => settings.included[k] !== false);
  const checks = useMemo(() => preflight(state, priced, included), [state, priced, included.join(',')]);
  const hidden = settings.skippedChecks || [];
  const [snoozed, setSnoozed] = useState<string[]>(snoozedChecks);
  useEffect(() => { snoozedChecks = snoozed; }, [snoozed]);
  const skipped = [...hidden, ...snoozed];
  const blocked = checks.some(c => c.level === 'block' && !skipped.includes(c.id));
  const [selected, setSelected] = useState<PackageDocKey>(included[0] || 'cover');
  const [confirmDrive, setConfirmDrive] = useState<null | { exists: boolean; modified?: string; then: 'build' | 'upload' }>(null);
  // Last Final built in this session — can be uploaded to Drive without rebuilding.
  const lastFinal = useRef<{ bytes: Uint8Array<ArrayBuffer>; pages: number; hash: string; size: number } | null>(null);
  const [hasLastFinal, setHasLastFinal] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const coverDims = coverPageDims(state.paperSize || 'A4', resolveCoverSettings(state.coverPage).orientation);
  const hash = packageHash(priced, settings);
  const unchanged = !!settings.lastSaved?.hash && settings.lastSaved.hash === hash;
  const [busy, setBusy] = useState<string | null>(null);
  const { upload } = useUpload();
  const hiddenRef = useRef<HTMLDivElement>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const reportPages = useCallback((k: PackageDocKey, n: number) => setCounts(c => c[k] === n ? c : { ...c, [k]: n }), []);
  // Real page counts measured from the generated PDFs — these win over the on-screen estimate.
  const [real, setReal] = useState<Record<string, number> | null>(null);
  const cnt = (k: PackageDocKey) => real?.[k] ?? counts[k] ?? 1;
  const projectName = state.project.name || 'Untitled Project';
  // Empty documents are skipped in the PDF, so they are not listed or counted either.
  const listed = included.filter(k => docStatus(priced, k).status !== 'empty');
  const totalPages = listed.reduce((s, k) => s + cnt(k), 0);
  const startOf = (k: PackageDocKey) => { const i = listed.indexOf(k); return 1 + (i < 0 ? 0 : listed.slice(0, i).reduce((s, d) => s + cnt(d), 0)); };
  const docRows: PackageDocRow[] = listed.map((k, i) => {
    const pp = docPaper(state, k, coverDims); const n = cnt(k); const a = startOf(k);
    const paperText = k === 'drawings' ? `${pp.size} Landscape${(state.drawingSettings?.includeRegisterSheet ?? true) ? ' (+ A4 Portrait register)' : ''}` : `${pp.size} ${pp.orient === 'portrait' ? 'Portrait' : 'Landscape'}`;
    return { n: i + 1, label: labelOf(k), paper: paperText, sheets: n, pages: n > 1 ? `${a}–${a + n - 1}` : `${a}` };
  });
  const ctxFor = (k: PackageDocKey, stamp: boolean): SheetCtx => ({ paper: docPaper(state, k, coverDims), stamp, label: labelOf(k), project: projectName, startPage: startOf(k), total: totalPages, onPages: stamp ? n => reportPages(k, n) : undefined });
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = settings.order.indexOf(e.active.id as PackageDocKey);
    const to = settings.order.indexOf(e.over.id as PackageDocKey);
    save({ order: arrayMove(settings.order, from, to) });
  };

  const htmlPdf = async (doc: PackageDocKey) => {
    // The off-screen copy can still be mounting (e.g. right after a setting change) — wait briefly for it.
    let el = hiddenRef.current?.querySelector(`[data-pkg-doc="${doc}"]`);
    for (let i = 0; !el?.firstElementChild && i < 40; i++) {
      await new Promise(r => setTimeout(r, 100));
      el = hiddenRef.current?.querySelector(`[data-pkg-doc="${doc}"]`);
    }
    if (!el) throw new Error(`${labelOf(doc)} preview not ready`);
    const copy = el.cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[data-measure]').forEach(n => n.remove());
    let size = `${docPaper(state, doc, coverDims).w}mm ${docPaper(state, doc, coverDims).h}mm`;
    if (doc === 'drawings') {
      // Only the register sheet is HTML; the drawings themselves come from the drawing PDF.
      const root = copy.querySelector('[data-sheet]')?.parentElement;
      const reg = root?.firstElementChild as HTMLElement | null;
      if (!root || !reg) throw new Error('Drawing register not ready');
      [...root.children].slice(1).forEach(n => n.remove());
      Object.assign(reg.style, { height: '297mm', minHeight: '297mm', overflow: 'hidden', boxShadow: 'none', margin: '0' });
      size = '210mm 297mm';
    }
    const margin = '0';
    const html = `<!doctype html><html><head><meta charset="utf-8"/>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;700&family=Montserrat:wght@400;600;700&family=Outfit:wght@400;600;700&display=swap" rel="stylesheet"/>
<style>@page{size:${size};margin:${margin};}*{box-sizing:border-box;}body{margin:0;padding:0;font-family:'Montserrat','Helvetica Neue',sans-serif;color:#1a1a1a;font-size:11px;line-height:1.5;}.page-break-before{page-break-before:always;break-before:page;}.print-table{width:100%;border-collapse:collapse;}</style>
</head><body>${copy.innerHTML}</body></html>`;
    const r = await generateGenericPdf({ html, fileName: labelOf(doc) });
    return { url: r.url };
  };

  const draftPdf = async (light: boolean) => {
    const sk = [...(state.draftSketches || [])].sort((a, b) => a.order - b.order).filter(s => s.imageUrl || s.thumbnailUrl);
    const ds = state.draftSettings || defaultDraftSettings();
    const fallback = state.project.name || 'Untitled Project';
    const ex = draftExtras(ds);
    const gn = draftGeneralNotesBlock(ds, sk);
    const r = await generate3dDraftPdf({
      sketches: sk.map(s => { const p = resolveDraftPage(s, ds, fallback); return { title: s.title, notes: s.notes, imageUrl: (light ? (s.thumbnailUrl || s.imageUrl) : (s.imageUrl || s.thumbnailUrl))!, position: s.position || { x: 0, y: 0, zoom: 1 }, rotation: s.rotation ?? 0, projectName: p.projectName, paperSize: p.paperSize, orientation: p.orientation }; }),
      projectName: ds.projectName.trim() || fallback, projectDate: state.project.date || new Date().toISOString().slice(0, 10), projectClient: state.project.client || '',
      includeNotesPage: ds.includeNotesPage, fitToPage: !!ds.fitToPage, imagesPerPage: ds.imagesPerPage || 0, notesPaperSize: ds.paperSize, notesOrientation: ds.orientation,
      logoMode: ex.logoMode, showInfoPanel: ex.showInfoPanel, generalNotesTitle: gn?.title, generalNotesBody: gn?.body, generalNotesPlacement: ex.generalNotes.placement,
      notesPagePaperSize: ex.notesPagePaperSize, notesPageOrientation: ex.notesPageOrientation, contactLines: draftContactLines(ds),
    });
    return { url: r.url };
  };

  const finalName = `${clean(projectName) || 'wXp'}.pdf`;

  /** Uploads a built Final to Drive as the project's single file (old one goes to Backups, last 3 kept). */
  const saveToDrive = async (bytes: Uint8Array<ArrayBuffer>, pages: number, h: string, size: number) => {
    setBusy('Saving Final to the project folder…');
    try {
      // Upload first so the Drive save only receives a link (large packages exceed the request size limit).
      const { url: fileUrl } = await upload(new Blob([bytes], { type: 'application/pdf' }), finalName);
      const r = await withDriveRetry(() => savePackageToDrive({ fileUrl, projectName }));
      save({ lastSaved: { at: Date.now(), link: r.link, pages, hash: h, bytes: size, fileName: finalName } });
      toast.success(`Final saved to ${r.folderPath}/${finalName}${r.exists ? ` · previous version kept in Final/Previous (${r.backups} of 3)` : ''}`);
    } catch (err) {
      console.error(err);
      toast.warning(`Could not save into the projects folder (${(err as Error).message || 'unknown reason'}) — your downloaded copy is safe. Use "Save last Final to project folder" to retry.`);
    }
  };

  /** Asks Drive whether this project already has a Final, then shows the overwrite warning. */
  const askDrive = async (then: 'build' | 'upload') => {
    setBusy('Checking the project folder…');
    try {
      const r = await withDriveRetry(() => savePackageToDrive({ projectName, checkOnly: true }));
      setConfirmDrive({ exists: r.exists, modified: r.existingModified, then });
    } catch (err) {
      console.error(err);
      toast.error(`${(err as Error).message || 'Could not reach the projects folder.'} Use "Final only" to still get your PDF.`);
    } finally { setBusy(null); }
  };

  const uploadLast = () => { const f = lastFinal.current; if (f) void saveToDrive(f.bytes, f.pages, f.hash, f.size).finally(() => setBusy(null)); };

  const build = async (mode: 'proof' | 'final', toDrive = false) => {
    const light = mode === 'proof';
    const docs = included.filter(k => docStatus(priced, k).status !== 'empty');
    if (!docs.length) { toast.error('Nothing to include — every ticked document is empty'); return; }
    try {
      const parts: { label: string; url?: string; base64?: string }[] = [];
      for (const doc of docs) {
        setBusy(`${light ? 'Proof' : 'Final'}: ${labelOf(doc)}…`);
        if (HTML_DOCS.includes(doc)) parts.push({ label: labelOf(doc), ...(await htmlPdf(doc)) });
        else if (doc === 'drawings') {
          if ((state.drawingSettings?.includeRegisterSheet ?? true) && mergedDrawings(state).length) parts.push({ label: labelOf('drawings'), ...(await htmlPdf('drawings')) });
          const input = buildDrawingPdfInput(state);
          if (input) { const r = await withDriveRetry(() => generateDrawingPdf(input)); if (r.pdfBase64) {
            // Large drawing PDFs are uploaded first so the combine step only receives a link (avoids "too large" errors).
            const blob = new Blob([Uint8Array.from(atob(r.pdfBase64), c => c.charCodeAt(0))], { type: 'application/pdf' });
            const { url } = await upload(blob, 'drawings.pdf');
            parts.push({ label: labelOf('drawings'), url });
          } }
        } else if (doc === '3dDraft') parts.push({ label: labelOf('3dDraft'), ...(await draftPdf(light)) });
      }
      // Measure the real page count of every part, then rebuild the transmittal so its page list matches.
      if (docs.includes('transmittal')) {
        setBusy('Checking page numbers…');
        // URL parts are counted on the server; large inline PDFs (drawings) are counted here to keep the request small.
        const { counts: remote } = await countPdfPages({ parts: parts.map(p => ({ url: p.base64 ? undefined : p.url })) });
        const { PDFDocument } = await import('pdf-lib');
        const pc = await Promise.all(parts.map(async (p, i) => p.base64
          ? (await PDFDocument.load(Uint8Array.from(atob(p.base64), c => c.charCodeAt(0)), { ignoreEncryption: true }).catch(() => null))?.getPageCount() ?? 0
          : remote[i]));
        const byDoc: Record<string, number> = {};
        parts.forEach((p, i) => { const k = docs.find(d => labelOf(d) === p.label); if (k && pc[i] > 0) byDoc[k] = (byDoc[k] || 0) + pc[i]; });
        flushSync(() => setReal(byDoc));
        await new Promise(r => setTimeout(r, 250));
        const ti = parts.findIndex(p => p.label === labelOf('transmittal'));
        if (ti >= 0) parts[ti] = { label: labelOf('transmittal'), ...(await htmlPdf('transmittal')) };
      }
      // Upload every inline part first so the combine request only carries links (big inline PDFs crash it).
      setBusy('Preparing documents…');
      const linked: { label: string; url: string }[] = [];
      for (const p of parts) {
        if (p.base64) {
          const blob = await (await fetch(`data:application/pdf;base64,${p.base64}`)).blob();
          const { url } = await upload(blob, `${clean(p.label) || 'part'}.pdf`);
          linked.push({ label: p.label, url });
        } else if (p.url) linked.push({ label: p.label, url: p.url });
      }
      setBusy('Combining into one PDF…');
      const merged = await mergeFinalPackage({ projectName: state.project.name || 'Untitled Project', parts: linked, mode });
      const date = new Date().toISOString().slice(0, 10);
      const proj = clean(state.project.name || 'wXp');
      const fileName = light ? `${proj} - PROOF - ${date}.pdf` : finalName;
      const pdfBlob = await (await fetch(`data:application/pdf;base64,${merged.pdfBase64}`)).blob();
      const bytes = new Uint8Array(await pdfBlob.arrayBuffer());
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a'); a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (light) { toast.success(`Proof downloaded (${merged.pageCount} pages, ${mb(merged.bytes)}) — not saved to the project folder`); return; }
      lastFinal.current = { bytes, pages: merged.pageCount, hash, size: merged.bytes }; setHasLastFinal(true);
      if (!toDrive) { toast.success(`Final downloaded (${merged.pageCount} pages, ${mb(merged.bytes)})`); return; }
      await saveToDrive(bytes, merged.pageCount, hash, merged.bytes);
    } catch (err) {
      console.error('Final package failed', err);
      toast.error(`Package failed: ${(err as Error).message || 'please try again'}`);
    } finally { setBusy(null); setReal(null); }
  };

  const [panel, setPanel] = useState<'docs' | 'checks' | 'options'>('docs');
  const editDoc = (k: PackageDocKey) => { onClose(); editPackageDoc(k); };
  const sources = [{ id: 'final', label: 'Final List (best price)' }, { id: 'base', label: 'Base estimate' }, ...state.buildVersions.map(v => ({ id: v.id, label: v.name }))];
  const previewDoc = included.includes(selected) ? selected : included[0];

  return (
    <div className="fixed inset-0 z-50 fp-stage flex flex-col">
      <header className="relative z-10 flex items-center gap-4 px-5 h-16 fp-glass border-x-0 border-t-0 shrink-0">
        <div className="w-10 h-10 rounded-xl fp-cta flex items-center justify-center shrink-0 [&>svg]:text-primary-foreground"><PackageCheck className="w-5 h-5 text-primary" /></div>
        <div className="min-w-0">
          <h2 className="font-semibold text-base leading-tight tracking-tight">Final Package</h2>
          <p className="text-xs text-muted-foreground truncate">{state.project.name || 'Untitled Project'} · {included.length} documents · {totalPages} pages · {sourceLabel(state, settings.source)}</p>
        </div>
        <div className="ml-auto flex items-center gap-4">
          <div className="hidden md:flex flex-col items-end leading-tight">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Grand total</span>
            <span className="text-xl font-bold tabular-nums text-foreground drop-shadow-sm">{K(getGrandTotal(priced))}</span>
          </div>
          {(() => {
            const live = checks.filter(c => !snoozed.includes(c.id) && !hidden.includes(c.id));
            const b = live.filter(c => c.level === 'block').length;
            return b ? <Badge variant="outline" className="border-destructive/50 text-destructive gap-1"><OctagonAlert className="w-3.5 h-3.5" />{b} to fix</Badge>
              : live.length ? <Badge variant="outline" className="border-warning/50 text-warning gap-1"><AlertTriangle className="w-3.5 h-3.5" />{live.length} to review</Badge>
              : <Badge variant="outline" className="border-success/50 text-success gap-1"><CheckCircle2 className="w-3.5 h-3.5" />Ready</Badge>;
          })()}
          <Button variant="outline" size="sm" className="gap-1.5" onClick={onClose}><X className="w-4 h-4" /> Close</Button>
        </div>
      </header>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <aside className="lg:w-[380px] shrink-0 lg:m-3 lg:mr-0 lg:rounded-2xl fp-glass overflow-hidden flex flex-col max-h-[55vh] lg:max-h-none">
         {(() => {
            const live = checks.filter(c => !snoozed.includes(c.id) && !hidden.includes(c.id));
            const red = live.some(c => c.level === 'block');
            const tabs: [typeof panel, string, number?][] = [['docs', 'Documents', included.length], ['checks', 'Checks', live.length], ['options', 'Options']];
            return (
              <div className="shrink-0 p-2 pb-0">
                <div role="tablist" className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-foreground/5">
                  {tabs.map(([id, label, count]) => (
                    <button key={id} role="tab" aria-selected={panel === id} onClick={() => setPanel(id)}
                      className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${panel === id ? 'bg-card shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                      {label}
                      {count !== undefined && count > 0 && <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] flex items-center justify-center ${id === 'checks' ? (red ? 'bg-destructive text-destructive-foreground' : 'bg-warning/20 text-warning') : 'bg-foreground/10'}`}>{count}</span>}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
         <div className="flex-1 min-h-0 overflow-auto p-4 space-y-6">
          {panel === 'docs' && <>
          <section data-tour="package-estimate">
            <label className="fp-section-title">Which estimate?</label>
            <Select value={settings.source} onValueChange={v => save({ source: v })}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>{sources.map(s => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground mt-1">Summary, BOQ and Invoice all use this, so every total agrees.</p>
          </section>
          <section data-tour="package-docs">
            <div className="fp-section-title mb-2">Documents — drag to reorder</div>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={settings.order} strategy={verticalListSortingStrategy}>
                <ul className="space-y-1.5">
                  {settings.order.map((k, i) => (
                    <DocRow key={k} id={k} n={i + 1} label={labelOf(k)} info={docStatus(priced, k)} paper={docPaper(state, k, coverDims)} checked={settings.included[k] !== false} active={previewDoc === k}
                      onToggle={v => save({ included: { ...settings.included, [k]: v } })} onEdit={() => editDoc(k)} defaultLabel={DOC_LABELS[k]} custom={!!settings.docTitles?.[k]?.trim()} onRename={t => save({ docTitles: { ...settings.docTitles, [k]: t } })} onSelect={() => { setSelected(k); setFocusTick(t => t + 1); }} />
                  ))}
                </ul>
              </SortableContext>
            </DndContext>
          </section>
          </>}
          {panel === 'options' && <section className="fp-card p-3.5 space-y-3">
          <div className="fp-section-title">Options</div>
          <label className="flex items-center justify-between gap-2 text-xs text-foreground">
            <span>Include build comparison on the Summary<span className="block text-[10px] text-muted-foreground">Off = client sees only the chosen estimate</span></span>
            <Switch checked={!!settings.compareBuilds} onCheckedChange={v => save({ compareBuilds: v })} />
          </label>
          <label className="flex items-center justify-between gap-2 text-xs text-foreground">
            <span>Use today's date on every document<span className="block text-[10px] text-muted-foreground">{settings.overrideDates ? `All dates show ${state.project.date} — your saved dates stay as they are` : 'Off = each document keeps its own date (as drawn / as priced)'}</span></span>
            <Switch checked={!!settings.overrideDates} onCheckedChange={v => save({ overrideDates: v })} />
          </label>
          <div className="flex items-center justify-between gap-2 text-xs text-foreground">
            <span>Quote references on the BOQ<span className="block text-[10px] text-muted-foreground">Every quote used is listed — untick any to leave it off</span></span>
            <QuoteRefsPicker state={state} source={settings.source} excluded={settings.excludedQuoteRefs || []} onChange={v => save({ excludedQuoteRefs: v })} edits={settings.quoteRefEdits} onEdit={v => save({ quoteRefEdits: v })} />
          </div>
          </section>}
          {panel === 'checks' && <Preflight checks={checks} snoozed={snoozed} hidden={hidden} projectName={state.project.name}
            onSnooze={(id, on) => setSnoozed(on ? [...snoozed, id] : snoozed.filter(x => x !== id))}
            onHide={(id, on) => { save({ skippedChecks: on ? [...hidden, id] : hidden.filter(x => x !== id) }); if (on) setSnoozed(snoozed.filter(x => x !== id)); }}
            onRescan={() => setSnoozed([])}
            onGo={c => {
              const g = c.go; if (!g) return;
              onClose();
              if (g.kind && g.id) { setTimeout(() => focusRecord(g.kind!, g.id!), 80); return; }
              if (g.doc) editPackageDoc(g.doc);
              if (g.field) setTimeout(() => flashField(g.field!), g.doc ? 250 : 80);
            }} />}
         </div>
          <div className="shrink-0 border-t border-foreground/10 bg-card/60 backdrop-blur p-4 space-y-2">
            <Button className="w-full gap-2 h-11 rounded-xl fp-cta font-semibold" disabled={!!busy || blocked || !included.length} onClick={() => askDrive('build')}>
              {busy && !busy.startsWith('Proof') ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageCheck className="w-4 h-4" />}
              {busy && !busy.startsWith('Proof') ? busy : 'Final — download & save to project folder'}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" className="gap-1.5" disabled={!!busy || !included.length} onClick={() => build('proof')} title="Proof (light) — download only, with DRAFT watermark">
                {busy?.startsWith('Proof') ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSearch className="w-3.5 h-3.5" />}
                {busy?.startsWith('Proof') ? 'Building…' : 'Proof'}
              </Button>
              <Button variant="outline" size="sm" className="gap-1.5" disabled={!!busy || blocked || !included.length} onClick={() => build('final')} title="Final — download only">
                <Download className="w-3.5 h-3.5" /> Final only
              </Button>
            </div>
            <Button variant="ghost" size="sm" className="w-full gap-2" disabled={!!busy || !hasLastFinal} onClick={() => askDrive('upload')} title={hasLastFinal ? '' : 'Build a Final first'}>
              <CloudUpload className="w-4 h-4" /> Save last Final to project folder
            </Button>
            <p className="text-[11px] text-muted-foreground">Saved as one file in your projects folder: <span className="font-medium">{clean(projectName)}/Final/{finalName}</span>. The replaced version moves to Final/Previous (last 3 kept).{unchanged ? ' No changes since the last Drive save.' : ''}</p>
            {blocked && <p className="text-[11px] text-destructive">Fix the red items above to build the package.</p>}
            {settings.lastSaved && (
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                Last saved · {new Date(settings.lastSaved.at).toLocaleString()} · {settings.lastSaved.pages} pages{settings.lastSaved.bytes ? ` · ${mb(settings.lastSaved.bytes)}` : ''}
                {settings.lastSaved.link && <a href={settings.lastSaved.link} target="_blank" rel="noreferrer" className="text-primary inline-flex items-center gap-0.5 hover:underline">Open in Drive <ExternalLink className="w-3 h-3" /></a>}
              </p>
            )}
          </div>
        </aside>
        <PanViewer labelOf={labelOf} onEdit={editDoc} docs={listed} focus={previewDoc} focusTick={focusTick} counts={Object.fromEntries(listed.map(k => [k, cnt(k)]))} total={totalPages} paper={k => docPaper(state, k, coverDims)}>
          {k => <PackageDocSheets state={priced} original={state} doc={k} ctx={ctxFor(k, true)} rows={docRows} compareBuilds={!!settings.compareBuilds} />}
        </PanViewer>
      </div>
      <AlertDialog open={!!confirmDrive} onOpenChange={o => { if (!o) setConfirmDrive(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmDrive?.exists ? `Replace the Final for "${projectName}"?` : 'Save Final into the project folder?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDrive?.exists
                ? `A Final with this project name is already in the project folder${confirmDrive.modified ? ` (saved ${new Date(confirmDrive.modified).toLocaleString()})` : ''}. It will be replaced — the old one moves to the project's Final/Previous folder, and only the last 3 backups are kept. If this is a different project, cancel and rename the project first.`
                : `This saves ${finalName} to ${clean(projectName)}/Final inside your projects folder.`}
              {confirmDrive?.then === 'build' && ' The PDF also downloads to this device.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className={confirmDrive?.exists ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : ''} onClick={() => { const t = confirmDrive?.then; setConfirmDrive(null); if (t === 'upload') uploadLast(); else void build('final', true); }}>
              {confirmDrive?.exists ? 'Replace & keep backup' : 'Save to project folder'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* Off-screen 100% copies used to build the HTML-based PDFs */}
      <div ref={hiddenRef} aria-hidden style={{ position: 'fixed', left: -100000, top: 0, pointerEvents: 'none' }}>
        {[...HTML_DOCS, 'drawings' as PackageDocKey].filter(k => included.includes(k)).map(k => (
          <div key={k} data-pkg-doc={k} className="bg-white text-black"><PackageDocSheets state={priced} original={state} doc={k} ctx={ctxFor(k, false)} rows={docRows} compareBuilds={!!settings.compareBuilds} /></div>
        ))}
      </div>
    </div>
  );
}

function DocRow({ id, n, label, info, paper, checked, active, onToggle, onSelect, onEdit, onRename, defaultLabel, custom }: {
  id: string; paper: DocPaper; n: number; label: string; onRename: (t: string) => void; defaultLabel: string; custom: boolean; info: { status: DocStatus; note: string }; checked: boolean; active: boolean; onToggle: (v: boolean) => void; onSelect: () => void; onEdit: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(label);
  const commit = () => { const t = draft.trim(); onRename(t === defaultLabel ? '' : t); setEditing(false); };
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group flex items-center gap-2 px-2.5 py-2.5 fp-card ${active ? 'fp-card-active' : 'fp-card-hover'} ${isDragging ? 'opacity-70 shadow-lg z-10' : ''} ${checked ? '' : 'opacity-55'}`}>
      <button className="text-muted-foreground cursor-grab touch-none" {...attributes} {...listeners} aria-label={`Drag ${label}`}><GripVertical className="w-4 h-4" /></button>
      <Checkbox checked={checked} onCheckedChange={v => onToggle(!!v)} aria-label={`Include ${label}`} />
      <button className="flex-1 min-w-0 text-left" onClick={editing ? undefined : onSelect}>
        {editing ? (
          <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
            <Input autoFocus className="h-7 text-sm px-1.5" value={draft} placeholder={defaultLabel} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }} onBlur={commit} />
          </div>
        ) : (
          <div className="text-sm font-medium truncate"><span className="text-muted-foreground tabular-nums mr-1">{n}.</span>{label}</div>
        )}
        <div className="text-[11px] text-muted-foreground truncate"><span className="font-medium text-foreground/70">{paper.size} {paper.orient}</span> · {info.note}</div>
      </button>
      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${BADGE[info.status]}`}>{BADGE_TEXT[info.status]}</span>
      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={onEdit} title={`Edit ${label} (opens it with split view)`} aria-label={`Edit ${label}`}><Pencil className="w-3.5 h-3.5" /></Button>
      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" title={custom ? `Rename (default: ${defaultLabel}) · clear the box to reset` : 'Rename this title'} aria-label={`Rename ${label}`} onClick={() => { setDraft(label); setEditing(true); }}><TextCursorInput className="w-3.5 h-3.5" /></Button>
    </li>
  );
}

function Preflight({ checks, snoozed, hidden, projectName, onSnooze, onHide, onRescan, onGo }: {
  checks: Check[]; snoozed: string[]; hidden: string[]; projectName: string;
  onSnooze: (id: string, on: boolean) => void; onHide: (id: string, on: boolean) => void; onRescan: () => void; onGo: (c: Check) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const rank = { block: 0, warn: 1, info: 2 } as const;
  const active = checks.filter(c => !snoozed.includes(c.id) && !hidden.includes(c.id)).sort((a, b) => rank[a.level] - rank[b.level]);
  const later = checks.filter(c => snoozed.includes(c.id) && !hidden.includes(c.id));
  const never = checks.filter(c => hidden.includes(c.id));
  const counts = { block: active.filter(c => c.level === 'block').length, warn: active.filter(c => c.level === 'warn').length, info: active.filter(c => c.level === 'info').length };
  const rescan = () => {
    const back = later.length;
    onRescan(); setScanning(true);
    setTimeout(() => { setScanning(false); const n = active.length + back; toast.success(n ? `${n} item${n > 1 ? 's' : ''} to review${back ? ` (${back} skipped brought back)` : ''}` : 'All clear — ready to deliver'); }, 500);
  };
  const copyText = async (text: string, ok: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(ok); }
    catch { toast.error('Couldn’t copy — your browser blocked clipboard access'); }
  };
  const Icon = ({ l }: { l: Check['level'] }) => l === 'block' ? <OctagonAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : l === 'warn' ? <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />;
  const color = (l: Check['level']) => l === 'block' ? 'text-destructive' : l === 'warn' ? 'text-warning' : 'text-muted-foreground';
  const row = (c: Check, state: 'active' | 'later' | 'never') => (
    <li key={c.id} className={`fp-card ${state === 'active' ? '' : 'opacity-60'}`}>
      <button type="button" onClick={() => setOpen(open === c.id ? null : c.id)} className={`w-full flex items-start gap-2 text-left text-xs p-1.5 ${state === 'active' ? color(c.level) : 'text-muted-foreground'}`}>
        <Icon l={c.level} /><span className={state === 'active' ? '' : 'line-through'}>{c.text}</span>
      </button>
      {open === c.id && (
        <div className="px-2 pb-2 pl-7 space-y-1.5">
          {c.hint && <p className="text-[11px] text-muted-foreground">💡 {c.hint}</p>}
          <div className="flex flex-wrap gap-1.5">
            {c.go && <Button size="sm" className="h-6 px-2 text-[11px]" onClick={() => onGo(c)}><ExternalLink className="w-3 h-3 mr-1" />{c.go.label || 'Go to'}</Button>}
            {state === 'active' && <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => onSnooze(c.id, true)} title="Hidden until the next Scan"><EyeOff className="w-3 h-3 mr-1" />Skip — keep as is</Button>}
            {state === 'later' && <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => onSnooze(c.id, false)}><Eye className="w-3 h-3 mr-1" />Un-skip</Button>}
            {state !== 'never'
              ? <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px] text-muted-foreground" onClick={() => onHide(c.id, true)}>Never show again</Button>
              : <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => onHide(c.id, false)}><Eye className="w-3 h-3 mr-1" />Show again</Button>}
            <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => copyText(appPromptFor(c), 'App prompt copied — paste it into your Claude chat')} title="Copy a request to improve the app for this check"><Copy className="w-3 h-3 mr-1" />App prompt</Button>
          </div>
        </div>
      )}
    </li>
  );
  return (
    <section data-tour="package-preflight">
      <div className="flex items-center justify-between mb-1.5">
        <div className="fp-section-title">Pre-flight check</div>
        <div className="flex gap-1">
          {active.length > 0 && <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={() => copyText(fixPrompt(active, projectName), 'Fix list copied')} title="Copy the fix list as a prompt"><Copy className="w-3 h-3 mr-1" />Copy</Button>}
          <Button size="sm" variant="outline" className="h-6 px-1.5 text-[11px]" onClick={rescan} disabled={scanning} title="Re-check everything — skipped items come back">
            {scanning ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <ScanSearch className="w-3 h-3 mr-1" />}Scan
          </Button>
        </div>
      </div>
      {active.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-success"><CheckCircle2 className="w-4 h-4" /> All clear — ready to deliver</div>
      ) : (
        <>
          <div className="text-[11px] text-muted-foreground mb-1.5">{counts.block} must fix · {counts.warn} check · {counts.info} note — tap an item for a hint and a link to fix it.</div>
          <ul className="space-y-1 max-h-72 overflow-auto pr-1">{active.map(c => row(c, 'active'))}</ul>
        </>
      )}
      {(later.length > 0 || never.length > 0) && (
        <div className="mt-2 rounded-md border border-dashed border-border p-1.5 space-y-1">
          {later.length > 0 && (
            <details>
              <summary className="text-[11px] text-muted-foreground cursor-pointer">Skipped ({later.length}) — back on next Scan</summary>
              <ul className="space-y-1 mt-1">{later.map(c => row(c, 'later'))}</ul>
            </details>
          )}
          {never.length > 0 && (
            <details>
              <summary className="text-[11px] text-muted-foreground cursor-pointer">Never shown ({never.length})</summary>
              <ul className="space-y-1 mt-1">{never.map(c => row(c, 'never'))}</ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

/** Stack of real sheets in the shared SheetViewer. Clicking a sheet offers "Edit this page". */
function PanViewer({ labelOf, docs, focus, focusTick, counts, total, paper, children, onEdit }: {
  docs: PackageDocKey[]; focus?: PackageDocKey; focusTick: number; counts: Record<string, number>; total: number;
  labelOf: (k: PackageDocKey) => string; paper: (k: PackageDocKey) => DocPaper; children: (k: PackageDocKey) => React.ReactNode; onEdit: (k: PackageDocKey) => void;
}) {
  const [sel, setSel] = useState<PackageDocKey | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const maxW = Math.max(210, ...docs.map(k => paper(k).w)) * MM;
  let start = 1;
  return (
    <main className="flex-1 min-h-0 min-w-0 flex flex-col lg:m-3 lg:rounded-2xl overflow-hidden fp-glass fp-sheet-wrap">
      <SheetViewer focus={focus ? { selector: `[data-view-doc="${focus}"]`, tick: focusTick } : undefined}
        onSheetClick={el => setSel((el.closest('[data-view-doc]')?.getAttribute('data-view-doc') as PackageDocKey) || null)}
        toolbarStart={<><PackageFindBar rootRef={contentRef} /><span className="text-xs text-muted-foreground truncate px-1 hidden xl:inline">{docs.length} documents · {total} pages · click a sheet to edit it · Ctrl + scroll to zoom</span></>}
        toolbarBelow={sel && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 border-b border-primary/30 shrink-0">
            <span className="text-xs">Selected: <span className="font-semibold">{labelOf(sel)}</span></span>
            <Button size="sm" className="h-7 gap-1.5 text-xs ml-auto" onClick={() => onEdit(sel)}><Pencil className="w-3.5 h-3.5" /> Edit this page</Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setSel(null)} aria-label="Clear selection"><X className="w-3.5 h-3.5" /></Button>
          </div>
        )}>
        <div ref={contentRef} style={{ width: maxW }}>
          {docs.map(k => {
            const p = paper(k); const n = counts[k] || 1; const from = start; start += n;
            return (
              <div key={k} data-view-doc={k} className={`mb-14 flex flex-col items-center relative ${sel === k ? 'wxp-doc-selected' : ''}`}>
                <div className="text-[15px] font-semibold text-foreground/80 mb-3 px-3 py-1 rounded-full fp-glass">
                  {labelOf(k)} · {p.size} {p.orient} · {n} sheet{n > 1 ? 's' : ''} · {n > 1 ? `Pages ${from}–${from + n - 1}` : `Page ${from}`} of {total}
                </div>
                <div className="text-black">{children(k)}</div>
              </div>
            );
          })}
        </div>
      </SheetViewer>
    </main>
  );
}
