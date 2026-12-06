import { useRef } from 'react';
import { focusCell } from '../lib/cellNav';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Check, Pencil, Link2 } from 'lucide-react';
import type { PriceEntry, Material } from '../types';
import { getConfirmedLinks, linkMatches } from '../myLinks';
import { findLibraryEntry } from '../descriptionLibrary';

export interface PendingLink {
  rate: number;
  priceEntryId?: string;
  supplierName?: string;
  quoteRef?: string;
  mat?: Material;
}

const fmt = (n: number) => `K ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function describeEntry(entry: PriceEntry | undefined, p: PendingLink) {
  const desc = entry ? entry.description : (p.mat?.name || 'Manual rate');
  return { desc, size: entry?.size || '', unit: entry?.unit || '', supplier: entry?.supplierName || p.supplierName || '', rate: fmt(p.rate) };
}

/** True when this rate is already a known link (material size rate, My Link, or saved description) — apply without asking */
export function isKnownLink(priceEntryId: string | undefined, description: string, size: string, mat?: Material) {
  if (!priceEntryId) return false;
  if (mat?.priceEntryIds.includes(priceEntryId)) return true;
  if (getConfirmedLinks().some(l => l.priceEntryId === priceEntryId && linkMatches(l, description, size))) return true;
  return findLibraryEntry(description)?.linkedRate?.priceEntryId === priceEntryId;
}

export interface LinkCardProps {
  pending: PendingLink | null;
  priceDatabase: PriceEntry[];
  /** Typed description to offer as alias (only when it differs from the material) */
  aliasText?: string;
  saveAlias: boolean;
  onSaveAliasChange: (v: boolean) => void;
  onDone: () => void;
  onChange: () => void;
}

/** The card body — used by the popover and inline inside the item wizard's Confirm step */
export function LinkConfirmCard({ pending, priceDatabase, aliasText, saveAlias, onSaveAliasChange, onDone, onChange, keepRef, inline }: LinkCardProps & { keepRef?: React.Ref<HTMLButtonElement>; inline?: boolean }) {
  const entry = pending?.priceEntryId ? priceDatabase.find(e => e.id === pending.priceEntryId) : undefined;
  const d = pending ? describeEntry(entry, pending) : null;
  const ref = entry?.quoteRef || pending?.quoteRef;
  if (!d) return null;
  return (
    <div className={inline ? 'space-y-2 rounded-md border border-primary/30 bg-primary/5 p-2.5' : 'space-y-2.5'}>
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        <Link2 className="w-3 h-3 text-primary" /> Link this rate?
      </div>
      <div>
        <p className="text-sm font-semibold leading-snug text-foreground break-words">{d.desc}</p>
        <p className="text-xs text-muted-foreground">{[d.size, d.unit, d.supplier].filter(Boolean).join(' · ') || '—'}</p>
      </div>
      <div className="flex items-end justify-between gap-2">
        <span className={`${inline ? 'text-lg' : 'text-xl'} font-bold font-mono text-primary tabular-nums`}>{d.rate}</span>
        {(ref || entry?.quoteDate) && (
          <span className="text-[10px] text-muted-foreground text-right">{[ref && `Ref ${ref}`, entry?.quoteDate].filter(Boolean).join(' · ')}</span>
        )}
      </div>
      {aliasText && pending?.mat && (
        <label className="flex items-start gap-2 text-xs cursor-pointer rounded-md bg-muted/40 px-2 py-1.5">
          <Checkbox checked={saveAlias} onCheckedChange={v => onSaveAliasChange(v === true)} className="mt-0.5" />
          <span>Save "<b>{aliasText}</b>" as alias for <b className="text-primary">{pending.mat.name}</b></span>
        </label>
      )}
      <div className="flex gap-2">
        <Button ref={keepRef} size="sm" className="flex-1 h-8" onClick={onDone}><Check className="w-3.5 h-3.5 mr-1" />Keep <kbd className="ml-1.5 text-[9px] opacity-70 font-mono">Enter</kbd></Button>
        <Button size="sm" variant="outline" className="flex-1 h-8" onClick={onChange}><Pencil className="w-3.5 h-3.5 mr-1" />Change</Button>
      </div>
    </div>
  );
}

/** Compact rate-link card, anchored where it is rendered */
export default function LinkConfirmDialog(props: LinkCardProps & { onClose: () => void }) {
  const { pending, onDone, onClose } = props;
  const anchorRef = useRef<HTMLSpanElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const keep = () => {
    const row = anchorRef.current?.closest<HTMLElement>('tr[data-item-id]') ?? null;
    onDone();
    focusCell(row, 'size'); // Excel flow: continue to Size after Keep
  };

  return (
    <Popover open={!!pending} onOpenChange={o => { if (!o) onClose(); }}>
      <PopoverAnchor asChild><span ref={anchorRef} className="inline-block w-0 h-0" /></PopoverAnchor>
      <PopoverContent align="start" className="w-[300px] p-3" onOpenAutoFocus={e => { e.preventDefault(); setTimeout(() => keepRef.current?.focus(), 0); }} onCloseAutoFocus={e => e.preventDefault()}>
        <LinkConfirmCard {...props} onDone={keep} keepRef={keepRef} />
      </PopoverContent>
    </Popover>
  );
}
