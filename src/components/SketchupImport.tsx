/**
 * v6.2 Update from SketchUp: read the wXp take-off file (from the project folder, or picked by hand),
 * show what changes, then write the "From SketchUp" element. Hand-added rows, other elements and BOQ rows
 * are never removed. New items can go straight to the BOQ; items with no price are flagged "Price missing".
 */
import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Box, FileUp, FolderOpen, FolderPlus, RefreshCw } from 'lucide-react';
import { AppState } from '@/types';
import { TakeoffState } from '@/takeoff/model';
import { computeTakeoff } from '@/takeoff/engine';
import { addRowsToBoq, flagMissingPrices } from '@/takeoff/boq';
import { applyImport, diffImport, parseSuFile, suElement, SuDiff, SuFile, SuFileError, SuRow } from '@/takeoff/sketchup';
import { chooseWorkspace, createProjectFolder, newestTakeoffFile, projectFolderExists, workspaceInfo, WorkspaceInfo } from '@/platform/workspace';

const when = (ms?: number) => (ms ? new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

export default function SketchupImport({ open, onOpenChange, state, t, onChange }: {
  open: boolean; onOpenChange: (o: boolean) => void; state: AppState; t: TakeoffState; onChange: (p: Partial<AppState>) => void;
}) {
  const name = state.project?.name || 'Untitled Project';
  const [ws, setWs] = useState<WorkspaceInfo>({ supported: true, ready: false });
  const [hasFolder, setHasFolder] = useState(false);
  const [found, setFound] = useState<File | null>(null);
  const [loaded, setLoaded] = useState<{ file: SuFile; diff: SuDiff; name: string; modified: number } | null>(null);
  const [err, setErr] = useState('');
  const [toBoq, setToBoq] = useState(true);
  const [done, setDone] = useState('');
  const pick = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    const i = await workspaceInfo();
    setWs(i);
    const has = i.ready ? await projectFolderExists(name) : false;
    setHasFolder(has);
    setFound(has ? await newestTakeoffFile(name) : null);
  };
  useEffect(() => { if (open) { setLoaded(null); setErr(''); setDone(''); refresh(); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const read = async (f: File) => {
    setErr(''); setDone('');
    try {
      const file = parseSuFile(await f.text());
      const old: SuRow[] = (suElement(t)?.params.rows || []) as SuRow[];
      setLoaded({ file, diff: diffImport(old, file), name: f.name, modified: f.lastModified });
    } catch (e) { setLoaded(null); setErr(e instanceof SuFileError ? e.message : 'This file could not be read.'); }
  };
  const create = async () => {
    const p = await createProjectFolder(name, {});
    if (!p) { setErr('The wXp folder is not ready. Choose it first (File ▸ wXp folder).'); return; }
    setDone(`Project folder ready: ${p}. In SketchUp, wXp panel ▸ Take-off ▸ Set project folder, and pick this folder.`);
    refresh();
  };
  const apply = () => {
    if (!loaded) return;
    const t2 = applyImport(t, loaded.diff, loaded.name, loaded.file, loaded.modified);
    const patch: Partial<AppState> = { takeoff: t2 };
    let added = 0, flagged = 0;
    if (toBoq) {
      const rows = computeTakeoff(t2).summary.filter(r => r.key.startsWith('su.') && !r.info && r.order > 0);
      const next = { ...state, takeoff: t2 };
      const res = addRowsToBoq(next, rows);
      added = res.added;
      const f = flagMissingPrices(next, res.categories, new Set(rows.map(r => r.key)));
      flagged = f.flagged;
      patch.categories = f.categories;
      if (f.priceDatabase.length !== (state.priceDatabase || []).length) patch.priceDatabase = f.priceDatabase;
    }
    onChange(patch);
    const d = loaded.diff;
    setDone(`Updated: ${d.added.length} new, ${d.changed.length} changed, ${d.gone.length} no longer in the model${d.kept.length ? `, ${d.kept.length} of your changes kept` : ''}.${toBoq ? ` ${added} new BOQ row${added === 1 ? '' : 's'}${flagged ? `, ${flagged} with Price missing (fill them in Prices)` : ''}.` : ''}`);
    setLoaded(null);
  };
  const newer = found && (!t.sketchup?.lastModified || found.lastModified > t.sketchup.lastModified + 500);
  const d = loaded?.diff;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto" data-tour="sketchup-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Box className="w-5 h-5 text-primary" />Update from SketchUp</DialogTitle>
          <DialogDescription>Brings in everything measured in your SketchUp model (wXp panel ▸ Take-off ▸ Export to wXp). Rows you added yourself are never removed, and a quantity you changed keeps your figure.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <section className="rounded-lg border border-border p-3 space-y-2" data-tour="sketchup-folder">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Project folder</div>
            {ws.missing ? <>
              <p className="text-xs text-warning">Your wXp folder can't be found (moved or renamed). Pick it again; nothing in the app is lost.</p>
              <Button size="sm" variant="secondary" className="gap-1.5" onClick={async () => { await chooseWorkspace(); refresh(); }}><FolderOpen className="w-4 h-4" />Pick the wXp folder again…</Button>
            </> : !ws.supported ? <p className="text-xs text-muted-foreground">This browser can't read folders. Pick the take-off file below.</p>
              : !ws.name || !ws.ready ? <>
                <p className="text-xs text-muted-foreground">Choose your wXp folder once and wXp finds the SketchUp file by itself.</p>
                <Button size="sm" variant="secondary" className="gap-1.5" onClick={async () => { await chooseWorkspace(); refresh(); }}><FolderOpen className="w-4 h-4" />{ws.name ? 'Allow access…' : 'Choose the wXp folder…'}</Button>
              </> : !hasFolder ? <>
                <p className="text-xs text-muted-foreground">This project has no folder yet. It goes in <b>{ws.name} ▸ Projects ▸ {name}</b> with sketchup, views, cad and packages inside.</p>
                <Button size="sm" className="gap-1.5" onClick={create} data-tour="sketchup-create-folder"><FolderPlus className="w-4 h-4" />Create project folder</Button>
              </> : found ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs"><b>{found.name}</b> · saved {when(found.lastModified)}{newer ? <span className="ml-1.5 rounded bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-semibold">NEWER</span> : <span className="text-muted-foreground"> · already brought in</span>}</span>
                  <Button size="sm" className="gap-1.5 ml-auto" onClick={() => read(found)} data-tour="sketchup-read"><RefreshCw className="w-4 h-4" />Read it</Button>
                </div>
              ) : <p className="text-xs text-muted-foreground">No take-off file in <b>Projects ▸ {name} ▸ sketchup</b> yet. In SketchUp: wXp panel ▸ Take-off ▸ Export to wXp. <button className="underline" onClick={refresh}>Look again</button></p>}
          </section>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => pick.current?.click()} data-tour="sketchup-pick"><FileUp className="w-4 h-4" />Pick a take-off file…</Button>
            <input ref={pick} type="file" accept=".json,.wxptakeoff,application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
            {t.sketchup && <span className="text-[11px] text-muted-foreground">Last: {t.sketchup.fileName} · {when(Date.parse(t.sketchup.importedAt))}</span>}
          </div>
          {err && <p className="text-xs text-destructive" role="alert">{err}</p>}
          {done && <p className="text-xs text-success" role="status">{done}</p>}
          {loaded && d && (
            <section className="rounded-lg border border-primary/40 bg-primary/5 p-3 space-y-2" data-tour="sketchup-changes">
              <div className="text-xs text-muted-foreground">{loaded.name}{loaded.file.exportedAt ? ` · exported ${loaded.file.exportedAt.slice(0, 16).replace('T', ' ')}` : ''} · {loaded.file.items.length} items</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                {([['New', d.added.length], ['Changed', d.changed.length], ['Your changes kept', d.kept.length], ['Gone from model', d.gone.length]] as [string, number][]).map(([l, n]) => (
                  <div key={l} className="rounded-md bg-card border border-border/60 p-2"><div className="text-lg font-bold tabular-nums">{n}</div><div className="text-[10px] text-muted-foreground leading-tight">{l}</div></div>
                ))}
              </div>
              <details className="text-xs"><summary className="cursor-pointer">Show the list</summary>
                <ul className="mt-1 max-h-48 overflow-y-auto space-y-0.5">
                  {d.added.map(r => <li key={'a' + r.key}><span className="text-success">+ </span>{r.desc} {r.size} · {r.qty} {r.unit}</li>)}
                  {d.changed.map(c => <li key={'c' + c.row.key}><span className="text-primary">~ </span>{c.row.desc} {c.row.size} · {c.from} → {c.to} {c.row.unit}</li>)}
                  {d.kept.map(k => <li key={'k' + k.row.key}><span className="text-warning">= </span>{k.row.desc} {k.row.size} · yours {k.yours}, SketchUp now {k.sketchup} {k.row.unit}</li>)}
                  {d.gone.map(r => <li key={'g' + r.key}><span className="text-destructive">− </span>{r.desc} {r.size} (its BOQ row stays, quantity 0)</li>)}
                </ul>
              </details>
              {loaded.file.checks.length > 0 && <div className="text-xs"><b>Checks from SketchUp</b><ul className="list-disc pl-4">{loaded.file.checks.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
              <label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" checked={toBoq} onChange={e => setToBoq(e.target.checked)} />Add new items to the BOQ (items with no price are flagged <b>Price missing</b> in Prices)</label>
              <Button className="w-full gap-1.5" onClick={apply} data-tour="sketchup-apply"><RefreshCw className="w-4 h-4" />Update the take-off</Button>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
