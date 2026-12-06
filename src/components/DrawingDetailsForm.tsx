import { isLocalDrawingId } from '@/platform/drawingFiles';
import { useRef, useState } from 'react';
import { Upload, Loader2, CheckCircle2, CloudUpload, ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DrawingEntry, DrawingSettings, PaperSize } from '../types';
import { LayoutToggles } from './DraftPackageSettings';
import { resolveDrawingLayout, hasDrawingFile } from '../lib/drawingSheet';

export const DRAWING_STATUSES: DrawingEntry['status'][] = ['Draft', 'Preliminary', 'For Approval', 'For Construction', 'As Built', 'Final'];

export function statusBadgeClass(status: DrawingEntry['status']) {
  return status === 'For Construction' ? 'bg-success/15 text-success border-success/30'
    : status === 'For Approval' ? 'bg-warning/15 text-warning border-warning/30'
    : status === 'Final' ? 'bg-primary/15 text-primary border-primary/30'
    : status === 'As Built' ? 'bg-chart-5/15 text-chart-5 border-chart-5/30'
    : 'bg-muted text-muted-foreground border-border';
}

interface Props {
  drawing: DrawingEntry;
  settings: DrawingSettings;
  pkgPaper: PaperSize;
  onChange: (patch: Partial<DrawingEntry>) => void;
  onUploadFile: (file: File) => Promise<unknown>;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onDelete?: () => void;
  /** Hide the file section (e.g. inside the fullscreen editor) */
  compact?: boolean;
}

/** Title block fields for one drawing + its file. Shared by the card dialog, Edit All and the editor sidebar. */
export default function DrawingDetailsForm({ drawing: d, settings, pkgPaper, onChange, onUploadFile, onRefresh, isRefreshing, onDelete, compact }: Props) {
  const lay = resolveDrawingLayout(d, settings, pkgPaper);
  const id = (k: string) => `dwg-${k}-${d.id}`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[88px_1fr] gap-2">
        <Field label="Dwg No." htmlFor={id('num')}><Input id={id('num')} value={d.number} onChange={e => onChange({ number: e.target.value })} className="h-8 text-xs font-mono" /></Field>
        <Field label="Title" htmlFor={id('title')}><Input id={id('title')} value={d.title} onChange={e => onChange({ title: e.target.value })} placeholder="e.g. Floor Plan" className="h-8 text-xs" /></Field>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Revision" htmlFor={id('rev')}><Input id={id('rev')} value={d.revision} onChange={e => onChange({ revision: e.target.value })} className="h-8 text-xs font-mono" /></Field>
        <Field label="Scale" htmlFor={id('scale')}><Input id={id('scale')} value={d.scale || ''} onChange={e => onChange({ scale: e.target.value })} placeholder="1:100" className="h-8 text-xs font-mono" /></Field>
        <Field label="Date" htmlFor={id('date')}><Input id={id('date')} type="date" value={d.date} onChange={e => onChange({ date: e.target.value })} className="h-8 text-xs" /></Field>
      </div>
      <Field label="Status">
        <Select value={d.status} onValueChange={v => onChange({ status: v as DrawingEntry['status'] })}>
          <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>{DRAWING_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <div className="space-y-1">
        <Label className="text-[11px] text-muted-foreground">Sheet layout</Label>
        {settings.uniformLayout ? (
          <p className="text-[10px] text-muted-foreground">{lay.paperSize} {lay.orientation} — set for all sheets in Package settings.</p>
        ) : (
          <LayoutToggles paperSize={lay.paperSize} orientation={lay.orientation} onChange={p => onChange(p)} />
        )}
      </div>
      {!compact && !d.sourceSketchId && <FileSection drawing={d} onUploadFile={onUploadFile} onChange={onChange} onRefresh={onRefresh} isRefreshing={isRefreshing} />}
      {onDelete && (
        <div className="flex justify-end pt-1 border-t border-border">
          <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive hover:text-destructive gap-1" onClick={onDelete}>
            <Trash2 className="w-3.5 h-3.5" /> Delete drawing
          </Button>
        </div>
      )}
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return <div className="space-y-1 min-w-0"><Label htmlFor={htmlFor} className="text-[11px] text-muted-foreground">{label}</Label>{children}</div>;
}

function FileSection({ drawing: d, onUploadFile, onChange, onRefresh, isRefreshing }: Pick<Props, 'drawing' | 'onUploadFile' | 'onChange' | 'onRefresh' | 'isRefreshing'>) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const run = async (f?: File) => {
    if (!f || !(f.type.startsWith('image/') || f.type === 'application/pdf')) return;
    setBusy(true);
    try { await onUploadFile(f); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-1.5 pt-2 border-t border-border">
      <input ref={fileRef} type="file" accept="image/*,.pdf" className="hidden" onChange={e => { run(e.target.files?.[0]); e.target.value = ''; }} />
      <Label className="text-[11px] text-muted-foreground">Drawing file</Label>
      {hasDrawingFile(d) ? (
        <div className="flex items-center gap-2 flex-wrap">
          {busy ? <span className="flex items-center gap-1 text-[11px] text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Uploading…</span>
            : d.driveFileId ? <span className="flex items-center gap-1 text-[11px] text-success"><CheckCircle2 className="w-3 h-3" /> {isLocalDrawingId(d.driveFileId) ? 'Saved on this device' : 'File missing — link it'}</span>
            : <span className="flex items-center gap-1 text-[11px] text-warning"><CloudUpload className="w-3 h-3 animate-pulse" /> Saving…</span>}
          <div className="flex-1" />
          {d.driveFileId && !isLocalDrawingId(d.driveFileId) && (
            <Button asChild variant="ghost" size="sm" className="h-7 text-xs gap-1">
              <a href={`https://drive.google.com/file/d/${d.driveFileId}/view`} target="_blank" rel="noopener noreferrer"><ExternalLink className="w-3 h-3" /> Drive</a>
            </Button>
          )}
          {d.driveFileId && onRefresh && (
            <Button variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={onRefresh} disabled={isRefreshing}>
              {isRefreshing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />} Refresh
            </Button>
          )}
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => fileRef.current?.click()} disabled={busy}>Replace</Button>
          <Button variant="ghost" size="sm" className="h-7 text-xs text-destructive hover:text-destructive"
            onClick={() => onChange({ fileUrl: undefined, fileType: undefined, driveFileId: undefined, thumbnailUrl: undefined, previewDataUrl: undefined, previewPosition: undefined })}>
            Remove
          </Button>
        </div>
      ) : (
        <button type="button" onClick={() => fileRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={e => { e.preventDefault(); setOver(false); run(e.dataTransfer.files?.[0]); }}
          className={`w-full border-2 border-dashed rounded-lg p-4 text-center transition-colors ${over ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
          {busy ? <span className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</span> : (
            <span className="block space-y-1">
              <Upload className="w-5 h-5 mx-auto text-muted-foreground" />
              <span className="block text-xs text-muted-foreground">Drop a drawing here or click to browse</span>
              <span className="block text-[10px] text-muted-foreground">Image or PDF</span>
            </span>
          )}
        </button>
      )}
    </div>
  );
}
