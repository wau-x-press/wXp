import { useState } from 'react';
import type { EstimateItem, Material, PriceEntry } from '../types';
import LinkConfirmDialog, { LinkConfirmCard, describeEntry, isKnownLink, type PendingLink } from './LinkConfirmDialog';
import { upsertConfirmedLink } from '../myLinks';

/** Typed text worth saving as an alias for this material, or undefined */
export function aliasCandidate(typed: string, mat?: Material) {
  const t = (typed || '').trim();
  if (!mat || t.length < 2 || t.toLowerCase() === mat.name.toLowerCase()) return undefined;
  if (mat.descriptionAliases.some(a => a.label.toLowerCase() === t.toLowerCase())) return undefined;
  return t;
}

interface Opts {
  /** Open the rate search (Change) */
  onChangeRequested?: () => void;
  onSaveAlias?: (materialId: string, alias: string) => void;
}

/**
 * Single rate-link flow used everywhere:
 * known link → apply instantly + pulse; otherwise → compact card (Keep / Change, optional alias).
 */
export function useLinkConfirm(item: EstimateItem, priceDatabase: PriceEntry[], onUpdate: (u: Partial<EstimateItem>, mat?: Material) => void, opts: Opts = {}) {
  const [pending, setPending] = useState<{ updates: Partial<EstimateItem>; mat?: Material; info: PendingLink; typed: string } | null>(null);
  const [saveAlias, setSaveAlias] = useState(true);
  const [pulse, setPulse] = useState(false);

  const flash = () => { setPulse(true); setTimeout(() => setPulse(false), 3000); };

  const commit = (updates: Partial<EstimateItem>, mat: Material | undefined, info: PendingLink) => {
    onUpdate(updates, mat);
    const entry = info.priceEntryId ? priceDatabase.find(e => e.id === info.priceEntryId) : undefined;
    const d = describeEntry(entry, info);
    const rowDesc = updates.description ?? item.description;
    if (rowDesc?.trim()) {
      upsertConfirmedLink({
        description: rowDesc, size: (updates.size ?? item.size) || '', unit: d.unit || (updates.unit ?? item.unit) || '',
        rate: info.rate, priceEntryId: info.priceEntryId, source: [d.desc, d.size].filter(Boolean).join(' '), supplier: d.supplier || undefined,
      });
    }
    flash();
  };

  const requestLink = (updates: Partial<EstimateItem>, mat?: Material, opt: { force?: boolean } = {}) => {
    const rs = updates.rateSource;
    const info: PendingLink = { rate: updates.rate ?? item.rate, priceEntryId: rs?.priceEntryId || undefined, supplierName: rs?.supplierName, quoteRef: rs?.quoteRef, mat };
    const desc = updates.description ?? item.description ?? '';
    const size = (updates.size ?? item.size) || '';
    if (!opt.force && isKnownLink(info.priceEntryId, desc, size, mat)) {
      const alias = opts.onSaveAlias ? aliasCandidate(item.description || '', mat) : undefined;
      if (alias && mat) opts.onSaveAlias!(mat.id, alias);
      commit(updates, mat, info);
      return;
    }
    setSaveAlias(true);
    setPending({ updates, mat, info, typed: (item.description || '').trim() });
  };

  /** 🔗 button: review the row's current link, or go straight to search if none */
  const reviewLink = (mat?: Material) => {
    const rs = item.overrides?.rateSource || item.rateSource;
    if (!rs?.priceEntryId && !item.rate) { opts.onChangeRequested?.(); return; }
    requestLink({ rate: item.rate, rateSource: rs, unlinked: false }, mat, { force: true });
  };

  const aliasText = pending && opts.onSaveAlias ? aliasCandidate(pending.typed, pending.mat) : undefined;

  const keep = () => {
    if (!pending) return;
    const p = pending;
    setPending(null);
    if (aliasText && saveAlias && p.mat) opts.onSaveAlias?.(p.mat.id, aliasText);
    commit(p.updates, p.mat, p.info);
  };

  const change = () => {
    setPending(null);
    if (opts.onChangeRequested) setTimeout(opts.onChangeRequested, 50);
  };

  const dialog = (
    <LinkConfirmDialog
      pending={pending?.info ?? null}
      priceDatabase={priceDatabase}
      aliasText={aliasText}
      saveAlias={saveAlias}
      onSaveAliasChange={setSaveAlias}
      onDone={keep}
      onChange={change}
      onClose={() => setPending(null)}
    />
  );

  /** Same card, rendered inline (e.g. wizard Confirm step) — null when nothing is pending */
  const inline = pending ? (
    <LinkConfirmCard inline pending={pending.info} priceDatabase={priceDatabase} aliasText={aliasText}
      saveAlias={saveAlias} onSaveAliasChange={setSaveAlias} onDone={keep} onChange={change} />
  ) : null;

  return { requestLink, reviewLink, dialog, inline, hasPending: !!pending, pulse, flash };
}
