import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useState, useRef, useEffect } from 'react';
import { withDriveRetry, isDriveAuthError } from '../lib/driveGuard';
import { Plus, Trash2, Upload, Loader2, GripVertical, Printer, Eye, X, ZoomIn, ZoomOut, RotateCw, Move, FileImage, ChevronLeft, ChevronRight, Replace, ImagePlus, Layers, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Crosshair, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useUpload } from '@/platform/upload';
import { upload3dDraft } from '@/platform/api';
import { DraftSketch, AppState, DraftSettings, defaultDraftSettings, draftExtras } from '../types';
import { PackageSettingsPanel, LayoutToggles } from './DraftPackageSettings';
import { toast } from 'sonner';
import DraftEditAllView from './DraftEditAllView';
import InsertIntoDrawings, { SketchSheetButton } from './InsertIntoDrawings';

interface DraftSketchEditorProps {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
  /** Opens the A4/A3 print preview (PrintView '3dDraft' sheet) */
  onOpenPrintPreview?: () => void;
}

export default function DraftSketchEditor({ state, onChange, onOpenPrintPreview }: DraftSketchEditorProps) {
  const sketches = (state.draftSketches || []).sort((a, b) => a.order - b.order);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [editAll, setEditAll] = useState(false);
  // Quick search → open a sketch in the editor
  const sketchIdsRef = useRef<string[]>([]);
  sketchIdsRef.current = sketches.map(s => s.id);
  useEffect(() => {
    const h = (e: Event) => {
      const i = sketchIdsRef.current.indexOf((e as CustomEvent<string>).detail);
      if (i >= 0) setPreviewIdx(i);
    };
    window.addEventListener('wxp:open-sketch', h);
    return () => window.removeEventListener('wxp:open-sketch', h);
  }, []);
  const { upload } = useUpload();
  const settings: DraftSettings = state.draftSettings || defaultDraftSettings();
  const updateSettings = (p: Partial<DraftSettings>) => onChange({ draftSettings: { ...settings, ...p } });

  const updateSketches = (updated: DraftSketch[]) => onChange({ draftSketches: updated });

  const updateSketch = (id: string, patch: Partial<DraftSketch>) => {
    updateSketches(sketches.map(s => s.id === id ? { ...s, ...patch } : s));
  };

  const deleteSketch = (id: string) => {
    const filtered = sketches.filter(s => s.id !== id);
    updateSketches(filtered.map((s, i) => ({ ...s, order: i })));
  };

  const handleReorder = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const arr = [...sketches];
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    updateSketches(arr.map((s, i) => ({ ...s, order: i })));
  };

  const handleBulkUpload = async (files: File[]) => {
    const images = files.filter(f => f.type.startsWith('image/'));
    if (images.length === 0) { toast.error('No image files found'); return; }

    // Create entries immediately with placeholder
    const newEntries: DraftSketch[] = images.map((file, i) => ({
      id: `ds_${Date.now()}_${i}`,
      title: file.name.replace(/\.[^.]+$/, ''),
      notes: '',
      position: { x: 0, y: 0, zoom: 1 },
      rotation: 0,
      order: sketches.length + i,
    }));
    const allSketches = [...sketches, ...newEntries];
    updateSketches(allSketches);

    // Upload each file in parallel
    const results = await Promise.allSettled(images.map(async (file, i) => {
      const { url } = await upload(file);
      return { index: i, url, file };
    }));

    // Patch each entry with its URL
    const patched = [...allSketches];
    let successCount = 0;
    for (const r of results) {
      if (r.status === 'fulfilled') {
        const entry = patched.find(s => s.id === newEntries[r.value.index].id);
        if (entry) { entry.imageUrl = r.value.url; successCount++; }
        // Drive upload in background
        withDriveRetry(() => upload3dDraft({
          fileUrl: r.value.url,
          fileName: `3D-${String(sketches.length + r.value.index + 1).padStart(2, '0')} - ${r.value.file.name}`,
          projectName: state.project.name || 'Untitled Project',
          mimeType: r.value.file.type,
        })).catch((e) => { if (isDriveAuthError(e)) toast.warning("Image saved, but the wXp folder isn't available — it will stay as a link until Drive is back."); });
      }
    }
    updateSketches(patched);
    toast.success(`Uploaded ${successCount} of ${images.length} image${images.length > 1 ? 's' : ''}`);
  };

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-20 -mx-3 -mt-3 px-3 py-2 bg-background/95 backdrop-blur-sm border-b border-border flex items-center justify-between flex-wrap gap-2">
        <h3 className="text-sm font-bold text-foreground">3D Draft Sketches</h3>
        <div className="flex gap-1.5 flex-wrap" data-tour="draft-tools">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="text-xs h-7 gap-1" data-tour="draft-page-settings"><Settings2 className="w-3 h-3" /> Page settings</Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[340px] max-h-[75vh] overflow-y-auto p-3">
              <PackageSettingsPanel settings={settings} onSettingsChange={updateSettings} fallbackProjectName={state.project.name} />
            </PopoverContent>
          </Popover>
          {sketches.some(s => s.asDrawing?.enabled) && (
            <SketchSheetButton appState={state} onSheetChange={drawingSheet => updateSettings({ drawingSheet })} />
          )}
          {sketches.length > 0 && (
            <Button variant="outline" size="sm" className="text-xs h-7 gap-1" onClick={() => setPreviewIdx(0)}>
              <Eye className="w-3 h-3" /> Preview
            </Button>
          )}
          {sketches.length > 0 && (
            <Button variant="outline" size="sm" className="text-xs h-7 gap-1" onClick={() => setEditAll(true)}>
              <Layers className="w-3 h-3" /> Edit All Pages
            </Button>
          )}
          {sketches.length > 0 && onOpenPrintPreview && (
            <Button size="sm" className="text-xs h-7 gap-1" onClick={onOpenPrintPreview} data-tour="draft-print">
              <Printer className="w-3 h-3" /> Print Preview
            </Button>
          )}
        </div>
      </div>

      {sketches.length === 0 ? (
        <DropZoneArea onFilesAdded={handleBulkUpload} />
      ) : (
        <div className="space-y-2" data-tour="draft-sketches">
          {sketches.map((sketch, idx) => (
            <SketchCard
              key={sketch.id}
              sketch={sketch}
              index={idx}
              total={sketches.length}
              onChange={(p) => updateSketch(sketch.id, p)}
              onDelete={() => deleteSketch(sketch.id)}
              onMoveUp={() => handleReorder(idx, idx - 1)}
              onMoveDown={() => handleReorder(idx, idx + 1)}
              onPreview={() => setPreviewIdx(idx)}
              projectName={state.project.name}
              settings={settings}
              appState={state}
            />
          ))}
        </div>
      )}

      <AddSketchButtons onAddEmpty={() => {
        const entry: DraftSketch = {
          id: `ds_${Date.now()}`,
          title: '',
          notes: '',
          position: { x: 0, y: 0, zoom: 1 },
          rotation: 0,
          order: sketches.length,
        };
        updateSketches([...sketches, entry]);
      }} onBulkUpload={handleBulkUpload} />

      {previewIdx !== null && (
        <PreviewOverlay
          sketches={sketches}
          initialPage={previewIdx}
          projectName={state.project.name || 'Untitled Project'}
          projectDate={state.project.date || ''}
          onClose={() => setPreviewIdx(null)}
          onUpdateSketch={(id, patch) => updateSketch(id, patch)}
          onUploadFile={upload}
          appProjectName={state.project.name}
          settings={settings}
          onSettingsChange={updateSettings}
          onPrintPreview={onOpenPrintPreview ? () => { setPreviewIdx(null); onOpenPrintPreview(); } : undefined}
          onEditAll={() => setEditAll(true)}
          appState={state}
        />
      )}

      {editAll && (
        <DraftEditAllView
          state={state}
          sketches={sketches}
          settings={settings}
          onSettingsChange={updateSettings}
          onUpdateSketch={updateSketch}
          onDeleteSketch={deleteSketch}
          onReorder={handleReorder}
          onBack={() => setEditAll(false)}
          onPrintPreview={onOpenPrintPreview ? () => { setEditAll(false); setPreviewIdx(null); onOpenPrintPreview(); } : undefined}
        />
      )}
    </div>
  );
}

/* ─── Sketch Card ───────────────────────────── */

export function SketchCard({ sketch, index, total, onChange, onDelete, onMoveUp, onMoveDown, onPreview, projectName, settings, appState }: {
  sketch: DraftSketch; index: number; total: number; appState?: AppState;
  onChange: (p: Partial<DraftSketch>) => void; onDelete: () => void;
  onMoveUp: () => void; onMoveDown: () => void; onPreview: () => void;
  projectName: string;
  settings: DraftSettings;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const { upload, isUploading } = useUpload();
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith('image/')) { toast.error('Only image files'); return; }
    setUploading(true);
    try {
      const { url } = await upload(file);
      onChange({ imageUrl: url });
      withDriveRetry(() => upload3dDraft({
        fileUrl: url,
        fileName: `3D-${String(index + 1).padStart(2, '0')} - ${sketch.title || file.name}`,
        projectName: projectName || 'Untitled Project',
        mimeType: file.type,
      })).then(result => {
        if (result.success) {
          onChange({ driveFileId: result.driveFileId, thumbnailUrl: result.thumbnailUrl || undefined });
          toast.success('Saved to the wXp folder');
        }
      }).catch((e) => { if (isDriveAuthError(e)) toast.warning("Image saved, but the wXp folder isn't available — it will stay as a link until Drive is back."); });
      toast.success('Image uploaded');
    } catch (err: any) {
      toast.error(`Upload failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setUploading(false);
    }
  };

  const [dragOver, setDragOver] = useState(false);
  const hasSrc = !!sketch.imageUrl || !!sketch.thumbnailUrl;
  const thumbSrc = sketch.imageUrl || sketch.thumbnailUrl;

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={e => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
      className={`flex gap-3 p-2.5 rounded-lg border transition-colors ${dragOver ? 'border-primary bg-primary/5' : 'border-border bg-card'}`}
    >
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />

      {/* Drag handle + order */}
      <div className="flex flex-col items-center gap-1 pt-1 shrink-0">
        <GripVertical className="w-3.5 h-3.5 text-muted-foreground cursor-grab" />
        <span className="text-[10px] font-mono font-bold text-muted-foreground">{index + 1}</span>
        {index > 0 && <button onClick={onMoveUp} className="text-[10px] text-muted-foreground hover:text-foreground">▲</button>}
        {index < total - 1 && <button onClick={onMoveDown} className="text-[10px] text-muted-foreground hover:text-foreground">▼</button>}
      </div>

      {/* Thumbnail */}
      <button
        onClick={() => hasSrc ? onPreview() : fileRef.current?.click()}
        className={`shrink-0 w-24 h-20 rounded border overflow-hidden flex items-center justify-center transition-shadow hover:ring-2 hover:ring-primary/40 ${hasSrc ? 'bg-white border-border' : 'bg-muted border-dashed border-muted-foreground/30'}`}
      >
        {uploading || isUploading ? (
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        ) : hasSrc && thumbSrc ? (
          <img src={thumbSrc} alt="" className="w-full h-full object-cover"
            style={{ transform: `rotate(${sketch.rotation || 0}deg) scale(${sketch.position.zoom || 1})` }} />
        ) : (
          <div className="text-center">
            <FileImage className="w-5 h-5 mx-auto text-muted-foreground" />
            <span className="text-[8px] text-muted-foreground">Click or drop</span>
          </div>
        )}
      </button>

      {/* Details */}
      <div className="flex-1 space-y-1.5 min-w-0">
        <Input
          value={sketch.title}
          onChange={e => onChange({ title: e.target.value })}
          placeholder={`Sketch ${index + 1} title...`}
          className="h-7 text-xs"
        />
        {appState && <InsertIntoDrawings sketch={sketch} appState={appState} onChange={onChange} />}
        <Textarea
          value={sketch.notes}
          onChange={e => onChange({ notes: e.target.value })}
          placeholder="Notes (optional — printed below image)"
          className="text-xs min-h-[40px] resize-none"
          rows={2}
        />
        {!settings.uniformProjectName && (
          <Input
            value={sketch.projectName ?? ''}
            onChange={e => onChange({ projectName: e.target.value })}
            placeholder={`Project name (default: ${settings.projectName || projectName || '—'})`}
            className="h-7 text-xs"
          />
        )}
        {!settings.uniformLayout && (
          <LayoutToggles
            paperSize={sketch.paperSize || settings.paperSize}
            orientation={sketch.orientation || settings.orientation}
            onChange={onChange}
          />
        )}
        {/* Zoom + Rotate mini controls */}
        {hasSrc && (
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <ZoomIn className="w-3 h-3 shrink-0" />
            <input type="range" min={10} max={300} value={(sketch.position.zoom || 1) * 100}
              onChange={e => onChange({ position: { ...sketch.position, zoom: Number(e.target.value) / 100 } })}
              className="w-16 h-1 accent-primary" />
            <span className="w-8">{Math.round((sketch.position.zoom || 1) * 100)}%</span>
            <RotateCw className="w-3 h-3 shrink-0 ml-1" />
            <input type="range" min={-15} max={15} value={sketch.rotation || 0}
              onChange={e => onChange({ rotation: Number(e.target.value) })}
              className="w-14 h-1 accent-primary" />
            <span className="w-6">{sketch.rotation || 0}°</span>
          </div>
        )}
        {hasSrc && (
          <NudgeArrows onNudge={(dx, dy) => onChange({ position: { ...sketch.position, x: (sketch.position.x || 0) + dx, y: (sketch.position.y || 0) + dy } })}
            onCenter={() => onChange({ position: { ...sketch.position, x: 0, y: 0 } })} />
        )}
        <div className="flex flex-wrap items-center gap-1.5">
          {hasSrc && (
            <Button variant="ghost" size="sm" className="h-6 text-[10px] px-2 gap-1 shrink-0" onClick={onPreview}>
              <Eye className="w-3 h-3" /> Preview
            </Button>
          )}
          <Button variant="ghost" size="sm" className="h-6 text-[10px] px-2 gap-1 shrink-0" onClick={() => fileRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
            {hasSrc ? 'Replace' : 'Upload'}
          </Button>
          <div className="flex-1" />
          <Button aria-label="Delete sketch" data-tour="draft-delete" variant="ghost" size="sm" className="h-6 text-[10px] px-2 text-destructive hover:text-destructive" onClick={onDelete}>
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ─── Add Sketch Buttons ───────────────────── */

function AddSketchButtons({ onAddEmpty, onBulkUpload }: {
  onAddEmpty: () => void;
  onBulkUpload: (files: File[]) => void;
}) {
  const bulkRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex gap-1.5">
      <input ref={bulkRef} type="file" accept="image/*" multiple className="hidden" onChange={e => {
        if (e.target.files) onBulkUpload(Array.from(e.target.files));
        e.target.value = '';
      }} />
      <Button variant="outline" size="sm" className="flex-1 text-xs h-8 gap-1.5" onClick={onAddEmpty}>
        <Plus className="w-3 h-3" /> Add Page
      </Button>
      <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5" onClick={() => bulkRef.current?.click()}>
        <Upload className="w-3 h-3" /> Bulk Upload
      </Button>
    </div>
  );
}

/* ─── Empty State Drop Zone ────────────────── */

function DropZoneArea({ onFilesAdded }: { onFilesAdded: (files: File[]) => void }) {
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={e => { e.preventDefault(); setDragOver(false); const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/')); if (files.length > 0) onFilesAdded(files); }}
      onClick={() => fileRef.current?.click()} data-tour="draft-sketches"
      className={`border-2 border-dashed rounded-lg py-8 text-center cursor-pointer transition-colors ${dragOver ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}
    >
      <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={e => { if (e.target.files) onFilesAdded(Array.from(e.target.files)); e.target.value = ''; }} />
      <Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
      <p className="text-xs text-muted-foreground">Drag & drop SketchUp screenshots here</p>
      <p className="text-[10px] text-muted-foreground mt-1">or click to browse (images only)</p>
    </div>
  );
}

/* ─── Fullscreen Preview Overlay ───────────── */

function PreviewOverlay({ sketches, initialPage, projectName, projectDate, onClose, onUpdateSketch, onUploadFile, appProjectName, onPrintPreview, settings, onSettingsChange, onEditAll, appState }: {
  appState: AppState;
  onEditAll: () => void;
  sketches: DraftSketch[];
  initialPage: number;
  projectName: string;
  projectDate: string;
  onClose: () => void;
  onUpdateSketch: (id: string, patch: Partial<DraftSketch>) => void;
  onUploadFile: (file: File) => Promise<{ url: string }>;
  appProjectName: string;
  onPrintPreview?: () => void;
  settings: DraftSettings;
  onSettingsChange: (p: Partial<DraftSettings>) => void;
}) {
  const [page, setPage] = useState(Math.min(initialPage, sketches.length - 1));
  const sketch = sketches[page];
  const total = sketches.length;
  const fileRef = useRef<HTMLInputElement>(null);
  const [replacing, setReplacing] = useState(false);

  // Per-sheet editable project name (doesn't change real project)

  // Pan state
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, startX: 0, startY: 0 });
  const imgAreaRef = useRef<HTMLDivElement>(null);

  if (!sketch) return null;

  const imgSrc = sketch.imageUrl || sketch.thumbnailUrl;
  const zoom = sketch.position.zoom || 1;
  const rotation = sketch.rotation || 0;
  const posX = sketch.position.x || 0;
  const posY = sketch.position.y || 0;

  const update = (patch: Partial<DraftSketch>) => onUpdateSketch(sketch.id, patch);

  const handleMouseDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, startX: posX, startY: posY };
  };
  const handleMouseMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    update({ position: { ...sketch.position, x: dragStart.current.startX + dx, y: dragStart.current.startY + dy } });
  };
  const handleMouseUp = () => setDragging(false);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    const newZoom = Math.min(3, Math.max(0.1, zoom + delta));
    update({ position: { ...sketch.position, zoom: newZoom } });
  };

  const handleReplaceFile = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    setReplacing(true);
    try {
      const { url } = await onUploadFile(file);
      update({ imageUrl: url });
      withDriveRetry(() => upload3dDraft({
        fileUrl: url,
        fileName: `3D-${String(page + 1).padStart(2, '0')} - ${sketch.title || file.name}`,
        projectName: appProjectName || 'Untitled Project',
        mimeType: file.type,
      })).catch((e) => { if (isDriveAuthError(e)) toast.warning("Image saved, but the wXp folder isn't available — it will stay as a link until Drive is back."); });
      toast.success('Image replaced');
    } catch {
      toast.error('Replace failed');
    } finally {
      setReplacing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex" onMouseUp={handleMouseUp}>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => {
        const f = e.target.files?.[0]; if (f) handleReplaceFile(f); e.target.value = '';
      }} />

      {/* Left: Image area ~80% */}
      <div className="flex-1 relative flex flex-col select-none" style={{ minWidth: 0, background: 'linear-gradient(180deg, #e4e6e9 0%, #d9dadc 60%, #cfd0d2 100%)' }}>
        {/* wXp logo watermark top-left */}
        <div className={`absolute top-4 left-4 z-10 pointer-events-none ${draftExtras(settings).logoMode === 'off' || (draftExtras(settings).logoMode === 'top' && page > 0) ? 'hidden' : ''}`}>
          <div className="text-[#0f2b46]/25 text-3xl font-black tracking-tighter leading-none">wXp</div>
        </div>

        {/* Edit all pages (always visible) */}
        <button onClick={onEditAll} className="absolute top-3 right-16 z-10 bg-black/60 hover:bg-black/80 text-white rounded-full px-4 py-2 text-xs font-semibold flex items-center gap-1.5 transition-colors">
          <Layers className="w-4 h-4" /> Edit All Pages
        </button>

        {/* Close button */}
        <button aria-label="Close" onClick={onClose} className="absolute top-3 right-3 z-10 bg-black/40 hover:bg-black/60 text-white rounded-full p-2 transition-colors">
          <X className="w-5 h-5" />
        </button>

        {/* Image viewport */}
        <div
          ref={imgAreaRef}
          className="flex-1 flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing min-h-0"
          onPointerDown={handleMouseDown}
          onPointerMove={handleMouseMove}
          onPointerUp={handleMouseUp}
          onPointerCancel={handleMouseUp}
          style={{ touchAction: 'none' }}
          onWheel={handleWheel}
        >
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={sketch.title || 'Sketch'}
              className="pointer-events-none max-w-none"
              draggable={false}
              style={{
                transform: `translate(${posX}px, ${posY}px) scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: 'center center',
                maxHeight: '90%',
                maxWidth: '95%',
              }}
            />
          ) : (
            <div className="text-muted-foreground flex flex-col items-center gap-2">
              <FileImage className="w-12 h-12" />
              <span className="text-sm">No image uploaded</span>
              <Button variant="outline" size="sm" className="text-xs border-white/20 text-white hover:bg-white/10" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="w-3 h-3 mr-1" /> Upload Image
              </Button>
            </div>
          )}
        </div>

        {/* Zoom / Rotate controls bar */}
        <div className="shrink-0 bg-black/60 backdrop-blur-sm border-t border-white/10 px-4 py-2 flex items-center gap-4">
          <div className="flex items-center gap-2 text-white/70 text-xs">
            <Move className="w-3.5 h-3.5" />
            <span className="text-[10px]">Drag to pan</span>
          </div>
          <div className="w-px h-4 bg-white/20" />
          <div className="flex items-center gap-2 text-white/70 text-xs">
            <ZoomOut className="w-3.5 h-3.5" />
            <input type="range" min={10} max={300} value={zoom * 100}
              onChange={e => update({ position: { ...sketch.position, zoom: Number(e.target.value) / 100 } })}
              className="w-24 h-1 accent-white" />
            <ZoomIn className="w-3.5 h-3.5" />
            <span className="text-[10px] w-10 text-center font-mono">{Math.round(zoom * 100)}%</span>
          </div>
          <div className="w-px h-4 bg-white/20" />
          <div className="flex items-center gap-2 text-white/70 text-xs">
            <RotateCw className="w-3.5 h-3.5" />
            <input type="range" min={-15} max={15} value={rotation}
              onChange={e => update({ rotation: Number(e.target.value) })}
              className="w-20 h-1 accent-white" />
            <span className="text-[10px] w-8 text-center font-mono">{rotation}°</span>
            {rotation !== 0 && (
              <button onClick={() => update({ rotation: 0 })} className="text-[10px] text-white/75 hover:text-white underline">Reset</button>
            )}
          </div>
          <div className="w-px h-4 bg-white/20" />
          <NudgeArrows dark onNudge={(dx, dy) => update({ position: { ...sketch.position, x: posX + dx, y: posY + dy } })}
            onCenter={() => update({ position: { ...sketch.position, x: 0, y: 0 } })} />
          <div className="flex-1" />
          <button
            onClick={() => update({ position: { x: 0, y: 0, zoom: 1 }, rotation: 0 })}
            className="text-[10px] text-white/75 hover:text-white"
          >Reset All</button>
        </div>

        {/* Page navigation */}
        <div className="shrink-0 bg-black/80 flex items-center justify-center gap-3 py-2">
          <Button variant="ghost" size="sm" disabled={page === 0}
            onClick={() => setPage(p => p - 1)}
            className="text-white/70 hover:text-white hover:bg-white/10 h-7 px-3 text-xs gap-1 disabled:opacity-30">
            <ChevronLeft className="w-4 h-4" /> Prev
          </Button>
          <span className="text-white/60 text-xs font-mono">
            Page {page + 1} of {total}
          </span>
          <Button variant="ghost" size="sm" disabled={page === total - 1}
            onClick={() => setPage(p => p + 1)}
            className="text-white/70 hover:text-white hover:bg-white/10 h-7 px-3 text-xs gap-1 disabled:opacity-30">
            Next <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Right: Sidebar ~20% */}
      <div className="w-72 shrink-0 bg-white text-gray-700 border-l border-gray-200 flex flex-col overflow-y-auto min-h-0 h-full [&>*]:shrink-0">
        {/* Header */}
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/50">
          <div className="text-lg font-extrabold tracking-tight text-gray-800">wXp</div>
        </div>

        {/* Edit all pages */}
        <div className="px-4 py-3 border-b border-gray-100 shrink-0">
          <Button size="sm" className="w-full text-xs h-9 gap-1.5" onClick={onEditAll}>
            <Layers className="w-3.5 h-3.5" /> Edit All Pages
          </Button>
        </div>

        {/* Package settings — project name + layout (uniform or per page) */}
        <div className="px-4 py-3 border-b border-gray-100 space-y-1">
          <div className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold mb-1">Project &amp; Layout</div>
          <PackageSettingsPanel
            settings={settings}
            onSettingsChange={onSettingsChange}
            fallbackProjectName={projectName}
            currentSketch={sketch}
            onSketchChange={update}
          />
          {projectDate && <div className="text-[10px] text-gray-400 pt-1">{projectDate}</div>}
        </div>

        {/* Page info */}
        <div className="px-4 py-2 border-b border-gray-100">
          <div className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">Page</div>
          <div className="text-sm font-medium text-gray-600">{page + 1} of {total}</div>
        </div>

        {/* Editable title */}
        <div className="px-4 py-3 border-b border-gray-100 space-y-1">
          <label className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">Title</label>
          <Input
            value={sketch.title}
            onChange={e => update({ title: e.target.value })}
            placeholder="Sketch title..."
            className="h-8 text-xs"
          />
        </div>

        {/* v3.74 — also use this sketch as a title-block drawing sheet */}
        <div className="px-4 py-3 border-b border-gray-100">
          <InsertIntoDrawings sketch={sketch} appState={{ ...appState, draftSketches: sketches, draftSettings: settings }} onChange={update} onSheetChange={drawingSheet => onSettingsChange({ drawingSheet })} />
        </div>

        {/* Editable notes */}
        <div className="px-4 py-3 border-b border-gray-100 space-y-1 shrink-0">
          <label className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">Notes</label>
          <Textarea
            value={sketch.notes}
            onChange={e => update({ notes: e.target.value })}
            placeholder="Add notes for this sketch..."
            className="text-xs resize-y min-h-[100px]"
          />
        </div>

        {/* Replace image */}
        <div className="px-4 py-3 border-b border-gray-100 space-y-2">
          <Button variant="outline" size="sm" className="w-full text-xs h-8 gap-1.5" onClick={() => fileRef.current?.click()} disabled={replacing}>
            {replacing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Replace className="w-3 h-3" />}
            {imgSrc ? 'Replace Image' : 'Upload Image'}
          </Button>
          {imgSrc && (
            <div className="text-[9px] text-gray-400 text-center">
              {sketch.driveFileId ? '✓ Saved on this device' : 'Local upload'}
            </div>
          )}
        </div>

        {/* Print Preview */}
        {onPrintPreview && (
          <div className="px-4 py-3">
            <Button
              size="sm"
              className="w-full text-xs h-8 gap-1.5"
              disabled={!sketches.some(s => s.imageUrl || s.thumbnailUrl)}
              onClick={onPrintPreview}
            >
              <Printer className="w-3 h-3" />
              Print Preview
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Nudge arrows (10px, 50px with Shift) ── */

function NudgeArrows({ onNudge, onCenter, dark }: { onNudge: (dx: number, dy: number) => void; onCenter: () => void; dark?: boolean }) {
  const cls = dark ? 'text-white/70 hover:text-white hover:bg-white/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted';
  const btn = (Icon: typeof ArrowUp, dx: number, dy: number, label: string) => (
    <button type="button" title={`${label} (Shift = 50px)`} aria-label={label}
      onClick={e => { const st = e.shiftKey ? 50 : 10; onNudge(dx * st, dy * st); }}
      className={`p-1 rounded transition-colors ${cls}`}>
      <Icon className="w-3.5 h-3.5" />
    </button>
  );
  return (
    <div className="flex items-center gap-0.5">
      {btn(ArrowLeft, -1, 0, 'Move left')}
      {btn(ArrowUp, 0, -1, 'Move up')}
      <button type="button" title="Centre" aria-label="Centre" onClick={onCenter} className={`p-1 rounded transition-colors ${cls}`}>
        <Crosshair className="w-3.5 h-3.5" />
      </button>
      {btn(ArrowDown, 0, 1, 'Move down')}
      {btn(ArrowRight, 1, 0, 'Move right')}
    </div>
  );
}
