import { useLayoutEffect, useRef, useState } from 'react';
import { Upload, Printer, Trash2, Image, PenTool, Pencil, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, RotateCcw, Settings2, LayoutTemplate, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { useUpload } from '@/platform/upload';
import { AppState, CoverArea, CoverLayout, CoverPageData, CoverSettings, PaperSize, PrintSheet, coverPageDims, resolveCoverSettings } from '../types';
import SignaturePad from './SignaturePad';
import MobileEditDialog from './MobileEditDialog';
import CoverSheet from './CoverSheet';
import SheetViewer from './SheetViewer';
import { SplitDivider, useSplitWidth, useSplitLock, SplitLockButton } from './SplitDivider';
import { mergedDrawings } from '../lib/sketchDrawings';
import { useRevealField } from '../lib/focusRecord';

interface Props {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
  onPrintSheet?: (s: PrintSheet) => void;
}

const MM = 3.7795;
const LAYOUTS: { id: CoverLayout; label: string; hint: string }[] = [
  { id: 'classic', label: 'Classic', hint: 'Navy & gold, render on top' },
  { id: 'fullbleed', label: 'Full-bleed render', hint: 'Render fills the page, text over it' },
  { id: 'minimal', label: 'Minimal', hint: 'White page, plain type' },
];
type ShowKey = keyof CoverSettings['show'];

function useCover({ state, onChange }: Props) {
  const cp = state.coverPage;
  const cs = resolveCoverSettings(cp);
  const setCover = (p: Partial<CoverPageData>) => onChange({ coverPage: { ...state.coverPage, ...p } });
  const setSettings = (p: Partial<CoverSettings>) => setCover({ coverSettings: { ...cs, ...p } });
  const setShow = (k: ShowKey, v: boolean) => setSettings({ show: { ...cs.show, [k]: v } });
  const setRender = (r: CoverSettings['render']) => setSettings({ render: r });
  return { cp, cs, setCover, setSettings, setShow, setRender };
}

export default function CoverPageEditor(props: Props) {
  return props.state.viewMode === 'mobile' ? <MobileCoverEditor {...props} /> : <DesktopCoverEditor {...props} />;
}

/* ───────────────────────── Desktop: split view ───────────────────────── */

function DesktopCoverEditor(props: Props) {
  const { state, onChange, onPrintSheet } = props;
  const c = useCover(props);
  const [active, setActive] = useState<CoverArea | null>(null);
  const [open, setOpen] = useState<Set<CoverArea>>(new Set(['branding', 'description', 'render']));
  const previewRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Partial<Record<CoverArea, HTMLDivElement | null>>>({});

  const rowRef = useRef<HTMLDivElement>(null);
  const lock = useSplitLock('cover');
  const split = useSplitWidth('cover', () => Math.round((rowRef.current?.clientWidth || window.innerWidth) * 0.56));
  const [focusReq, setFocusReq] = useState<{ selector: string; tick: number } | null>(null);
  const focusFromSection = (a: CoverArea) => {
    setActive(a);
    if (lock.locked) return;
    setFocusReq(f => ({ selector: `[data-cover-area="${a}"]`, tick: (f?.tick || 0) + 1 }));
  };
  const focusFromPage = (a: CoverArea) => {
    setActive(a);
    setOpen(o => new Set(o).add(a));
    setTimeout(() => sectionRefs.current[a]?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const toggle = (a: CoverArea) => setOpen(o => { const n = new Set(o); n.has(a) ? n.delete(a) : n.add(a); return n; });
  useRevealField(f => { const a = coverAreaOfField(f); if (a) { setActive(a); setOpen(o => new Set(o).add(a)); } });

  return (
    <div className="h-full min-h-0 flex flex-col overflow-hidden">
      <Toolbar {...c} paperSize={state.paperSize} onPaper={v => onChange({ paperSize: v })} onPrint={onPrintSheet ? () => onPrintSheet('cover') : undefined} />
      <div className="flex justify-end px-3 py-1 border-b border-border/40 bg-card/60 shrink-0"><SplitLockButton locked={lock.locked} onToggle={lock.toggle} /></div>
      <div ref={rowRef} className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <div ref={previewRef} data-tour="cover-preview" className="min-h-[50vh] lg:min-h-0 shrink-0 lg:border-r border-border w-full lg:w-[var(--split-w)]" style={{ ['--split-w' as string]: `${split.width}px` }}>
          <SheetViewer sheetSelector="[data-sheet]" focus={focusReq ?? undefined} initialFit="page"
            toolbarStart={<span className="text-[11px] text-muted-foreground truncate px-1">Click a part to edit · drag the render to move it · Ctrl + scroll to zoom</span>}>
            <RealCover state={state} highlight={active} onAreaClick={focusFromPage} onRenderChange={c.setRender} />
          </SheetViewer>
        </div>
        <SplitDivider side="left" width={split.width} onWidth={split.setWidth} onReset={() => split.setWidth(null)} />
        <div className="flex-1 min-w-0 min-h-0 overflow-auto p-3 space-y-2.5" data-tour="cover-sections">
          <SectionShell refFn={el => (sectionRefs.current.branding = el)} area="branding" title="Company Branding" active={active} open={open} onToggle={toggle} onFocus={focusFromSection}
            show={c.cs.show.logo} onShow={v => c.setShow('logo', v)} showLabel="Logo">
            <BrandingFields {...c} />
          </SectionShell>
          <SectionShell refFn={el => (sectionRefs.current.description = el)} area="description" title="Project Description" active={active} open={open} onToggle={toggle} onFocus={focusFromSection}
            show={c.cs.show.description} onShow={v => c.setShow('description', v)}>
            <DescriptionField {...c} />
          </SectionShell>
          <SectionShell refFn={el => (sectionRefs.current.render = el)} area="render" title="3D Render" active={active} open={open} onToggle={toggle} onFocus={focusFromSection}
            show={c.cs.show.render} onShow={v => c.setShow('render', v)}>
            <RenderFields {...c} />
          </SectionShell>
          <SectionShell refFn={el => (sectionRefs.current.contact = el)} area="contact" title="Contact Information" active={active} open={open} onToggle={toggle} onFocus={focusFromSection}
            show={c.cs.show.contact} onShow={v => c.setShow('contact', v)}>
            <ContactFields {...c} />
          </SectionShell>
          <SectionShell refFn={el => (sectionRefs.current.signature = el)} area="signature" title="Digital Signature" dataField="cover.signature" active={active} open={open} onToggle={toggle} onFocus={focusFromSection}
            show={c.cs.show.signature} onShow={v => c.setShow('signature', v)}>
            <SignatureFields {...c} />
          </SectionShell>
          <SectionShell refFn={el => (sectionRefs.current.drawings = el)} area="drawings" title="Attached Drawings" active={active} open={open} onToggle={toggle} onFocus={focusFromSection}
            show={c.cs.show.drawings} onShow={v => c.setShow('drawings', v)}>
            <DrawingsList state={state} />
          </SectionShell>
        </div>
      </div>
    </div>
  );
}

function Toolbar({ cs, setSettings, paperSize, onPaper, onPrint }: ReturnType<typeof useCover> & { paperSize: PaperSize; onPaper: (v: PaperSize) => void; onPrint?: () => void }) {
  return (
    <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 py-2 border-b border-border bg-card/50" data-tour="cover-toolbar">
      <LayoutPicker value={cs.layout} onChange={layout => setSettings({ layout })} />
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
            <Settings2 className="w-3.5 h-3.5" /> {paperSize} · {cs.orientation === 'landscape' ? 'Landscape' : 'Portrait'}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 space-y-3">
          <PageSettings cs={cs} setSettings={setSettings} paperSize={paperSize} onPaper={onPaper} />
        </PopoverContent>
      </Popover>
      {onPrint && (
        <Button size="sm" className="h-8 gap-1.5 text-xs ml-auto md:hidden" onClick={onPrint}>
          <Printer className="w-3.5 h-3.5" /> Print / PDF
        </Button>
      )}
    </div>
  );
}

function PageSettings({ cs, setSettings, paperSize, onPaper }: { cs: CoverSettings; setSettings: (p: Partial<CoverSettings>) => void; paperSize: PaperSize; onPaper: (v: PaperSize) => void }) {
  return (
    <>
      <Seg label="Paper size" value={paperSize} options={[['A4', 'A4'], ['A3', 'A3']]} onChange={v => onPaper(v as PaperSize)} />
      <Seg label="Orientation" value={cs.orientation} options={[['landscape', 'Landscape'], ['portrait', 'Portrait']]} onChange={v => setSettings({ orientation: v as CoverSettings['orientation'] })} />
    </>
  );
}

function Seg({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{label}</Label>
      <div className="grid grid-cols-2 gap-1 bg-muted/60 rounded-md p-0.5">
        {options.map(([v, l]) => (
          <Button key={v} type="button" size="sm" variant={value === v ? 'default' : 'ghost'} className="h-7 text-xs" onClick={() => onChange(v)}>{l}</Button>
        ))}
      </div>
    </div>
  );
}

function LayoutPicker({ value, onChange }: { value: CoverLayout; onChange: (v: CoverLayout) => void }) {
  return (
    <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Cover layout" data-tour="cover-layout">
      {LAYOUTS.map(l => (
        <button key={l.id} type="button" role="radio" aria-checked={value === l.id} title={l.hint} onClick={() => onChange(l.id)}
          className={cn('flex items-center gap-2 rounded-md border px-1.5 py-1 text-xs transition-colors',
            value === l.id ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted/50')}>
          <LayoutThumb id={l.id} />
          <span className="font-medium pr-1 hidden xl:inline">{l.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Tiny drawing of each layout */
function LayoutThumb({ id }: { id: CoverLayout }) {
  if (id === 'classic') return (
    <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
      <rect width="34" height="24" rx="2" fill="#0f2b46" /><rect width="34" height="14" rx="2" fill="#3b6a8f" />
      <rect x="3" y="10" width="12" height="2" fill="#fff" /><rect x="3" y="16" width="10" height="1.5" fill="#d4b86a" /><rect x="18" y="16" width="12" height="1.5" fill="#d4b86a" />
      <rect y="20" width="34" height="4" fill="#f7f5f2" />
    </svg>
  );
  if (id === 'fullbleed') return (
    <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
      <rect width="34" height="24" rx="2" fill="#4c7a9e" /><rect y="12" width="34" height="12" fill="#0f2b46" opacity="0.75" />
      <rect x="3" y="11" width="16" height="2.5" fill="#fff" /><rect x="3" y="15.5" width="28" height="4" rx="1" fill="#0a1928" opacity="0.7" />
      <rect y="21" width="34" height="3" fill="#f7f5f2" />
    </svg>
  );
  return (
    <svg width="34" height="24" viewBox="0 0 34 24" aria-hidden="true">
      <rect x="0.5" y="0.5" width="33" height="23" rx="2" fill="#fff" stroke="#ccc" />
      <rect x="3" y="3" width="8" height="2" fill="#111" /><rect x="3" y="7" width="14" height="2.5" fill="#111" />
      <rect x="3" y="11" width="14" height="9" rx="1" fill="#ddd" /><rect x="19" y="11" width="12" height="1.5" fill="#999" /><rect x="19" y="14" width="10" height="1.5" fill="#999" />
    </svg>
  );
}

/** The cover at real size — the split-view SheetViewer scales it. */
function RealCover({ state, highlight, onAreaClick, onRenderChange }: { state: AppState; highlight?: CoverArea | null; onAreaClick?: (a: CoverArea) => void; onRenderChange?: (r: CoverSettings['render']) => void }) {
  const dims = coverPageDims(state.paperSize, resolveCoverSettings(state.coverPage).orientation);
  return (
    <div data-sheet="cover" className="shadow-lg ring-1 ring-border overflow-hidden bg-white" style={{ width: dims.w * MM, height: dims.h * MM }}>
      <CoverSheet state={state} paperSize={state.paperSize} highlight={highlight} onAreaClick={onAreaClick} onRenderChange={onRenderChange} />
    </div>
  );
}

/** Fits the real-size cover page to the available width. */
function ScaledCover({ state, highlight, onAreaClick, onRenderChange }: { state: AppState; highlight?: CoverArea | null; onAreaClick?: (a: CoverArea) => void; onRenderChange?: (r: CoverSettings['render']) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  const dims = coverPageDims(state.paperSize, resolveCoverSettings(state.coverPage).orientation);
  useLayoutEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const pageW = dims.w * MM, pageH = dims.h * MM;
  const portrait = dims.h > dims.w;
  // Portrait pages are capped so the whole page stays in view
  const sc = (portrait ? Math.min(w, w * 0.7, 560) : w) / pageW;
  return (
    <div ref={box} className="w-full">
      <div className="mx-auto shadow-lg ring-1 ring-border overflow-hidden bg-white" style={{ width: pageW * sc, height: pageH * sc }}>
        <div style={{ width: pageW, height: pageH, transform: `scale(${sc})`, transformOrigin: 'top left' }}>
          <CoverSheet state={state} paperSize={state.paperSize} highlight={highlight} onAreaClick={onAreaClick} onRenderChange={onRenderChange} />
        </div>
      </div>
    </div>
  );
}

/** Which cover section holds a pre-flight field like "cover.contactEmail". */
function coverAreaOfField(f: string): CoverArea | null {
  if (!f.startsWith('cover.')) return null;
  const k = f.slice(6);
  if (/^contact/.test(k)) return 'contact';
  if (k === 'signature') return 'signature';
  if (k === 'companyName' || k === 'logo') return 'branding';
  if (k === 'projectDescription') return 'description';
  return null;
}

function SectionShell({ area, title, active, open, onToggle, onFocus, show, onShow, showLabel = 'Show', refFn, dataField, children }: {
  area: CoverArea; title: string; active: CoverArea | null; open: Set<CoverArea>; onToggle: (a: CoverArea) => void; onFocus: (a: CoverArea) => void;
  show: boolean; onShow: (v: boolean) => void; showLabel?: string; refFn: (el: HTMLDivElement | null) => void; dataField?: string; children: React.ReactNode;
}) {
  const isOpen = open.has(area);
  return (
    <div ref={refFn} data-field={dataField} data-tour={`cover-${area}`} onFocusCapture={() => onFocus(area)}
      className={cn('bg-card border rounded-xl shadow-sm transition-colors scroll-mt-3', active === area ? 'border-primary ring-1 ring-primary/30' : 'border-border/60')}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <button type="button" className="flex-1 flex items-center gap-2 text-left" onClick={() => { onToggle(area); onFocus(area); }} aria-expanded={isOpen}>
          {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          <span className="text-[13px] font-bold uppercase tracking-wider text-foreground">{title}</span>
          {!show && <Badge variant="secondary" className="text-[10px] h-5">Hidden</Badge>}
        </button>
        <Label className="text-[11px] text-muted-foreground flex items-center gap-1.5 cursor-pointer">
          {showLabel}
          <Switch checked={show} onCheckedChange={onShow} aria-label={`${showLabel} — ${title}`} />
        </Label>
      </div>
      {isOpen && <div className={cn('px-3 pb-3 pt-1 border-t border-border/50', !show && 'opacity-60')}>{children}</div>}
    </div>
  );
}

/* ───────────────────────── Section fields (shared desktop + mobile) ───────────────────────── */

type C = ReturnType<typeof useCover>;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{label}</Label>{children}</div>;
}

function BrandingFields({ cp, setCover }: C) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
      <Field label="Company Name"><Input data-field="cover.companyName" value={cp.companyName} onChange={e => setCover({ companyName: e.target.value })} className="h-10" /></Field>
      <Field label="Logo"><ImageUpload url={cp.logoUrl} onUrl={url => setCover({ logoUrl: url })} label="Upload Logo" /></Field>
    </div>
  );
}

function DescriptionField({ cp, setCover }: C) {
  return (
    <div className="pt-2 space-y-1.5">
      <p className="text-xs text-muted-foreground">Project scope, building type, or notes for the cover.</p>
      <Textarea data-field="cover.projectDescription" value={cp.projectDescription} onChange={e => setCover({ projectDescription: e.target.value })} rows={4} className="text-sm min-h-[90px]"
        placeholder="e.g. Proposed 3-bedroom residential dwelling at Lot 5, Section 10, Waigani..." />
    </div>
  );
}

function RenderFields({ cp, cs, setCover, setRender }: C) {
  const r = cs.render;
  const nudge = (dx: number, dy: number) => setRender({ ...r, x: Math.max(-100, Math.min(100, r.x + dx)), y: Math.max(-100, Math.min(100, r.y + dy)) });
  return (
    <div className="pt-2 space-y-3">
      <ImageUpload url={cp.renderImageUrl} onUrl={url => setCover({ renderImageUrl: url, coverSettings: { ...cs, render: { x: 0, y: 0, zoom: 1 } } })} label="Upload 3D Render" />
      {cp.renderImageUrl && (
        <div className="space-y-3 rounded-lg bg-muted/40 p-3">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider w-10">Zoom</span>
            <Slider value={[r.zoom]} min={1} max={4} step={0.05} onValueChange={([z]) => setRender({ ...r, zoom: z })} className="flex-1" aria-label="Render zoom" />
            <span className="text-xs tabular-nums w-10 text-right">{Math.round(r.zoom * 100)}%</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="grid grid-cols-3 gap-1 w-[104px]">
              <span /><Button variant="outline" size="icon" className="h-8 w-8" onClick={() => nudge(0, -5)} aria-label="Move up"><ChevronUp className="w-4 h-4" /></Button><span />
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => nudge(-5, 0)} aria-label="Move left"><ChevronLeft className="w-4 h-4" /></Button>
              <span />
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => nudge(5, 0)} aria-label="Move right"><ChevronRight className="w-4 h-4" /></Button>
              <span /><Button variant="outline" size="icon" className="h-8 w-8" onClick={() => nudge(0, 5)} aria-label="Move down"><ChevronDown className="w-4 h-4" /></Button><span />
            </div>
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={() => setRender({ x: 0, y: 0, zoom: 1 })}>
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">Or drag the render on the page; scroll or pinch to zoom.</p>
        </div>
      )}
    </div>
  );
}

function ContactFields({ cp, setCover }: C) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
      <Field label="Phone"><Input data-field="cover.contactPhone" value={cp.contactPhone} onChange={e => setCover({ contactPhone: e.target.value })} placeholder="+675 ..." className="h-10" /></Field>
      <Field label="Email"><Input data-field="cover.contactEmail" type="email" value={cp.contactEmail} onChange={e => setCover({ contactEmail: e.target.value })} placeholder="info@..." className="h-10" /></Field>
      <Field label="Address"><Input data-field="cover.contactAddress" value={cp.contactAddress} onChange={e => setCover({ contactAddress: e.target.value })} placeholder="City, Province" className="h-10" /></Field>
    </div>
  );
}

function SignatureFields({ cp, setCover }: C) {
  const [pad, setPad] = useState(false);
  return (
    <div className="pt-2 space-y-3">
      <div className="flex items-center gap-3">
        <Switch checked={cp.useDigitalSignature} onCheckedChange={v => setCover({ useDigitalSignature: v })} id="cv-digsig" />
        <Label htmlFor="cv-digsig" className="text-sm text-muted-foreground">Sign digitally (otherwise sign by hand after printing)</Label>
      </div>
      {cp.useDigitalSignature && !pad && (cp.signature ? (
        <div className="flex items-center gap-3">
          <div className="border border-border rounded-lg p-2 bg-white"><img src={cp.signature} alt="Signature" className="h-10 object-contain" /></div>
          <Button variant="outline" size="sm" className="text-xs h-7 gap-1" onClick={() => setPad(true)}><PenTool className="w-3 h-3" /> Edit</Button>
          <Button variant="ghost" size="sm" className="text-xs h-7 text-destructive" onClick={() => setCover({ signature: '' })}><Trash2 className="w-3 h-3" /> Remove</Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5" onClick={() => setPad(true)}><PenTool className="w-3 h-3" /> Draw Signature</Button>
      ))}
      {cp.useDigitalSignature && pad && <SignaturePad value={cp.signature} onChange={sig => { setCover({ signature: sig }); setPad(false); }} />}
    </div>
  );
}

function DrawingsList({ state }: { state: AppState }) {
  if (mergedDrawings(state).length === 0) {
    return <p className="text-xs text-muted-foreground pt-2">No drawings yet. Drawings you add in the Drawing Register are listed on the cover automatically.</p>;
  }
  return (
    <div className="pt-2 space-y-1.5">
      <p className="text-xs text-muted-foreground">Listed from the Drawing Register — edit them in the Drawings tab.</p>
      <div className="divide-y divide-border/50 text-xs">
        {mergedDrawings(state).map(d => (
          <div key={d.id} className="flex items-center gap-2 py-1.5">
            <span className="font-mono w-16 shrink-0">{d.number}</span>
            <span className="flex-1 truncate">{d.title || '—'}</span>
            <span className="font-mono text-muted-foreground">{d.revision}</span>
            <Badge variant="outline" className={cn('text-[10px] font-medium',
              d.status === 'For Construction' ? 'text-success border-success/40' :
              d.status === 'For Approval' ? 'text-warning border-warning/40' :
              d.status === 'Final' ? 'text-info border-info/40' : 'text-muted-foreground')}>{d.status}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}

function ImageUpload({ url, onUrl, label }: { url: string; onUrl: (url: string) => void; label: string }) {
  const { upload, isUploading } = useUpload();
  const ref = useRef<HTMLInputElement>(null);
  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try { const { url: u } = await upload(file); onUrl(u); }
    catch { import('sonner').then(({ toast }) => toast.error('Upload failed — please try again')); }
  };
  return (
    <div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      {url ? (
        <div className="flex items-center gap-2">
          <img src={url} alt="" className="h-9 w-14 object-cover rounded border border-border/60" />
          <Button variant="outline" size="sm" className="text-xs h-7 gap-1" onClick={() => ref.current?.click()} disabled={isUploading}>
            <Upload className="w-3 h-3" /> {isUploading ? 'Uploading…' : 'Replace'}
          </Button>
          <Button variant="ghost" size="sm" className="text-xs h-7 text-destructive" onClick={() => onUrl('')}><Trash2 className="w-3 h-3" /> Remove</Button>
        </div>
      ) : (
        <Button variant="outline" size="sm" className="text-xs h-8 gap-1.5" onClick={() => ref.current?.click()} disabled={isUploading}>
          <Image className="w-3 h-3" /> {isUploading ? 'Uploading…' : label}
        </Button>
      )}
    </div>
  );
}

/* ───────────────────────── Mobile: Preview / Edit tabs ───────────────────────── */

function MobileCoverEditor(props: Props) {
  const { state, onChange } = props;
  const c = useCover(props);
  const { cp, cs } = c;
  const [tab, setTab] = useState('edit'); // phone Edit mode opens straight on the editor (View shows the finished page)
  const [edit, setEdit] = useState<CoverArea | 'layout' | null>(null);
  const close = (v: boolean) => { if (!v) setEdit(null); };
  const tapArea = (a: CoverArea) => setEdit(a);
  useRevealField(f => { const a = coverAreaOfField(f); if (a) { setTab('edit'); setEdit(a); } });


  return (
    <Tabs value={tab} onValueChange={setTab} className="flex flex-col">
      <TabsList className="mx-3 mt-3 grid grid-cols-2 h-auto" data-tour="cover-preview">
        <TabsTrigger value="preview" className="gap-1.5 whitespace-nowrap min-w-0"><Eye className="w-3.5 h-3.5 shrink-0" /> Tap the page</TabsTrigger>
        <TabsTrigger value="edit" className="gap-1.5 whitespace-nowrap min-w-0"><Pencil className="w-3.5 h-3.5 shrink-0" /> List</TabsTrigger>
      </TabsList>
      <TabsContent value="preview" className="p-3 space-y-2">
        <ScaledCover state={state} onAreaClick={tapArea} onRenderChange={c.setRender} />
        <p className="text-[11px] text-muted-foreground text-center">Tap a part of the page to edit it · drag or pinch the render to place it</p>
      </TabsContent>
      <TabsContent value="edit" className="p-3 space-y-2" data-tour="cover-sections">
        <CvMobileCard tour="cover-layout" title="Layout & Page" onEdit={() => setEdit('layout')}>
          <div className="text-xs text-foreground">{LAYOUTS.find(l => l.id === cs.layout)?.label} · {state.paperSize} {cs.orientation}</div>
        </CvMobileCard>
        <CvMobileCard tour="cover-branding" title="Company Branding" onEdit={() => setEdit('branding')}>
          <div className="text-xs text-foreground">{cp.companyName || '—'}</div>
          {cp.logoUrl && <div className="text-[10px] text-muted-foreground">Logo set ✓{cs.show.logo ? '' : ' (hidden)'}</div>}
        </CvMobileCard>
        <CvMobileCard title="Project Description" onEdit={() => setEdit('description')}>
          <div className="text-xs text-muted-foreground line-clamp-2">{cp.projectDescription || 'No description'}</div>
        </CvMobileCard>
        <CvMobileCard tour="cover-render" title="3D Render" onEdit={() => setEdit('render')}>
          <div className="text-xs text-muted-foreground">{cp.renderImageUrl ? 'Image set ✓' : 'No image'}{cs.show.render ? '' : ' (hidden)'}</div>
        </CvMobileCard>
        <CvMobileCard tour="cover-contact" title="Contact Info" onEdit={() => setEdit('contact')}>
          <div className="text-[10px] text-muted-foreground">{cp.contactPhone || '—'} · {cp.contactEmail || '—'}</div>
        </CvMobileCard>
        <CvMobileCard tour="cover-signature" title="Signature" onEdit={() => setEdit('signature')}>
          <div className="text-[10px] text-muted-foreground">{cp.useDigitalSignature ? (cp.signature ? '✓ Signed' : 'Not signed') : 'Manual'}</div>
        </CvMobileCard>
        <CvMobileCard title="Attached Drawings" onEdit={() => setEdit('drawings')}>
          <div className="text-[10px] text-muted-foreground">{mergedDrawings(state).length} drawing(s){cs.show.drawings ? '' : ' (hidden)'}</div>
        </CvMobileCard>
      </TabsContent>

      <MobileEditDialog open={edit === 'layout'} onOpenChange={close} title="Layout & Page">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5"><LayoutTemplate className="w-3.5 h-3.5" /> Layout</Label>
            <div className="grid gap-1.5">
              {LAYOUTS.map(l => (
                <Button key={l.id} variant={cs.layout === l.id ? 'default' : 'outline'} className="h-auto justify-start gap-3 py-2" onClick={() => c.setSettings({ layout: l.id })}>
                  <LayoutThumb id={l.id} />
                  <span className="text-left"><span className="block text-sm font-medium">{l.label}</span><span className="block text-[11px] opacity-75">{l.hint}</span></span>
                </Button>
              ))}
            </div>
          </div>
          <PageSettings cs={cs} setSettings={c.setSettings} paperSize={state.paperSize} onPaper={v => onChange({ paperSize: v })} />
        </div>
      </MobileEditDialog>
      <MobileEditDialog open={edit === 'branding'} onOpenChange={close} title="Company Branding"><CvShowRow c={c} k="logo" label="Show logo" /><BrandingFields {...c} /></MobileEditDialog>
      <MobileEditDialog open={edit === 'description'} onOpenChange={close} title="Project Description"><CvShowRow c={c} k="description" /><DescriptionField {...c} /></MobileEditDialog>
      <MobileEditDialog open={edit === 'render'} onOpenChange={close} title="3D Render"><CvShowRow c={c} k="render" /><RenderFields {...c} /></MobileEditDialog>
      <MobileEditDialog open={edit === 'contact'} onOpenChange={close} title="Contact Information"><CvShowRow c={c} k="contact" /><ContactFields {...c} /></MobileEditDialog>
      <MobileEditDialog open={edit === 'signature'} onOpenChange={close} title="Signature"><CvShowRow c={c} k="signature" /><SignatureFields {...c} /></MobileEditDialog>
      <MobileEditDialog open={edit === 'drawings'} onOpenChange={close} title="Attached Drawings"><CvShowRow c={c} k="drawings" /><DrawingsList state={state} /></MobileEditDialog>
    </Tabs>
  );
}

function CvMobileCard({ title, onEdit, children, tour }: { title: string; onEdit: () => void; children: React.ReactNode; tour?: string }) {
  return (
    <button type="button" data-tour={tour} className="bg-card rounded-lg border border-border/60 p-3 active:bg-muted/40 transition-colors w-full text-left" onClick={onEdit}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.1em]">{title}</span>
        <Pencil className="w-3 h-3 text-muted-foreground" aria-hidden="true" />
      </div>
      {children}
    </button>
  );
}

function CvShowRow({ k, label = 'Show on cover', c }: { k: ShowKey; label?: string; c: C }) {
  return (
    <div className="flex items-center justify-between pb-2 mb-2 border-b border-border/50">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Switch checked={c.cs.show[k]} onCheckedChange={v => c.setShow(k, v)} />
    </div>
  );
}
