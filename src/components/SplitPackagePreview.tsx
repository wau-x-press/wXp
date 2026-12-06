import { useMemo, useState } from 'react';
import { ArrowLeft, Download, Loader2, PackageCheck, Printer, X } from 'lucide-react';
import { toast } from 'sonner';
import { generateDrawingPdf, generateGenericPdf } from '@/platform/api';
import { buildDrawingPdfInput } from '../lib/drawingSheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AppState, PrintSheet, PaperSize, coverPageDims, resolveCoverSettings, defaultDrawingSettings, defaultDraftSettings } from '../types';
import { applyEstimateSource, docPaper, docStatus, DOC_LABELS, getPackageSettings, openFinalPackage, stampPackageDates, type FinalPackageSettings, type PackageDocRow } from '../lib/finalPackage';
import { PackageDocSheets } from './PackagePages';
import PrintView, { type PackageDocKey } from './PrintView';
import SheetViewer from './SheetViewer';
import QuoteRefsPicker from './QuoteRefsPicker';
import { SplitLockButton } from './SplitDivider';

/** Print sheets that are part of the Final Package, mapped to their package document. */
const SHEET_TO_DOC: Partial<Record<PrintSheet, PackageDocKey>> = {
  cover: 'cover', transmittal: 'transmittal', summary: 'summary', full: 'full', timber: 'timber',
  materials: 'materials', invoice: 'invoice', drawings: 'drawings', drawingsPreview: 'drawings', '3dDraft': '3dDraft',
};

interface Props { state: AppState; onChange: (p: Partial<AppState>) => void; sheet: PrintSheet; onClose: () => void; fromPackage?: boolean; locked?: boolean; onToggleLock?: () => void }

/**
 * Split View preview. Final Package documents render exactly as the package does, in the shared
 * SheetViewer (Ctrl + scroll zoom, drag to pan, Fit page / width, sheet navigation) with their package
 * settings editable right here. Poster, photo ID and rent invoice fall back to the normal print preview.
 */
export default function SplitPackagePreview(p: Props) {
  const doc = SHEET_TO_DOC[p.sheet];
  if (!doc) return (
    <div className="h-full flex flex-col">
      {p.onToggleLock && (
        <div className="flex items-center justify-end px-3 h-9 border-b border-border/40 bg-card/60 shrink-0">
          <SplitLockButton locked={!!p.locked} onToggle={p.onToggleLock} />
        </div>
      )}
      <div className="flex-1 min-h-0"><PrintView state={p.state} sheet={p.sheet} onClose={p.onClose} embedded /></div>
    </div>
  );
  return <PackageDocPreview {...p} doc={doc} />;
}

function PackageDocPreview({ state: rawState, onChange, doc, onClose, fromPackage, locked, onToggleLock }: Props & { doc: PackageDocKey }) {
  const settings = getPackageSettings(rawState);
  const save = (s: Partial<FinalPackageSettings>) => onChange({ finalPackage: { ...settings, ...s } });
  const state = useMemo(() => settings.overrideDates ? stampPackageDates(rawState) : rawState, [rawState, settings.overrideDates]);
  const priced = useMemo(() => applyEstimateSource(state, settings.source), [state, settings.source]);
  const coverDims = coverPageDims(state.paperSize || 'A4', resolveCoverSettings(state.coverPage).orientation);
  const paper = docPaper(state, doc, coverDims);
  const [pages, setPages] = useState(1);
  const [busy, setBusy] = useState(false);
  /** Makes this one document into a PDF, then downloads it or opens it in a tab for printing. */
  const makePdf = async (print: boolean) => {
    const win = print ? window.open('', '_blank') : null;
    setBusy(true);
    try {
      const fileName = `${(state.project.name || 'wXp').replace(/[/\\:*?"<>|]/g, '')} - ${labelOf(doc)}`;
      let url: string;
      const input = doc === 'drawings' ? buildDrawingPdfInput(state) : null;
      if (input) {
        const r = await generateDrawingPdf(input);
        url = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.pdfBase64), c => c.charCodeAt(0))], { type: 'application/pdf' }));
      } else {
        const sheets = [...document.querySelectorAll<HTMLElement>('[data-split-doc] [data-sheet]')];
        if (!sheets.length) throw new Error('The preview is still loading — try again in a moment.');
        const copies = sheets.map(s => { const c = s.cloneNode(true) as HTMLElement; c.querySelectorAll('[data-measure]').forEach(n => n.remove()); c.style.boxShadow = 'none'; return c.outerHTML; });
        const html = `<!doctype html><html><head><meta charset="utf-8"/><style>@page{size:${paper.w}mm ${paper.h}mm;margin:0}*{box-sizing:border-box}body{margin:0}</style></head><body>${copies.join('')}</body></html>`;
        url = (await generateGenericPdf({ html, fileName })).url;
      }
      if (win) win.location.href = url;
      else { const a = document.createElement('a'); a.href = url; a.download = `${fileName}.pdf`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
    } catch (e: any) {
      win?.close(); toast.error(`Could not make the PDF: ${e?.message || 'please try again'}`);
    } finally { setBusy(false); }
  };
  const labelOf = (k: PackageDocKey) => settings.docTitles?.[k]?.trim() || DOC_LABELS[k];
  const included = settings.order.filter(k => settings.included[k] !== false);
  const listed = included.filter(k => docStatus(priced, k).status !== 'empty');
  const rows: PackageDocRow[] = listed.map((k, i) => {
    const pp = docPaper(state, k, coverDims);
    return { n: i + 1, label: labelOf(k), paper: `${pp.size} ${pp.orient === 'portrait' ? 'Portrait' : 'Landscape'}`, sheets: 1, pages: '—' };
  });
  const ctx = { paper, stamp: true, label: labelOf(doc), project: state.project.name || 'Untitled Project', startPage: 1, total: pages, onPages: (n: number) => setPages(v => v === n ? v : n) };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 px-3 h-10 border-b border-border/40 bg-card/60 shrink-0">
        <PackageCheck className="w-4 h-4 text-primary shrink-0" />
        <span className="text-xs font-semibold truncate">{labelOf(doc)}</span>
        {locked && <Badge variant="outline" className="text-[10px] shrink-0">Pinned</Badge>}
        {settings.included[doc] === false && <Badge variant="outline" className="text-[10px] shrink-0 text-warning border-warning/40">Not in package</Badge>}
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" disabled={busy} onClick={() => makePdf(false)} title="Save this document as a PDF">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} PDF
          </Button>
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" disabled={busy} onClick={() => makePdf(true)} title="Open as PDF to print"><Printer className="w-3.5 h-3.5" /> Print</Button>
          {onToggleLock && <SplitLockButton locked={!!locked} onToggle={onToggleLock} />}
          {fromPackage
            ? <Button size="sm" className="h-7 text-xs gap-1" onClick={openFinalPackage}><ArrowLeft className="w-3.5 h-3.5" /> Back to Package</Button>
            : <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={openFinalPackage}>Final Package</Button>}
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose} title="Close split view"><X className="w-4 h-4" /></Button>
        </div>
      </div>
      <DocControls state={rawState} onChange={onChange} doc={doc} settings={settings} save={save} paperLabel={`${paper.size} ${paper.orient}`} />
      <div className="flex-1 min-h-0">
        <SheetViewer key={doc} initialFit="width">
          <div className="text-black" data-split-doc>
            <PackageDocSheets state={priced} original={state} doc={doc} ctx={ctx} rows={rows} compareBuilds={!!settings.compareBuilds} />
          </div>
        </SheetViewer>
      </div>
    </div>
  );
}

function DocControls({ state, onChange, doc, settings, save, paperLabel }: {
  state: AppState; onChange: (p: Partial<AppState>) => void; doc: PackageDocKey; settings: FinalPackageSettings;
  save: (s: Partial<FinalPackageSettings>) => void; paperLabel: string;
}) {
  const sources = [{ id: 'final', label: 'Final List (best price)' }, { id: 'base', label: 'Base estimate' }, ...state.buildVersions.map(v => ({ id: v.id, label: v.name }))];
  const usesSource = doc === 'summary' || doc === 'full' || doc === 'materials' || doc === 'timber' || doc === 'invoice';
  const ds = state.drawingSettings || defaultDrawingSettings();
  const dr = state.draftSettings || defaultDraftSettings();
  const cs = resolveCoverSettings(state.coverPage);
  type Orient = 'landscape' | 'portrait';
  const paperCtl: { size: PaperSize; setSize: (v: PaperSize) => void; orient?: Orient; setOrient?: (v: Orient) => void } | null =
    doc === 'cover' ? { size: state.paperSize, setSize: v => onChange({ paperSize: v }), orient: cs.orientation, setOrient: v => onChange({ coverPage: { ...state.coverPage, coverSettings: { ...cs, orientation: v } } }) }
    : doc === 'drawings' ? { size: state.paperSize, setSize: v => onChange({ paperSize: v }), orient: ds.orientation, setOrient: v => onChange({ drawingSettings: { ...ds, orientation: v } }) }
    : doc === '3dDraft' ? { size: dr.paperSize, setSize: v => onChange({ draftSettings: { ...dr, paperSize: v } }), orient: dr.orientation, setOrient: v => onChange({ draftSettings: { ...dr, orientation: v } }) }
    : doc === 'transmittal' ? { size: state.paperSize, setSize: v => onChange({ paperSize: v }) }
    : null;

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/40 bg-muted/30 shrink-0 flex-wrap text-xs">
      <label className="flex items-center gap-1.5">
        <Switch checked={settings.included[doc] !== false} onCheckedChange={v => save({ included: { ...settings.included, [doc]: v } })} className="scale-75" />
        In package
      </label>
      {usesSource && (
        <Select value={settings.source} onValueChange={v => save({ source: v })}>
          <SelectTrigger className="h-7 w-auto min-w-[150px] text-xs" title="Which estimate the package uses"><SelectValue /></SelectTrigger>
          <SelectContent>{sources.map(s => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
        </Select>
      )}
      {doc === 'full' && (
        <QuoteRefsPicker state={state} source={settings.source} excluded={settings.excludedQuoteRefs || []} onChange={v => save({ excludedQuoteRefs: v })} edits={settings.quoteRefEdits} onEdit={v => save({ quoteRefEdits: v })} />
      )}
      {paperCtl ? (
        <>
          <Select value={paperCtl.size} onValueChange={v => paperCtl.setSize(v as PaperSize)}>
            <SelectTrigger className="h-7 w-[70px] text-xs" title="Paper size"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="A4">A4</SelectItem><SelectItem value="A3">A3</SelectItem></SelectContent>
          </Select>
          {paperCtl.orient && paperCtl.setOrient && (
            <Select value={paperCtl.orient} onValueChange={v => paperCtl.setOrient!(v as Orient)}>
              <SelectTrigger className="h-7 w-[110px] text-xs" title="Orientation"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="landscape">Landscape</SelectItem><SelectItem value="portrait">Portrait</SelectItem></SelectContent>
            </Select>
          )}
        </>
      ) : (
        <Badge variant="secondary" className="text-[10px] capitalize" title="This document always prints on this paper">{paperLabel}</Badge>
      )}
    </div>
  );
}
