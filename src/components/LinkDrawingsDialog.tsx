import { useEffect, useMemo, useState } from 'react';
import { FolderOpen, FileUp, Loader2, Link2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { matchDrawingFiles } from '@/platform/drawingFiles';
import { fsSupported, listProjectFiles, pickFilesFromFolder, workspaceInfo, writeProjectFile } from '@/platform/workspace';
import { withSpinner } from '@/lib/busy';
import type { DrawingEntry } from '@/types';

const ok = (f: { name: string; type?: string }) => /\.(pdf|png|jpe?g|webp)$/i.test(f.name);

interface Props {
  open: boolean; onOpenChange: (o: boolean) => void;
  drawings: DrawingEntry[]; projectName: string;
  /** links: register id (or null = new drawing) + file */
  onApply: (links: { id: string | null; file: File }[]) => Promise<void>;
}

/** Link the real drawing files (PDF/images) from a folder to the register rows — matched by sheet number or title. */
export default function LinkDrawingsDialog({ open, onOpenChange, drawings, projectName, onApply }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [pick, setPick] = useState<Record<string, number>>({});
  const [addRest, setAddRest] = useState(true);
  const [copy, setCopy] = useState(true);
  const [ws, setWs] = useState<{ ready: boolean; name?: string }>({ ready: false });
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => drawings.filter(d => !d.sourceSketchId && !d.id.startsWith('sk:')), [drawings]);

  const load = (list: File[]) => {
    const f = list.filter(ok).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    setFiles(f);
    setPick(matchDrawingFiles(rows.map(r => ({ id: r.id, number: r.number, title: r.title })), f));
  };

  useEffect(() => {
    if (!open) return;
    setFiles([]); setPick({}); setBusy(false);
    workspaceInfo().then(i => { setWs(i); if (i.ready) listProjectFiles(projectName, 'Drawings').then(l => l.length && load(l)); });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseFolder = async () => {
    const list = await pickFilesFromFolder();
    if (list) load(list);
  };

  const used = new Set(Object.values(pick));
  const rest = files.map((f, i) => ({ f, i })).filter(x => !used.has(x.i));
  const count = Object.keys(pick).length;

  const apply = async () => {
    setBusy(true);
    try {
      await withSpinner('Bringing in the drawings…', async () => {
      const links: { id: string | null; file: File }[] = Object.entries(pick).map(([id, i]) => ({ id, file: files[i] }));
      if (addRest) rest.forEach(x => links.push({ id: null, file: x.f }));
      if (copy && ws.ready) for (const l of links) await writeProjectFile(projectName, 'Drawings', l.file.name, l.file, false).catch(() => null);
      await onApply(links);
      });
      onOpenChange(false);
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={o => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Link drawing files</DialogTitle>
          <DialogDescription>Choose the folder with this project's drawings (PDF or pictures). wXp matches each file to a register row by sheet number or title — fix any it got wrong.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {fsSupported() && <Button size="sm" className="gap-1.5" onClick={chooseFolder}><FolderOpen className="w-4 h-4" /> Choose folder…</Button>}
          <label className="inline-flex"><input type="file" multiple accept=".pdf,image/*" className="hidden" onChange={e => { if (e.target.files) load([...e.target.files]); e.target.value = ''; }} />
            <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-input text-sm cursor-pointer hover:bg-muted"><FileUp className="w-4 h-4" /> Choose files…</span></label>
          {ws.ready && <span className="text-[11px] text-muted-foreground self-center">Projects folder: {ws.name} › {projectName || 'Untitled Project'} › Drawings</span>}
        </div>
        <div className="flex-1 min-h-[160px] overflow-y-auto rounded-md border border-border divide-y divide-border">
          {!files.length ? <p className="p-6 text-center text-sm text-muted-foreground">No files chosen yet. Tip: in the file picker press Ctrl+A to select every drawing at once.</p>
            : rows.map(r => (
              <div key={r.id} className="flex items-center gap-2 px-3 py-2 text-xs">
                <span className="w-10 font-mono font-semibold shrink-0">{r.number}</span>
                <span className="w-44 truncate shrink-0" title={r.title}>{r.title}</span>
                <select className="flex-1 min-w-0 h-8 rounded-md border border-input bg-background px-2 text-xs" value={pick[r.id] ?? ''}
                  onChange={e => setPick(p => { const n = { ...p }; if (e.target.value === '') delete n[r.id]; else { const v = +e.target.value; for (const k of Object.keys(n)) if (n[k] === v) delete n[k]; n[r.id] = v; } return n; })}>
                  <option value="">— no file —</option>
                  {files.map((f, i) => <option key={i} value={i}>{f.name}</option>)}
                </select>
              </div>
            ))}
        </div>
        {!!files.length && (
          <div className="space-y-1.5 text-xs">
            <p className="text-muted-foreground">{count} of {rows.length} register rows matched · {rest.length} file{rest.length === 1 ? '' : 's'} left over</p>
            {!!rest.length && <label className="flex items-center gap-2"><Checkbox checked={addRest} onCheckedChange={v => setAddRest(!!v)} /> Add the {rest.length} leftover file{rest.length === 1 ? '' : 's'} as new drawings</label>}
            {ws.ready && <label className="flex items-center gap-2"><Checkbox checked={copy} onCheckedChange={v => setCopy(!!v)} /> Also keep a copy in this project's Drawings folder</label>}
          </div>
        )}
        <DialogFooter>
          <Button disabled={busy || (!count && !(addRest && rest.length))} onClick={apply} className="gap-1.5">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />} Link {count + (addRest ? rest.length : 0) || ''} file{count + (addRest ? rest.length : 0) === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
