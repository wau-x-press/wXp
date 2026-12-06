import { Fragment, useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Share2, Download, Loader2, ZoomIn, ZoomOut, Printer, FileText, X } from 'lucide-react';
import { buildCutList, displayTimberSize, timberGroups, timberLengthOf } from '../lib/timberCut';
import { AppState, BuildVersion, CURRENCY_FORMAT, DrawingEntry, EstimateItem, PrintSheet, RateSource, TitleBlockData, PaperSize, defaultDraftSettings, resolveDraftPage, draftPageDims, draftPerPage, draftCombinedLayout, DraftSketch, draftExtras, draftGeneralNotesBlock, draftContactLines, draftNoteLines, coverPageDims, resolveCoverSettings } from '../types';
import CoverSheet from './CoverSheet';
import { applyEstimateSource, getPackageSettings } from '../lib/finalPackage';

/** Standalone invoice bills on the same estimate as the Final Package, so totals always agree. */
const standaloneInvoiceBase = (state: AppState) => getInvoiceBase(applyEstimateSource(state, getPackageSettings(state).source));
/** Outline icon paths (24x24, stroke) — mirrored in generate3dDraftPdf.ts */
const CONTACT_ICON = {
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  whatsapp: '<path d="M3 21l1.7-4.5A9 9 0 1 1 7.5 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>',
} as const;
function NoteBody({ body, k }: { body: string; k: number }) {
  const px = (n: number) => `${Math.round(n * k * 10) / 10}px`;
  return (
    <div style={{ marginTop: px(2) }}>
      {draftNoteLines(body).map((l, i) => l.kind === 'gap'
        ? <div key={i} style={{ height: px(4) }} />
        : l.kind === 'bullet'
          ? <div key={i} style={{ display: 'grid', gridTemplateColumns: `${px(9)} 1fr` }}><span>•</span><span>{l.text}</span></div>
          : <div key={i}>{l.text}</div>)}
    </div>
  );
}
import { getCategorySubtotal, getMaterialsTotal, getGrandTotal, getInvoiceBase, getVersionCategorySubtotal, getVersionGrandTotal, getVersionMaterialsTotal, getVersionItemQty, getVersionItemTotal } from '../engine';
import DrawingSheet from './DrawingSheet';
import MaterialsReviewSheet from './MaterialsReviewSheet';
import { buildDrawingPdfInput, resolveDrawingLayout, sheetLabel } from '../lib/drawingSheet';
import { generateDrawingPdf, generateRentInvoicePdf, generateTaxInvoicePdf, generateGenericPdf, generate3dDraftPdf } from '@/platform/api';
import { mergedDrawings } from '../lib/sketchDrawings';

/** Collect unique rate sources from all enabled items and assign sequential reference numbers */
function collectRateSources(state: AppState): { sourceMap: Map<string, { ref: number; source: RateSource; date?: string }>; getItemRef: (item: EstimateItem) => number | null } {
  const sourceMap = new Map<string, { ref: number; source: RateSource; date?: string }>();
  let refCounter = 0;

  state.categories.forEach(cat => {
    cat.items.forEach(item => {
      if (!item.enabled) return;
      const rs = item.overrides?.rateSource || item.rateSource;
      if (!rs) return;
      const key = `${rs.supplierName}|${rs.quoteRef}`;
      if (!sourceMap.has(key)) {
        refCounter++;
        // Find the quote date from supplierQuotes
        const quote = state.supplierQuotes.find(q => q.supplierName === rs.supplierName && q.quoteRef === rs.quoteRef);
        sourceMap.set(key, { ref: refCounter, source: rs, date: quote?.date });
      }
    });
  });

  const getItemRef = (item: EstimateItem): number | null => {
    const rs = item.overrides?.rateSource || item.rateSource;
    if (!rs) return null;
    const key = `${rs.supplierName}|${rs.quoteRef}`;
    return sourceMap.get(key)?.ref ?? null;
  };

  return { sourceMap, getItemRef };
}

/** Render the Rate Sources footnote section */
function RateSourcesFootnote({ sourceMap }: { sourceMap: Map<string, { ref: number; source: RateSource; date?: string }> }) {
  if (sourceMap.size === 0) return null;
  const entries = Array.from(sourceMap.values()).sort((a, b) => a.ref - b.ref);
  return (
    <div className="mt-6 p-3 bg-gray-50 rounded border border-gray-200">
      <h4 className="text-xs font-bold text-black mb-1.5">Rate Sources</h4>
      <div className="text-xs text-black space-y-0.5">
        {entries.map(e => (
          <p key={e.ref}>
            <sup className="text-[9px] font-bold" style={{ color: '#000000' }}>[{e.ref}]</sup>{' '}
            <span className="font-medium">{e.source.supplierName}</span>
            {e.source.quoteRef && <span> — Ref: {e.source.quoteRef}</span>}
            {e.date && <span> ({e.date})</span>}
          </p>
        ))}
      </div>
    </div>
  );
}

interface PrintViewProps {
  state: AppState;
  sheet: PrintSheet;
  onClose: () => void;
  /** When true, renders inline without the fixed overlay + toolbar (for split-screen embed) */
  embedded?: boolean;
}

export default function PrintView({ state, sheet, onClose, embedded }: PrintViewProps) {
  // Esc closes the full-screen preview (not the embedded split view, and not while a dialog is open)
  useEffect(() => {
    if (embedded) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"],[role="alertdialog"]')) onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [embedded, onClose]);
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;
  const [paperSize, setPaperSize] = useState<PaperSize>(state.paperSize || 'A4');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [zoom, setZoom] = useState(0.5);
  const isA3 = paperSize === 'A3';
  const coverDims = coverPageDims(paperSize, resolveCoverSettings(state.coverPage).orientation);
  const coverPageSize = `${coverDims.w}mm ${coverDims.h}mm`;
  const [reviewMode, setReviewMode] = useState(false);
  const [showPrices, setShowPrices] = useState(false);
  const isReview = sheet === 'materials' && reviewMode;
  const materialsBody = reviewMode ? <MaterialsReviewSheet state={state} showPrices={showPrices} /> : <MaterialsListSheet state={state} />;

  const previewRef = useRef<HTMLDivElement>(null);
  // All sheets are now zoomable with PDF download

  const zoomIn = () => setZoom(z => Math.min(z + 0.1, 1.2));
  const zoomOut = () => setZoom(z => Math.max(z - 0.1, 0.3));

  const computeRentFileName = () => {
    const ri = state.rentInvoice;
    const formatDate = (dateStr: string) => {
      if (!dateStr) return '';
      const d = new Date(dateStr + 'T00:00:00');
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
    };
    const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim();
    if (ri.exportFileName?.trim()) return clean(ri.exportFileName);
    return [clean(ri.billFromName || 'Landlord'), `Rental Invoice ${clean(ri.invoiceNo || 'DRAFT')}`, clean(ri.billToName || 'Tenant'), formatDate(ri.invoiceDate)].filter(Boolean).join(' - ');
  };

  const computeTaxFileName = () => {
    const inv = state.invoice;
    const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim();
    return [clean(inv.companyName || 'wXp'), `Invoice ${clean(inv.invoiceNo || 'DRAFT')}`, clean(state.project.client || 'Client')].filter(Boolean).join(' - ');
  };

  const computeFileName = (): string => {
    const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim();
    const formatDate = (dateStr: string) => {
      if (!dateStr) return '';
      const d = new Date(dateStr + 'T00:00:00');
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
    };
    const proj = clean(state.project.name || 'wXp');
    const client = clean(state.project.client || 'Client');
    const date = formatDate(state.project.date);
    if (sheet === 'rentInvoice') return computeRentFileName();
    if (sheet === 'invoice') return computeTaxFileName();
    const labels: Record<string, string> = {
      summary: 'Cost Summary', full: 'Bill of Quantities', materials: 'Materials List',
      timber: 'Timber Schedule', cover: 'Project Cover', drawings: 'Drawing Set',
      drawingsPreview: 'Drawing Set', poster: 'Poster', photoId: 'Photo ID Sheet', transmittal: 'Transmittal', package: 'Print Package',
      '3dDraft': '3D Visualisations',
    };
    const label = sheet === 'materials' && reviewMode ? 'Materials List Review' : labels[sheet];
    return [proj, label || 'Document', client, date].filter(Boolean).join(' - ');
  };

  const handleShare = async () => {
    try {
      await navigator.share({ title: `${state.project.name || 'wXp'} — ${sheet}`, text: `Estimate sheet for ${state.project.name || 'project'}` });
    } catch { /* cancelled */ }
  };

  /** Download the preview content as a PDF blob */
  const printWinRef = useRef<Window | null>(null);
  const downloadBlob = (blob: Blob, name: string) => {
    if (printWinRef.current) { // "Print": open the finished PDF so the browser's PDF viewer can print it
      const w = printWinRef.current; printWinRef.current = null;
      const u = URL.createObjectURL(blob);
      try { w.location.href = u; } catch { window.open(u, '_blank'); }
      return;
    }
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = name;
    a.click();
    URL.revokeObjectURL(blobUrl);
  };

  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    try {
      if (sheet === 'rentInvoice') {
        const result = await generateRentInvoicePdf(state.rentInvoice);
        const resp = await fetch(result.url);
        downloadBlob(await resp.blob(), result.fileName);
      } else if (sheet === 'invoice') {
        const result = await generateTaxInvoicePdf({
          invoice: state.invoice,
          project: { name: state.project.name, client: state.project.client, contractor: state.project.contractor, location: state.project.location, referenceNo: state.project.referenceNo },
          base: standaloneInvoiceBase(state),
        });
        const resp = await fetch(result.url);
        downloadBlob(await resp.blob(), result.fileName);
      } else if (sheet === '3dDraft') {
        const withImages = [...(state.draftSketches || [])].sort((a, b) => a.order - b.order).filter(s => s.imageUrl || s.thumbnailUrl);
        if (withImages.length === 0) { toast.error('No sketches with images to export'); return; }
        const ds = state.draftSettings || defaultDraftSettings();
        const fallbackName = state.project.name || 'Untitled Project';
        const pName = ds.projectName.trim() || fallbackName;
        const result = await generate3dDraftPdf({
          sketches: withImages.map(s => {
            const r = resolveDraftPage(s, ds, fallbackName);
            return { title: s.title, notes: s.notes, imageUrl: (s.imageUrl || s.thumbnailUrl)!, position: s.position || { x: 0, y: 0, zoom: 1 }, rotation: s.rotation ?? 0, projectName: r.projectName, paperSize: r.paperSize, orientation: r.orientation };
          }),
          projectName: pName,
          projectDate: state.project.date || new Date().toISOString().slice(0, 10),
          projectClient: state.project.client || '',
          includeNotesPage: ds.includeNotesPage,
          fitToPage: !!ds.fitToPage,
          imagesPerPage: ds.imagesPerPage || 0,
          notesPaperSize: ds.paperSize,
          notesOrientation: ds.orientation,
          logoMode: draftExtras(ds).logoMode,
          showInfoPanel: draftExtras(ds).showInfoPanel,
          generalNotesTitle: draftGeneralNotesBlock(ds, withImages)?.title,
          generalNotesBody: draftGeneralNotesBlock(ds, withImages)?.body,
          generalNotesPlacement: draftExtras(ds).generalNotes.placement,
          notesPagePaperSize: draftExtras(ds).notesPagePaperSize,
          notesPageOrientation: draftExtras(ds).notesPageOrientation,
          contactLines: draftContactLines(ds),
        });
        const resp = await fetch(result.url);
        downloadBlob(await resp.blob(), `${computeFileName()}.pdf`);
        toast.success('PDF downloaded');
      } else if (sheet === 'drawings' || sheet === 'drawingsPreview') {
        await handleDownloadDrawingPdf();
        return; // already handles setIsGeneratingPdf
      } else {
        // Generic PDF from preview HTML
        const el = previewRef.current;
        if (!el) { toast.error('Preview not ready'); return; }
        const innerHTML = el.innerHTML;
        const pageSize = (sheet === 'transmittal' || sheet === 'package') ? '420mm 297mm'
          : sheet === 'cover' ? coverPageSize
          : sheet === 'poster' && isA3 ? '297mm 420mm'
          : sheet === 'poster' ? '210mm 297mm'
          : sheet === 'photoId' ? '210mm 297mm'
          : '210mm 297mm';
        const html = `<!doctype html><html><head><meta charset="utf-8"/>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;700&family=Montserrat:wght@400;600;700&family=Outfit:wght@400;600;700&display=swap" rel="stylesheet"/>
<style>@page{size:${pageSize};margin:${isReview ? '6mm 0' : (sheet === 'summary' || sheet === 'full' || sheet === 'materials' || sheet === 'timber' || sheet === 'package') ? '10mm 8mm 10mm 15mm' : '0'};}*{box-sizing:border-box;}body{margin:0;padding:0;font-family:'Montserrat','Helvetica Neue',sans-serif;color:#000000;font-size:11px;line-height:1.5;}.page-break-before{page-break-before:always;break-before:page;}.print-table{width:100%;border-collapse:collapse;}.print-row{}.print-section{}.print-header{}.print-footer{}.print-single-page{}</style>
</head><body>${innerHTML}</body></html>`;
        const fileName = computeFileName();
        const result = await generateGenericPdf({ html, fileName });
        const resp = await fetch(result.url);
        downloadBlob(await resp.blob(), result.fileName);
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      toast.error('Failed to generate PDF. Please try again.');
    } finally {
      if (printWinRef.current) { try { printWinRef.current.close(); } catch { /* ignore */ } printWinRef.current = null; }
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadDrawingPdf = async () => {
    const drawingsWithFiles = mergedDrawings(state).filter(d => d.driveFileId || d.fileUrl);
    if (drawingsWithFiles.length === 0) return;

    setIsGeneratingPdf(true);
    try {
      const input = buildDrawingPdfInput(state);
      if (!input) return;
      const result = await generateDrawingPdf(input);

      if (result.success && result.pdfBase64) {
        // Convert base64 to blob and download
        const byteCharacters = atob(result.pdfBase64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${state.project.name || 'Drawings'} - Drawing Set.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      toast.error('Failed to generate PDF. Try printing instead.');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Embedded mode: render just the content inline (for split-screen embed)
  if (embedded) {
    return (
      <div className="h-full overflow-auto bg-white text-black relative">
        {/* Persistent close button for split preview */}
        <button
          onClick={onClose}
          className="absolute top-2 right-2 z-50 w-7 h-7 rounded-full bg-gray-800/80 hover:bg-gray-900 text-white flex items-center justify-center shadow-lg transition-colors"
          title="Close split preview"
          aria-label="Close split preview"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <div className="sticky top-0 z-40 flex items-center gap-1.5 px-2 py-1.5 bg-white/95 border-b border-gray-200 pr-12 no-print">
          <button onClick={handleDownloadPdf} disabled={isGeneratingPdf} className="h-7 px-2.5 rounded-md bg-gray-900 text-white text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-60">
            {isGeneratingPdf ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />} {isGeneratingPdf ? 'Making PDF…' : 'Download PDF'}
          </button>
          <button onClick={() => { printWinRef.current = window.open('', '_blank'); handleDownloadPdf(); }} disabled={isGeneratingPdf} className="h-7 px-2.5 rounded-md border border-gray-300 text-gray-800 text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-60">
            <Printer className="w-3 h-3" /> Print
          </button>
        </div>
        <div className="flex justify-center py-4 px-3" style={{ minWidth: `${210 * zoom}mm` }}>
          <div ref={previewRef} style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}>
            {sheet === 'invoice' && <InvoiceSheet state={state} base={standaloneInvoiceBase(state)} />}
            {sheet === 'rentInvoice' && <RentInvoiceSheet state={state} />}
            {sheet === 'cover' && <CoverSheet state={state} paperSize={paperSize} />}
            {sheet === 'poster' && <PosterSheet state={state} />}
            {sheet === 'photoId' && <PhotoIdSheet state={state} />}
            {(sheet === 'drawings' || sheet === 'drawingsPreview') && <DrawingsPreviewPages state={state} />}
            {sheet === '3dDraft' && <DraftSketchPreviewPages state={state} paperSize={paperSize} />}
            {(sheet === 'summary' || sheet === 'full' || sheet === 'materials' || sheet === 'timber') && (
              <div style={{ fontFamily: "'Montserrat', 'Helvetica Neue', sans-serif", color: '#000000', fontSize: '11px', lineHeight: 1.5, width: '210mm', minHeight: '297mm', margin: '0 auto', padding: 0, background: '#fff', position: 'relative', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
                <div style={{ padding: isReview ? '3mm 8mm' : '24px 30px 16px 56px' }}>
                  {!isReview && <PrintHeader state={state} showBranding={false} />}
                  {sheet === 'summary' && <SummarySheet state={state} />}
                  {sheet === 'full' && <FullEstimateSheet state={state} />}
                  {sheet === 'materials' && materialsBody}
                  {sheet === 'timber' && <TimberScheduleSheet state={state} />}
                  <PrintFooter />
                </div>
              </div>
            )}
            {sheet === 'transmittal' && <div style={{ width: '420mm', minHeight: '297mm', background: '#fff' }}><TransmittalSheet state={state} /></div>}
            {sheet === 'package' && <div style={{ width: '420mm', minHeight: '297mm', background: '#fff' }}><PackageSheet state={state} /></div>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-white text-black overflow-auto print-view">
      {/* Dynamic print styles for paper size + orientation per sheet type */}
      <style>{`@media print { @page { size: ${
        sheet === 'cover' ? coverPageSize
          : sheet === 'drawingsPreview' || sheet === '3dDraft'
          ? (isA3 ? '420mm 297mm' : '297mm 210mm')
          : sheet === 'transmittal' || sheet === 'package'
          ? '420mm 297mm'
          : sheet === 'rentInvoice'
          ? '210mm 297mm'
          : sheet === 'poster'
          ? (isA3 ? '297mm 420mm' : '210mm 297mm')
          : sheet === 'photoId'
          ? '210mm 297mm'
          : (isA3 ? '297mm 420mm' : '210mm 297mm')
      }; margin: ${isReview ? '8mm' : '0'}; } .page-break-before { page-break-before: always; break-before: page; } }
      @page a4l { size: 297mm 210mm; margin: 0; } @page a4p { size: 210mm 297mm; margin: 0; }
      @page a3l { size: 420mm 297mm; margin: 0; } @page a3p { size: 297mm 420mm; margin: 0; }`}</style>
      <div className="no-print fixed top-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-sm border-b border-border px-3 py-2">
        <div className="flex items-center gap-1.5 md:gap-2 min-w-0">
          {/* Paper size toggle */}
          {(sheet === 'cover' || sheet === 'drawings' || sheet === 'drawingsPreview' || sheet === 'poster') && (
            <div className="flex items-center bg-muted border border-border rounded-md overflow-hidden text-xs">
              <button onClick={() => setPaperSize('A4')} className={`px-2.5 py-1.5 font-medium min-h-[32px] ${paperSize === 'A4' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}>A4</button>
              <button onClick={() => setPaperSize('A3')} className={`px-2.5 py-1.5 font-medium min-h-[32px] ${paperSize === 'A3' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}>A3</button>
            </div>
          )}
          {/* Materials List Review Mode */}
          {sheet === 'materials' && (
            <div className="flex items-center bg-muted border border-border rounded-md overflow-hidden text-xs">
              <button onClick={() => setReviewMode(v => !v)} aria-pressed={reviewMode} className={`px-2.5 py-1.5 font-medium min-h-[32px] ${reviewMode ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'}`}>
                <span className="hidden sm:inline">Review Mode {reviewMode ? 'On' : 'Off'}</span><span className="sm:hidden">Review</span>
              </button>
              {reviewMode && (
                <button onClick={() => setShowPrices(v => !v)} aria-pressed={showPrices} className={`px-2.5 py-1.5 font-medium min-h-[32px] border-l border-border ${showPrices ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:bg-accent'}`}>
                  <span className="hidden sm:inline">Prices {showPrices ? 'Shown' : 'Hidden'}</span><span className="sm:hidden">K</span>
                </button>
              )}
            </div>
          )}
          {/* Zoom controls */}
          <div className="flex items-center gap-0.5 bg-muted rounded-lg p-0.5 border border-border">
              <button onClick={zoomOut} className="h-7 w-7 rounded-md hover:bg-accent flex items-center justify-center" aria-label="Zoom out">
                <ZoomOut className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
              <span className="hidden sm:inline text-xs text-muted-foreground w-10 text-center tabular-nums font-medium">{Math.round(zoom * 100)}%</span>
              <button onClick={zoomIn} className="h-7 w-7 rounded-md hover:bg-accent flex items-center justify-center" aria-label="Zoom in">
                <ZoomIn className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
            </div>
          {/* Actions */}
          <div className="flex items-center gap-1.5 ml-auto shrink-0">
            <Button size="sm" onClick={handleDownloadPdf} disabled={isGeneratingPdf} className="h-8 text-xs font-semibold gap-1.5">
              {isGeneratingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isGeneratingPdf ? 'Generating…' : 'Download PDF'}</span>
              <span className="sm:hidden">{isGeneratingPdf ? '…' : 'PDF'}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.print()} className="h-8 text-xs gap-1.5">
              <Printer className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Print</span>
            </Button>
            {canShare && <Button size="sm" variant="secondary" onClick={handleShare} aria-label="Share" className="h-8 w-8 p-0"><Share2 className="w-3.5 h-3.5" /></Button>}
            <Button size="sm" variant="outline" onClick={onClose} title="Close preview (Esc)" className="h-8 text-xs gap-1.5"><X className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Close</span></Button>
          </div>
        </div>
        {/* Filename display */}
        <div className="flex items-center gap-1.5 mt-1.5 overflow-hidden">
          <FileText className="w-3 h-3 text-muted-foreground shrink-0" />
          <span className="text-[10px] text-muted-foreground truncate font-mono">{computeFileName()}.pdf</span>
        </div>
      </div>
      {/* Content area — all sheets are now zoomable */}
      <>
        <div className="overflow-auto no-print pt-20" style={{ WebkitOverflowScrolling: 'touch' }}>
          <div className="flex justify-center py-6 px-4" style={{ minWidth: `${210 * zoom}mm` }}>
            <div ref={previewRef} style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}>
              {sheet === 'invoice' && <InvoiceSheet state={state} base={standaloneInvoiceBase(state)} />}
              {sheet === 'rentInvoice' && <RentInvoiceSheet state={state} />}
              {sheet === 'cover' && <CoverSheet state={state} paperSize={paperSize} />}
              {sheet === 'poster' && <PosterSheet state={state} />}
              {sheet === 'photoId' && <PhotoIdSheet state={state} />}
              {(sheet === 'drawings' || sheet === 'drawingsPreview') && <DrawingsPreviewPages state={state} />}
              {sheet === '3dDraft' && <DraftSketchPreviewPages state={state} paperSize={paperSize} />}
              {(sheet === 'summary' || sheet === 'full' || sheet === 'materials' || sheet === 'timber') && (
                <div style={{ fontFamily: "'Montserrat', 'Helvetica Neue', sans-serif", color: '#000000', fontSize: '11px', lineHeight: 1.5, width: '210mm', minHeight: '297mm', margin: '0 auto', padding: 0, background: '#fff', position: 'relative', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ padding: isReview ? '3mm 8mm' : '24px 30px 16px 56px' }}>
                    {!isReview && <PrintHeader state={state} showBranding={false} />}
                    {sheet === 'summary' && <SummarySheet state={state} />}
                    {sheet === 'full' && <FullEstimateSheet state={state} />}
                    {sheet === 'materials' && materialsBody}
                    {sheet === 'timber' && <TimberScheduleSheet state={state} />}
                    <PrintFooter />
                  </div>
                </div>
              )}
              {sheet === 'transmittal' && <div style={{ width: '420mm', minHeight: '297mm', background: '#fff' }}><TransmittalSheet state={state} /></div>}
              {sheet === 'package' && <div style={{ width: '420mm', minHeight: '297mm', background: '#fff' }}><PackageSheet state={state} /></div>}
            </div>
          </div>
        </div>
        {/* Hidden print-only version at 100% */}
        <div className="hidden print:block">
          {sheet === 'invoice' && <div className="print-single-page"><InvoiceSheet state={state} base={standaloneInvoiceBase(state)} /></div>}
          {sheet === 'rentInvoice' && <div className="print-single-page"><RentInvoiceSheet state={state} /></div>}
          {sheet === 'cover' && <div className="print-single-page"><CoverSheet state={state} paperSize={paperSize} /></div>}
          {sheet === 'poster' && <div className="print-single-page print-poster-page"><PosterSheet state={state} /></div>}
          {sheet === 'photoId' && <div className="print-single-page"><PhotoIdSheet state={state} /></div>}
          {(sheet === 'drawings' || sheet === 'drawingsPreview') && <div className="print-single-page"><DrawingsPreviewPages state={state} /></div>}
          {sheet === '3dDraft' && <DraftSketchPreviewPages state={state} paperSize={paperSize} print />}
          {(sheet === 'summary' || sheet === 'full' || sheet === 'materials' || sheet === 'timber') && (
            <div className="print-container mx-auto" style={{ padding: isReview ? 0 : '16px 30px 16px 56px' }}>
              {!isReview && <PrintHeader state={state} showBranding={false} />}
              {sheet === 'summary' && <SummarySheet state={state} />}
              {sheet === 'full' && <FullEstimateSheet state={state} />}
              {sheet === 'materials' && materialsBody}
              {sheet === 'timber' && <TimberScheduleSheet state={state} />}
              <PrintFooter />
            </div>
          )}
          {sheet === 'transmittal' && <div className="print-single-page"><TransmittalSheet state={state} /></div>}
          {sheet === 'package' && <PackageSheet state={state} />}
        </div>
      </>
    </div>
  );
}

function PrintFooter() {
  return (
    <div className="mt-12 pt-4 border-t border-gray-200 flex items-center justify-between text-[9px] text-black print-footer">
      <span>wXp</span>
      <span className="font-bold" style={{ color: '#000000' }}>wXp</span>
    </div>
  );
}

function PrintHeader({ state, showBranding }: { state: AppState; showBranding?: boolean }) {
  const inv = state.invoice;
  const showCustom = showBranding && !inv.useDefaultBranding && inv.customLogoUrl;

  return (
    <div className="print-header rounded-lg p-4 mb-6" style={{ backgroundColor: '#1e3a5f', color: 'white' }}>
      <div className="flex items-center justify-between">
        <div>
          {showCustom ? (
            <img src={inv.customLogoUrl} alt="Logo" className="h-10 object-contain" />
          ) : (
            <>
              <h1 className="text-2xl font-bold tracking-tight">
                <span style={{ opacity: 0.7 }}>w</span><span className="font-extrabold">X</span><span style={{ opacity: 0.7 }}>p</span>
              </h1>
              <p className="text-xs mt-0.5" style={{ opacity: 0.8 }}>Drafting / QS / Estimating / PM</p>
            </>
          )}
        </div>
        <div className="text-right text-xs" style={{ opacity: 0.9 }}>
          {state.project.name && <p className="font-semibold text-sm">{state.project.name}</p>}
          {state.project.client && <p>Client: {state.project.client}</p>}
          {state.project.location && <p>Location: {state.project.location}</p>}
          {state.project.date && <p>Date: {state.project.date}</p>}
          {state.project.referenceNo && <p>Ref: {state.project.referenceNo}</p>}
        </div>
      </div>
    </div>
  );
}

function SummarySheet({ state }: { state: AppState }) {
  const matTotal = getMaterialsTotal(state);
  const labourAmt = state.costToggles.labour ? matTotal * (state.costToggles.labourRate / 100) : 0;
  const freightAmt = state.costToggles.freight ? matTotal * (state.costToggles.freightRate / 100) : 0;
  const grand = getGrandTotal(state);
  const versions = state.buildVersions;

  return (
    <div>
      <h2 className="text-lg font-bold mb-4 text-black">Cost Summary</h2>
      <table className="w-full text-sm border-collapse print-table">
        <thead><tr style={{ backgroundColor: '#1e3a5f', color: 'white' }}>
          <th className="text-left p-2 font-medium">Category</th>
          <th className="text-right p-2 font-medium">Base (K)</th>
          {versions.map(v => <th key={v.id} className="text-right p-2 font-medium">{v.name} (K){v.supplierName && <div className="text-[9px] font-normal opacity-80">{v.supplierName} prices</div>}</th>)}
        </tr></thead>
        <tbody>
          {state.categories.map((cat, i) => {
            const sub = getCategorySubtotal(cat);
            const allZero = sub === 0 && versions.every(v => getVersionCategorySubtotal(cat, v) === 0);
            if (allZero) return null;
            return (<tr key={cat.id} className={i % 2 === 0 ? 'bg-gray-50' : ''}>
              <td className="p-2">{cat.label}</td>
              <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(sub)}</td>
              {versions.map(v => <td key={v.id} className="p-2 text-right font-mono">{CURRENCY_FORMAT(getVersionCategorySubtotal(cat, v))}</td>)}
            </tr>);
          })}
          <tr className="border-t-2 border-gray-300 font-semibold">
            <td className="p-2">Materials Subtotal</td>
            <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(matTotal)}</td>
            {versions.map(v => <td key={v.id} className="p-2 text-right font-mono">{CURRENCY_FORMAT(getVersionMaterialsTotal(state, v))}</td>)}
          </tr>
          {state.costToggles.labour && <tr><td className="p-2 text-black">Labour ({state.costToggles.labourRate}%)</td><td className="p-2 text-right font-mono">{CURRENCY_FORMAT(labourAmt)}</td>{versions.map(v => <td key={v.id} className="p-2 text-right font-mono">{CURRENCY_FORMAT(getVersionMaterialsTotal(state, v) * state.costToggles.labourRate / 100)}</td>)}</tr>}
          {state.costToggles.freight && <tr><td className="p-2 text-black">Freight ({state.costToggles.freightRate}%)</td><td className="p-2 text-right font-mono">{CURRENCY_FORMAT(freightAmt)}</td>{versions.map(v => <td key={v.id} className="p-2 text-right font-mono">{CURRENCY_FORMAT(getVersionMaterialsTotal(state, v) * state.costToggles.freightRate / 100)}</td>)}</tr>}
          <tr style={{ backgroundColor: '#1e3a5f', color: 'white' }} className="font-bold text-base">
            <td className="p-3">GRAND TOTAL</td>
            <td className="p-3 text-right font-mono">{CURRENCY_FORMAT(grand)}</td>
            {versions.map(v => <td key={v.id} className="p-3 text-right font-mono">{CURRENCY_FORMAT(getVersionGrandTotal(state, v))}</td>)}
          </tr>
        </tbody>
      </table>

      {/* Version descriptions */}
      {versions.length > 0 && (
        <div className="mt-4 text-xs text-black space-y-1">
          {versions.map(v => v.description && (
            <p key={v.id}><strong>{v.name}:</strong> {v.description}</p>
          ))}
        </div>
      )}

      <div className="mt-8 text-xs text-black">
        <p>Dimensions: {state.dimensions.length}m × {state.dimensions.width}m × {state.dimensions.height}m</p>
        <p>Floor Area: {(state.dimensions.length * state.dimensions.width).toFixed(2)} m²</p>
        {state.project.contractor && <p>Contractor: {state.project.contractor}</p>}
      </div>
    </div>
  );
}

function FullEstimateSheet({ state }: { state: AppState }) {
  const versions = state.buildVersions;
  const hasVersions = versions.length > 0;
  const { sourceMap, getItemRef } = collectRateSources(state);

  return (
    <div>
      <h2 className="text-lg font-bold mb-4 text-black">Bill of Quantities (BOQ)</h2>

      {state.categories.map(cat => {
        const enabled = cat.items.filter(i => i.enabled && (i.qty > 0 || versions.some(v => getVersionItemQty(v, i) > 0)));
        const extraRows = versions.flatMap(v => (v.extraItems || []).filter(x => x.categoryId === cat.id).map(x => ({ v, x })));
        if (enabled.length === 0 && extraRows.length === 0) return null;
        return (
          <div key={cat.id} className="mb-6 print-section">
            <h3 className="text-sm font-bold mb-2 p-2 rounded" style={{ backgroundColor: '#1e3a5f', color: 'white' }}>{cat.label}</h3>
            <table className="w-full text-xs border-collapse print-table">
              <thead>
                <tr className="border-b-2 border-gray-300 text-black">
                  <th className="text-left p-1.5">#</th><th className="text-left p-1.5">Description</th><th className="text-left p-1.5">Size</th>
                  <th className="text-right p-1.5">Qty</th><th className="text-center p-1.5">Unit</th><th className="text-right p-1.5">Rate (K)</th><th className="text-right p-1.5">Total (K)</th>
                  {versions.map(v => (
                    <th key={v.id} colSpan={2} className="text-center p-1.5 border-l border-gray-200">{v.name}</th>
                  ))}
                </tr>
                {hasVersions && (
                  <tr className="border-b border-gray-200 text-[9px] text-black">
                    <th colSpan={7}></th>
                    {versions.map(v => (
                      <Fragment key={v.id}>
                        <th className="text-right p-1 border-l border-gray-200">QTY</th>
                        <th className="text-right p-1">TOTAL</th>
                      </Fragment>
                    ))}
                  </tr>
                )}
              </thead>
              <tbody>
                {enabled.map((item, i) => (
                  <tr key={item.id} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
                    <td className="p-1.5 text-black">{item.displayNo}</td>
                    <td className="p-1.5">{item.description}</td>
                    <td className="p-1.5 text-black">{item.size}</td>
                    <td className="p-1.5 text-right font-mono">{item.qty}</td>
                    <td className="p-1.5 text-center">{item.unit}</td>
                    <td className="p-1.5 text-right font-mono">
                      {item.enabled && item.rate <= 0
                        ? <span className="font-bold" style={{ color: '#b91c1c' }}>UNPRICED</span>
                        : item.rate.toFixed(2)}
                      {(() => { const ref = getItemRef(item); return ref ? <sup className="text-[8px] font-bold ml-0.5" style={{ color: '#000000' }}>[{ref}]</sup> : null; })()}
                    </td>
                    <td className="p-1.5 text-right font-mono font-medium">{CURRENCY_FORMAT(item.total)}</td>
                    {versions.map(v => {
                      const vQty = getVersionItemQty(v, item);
                      const vTotal = getVersionItemTotal(v, item);
                      const removed = v.removedItemIds?.includes(item.id);
                      return (
                        <Fragment key={v.id}>
                          <td className="p-1.5 text-right font-mono border-l border-gray-200">{removed ? <span className="text-black italic">removed</span> : (vQty || '—')}</td>
                          <td className="p-1.5 text-right font-mono">{vTotal > 0 ? CURRENCY_FORMAT(vTotal) : '—'}</td>
                        </Fragment>
                      );
                    })}
                  </tr>
                ))}
                {extraRows.map(({ v, x }) => (
                  <tr key={x.id} className="print-row">
                    <td className="p-1.5 text-black">+</td>
                    <td className="p-1.5">{x.description || '(added item)'} <span className="text-[9px] text-black">({v.name} only)</span></td>
                    <td className="p-1.5 text-black">{x.size}</td>
                    <td className="p-1.5 text-right font-mono">—</td>
                    <td className="p-1.5 text-center">{x.unit}</td>
                    <td className="p-1.5 text-right font-mono">{x.rate.toFixed(2)}</td>
                    <td className="p-1.5 text-right font-mono">—</td>
                    {versions.map(ov => (
                      <Fragment key={ov.id}>
                        <td className="p-1.5 text-right font-mono border-l border-gray-200">{ov.id === v.id ? x.qty : '—'}</td>
                        <td className="p-1.5 text-right font-mono">{ov.id === v.id ? CURRENCY_FORMAT(x.qty * x.rate) : '—'}</td>
                      </Fragment>
                    ))}
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-300 font-semibold">
                  <td colSpan={6} className="p-1.5 text-right">Subtotal</td>
                  <td className="p-1.5 text-right font-mono">{CURRENCY_FORMAT(getCategorySubtotal(cat))}</td>
                  {versions.map(v => (
                    <Fragment key={v.id}>
                      <td className="p-1.5 border-l border-gray-200"></td>
                      <td className="p-1.5 text-right font-mono">{CURRENCY_FORMAT(getVersionCategorySubtotal(cat, v))}</td>
                    </Fragment>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        );
      })}

      {/* Grand Total Summary — always shown */}
      {(() => {
        const matTotal = getMaterialsTotal(state);
        const labourAmt = state.costToggles.labour ? matTotal * (state.costToggles.labourRate / 100) : 0;
        const freightAmt = state.costToggles.freight ? matTotal * (state.costToggles.freightRate / 100) : 0;
        const grand = getGrandTotal(state);
        const colSpan = hasVersions ? 7 + versions.length * 2 : 7;
        const versionMatTotals = versions.map(v => getVersionMaterialsTotal(state, v));
        return (
          <div className="mt-6 print-section">
            <table className="w-full text-sm border-collapse print-table">
              <tbody>
                <tr className="border-t-2 border-gray-300 font-semibold">
                  <td colSpan={hasVersions ? 1 : colSpan - 1} className="p-2 text-right">Materials Subtotal</td>
                  {hasVersions && <td colSpan={6} className="p-2"></td>}
                  <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(matTotal)}</td>
                  {versions.map((v, i) => (
                    <Fragment key={v.id}>
                      <td className="p-2 border-l border-gray-200"></td>
                      <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(versionMatTotals[i])}</td>
                    </Fragment>
                  ))}
                </tr>
                {state.costToggles.labour && (
                  <tr>
                    <td colSpan={hasVersions ? 1 : colSpan - 1} className="p-2 text-right text-black">Labour ({state.costToggles.labourRate}%)</td>
                    {hasVersions && <td colSpan={6} className="p-2"></td>}
                    <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(labourAmt)}</td>
                    {versions.map((v, i) => (
                      <Fragment key={v.id}>
                        <td className="p-2 border-l border-gray-200"></td>
                        <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(versionMatTotals[i] * state.costToggles.labourRate / 100)}</td>
                      </Fragment>
                    ))}
                  </tr>
                )}
                {state.costToggles.freight && (
                  <tr>
                    <td colSpan={hasVersions ? 1 : colSpan - 1} className="p-2 text-right text-black">Freight ({state.costToggles.freightRate}%)</td>
                    {hasVersions && <td colSpan={6} className="p-2"></td>}
                    <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(freightAmt)}</td>
                    {versions.map((v, i) => (
                      <Fragment key={v.id}>
                        <td className="p-2 border-l border-gray-200"></td>
                        <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(versionMatTotals[i] * state.costToggles.freightRate / 100)}</td>
                      </Fragment>
                    ))}
                  </tr>
                )}
                {state.costToggles.contingency && (() => {
                  const r = (state.costToggles.contingencyRate ?? 7) / 100;
                  return (
                    <tr>
                      <td colSpan={hasVersions ? 1 : colSpan - 1} className="p-2 text-right text-black">Contingency ({state.costToggles.contingencyRate ?? 7}%)</td>
                      {hasVersions && <td colSpan={6} className="p-2"></td>}
                      <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(matTotal * r)}</td>
                      {versions.map((v, i) => (
                        <Fragment key={v.id}>
                          <td className="p-2 border-l border-gray-200"></td>
                          <td className="p-2 text-right font-mono">{CURRENCY_FORMAT(versionMatTotals[i] * r)}</td>
                        </Fragment>
                      ))}
                    </tr>
                  );
                })()}
                <tr style={{ backgroundColor: '#1e3a5f', color: 'white' }} className="font-bold text-base">
                  <td colSpan={hasVersions ? 1 : colSpan - 1} className="p-3 text-right">GRAND TOTAL</td>
                  {hasVersions && <td colSpan={6} className="p-3"></td>}
                  <td className="p-3 text-right font-mono">{CURRENCY_FORMAT(grand)}</td>
                  {versions.map(v => (
                    <Fragment key={v.id}>
                      <td className="p-3 border-l border-gray-200"></td>
                      <td className="p-3 text-right font-mono">{CURRENCY_FORMAT(getVersionGrandTotal(state, v))}</td>
                    </Fragment>
                  ))}
                </tr>
              </tbody>
            </table>
            {hasVersions && versions.some(v => v.description) && (
              <div className="mt-3 text-xs text-black space-y-0.5">
                {versions.map(v => v.description && <p key={v.id}><strong>{v.name}:</strong> {v.description}</p>)}
              </div>
            )}
          </div>
        );
      })()}

      {/* Rate Sources from supplier database */}
      <RateSourcesFootnote sourceMap={sourceMap} />

      {/* Quote References */}
      {state.showQuoteReferences && state.quoteReferences.length > 0 && (
        <div className="mt-6 p-3 bg-gray-50 rounded border border-gray-200">
          <h4 className="text-xs font-bold text-black mb-1">Supplier Quote References</h4>
          <ol className="list-decimal list-inside text-xs text-black space-y-0.5">
            {state.quoteReferences.map(r => <li key={r.id}>{r.text}</li>)}
          </ol>
        </div>
      )}
    </div>
  );
}

function MaterialsListSheet({ state }: { state: AppState }) {
  const { sourceMap, getItemRef } = collectRateSources(state);
  return (
    <div>
      <h2 className="text-lg font-bold mb-4 text-black">Materials List</h2>
      <p className="text-xs text-black mb-4">No pricing — for procurement use only</p>
      {state.categories.map(cat => {
        const enabled = cat.items.filter(i => i.enabled && i.qty > 0);
        if (enabled.length === 0) return null;
        return (
          <div key={cat.id} className="mb-4 print-section">
            <h3 className="text-sm font-bold mb-2 p-2 rounded" style={{ backgroundColor: '#1e3a5f', color: 'white' }}>{cat.label}</h3>
            <table className="w-full text-xs border-collapse print-table">
              <thead><tr className="border-b-2 border-gray-300 text-black">
                <th className="text-left p-1.5">#</th><th className="text-left p-1.5">Description</th><th className="text-left p-1.5">Size / Spec</th>
                <th className="text-right p-1.5">Qty</th><th className="text-center p-1.5">Unit</th>
              </tr></thead>
              <tbody>
                {enabled.map((item, i) => (
                  <tr key={item.id} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
                    <td className="p-1.5 text-black">{item.displayNo}</td>
                    <td className="p-1.5">
                      {item.description}
                      {(() => { const ref = getItemRef(item); return ref ? <sup className="text-[8px] font-bold ml-0.5" style={{ color: '#000000' }}>[{ref}]</sup> : null; })()}
                    </td>
                    <td className="p-1.5 text-black">{item.size}</td>
                    <td className="p-1.5 text-right font-mono">{item.qty}</td>
                    <td className="p-1.5 text-center">{item.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
      <RateSourcesFootnote sourceMap={sourceMap} />
      <BOQFootnote name={state.project.name} />
    </div>
  );
}

function TimberScheduleSheet({ state }: { state: AppState }) {
  const groups = timberGroups(state);
  const cutPieces = buildCutList(state);
  return (
    <div>
      <div className="mb-3 p-3 rounded flex items-center gap-3" style={{ backgroundColor: '#1e3a5f', color: 'white' }}>
        <span className="text-2xl font-extrabold leading-none opacity-85">1</span>
        <div><div className="text-base font-extrabold uppercase tracking-wider">Timber Schedule</div><div className="text-[11px] opacity-90">Information only — from the Materials List / BOQ</div></div>
      </div>
      {groups.map(g => (
        <div key={g.id} className="mb-4 print-section">
          <h3 className="text-sm font-bold mb-2 p-2 rounded" style={{ backgroundColor: '#1e3a5f', color: 'white' }}>{g.label}</h3>
          <table className="w-full text-xs border-collapse print-table">
            <thead><tr className="border-b-2 border-gray-300 text-black">
              <th className="text-left p-2">Description</th><th className="text-left p-2">Timber Size</th><th className="text-left p-2">Length</th><th className="text-right p-2">Qty</th><th className="text-center p-2">Unit</th>
            </tr></thead>
            <tbody>
              {g.items.map((item, i) => (
                <tr key={item.id} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
                  <td className="p-2">{item.description}</td>
                  <td className="p-2 text-black">{displayTimberSize(item.size)}</td>
                  <td className="p-2 text-black">{timberLengthOf(item)}</td>
                  <td className="p-2 text-right font-mono">{item.qty}</td>
                  <td className="p-2 text-center">{item.unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      {cutPieces.length > 0 && (
        <div className="mt-8 pt-4 print-section" style={{ borderTop: '2px dashed #c9a227' }}>
          <div className="mb-2 p-3 rounded flex items-center gap-3" style={{ backgroundColor: '#c9a227', color: '#000000' }}>
            <span className="text-2xl font-extrabold leading-none opacity-85">2</span>
            <div><div className="text-base font-extrabold uppercase tracking-wider">Timber Cut List</div><div className="text-[11px]">For sawmill or hardware order — same size &amp; length pieces added together</div></div>
          </div>
          <table className="w-full text-xs border-collapse print-table">
            <thead><tr className="border-b-2 border-gray-300 text-black">
              <th className="text-left p-2 w-1/2">Component</th><th className="text-left p-2">Size (mm)</th><th className="text-left p-2">Inches</th>
              <th className="text-left p-2">Length</th><th className="text-right p-2">Pieces</th>
            </tr></thead>
            <tbody>
              {cutPieces.map((cp, i) => (
                <tr key={cp.key} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
                  <td className="p-2">{cp.usedFor}</td>
                  <td className="p-2 font-medium">{cp.size}</td>
                  <td className="p-2 text-black">{cp.imperial}</td>
                  <td className="p-2 text-black">{cp.length}</td>
                  <td className="p-2 text-right font-mono font-medium">{cp.qty}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-300 font-bold">
                <td className="p-2" colSpan={4}>Total pieces</td>
                <td className="p-2 text-right font-mono">{cutPieces.reduce((s, c) => s + c.qty, 0)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {groups.length === 0 && <p className="text-center text-black py-8">No timber items in current estimate</p>}

      <BOQFootnote name={state.project.name} />
    </div>
  );
}

function BOQFootnote({ name }: { name: string }) {
  return (
    <p className="mt-8 text-center text-[10px] text-black italic">
      Sourced from the Bill of Quantities — {name || 'Untitled Project'}
    </p>
  );
}

function InvoiceSheet({ state, base: baseProp }: { state: AppState; base?: number }) {
  const inv = state.invoice;
  const base = baseProp ?? getInvoiceBase(state);
  const pctSubtotal = inv.lineItems.reduce((s, li) => s + Math.round((li.percentage / 100) * base * 100) / 100, 0);
  const extras = (inv.extraCharges || []).filter(c => c.description.trim() || c.amount);
  const billed = extras.filter(c => c.billNow);
  const later = extras.filter(c => !c.billNow);
  const billedTotal = billed.reduce((s, c) => s + (c.amount || 0), 0);
  const subtotal = pctSubtotal + billedTotal;
  const totalPercent = inv.lineItems.reduce((s, li) => s + li.percentage, 0);
  const gst = 0; // not GST-registered
  const totalDue = subtotal + gst;
  const totalPayments = (inv.paymentsReceived || []).reduce((s, p) => s + Math.abs(p.amount || 0), 0);
  const balanceOwing = totalDue - totalPayments;
  const baseLabel = inv.percentageBase === 'materials' ? 'Materials Cost' : 'Total Project Cost';

  const navy = '#0f2b46';
  const navyMid = '#163d5e';
  const gold = '#c9a84c';
  const goldLight = '#d4b86a';
  const warmGray = '#f7f5f2';
  const lightGray = '#faf9f7';

  const numFont = "'Outfit', 'Helvetica Neue', sans-serif";
  const serif = "'Cormorant Garamond', Georgia, serif";
  const sans = "'Montserrat', 'Helvetica Neue', sans-serif";

  const sectionTitle: React.CSSProperties = { fontFamily: serif, fontWeight: 700, fontSize: '10px', color: navy, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '1.8px' };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const hasBankDetails = inv.bankName || inv.accountName || inv.accountNumber;
  const hasPayments = inv.showPayments && (inv.paymentsReceived || []).length > 0;

  return (
    <div style={{ fontFamily: sans, color: '#000000', fontSize: '11.5px', lineHeight: 1.5, width: '210mm', minHeight: '297mm', margin: '0 auto', padding: 0, background: '#fff', position: 'relative', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>

      {/* ── Decorative Header with Wave ── */}
      <div style={{ position: 'relative', overflow: 'hidden', background: navy, padding: '32px 36px 48px', color: '#fff' }}>
        <svg viewBox="0 0 1200 80" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -1, left: 0, width: '100%', height: '40px' }}>
          <path d="M0,40 C200,80 400,0 600,40 C800,80 1000,0 1200,40 L1200,80 L0,80 Z" fill="#fff" />
        </svg>
        <div style={{ position: 'absolute', top: 0, right: 0, width: '120px', height: '120px', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: '-40px', right: '-40px', width: '120px', height: '120px', background: gold, borderRadius: '50%', opacity: 0.15 }} />
          <div style={{ position: 'absolute', top: '-20px', right: '-20px', width: '60px', height: '60px', background: gold, borderRadius: '50%', opacity: 0.25 }} />
        </div>
        <div style={{ position: 'absolute', bottom: '40px', left: 0, width: '80px', height: '80px', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', bottom: '-30px', left: '-30px', width: '80px', height: '80px', background: gold, borderRadius: '50%', opacity: 0.1 }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
          <div>
            {!inv.useDefaultBranding && inv.customLogoUrl ? (
              <img src={inv.customLogoUrl} alt="Logo" style={{ height: '40px', marginBottom: '6px', objectFit: 'contain' }} />
            ) : (
              <div style={{ marginBottom: '4px' }}>
                <span style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '-0.5px' }}>
                  <span style={{ opacity: 0.6 }}>w</span><span>X</span><span style={{ opacity: 0.6 }}>p</span>
                </span>
              </div>
            )}
            <p style={{ margin: 0, fontSize: '12px', fontWeight: 600, opacity: 0.95 }}>{inv.companyName || 'wXp'}</p>
            <p style={{ margin: '2px 0 0', fontSize: '10px', opacity: 0.7 }}>Drafting / QS / Estimating / PM</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h1 style={{ fontFamily: serif, fontSize: '32px', fontWeight: 700, margin: 0, letterSpacing: '3px', textTransform: 'uppercase' }}>
              INVOICE
            </h1>
            <div style={{ width: '70px', height: '3px', background: gold, marginLeft: 'auto', marginTop: '6px', borderRadius: '2px' }} />
            <p style={{ margin: '8px 0 0', fontSize: '11px', opacity: 0.8, fontFamily: numFont }}>#{inv.invoiceNo}</p>
          </div>
        </div>
      </div>

      {/* ── Main Content ── */}
      <div style={{ flex: 1, padding: '24px 36px 20px' }}>

        {/* FROM / BILLING TO + Invoice Meta */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px', gap: '24px' }}>
          {/* From */}
          <div style={{ flex: 1 }}>
            <h4 style={sectionTitle}>From</h4>
            <div style={{ padding: '12px 14px', background: lightGray, borderRadius: '6px', borderLeft: `3px solid ${gold}`, fontSize: '11px', lineHeight: 1.8 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '12px', color: navy }}>{inv.companyName || 'wXp'}</p>
              {inv.companyAddress && <p style={{ margin: 0, color: '#000000' }}>{inv.companyAddress}</p>}
              {inv.companyPhone && <p style={{ margin: 0, color: '#000000' }}>📞 {inv.companyPhone}</p>}
              {inv.companyEmail && <p style={{ margin: 0, color: '#000000' }}>✉ {inv.companyEmail}</p>}
            </div>
          </div>

          {/* Billing To */}
          <div style={{ flex: 1 }}>
            <h4 style={sectionTitle}>Billing To</h4>
            <div style={{ padding: '12px 14px', background: lightGray, borderRadius: '6px', borderLeft: `3px solid ${navyMid}`, fontSize: '11px', lineHeight: 1.8 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '12px', color: navy }}>{state.project.client || '—'}</p>
              {state.project.location && <p style={{ margin: 0, color: '#000000' }}>📍 {state.project.location}</p>}
              {state.project.name && <p style={{ margin: 0, color: '#000000' }}>Project: {state.project.name}</p>}
              {state.project.contractor && <p style={{ margin: 0, color: '#000000' }}>Contractor: {state.project.contractor}</p>}
            </div>
          </div>

          {/* Invoice Details */}
          <div style={{ minWidth: '150px' }}>
            <h4 style={sectionTitle}>Invoice Details</h4>
            <div style={{ fontSize: '11px', lineHeight: 2.2 }}>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Invoice No:</span> <strong style={{ color: navy }}>{inv.invoiceNo}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Date:</span> <strong>{formatDate(inv.invoiceDate)}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Ref:</span> <strong>{state.project.referenceNo || '—'}</strong></p>
            </div>
          </div>
        </div>

        {/* Reference Cost */}
        <div style={{ marginBottom: '20px', padding: '10px 16px', background: `linear-gradient(135deg, ${lightGray} 0%, #f0ede8 100%)`, borderRadius: '6px', fontSize: '11px', borderLeft: `4px solid ${gold}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#000000', fontWeight: 500 }}>{baseLabel} (Reference)</span>
          <span style={{ fontWeight: 700, fontFamily: numFont, fontSize: '13px', color: navy }}>{CURRENCY_FORMAT(base)}</span>
        </div>

        {/* ── Line Items Table ── */}
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '4px', fontSize: '11px' }}>
          <thead>
            <tr style={{ background: navy, color: '#fff' }}>
              <th style={{ textAlign: 'center', padding: '11px 8px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', width: '36px' }}>#</th>
              <th style={{ textAlign: 'left', padding: '11px 12px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px' }}>Description</th>
              <th style={{ textAlign: 'right', padding: '11px 12px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', width: '150px' }}>Basis</th>
              <th style={{ textAlign: 'right', padding: '11px 14px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', width: '120px' }}>Amount (K)</th>
            </tr>
          </thead>
          <tbody>
            {inv.lineItems.map((li, i) => (
              <tr key={li.id} style={{ background: i % 2 === 0 ? '#fff' : warmGray, borderBottom: '1px solid #ebe8e3', borderLeft: `3px solid ${i === 0 ? gold : 'transparent'}` }}>
                <td style={{ padding: '11px 8px', textAlign: 'center', color: '#000000', fontSize: '10px', fontWeight: 600 }}>{String(i + 1).padStart(2, '0')}</td>
                <td style={{ padding: '11px 12px', fontWeight: 500 }}>{li.description}</td>
                <td style={{ padding: '11px 12px', textAlign: 'right', fontFamily: numFont, fontSize: '10px', color: '#000000', whiteSpace: 'nowrap' }}>{li.percentage.toFixed(2)}% of {CURRENCY_FORMAT(base)}</td>
                <td style={{ padding: '11px 14px', textAlign: 'right', fontFamily: numFont, fontSize: '11px', fontWeight: 600 }}>{CURRENCY_FORMAT((li.percentage / 100) * base)}</td>
              </tr>
            ))}
            {billed.map((c, j) => (
              <tr key={c.id} style={{ background: (inv.lineItems.length + j) % 2 === 0 ? '#fff' : warmGray, borderBottom: '1px solid #ebe8e3' }}>
                <td style={{ padding: '11px 8px', textAlign: 'center', color: '#000000', fontSize: '10px', fontWeight: 600 }}>{String(inv.lineItems.length + j + 1).padStart(2, '0')}</td>
                <td style={{ padding: '11px 12px', fontWeight: 500 }}>{c.description}{c.note && <span style={{ display: 'block', fontSize: '9.5px', color: '#000000', opacity: 0.75 }}>{c.note}</span>}</td>
                <td style={{ padding: '11px 12px', textAlign: 'right', fontFamily: numFont, fontSize: '10px', color: '#000000' }}>Agreed fee</td>
                <td style={{ padding: '11px 14px', textAlign: 'right', fontFamily: numFont, fontSize: '11px', fontWeight: 600 }}>{CURRENCY_FORMAT(c.amount || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ── Totals Breakdown ── */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px' }}>
          <div style={{ width: '280px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid #e8e5e0', fontSize: '11px' }}>
              <span style={{ color: '#000000' }}>Percentage fees ({totalPercent.toFixed(2)}%)</span>
              <span style={{ fontFamily: numFont, fontWeight: 600 }}>{CURRENCY_FORMAT(pctSubtotal)}</span>
            </div>
            {billed.length > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid #e8e5e0', fontSize: '11px' }}>
                <span style={{ color: '#000000' }}>Additional charges</span>
                <span style={{ fontFamily: numFont, fontWeight: 600 }}>{CURRENCY_FORMAT(billedTotal)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid #e8e5e0', fontSize: '11px' }}>
              <span style={{ color: '#000000' }}>Subtotal</span>
              <span style={{ fontFamily: numFont, fontWeight: 600 }}>{CURRENCY_FORMAT(subtotal)}</span>
            </div>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '13px 14px', background: navy, color: '#fff', borderRadius: '0 0 6px 6px', fontSize: '14px' }}>
              <span style={{ fontFamily: serif, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>Total Due</span>
              <span style={{ fontFamily: numFont, fontWeight: 700, color: goldLight }}>{CURRENCY_FORMAT(totalDue)}</span>
            </div>
            <div style={{ padding: '6px 2px 0', fontSize: '9.5px', color: '#000000', textAlign: 'right' }}>Not registered for GST. No GST has been charged.</div>
          </div>
        </div>

        {/* ── Less Payments Received ── */}
        {hasPayments && (
          <div style={{ marginBottom: '20px', padding: '14px 16px', background: warmGray, borderRadius: '6px', border: '1px solid #e8e5e0' }}>
            <h4 style={{ ...sectionTitle, marginBottom: '10px' }}>Less Payments Received</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
              <thead>
                <tr style={{ borderBottom: `2px solid ${navy}` }}>
                  <th style={{ textAlign: 'left', padding: '6px 8px', fontSize: '9px', textTransform: 'uppercase', color: '#000000', letterSpacing: '0.8px' }}>Description</th>
                  <th style={{ textAlign: 'center', padding: '6px 8px', fontSize: '9px', textTransform: 'uppercase', color: '#000000', letterSpacing: '0.8px', width: '100px' }}>Date</th>
                  <th style={{ textAlign: 'right', padding: '6px 8px', fontSize: '9px', textTransform: 'uppercase', color: '#000000', letterSpacing: '0.8px', width: '120px' }}>Amount (K)</th>
                </tr>
              </thead>
              <tbody>
                {(inv.paymentsReceived || []).map((p, i) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #e0ddd8', background: i % 2 === 0 ? '#fff' : 'transparent' }}>
                    <td style={{ padding: '8px' }}>{p.description}</td>
                    <td style={{ padding: '8px', textAlign: 'center', color: '#000000' }}>{formatDate(p.date)}</td>
                    <td style={{ padding: '8px', textAlign: 'right', fontFamily: numFont, fontWeight: 500, color: '#c0392b' }}>− {CURRENCY_FORMAT(Math.abs(p.amount || 0))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: '2px solid #ccc' }}>
                  <td colSpan={2} style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, fontSize: '12px', color: navy }}>Total Payments</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: numFont, fontWeight: 700, fontSize: '12px', color: '#c0392b' }}>− {CURRENCY_FORMAT(totalPayments)}</td>
                </tr>
              </tfoot>
            </table>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
              <div style={{ padding: '10px 16px', background: navy, color: '#fff', borderRadius: '6px', display: 'flex', gap: '24px', alignItems: 'center' }}>
                <span style={{ fontFamily: serif, fontWeight: 700, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '1px' }}>Balance Owing</span>
                <span style={{ fontFamily: numFont, fontWeight: 700, fontSize: '14px', color: goldLight }}>{CURRENCY_FORMAT(balanceOwing)}</span>
              </div>
            </div>
          </div>
        )}

        {later.length > 0 && (
          <div style={{ marginBottom: '20px', padding: '12px 16px', border: `1px dashed ${navyMid}`, borderRadius: '6px' }}>
            <h4 style={{ ...sectionTitle, marginBottom: '6px' }}>Provisional — To Be Invoiced Later (not included above)</h4>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
              <tbody>
                {later.map(c => (
                  <tr key={c.id} style={{ borderBottom: '1px solid #e8e5e0' }}>
                    <td style={{ padding: '6px 8px' }}>{c.description}</td>
                    <td style={{ padding: '6px 8px', color: '#000000', width: '210px' }}>{c.note || 'Billed upon completion'}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontFamily: numFont, width: '110px' }}>{c.amount ? CURRENCY_FORMAT(c.amount) : 'TBA'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {inv.showFeeBasis !== false && (
          <p style={{ margin: '0 0 20px', fontSize: '9.5px', lineHeight: 1.6, color: '#000000', borderLeft: `3px solid ${gold}`, paddingLeft: '10px' }}>
            Fees calculated on a percentage basis apply to the stated {baseLabel} reference ({CURRENCY_FORMAT(base)}) unless otherwise agreed in writing.
            {totalPayments > 0 && <> Amounts already credited (− {CURRENCY_FORMAT(totalPayments)}) are settled against this scope.</>}
            {' '}Any additional works, drawing revisions requested after issue, or later site/consultation stages outside this scope will be billed separately by written variation or stage invoice.
          </p>
        )}

        {/* ── Payment Details + Notes Side-by-Side ── */}
        {(hasBankDetails || inv.notes) && (
          <div style={{ display: 'flex', gap: '20px', marginBottom: '24px' }}>
            {hasBankDetails && (
              <div style={{ flex: 1, padding: '14px 16px', background: warmGray, borderRadius: '6px', borderLeft: `4px solid ${gold}` }}>
                <h4 style={sectionTitle}>Payment Details</h4>
                <div style={{ fontSize: '11px', color: '#000000', lineHeight: 2.2 }}>
                  {inv.bankName && <p style={{ margin: 0 }}>Bank: <strong style={{ color: '#000000' }}>{inv.bankName}</strong></p>}
                  {inv.bankBranch && <p style={{ margin: 0 }}>Branch: <strong style={{ color: '#000000' }}>{inv.bankBranch}</strong></p>}
                  {inv.accountName && <p style={{ margin: 0 }}>A/C Name: <strong style={{ color: '#000000' }}>{inv.accountName}</strong></p>}
                  {inv.accountNumber && <p style={{ margin: 0 }}>A/C Number: <strong style={{ color: '#000000' }}>{inv.accountNumber}</strong></p>}
                </div>
              </div>
            )}
            {inv.notes && (
              <div style={{ flex: 1, padding: '14px 16px', background: warmGray, borderRadius: '6px', borderLeft: `4px solid ${navyMid}` }}>
                <h4 style={sectionTitle}>Terms &amp; Conditions</h4>
                <p style={{ fontSize: '10.5px', color: '#000000', whiteSpace: 'pre-line', lineHeight: 1.7, margin: 0 }}>{inv.notes}</p>
              </div>
            )}
          </div>
        )}

        {/* ── Signature Line ── */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '28px', marginBottom: '20px' }}>
          <div style={{ textAlign: 'center', width: '260px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {inv.useDigitalSignature && inv.signature ? (
              <div style={{ marginBottom: '4px', display: 'flex', justifyContent: 'center' }}>
                <img src={inv.signature} alt="Signature" style={{ height: 'auto', maxHeight: '40px', maxWidth: '120px', objectFit: 'contain' }} />
              </div>
            ) : (
              <div style={{ height: '40px' }} />
            )}
            <div style={{ borderBottom: `0.5px solid ${navy}`, marginBottom: '5px', width: '145px' }} />
            <p style={{ margin: 0, fontSize: '10px', fontWeight: 700, color: navy, textTransform: 'uppercase', letterSpacing: '1.5px' }}>Authorized Signature</p>
            <p style={{ margin: '2px 0 0', fontSize: '9px', color: '#000000' }}>{inv.companyName || 'wXp'}</p>
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <div style={{ background: navy, padding: '18px 36px', color: '#fff', position: 'relative', overflow: 'hidden' }}>
        {/* Decorative wave top */}
        <svg viewBox="0 0 1200 40" preserveAspectRatio="none" style={{ position: 'absolute', top: -1, left: 0, width: '100%', height: '20px' }}>
          <path d="M0,40 C300,0 600,40 900,0 C1050,20 1150,40 1200,40 L1200,0 L0,0 Z" fill="#fff" />
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 1, paddingTop: '8px' }}>
          <div>
            <p style={{ margin: 0, fontSize: '13px', fontFamily: serif, fontWeight: 700, color: goldLight }}>Thank you for your business!</p>
            <p style={{ margin: '3px 0 0', fontSize: '9px', opacity: 0.6 }}>
              {inv.companyEmail && <span>{inv.companyEmail}</span>}
              {inv.companyEmail && inv.companyPhone && <span> • </span>}
              {inv.companyPhone && <span>{inv.companyPhone}</span>}
            </p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ margin: 0, fontSize: '9px', opacity: 0.5 }}>{inv.useDefaultBranding ? 'wXp' : inv.companyName}</p>
            <p style={{ margin: '2px 0 0', fontSize: '9px', opacity: 0.4 }}>Drafting / QS / Estimating / PM</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function RentInvoiceSheet({ state }: { state: AppState }) {
  const ri = state.rentInvoice;
  const grandTotal = ri.lineItems.reduce((s, li) => s + li.fee, 0);

  const navy = '#0f2b46';
  const navyMid = '#163d5e';
  const gold = '#c9a84c';
  const goldLight = '#d4b86a';
  const warmGray = '#f7f5f2';
  const lightGray = '#faf9f7';

  const numFont = "'Outfit', 'Helvetica Neue', sans-serif";
  const serif = "'Cormorant Garamond', Georgia, serif";
  const sans = "'Montserrat', 'Helvetica Neue', sans-serif";

  const sectionTitle: React.CSSProperties = { fontFamily: serif, fontWeight: 700, fontSize: '9px', color: navy, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '1.6px' };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const fmtK = (n: number) => `K ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const sameNumber = !!(ri.billFromContact && ri.billFromWhatsApp && ri.billFromContact.replace(/\s/g, '') === ri.billFromWhatsApp.replace(/\s/g, ''));

  const PhoneIcon = ({ size = 10, color = 'currentColor' }: { size?: number; color?: string }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
  );
  const WhatsAppIcon = ({ size = 10, color = 'currentColor' }: { size?: number; color?: string }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
  );
  const EmailIcon = ({ size = 10, color = 'currentColor' }: { size?: number; color?: string }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
  );

  return (
    <div className="print-single-page" style={{ fontFamily: sans, color: '#000000', fontSize: '11px', lineHeight: 1.45, width: '210mm', minHeight: '297mm', margin: '0 auto', padding: 0, background: '#fff', position: 'relative', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>

      {/* ── Header with Wave ── */}
      <div style={{ position: 'relative', overflow: 'hidden', background: navy, padding: '20px 32px 40px', color: '#fff', flexShrink: 0 }}>
        <svg viewBox="0 0 1200 80" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -1, left: 0, width: '100%', height: '36px' }}>
          <path d="M0,40 C200,80 400,0 600,40 C800,80 1000,0 1200,40 L1200,80 L0,80 Z" fill="#fff" />
        </svg>
        <div style={{ position: 'absolute', bottom: '34px', left: 0, width: '100%', height: '2px', background: `linear-gradient(90deg, transparent 5%, ${gold} 30%, ${gold} 70%, transparent 95%)`, opacity: 0.4 }} />
        <div style={{ position: 'absolute', top: 0, right: 0, width: '100px', height: '100px', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: '-35px', right: '-35px', width: '100px', height: '100px', background: gold, borderRadius: '50%', opacity: 0.15 }} />
          <div style={{ position: 'absolute', top: '-18px', right: '-18px', width: '50px', height: '50px', background: gold, borderRadius: '50%', opacity: 0.25 }} />
        </div>
        <div style={{ position: 'absolute', bottom: '36px', left: 0, width: '60px', height: '60px', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', bottom: '-25px', left: '-25px', width: '60px', height: '60px', background: gold, borderRadius: '50%', opacity: 0.1 }} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
          <div>
            <p style={{ margin: 0, fontSize: '18px', fontWeight: 700, letterSpacing: '0.5px' }}>{ri.billFromName || 'Property Management'}</p>
            <div style={{ display: 'flex', gap: '12px', marginTop: '4px', fontSize: '9px', opacity: 0.75, flexWrap: 'wrap' }}>
              {sameNumber ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><PhoneIcon /> <WhatsAppIcon /> {ri.billFromContact} <span style={{ opacity: 0.7 }}>(Phone & WhatsApp)</span></span>
              ) : (
                <>
                  {ri.billFromContact && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><PhoneIcon /> {ri.billFromContact}</span>}
                  {ri.billFromWhatsApp && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><WhatsAppIcon /> {ri.billFromWhatsApp}</span>}
                </>
              )}
              {ri.billFromEmail && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}><EmailIcon /> {ri.billFromEmail}</span>}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h1 style={{ fontFamily: serif, fontSize: '28px', fontWeight: 700, margin: 0, letterSpacing: '3px', textTransform: 'uppercase' }}>
              RENTAL INVOICE
            </h1>
            <div style={{ width: '60px', height: '2.5px', background: gold, marginLeft: 'auto', marginTop: '5px', borderRadius: '2px' }} />
            <p style={{ margin: '6px 0 0', fontSize: '10px', opacity: 0.8, fontFamily: numFont, fontVariantNumeric: 'tabular-nums' }}>#{ri.invoiceNo || '—'}</p>
          </div>
        </div>
      </div>

      {/* ── Main Content ── */}
      <div style={{ flex: 1, padding: '18px 32px 12px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '18px', gap: '16px' }}>
          <div style={{ flex: 1 }}>
            <h4 style={sectionTitle}>From</h4>
            <div style={{ padding: '10px 12px', background: lightGray, borderRadius: '5px', borderLeft: `3px solid ${gold}`, fontSize: '10px', lineHeight: 1.7 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '11px', color: navy }}>{ri.billFromName}</p>
              {ri.billFromAddress && ri.billFromAddress.split('\n').map((line, i) => (
                <p key={i} style={{ margin: 0, color: '#000000' }}>{line}</p>
              ))}
              {sameNumber ? (
                <p style={{ margin: 0, color: '#000000', display: 'flex', alignItems: 'center', gap: '4px' }}><PhoneIcon color={navy} /> <WhatsAppIcon color={navy} /> {ri.billFromContact} <span style={{ color: '#000000', fontSize: '9px' }}>(Phone & WhatsApp)</span></p>
              ) : (
                <>
                  {ri.billFromContact && <p style={{ margin: 0, color: '#000000', display: 'flex', alignItems: 'center', gap: '4px' }}><PhoneIcon color={navy} /> {ri.billFromContact}</p>}
                  {ri.billFromWhatsApp && <p style={{ margin: 0, color: '#000000', display: 'flex', alignItems: 'center', gap: '4px' }}><WhatsAppIcon color={navy} /> {ri.billFromWhatsApp}</p>}
                </>
              )}
              {ri.billFromEmail && <p style={{ margin: 0, color: '#000000', display: 'flex', alignItems: 'center', gap: '4px' }}><EmailIcon color={navy} /> {ri.billFromEmail}</p>}
            </div>
          </div>
          <div style={{ flex: 1 }}>
            <h4 style={sectionTitle}>Bill To</h4>
            <div style={{ padding: '10px 12px', background: lightGray, borderRadius: '5px', borderLeft: `3px solid ${navyMid}`, fontSize: '10px', lineHeight: 1.7 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '11px', color: navy }}>{ri.billToName}</p>
              {ri.billToAddress && ri.billToAddress.split('\n').map((line, i) => (
                <p key={i} style={{ margin: 0, color: '#000000' }}>{line}</p>
              ))}
            </div>
          </div>
          <div style={{ minWidth: '140px' }}>
            <h4 style={sectionTitle}>Invoice Details</h4>
            <div style={{ fontSize: '10px', lineHeight: 2 }}>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Invoice No:</span> <strong style={{ color: navy }}>{ri.invoiceNo}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Date:</span> <strong>{formatDate(ri.invoiceDate)}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Due:</span> <strong>{formatDate(ri.dueDate)}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Ref:</span> <strong>{ri.reference || '—'}</strong></p>
            </div>
          </div>
        </div>

        {/* Line Items */}
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '2px', fontSize: '11.5px' }}>
          <thead>
            <tr style={{ background: navy, color: '#fff' }}>
              <th style={{ textAlign: 'center', padding: '10px 6px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', width: '32px' }}>#</th>
              <th style={{ textAlign: 'left', padding: '10px 10px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px' }}>Description</th>
              <th style={{ textAlign: 'center', padding: '10px 10px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px' }}>Comments</th>
              <th style={{ textAlign: 'right', padding: '10px 10px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', width: '90px' }}>Fee (K)</th>
              <th style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 600, fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', width: '100px' }}>Total (K)</th>
            </tr>
          </thead>
          <tbody>
            {ri.lineItems.map((li, i) => (
              <tr key={li.id} style={{ background: i % 2 === 0 ? '#fff' : warmGray, borderBottom: '1px solid #ebe8e3', borderLeft: `3px solid ${gold}` }}>
                <td style={{ padding: '10px 6px', textAlign: 'center', color: '#000000', fontSize: '10px', fontWeight: 600 }}>{String(i + 1).padStart(2, '0')}</td>
                <td style={{ padding: '10px 10px', fontWeight: 600 }}>{li.description}</td>
                <td style={{ padding: '10px 10px', textAlign: 'center', color: '#000000', fontStyle: li.comments ? 'normal' : 'italic', fontSize: '10.5px' }}>{li.comments || '—'}</td>
                <td style={{ padding: '10px 10px', textAlign: 'right', fontFamily: numFont, fontVariantNumeric: 'tabular-nums', fontSize: '11px', color: '#000000' }}>{fmtK(li.fee)}</td>
                <td style={{ padding: '10px 12px', textAlign: 'right', fontFamily: numFont, fontVariantNumeric: 'tabular-nums', fontSize: '11px', fontWeight: 700 }}>{fmtK(li.fee)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Total */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '18px' }}>
          <div style={{ width: '260px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', borderBottom: '1px solid #e8e5e0', fontSize: '10px' }}>
              <span style={{ color: '#000000' }}>Subtotal</span>
              <span style={{ fontFamily: numFont, fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{fmtK(grandTotal)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', background: navy, color: '#fff', borderRadius: '0 0 5px 5px', fontSize: '13px' }}>
              <span style={{ fontFamily: serif, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>Total Due</span>
              <span style={{ fontFamily: numFont, fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: goldLight }}>{fmtK(ri.amountDue || grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Payment Advice */}
        <div style={{ marginBottom: '16px', padding: '12px 14px', background: warmGray, borderRadius: '5px', borderLeft: `4px solid ${gold}` }}>
          <h4 style={sectionTitle}>Payment Advice</h4>
          <div style={{ fontSize: '10px', color: '#000000', lineHeight: 2 }}>
            {ri.payeeName && <p style={{ margin: 0 }}>Payee: <strong style={{ color: '#000000' }}>{ri.payeeName}</strong></p>}
            {ri.accountNumber && <p style={{ margin: 0 }}>Account Number: <strong style={{ color: '#000000' }}>{ri.accountNumber}</strong></p>}
            {ri.bankName && <p style={{ margin: 0 }}>Bank: <strong style={{ color: '#000000' }}>{ri.bankName}</strong></p>}
          </div>
        </div>

        {/* Notes */}
        {ri.notes && (
          <div style={{ marginBottom: '12px', padding: '10px 14px', background: lightGray, borderRadius: '5px', borderLeft: `4px solid ${gold}` }}>
            <h4 style={{ ...sectionTitle, marginBottom: '3px' }}>Notes</h4>
            <p style={{ fontSize: '9.5px', color: '#000000', whiteSpace: 'pre-line', lineHeight: 1.6, margin: 0 }}>{ri.notes}</p>
          </div>
        )}

        {/* Signature */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto', marginBottom: '4px' }}>
          <div style={{ textAlign: 'center', width: '260px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {ri.useDigitalSignature && ri.signature ? (
              <div style={{ marginBottom: '4px', display: 'flex', justifyContent: 'center' }}>
                <img src={ri.signature} alt="Signature" style={{ height: 'auto', maxHeight: '40px', maxWidth: '120px', objectFit: 'contain' }} />
              </div>
            ) : (
              <div style={{ height: '32px' }} />
            )}
            <div style={{ borderBottom: `0.5px solid ${navy}`, marginBottom: '5px', width: '145px' }} />
            <p style={{ margin: 0, fontSize: '8.5px', fontWeight: 700, color: navy, textTransform: 'uppercase', letterSpacing: '1.2px' }}>Authorized Signature</p>
            <p style={{ margin: '2px 0 0', fontSize: '9.5px', fontWeight: 600, color: navy }}>{ri.billFromName || 'Landlord'}</p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div style={{ background: navy, padding: '12px 32px 6px', color: '#fff', position: 'relative', overflow: 'hidden', flexShrink: 0, marginTop: 'auto' }}>
        <svg viewBox="0 0 1200 40" preserveAspectRatio="none" style={{ position: 'absolute', top: -1, left: 0, width: '100%', height: '16px' }}>
          <path d="M0,40 C300,0 600,40 900,0 C1050,20 1150,40 1200,40 L1200,0 L0,0 Z" fill="#fff" />
        </svg>
        <div style={{ position: 'absolute', top: '14px', left: 0, width: '100%', height: '2px', background: `linear-gradient(90deg, transparent 5%, ${gold} 30%, ${gold} 70%, transparent 95%)`, opacity: 0.4 }} />
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', position: 'relative', zIndex: 1, paddingTop: '10px' }}>
          <div style={{ textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: '12px', fontFamily: serif, fontWeight: 700, color: goldLight }}>{ri.footerTagline || 'Thank you for your business!'}</p>
            {ri.billFromContact && <p style={{ margin: '2px 0 0', fontSize: '8px', opacity: 0.6 }}>{ri.billFromContact}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function PosterSheet({ state }: { state: AppState }) {
  const poster = state.poster;
  const galleryImages = poster?.galleryImages || [];
  const heroImage = galleryImages[0];
  const secondaryImages = galleryImages.slice(1);
  const featureBadges = poster?.featureBadges || [];
  const services = poster?.services || [];
  const hasFloorPlan = !!poster?.floorPlanUrl;
  const hasContact = poster?.contactPhone || poster?.contactEmail || poster?.contactWhatsapp;

  const navy = '#0f2b46';
  const navyMid = '#163d5e';
  const gold = '#c9a84c';
  const goldLight = '#d4b86a';

  const serif = "'Cormorant Garamond', Georgia, serif";
  const sans = "'Montserrat', 'Helvetica Neue', sans-serif";

  return (
    <div style={{ fontFamily: sans, color: '#fff', fontSize: '10px', lineHeight: 1.3, position: 'relative', background: navy, minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>

      {/* ── HERO SECTION: Full-bleed image with vignette + text overlay ── */}
      <div style={{ position: 'relative', width: '100%', minHeight: heroImage ? '320px' : '180px', flex: '1 1 auto', overflow: 'hidden' }}>
        {heroImage ? (
          <>
            <img src={heroImage} alt="3D Render" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', position: 'absolute', inset: 0 }} />
            {/* Vignette gradient overlay */}
            <div style={{
              position: 'absolute', inset: 0,
              background: `linear-gradient(180deg, ${navy}cc 0%, transparent 35%, transparent 55%, ${navy}ee 85%, ${navy} 100%), linear-gradient(90deg, ${navy}bb 0%, transparent 40%, transparent 100%)`,
            }} />
          </>
        ) : (
          <div style={{ width: '100%', height: '180px', background: `linear-gradient(135deg, ${navyMid}, ${navy})` }} />
        )}

        {/* Logo + Company top-right */}
        <div style={{ position: 'absolute', top: '14px', right: '16px', textAlign: 'right', zIndex: 2 }}>
          {poster?.logoUrl && (
            <img src={poster.logoUrl} alt="Logo" style={{ height: '44px', objectFit: 'contain', marginLeft: 'auto', display: 'block' }} />
          )}
          {poster?.tagline && (
            <div style={{ fontSize: '6.5px', fontFamily: serif, fontWeight: 600, color: goldLight, marginTop: '3px', whiteSpace: 'pre-line', lineHeight: 1.4, textTransform: 'uppercase', letterSpacing: '1px' }}>
              {poster.tagline}
            </div>
          )}
        </div>

        {/* Headline overlaid on hero */}
        <div style={{ position: 'absolute', bottom: heroImage ? '30px' : '20px', left: '20px', right: '20px', zIndex: 2 }}>
          <h1 style={{ fontFamily: serif, fontSize: '30px', fontWeight: 900, lineHeight: 1.05, margin: 0, letterSpacing: '2px', textTransform: 'uppercase', textShadow: '0 2px 12px rgba(0,0,0,0.7)' }}>
            {(poster?.headline || poster?.companyName || 'HOME DESIGN').split('\n').map((line, i) => (
              <span key={i}>{i > 0 && <br />}{line}</span>
            ))}
          </h1>
          {poster?.subtitle && (
            <p style={{ fontSize: '11px', fontFamily: serif, fontStyle: 'italic', marginTop: '6px', color: goldLight, letterSpacing: '1.5px', textShadow: '0 1px 6px rgba(0,0,0,0.5)' }}>{poster.subtitle}</p>
          )}
          <div style={{ width: '80px', height: '3px', background: gold, marginTop: '8px', borderRadius: '2px' }} />
        </div>
      </div>

      {/* ── SECONDARY IMAGES STRIP ── */}
      {secondaryImages.length > 0 && (
        <div style={{ display: 'flex', gap: '2px', height: '80px', overflow: 'hidden' }}>
          {secondaryImages.map((url, i) => (
            <div key={i} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
              <img src={url} alt={`View ${i + 2}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, transparent 60%, ${navy}cc 100%)` }} />
            </div>
          ))}
        </div>
      )}

      {/* ── HIGHLIGHT CALLOUT + SERVICES SECTION ── */}
      <div style={{ display: 'flex', gap: '0' }}>
        {/* Left: Callout badge */}
        {poster?.highlightCallout && (
          <div style={{
            flex: '0 0 35%', padding: '14px 16px',
            background: `linear-gradient(180deg, ${gold}, #b8932f)`,
            color: navy, display: 'flex', flexDirection: 'column', justifyContent: 'center',
          }}>
            {poster.highlightCallout.split('\n').map((line, i) => (
              <p key={i} style={{
                fontFamily: serif,
                fontSize: i < poster.highlightCallout.split('\n').length - 1 ? '11px' : '14px',
                fontWeight: i < poster.highlightCallout.split('\n').length - 1 ? 700 : 900,
                margin: 0, lineHeight: 1.3, letterSpacing: '0.5px',
              }}>{line}</p>
            ))}
          </div>
        )}

        {/* Right: Features/services */}
        {services.length > 0 && (
          <div style={{
            flex: 1, padding: '12px 16px',
            background: `linear-gradient(135deg, ${navyMid}, ${navy})`,
          }}>
            <div style={{ fontFamily: serif, fontSize: '8px', fontWeight: 700, color: gold, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '2px', borderBottom: `1px solid ${gold}44`, paddingBottom: '3px' }}>
              Features & Inclusions
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: services.length > 4 ? '1fr 1fr' : '1fr', gap: '4px 12px' }}>
              {services.map(svc => (
                <div key={svc.id} style={{ display: 'flex', gap: '5px', alignItems: 'flex-start' }}>
                  <span style={{ color: gold, fontSize: '9px', lineHeight: '13px', fontWeight: 700 }}>✓</span>
                  <div>
                    <span style={{ fontWeight: 700, fontSize: '8.5px', color: '#fff' }}>{svc.title}</span>
                    {svc.description && <span style={{ fontSize: '7px', color: '#000000', marginLeft: '3px' }}>{svc.description}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── FLOOR PLAN (if present) ── */}
      {hasFloorPlan && (
        <div style={{ padding: '10px 16px', background: '#fff', position: 'relative' }}>
          <img src={poster.floorPlanUrl} alt="Floor Plan" style={{ width: '100%', maxHeight: '180px', objectFit: 'contain' }} />
        </div>
      )}

      {/* ── GOLD FEATURE BADGES BANNER ── */}
      {featureBadges.length > 0 && (
        <div style={{
          background: `linear-gradient(90deg, ${gold}, ${goldLight}, ${gold})`,
          display: 'flex', justifyContent: 'center',
          gap: '20px', padding: '8px 14px', flexWrap: 'wrap',
        }}>
          {featureBadges.map((badge, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{ color: navy, fontSize: '10px', fontWeight: 900 }}>✓</span>
              <span style={{ fontFamily: sans, color: navy, fontSize: '8px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{badge}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── CONTACT FOOTER ── */}
      {hasContact && (
        <div style={{
          position: 'relative', overflow: 'hidden',
          background: `linear-gradient(90deg, ${navyMid}, ${navy})`,
          color: 'white', padding: '12px 16px 10px',
        }}>
          <svg viewBox="0 0 1200 40" preserveAspectRatio="none" style={{ position: 'absolute', top: -1, left: 0, width: '100%', height: '12px' }}>
            <path d="M0,40 C300,0 600,40 900,0 C1050,20 1150,40 1200,40 L1200,0 L0,0 Z" fill={featureBadges.length > 0 ? gold : '#fff'} />
          </svg>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', paddingTop: '4px' }}>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              {poster.contactEmail && (
                <span style={{ fontSize: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ color: gold, fontSize: '10px' }}>✉</span> {poster.contactEmail}
                </span>
              )}
              {poster.contactPhone && (
                <span style={{ fontSize: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ color: gold, fontSize: '10px' }}>☎</span> {poster.contactPhone}
                </span>
              )}
              {poster.contactWhatsapp && (
                <span style={{ fontSize: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ color: gold, fontSize: '10px' }}>💬</span> WhatsApp: {poster.contactWhatsapp}
                </span>
              )}
            </div>
            {poster.contactAddress && (
              <span style={{ fontSize: '7.5px', color: '#000000' }}>{poster.contactAddress}</span>
            )}
          </div>
        </div>
      )}

      {/* ── BOTTOM BAR ── */}
      <div style={{
        background: `linear-gradient(90deg, ${navy}, #000)`,
        color: gold, textAlign: 'center', padding: '6px 10px',
        fontFamily: serif, fontSize: '8px', letterSpacing: '3px', textTransform: 'uppercase', fontWeight: 700,
      }}>
        {poster?.companyName || 'wXp'} — BUILDING YOUR FUTURE
      </div>
    </div>
  );
}

/** Zoomable preview: Cover page + each drawing on its own page */
function DrawingsPreviewPages({ state, plain = false }: { state: AppState; plain?: boolean }) {
  const drawings = mergedDrawings(state);
  const drawingsWithFiles = drawings.filter(d => d.driveFileId || d.fileUrl);
  const tb = state.titleBlock;

  const navy = '#0f2b46';
  const gold = '#c9a84c';
  const goldLight = '#d4b86a';
  const warmGray = '#f7f5f2';
  const serif = "'Cormorant Garamond', Georgia, serif";
  const sans = "'Montserrat', 'Helvetica Neue', sans-serif";
  const numFont = "'Outfit', 'Helvetica Neue', sans-serif";
  const sectionTitle: React.CSSProperties = { fontFamily: serif, fontWeight: 700, fontSize: '10px', color: navy, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '1.8px' };

  return (
    <div>
      {/* ── PAGE 1: Drawing Register with premium styling ── */}
      {(state.drawingSettings?.includeRegisterSheet ?? true) && <div style={{ fontFamily: sans, color: '#000000', fontSize: '11px', lineHeight: 1.5, width: '210mm', minHeight: '297mm', margin: '0 auto', padding: 0, background: '#fff', position: 'relative', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
        {/* Header */}
        <div style={plain
          ? { position: 'relative', overflow: 'hidden', margin: '24px 30px 0 56px', padding: '0 0 12px', color: navy, borderBottom: `2px solid ${navy}` }
          : { position: 'relative', overflow: 'hidden', background: navy, padding: '24px 30px 40px 56px', color: '#fff' }}>
          {!plain && <svg viewBox="0 0 1200 80" preserveAspectRatio="none" style={{ position: 'absolute', bottom: -1, left: 0, width: '100%', height: '32px' }}>
            <path d="M0,40 C200,80 400,0 600,40 C800,80 1000,0 1200,40 L1200,80 L0,80 Z" fill="#fff" />
          </svg>}
          <div style={{ position: 'absolute', top: 0, right: 0, width: '100px', height: '100px', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: '-35px', right: '-35px', width: '100px', height: '100px', background: gold, borderRadius: '50%', opacity: 0.15 }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative', zIndex: 1 }}>
            <div>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>{tb.companyName || state.coverPage.companyName || 'wXp'}</p>
              <p style={{ margin: '2px 0 0', fontSize: '9px', opacity: 0.7 }}>Drafting / QS / Estimating / PM</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <h1 style={{ fontFamily: serif, fontSize: '24px', fontWeight: 700, margin: 0, letterSpacing: '2.5px', textTransform: 'uppercase' }}>
                DRAWING REGISTER
              </h1>
              <div style={{ width: '50px', height: '2.5px', background: gold, marginLeft: 'auto', marginTop: '5px', borderRadius: '2px' }} />
            </div>
          </div>
        </div>

        <div style={{ flex: 1, padding: '16px 30px 12px 56px' }}>
          {/* Project meta */}
          <div style={{ marginBottom: '14px', padding: '10px 14px', background: warmGray, borderRadius: '6px', borderLeft: `3px solid ${gold}` }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 20px', fontSize: '10px' }}>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Project:</span> <strong style={{ color: navy }}>{state.project.name || '—'}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Reference:</span> <strong style={{ color: navy }}>{state.project.referenceNo || '—'}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Client:</span> <strong style={{ color: navy }}>{state.project.client || '—'}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Date:</span> <strong style={{ color: navy }}>{state.project.date || '—'}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Location:</span> <strong style={{ color: navy }}>{state.project.location || '—'}</strong></p>
              <p style={{ margin: 0 }}><span style={{ color: '#000000' }}>Contractor:</span> <strong style={{ color: navy }}>{state.project.contractor || '—'}</strong></p>
            </div>
          </div>

          {/* Drawing table */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px', marginBottom: '14px' }}>
            <thead>
              <tr style={{ background: navy, color: '#fff' }}>
                <th style={{ textAlign: 'left', padding: '8px 10px', fontWeight: 600, fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.8px', width: '60px' }}>No.</th>
                <th style={{ textAlign: 'left', padding: '8px 10px', fontWeight: 600, fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Drawing Title</th>
                <th style={{ textAlign: 'center', padding: '8px 6px', fontWeight: 600, fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.8px', width: '40px' }}>Rev</th>
                <th style={{ textAlign: 'left', padding: '8px 8px', fontWeight: 600, fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.8px', width: '60px' }}>Scale</th>
                <th style={{ textAlign: 'left', padding: '8px 8px', fontWeight: 600, fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.8px', width: '80px' }}>Date</th>
                <th style={{ textAlign: 'left', padding: '8px 8px', fontWeight: 600, fontSize: '8px', textTransform: 'uppercase', letterSpacing: '0.8px', width: '100px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {drawings.length > 0 ? drawings.map((d, i) => {
                const statusBg = d.status === 'For Construction' ? '#dcfce7' : d.status === 'For Approval' ? '#fef9c3' : d.status === 'Final' ? '#dbeafe' : '#f3f4f6';
                const statusColor = d.status === 'For Construction' ? '#166534' : d.status === 'For Approval' ? '#854d0e' : d.status === 'Final' ? '#1e40af' : '#000000';
                return (
                  <tr key={d.id} style={{ background: i % 2 === 0 ? '#fff' : warmGray, borderBottom: '1px solid #ebe8e3' }}>
                    <td style={{ padding: '7px 10px', fontFamily: numFont, fontWeight: 700, color: navy }}>{d.number}</td>
                    <td style={{ padding: '7px 10px', fontWeight: 500 }}>{d.title || '—'}</td>
                    <td style={{ padding: '7px 6px', textAlign: 'center', fontFamily: numFont }}>{d.revision}</td>
                    <td style={{ padding: '7px 8px', fontFamily: numFont, color: '#000000' }}>{d.scale || state.titleBlock?.scale || '—'}</td>
                    <td style={{ padding: '7px 8px', color: '#000000' }}>{d.date}</td>
                    <td style={{ padding: '7px 8px' }}>
                      <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '3px', fontSize: '8px', fontWeight: 600, background: statusBg, color: statusColor }}>{d.status}</span>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan={6} style={{ padding: '16px', textAlign: 'center', color: '#000000' }}>No drawings registered</td></tr>
              )}
            </tbody>
          </table>

          {/* Purpose of Issue checkboxes */}
          <div style={{ marginBottom: '14px', padding: '10px 14px', border: '1px solid #e5e2dc', borderRadius: '6px' }}>
            <h4 style={{ ...sectionTitle, marginBottom: '6px' }}>Purpose of Issue</h4>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '4px 12px', fontSize: '10px', color: '#000000' }}>
              {['For Construction', 'For Approval', 'For Information', 'For Review', 'As Built', 'Preliminary'].map(purpose => (
                <span key={purpose} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ display: 'inline-block', width: '10px', height: '10px', border: '1px solid #999', borderRadius: '2px' }} />
                  {purpose}
                </span>
              ))}
            </div>
          </div>

          {/* Signatures */}
          <div style={{ display: 'flex', gap: '40px', marginTop: 'auto' }}>
            <div style={{ flex: 1 }}>
              <div style={{ height: '32px' }} />
              <div style={{ borderBottom: `0.5px solid ${navy}`, marginBottom: '4px' }} />
              <p style={{ margin: 0, fontSize: '8px', fontWeight: 700, color: navy, textTransform: 'uppercase', letterSpacing: '1px' }}>Issued By (Signature & Date)</p>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ height: '32px' }} />
              <div style={{ borderBottom: `0.5px solid ${navy}`, marginBottom: '4px' }} />
              <p style={{ margin: 0, fontSize: '8px', fontWeight: 700, color: navy, textTransform: 'uppercase', letterSpacing: '1px' }}>Received By (Signature & Date)</p>
            </div>
          </div>
        </div>

        {/* Footer (left out inside the Final Package, which adds its own) */}
        {!plain && <>        <div style={{ background: navy, padding: '10px 30px 10px 56px', color: '#fff', position: 'relative', overflow: 'hidden' }}>
          <svg viewBox="0 0 1200 40" preserveAspectRatio="none" style={{ position: 'absolute', top: -1, left: 0, width: '100%', height: '14px' }}>
            <path d="M0,40 C300,0 600,40 900,0 C1050,20 1150,40 1200,40 L1200,0 L0,0 Z" fill="#fff" />
          </svg>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px', position: 'relative', zIndex: 1 }}>
            <p style={{ margin: 0, fontSize: '10px', fontFamily: serif, fontWeight: 700, color: goldLight }}>{state.project.name || 'Drawing Register'}</p>
            <p style={{ margin: 0, fontSize: '8px', opacity: 0.5 }}>{tb.companyName || 'wXp'}</p>
          </div>
        </div>
        </>}
      </div>}

      {/* ── PAGE 2+: each drawing sheet — same component as the editor, matches the PDF ── */}
      {drawingsWithFiles.map((d, idx) => {
        const lay = resolveDrawingLayout(d, state.drawingSettings, state.paperSize);
        return (
          <div key={d.id} style={{ pageBreakBefore: 'always', breakBefore: 'page', marginTop: '24px', display: 'flex', justifyContent: 'center' }}>
            <DrawingSheet drawing={d} titleBlock={tb} project={state.project}
              company={{ address: state.coverPage.contactAddress, email: state.coverPage.contactEmail, phone: state.coverPage.contactPhone, logoUrl: state.coverPage.logoUrl }}
              paperSize={lay.paperSize} orientation={lay.orientation}
              sheetOf={sheetLabel(idx, drawingsWithFiles.length)} ds={96 / 25.4} />
          </div>
        );
      })}
    </div>
  );
}

export function DraftSketchPreviewPages({ state, print }: { state: AppState; paperSize?: PaperSize; print?: boolean }) {
  const sketches = [...(state.draftSketches || [])]
    .sort((a, b) => a.order - b.order)
    .filter(s => s.imageUrl || s.thumbnailUrl);
  const ds = state.draftSettings || defaultDraftSettings();
  const fallbackName = state.project.name || '';
  const globalName = ds.projectName.trim() || fallbackName;
  const sans = "'Montserrat', 'Helvetica Neue', sans-serif";
  const grey = 'linear-gradient(180deg, #e4e6e9 0%, #d9dadc 60%, #cfd0d2 100%)';
  const perPage = draftPerPage(ds, sketches.length);
  const chunks: DraftSketch[][] | null = ds.fitToPage
    ? Array.from({ length: Math.ceil(sketches.length / perPage) }, (_, i) => sketches.slice(i * perPage, (i + 1) * perPage))
    : null;
  const pageCount = chunks ? chunks.length : sketches.length;
  const total = pageCount + (ds.includeNotesPage ? 1 : 0);
  const scaleFor = (p: string, o: string) => (p === 'A3' ? (o === 'landscape' ? 1.35 : 1.3) : (o === 'landscape' ? 1 : 0.95));
  const px = (n: number, k: number) => `${Math.round(n * k * 10) / 10}px`;
  const labelFor = (k: number): React.CSSProperties => ({ fontSize: px(9, k), color: '#000000', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 600, margin: 0 });
  const orientLabel = (o: string) => (o === 'landscape' ? 'Landscape' : 'Portrait');
  const ex = draftExtras(ds);
  const gn = draftGeneralNotesBlock(ds, sketches);
  const contactLines = draftContactLines(ds);
  const lastImagePage = pageCount - 1;
  const showGnOnImagePage = (pIdx: number) => !!gn && (ex.generalNotes.placement === 'every' || (!ds.includeNotesPage && pIdx === lastImagePage));
  const logoOn = (pIdx: number) => ex.logoMode === 'each' || (ex.logoMode === 'top' && pIdx === 0);
  /** Numbered notes: "N. Title" bold with its notes under it, then optional general notes */
  const renderNotes = (items: { n: number; title: string; notes: string }[], k: number, withGn: boolean) => (
    <div style={{ marginTop: '3px', fontSize: px(10.5, k), color: '#000000', lineHeight: 1.4, overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
      {items.map(it => (
        <div key={it.n} style={{ marginBottom: px(4, k) }}>
          <div style={{ fontWeight: 700, color: '#000000' }}>{it.n}. {it.title}</div>
          {it.notes.trim() && <div style={{ whiteSpace: 'pre-wrap' }}>{it.notes.trim()}</div>}
        </div>
      ))}
      {withGn && gn && (
        <div style={{ marginTop: px(6, k), paddingTop: px(4, k), borderTop: '0.5px solid #e5e7eb' }}>
          <div style={{ fontWeight: 700, color: '#000000', textTransform: 'uppercase', fontSize: px(9, k), letterSpacing: '1px' }}>{gn.title}</div>
          <NoteBody body={gn.body} k={k} />
        </div>
      )}
      </div>
      {contactLines.length > 0 && (
        <div style={{ flexShrink: 0, marginTop: px(10, k), paddingTop: px(6, k), borderTop: '0.5px solid #e5e7eb' }}>
          <div style={{ fontWeight: 600, color: '#000000', textTransform: 'uppercase', fontSize: px(9, k), letterSpacing: '1px', marginBottom: px(3, k) }}>Contact</div>
          {contactLines.map(l => (
            <a key={l.kind} href={l.href} target="_blank" rel="noreferrer" style={{ display: 'grid', gridTemplateColumns: `${px(14, k)} 1fr`, alignItems: 'center', columnGap: px(6, k), color: '#000000', fontWeight: 500, fontSize: px(11.5, k), textDecoration: 'none', marginTop: px(3, k) }}>
              <svg aria-hidden="true" width={px(12, k)} height={px(12, k)} viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: CONTACT_ICON[l.kind] }} />
              <span style={{ overflowWrap: 'anywhere' }}>{l.value}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );

  if (sketches.length === 0) {
    const d = draftPageDims(ds.paperSize, ds.orientation);
    return (
      <div style={{ width: `${d.w}mm`, height: `${d.h}mm`, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: sans, color: '#000000', border: '0.5px solid #ccc' }}>
        No 3D draft sketches with images yet — upload images in the 3D Draft tab.
      </div>
    );
  }

  const wrap = (key: string, idx: number, pageName: string, w: number, h: number, children: React.ReactNode, extra?: React.CSSProperties, ids?: string) => (
    <div key={key} data-sketch-ids={ids ?? key} className={print ? 'print-single-page' : undefined} style={{ pageBreakBefore: idx > 0 ? 'always' : undefined, breakBefore: idx > 0 ? 'page' : undefined, marginTop: idx > 0 && !print ? '24px' : 0, page: pageName } as React.CSSProperties}>
      <div style={{ fontFamily: sans, width: `${w}mm`, height: `${h}mm`, margin: '0 auto', background: '#fff', overflow: 'hidden', border: print ? 'none' : '0.5px solid #d1d5db', boxSizing: 'border-box', display: 'flex', ...extra }}>
        {children}
      </div>
    </div>
  );

  const renderCombined = (group: DraftSketch[], pIdx: number) => {
    const d = draftPageDims(ds.paperSize, ds.orientation);
    const k = scaleFor(ds.paperSize, ds.orientation);
    const label = labelFor(k);
    const L0 = draftCombinedLayout(perPage, d.w, d.h);
    const L = ex.showInfoPanel ? L0 : { ...L0, areaW: d.w, areaH: d.h, cellW: L0.cellW * (d.w / L0.areaW) };
    const right = L.panel === 'right';
    const single = draftPageDims(ds.paperSize, ds.orientation);
    const posScale = L.cellW / (ds.orientation === 'landscape' ? single.w * 0.8 : single.w);
    const startNum = pIdx * perPage;
    const val: React.CSSProperties = { fontSize: px(12, k), fontWeight: 600, color: '#000000', margin: '2px 0 0', wordBreak: 'break-word' };
    const sec: React.CSSProperties = right
      ? { padding: `${px(7, k)} ${px(12, k)}`, borderBottom: '0.5px solid #f3f4f6' }
      : { padding: `${px(7, k)} ${px(10, k)}`, borderRight: '0.5px solid #f3f4f6', flex: 1, minWidth: 0 };
    const pageName = `${ds.paperSize.toLowerCase()}${ds.orientation === 'landscape' ? 'l' : 'p'}`;
    return wrap(`combined-${pIdx}`, pIdx, pageName, d.w, d.h, (
      <>
        <div style={{ width: `${L.areaW}mm`, height: `${L.areaH}mm`, background: grey, position: 'relative', overflow: 'hidden', display: 'grid', gridTemplateColumns: `repeat(${L.cols}, 1fr)`, gridTemplateRows: `repeat(${L.rows}, 1fr)`, gap: '2mm', padding: '2mm', boxSizing: 'border-box' }}>
          {ex.logoMode === 'top' && <div style={{ position: 'absolute', top: px(10, k), left: px(12, k), fontWeight: 900, fontSize: px(32, k), color: '#000000', opacity: 0.22, letterSpacing: '-2px', lineHeight: 1, zIndex: 2, pointerEvents: 'none' }}>wXp</div>}
          {group.map((s, i) => {
            const pos = s.position || { x: 0, y: 0, zoom: 1 };
            return (
              <div key={s.id} style={{ position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'rgba(255,255,255,0.25)' }}>
                {ex.logoMode === 'each' && <div style={{ position: 'absolute', top: px(4, k), left: px(6, k), fontWeight: 900, fontSize: px(16, k), color: '#000000', opacity: 0.22, letterSpacing: '-1px', lineHeight: 1, zIndex: 2, pointerEvents: 'none' }}>wXp</div>}
                <div style={{ position: 'relative', flex: 1, overflow: 'hidden', minHeight: 0 }}>
                  <img src={s.imageUrl || s.thumbnailUrl} alt={s.title || `Sketch ${startNum + i + 1}`} style={{
                    position: 'absolute', left: '50%', top: '50%', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain',
                    transform: `translate(-50%, -50%) translate(${(pos.x || 0) * posScale}px, ${(pos.y || 0) * posScale}px) scale(${pos.zoom || 1}) rotate(${s.rotation || 0}deg)`,
                    transformOrigin: 'center center',
                  }} />
                </div>
                <div style={{ fontSize: px(9, k), color: '#000000', padding: `${px(2, k)} ${px(4, k)}`, background: 'rgba(255,255,255,0.8)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <strong>{startNum + i + 1}</strong> · {s.title || `Sketch ${startNum + i + 1}`}
                </div>
              </div>
            );
          })}
        </div>
        {ex.showInfoPanel && <div style={{ width: right ? '20%' : '100%', height: right ? '100%' : '20%', background: '#fff', borderLeft: right ? '0.5px solid #e5e7eb' : undefined, borderTop: right ? undefined : '0.5px solid #e5e7eb', display: 'flex', flexDirection: right ? 'column' : 'row', boxSizing: 'border-box', position: 'relative' }}>
          <div style={{ padding: px(12, k), borderBottom: right ? '0.5px solid #f3f4f6' : undefined, borderRight: right ? undefined : '0.5px solid #f3f4f6', background: '#f9fafb', fontWeight: 800, fontSize: px(22, k), letterSpacing: '-1px', color: '#000000', display: 'flex', alignItems: right ? undefined : 'center' }}>wXp</div>
          <div style={sec}>
            <p style={label}>Project</p>
            <p style={val}>{globalName || '—'}</p>
            {state.project.date && <p style={{ margin: '2px 0 0', fontSize: px(10, k), color: '#000000' }}>{state.project.date}</p>}
          </div>
          <div style={sec}><p style={label}>Client</p><p style={val}>{state.project.client || '—'}</p></div>
          <div style={sec}><p style={label}>Page</p><p style={val}>{pIdx + 1} of {total}</p></div>
          <div style={{ ...sec, flex: right ? 1 : 2, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRight: 'none' }}>
            <p style={label}>Notes</p>
            {renderNotes(group.map((s, i) => ({ n: startNum + i + 1, title: s.title || `Sketch ${startNum + i + 1}`, notes: s.notes || '' })), k, showGnOnImagePage(pIdx))}
          </div>
          <div style={right
            ? { padding: `${px(8, k)} ${px(12, k)}`, borderTop: '0.5px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', fontSize: px(9, k), color: '#000000' }
            : { position: 'absolute', right: px(8, k), bottom: px(4, k), display: 'flex', gap: px(8, k), fontSize: px(9, k), color: '#000000' }}>
            <span style={{ fontWeight: 800, color: '#000000' }}>wXp</span>
            <span>{ds.paperSize} {orientLabel(ds.orientation)}</span>
          </div>
        </div>}
      </>
    ), { flexDirection: right ? 'row' : 'column' }, group.map(s => s.id).join(' '));
  };

  return (
    <div>
      {chunks && chunks.map(renderCombined)}
      {!chunks && sketches.map((s, idx) => {
        const r = resolveDraftPage(s, ds, fallbackName);
        const d = draftPageDims(r.paperSize, r.orientation);
        const k = scaleFor(r.paperSize, r.orientation);
        const label = labelFor(k);
        const land = r.orientation === 'landscape';
        const src = s.imageUrl || s.thumbnailUrl;
        const pos = s.position || { x: 0, y: 0, zoom: 1 };
        const val: React.CSSProperties = { fontSize: px(13, k), fontWeight: 600, color: '#000000', margin: '2px 0 0', wordBreak: 'break-word' };
        const sec: React.CSSProperties = land
          ? { padding: `${px(8, k)} ${px(12, k)}`, borderBottom: '0.5px solid #f3f4f6' }
          : { padding: `${px(8, k)} ${px(10, k)}`, borderRight: '0.5px solid #f3f4f6', flex: 1, minWidth: 0 };
        const pageName = `${r.paperSize.toLowerCase()}${land ? 'l' : 'p'}`;
        return wrap(s.id, idx, pageName, d.w, d.h, (
          <>
            <div style={{ width: land && ex.showInfoPanel ? '80%' : '100%', height: land || !ex.showInfoPanel ? '100%' : '78%', background: grey, position: 'relative', overflow: 'hidden' }}>
              {logoOn(idx) && <div style={{ position: 'absolute', top: px(16, k), left: px(18, k), fontWeight: 900, fontSize: px(44, k), color: '#000000', opacity: 0.22, letterSpacing: '-2px', lineHeight: 1, zIndex: 2, pointerEvents: 'none' }}>wXp</div>}
              <img
                src={src}
                alt={s.title || `Sketch ${idx + 1}`}
                style={{
                  position: 'absolute', left: '50%', top: '50%', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain',
                  transform: `translate(-50%, -50%) translate(${pos.x || 0}px, ${pos.y || 0}px) scale(${pos.zoom || 1}) rotate(${s.rotation || 0}deg)`,
                  transformOrigin: 'center center',
                }}
              />
            </div>
            {ex.showInfoPanel && <div style={{ width: land ? '20%' : '100%', height: land ? '100%' : '22%', background: '#fff', borderLeft: land ? '0.5px solid #e5e7eb' : undefined, borderTop: land ? undefined : '0.5px solid #e5e7eb', display: 'flex', flexDirection: land ? 'column' : 'row', boxSizing: 'border-box', position: 'relative' }}>
              <div style={{ padding: px(12, k), borderBottom: land ? '0.5px solid #f3f4f6' : undefined, borderRight: land ? undefined : '0.5px solid #f3f4f6', background: '#f9fafb', fontWeight: 800, fontSize: px(24, k), letterSpacing: '-1px', color: '#000000', display: 'flex', alignItems: land ? undefined : 'center' }}>wXp</div>
              <div style={sec}>
                <p style={label}>Project</p>
                <p style={val}>{r.projectName || '—'}</p>
                {state.project.date && <p style={{ margin: '2px 0 0', fontSize: px(10, k), color: '#000000' }}>{state.project.date}</p>}
              </div>
              <div style={sec}><p style={label}>Client</p><p style={val}>{state.project.client || '—'}</p></div>
              <div style={sec}><p style={label}>Page</p><p style={val}>{idx + 1} of {total}</p></div>
              <div style={sec}><p style={label}>Title</p><p style={val}>{s.title || `Sketch ${idx + 1}`}</p></div>
              <div style={{ ...sec, flex: land ? 1 : 2, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', borderRight: 'none' }}>
                <p style={label}>Notes</p>
                {renderNotes([{ n: idx + 1, title: s.title || `Sketch ${idx + 1}`, notes: s.notes || '' }], k, showGnOnImagePage(idx))}
              </div>
              <div style={land
                ? { padding: `${px(8, k)} ${px(12, k)}`, borderTop: '0.5px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', fontSize: px(9, k), color: '#000000' }
                : { position: 'absolute', right: px(8, k), bottom: px(4, k), display: 'flex', gap: px(8, k), fontSize: px(9, k), color: '#000000' }}>
                <span style={{ fontWeight: 800, color: '#000000' }}>wXp</span>
                <span>{r.paperSize} {orientLabel(r.orientation)}</span>
              </div>
            </div>}
          </>
        ));
      })}
      {ds.includeNotesPage && (() => {
        const d = draftPageDims(ex.notesPagePaperSize, ex.notesPageOrientation);
        const k = scaleFor(ex.notesPagePaperSize, ex.notesPageOrientation);
        const label = labelFor(k);
        const lineCount = Math.max(8, Math.floor((d.h - 70) / (9 * k)));
        const pageName = `${ex.notesPagePaperSize.toLowerCase()}${ex.notesPageOrientation === 'landscape' ? 'l' : 'p'}`;
        return wrap('notes-page', pageCount, pageName, d.w, d.h, (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderBottom: '1.5px solid #0f2b46', paddingBottom: px(10, k) }}>
              <div>
                <div style={{ fontSize: px(30, k), fontWeight: 900, letterSpacing: '-1px', color: '#000000', lineHeight: 1 }}>wXp</div>
                <div style={{ fontSize: px(13, k), textTransform: 'uppercase', letterSpacing: '2px', color: '#000000', marginTop: px(5, k), fontWeight: 600 }}>Reviewer Notes</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: px(14, k), fontWeight: 600, color: '#000000' }}>{globalName || '—'}</div>
                <div style={{ fontSize: px(11, k), color: '#000000', marginTop: '2px' }}>{state.project.date} · Page {total} of {total}</div>
              </div>
            </div>
            {gn && ex.generalNotes.placement !== 'every' && (
              <div style={{ paddingTop: px(10, k), fontSize: px(11, k), color: '#000000', lineHeight: 1.45 }}>
                <p style={label}>{gn.title}</p>
                <NoteBody body={gn.body} k={k} />
              </div>
            )}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly', padding: `${px(12, k)} 0` }}>
              {Array.from({ length: lineCount }, (_, i) => <div key={i} style={{ borderBottom: '0.5px solid #cbd5e1' }} />)}
            </div>
            <div style={{ display: 'flex', gap: px(36, k), paddingTop: px(12, k) }}>
              {['Reviewed by', 'Signature', 'Date'].map(l => (
                <div key={l} style={{ flex: 1 }}>
                  <div style={{ borderBottom: '0.75px solid #0f2b46', height: px(36, k), marginBottom: px(5, k) }} />
                  <p style={label}>{l}</p>
                </div>
              ))}
            </div>
          </>
        ), { flexDirection: 'column', padding: '12mm 14mm' });
      })()}
    </div>
  );
}

function PackageSheet({ state }: { state: AppState }) {
  const drawings = mergedDrawings(state);
  const drawingsWithFiles = drawings.filter(d => d.driveFileId || d.fileUrl);
  const tb = state.titleBlock;
  const cp = state.coverPage;
  const tx = state.transmittal;
  const navy = '#1e3a5f';
  const companyName = tb.companyName || 'wXp';
  const projectName = state.project.name || 'Untitled Project';

  return (
    <div>
      {/* ── PAGE 1: Cover + Transmittal side-by-side on landscape A3 ── */}
      <div className="grid grid-cols-2 gap-6" style={{ minHeight: '277mm' }}>
        {/* LEFT: Cover Page Content */}
        <div className="flex flex-col">
          {/* Company Header */}
          <div className="text-center mb-3 mt-2">
            {cp.logoUrl && (
              <img src={cp.logoUrl} alt="Company Logo" className="h-10 mx-auto mb-2 object-contain" />
            )}
            <h1 className="text-xl font-bold text-black mb-0.5">{cp.companyName || 'wXp'}</h1>
            <p className="text-xs text-black">Drafting · Quantity Surveying · Estimating · Project Management</p>
          </div>

          {/* 3D Render Image */}
          {cp.renderImageUrl && (
            <div className="mb-3 rounded-lg overflow-hidden border border-gray-200">
              <img src={cp.renderImageUrl} alt="3D Render" className="w-full object-contain" style={{ maxHeight: '140px' }} />
            </div>
          )}

          {/* Project Description */}
          {cp.projectDescription && (
            <div className="mb-3">
              <h3 className="text-xs font-bold mb-1 p-1.5 rounded" style={{ backgroundColor: navy, color: 'white' }}>Project Description</h3>
              <p className="text-xs text-black leading-relaxed whitespace-pre-wrap">{cp.projectDescription}</p>
            </div>
          )}

          {/* Project Details */}
          <div className="mb-3">
            <h3 className="text-xs font-bold mb-1.5 p-1.5 rounded" style={{ backgroundColor: navy, color: 'white' }}>Project Details</h3>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <DetailRow label="Project" value={state.project.name} />
              <DetailRow label="Client" value={state.project.client} />
              <DetailRow label="Contractor" value={state.project.contractor} />
              <DetailRow label="Location" value={state.project.location} />
              <DetailRow label="Date" value={state.project.date} />
              <DetailRow label="Reference" value={state.project.referenceNo} />
              <DetailRow label="Floor Area" value={`${(state.dimensions.length * state.dimensions.width).toFixed(2)} m²`} />
              <DetailRow label="Dimensions" value={`${state.dimensions.length}m × ${state.dimensions.width}m × ${state.dimensions.height}m`} />
            </div>
          </div>

          {/* Contact Info */}
          {(cp.contactPhone || cp.contactEmail || cp.contactAddress) && (
            <div className="mb-3 p-2 bg-gray-50 rounded border border-gray-200">
              <h4 className="text-[10px] font-bold text-black mb-1">Contact</h4>
              <div className="text-[10px] text-black space-y-0.5">
                {cp.contactPhone && <p>Phone: <strong>{cp.contactPhone}</strong></p>}
                {cp.contactEmail && <p>Email: <strong>{cp.contactEmail}</strong></p>}
                {cp.contactAddress && <p>Address: <strong>{cp.contactAddress}</strong></p>}
              </div>
            </div>
          )}

          {/* Signatures */}
          <div className="mt-auto grid grid-cols-2 gap-4">
            <div>
              <div className="border-b border-gray-400 mb-0.5 h-5"></div>
              <p className="text-[10px] text-black">Prepared by</p>
            </div>
            <div>
              <div className="border-b border-gray-400 mb-0.5 h-5"></div>
              <p className="text-[10px] text-black">Date</p>
            </div>
          </div>
        </div>

        {/* RIGHT: Transmittal Content */}
        <div className="flex flex-col border-l border-gray-300 pl-6">
          <div className="text-center mb-3">
            <h1 className="text-lg font-extrabold tracking-widest uppercase" style={{ color: navy, borderBottom: `3px solid ${navy}`, paddingBottom: '4px', marginBottom: '4px' }}>
              Document Transmittal
            </h1>
            <p className="text-[10px] text-black">{companyName}</p>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mb-3 border border-gray-300 rounded p-2 text-xs">
            <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[50px]">To:</span><span className="font-semibold">{tx.to || '—'}</span></div>
            <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[50px]">From:</span><span className="font-semibold">{tx.from || '—'}</span></div>
            <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[50px]">Date:</span><span className="font-semibold">{tx.date || '—'}</span></div>
            <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[50px]">Ref:</span><span className="font-semibold">{tx.projectRef || '—'}</span></div>
            <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[50px]">Project:</span><span className="font-semibold">{projectName}</span></div>
            <div className="flex gap-1.5">
              <span className="font-bold text-black text-[10px] uppercase min-w-[50px]">Purpose:</span>
              <span className="inline-block px-2 py-0.5 border-2 font-extrabold text-[10px] rounded uppercase" style={{ borderColor: navy, color: navy }}>{tx.purpose}</span>
            </div>
          </div>

          <table className="w-full text-[10px] border-collapse print-table mb-3">
            <thead>
              <tr style={{ backgroundColor: navy, color: 'white' }}>
                <th className="text-left p-1.5 font-medium">#</th>
                <th className="text-left p-1.5 font-medium">Drawing No.</th>
                <th className="text-left p-1.5 font-medium">Title</th>
                <th className="text-center p-1.5 font-medium">Rev</th>
                <th className="text-left p-1.5 font-medium">Date</th>
                <th className="text-left p-1.5 font-medium">Size</th>
                <th className="text-left p-1.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {drawings.map((d, i) => (
                <tr key={d.id} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
                  <td className="p-1.5 text-black">{i + 1}</td>
                  <td className="p-1.5 font-mono font-bold" style={{ color: navy }}>{d.number}</td>
                  <td className="p-1.5">{d.title || 'Untitled'}</td>
                  <td className="p-1.5 text-center font-mono">{d.revision}</td>
                  <td className="p-1.5">{d.date}</td>
                  <td className="p-1.5">{d.paperSize || state.paperSize}</td>
                  <td className="p-1.5">{d.status}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {tx.notes && (
            <div className="mb-3 border border-gray-300 rounded p-2">
              <h4 className="text-[10px] font-bold text-black mb-1 uppercase">Notes / Instructions</h4>
              <p className="text-xs text-black whitespace-pre-wrap">{tx.notes}</p>
            </div>
          )}

          <div className="mt-auto grid grid-cols-2 gap-6">
            <div>
              <div className="text-[10px] font-bold text-black uppercase mb-1">Issued By</div>
              <div className="mt-6 border-b border-gray-400" />
              <div className="mt-1 text-[9px] text-black">Name: {tx.from || '________________'}</div>
              <div className="text-[9px] text-black">Signature: ________________</div>
              <div className="text-[9px] text-black">Date: {tx.date || '________________'}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold text-black uppercase mb-1">Received By</div>
              <div className="mt-6 border-b border-gray-400" />
              <div className="mt-1 text-[9px] text-black">Name: {tx.to || '________________'}</div>
              <div className="text-[9px] text-black">Signature: ________________</div>
              <div className="text-[9px] text-black">Date: ________________</div>
            </div>
          </div>

          <div className="mt-3 text-center text-[9px] text-black border-t border-gray-200 pt-2">
            {companyName} · {projectName} · Ref: {tx.projectRef || '—'}
          </div>
        </div>
      </div>

      {/* ── PAGES 2+: Each drawing on its own sheet ── */}
      {drawingsWithFiles.map((d, idx) => (
        <div key={d.id} className="page-break-before">
          <div className="border border-gray-300 rounded-lg overflow-hidden">
            <div className="w-full bg-gray-50 flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-primary font-bold text-lg">{d.number}</span>
              </div>
              <div className="text-sm font-semibold text-black">{d.title || 'Untitled Drawing'}</div>
              <div className="text-xs text-black">
                {d.driveFileId ? 'Stored in the wXp folder — use Download PDF for full-quality output' : 'Preview available in Drawing Register'}
              </div>
              <div className="text-[10px] text-black font-mono">Rev {d.revision} · {d.status} · {d.scale || 'NTS'}</div>
            </div>
            <TitleBlockBar
              titleBlock={tb}
              drawing={d}
              project={state.project}
              sheetOf={`${String(idx + 1).padStart(2, '0')}/${String(drawingsWithFiles.length).padStart(2, '0')}`}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <span className="text-black font-medium w-32 shrink-0">{label}:</span>
      <span className="text-black font-semibold">{value || '—'}</span>
    </div>
  );
}

function TransmittalSheet({ state, docs }: { state: AppState; docs?: string[] }) {
  const tx = state.transmittal;
  const drawings = mergedDrawings(state);
  const companyName = state.titleBlock.companyName || 'wXp';
  const projectName = state.project.name || 'Untitled Project';
  const navy = '#1e3a5f';

  return (
    <div>
      <div className="text-center mb-4">
        <h1 className="text-xl font-extrabold tracking-widest uppercase" style={{ color: navy, borderBottom: `3px solid ${navy}`, paddingBottom: '6px', marginBottom: '4px' }}>
          Document Transmittal
        </h1>
        <p className="text-[10px] text-black">{companyName}</p>
      </div>

      <div className="grid grid-cols-2 gap-x-5 gap-y-2 mb-4 border border-gray-300 rounded p-3 text-xs">
        <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[60px]">To:</span><span className="font-semibold">{tx.to || '—'}</span></div>
        <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[60px]">From:</span><span className="font-semibold">{tx.from || '—'}</span></div>
        <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[60px]">Date:</span><span className="font-semibold">{tx.date || '—'}</span></div>
        <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[60px]">Ref:</span><span className="font-semibold">{tx.projectRef || '—'}</span></div>
        <div className="flex gap-1.5"><span className="font-bold text-black text-[10px] uppercase min-w-[60px]">Project:</span><span className="font-semibold">{projectName}</span></div>
        <div className="flex gap-1.5">
          <span className="font-bold text-black text-[10px] uppercase min-w-[60px]">Purpose:</span>
          <span className="inline-block px-2 py-0.5 border-2 font-extrabold text-[10px] rounded uppercase" style={{ borderColor: navy, color: navy }}>{tx.purpose}</span>
        </div>
      </div>

      {docs && docs.length > 0 && (
        <table className="w-full text-[10px] border-collapse print-table mb-3">
          <thead>
            <tr style={{ backgroundColor: navy, color: 'white' }}>
              <th className="text-left p-1.5 font-medium" style={{ width: '30px' }}>#</th>
              <th className="text-left p-1.5 font-medium">Documents in this package</th>
              <th className="text-left p-1.5 font-medium">Copies</th>
            </tr>
          </thead>
          <tbody>
            {docs.map((d, i) => (
              <tr key={d} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
                <td className="p-1.5 text-black">{i + 1}</td>
                <td className="p-1.5 font-semibold">{d}</td>
                <td className="p-1.5">1 (PDF)</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <table className="w-full text-[10px] border-collapse print-table mb-3">
        <thead>
          <tr style={{ backgroundColor: navy, color: 'white' }}>
            <th className="text-left p-1.5 font-medium">#</th>
            <th className="text-left p-1.5 font-medium">Drawing No.</th>
            <th className="text-left p-1.5 font-medium">Title</th>
            <th className="text-center p-1.5 font-medium">Rev</th>
            <th className="text-left p-1.5 font-medium">Date</th>
            <th className="text-left p-1.5 font-medium">Size</th>
            <th className="text-left p-1.5 font-medium">Status</th>
          </tr>
        </thead>
        <tbody>
          {drawings.map((d, i) => (
            <tr key={d.id} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
              <td className="p-1.5 text-black">{i + 1}</td>
              <td className="p-1.5 font-mono font-bold" style={{ color: navy }}>{d.number}</td>
              <td className="p-1.5">{d.title || 'Untitled'}</td>
              <td className="p-1.5 text-center font-mono">{d.revision}</td>
              <td className="p-1.5">{d.date}</td>
              <td className="p-1.5">{d.paperSize || state.paperSize}</td>
              <td className="p-1.5">{d.status}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {tx.notes && (
        <div className="mb-3 border border-gray-300 rounded p-2">
          <h4 className="text-[10px] font-bold text-black mb-1 uppercase">Notes / Instructions</h4>
          <p className="text-xs text-black whitespace-pre-wrap">{tx.notes}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-8 mt-6">
        <div>
          <div className="text-[10px] font-bold text-black uppercase mb-1">Issued By</div>
          <div className="mt-8 border-b border-gray-400" />
          <div className="mt-1 text-[9px] text-black">Name: {tx.from || '________________'}</div>
          <div className="text-[9px] text-black">Signature: ________________</div>
          <div className="text-[9px] text-black">Date: {tx.date || '________________'}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold text-black uppercase mb-1">Received By</div>
          <div className="mt-8 border-b border-gray-400" />
          <div className="mt-1 text-[9px] text-black">Name: {tx.to || '________________'}</div>
          <div className="text-[9px] text-black">Signature: ________________</div>
          <div className="text-[9px] text-black">Date: ________________</div>
        </div>
      </div>

      <div className="mt-6 text-center text-[9px] text-black border-t border-gray-200 pt-2">
        {companyName} · {projectName} · Transmittal Reference: {tx.projectRef || '—'}
      </div>
    </div>
  );
}

function DrawingRegisterSheet({ state }: { state: AppState }) {
  const drawings = mergedDrawings(state);
  const inv = state.invoice;
  const tb = state.titleBlock;

  return (
    <div>
      <h2 className="text-lg font-bold mb-1 text-center text-black uppercase tracking-wider">Document Transmittal</h2>
      <p className="text-center text-[10px] text-black mb-3">Drawing Register & Issue Record</p>

      <div className="grid grid-cols-2 gap-x-6 gap-y-1 mb-3 text-[10px]">
        <div><span className="text-black">Project:</span> <strong>{state.project.name || '—'}</strong></div>
        <div><span className="text-black">Reference:</span> <strong>{state.project.referenceNo || '—'}</strong></div>
        <div><span className="text-black">Client:</span> <strong>{state.project.client || '—'}</strong></div>
        <div><span className="text-black">Date:</span> <strong>{state.project.date || '—'}</strong></div>
        <div><span className="text-black">Location:</span> <strong>{state.project.location || '—'}</strong></div>
        <div><span className="text-black">Contractor:</span> <strong>{state.project.contractor || '—'}</strong></div>
        <div><span className="text-black">Issued by:</span> <strong>{inv.companyName || 'wXp'}</strong></div>
      </div>

      <table className="w-full text-[10px] border-collapse print-table">
        <thead>
          <tr style={{ backgroundColor: '#1e3a5f', color: 'white' }}>
            <th className="text-left p-1.5 font-medium w-14">No.</th>
            <th className="text-left p-1.5 font-medium">Drawing Title</th>
            <th className="text-center p-1.5 font-medium w-12">Rev</th>
            <th className="text-left p-1.5 font-medium w-16">Scale</th>
            <th className="text-left p-1.5 font-medium w-20">Date</th>
            <th className="text-left p-1.5 font-medium w-24">Status</th>
            <th className="text-center p-1.5 font-medium w-14">Copies</th>
          </tr>
        </thead>
        <tbody>
          {drawings.length > 0 ? drawings.map((d, i) => (
            <tr key={d.id} className={`print-row ${i % 2 === 0 ? 'bg-gray-50' : ''}`}>
              <td className="p-1.5 font-mono font-medium">{d.number}</td>
              <td className="p-1.5">{d.title}</td>
              <td className="p-1.5 text-center font-mono">{d.revision}</td>
              <td className="p-1.5 font-mono">{d.scale || '—'}</td>
              <td className="p-1.5">{d.date}</td>
              <td className="p-1.5">{d.status}</td>
              <td className="p-1.5 text-center">
                <div className="w-5 h-5 border border-gray-300 rounded mx-auto"></div>
              </td>
            </tr>
          )) : (
            <tr>
              <td colSpan={7} className="p-4 text-center text-black">No drawings registered</td>
            </tr>
          )}
          {/* Empty rows for hand-writing */}
          {[...Array(Math.max(0, 2 - drawings.length))].map((_, i) => (
            <tr key={`empty-${i}`} className="print-row">
              <td className="p-1.5 h-6 border-b border-gray-200"></td>
              <td className="p-1.5 h-6 border-b border-gray-200"></td>
              <td className="p-1.5 h-6 border-b border-gray-200"></td>
              <td className="p-1.5 h-6 border-b border-gray-200"></td>
              <td className="p-1.5 h-6 border-b border-gray-200"></td>
              <td className="p-1.5 h-6 border-b border-gray-200"></td>
              <td className="p-1.5 h-6 border-b border-gray-200"></td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Transmittal notes */}
      <div className="mt-3 border border-gray-200 rounded p-2">
        <h4 className="text-[10px] font-bold text-black mb-1">Purpose of Issue</h4>
        <div className="grid grid-cols-3 gap-1.5 text-[10px] text-black">
          {['For Construction', 'For Approval', 'For Information', 'For Review', 'As Built', 'Preliminary'].map(purpose => (
            <label key={purpose} className="flex items-center gap-1">
              <div className="w-3 h-3 border border-gray-400 rounded-sm"></div>
              {purpose}
            </label>
          ))}
        </div>
      </div>

      <div className="mt-2 border border-gray-200 rounded p-2">
        <h4 className="text-[10px] font-bold text-black mb-0.5">Notes / Instructions</h4>
        <div className="h-8 border-b border-dashed border-gray-300 mt-1"></div>
        <div className="h-8 border-b border-dashed border-gray-300"></div>
      </div>

      {/* Uploaded Drawings with Title Blocks — each on their own page */}
      {drawings.some(d => d.driveFileId || d.fileUrl) && (
        <div className="mt-4">
          <h3 className="text-xs font-bold mb-2 p-1.5 rounded no-print" style={{ backgroundColor: '#1e3a5f', color: 'white' }}>
            Drawing Sheets — Use "Download PDF" button for full-quality output with title blocks
          </h3>
          {drawings.filter(d => d.driveFileId || d.fileUrl).map((d, idx) => (
            <div key={d.id} className="mb-4 page-break-before">
              {/* Drawing content — placeholder since files are in the wXp folder */}
              <div className="border border-gray-300 rounded-lg overflow-hidden">
                <div className="w-full bg-gray-50 flex flex-col items-center justify-center py-16 gap-3">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                    <span className="text-primary font-bold text-lg">{d.number}</span>
                  </div>
                  <div className="text-sm font-semibold text-black">{d.title || 'Untitled Drawing'}</div>
                  <div className="text-xs text-black">
                    {d.driveFileId ? 'Stored in the wXp folder — use Download PDF for full-quality output' : 'Preview available in Drawing Register'}
                  </div>
                  <div className="text-[10px] text-black font-mono">Rev {d.revision} · {d.status} · {d.scale || 'NTS'}</div>
                </div>
                {/* Title Block at bottom */}
                <TitleBlockBar titleBlock={tb} drawing={d} project={state.project} sheetOf={`${String(idx + 1).padStart(2, '0')}/${String(drawings.filter(x => x.driveFileId || x.fileUrl).length).padStart(2, '0')}`} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Signatures */}
      <div className="mt-4 grid grid-cols-2 gap-4">
        <div>
          <div className="border-b border-gray-400 mb-0.5 h-5"></div>
          <p className="text-[10px] text-black">Issued by (Signature)</p>
        </div>
        <div>
          <div className="border-b border-gray-400 mb-0.5 h-5"></div>
          <p className="text-[10px] text-black">Received by (Signature)</p>
        </div>
        <div>
          <div className="border-b border-gray-400 mb-0.5 h-5"></div>
          <p className="text-[10px] text-black">Name & Date</p>
        </div>
        <div>
          <div className="border-b border-gray-400 mb-0.5 h-5"></div>
          <p className="text-[10px] text-black">Name & Date</p>
        </div>
      </div>
    </div>
  );
}

/** Professional title block — clean hierarchy, proper sizing */
function TitleBlockBar({ titleBlock, drawing, project, sheetOf }: {
  titleBlock: TitleBlockData;
  drawing: DrawingEntry;
  project: AppState['project'];
  sheetOf?: string;
}) {
  const navy = '#0f2b46';
  const gold = '#c9a84c';
  const warmBg = '#f8f7f5';

  return (
    <div style={{ border: `1.5px solid ${navy}`, background: '#fff', fontSize: '9px', lineHeight: 1.35 }}>
      {/* Top header row — company branding */}
      <div style={{ display: 'flex', background: navy, color: '#fff', alignItems: 'center', padding: '4px 8px', gap: '8px' }}>
        {titleBlock.companyLogoUrl && (
          <img src={titleBlock.companyLogoUrl} alt="" style={{ height: '14px', objectFit: 'contain' }} />
        )}
        <span style={{ fontWeight: 800, fontSize: '12px', letterSpacing: '0.5px' }}>{titleBlock.companyName || 'wXp'}</span>
        <span style={{ fontSize: '8px', opacity: 0.6, marginLeft: '4px' }}>Drafting / QS / Estimating / PM</span>
        <span style={{ marginLeft: 'auto', fontSize: '8px', opacity: 0.7 }}>Sheet {sheetOf || titleBlock.sheetNo || '—'}</span>
      </div>

      {/* Main grid: Project Info | Drawing Info | Personnel + Issue | Job Info */}
      <div style={{ display: 'grid', gridTemplateColumns: '38% 24% 14% 24%' }}>

        {/* ── COL 1: Project + Client ── */}
        <div style={{ borderRight: `1px solid ${navy}` }}>
          <div style={{ borderBottom: `1px solid #ccc`, padding: '4px 8px', background: warmBg }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Project</div>
            <div style={{ fontWeight: 700, fontSize: '11px', color: navy, lineHeight: 1.3 }}>{titleBlock.projectName || project.name || '—'}</div>
          </div>
          <div style={{ borderBottom: `1px solid #ccc`, padding: '4px 8px' }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Client</div>
            <div style={{ fontWeight: 600, fontSize: '10px', color: navy }}>{titleBlock.client || project.client || '—'}</div>
          </div>
          <div style={{ padding: '3px 8px', display: 'flex', gap: '16px' }}>
            <span><span style={{ fontSize: '7px', color: '#000000' }}>Scale: </span><span style={{ fontWeight: 600, fontSize: '9px' }}>{drawing.scale || titleBlock.scale || '—'}</span></span>
            <span><span style={{ fontSize: '7px', color: '#000000' }}>Date: </span><span style={{ fontWeight: 600, fontSize: '9px' }}>{drawing.date || titleBlock.date || '—'}</span></span>
          </div>
        </div>

        {/* ── COL 2: Drawing Title ── */}
        <div style={{ borderRight: `1px solid ${navy}`, display: 'flex', flexDirection: 'column' }}>
          <div style={{ borderBottom: `1px solid #ccc`, padding: '4px 8px', background: warmBg, flex: 1 }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Drawing Title</div>
            <div style={{ fontWeight: 700, fontSize: '10px', color: navy, marginTop: '2px' }}>{drawing.title || titleBlock.drawingTitle || '—'}</div>
          </div>
          <div style={{ padding: '3px 8px', display: 'flex', gap: '12px' }}>
            <span><span style={{ fontSize: '7px', color: '#000000' }}>Dwg No: </span><span style={{ fontWeight: 700, fontSize: '10px', color: navy }}>{drawing.number}</span></span>
            <span><span style={{ fontSize: '7px', color: '#000000' }}>Rev: </span><span style={{ fontWeight: 600, fontSize: '9px' }}>{drawing.revision || titleBlock.issue || 'A'}</span></span>
          </div>
        </div>

        {/* ── COL 3: Personnel ── */}
        <div style={{ borderRight: `1px solid ${navy}` }}>
          <div style={{ borderBottom: `1px solid #ccc`, padding: '3px 6px', background: warmBg }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase' }}>Designed</div>
            <div style={{ fontWeight: 700, fontSize: '9px', color: navy }}>{titleBlock.designedBy || '—'}</div>
          </div>
          <div style={{ borderBottom: `1px solid #ccc`, padding: '3px 6px' }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase' }}>Drawn</div>
            <div style={{ fontWeight: 700, fontSize: '9px', color: navy }}>{titleBlock.drawnBy || '—'}</div>
          </div>
          <div style={{ padding: '3px 6px', background: warmBg }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase' }}>Checked</div>
            <div style={{ fontWeight: 700, fontSize: '9px', color: navy }}>{titleBlock.checkedBy || '—'}</div>
          </div>
        </div>

        {/* ── COL 4: Job Info + Issue/Status ── */}
        <div>
          <div style={{ borderBottom: `1px solid #ccc`, padding: '3px 8px', background: warmBg }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase' }}>Job No.</div>
            <div style={{ fontWeight: 700, fontSize: '10px', color: navy }}>{titleBlock.jobNo || '—'}</div>
          </div>
          <div style={{ borderBottom: `1px solid #ccc`, padding: '3px 8px' }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase' }}>Issue / Amendment</div>
            <div style={{ fontWeight: 600, fontSize: '9px' }}>{titleBlock.issue || drawing.revision || 'A'} — {drawing.status === 'For Construction' ? 'FOR CONST.' : drawing.status?.toUpperCase() || ''}</div>
          </div>
          <div style={{ padding: '3px 8px', background: warmBg }}>
            <div style={{ fontSize: '7px', color: '#000000', textTransform: 'uppercase' }}>Status</div>
            <div style={{ fontWeight: 700, fontSize: '9px', color: drawing.status === 'For Construction' ? '#166534' : drawing.status === 'Final' ? '#1e40af' : navy }}>{drawing.status || '—'}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ========== Photo ID Sheet — 3×3 passport photos on A4 ========== */
function PhotoIdSheet({ state }: { state: AppState }) {
  const { photos, slots } = state.photoId;
  // Standard passport: 35mm × 45mm, 3 cols × 3 rows on A4 (210×297mm)
  const photoW = '35mm';
  const photoH = '45mm';
  const gap = '8mm';

  return (
    <div style={{
      width: '210mm', minHeight: '297mm', background: '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Montserrat', sans-serif",
      boxSizing: 'border-box', padding: '15mm',
    }}>
      <div style={{
        display: 'grid', gridTemplateColumns: `repeat(3, ${photoW})`,
        gridTemplateRows: `repeat(3, ${photoH})`,
        gap,
      }}>
        {slots.map((photoIdx, i) => {
          const url = photoIdx !== null ? photos[photoIdx] : null;
          return (
            <div key={i} style={{
              width: photoW, height: photoH,
              border: url ? '0.5px solid #ddd' : '0.5px dashed #ccc',
              background: url ? '#fff' : '#fafafa',
              overflow: 'hidden',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {url ? (
                <img src={url} alt={`Photo ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span style={{ fontSize: '8px', color: '#ccc' }}>{i + 1}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** v3.68 Final Package — one document's printable body at 100% (used for preview + PDF). */
export type PackageDocKey = 'cover' | 'transmittal' | 'summary' | 'full' | 'timber' | 'materials' | 'invoice' | 'drawings' | '3dDraft';
export function PackageDocBody({ state, doc, docs }: { state: AppState; doc: PackageDocKey; docs?: string[] }) {
  const paper = state.paperSize || 'A4';
  if (doc === 'cover') return <CoverSheet state={state} paperSize={paper} />;
  if (doc === 'transmittal') return <div style={{ width: paper === 'A3' ? '420mm' : '297mm', minHeight: paper === 'A3' ? '297mm' : '210mm', background: '#fff', padding: paper === 'A3' ? '14mm' : '10mm', boxSizing: 'border-box' }}><TransmittalSheet state={state} docs={docs} /></div>;
  if (doc === 'invoice') return <InvoiceSheet state={state} />;
  if (doc === 'drawings') return <DrawingsPreviewPages state={state} plain />;
  if (doc === '3dDraft') return <DraftSketchPreviewPages state={state} paperSize={paper} />;
  return (
    <div style={{ fontFamily: "'Montserrat', 'Helvetica Neue', sans-serif", color: '#000000', fontSize: '11px', lineHeight: 1.5, width: '210mm', minHeight: '297mm', background: '#fff', boxSizing: 'border-box' }}>
      <div style={{ padding: '24px 30px 16px 56px' }}>
        <PrintHeader state={state} showBranding={false} />
        {doc === 'summary' && <SummarySheet state={state} />}
        {doc === 'full' && <FullEstimateSheet state={state} />}
        {doc === 'materials' && <MaterialsListSheet state={state} />}
        {doc === 'timber' && <TimberScheduleSheet state={state} />}
        <PrintFooter />
      </div>
    </div>
  );
}

export { InvoiceSheet, DrawingsPreviewPages };
