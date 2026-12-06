import { useMemo, useState } from 'react';
import { Link2, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Material, PriceEntry, CURRENCY_FORMAT, normalizeSize } from '../types';
import { buildBroadMatches } from './RateSearchDropdown';
import { useConfirmedLinks } from '../myLinks';

interface Props {
  size: string;
  material?: Material | null;
  description?: string;
  allMaterials: Material[];
  priceDatabase: PriceEntry[];
  /** Link the entry; `size` is the size the row should keep */
  onLink: (entry: PriceEntry, size: string) => void;
  onAddPriceEntry?: (size: string, rate: number, description: string) => void;
  onClose: () => void;
}

type Group = { key: string; label: string; entries: PriceEntry[] };
const isEst = (e: PriceEntry) => !!(e.isEstimate || e.autoCalc);
const isManual = (e: PriceEntry) => e.supplierName === 'Manual' || (!e.quoteRef && !e.supplierName);

/** "Confirm price" box after a hand-typed size — searches like the main rate picker. */
export default function ConfirmPricePanel({ size, material, description, allMaterials, priceDatabase, onLink, onAddPriceEntry, onClose }: Props) {
  const [q, setQ] = useState(material?.name || description || '');
  const [rate, setRate] = useState('');
  const [desc, setDesc] = useState(size);
  const [pending, setPending] = useState<PriceEntry | null>(null);
  const links = useConfirmedLinks();
  const nSize = normalizeSize(size);

  const groups = useMemo<Group[]>(() => {
    const own = new Set(material?.priceEntryIds || []);
    const matches = q.trim() ? buildBroadMatches(q.trim(), size, priceDatabase, undefined, allMaterials).matches : [];
    const seen = new Set<string>();
    const ordered: PriceEntry[] = [];
    // This material's own entries always count as relevant
    priceDatabase.filter(e => own.has(e.id)).forEach(e => { seen.add(e.id); ordered.push(e); });
    matches.forEach(m => { if (!seen.has(m.entry.id)) { seen.add(m.entry.id); ordered.push(m.entry); } });
    const list = ordered.filter(e => e.rate > 0).slice(0, 30);
    const byId = new Map(priceDatabase.map(e => [e.id, e]));
    const qWords = q.toLowerCase().split(/\s+/).filter(w => w.length > 1);
    const linkEntries = links
      .filter(l => l.priceEntryId && byId.has(l.priceEntryId) && qWords.some(w => `${l.description} ${(l.aliases || []).join(' ')}`.toLowerCase().includes(w)))
      .map(l => byId.get(l.priceEntryId!)!).slice(0, 8);
    const used = new Set<string>();
    const take = (f: (e: PriceEntry) => boolean) => list.filter(e => !used.has(e.id) && f(e)).map(e => { used.add(e.id); return e; });
    return [
      { key: 'exact', label: 'Exact size', entries: take(e => !!nSize && normalizeSize(e.size) === nSize) },
      { key: 'own', label: material ? `${material.name} quotes` : "This material's quotes", entries: take(e => own.has(e.id) && !isEst(e) && !isManual(e)) },
      { key: 'quotes', label: 'Other quotes', entries: take(e => !isEst(e) && !isManual(e)) },
      { key: 'manual', label: 'Manual prices', entries: take(e => isManual(e) && !isEst(e)) },
      { key: 'links', label: 'My Links', entries: linkEntries },
      { key: 'est', label: 'Estimated', entries: take(isEst) },
    ].filter(g => g.entries.length > 0);
  }, [q, size, nSize, material, priceDatabase, allMaterials, links]);

  const choose = (e: PriceEntry) => {
    if (e.size && normalizeSize(e.size) !== nSize) setPending(e);
    else onLink(e, size);
  };
  const saveRate = () => { const r = parseFloat(rate); if (r > 0 && onAddPriceEntry) { onAddPriceEntry(size, r, desc.trim() || size); onClose(); } };

  return (
    <div role="dialog" aria-label="Confirm price" className="w-[340px] space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-warning uppercase tracking-wide truncate">Confirm price · {size}</span>
        <Button variant="ghost" size="icon" className="h-5 w-5" onClick={onClose} aria-label="Close"><X className="w-3 h-3" /></Button>
      </div>

      {pending ? (
        <div className="space-y-1.5 rounded-md bg-muted/50 p-2">
          <p className="text-[11px]">Link <span className="font-semibold">{pending.supplierName || 'no supplier'}</span> · {CURRENCY_FORMAT(pending.rate)}. Which size should the row use?</p>
          <Button size="sm" variant="outline" className="w-full h-7 text-[11px] justify-start" onClick={() => onLink(pending, size)}>Keep my size ({size})</Button>
          <Button size="sm" className="w-full h-7 text-[11px] justify-start" onClick={() => onLink(pending, pending.size)}>Use quote size ({pending.size})</Button>
          <Button size="sm" variant="ghost" className="w-full h-6 text-[10px]" onClick={() => setPending(null)}>Back</Button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
            <Input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search quotes, manual prices, links…" className="h-7 pl-6 text-xs" />
          </div>
          <div className="max-h-[min(16rem,40vh)] overflow-auto -mx-1 px-1">
            {groups.map(g => (
              <div key={g.key} className="mb-1">
                <div className="px-1 py-0.5 text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">{g.label} · {g.entries.length}</div>
                {g.entries.map(e => (
                  <button key={`${g.key}-${e.id}`} type="button" onClick={() => choose(e)}
                    className={`w-full grid grid-cols-[1fr_auto] gap-2 rounded px-1.5 py-1 text-left hover:bg-accent ${g.key === 'exact' ? 'bg-primary/10' : ''}`}>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 min-w-0 text-[11px]">
                        {g.key === 'exact' && <Link2 className="w-3 h-3 text-primary shrink-0" />}
                        <span className="truncate">{e.size || '—'} <span className="text-muted-foreground">· {e.description}</span></span>
                        {isEst(e) && <Badge variant="outline" className="h-4 px-1 text-[9px] shrink-0 border-warning/50 text-warning">Estimated</Badge>}
                      </span>
                      <span className="block text-[10px] text-muted-foreground truncate">{[e.supplierName || 'No supplier', e.quoteRef, e.quoteDate].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="font-mono text-[11px] text-primary self-center">{CURRENCY_FORMAT(e.rate)}</span>
                  </button>
                ))}
              </div>
            ))}
            {groups.length === 0 && <p className="px-1 py-3 text-center text-[10px] text-muted-foreground">No matching prices — try another search or type a rate below.</p>}
          </div>
          <div className="flex flex-col gap-1 border-t border-border/40 pt-1.5">
            {onAddPriceEntry && <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold px-0.5">Or save your own rate</span>}
            {onAddPriceEntry && (
              <Input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Description (e.g. HWD 100×50 6m – Rafter grade)"
                aria-label="Description for this rate" className="h-7 text-[11px]" />
            )}
            {onAddPriceEntry && (
              <div className="flex items-center gap-1">
                <Input value={rate} onChange={e => setRate(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveRate(); }}
                  type="number" step="0.01" min="0" placeholder="Rate K" aria-label={`Rate for ${size}`} className="h-7 flex-1 text-[11px] font-mono" />
                <Button size="sm" className="h-7 text-[10px]" disabled={!(parseFloat(rate) > 0)} onClick={saveRate}>Save rate</Button>
              </div>
            )}
            <Button variant="ghost" size="sm" className="h-6 justify-start text-[10px] text-muted-foreground" onClick={onClose}>Leave unpriced for now</Button>
          </div>
        </>
      )}
    </div>
  );
}
