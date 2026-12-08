import { kv } from '@/platform/kv';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Plus, Send, Upload, Loader2, CloudUpload, CheckCircle2, FileSearch, Download, Layers, RefreshCw, Move, Pencil, MoreVertical, Trash2, ExternalLink, LayoutGrid, List, Settings2, FileText, Printer, FileImage, PanelsTopLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useUpload } from '@/platform/upload';
import { uploadDrawingToDrive, generateDrawingPdf, generateThumbnail, getDrawingImage } from '@/platform/api';
import { toast } from 'sonner';
import { DrawingEntry, PrintSheet, TitleBlockData, PaperSize, ProjectDetails, AppState, DrawingSettings, defaultDrawingSettings } from '../types';
import { withDriveRetry, isDriveAuthError, handleNotPublished } from '../lib/driveGuard';
import { buildDrawingPdfInput, downloadBase64Pdf, hasDrawingFile, drawingImageSrc, resolveDrawingLayout, sheetLabel } from '../lib/drawingSheet';
import DrawingPreviewDialog from './DrawingPreviewDialog';
import DrawingPdfViewer from './DrawingPdfViewer';
import TransmittalForm from './TransmittalForm';
import DrawingSheet from './DrawingSheet';
import DrawingDetailsForm, { statusBadgeClass } from './DrawingDetailsForm';
import DrawingPackageSettings from './DrawingPackageSettings';
import DrawingEditAllView from './DrawingEditAllView';
import LinkDrawingsDialog from './LinkDrawingsDialog';
import { storeDrawingFile, isLocalDrawingId } from '@/platform/drawingFiles';
import { CloudDownload, GripVertical, ChevronsUp, ChevronsDown, ArrowUp, ArrowDown } from 'lucide-react';
import { DndContext, closestCenter, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, arrayMove, rectSortingStrategy, verticalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface DrawingRegisterProps {
  drawings: DrawingEntry[];
  projectName: string;
  onChange: (drawings: DrawingEntry[]) => void;
  onPrintSheet: (s: PrintSheet) => void;
  titleBlock: TitleBlockData;
  paperSize: PaperSize;
  project: ProjectDetails;
  state: AppState;
  onStateChange: (p: Partial<AppState>) => void;
}

const nextNumber = (n: number) => (n < 10 ? `A0${n}` : `A${n}`);
/** Auto number for a new sheet that skips numbers already used (e.g. by 3D sheets). */
function freeNumber(list: DrawingEntry[], n: number) {
  const used = new Set(list.map(d => d.number.toUpperCase()));
  while (used.has(nextNumber(n))) n++;
  return nextNumber(n);
}
/** Auto numbers (A01, A02…) follow the sheet order; custom numbers are left as typed. */
const AUTO_NO = /^A\d{2,}$/;
function renumber(list: DrawingEntry[]): DrawingEntry[] {
  return list.map((d, i) => (AUTO_NO.test(d.number) && d.number !== nextNumber(i + 1) ? { ...d, number: nextNumber(i + 1) } : d));
}
type MoveTo = 'first' | 'up' | 'down' | 'last';
const today = () => new Date().toISOString().slice(0, 10);

export default function DrawingRegister({ drawings, onChange, onPrintSheet, projectName, titleBlock, paperSize, project, state, onStateChange }: DrawingRegisterProps) {
  const settings: DrawingSettings = state.drawingSettings || defaultDrawingSettings();
  const [view, setView] = useState<'cards' | 'list'>(() => (kv.getItem('wxp_dwg_view') as 'cards' | 'list') || 'cards');
  const [adjustId, setAdjustId] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [showEditAll, setShowEditAll] = useState(false);
  const [showTransmittal, setShowTransmittal] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [pdfBusy, setPdfBusy] = useState<string | null>(null); // drawing id, 'all', or null
  const [pdfViewer, setPdfViewer] = useState<{ base64: string; drawing: DrawingEntry } | null>(null);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [previewCache, setPreviewCache] = useState<Record<string, string>>({});
  const [showDriveLoad, setShowDriveLoad] = useState(false);
  const bulkRef = useRef<HTMLInputElement>(null);
  const { upload } = useUpload();

  // Latest drawings for async callbacks (Drive uploads finish after other edits)
  const latest = useRef(drawings);
  latest.current = drawings;
  const updateDrawing = useCallback((id: string, patch: Partial<DrawingEntry>) => {
    const next = latest.current.map(d => (d.id === id ? { ...d, ...patch } : d));
    latest.current = next;
    onChange(next);
  }, [onChange]);

  useEffect(() => { kv.setItem('wxp_dwg_view', view); }, [view]);
  // Quick search → open a drawing in the Adjust editor
  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const d = latest.current.find(x => x.id === id);
      if (!d) return;
      if (hasDrawingFile(d)) setAdjustId(id); else setDetailsId(id);
    };
    window.addEventListener('wxp:open-drawing', h);
    return () => window.removeEventListener('wxp:open-drawing', h);
  }, []);

  const imageFor = (d: DrawingEntry) => previewCache[d.id] || drawingImageSrc(d);
  const withFiles = drawings.filter(hasDrawingFile);
  const sheetOf = (d: DrawingEntry) => {
    const i = withFiles.findIndex(x => x.id === d.id);
    return i >= 0 ? sheetLabel(i, withFiles.length) : '—';
  };
  const company = { address: state.coverPage.contactAddress, email: state.coverPage.contactEmail, phone: state.coverPage.contactPhone, logoUrl: state.coverPage.logoUrl };

  /* ── Drive ─────────────────────────────── */
  const autoTried = useRef<Set<string>>(new Set());
  const handleRefresh = async (d: DrawingEntry, quiet = false) => {
    if (!d.driveFileId) return;
    setRefreshingId(d.id);
    try {
      const r = await withDriveRetry(() => getDrawingImage({ driveFileId: d.driveFileId! }));
      if (r.success && r.base64) {
        // Memory only — embedding base64 in the project would bloat backups
        setPreviewCache(prev => ({ ...prev, [d.id]: `data:${r.mimeType};base64,${r.base64}` }));
        if (!quiet) toast.success('Drawing preview refreshed');
      } else if (!quiet) {
        toast.warning('Drive has no preview for this file yet — try again in a minute.');
      }
    } catch (err: any) {
      if (quiet) return;
      if (handleNotPublished('Refresh preview', err, 'restore')) return;
      if (isDriveAuthError(err)) toast.warning("the wXp folder isn't available right now — try again in a minute.");
      else toast.error(`Refresh failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setRefreshingId(null);
    }
  };
  const autoRefresh = (d: DrawingEntry) => {
    if (!d.driveFileId || autoTried.current.has(d.id)) return;
    autoTried.current.add(d.id);
    handleRefresh(d, true);
  };

  const sendToDrive = async (id: string, url: string, file: File, number: string, title: string) => {
    const fileType = file.type.startsWith('image/') ? 'image' : 'pdf';
    const result = await withDriveRetry(() => uploadDrawingToDrive({
      fileUrl: url,
      fileName: `${number || 'DWG'} - ${title || file.name}${fileType === 'pdf' ? '.pdf' : ''}`,
      projectName: projectName || 'Untitled Project',
      mimeType: file.type,
    }));
    if (!result.success) return;
    const patch: Partial<DrawingEntry> = { driveFileId: result.driveFileId };
    if (result.thumbnailUrl) patch.thumbnailUrl = result.thumbnailUrl;
    else {
      try {
        const t = await withDriveRetry(() => generateThumbnail({ driveFileId: result.driveFileId }));
        if (t.success) patch.thumbnailUrl = t.thumbnailUrl;
      } catch { /* best-effort */ }
    }
    updateDrawing(id, patch);
  };

  const uploadFile = async (d: DrawingEntry, file: File) => {
    if (d.sourceSketchId) { toast.info('This sheet uses its 3D Draft image — replace the image in the 3D Draft tab.'); return; }
    try {
      const { url } = await upload(file);
      const fileType: DrawingEntry['fileType'] = file.type.startsWith('image/') ? 'image' : 'pdf';
      updateDrawing(d.id, { fileUrl: url, fileType, driveFileId: undefined, thumbnailUrl: undefined, previewPosition: undefined });
      setPreviewCache(prev => { const n = { ...prev }; delete n[d.id]; return n; });
      await sendToDrive(d.id, url, file, d.number, d.title);
      toast.success('Saved — ready to adjust');
    } catch (err: any) {
      if (isDriveAuthError(err)) toast.warning("File saved, but the wXp folder isn't available — replace it again later to sync.");
      else toast.error(`Upload failed: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleBulkFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files).filter(f => f.type.startsWith('image/') || f.type === 'application/pdf');
    if (arr.length === 0) { toast.error('Only images or PDFs can be uploaded'); return; }
    setBulkUploading(true);
    const added: DrawingEntry[] = [];
    const pending: { entry: DrawingEntry; url: string; file: File }[] = [];
    for (let i = 0; i < arr.length; i++) {
      const file = arr[i];
      const entry: DrawingEntry = {
        id: `dwg_${Date.now()}_${i}`, number: freeNumber([...drawings, ...added], drawings.length + added.length + 1),
        title: file.name.replace(/\.[^.]+$/, ''), revision: 'A', date: today(), status: 'Draft',
        fileType: file.type.startsWith('image/') ? 'image' : 'pdf',
      };
      try {
        const { url } = await upload(file);
        entry.fileUrl = url;
        pending.push({ entry, url, file });
      } catch {
        toast.error(`Failed to upload ${file.name}`);
      }
      added.push(entry);
    }
    latest.current = [...latest.current, ...added];
    onChange(latest.current);
    setBulkUploading(false);
    if (pending.length) toast.success(`Uploaded ${pending.length} drawing${pending.length > 1 ? 's' : ''} — saved on this device`);
    for (const { entry, url, file } of pending) {
      sendToDrive(entry.id, url, file, entry.number, entry.title).catch(() => { /* Drive sync is best-effort */ });
    }
  };

  const applyLinks = async (links: { id: string | null; file: File }[]) => {
    let n = 0;
    for (const l of links) {
      try {
        const s = await storeDrawingFile(l.file, l.file.name);
        let thumbnailUrl: string | undefined;
        try { thumbnailUrl = (await generateThumbnail({ driveFileId: s.driveFileId })).thumbnailUrl; } catch { /* preview still works */ }
        const patch: Partial<DrawingEntry> = { fileUrl: s.fileUrl, fileType: s.fileType, driveFileId: s.driveFileId, ...(thumbnailUrl ? { thumbnailUrl } : {}) };
        if (l.id) { updateDrawing(l.id, patch); setPreviewCache(prev => { const m = { ...prev }; delete m[l.id!]; return m; }); }
        else {
          const base = l.file.name.replace(/\.[^.]+$/, '');
          const entry: DrawingEntry = { id: `dwg_${Date.now()}_${n}`, number: freeNumber(latest.current, latest.current.length + 1), title: base, revision: 'A', date: today(), status: 'Draft', ...patch } as DrawingEntry;
          latest.current = [...latest.current, entry]; onChange(latest.current);
        }
        n++;
      } catch (err: any) { toast.error(`${l.file.name}: ${err?.message || 'could not be saved'}`); }
    }
    if (n) toast.success(`${n} drawing file${n === 1 ? '' : 's'} linked`);
  };

  const addDrawing = () => {
    const entry: DrawingEntry = { id: `dwg_${Date.now()}`, number: freeNumber(drawings, drawings.length + 1), title: '', revision: 'A', date: today(), status: 'Draft' };
    onChange([...drawings, entry]);
    setDetailsId(entry.id);
  };

  const moveDrawing = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || to >= latest.current.length) return;
    const next = renumber(arrayMove(latest.current, from, to));
    latest.current = next;
    onChange(next);
  };
  const moveBy = (id: string, where: MoveTo) => {
    const i = latest.current.findIndex(d => d.id === id);
    const last = latest.current.length - 1;
    moveDrawing(i, where === 'first' ? 0 : where === 'last' ? last : where === 'up' ? i - 1 : i + 1);
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    moveDrawing(latest.current.findIndex(d => d.id === e.active.id), latest.current.findIndex(d => d.id === e.over!.id));
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    const next = renumber(drawings.filter(d => d.id !== deleteId)); latest.current = next; onChange(next);
    if (detailsId === deleteId) setDetailsId(null);
    setDeleteId(null);
  };

  /* ── PDF ───────────────────────────────── */
  const runPdf = async (mode: 'view' | 'download', d?: DrawingEntry) => {
    const input = buildDrawingPdfInput({ ...state, drawingRegister: drawings }, d?.id);
    if (!input) { toast.error('Upload a drawing file first'); return; }
    setPdfBusy(d?.id || 'all');
    try {
      const r = await generateDrawingPdf(input);
      if (!r.success || !r.pdfBase64) throw new Error(r.message || 'No PDF returned');
      if (mode === 'view' && d) setPdfViewer({ base64: r.pdfBase64, drawing: d });
      else downloadBase64Pdf(r.pdfBase64, d ? `${d.number} - ${d.title || 'Drawing'}.pdf` : `${project.name || 'Drawings'} - Drawing Set.pdf`);
    } catch (err: any) {
      if (!handleNotPublished('Drawing PDF', err, 'backup')) toast.error(`PDF failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setPdfBusy(null);
    }
  };

  const adjustIdx = drawings.findIndex(d => d.id === adjustId);
  const adjusting = adjustIdx >= 0 ? drawings[adjustIdx] : undefined;
  const stepAdjust = (dir: 1 | -1) => {
    if (adjustIdx < 0) return;
    for (let i = adjustIdx + dir; i >= 0 && i < drawings.length; i += dir) {
      if (hasDrawingFile(drawings[i])) { setAdjustId(drawings[i].id); return; }
    }
  };
  const details = drawings.find(d => d.id === detailsId);
  const pageSettings = (zClass = 'z-50') => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" data-tour="drawings-page-settings"><Settings2 className="w-3.5 h-3.5" /> Page settings <span className="text-black font-mono">{paperSize}</span></Button>
      </PopoverTrigger>
      <PopoverContent align="end" className={`w-[340px] max-h-[75vh] overflow-y-auto p-3 ${zClass}`}>
        <DrawingPackageSettings settings={settings} onSettingsChange={p => onStateChange({ drawingSettings: { ...settings, ...p } })}
          paperSize={paperSize} onPaperSizeChange={ps => onStateChange({ paperSize: ps })}
          titleBlock={titleBlock} onTitleBlockChange={p => onStateChange({ titleBlock: { ...titleBlock, ...p } })} project={project} />
      </PopoverContent>
    </Popover>
  );
  const cardProps = (d: DrawingEntry) => ({
    drawing: d, imageSrc: imageFor(d), settings, state, company, sheetOf: sheetOf(d),
    pdfBusy: pdfBusy === d.id, refreshing: refreshingId === d.id,
    onAdjust: () => setAdjustId(d.id), onDetails: () => setDetailsId(d.id),
    onCheckPdf: () => runPdf('view', d), onDownload: () => runPdf('download', d),
    onRefresh: () => handleRefresh(d), onDelete: () => setDeleteId(d.id),
    onDropFile: (f: File) => uploadFile(d, f),
    onImageError: () => autoRefresh(d),
    index: drawings.findIndex(x => x.id === d.id), total: drawings.length,
    onMove: (w: MoveTo) => moveBy(d.id, w),
  });

  return (
    <div className="space-y-3">
      <input ref={bulkRef} type="file" accept="image/*,.pdf" multiple className="hidden" onChange={e => { if (e.target.files) handleBulkFiles(e.target.files); e.target.value = ''; }} />

      <div className="sticky top-0 z-20 -mx-3 -mt-3 px-3 pt-3 pb-2 space-y-2 bg-background/95 backdrop-blur-sm border-b border-border">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-sm font-bold text-foreground">Drawing Register</h3>
          <p className="text-[11px] text-muted-foreground">{drawings.length} drawing{drawings.length === 1 ? '' : 's'} · {withFiles.length} with files · Upload → Adjust → Title block → Print</p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => bulkRef.current?.click()} disabled={bulkUploading} data-tour="drawings-upload">
            {bulkUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Upload drawings
          </Button>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setShowDriveLoad(true)} data-tour="drawings-link"><CloudDownload className="w-3.5 h-3.5" /> Link from folder</Button>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={addDrawing}><Plus className="w-3.5 h-3.5" /> Add</Button>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setShowEditAll(true)} disabled={drawings.length === 0} data-tour="drawings-edit-all"><PanelsTopLeft className="w-3.5 h-3.5" /> Edit All</Button>
          {pageSettings()}
        </div>
      </div>

      {/* Output bar */}
      <div className="flex items-center gap-1.5 flex-wrap rounded-lg border border-border bg-card px-2 py-1.5" data-tour="drawings-output">
        <div className="inline-flex rounded-md border border-border overflow-hidden" data-tour="drawings-view">
          {([['cards', LayoutGrid, 'Cards'], ['list', List, 'List']] as const).map(([v, I, label]) => (
            <Button key={v} variant={view === v ? 'secondary' : 'ghost'} size="sm" className="h-7 rounded-none gap-1 text-xs" onClick={() => setView(v)}><I className="w-3.5 h-3.5" /> {label}</Button>
          ))}
        </div>
        <div className="flex-1" />
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => onPrintSheet('cover')}><FileText className="w-3.5 h-3.5" /> Cover</Button>
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => setShowTransmittal(true)} data-tour="drawings-transmittal"><Send className="w-3.5 h-3.5" /> Transmittal</Button>
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => onPrintSheet('drawingsPreview')} data-tour="drawings-print"><Printer className="w-3.5 h-3.5" /> Print Preview</Button>
        <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={() => runPdf('download')} disabled={withFiles.length === 0 || pdfBusy === 'all'}>
          {pdfBusy === 'all' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Download set PDF
        </Button>
      </div>
      </div>

      {drawings.length === 0 ? (
        <DropZone onFiles={handleBulkFiles} busy={bulkUploading} onBrowse={() => bulkRef.current?.click()} />
      ) : view === 'cards' ? (
        <DropZone onFiles={handleBulkFiles} busy={bulkUploading} bare>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={drawings.map(d => d.id)} strategy={rectSortingStrategy}>
              <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
                {drawings.map(d => <SortableCard key={d.id} {...cardProps(d)} />)}
              </div>
            </SortableContext>
          </DndContext>
        </DropZone>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={drawings.map(d => d.id)} strategy={verticalListSortingStrategy}>
            <RegisterList drawings={drawings} sheetOf={sheetOf} busyId={pdfBusy} onRow={cardProps} />
          </SortableContext>
        </DndContext>
      )}

      {adjusting && (
        <DrawingPreviewDialog
          drawing={{ ...adjusting, thumbnailUrl: imageFor(adjusting) }}
          titleBlock={titleBlock} project={project} company={company} settings={settings} pkgPaper={paperSize}
          sheetOf={sheetOf(adjusting)}
          onPositionChange={pos => { if (JSON.stringify(pos) !== JSON.stringify(adjusting.previewPosition)) updateDrawing(adjusting.id, { previewPosition: pos }); }}
          onChange={patch => updateDrawing(adjusting.id, patch)}
          onUploadFile={f => uploadFile(adjusting, f)}
          onPrev={() => stepAdjust(-1)} onNext={() => stepAdjust(1)}
          onPreviewPdf={() => runPdf('view', adjusting)} onDownloadPdf={() => runPdf('download', adjusting)}
          busyPdf={pdfBusy === adjusting.id}
          onClose={() => setAdjustId(null)}
          pageSettings={pageSettings('z-[80]')}
        />
      )}

      <Dialog open={!!details} onOpenChange={o => !o && setDetailsId(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Drawing {details?.number}</DialogTitle></DialogHeader>
          {details && (
            <DrawingDetailsForm drawing={details} settings={settings} pkgPaper={paperSize}
              onChange={patch => updateDrawing(details.id, patch)} onUploadFile={f => uploadFile(details, f)}
              onRefresh={() => handleRefresh(details)} isRefreshing={refreshingId === details.id}
              onDelete={() => setDeleteId(details.id)} />
          )}
          {details && hasDrawingFile(details) && (
            <Button className="w-full gap-1.5" onClick={() => { setDetailsId(null); setAdjustId(details.id); }}><Move className="w-4 h-4" /> Adjust on sheet</Button>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteId?.startsWith('sk:') ? 'Take the 3D views out of the drawings?' : 'Delete this drawing?'}</AlertDialogTitle>
            <AlertDialogDescription>{deleteId?.startsWith('sk:') ? 'The combined 3D sheet (all its pages) is removed from the register. The sketches stay in 3D Draft, and you can insert them again any time.' : 'It is removed from the register. The file in the wXp folder is kept.'}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{deleteId?.startsWith('sk:') ? 'Remove' : 'Delete'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {showEditAll && (
        <DrawingEditAllView
          state={{ ...state, drawingRegister: drawings }} settings={settings} imageFor={imageFor}
          onSettingsChange={p => onStateChange({ drawingSettings: { ...settings, ...p } })}
          onPaperSizeChange={ps => onStateChange({ paperSize: ps })}
          onTitleBlockChange={p => onStateChange({ titleBlock: { ...titleBlock, ...p } })}
          onUpdate={updateDrawing} onUpload={uploadFile} onRefresh={handleRefresh} onImageError={autoRefresh} refreshingId={refreshingId}
          onAdjust={id => setAdjustId(id)}
          onBack={() => setShowEditAll(false)}
          onPrintPreview={() => { setShowEditAll(false); onPrintSheet('drawingsPreview'); }}
        />
      )}

      {showTransmittal && (
        <TransmittalForm state={state} onStateChange={onStateChange} drawings={drawings} onClose={() => setShowTransmittal(false)} onPrintSheet={onPrintSheet} />
      )}
      <LinkDrawingsDialog open={showDriveLoad} onOpenChange={setShowDriveLoad} projectName={projectName || 'Untitled Project'} drawings={drawings} onApply={applyLinks} />
      {pdfViewer && <DrawingPdfViewer base64={pdfViewer.base64} drawing={pdfViewer.drawing} onClose={() => setPdfViewer(null)} />}
    </div>
  );
}

/* ─── Card ─────────────────────────────────────── */

type CardProps = {
  drawing: DrawingEntry; imageSrc?: string; settings: DrawingSettings; state: AppState;
  company: { address?: string; email?: string; phone?: string; logoUrl?: string }; sheetOf: string;
  pdfBusy: boolean; refreshing: boolean;
  onAdjust: () => void; onDetails: () => void; onCheckPdf: () => void; onDownload: () => void;
  onRefresh: () => void; onDelete: () => void; onDropFile: (f: File) => Promise<void>;
  onImageError: () => void;
  index: number; total: number; onMove: (w: MoveTo) => void;
  handle?: React.ReactNode;
};

function useSortRow(id: string) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style: React.CSSProperties = { transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 30 : undefined, position: 'relative' };
  const handle = (
    <Button ref={setActivatorNodeRef} variant="ghost" size="sm" className="h-7 w-6 p-0 cursor-grab active:cursor-grabbing touch-none text-muted-foreground"
      aria-label="Drag to reorder" title="Drag to reorder" {...attributes} {...listeners}>
      <GripVertical className="w-4 h-4" />
    </Button>
  );
  return { setNodeRef, style, handle, isDragging };
}

function SortableCard(p: CardProps) {
  const { setNodeRef, style, handle, isDragging } = useSortRow(p.drawing.id);
  return <div ref={setNodeRef} style={style} data-record-id={p.drawing.id} className={isDragging ? 'opacity-80 shadow-lg' : ''}><DrawingCard {...p} handle={handle} /></div>;
}

function DriveState({ d }: { d: DrawingEntry }) {
  if (d.driveFileId) return <span className="flex items-center gap-1 text-[10px] text-success"><CheckCircle2 className="w-3 h-3" /> {isLocalDrawingId(d.driveFileId) ? 'Saved' : 'Needs file'}</span>;
  if (d.fileUrl) return <span className="flex items-center gap-1 text-[10px] text-warning"><CloudUpload className="w-3 h-3 animate-pulse" /> Syncing</span>;
  return <span className="text-[10px] text-black">No file</span>;
}

function DrawingCard(p: CardProps) {
  const d = p.drawing;
  const has = hasDrawingFile(d);
  const lay = resolveDrawingLayout(d, p.settings, p.state.paperSize);
  const boxRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(280);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pageW = lay.orientation === 'landscape' ? (lay.paperSize === 'A3' ? 420 : 297) : (lay.paperSize === 'A3' ? 297 : 210);
  const pageH = lay.orientation === 'landscape' ? (lay.paperSize === 'A3' ? 297 : 210) : (lay.paperSize === 'A3' ? 420 : 297);
  const boxH = w * 0.72;
  const ds = Math.min((w - 16) / pageW, (boxH - 16) / pageH);

  const drop = async (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation(); setOver(false);
    const f = e.dataTransfer.files?.[0];
    if (!f || !(f.type.startsWith('image/') || f.type === 'application/pdf')) return;
    setBusy(true);
    try { await p.onDropFile(f); } finally { setBusy(false); }
  };

  return (
    <div className={`rounded-lg border bg-card overflow-hidden flex flex-col transition-colors ${over ? 'border-primary ring-2 ring-primary/30' : 'border-border'}`}
      onDragOver={e => { e.preventDefault(); e.stopPropagation(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
      <div ref={boxRef} className="relative bg-muted/60 flex items-center justify-center" style={{ height: boxH }}>
        {has ? (
          <button onClick={p.onAdjust} className="shadow-md hover:ring-2 hover:ring-primary/60 transition-shadow" title="Adjust on sheet">
            <DrawingSheet drawing={d} imageSrc={p.imageSrc} titleBlock={p.state.titleBlock} project={p.state.project} company={p.company}
              paperSize={lay.paperSize} orientation={lay.orientation} sheetOf={p.sheetOf} ds={ds} onImageError={p.onImageError} />
          </button>
        ) : (
          <button onClick={p.onDetails} className="flex flex-col items-center gap-1.5 text-black hover:text-foreground">
            <FileImage className="w-8 h-8 opacity-50" />
            <span className="text-xs">Drop a file here or add one in Details</span>
          </button>
        )}
        {busy && <div className="absolute inset-0 bg-background/70 flex items-center justify-center gap-2 text-xs"><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</div>}
        <span className="absolute top-2 left-2 rounded bg-background/85 px-1.5 py-0.5 text-[10px] font-mono text-black">{lay.paperSize} {lay.orientation === 'landscape' ? 'L' : 'P'}</span>
      </div>
      <div className="p-3 flex-1 flex flex-col gap-2">
        <div className="flex items-start gap-2 min-w-0">
          {p.handle}
          <span className="font-mono text-sm font-bold text-primary shrink-0">{d.number}</span>
          {d.sourceSketchId && <SketchBadge />}
          <span className="text-sm font-medium truncate flex-1" title={d.title}>{d.title || 'Untitled'}</span>
          <Badge variant="outline" className={`text-[10px] shrink-0 ${statusBadgeClass(d.status)}`}>{d.status}</Badge>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-black">
          <span>Rev {d.revision}</span><span>·</span><span>{d.scale || 'No scale'}</span><span>·</span><span>Sheet {p.sheetOf}</span>
          <span className="flex-1" /><DriveState d={d} />
        </div>
        <div className="flex items-center gap-1.5 mt-auto">
          <Button size="sm" className="h-8 flex-1 gap-1.5 text-xs" onClick={p.onAdjust} disabled={!has} data-tour="drawing-adjust"><Move className="w-3.5 h-3.5" /> Adjust</Button>
          <Button variant="outline" size="sm" className="h-8 flex-1 gap-1.5 text-xs" onClick={p.onDetails} data-tour="drawing-details"><Pencil className="w-3.5 h-3.5" /> Details</Button>
          <RowMenu {...p} />
        </div>
      </div>
    </div>
  );
}

function RowMenu(p: Pick<CardProps, 'index' | 'total' | 'onMove' | 'drawing' | 'pdfBusy' | 'refreshing' | 'onCheckPdf' | 'onDownload' | 'onRefresh' | 'onDelete' | 'onDetails'>) {
  const d = p.drawing;
  const has = hasDrawingFile(d);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="More actions">
          {p.pdfBusy || p.refreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <MoreVertical className="w-4 h-4" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem disabled={!has || p.pdfBusy} onClick={p.onCheckPdf} className="gap-2 text-xs"><FileSearch className="w-3.5 h-3.5" /> Check PDF</DropdownMenuItem>
        <DropdownMenuItem disabled={!has || p.pdfBusy} onClick={p.onDownload} className="gap-2 text-xs"><Download className="w-3.5 h-3.5" /> Download PDF</DropdownMenuItem>
        <DropdownMenuItem disabled={!d.driveFileId || p.refreshing} onClick={p.onRefresh} className="gap-2 text-xs"><RefreshCw className="w-3.5 h-3.5" /> Refresh preview</DropdownMenuItem>
        {d.driveFileId && !isLocalDrawingId(d.driveFileId) && (
          <DropdownMenuItem asChild className="gap-2 text-xs">
            <a href={`https://drive.google.com/file/d/${d.driveFileId}/view`} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-3.5 h-3.5" /> Open in Drive</a>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={p.index <= 0} onClick={() => p.onMove('first')} className="gap-2 text-xs"><ChevronsUp className="w-3.5 h-3.5" /> Move to front</DropdownMenuItem>
        <DropdownMenuItem disabled={p.index <= 0} onClick={() => p.onMove('up')} className="gap-2 text-xs"><ArrowUp className="w-3.5 h-3.5" /> Move earlier</DropdownMenuItem>
        <DropdownMenuItem disabled={p.index >= p.total - 1} onClick={() => p.onMove('down')} className="gap-2 text-xs"><ArrowDown className="w-3.5 h-3.5" /> Move later</DropdownMenuItem>
        <DropdownMenuItem disabled={p.index >= p.total - 1} onClick={() => p.onMove('last')} className="gap-2 text-xs"><ChevronsDown className="w-3.5 h-3.5" /> Move to back</DropdownMenuItem>
        <DropdownMenuSeparator />
        {!d.sourceSketchId && <DropdownMenuItem onClick={p.onDetails} className="gap-2 text-xs"><Layers className="w-3.5 h-3.5" /> Replace file…</DropdownMenuItem>}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={p.onDelete} className="gap-2 text-xs text-destructive focus:text-destructive"><Trash2 className="w-3.5 h-3.5" /> {d.sourceSketchId ? 'Remove from drawings' : 'Delete'}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ─── List view ────────────────────────────────── */

function RegisterList({ drawings, sheetOf, busyId, onRow }: {
  drawings: DrawingEntry[]; sheetOf: (d: DrawingEntry) => string; busyId: string | null; onRow: (d: DrawingEntry) => CardProps;
}) {
  return (
    <div className="rounded-lg border border-border overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead className="w-16 text-xs">No.</TableHead>
            <TableHead className="text-xs">Title</TableHead>
            <TableHead className="w-14 text-xs">Rev</TableHead>
            <TableHead className="w-20 text-xs hidden sm:table-cell">Scale</TableHead>
            <TableHead className="w-24 text-xs hidden md:table-cell">Date</TableHead>
            <TableHead className="w-32 text-xs">Status</TableHead>
            <TableHead className="w-20 text-xs hidden sm:table-cell">Sheet</TableHead>
            <TableHead className="w-24 text-xs hidden md:table-cell">File</TableHead>
            <TableHead className="w-28" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {drawings.map(d => <SortableListRow key={d.id} p={onRow(d)} sheetOf={sheetOf(d)} busy={busyId === d.id} />)}
        </TableBody>
      </Table>
    </div>
  );
}

function SortableListRow({ p, sheetOf, busy }: { p: CardProps; sheetOf: string; busy: boolean }) {
  const d = p.drawing;
  const { setNodeRef, style, handle, isDragging } = useSortRow(d.id);
  return (
              <TableRow ref={setNodeRef} style={style} data-record-id={d.id} className={`cursor-pointer ${isDragging ? 'bg-muted shadow-md' : ''}`} onClick={p.onDetails}>
                <TableCell className="px-1" onClick={e => e.stopPropagation()}>{handle}</TableCell>
                <TableCell className="font-mono text-xs font-bold text-primary">{d.number}{d.sourceSketchId && <> <SketchBadge /></>}</TableCell>
                <TableCell className="text-xs max-w-[220px] truncate" data-tour="drawing-details">{d.title || 'Untitled'}</TableCell>
                <TableCell className="font-mono text-xs">{d.revision}</TableCell>
                <TableCell className="font-mono text-xs hidden sm:table-cell">{d.scale || '—'}</TableCell>
                <TableCell className="text-xs hidden md:table-cell">{d.date}</TableCell>
                <TableCell><Badge variant="outline" className={`text-[10px] ${statusBadgeClass(d.status)}`}>{d.status}</Badge></TableCell>
                <TableCell className="font-mono text-xs hidden sm:table-cell">{sheetOf}</TableCell>
                <TableCell className="hidden md:table-cell"><DriveState d={d} /></TableCell>
                <TableCell onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-1">
                    <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={p.onAdjust} disabled={!hasDrawingFile(d)} data-tour="drawing-adjust"><Move className="w-3 h-3" /> Adjust</Button>
                    <RowMenu {...p} pdfBusy={busy} />
                  </div>
                </TableCell>
              </TableRow>
  );
}

/* ─── Drop zone ────────────────────────────────── */

function DropZone({ onFiles, busy, onBrowse, bare, children }: { onFiles: (f: File[]) => void; busy: boolean; onBrowse?: () => void; bare?: boolean; children?: React.ReactNode }) {
  const [over, setOver] = useState(false);
  const handlers = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); if (!busy && e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files)); },
  };
  if (bare) {
    return <div {...handlers} className={`rounded-lg transition-colors ${over ? 'outline-dashed outline-2 outline-primary/60 bg-primary/5' : ''}`}>{children}</div>;
  }
  return (
    <div {...handlers} className={`border-2 border-dashed rounded-lg py-12 px-4 text-center transition-colors ${over ? 'border-primary bg-primary/5' : 'border-border'}`}>
      {busy ? (
        <div className="flex items-center justify-center gap-2 text-xs text-black"><Loader2 className="w-4 h-4 animate-spin" /> Uploading files…</div>
      ) : (
        <div className="space-y-3" data-tour="drawings-drop">
          <Upload className="w-8 h-8 mx-auto text-black/60" />
          <div>
            <p className="text-sm font-medium">No drawings yet</p>
            <p className="text-xs text-black mt-1">Drop images or PDFs here — each file becomes a sheet with a title block.</p>
          </div>
          {onBrowse && <Button size="sm" className="gap-1.5 text-xs" onClick={onBrowse}><Upload className="w-3.5 h-3.5" /> Upload drawings</Button>}
        </div>
      )}
    </div>
  );
}

function SketchBadge() {
  return <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4 shrink-0" title="Comes from a 3D Draft sketch">3D</Badge>;
}
