import { useState } from 'react';
import { FileText, Pencil, RotateCcw, Check } from 'lucide-react';
import type { AppState } from '../types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { usedQuoteRefs, type QuoteRef } from '../lib/quoteRefs';

type Edits = Record<string, { supplier?: string; ref?: string; date?: string }>;

/** Pick which used supplier quotes print under the BOQ, and edit how each one reads. All are on by default. */
export default function QuoteRefsPicker({ state, source, excluded, onChange, edits = {}, onEdit }: {
  state: AppState; source: string; excluded: string[]; onChange: (excluded: string[]) => void;
  edits?: Edits; onEdit?: (edits: Edits) => void;
}) {
  const refs = usedQuoteRefs(state, source);
  const off = new Set(excluded);
  const onCount = refs.filter(r => !off.has(r.key)).length;
  const [editing, setEditing] = useState<string | null>(null);
  const toggle = (key: string, on: boolean) => onChange(on ? excluded.filter(k => k !== key) : [...excluded, key]);
  const all = (on: boolean) => onChange(on ? excluded.filter(k => !refs.some(r => r.key === k)) : [...new Set([...excluded, ...refs.map(r => r.key)])]);

  return (
    <Popover onOpenChange={o => !o && setEditing(null)}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5" title="Quote references printed under the BOQ">
          <FileText className="h-3.5 w-3.5" /> Quote refs {refs.length > 0 && `(${onCount}/${refs.length})`}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-3" align="start">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold">Quote References</p>
          {refs.length > 0 && (
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => all(true)}>All</Button>
              <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => all(false)}>None</Button>
            </div>
          )}
        </div>
        {refs.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3">No BOQ rows are priced from a supplier quote yet.</p>
        ) : (
          <div className="space-y-1 max-h-72 overflow-auto">
            {refs.map(r => editing === r.key && onEdit
              ? <EditRow key={r.key} r={r} edited={!!edits[r.key]} onSave={v => { onEdit({ ...edits, [r.key]: v }); setEditing(null); }}
                  onReset={() => { const { [r.key]: _, ...rest } = edits; onEdit(rest); setEditing(null); }} />
              : (
              <div key={r.key} className="flex items-start gap-2 rounded p-1.5 hover:bg-muted">
                <Checkbox checked={!off.has(r.key)} onCheckedChange={v => toggle(r.key, v === true)} className="mt-0.5" />
                <div className="min-w-0 flex-1 text-xs">
                  <div className="font-medium truncate">{r.supplier}{edits[r.key] && <span className="ml-1 text-[10px] text-muted-foreground">(edited)</span>}</div>
                  <div className="text-muted-foreground">{[r.ref, r.date].filter(Boolean).join(' · ') || 'No quote number'} · {r.items} row{r.items === 1 ? '' : 's'}</div>
                </div>
                {onEdit && <Button variant="ghost" size="icon" className="h-6 w-6" title="Edit how this prints" onClick={() => setEditing(r.key)}><Pencil className="h-3 w-3" /></Button>}
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-muted-foreground mt-2">Ticked quotes print at the end of the BOQ. Edits change only the printed reference, not your quotes.</p>
      </PopoverContent>
    </Popover>
  );
}

function EditRow({ r, edited, onSave, onReset }: { r: QuoteRef; edited: boolean; onSave: (v: { supplier: string; ref: string; date: string }) => void; onReset: () => void }) {
  const [v, setV] = useState({ supplier: r.supplier, ref: r.ref, date: r.date });
  return (
    <div className="rounded border border-border p-2 space-y-1.5">
      <Input value={v.supplier} onChange={e => setV({ ...v, supplier: e.target.value })} placeholder="Supplier" className="h-7 text-xs" autoFocus />
      <div className="flex gap-1.5">
        <Input value={v.ref} onChange={e => setV({ ...v, ref: e.target.value })} placeholder="Quote no." className="h-7 text-xs" />
        <Input value={v.date} onChange={e => setV({ ...v, date: e.target.value })} placeholder="YYYY-MM-DD" className="h-7 text-xs w-28" />
      </div>
      <div className="flex justify-end gap-1">
        {edited && <Button variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1" onClick={onReset}><RotateCcw className="h-3 w-3" />Reset</Button>}
        <Button size="sm" className="h-6 px-2 text-xs gap-1" disabled={!v.supplier.trim()} onClick={() => onSave({ supplier: v.supplier.trim(), ref: v.ref.trim(), date: v.date.trim() })}><Check className="h-3 w-3" />Save</Button>
      </div>
    </div>
  );
}
