/**
 * v6.2 Update from SketchUp: read the wXp take-off file (from the job folder, or picked by hand),
 * show what changes, then write the "From SketchUp" element. Hand-added rows, other elements and BOQ rows
 * are never removed. New items can go straight to the BOQ; items with no price are flagged "Price missing".
 * v6.4: rows are matched through size changes, you choose per changed row whose figure wins (and whether an
 * old rate carries over), another model has to be confirmed, and new pictures go into the client pack.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Box, FileUp, FolderOpen, FolderPlus, Loader2, RefreshCw } from 'lucide-react';
import { AppState } from '@/types';
import { TakeoffState } from '@/takeoff/model';
import { computeTakeoff } from '@/takeoff/engine';
import { addRowsToBoq, applyOldRates, flagMissingPrices, rateOffers } from '@/takeoff/boq';
import { applyImport, diffImport, otherModel, parseSuFile, suElement, SuDiff, SuFile, SuFileError, SuRow } from '@/takeoff/sketchup';
import { quoteDocsOf } from '@/takeoff/quote';
import { loadProjectPictures } from '@/takeoff/projectPictures';
import { chooseWorkspace, createProjectFolder, newestTakeoffFile, projectFolderExists, projectFolderName, workspaceInfo, WorkspaceInfo } from '@/platform/workspace';
import { withSpinner } from '@/lib/busy';
import JobFolderPicker from '@/components/JobFolderPicker';

const when = (ms?: number) => (ms ? new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const flip = (set: Set<string>, key: string, on: boolean) => { const n = new Set(set); if (on) n.add(key); else n.delete(key); return n; };
const sizeNote = (from: string | undefined, to: string) => (from !== undefined ? ` · size ${from || '-'} → ${to || '-'}` : '');

export default function SketchupImport({ open, onOpenChange, state, t, onChange }: {
  open: boolean; onOpenChange: (o: boolean) => void; state: AppState; t: TakeoffState; onChange: (p: Partial<AppState>) => void;
}) {
  const name = state.project?.name || 'Untitled Project';
  const [ws, setWs] = useState<WorkspaceInfo>({ supported: true, ready: false });
  const [hasFolder, setHasFolder] = useState(false);
  const [found, setFound] = useState<File | null>(null);
  const [loaded, setLoaded] = useState<{ file: SuFile; diff: SuDiff; name: string; modified: number } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [toBoq, setToBoq] = useState(true);
  const [accept, setAccept] = useState<Set<string>>(new Set());
  const [useOld, setUseOld] = useState<Set<string>>(new Set());
  const [sure, setSure] = useState(false);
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

  const run = async (label: string, work: () => Promise<void>) => {
    setBusy(label);
    try { await withSpinner(label, work); } finally { setBusy(''); }
  };
  const read = (f: File) => run('Reading the SketchUp file…', async () => {
    setErr(''); setDone('');
    try {
      const file = parseSuFile(await f.text());
      const old: SuRow[] = (suElement(t)?.params.rows || []) as SuRow[];
      setAccept(new Set()); setUseOld(new Set()); setSure(false);
      setLoaded({ file, diff: diffImport(old, file), name: f.name, modified: f.lastModified });
    } catch (e) { setLoaded(null); setErr(e instanceof SuFileError ? e.message : 'This file could not be read.'); }
  });
  const create = async () => {
    const p = await createProjectFolder(name, {});
    if (!p) { setErr('The wXp folder is not ready. Choose it first (File ▸ wXp folder).'); return; }
    setDone(`Project folder ready: ${p}. In SketchUp, wXp panel ▸ Take-off ▸ Set project folder, and pick this folder.`);
    refresh();
  };

  const warning = loaded ? otherModel(t, loaded.file) : '';
  const offers = useMemo(() => {
    if (!loaded || !toBoq || !loaded.diff.moved.length) return [];
    const t2 = applyImport(t, loaded.diff, loaded.name, loaded.file, loaded.modified, accept);
    return rateOffers(state, loaded.diff.moved, computeTakeoff(t2).summary);
  }, [loaded, toBoq, accept, state, t]);

  const apply = () => run('Updating the take-off…', async () => {
    if (!loaded) return;
    const t2 = applyImport(t, loaded.diff, loaded.name, loaded.file, loaded.modified, accept);
    const patch: Partial<AppState> = { takeoff: t2 };
    let added = 0, flagged = 0;
    if (toBoq) {
      const rows = computeTakeoff(t2).summary.filter(r => r.key.startsWith('su.') && !r.info && r.order > 0);
      const next = { ...state, takeoff: t2 };
      const res = addRowsToBoq(next, rows);
      added = res.added;
      const cats = applyOldRates(res.categories, offers.filter(o => useOld.has(o.key)));
      const f = flagMissingPrices(next, cats, new Set(rows.map(r => r.key)));
      flagged = f.flagged;
      patch.categories = f.categories;
      if (f.priceDatabase.length !== (state.priceDatabase || []).length) patch.priceDatabase = f.priceDatabase;
    }
    let pictures = 0;
    if (ws.ready && hasFolder) {
      try {
        const q = quoteDocsOf(state);
        const p = await loadProjectPictures(name, q.views, q.viewSource || {}, true);
        pictures = p.loaded;
        if (p.loaded) patch.quoteDocs = { ...q, views: p.views, viewSource: p.viewSource };
      } catch { /* pictures are a bonus: the update itself goes ahead */ }
    }
    onChange(patch);
    const d = loaded.diff;
    setDone(`Updated: ${d.added.length} new, ${d.changed.length + d.kept.length} updated, ${d.missing.length} not in model, ${d.gone.length} removed.${toBoq ? ` ${added} new BOQ row${added === 1 ? '' : 's'}${flagged ? `, ${flagged} with Price missing (fill them in Prices)` : ''}.` : ''}${pictures ? ` ${pictures} picture${pictures === 1 ? '' : 's'} added to the client pack.` : ''}`);
    setLoaded(null);
  });
  const newer = found && (!t.sketchup?.lastModified || found.lastModified > t.sketchup.lastModified + 500);
  const d = loaded?.diff;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto" data-tour="sketchup-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Box className="w-5 h-5 text-primary" />Update from SketchUp</DialogTitle>
          <DialogDescription>Brings in everything measured in your SketchUp model (wXp panel ▸ Take-off ▸ Export to wXp). Rows you added yourself are never removed, and a quantity you changed keeps your figure unless you take the new one.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <section className="rounded-lg border border-border p-3 space-y-2" data-tour="sketchup-folder">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Job folder</div>
            {ws.missing ? <>
              <p className="text-xs text-warning">Your wXp folder can't be found (moved or renamed). Pick it again; nothing in the app is lost.</p>
              <Button size="sm" variant="secondary" className="gap-1.5" onClick={async () => { await chooseWorkspace(); refresh(); }}><FolderOpen className="w-4 h-4" />Pick the wXp folder again…</Button>
            </> : !ws.supported ? <p className="text-xs text-muted-foreground">This browser can't read folders. Pick the take-off file below.</p>
              : !ws.name || !ws.ready ? <>
                <p className="text-xs text-muted-foreground">Choose your wXp folder once and wXp finds the SketchUp file by itself.</p>
                <Button size="sm" variant="secondary" className="gap-1.5" onClick={async () => { await chooseWorkspace(); refresh(); }}><FolderOpen className="w-4 h-4" />{ws.name ? 'Allow access…' : 'Choose the wXp folder…'}</Button>
              </> : <>
                <JobFolderPicker projectName={name} onPicked={() => { setLoaded(null); refresh(); }} />
                {!hasFolder ? <>
                  <p className="text-xs text-muted-foreground">This project has no folder yet. Pick its folder above, or make <b>{ws.name} ▸ Projects ▸ {projectFolderName(name)}</b>.</p>
                  <Button size="sm" className="gap-1.5" onClick={create} data-tour="sketchup-create-folder"><FolderPlus className="w-4 h-4" />Create project folder</Button>
                </> : found ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs"><b>{found.name}</b> · saved {when(found.lastModified)}{newer ? <span className="ml-1.5 rounded bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-semibold">NEWER</span> : <span className="text-muted-foreground"> · already brought in</span>}</span>
                    <Button size="sm" className="gap-1.5 ml-auto" disabled={!!busy} onClick={() => read(found)} data-tour="sketchup-read"><RefreshCw className="w-4 h-4" />Read it</Button>
                  </div>
                ) : <p className="text-xs text-muted-foreground">No take-off file in <b>Projects ▸ {projectFolderName(name)} ▸ sketchup</b> yet. In SketchUp: wXp panel ▸ Take-off ▸ Export to wXp. <button className="underline" onClick={refresh}>Look again</button></p>}
              </>}
          </section>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!!busy} onClick={() => pick.current?.click()} data-tour="sketchup-pick"><FileUp className="w-4 h-4" />Pick a take-off file…</Button>
            <input ref={pick} type="file" accept=".json,.wxptakeoff,application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} />
            {t.sketchup && <span className="text-[11px] text-muted-foreground">Last: {t.sketchup.fileName} · {when(Date.parse(t.sketchup.importedAt))}</span>}
          </div>
          {busy && <p className="flex items-center gap-2 text-xs" role="status"><Loader2 className="w-4 h-4 animate-spin" />{busy}</p>}
          {err && <p className="text-xs text-destructive" role="alert">{err}</p>}
          {done && <p className="text-xs text-success" role="status">{done}</p>}
          {loaded && d && (
            <section className="rounded-lg border border-primary/40 bg-primary/5 p-3 space-y-2" data-tour="sketchup-changes">
              <div className="text-xs text-muted-foreground">{loaded.name}{loaded.file.exportedAt ? ` · exported ${loaded.file.exportedAt.slice(0, 16).replace('T', ' ')}` : ''} · {loaded.file.items.length} items</div>
              {warning && <div className="rounded-md border border-destructive/60 bg-destructive/10 p-2 text-xs space-y-1" role="alert">
                <p><b>Check the model.</b> {warning}</p>
                <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={sure} onChange={e => setSure(e.target.checked)} />Yes, update this project from it anyway</label>
              </div>}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                {([['Added', d.added.length], ['Updated', d.changed.length + d.kept.length], ['Not in model', d.missing.length], ['Removed', d.gone.length]] as [string, number][]).map(([l, n]) => (
                  <div key={l} className="rounded-md bg-card border border-border/60 p-2"><div className="text-lg font-bold tabular-nums">{n}</div><div className="text-[10px] text-muted-foreground leading-tight">{l}</div></div>
                ))}
              </div>
              {d.kept.length > 0 && <div className="text-xs space-y-1">
                <b>You changed these. Which quantity?</b>
                <ul className="max-h-48 overflow-y-auto space-y-1">
                  {d.kept.map(k => <li key={k.row.key} className="rounded-md border border-border/60 bg-card p-2">
                    <div>{k.row.desc} {k.row.size}{sizeNote(k.sizeFrom, k.row.size)} · model {k.was} → {k.sketchup} {k.row.unit}</div>
                    <div className="flex flex-wrap gap-3 mt-1">
                      <label className="flex items-center gap-1 cursor-pointer"><input type="radio" name={k.row.key} checked={!accept.has(k.row.key)} onChange={() => setAccept(flip(accept, k.row.key, false))} />Keep mine ({k.yours})</label>
                      <label className="flex items-center gap-1 cursor-pointer"><input type="radio" name={k.row.key} checked={accept.has(k.row.key)} onChange={() => setAccept(flip(accept, k.row.key, true))} />Use the model ({k.sketchup})</label>
                    </div>
                  </li>)}
                </ul>
              </div>}
              {offers.length > 0 && <div className="text-xs space-y-1">
                <b>New size, new BOQ row. Use the old rate?</b>
                <ul className="space-y-1">
                  {offers.map(o => <li key={o.key}><label className="flex items-start gap-2 cursor-pointer"><input type="checkbox" checked={useOld.has(o.key)} onChange={e => setUseOld(flip(useOld, o.key, e.target.checked))} />
                    <span>{o.desc} {o.oldSize} → {o.size} · old rate K{o.rate.toFixed(2)} per {o.unit}</span></label></li>)}
                </ul>
              </div>}
              {d.missing.length > 0 && <div className="text-xs"><b className="text-warning">Not in model (kept, still counted)</b>
                <ul className="max-h-32 overflow-y-auto">{d.missing.map(r => <li key={r.key}>{r.desc} {r.size} · yours {r.qty} {r.unit}</li>)}</ul></div>}
              {d.gone.length > 0 && <div className="text-xs"><b className="text-destructive">Will be removed (a BOQ row stays, at quantity 0 if nothing else uses it)</b>
                <ul className="max-h-32 overflow-y-auto">{d.gone.map(r => <li key={r.key}>− {r.desc} {r.size} · {r.qty} {r.unit}</li>)}</ul></div>}
              {d.added.length + d.changed.length > 0 && <details className="text-xs"><summary className="cursor-pointer">Show added and updated rows</summary>
                <ul className="mt-1 max-h-48 overflow-y-auto space-y-0.5">
                  {d.added.map(r => <li key={'a' + r.key}><span className="text-success">+ </span>{r.desc} {r.size} · {r.qty} {r.unit}</li>)}
                  {d.changed.map(c => <li key={'c' + c.row.key}><span className="text-primary">~ </span>{c.row.desc} {c.row.size}{sizeNote(c.sizeFrom, c.row.size)} · {c.from} → {c.to} {c.row.unit}</li>)}
                </ul>
              </details>}
              {loaded.file.checks.length > 0 && <div className="text-xs"><b>Checks from SketchUp</b><ul className="list-disc pl-4">{loaded.file.checks.map((c, i) => <li key={i}>{c}</li>)}</ul></div>}
              <label className="flex items-center gap-2 text-xs cursor-pointer"><input type="checkbox" checked={toBoq} onChange={e => setToBoq(e.target.checked)} />Add new items to the BOQ (items with no price are flagged <b>Price missing</b> in Prices)</label>
              <Button className="w-full gap-1.5" onClick={apply} disabled={!!busy || (!!warning && !sure)} data-tour="sketchup-apply"><RefreshCw className="w-4 h-4" />Update the take-off</Button>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
