/**
 * v6.1 Take-Off step 4: Project Check (test note 23).
 * 1. Rules check (offline) with Jump / Re-link buttons. 2. Copy review pack (plain text, hide names).
 * 3. Paste review notes back as a tick list kept with the project.
 */
import { useMemo, useState } from 'react';
import { AppState } from '@/types';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { FoldPanel } from '@/components/ui/fold-panel';
import { AlertTriangle, CheckCircle2, ClipboardCopy, Info, Link2, ListChecks, Trash2, XCircle } from 'lucide-react';
import { computeTakeoff } from '@/takeoff/engine';
import { TakeoffState } from '@/takeoff/model';
import { CheckIssue, guessRelink, parseReviewNotes, reviewPack, runChecks } from '@/takeoff/check';
import { setItemLink } from '@/takeoff/boq';

const ICON = { error: XCircle, warn: AlertTriangle, info: Info };
const TONE = { error: 'text-destructive', warn: 'text-amber-600 dark:text-amber-400', info: 'text-muted-foreground' };

export default function CheckPanel({ state, t, result, onChange, setT, goElement, goTab }: {
  state: AppState; t: TakeoffState; result: ReturnType<typeof computeTakeoff>;
  onChange: (p: Partial<AppState>) => void; setT: (t: TakeoffState) => void; goElement: (id: string) => void; goTab: (tab: string) => void;
}) {
  const issues = useMemo(() => runChecks(state, t, result), [state, t, result]);
  const [hide, setHide] = useState(true);
  const [copied, setCopied] = useState(false);
  const [paste, setPaste] = useState('');
  const [packOpen, setPackOpen] = useState(false);
  const notes = t.reviewNotes || [];
  const n = { error: issues.filter(i => i.level === 'error').length, warn: issues.filter(i => i.level === 'warn').length, info: issues.filter(i => i.level === 'info').length };
  const pack = useMemo(() => packOpen ? reviewPack(state, t, result, issues, hide) : '', [packOpen, state, t, result, issues, hide]);
  const copy = async () => {
    const text = reviewPack(state, t, result, issues, hide);
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setPackOpen(true); }
  };
  const addNotes = () => {
    const at = new Date().toISOString();
    const fresh = parseReviewNotes(paste).map((text, i) => ({ id: `rn_${Date.now().toString(36)}_${i}`, text, done: false, at }));
    if (!fresh.length) return;
    setT({ ...t, reviewNotes: [...notes, ...fresh] });
    setPaste('');
  };
  const setNotes = (next: typeof notes) => setT({ ...t, reviewNotes: next });
  const relink = (itemId: string, key: string) => onChange({ categories: setItemLink(state, itemId, key || undefined) });
  const orphanDesc = (id: string) => state.categories.flatMap(c => c.items).find(it => it.id === id)?.description || '';

  const row = (i: CheckIssue) => {
    const Icon = ICON[i.level];
    const guess = i.orphanItemId ? guessRelink(orphanDesc(i.orphanItemId), result.summary) : undefined;
    return (
      <li key={i.id} className="flex items-start gap-2 px-3 py-2" data-level={i.level}>
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${TONE[i.level]}`} aria-label={i.level} />
        <div className="flex-1 min-w-0 text-sm">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground mr-1.5">{i.area}</span>{i.text}
          {i.orphanItemId && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <Link2 className="w-3.5 h-3.5 text-muted-foreground" />
              <select className="h-8 max-w-[18rem] rounded border border-border bg-background px-1.5 text-xs" defaultValue={guess?.key || ''} id={`relink-${i.orphanItemId}`} aria-label="Take-off item to follow">
                <option value="">— unlink (keep as a plain row) —</option>
                {result.summary.filter(r => !r.info).map(r => <option key={r.key} value={r.key}>{r.desc}{r.size ? ` · ${r.size}` : ''}</option>)}
              </select>
              <Button size="sm" variant="outline" className="h-8 px-2 text-xs" onClick={() => relink(i.orphanItemId!, (document.getElementById(`relink-${i.orphanItemId}`) as HTMLSelectElement | null)?.value || '')}>Re-link</Button>
            </div>
          )}
        </div>
        {i.elementId && <Button size="sm" variant="ghost" className="h-8 px-2 text-xs shrink-0" onClick={() => goElement(i.elementId!)}>Open</Button>}
        {i.tab && <Button size="sm" variant="ghost" className="h-8 px-2 text-xs shrink-0" onClick={() => goTab(i.tab!)}>Open</Button>}
      </li>
    );
  };

  return (
    <div className="p-3 sm:p-4 space-y-3 max-w-5xl" data-tour="takeoff-check">
      <div className="flex flex-wrap items-center gap-2" data-tour="check-score">
        {issues.length === 0 ? <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600"><CheckCircle2 className="w-4 h-4" />Nothing to fix. Looks ready.</span> : (
          <>
            <span className="text-sm font-semibold">Project Check</span>
            <span className="text-xs rounded-full bg-destructive/10 text-destructive px-2 py-0.5">{n.error} to fix</span>
            <span className="text-xs rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5">{n.warn} to check</span>
            <span className="text-xs rounded-full bg-muted px-2 py-0.5 text-muted-foreground">{n.info} notes</span>
          </>
        )}
        <span className="text-[11px] text-muted-foreground ml-auto">Checks the Take-Off, its links and the BOQ every time something changes.</span>
      </div>
      {issues.length > 0 && (
        <ul className="rounded-lg border border-border/60 divide-y divide-border/40" aria-label="Check results" data-tour="check-list">
          {(['error', 'warn', 'info'] as const).flatMap(l => issues.filter(i => i.level === l)).map(row)}
        </ul>
      )}

      <FoldPanel id="takeoff.check.pack" tour="check-pack" title="Review pack" hint="Copy the whole project as plain text to paste into any AI chat (or send to a reviewer)">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" className="h-9 gap-1" onClick={copy}><ClipboardCopy className="w-4 h-4" />{copied ? 'Copied' : 'Copy review pack'}</Button>
            <label className="flex items-center gap-2 text-xs"><Switch className="inline-touch" checked={hide} onCheckedChange={setHide} aria-label="Hide names" />Hide project name, client and location</label>
            <Button size="sm" variant="ghost" className="h-9 text-xs" onClick={() => setPackOpen(o => !o)}>{packOpen ? 'Hide text' : 'Show text'}</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">It holds the take-off inputs, the summary, the BOQ with rates, and this check. Read it before you share it.</p>
          {packOpen && <textarea readOnly value={pack} className="w-full h-56 rounded-md border border-border bg-background p-2 font-mono text-[11px]" aria-label="Review pack text" onFocus={e => e.currentTarget.select()} />}
        </div>
      </FoldPanel>

      <FoldPanel id="takeoff.check.notes" tour="check-notes" title={`Review notes${notes.length ? ` (${notes.filter(x => !x.done).length} open)` : ''}`} hint="Paste the suggestions you got back; each one becomes a line to tick off">
        <div className="space-y-2">
          <textarea value={paste} onChange={e => setPaste(e.target.value)} placeholder={'1. Add a landing to the front stairs…\n2. Check the roof valley length…'} className="w-full h-24 rounded-md border border-border bg-background p-2 text-sm" aria-label="Paste review notes" />
          <Button size="sm" variant="outline" className="h-9 gap-1" disabled={!paste.trim()} onClick={addNotes}><ListChecks className="w-4 h-4" />Add as notes</Button>
          {notes.length > 0 && (
            <ul className="rounded-md border border-border/60 divide-y divide-border/40">
              {notes.map(x => (
                <li key={x.id} className="flex items-start gap-2 px-2 py-1.5">
                  <input type="checkbox" className="w-4 h-4 mt-0.5" checked={x.done} onChange={e => setNotes(notes.map(y => y.id === x.id ? { ...y, done: e.target.checked } : y))} aria-label="Done" />
                  <span className={`flex-1 text-sm ${x.done ? 'line-through text-muted-foreground' : ''}`}>{x.text}</span>
                  <button className="text-muted-foreground hover:text-destructive p-1" aria-label="Delete note" onClick={() => setNotes(notes.filter(y => y.id !== x.id))}><Trash2 className="w-3.5 h-3.5" /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </FoldPanel>
    </div>
  );
}
