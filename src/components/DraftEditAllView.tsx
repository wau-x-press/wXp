import { kv } from '@/platform/kv';
import { useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, Printer, PanelLeft, PanelRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppState, DraftSketch, DraftSettings } from '../types';
import { DraftSketchPreviewPages } from './PrintView';
import SheetViewer from './SheetViewer';
import { SplitDivider, useSplitWidth, useSplitLock, SplitLockButton } from './SplitDivider';
import { SketchCard } from './DraftSketchEditor';
import { PackageSettingsPanel } from './DraftPackageSettings';

interface Props {
  state: AppState;
  sketches: DraftSketch[];
  settings: DraftSettings;
  onSettingsChange: (p: Partial<DraftSettings>) => void;
  onUpdateSketch: (id: string, patch: Partial<DraftSketch>) => void;
  onDeleteSketch: (id: string) => void;
  onReorder: (from: number, to: number) => void;
  onBack: () => void;
  onPrintPreview?: () => void;
}

export default function DraftEditAllView(p: Props) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(p.sketches[0] ? [p.sketches[0].id] : []));
  const [tab, setTab] = useState<'preview' | 'edit'>('preview');
  const [panels, setPanels] = useState<{ doc: boolean; form: boolean }>(() => {
    try { return { doc: true, form: true, ...JSON.parse(kv.getItem('wxp_editall_panels') || '{}') }; } catch { return { doc: true, form: true }; }
  });
  const togglePanel = (k: 'doc' | 'form') => setPanels(prev => {
    const next = { ...prev, [k]: !prev[k] };
    if (!next.doc && !next.form) return prev; // keep at least one visible
    kv.setItem('wxp_editall_panels', JSON.stringify(next));
    return next;
  });
  const docRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const lock = useSplitLock('draft');
  const split = useSplitWidth('draft', () => Math.max(320, (rowRef.current?.clientWidth || window.innerWidth) - 440));
  const formRef = useRef<HTMLDivElement>(null);
  // Live state so the preview updates as fields change
  const liveState: AppState = { ...p.state, draftSketches: p.sketches, draftSettings: p.settings };

  const scrollDocTo = (id: string) => {
    if (lock.locked) return;
    const el = docRef.current?.querySelector(`[data-sketch-ids~="${id}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePageClick = (e: React.MouseEvent) => {
    const page = (e.target as HTMLElement).closest('[data-sketch-ids]');
    const id = page?.getAttribute('data-sketch-ids')?.split(' ')[0];
    if (!id || !p.sketches.some(s => s.id === id)) return;
    setOpen(prev => new Set(prev).add(id));
    setTab('edit');
    setTimeout(() => formRef.current?.querySelector(`[data-section="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const toggle = (id: string) => setOpen(prev => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else { n.add(id); scrollDocTo(id); }
    return n;
  });

  return (
    <div className="fixed inset-0 z-[60] bg-background flex flex-col">
      <div className="shrink-0 h-12 border-b border-border flex items-center gap-2 px-3">
        <Button variant="ghost" size="sm" className="gap-1 text-xs" onClick={p.onBack}>
          <ArrowLeft className="w-4 h-4" /> Back
        </Button>
        <div className="text-sm font-bold">Edit All Pages</div>
        <div className="flex-1" />
        <div className="hidden md:flex items-center gap-1">
          <SplitLockButton locked={lock.locked} onToggle={lock.toggle} className="h-8" />
          <Button variant={panels.doc ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1 text-xs" onClick={() => togglePanel('doc')} title="Show/hide pages">
            <PanelLeft className="w-3.5 h-3.5" /> Pages
          </Button>
          <Button variant={panels.form ? 'secondary' : 'ghost'} size="sm" className="h-8 gap-1 text-xs" onClick={() => togglePanel('form')} title="Show/hide editor">
            <PanelRight className="w-3.5 h-3.5" /> Editor
          </Button>
        </div>
        {p.onPrintPreview && (
          <Button size="sm" className="gap-1 text-xs h-8" onClick={p.onPrintPreview}>
            <Printer className="w-3.5 h-3.5" /> Print Preview / PDF
          </Button>
        )}
      </div>

      <div className="md:hidden shrink-0 grid grid-cols-2 border-b border-border">
        {(['preview', 'edit'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`py-2 text-xs font-semibold capitalize ${tab === t ? 'border-b-2 border-primary text-foreground' : 'text-muted-foreground'}`}>
            {t}
          </button>
        ))}
      </div>

      <div ref={rowRef} className="flex-1 flex min-h-0">
        <div ref={docRef} onClick={handlePageClick}
          className={`${tab === 'preview' ? 'flex' : 'hidden'} ${panels.doc ? 'md:flex' : 'md:hidden'} min-w-0 flex-col ${panels.form ? 'flex-1 md:flex-none md:w-[var(--split-w)]' : 'flex-1'}`} style={{ ['--split-w' as string]: `${split.width}px` }}>
          <SheetViewer sheetSelector="[data-sketch-ids]" toolbarStart={<span className="text-[11px] text-muted-foreground px-1 truncate">Click a page to edit it · Ctrl + scroll to zoom</span>}>
            <DraftSketchPreviewPages state={liveState} />
          </SheetViewer>
        </div>
        {panels.doc && panels.form && <SplitDivider side="left" width={split.width} onWidth={split.setWidth} onReset={() => split.setWidth(null)} />}

        <div ref={formRef}
          className={`${tab === 'edit' ? 'block' : 'hidden'} ${panels.form ? 'md:block' : 'md:hidden'} w-full ${panels.doc ? 'md:flex-1 md:min-w-[320px]' : 'md:flex-1'} shrink border-l border-border overflow-y-auto p-3 space-y-2`}>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Print Package Settings</div>
            <PackageSettingsPanel settings={p.settings} onSettingsChange={p.onSettingsChange} fallbackProjectName={p.state.project.name} />
          </div>
          {p.sketches.map((s, idx) => (
            <div key={s.id} data-section={s.id} className="rounded-lg border border-border bg-card"
              onFocusCapture={() => scrollDocTo(s.id)}>
              <button onClick={() => toggle(s.id)} className="w-full flex items-center gap-2 px-3 py-2 text-left">
                <span className="text-[10px] font-mono font-bold text-muted-foreground">{idx + 1}</span>
                <span className="flex-1 text-xs font-semibold truncate">{s.title || `Sketch ${idx + 1}`}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${open.has(s.id) ? 'rotate-180' : ''}`} />
              </button>
              {open.has(s.id) && (
                <div className="px-1 pb-1">
                  <SketchCard
                    sketch={s} index={idx} total={p.sketches.length}
                    onChange={patch => p.onUpdateSketch(s.id, patch)}
                    onDelete={() => p.onDeleteSketch(s.id)}
                    onMoveUp={() => p.onReorder(idx, idx - 1)}
                    onMoveDown={() => p.onReorder(idx, idx + 1)}
                    onPreview={() => scrollDocTo(s.id)}
                    projectName={p.state.project.name}
                    settings={p.settings}
                    appState={{ ...p.state, draftSketches: p.sketches }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
