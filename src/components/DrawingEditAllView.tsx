import { kv } from '@/platform/kv';
import { useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, Printer, PanelLeft, PanelRight, Move } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AppState, DrawingEntry, DrawingSettings, TitleBlockData, PaperSize } from '../types';
import DrawingSheet from './DrawingSheet';
import SheetViewer from './SheetViewer';
import { SplitDivider, useSplitWidth, useSplitLock, SplitLockButton } from './SplitDivider';
import DrawingDetailsForm, { statusBadgeClass } from './DrawingDetailsForm';
import DrawingPackageSettings from './DrawingPackageSettings';
import { resolveDrawingLayout, hasDrawingFile, sheetLabel } from '../lib/drawingSheet';

interface Props {
  state: AppState;
  settings: DrawingSettings;
  imageFor: (d: DrawingEntry) => string | undefined;
  onSettingsChange: (p: Partial<DrawingSettings>) => void;
  onPaperSizeChange: (p: PaperSize) => void;
  onTitleBlockChange: (p: Partial<TitleBlockData>) => void;
  onUpdate: (id: string, patch: Partial<DrawingEntry>) => void;
  onUpload: (d: DrawingEntry, file: File) => Promise<unknown>;
  onRefresh: (d: DrawingEntry) => void;
  onImageError?: (d: DrawingEntry) => void;
  refreshingId: string | null;
  onAdjust: (id: string) => void;
  onBack: () => void;
  onPrintPreview: () => void;
}

const PREVIEW_DS = 1.6; // px per mm on the document column

/** Split view: live drawing set on the left, collapsible per-drawing editors on the right (scroll-linked). */
export default function DrawingEditAllView(p: Props) {
  const drawings = p.state.drawingRegister;
  const [open, setOpen] = useState<Set<string>>(() => new Set(drawings[0] ? [drawings[0].id] : []));
  const [tab, setTab] = useState<'preview' | 'edit'>('preview');
  const [panels, setPanels] = useState<{ doc: boolean; form: boolean }>(() => {
    try { return { doc: true, form: true, ...JSON.parse(kv.getItem('wxp_dwg_editall_panels') || '{}') }; } catch { return { doc: true, form: true }; }
  });
  const docRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const lock = useSplitLock('drawings');
  const split = useSplitWidth('drawings', () => Math.max(320, (rowRef.current?.clientWidth || window.innerWidth) - 440));

  const togglePanel = (k: 'doc' | 'form') => setPanels(prev => {
    const next = { ...prev, [k]: !prev[k] };
    if (!next.doc && !next.form) return prev;
    kv.setItem('wxp_dwg_editall_panels', JSON.stringify(next));
    return next;
  });
  const scrollDocTo = (id: string) => !lock.locked && docRef.current?.querySelector(`[data-dwg="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const openForm = (id: string) => {
    setOpen(prev => new Set(prev).add(id));
    setTab('edit');
    setTimeout(() => formRef.current?.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const toggle = (id: string) => setOpen(prev => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else { n.add(id); scrollDocTo(id); }
    return n;
  });

  const withFiles = drawings.filter(hasDrawingFile);
  const company = { address: p.state.coverPage.contactAddress, email: p.state.coverPage.contactEmail, phone: p.state.coverPage.contactPhone, logoUrl: p.state.coverPage.logoUrl };

  return (
    <div className="fixed inset-0 z-[60] bg-background flex flex-col">
      <div className="shrink-0 h-12 border-b border-border flex items-center gap-2 px-3">
        <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={p.onBack}><ArrowLeft className="w-4 h-4" /> Back</Button>
        <div className="text-sm font-bold">Edit All Drawings</div>
        <div className="flex-1" />
        <div className="hidden md:flex items-center gap-1">
          <SplitLockButton locked={lock.locked} onToggle={lock.toggle} className="h-8" />
          <Button variant={panels.doc ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1 text-xs" onClick={() => togglePanel('doc')}><PanelLeft className="w-3.5 h-3.5" /> Sheets</Button>
          <Button variant={panels.form ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1 text-xs" onClick={() => togglePanel('form')}><PanelRight className="w-3.5 h-3.5" /> Editor</Button>
        </div>
        <Button size="sm" className="gap-1 text-xs h-8" onClick={p.onPrintPreview}><Printer className="w-3.5 h-3.5" /> Print Preview / PDF</Button>
      </div>

      <div className="md:hidden shrink-0 grid grid-cols-2 border-b border-border">
        {(['preview', 'edit'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`py-2 text-xs font-semibold capitalize ${tab === t ? 'border-b-2 border-primary text-foreground' : 'text-muted-foreground'}`}>{t}</button>
        ))}
      </div>

      <div ref={rowRef} className="flex-1 flex min-h-0">
        <div ref={docRef} className={`${tab === 'preview' ? 'flex' : 'hidden'} ${panels.doc ? 'md:flex' : 'md:hidden'} min-w-0 flex-col ${panels.form ? 'flex-1 md:flex-none md:w-[var(--split-w)]' : 'flex-1'}`} style={{ ['--split-w' as string]: `${split.width}px` }}>
          <SheetViewer sheetSelector="[data-dwg]" toolbarStart={<span className="text-[11px] text-muted-foreground px-1 truncate">Click a sheet to edit it · Ctrl + scroll to zoom</span>}>
            <div className="flex flex-col items-center gap-4">
              {withFiles.length === 0 && <p className="text-xs text-muted-foreground py-10 px-6">Upload drawing files to see the sheets here.</p>}
              {withFiles.map((d, i) => {
                const lay = resolveDrawingLayout(d, p.settings, p.state.paperSize);
                return (
                  <button key={d.id} data-dwg={d.id} onClick={() => openForm(d.id)} className="shadow-lg hover:ring-2 hover:ring-primary/50 transition-shadow scroll-mt-4" title="Edit this drawing">
                    <DrawingSheet drawing={d} imageSrc={p.imageFor(d)} onImageError={() => p.onImageError?.(d)} titleBlock={p.state.titleBlock} project={p.state.project} company={company}
                      paperSize={lay.paperSize} orientation={lay.orientation} sheetOf={sheetLabel(i, withFiles.length)} ds={PREVIEW_DS} />
                  </button>
                );
              })}
            </div>
          </SheetViewer>
        </div>
        {panels.doc && panels.form && <SplitDivider side="left" width={split.width} onWidth={split.setWidth} onReset={() => split.setWidth(null)} />}

        <div ref={formRef} className={`${tab === 'edit' ? 'block' : 'hidden'} ${panels.form ? 'md:block' : 'md:hidden'} w-full ${panels.doc ? 'md:flex-1 md:min-w-[320px]' : 'md:flex-1'} shrink border-l border-border overflow-y-auto p-3 space-y-2`}>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Package Settings</div>
            <DrawingPackageSettings settings={p.settings} onSettingsChange={p.onSettingsChange} paperSize={p.state.paperSize} onPaperSizeChange={p.onPaperSizeChange}
              titleBlock={p.state.titleBlock} onTitleBlockChange={p.onTitleBlockChange} project={p.state.project} />
          </div>
          {drawings.map(d => (
            <div key={d.id} data-section={d.id} className="rounded-lg border border-border bg-card scroll-mt-3" onFocusCapture={() => scrollDocTo(d.id)}>
              <button onClick={() => toggle(d.id)} className="w-full flex items-center gap-2 px-3 py-2 text-left">
                <span className="text-xs font-mono font-bold text-primary">{d.number}</span>
                <span className="flex-1 text-xs font-semibold truncate">{d.title || 'Untitled'}</span>
                <Badge variant="outline" className={`text-[10px] ${statusBadgeClass(d.status)}`}>{d.status}</Badge>
                <ChevronDown className={`w-4 h-4 transition-transform ${open.has(d.id) ? 'rotate-180' : ''}`} />
              </button>
              {open.has(d.id) && (
                <div className="px-3 pb-3 space-y-3">
                  {hasDrawingFile(d) && (
                    <Button variant="outline" size="sm" className="w-full h-8 gap-1.5 text-xs" onClick={() => p.onAdjust(d.id)}>
                      <Move className="w-3.5 h-3.5" /> Adjust position, zoom & rotation
                    </Button>
                  )}
                  <DrawingDetailsForm drawing={d} settings={p.settings} pkgPaper={p.state.paperSize}
                    onChange={patch => p.onUpdate(d.id, patch)} onUploadFile={f => p.onUpload(d, f)}
                    onRefresh={() => p.onRefresh(d)} isRefreshing={p.refreshingId === d.id} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
