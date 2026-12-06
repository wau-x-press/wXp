import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Search, X, Plus, Link2, Package, Pencil, Check } from 'lucide-react';
import { PriceEntry, Material, CURRENCY_FORMAT, normalizeSize, fuzzyMatchScore, RateSource, inferMaterialGroup } from '../types';
import { useConfirmedLinks, type ConfirmedLink } from '../myLinks';
import { EstimatedRate, LinkedToCard, type LinkKind } from './RateTrace';
import { looseKey, estimateInfo, dedupeByPrice } from '../lib/estimateLabel';

interface Props {
  value: number;
  onChange: (rate: number) => void;
  onSelectRate: (rate: number, source: RateSource | undefined, materialId?: string) => void;
  description: string;
  size: string;
  priceDatabase: PriceEntry[];
  materials?: Material[];
  linkedMaterial?: Material | null;
  rateSource?: RateSource;
  disabled?: boolean;
  onCreateMaterial?: (name: string, group: string) => void;
  onLinkMaterial?: (materialId: string) => void;
  customMaterialGroups?: string[];
}

interface RateMatch {
  entry: PriceEntry;
  score: number;
  material?: Material;
  reason: 'saved' | 'fuzzy' | 'substring' | 'supplier' | 'all';
}

/** Build a material-by-entryId lookup */
function buildMatLookup(materials?: Material[]) {
  const m = new Map<string, Material>();
  if (materials) for (const mat of materials) for (const eid of mat.priceEntryIds) m.set(eid, mat);
  return m;
}

/**
 * Broader matching: fuzzy keywords, substring on description, and same-supplier/quote entries.
 * Returns deduplicated, scored results.
 */
export function buildBroadMatches(
  description: string,
  size: string,
  priceDatabase: PriceEntry[],
  rateSource: RateSource | undefined,
  materials?: Material[],
): { saved: RateMatch | null; matches: RateMatch[] } {
  const matLookup = buildMatLookup(materials);
  const seen = new Set<string>();
  const results: RateMatch[] = [];

  // 1) Find the saved/linked entry first
  let savedMatch: RateMatch | null = null;
  if (rateSource?.priceEntryId) {
    const savedEntry = priceDatabase.find(e => e.id === rateSource.priceEntryId);
    if (savedEntry) {
      savedMatch = { entry: savedEntry, score: 9999, material: matLookup.get(savedEntry.id), reason: 'saved' };
      seen.add(savedEntry.id);
    }
  }

  if (!description && priceDatabase.length === 0) return { saved: savedMatch, matches: [] };

  const descLower = (description || '').toLowerCase().trim();
  const descWords = descLower.split(/[\s,./()×x\-@#&]+/).filter(t => t.length >= 2);

  for (const entry of priceDatabase) {
    if (seen.has(entry.id)) continue;

    let score = 0;
    let reason: RateMatch['reason'] = 'all';

    // A) Fuzzy keyword score (original logic)
    const fScore = description ? fuzzyMatchScore(description, size, entry) : 0;
    if (fScore >= 1) {
      score = fScore * 10;
      reason = 'fuzzy';
    }

    // B) Substring match on description — if any word from the item description
    //    appears in the entry description (or vice versa), it's a match
    if (score === 0 && descLower.length >= 2) {
      const entryDescLower = entry.description.toLowerCase();
      // Check if the whole item description is a substring of the entry (or vice versa)
      if (entryDescLower.includes(descLower) || descLower.includes(entryDescLower)) {
        score = 8;
        reason = 'substring';
      } else {
        // Check individual word overlap (at least 2 words must match for broader match)
        let wordHits = 0;
        for (const w of descWords) {
          if (entryDescLower.includes(w)) wordHits++;
        }
        if (wordHits >= 1 && descWords.length <= 2) {
          score = wordHits * 3;
          reason = 'substring';
        } else if (wordHits >= 2) {
          score = wordHits * 3;
          reason = 'substring';
        }
      }
    }

    // C) Same supplier or quote ref as currently linked rate
    if (score === 0 && rateSource) {
      if (rateSource.supplierName && entry.supplierName === rateSource.supplierName) {
        // Same supplier — also check if description has any overlap
        const entryDescLower = entry.description.toLowerCase();
        const hasOverlap = descWords.some(w => entryDescLower.includes(w));
        if (hasOverlap) {
          score = 5;
          reason = 'supplier';
        }
      }
      if (rateSource.quoteRef && entry.quoteRef === rateSource.quoteRef) {
        const entryDescLower = entry.description.toLowerCase();
        const hasOverlap = descWords.some(w => entryDescLower.includes(w));
        if (hasOverlap) {
          score = Math.max(score, 5);
          reason = 'supplier';
        }
      }
    }

    // D) Size match bonus — if the entry's size matches the item size, boost score
    if (score > 0 && size && size !== '-') {
      const normItemSize = normalizeSize(size);
      const normEntrySize = normalizeSize(entry.size);
      if (normItemSize && normEntrySize && normItemSize === normEntrySize) {
        score += 20; // strong boost for exact size match
      }
    }

    if (score > 0) {
      results.push({ entry, score, material: matLookup.get(entry.id), reason });
      seen.add(entry.id);
    }
  }

  results.sort((a, b) => b.score - a.score);
  return { saved: savedMatch, matches: results };
}

/* ────────────── Saved entry row ────────────── */
function SavedEntryRow({ entry, material, onSelect, active }: { entry: PriceEntry; material?: Material; onSelect: () => void; active?: boolean }) {
  return (
    <button onClick={onSelect} data-active={active || undefined}
      className={`w-full px-2.5 py-2 text-left flex items-center gap-2 bg-success/5 hover:bg-success/10 transition-colors border-b border-success/20 ${active ? 'ring-2 ring-inset ring-primary' : ''}`}
    >
      <Check className="w-3.5 h-3.5 text-success shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] text-foreground truncate flex items-center gap-1">
          {entry.description}
          <span className="text-[9px] text-success bg-success/10 rounded px-1 py-0.5 shrink-0">Saved</span>
        </div>
        <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 truncate">
          <span>{entry.size || '—'}</span>
          <span>·</span>
          <span className="truncate">{entry.supplierName}</span>
          {entry.quoteRef && <><span>·</span><span className="truncate">{entry.quoteRef}</span></>}
        </div>
        {material && (
          <div className="text-[9px] text-primary flex items-center gap-0.5 mt-0.5">
            <Package className="w-2.5 h-2.5" />
            {material.name} · {material.group}
          </div>
        )}
      </div>
      <div className="text-right shrink-0">
        <div className="text-success font-mono font-semibold text-xs">{CURRENCY_FORMAT(entry.rate)}</div>
        <div className="text-[9px] text-muted-foreground">{entry.unit}</div>
      </div>
    </button>
  );
}

export function GroupHeader({ label, count }: { label: string; count: number }) {
  return <div className="px-2.5 py-1 bg-muted/40 border-b border-border/40 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{label} ({count})</div>;
}
export function ShowMore({ open, n, onClick }: { open: boolean; n: number; onClick: () => void }) {
  return <button onClick={onClick} className="w-full px-2.5 py-1 text-left text-[10px] text-primary hover:bg-primary/5 border-b border-border/20">{open ? 'Show less' : `Show ${n} more`}</button>;
}

/* ────────────── Entry row ────────────── */
export { looseKey };
export function entryMatchesSearch(e: PriceEntry, search: string, db?: PriceEntry[]): boolean {
  const q = looseKey(search);
  if (!q) return true;
  const src = e.autoCalc?.sourceEntryId && db ? db.find(d => d.id === e.autoCalc!.sourceEntryId) : undefined;
  const hay = looseKey([
    e.description, e.size, ...(e.aliases || []), e.supplierName, e.quoteRef, String(e.rate),
    e.autoCalc?.sourceLabel || '', e.autoCalc?.targetSize || '',
    src ? `${src.description} ${src.size}` : '',
  ].join(' '));
  return hay.includes(q);
}

export function EntryRow({ entry, material, isEstimate, onSelect, active, priceDatabase, materials, others }: {
  entry: PriceEntry; material?: Material; isEstimate?: boolean; onSelect: () => void; active?: boolean;
  priceDatabase?: PriceEntry[]; materials?: Material[]; others?: PriceEntry[];
}) {
  const est = isEstimate ? estimateInfo(entry, priceDatabase, materials, material) : null;
  const othersTip = others?.length ? `Same price also in:\n${others.map(o => `${o.quoteRef || 'no ref'} · ${o.quoteDate || ''}`).join('\n')}` : '';
  return (
    <button onClick={onSelect} data-active={active || undefined} title={[est?.trace, othersTip].filter(Boolean).join('\n\n') || undefined}
      className={`w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-primary/10 transition-colors border-b border-border/20 last:border-0 ${active ? 'bg-primary/10 ring-2 ring-inset ring-primary' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <div className="text-[11px] text-foreground truncate flex items-center gap-1">
          {entry.description}
          {isEstimate && (
            <span className="inline-flex items-center gap-0.5 text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5 shrink-0">
              <AlertTriangle className="w-2.5 h-2.5" /> EST
            </span>
          )}
          {est?.sectionUnknown && (
            <span className="text-[9px] text-destructive bg-destructive/10 rounded px-1 py-0.5 shrink-0">section unknown</span>
          )}
          {entry.isDiscounted && (
            <span className="text-[9px] text-success bg-success/10 rounded px-1 py-0.5 shrink-0">Discounted</span>
          )}
        </div>
        <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 truncate">
          <span className={est ? 'text-foreground/80 font-medium' : ''}>{est ? est.sizeLabel : entry.size || '—'}</span>
          <span>·</span>
          <span className="truncate">{entry.supplierName}</span>
          {entry.quoteRef && <><span>·</span><span className="truncate">{entry.quoteRef}</span></>}
        </div>
        {est && (
          <div className={`text-[9px] italic truncate ${est.sourceUnknown ? 'text-destructive/80' : 'text-muted-foreground/80'}`}>{est.origin}</div>
        )}
        {!!others?.length && (
          <div className="text-[9px] text-muted-foreground/70">also in {others.length} other quote{others.length > 1 ? 's' : ''}</div>
        )}
        {material && (
          <div className="text-[9px] text-primary flex items-center gap-0.5 mt-0.5">
            <Package className="w-2.5 h-2.5" />
            {material.name} · {material.group}
          </div>
        )}
      </div>
      <div className="text-right shrink-0">
        <div className="text-primary font-mono font-semibold text-xs">{CURRENCY_FORMAT(entry.rate)}</div>
        <div className="text-[9px] text-muted-foreground">{entry.unit}</div>
      </div>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════
   Main component
   ════════════════════════════════════════════════════════════════ */
export default function RateSearchDropdown({
  value, onChange, onSelectRate, description, size, priceDatabase, materials,
  linkedMaterial, rateSource, disabled, onCreateMaterial, onLinkMaterial, customMaterialGroups,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [manualMode, setManualMode] = useState(false);
  const [manualValue, setManualValue] = useState('');
  const [showMaterialPrompt, setShowMaterialPrompt] = useState(false);
  const [pendingRate, setPendingRate] = useState<{ rate: number; source?: RateSource } | null>(null);
  const [portalPos, setPortalPos] = useState<{ top?: number; bottom?: number; left: number; width: number } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const manualRef = useRef<HTMLInputElement>(null);

  const isManualRate = value > 0 && !rateSource;
  const hasSource = !!rateSource;

  // Broad matching — includes saved entry, fuzzy, substring, supplier matches
  const { saved, matches: allMatches } = useMemo(
    () => buildBroadMatches(description, size, priceDatabase, rateSource, materials),
    [description, size, priceDatabase, rateSource, materials]
  );

  // Filter by user search text
  const filtered = useMemo(() => {
    if (!search) {
      // v3.43 — empty search: entries matching the item's description, material and size first, then the rest
      const top = allMatches.slice(0, 20);
      const seen = new Set(top.map(m => m.entry.id));
      const matLookup = buildMatLookup(materials);
      const terms = `${description} ${linkedMaterial?.name || ''} ${size}`.toLowerCase().split(/[^a-z0-9.]+/).filter(w => w.length > 1);
      const rest = priceDatabase
        .filter(e => !seen.has(e.id))
        .map(e => {
          const hay = `${e.description} ${e.size} ${(e.aliases || []).join(' ')}`.toLowerCase();
          return { entry: e, score: terms.filter(t => hay.includes(t)).length, material: matLookup.get(e.id), reason: 'all' as const };
        })
        .sort((a, b) => b.score - a.score || a.entry.description.localeCompare(b.entry.description))
        .slice(0, Math.max(0, 40 - top.length));
      return [...top, ...rest];
    }
    // v3.65 — typed search covers the whole price database; row matches rank first
    const first = allMatches.filter(m => entryMatchesSearch(m.entry, search, priceDatabase));
    const seen = new Set(allMatches.map(m => m.entry.id));
    const matLookup = buildMatLookup(materials);
    const rest = priceDatabase
      .filter(e => !seen.has(e.id) && entryMatchesSearch(e, search, priceDatabase))
      .sort((a, b) => a.description.localeCompare(b.description))
      .map(e => ({ entry: e, score: 0, material: matLookup.get(e.id), reason: 'all' as const }));
    return [...first, ...rest].slice(0, 50);
  }, [allMatches, search, priceDatabase, materials, description, size, linkedMaterial]);

  // Also filter the saved entry by search
  const showSaved = useMemo(() => {
    if (!saved) return false;
    if (!search) return true;
    return entryMatchesSearch(saved.entry, search, priceDatabase);
  }, [saved, search, priceDatabase]);

  // ⭐ My Links matches
  const confirmedLinks = useConfirmedLinks();
  const myMatches = useMemo(() => {
    const d = (description || '').toLowerCase().trim();
    const words = d.split(/[\s,./()×x\-@#&]+/).filter(w => w.length >= 2);
    const ns = normalizeSize(size || '');
    const q = search.toLowerCase();
    return confirmedLinks
      .map(l => {
        const ld = `${l.description} ${l.source}`.toLowerCase();
        let score = ld.includes(d) && d ? 10 : words.filter(w => ld.includes(w)).length * 3;
        if (score > 0 && ns && normalizeSize(l.size) === ns) score += 20;
        return { l, score };
      })
      .filter(x => x.score > 0 && (!q || [x.l.description, x.l.size, x.l.source, x.l.supplier, String(x.l.rate)].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => b.score - a.score)
      .map(x => x.l);
  }, [confirmedLinks, description, size, search]);
  // v3.66 — each price shows once: Saved > My Links > Materials > Quotes, identical prices collapsed
  const deduped = useMemo(() => {
    const skip = new Set<string>();
    if (showSaved && saved) skip.add(saved.entry.id);
    myMatches.forEach(l => { if (l.priceEntryId) skip.add(l.priceEntryId); });
    const sorted = [...filtered.filter(m => m.material), ...filtered.filter(m => !m.material)];
    return dedupeByPrice(sorted, skip);
  }, [filtered, myMatches, showSaved, saved]);
  const matGroup = useMemo(() => deduped.filter(m => m.material), [deduped]);
  const quoteGroup = useMemo(() => deduped.filter(m => !m.material), [deduped]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [activeIdx, setActiveIdx] = useState(0);
  const lim = <T,>(arr: T[], k: string) => (expanded[k] || search ? arr : arr.slice(0, 3));
  const visMy = lim(myMatches, 'my');
  const visMat = lim(matGroup, 'mat');
  const visQuote = lim(quoteGroup, 'quote');
  const selectMyLink = (l: ConfirmedLink) => {
    onSelectRate(l.rate, { priceEntryId: l.priceEntryId || '', supplierName: l.supplier || '', quoteRef: '' }, linkedMaterial?.id);
    closeDropdown();
  };
  const actions: (() => void)[] = [
    ...visMy.map(l => () => selectMyLink(l)),
    ...(showSaved && saved ? [() => handleSelectEntry(saved.entry, saved.material)] : []),
    ...visMat.map(m => () => handleSelectEntry(m.entry, m.material)),
    ...visQuote.map(m => () => handleSelectEntry(m.entry, m.material)),
  ];
  useEffect(() => { setActiveIdx(0); }, [search, open]);
  useEffect(() => {
    dropdownRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);
  const hasAnyResults = (showSaved ? 1 : 0) + deduped.length + myMatches.length > 0;
  let rowIdx = 0;

  // ── Positioning ──
  const updatePos = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const flipUp = vh - rect.bottom < 320;
    setPortalPos(flipUp
      ? { bottom: vh - rect.top + 2, left: Math.max(4, rect.right - 320), width: 320 }
      : { top: rect.bottom + 2, left: Math.max(4, rect.right - 320), width: 320 }
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePos();
    const h = () => updatePos();
    window.addEventListener('scroll', h, true);
    window.addEventListener('resize', h);
    return () => { window.removeEventListener('scroll', h, true); window.removeEventListener('resize', h); };
  }, [open, updatePos]);

  // Click outside
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t)) return;
      if (dropdownRef.current?.contains(t)) return;
      closeDropdown();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const closeDropdown = () => {
    setOpen(false);
    setSearch('');
    setManualMode(false);
    setManualValue('');
    setShowMaterialPrompt(false);
    setPendingRate(null);
  };

  const openDropdown = () => {
    if (disabled) return;
    setOpen(true);
    setManualMode(false);
    setSearch('');
    setTimeout(() => searchRef.current?.focus(), 50);
  };

  // Handle selecting a rate from the database
  const handleSelectEntry = (entry: PriceEntry, material?: Material) => {
    const source: RateSource = {
      priceEntryId: entry.id,
      supplierName: entry.supplierName,
      quoteRef: entry.quoteRef,
    };

    if (!linkedMaterial && material) {
      onSelectRate(entry.rate, source, material.id);
      closeDropdown();
      return;
    }

    if (!linkedMaterial && !material && onCreateMaterial) {
      setPendingRate({ rate: entry.rate, source });
      setShowMaterialPrompt(true);
      return;
    }

    onSelectRate(entry.rate, source, linkedMaterial?.id);
    closeDropdown();
  };

  // Handle manual rate entry
  const handleManualRate = () => {
    const rate = parseFloat(manualValue);
    if (isNaN(rate) || rate <= 0) return;

    if (!linkedMaterial && onCreateMaterial) {
      setPendingRate({ rate, source: undefined });
      setShowMaterialPrompt(true);
      return;
    }

    onSelectRate(rate, undefined, linkedMaterial?.id);
    closeDropdown();
  };

  // Material prompt actions
  const handleSaveToMaterial = (materialId: string) => {
    if (!pendingRate) return;
    onSelectRate(pendingRate.rate, pendingRate.source, materialId);
    if (onLinkMaterial) onLinkMaterial(materialId);
    closeDropdown();
  };

  const handleCreateNewMaterial = () => {
    if (!pendingRate || !onCreateMaterial) return;
    const group = inferMaterialGroup(description);
    onCreateMaterial(description, group);
    onSelectRate(pendingRate.rate, pendingRate.source);
    closeDropdown();
  };

  const handleSkipMaterial = () => {
    if (!pendingRate) return;
    onSelectRate(pendingRate.rate, pendingRate.source);
    closeDropdown();
  };

  const inferredGroup = useMemo(() => inferMaterialGroup(description), [description]);
  const groupMaterials = useMemo(() =>
    (materials || []).filter(m => m.group === inferredGroup),
    [materials, inferredGroup]
  );

  const displayRate = value > 0 ? value.toFixed(2) : '—';
  const linkedEntry = rateSource?.priceEntryId ? priceDatabase.find(e => e.id === rateSource.priceEntryId) : undefined;
  const linkKind: LinkKind = !rateSource ? 'manual'
    : linkedEntry && (linkedEntry.isEstimate || linkedEntry.autoCalc) ? 'estimate'
    : linkedEntry && linkedMaterial?.priceEntryIds.includes(linkedEntry.id) ? 'material size'
    : confirmedLinks.some(l => l.priceEntryId && l.priceEntryId === rateSource.priceEntryId) ? 'My Link'
    : 'quote';

  if (disabled) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-xs">
        {hasSource && <Link2 className="w-3 h-3 text-success shrink-0" />}
        {isManualRate && <Pencil className="w-2.5 h-2.5 text-warning/70 shrink-0" />}
        <EstimatedRate entry={linkedEntry}>{displayRate}</EstimatedRate>
      </span>
    );
  }

  const portalStyle: React.CSSProperties | undefined = portalPos ? {
    position: 'fixed',
    ...(portalPos.top !== undefined ? { top: portalPos.top } : {}),
    ...(portalPos.bottom !== undefined ? { bottom: portalPos.bottom } : {}),
    left: portalPos.left,
    width: portalPos.width,
    zIndex: 9999,
  } : undefined;

  const dropdownContent = (
    <div>
      {showMaterialPrompt ? (
        /* ══ Material save prompt ══ */
        <div>
          <div className="px-3 py-2 border-b border-border bg-muted/30">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider">Save to Material</div>
            <div className="text-xs font-medium text-foreground mt-0.5 truncate">{description}</div>
            <div className="text-[10px] text-primary font-mono mt-0.5">
              Rate: {CURRENCY_FORMAT(pendingRate?.rate ?? 0)}
              {!pendingRate?.source && (
                <span className="text-warning ml-1.5 font-sans">● Manual rate</span>
              )}
            </div>
          </div>

          {groupMaterials.length > 0 && (
            <>
              <div className="px-2.5 py-1 border-b border-border/50">
                <span className="text-[9px] text-muted-foreground uppercase tracking-wider">
                  Save under {inferredGroup}
                </span>
              </div>
              <div className="max-h-[180px] overflow-y-auto">
                {groupMaterials.map(mat => (
                  <button key={mat.id}
                    onClick={() => handleSaveToMaterial(mat.id)}
                    className="w-full px-2.5 py-2 text-left flex items-center gap-2 hover:bg-primary/10 transition-colors border-b border-border/20 last:border-0"
                  >
                    <Package className="w-3.5 h-3.5 text-primary shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-foreground font-medium truncate">{mat.name}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {mat.unit} · {mat.sizeAliases.length} size{mat.sizeAliases.length !== 1 ? 's' : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="border-t border-border/40">
            {onCreateMaterial && (
              <button onClick={handleCreateNewMaterial}
                className="w-full px-2.5 py-2 text-left flex items-center gap-2 hover:bg-muted/50 transition-colors border-b border-border/20"
              >
                <Plus className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="text-[11px]">
                  <span className="text-muted-foreground">New material: </span>
                  <span className="text-foreground font-medium">&quot;{description}&quot;</span>
                  <span className="text-[9px] text-primary ml-1">→ {inferredGroup}</span>
                </span>
              </button>
            )}
            <button onClick={handleSkipMaterial}
              className="w-full px-2.5 py-1.5 text-left text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-colors"
            >
              Skip — don&apos;t save to material
            </button>
          </div>
        </div>
      ) : manualMode ? (
        /* ══ Manual rate entry ══ */
        <div className="px-3 py-3">
          <div className="text-[10px] text-muted-foreground uppercase tracking-wider mb-2">Enter Manual Rate</div>
          <div className="flex items-center gap-1 text-[9px] text-warning bg-warning/10 rounded px-2 py-1 mb-2">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>This rate is not from an uploaded quotation</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">K</span>
            <input
              ref={manualRef}
              value={manualValue}
              onChange={e => setManualValue(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); handleManualRate(); }
                if (e.key === 'Escape') { e.preventDefault(); setManualMode(false); }
              }}
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              className="flex-1 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground font-mono"
              autoFocus
            />
            <button
              onClick={handleManualRate}
              disabled={!manualValue || isNaN(parseFloat(manualValue)) || parseFloat(manualValue) <= 0}
              className="text-[10px] font-medium text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed rounded px-3 py-1.5 transition-colors"
            >
              Set
            </button>
          </div>
          <button onClick={() => setManualMode(false)}
            className="text-[10px] text-muted-foreground hover:text-foreground mt-2 transition-colors"
          >
            ← Back to search
          </button>
        </div>
      ) : (
        /* ══ Rate search ══ */
        <>
          {(hasSource || isManualRate) && <LinkedToCard entry={linkedEntry} kind={linkKind} rate={value} />}
          {/* Search header */}
          <div className="px-2.5 py-2 border-b border-border bg-muted/30">
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Select Rate from Quotations</div>
            <div className="text-[10px] text-foreground truncate mb-1.5">
              <span className="font-medium">{description}</span>
              {size && size !== '-' && <span className="text-muted-foreground"> · {size}</span>}
            </div>
            <div className="flex items-center gap-1.5 bg-muted rounded-md px-2 h-7">
              <Search className="w-3 h-3 text-muted-foreground shrink-0" />
              <input
                ref={searchRef}
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') { e.preventDefault(); closeDropdown(); }
                  if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, actions.length - 1)); }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, 0)); }
                  if (e.key === 'Enter' && actions[activeIdx]) { e.preventDefault(); actions[activeIdx](); }
                }}
                placeholder="Search codes, suppliers..."
                className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground text-foreground"
              />
              {search && (
                <button onClick={() => setSearch('')} className="text-muted-foreground hover:text-foreground" aria-label="Clear search">
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="max-h-[260px] overflow-y-auto">
            {visMy.length > 0 && <GroupHeader label="⭐ My Links" count={myMatches.length} />}
            {visMy.map(l => {
              const i = rowIdx++;
              return (
                <button key={l.id} onClick={() => selectMyLink(l)} data-active={i === activeIdx || undefined}
                  className={`w-full px-2.5 py-1.5 text-left flex items-center gap-2 bg-warning/5 hover:bg-warning/10 transition-colors border-b border-border/20 ${i === activeIdx ? 'ring-2 ring-inset ring-primary' : ''}`}>
                  <span className="text-[11px] shrink-0">⭐</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] text-foreground truncate">{l.source}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{l.description}{l.size ? ` · ${l.size}` : ''}{l.supplier ? ` · ${l.supplier}` : ''}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-primary font-mono font-semibold text-xs">{CURRENCY_FORMAT(l.rate)}</div>
                    <div className="text-[9px] text-muted-foreground">{l.unit}</div>
                  </div>
                </button>
              );
            })}
            {!search && myMatches.length > 3 && <ShowMore open={!!expanded.my} n={myMatches.length - 3} onClick={() => setExpanded(e => ({ ...e, my: !e.my }))} />}

            {showSaved && saved && (() => { const i = rowIdx++; return (
              <SavedEntryRow entry={saved.entry} material={saved.material} active={i === activeIdx}
                onSelect={() => handleSelectEntry(saved.entry, saved.material)} />
            ); })()}

            {visMat.length > 0 && <GroupHeader label="Materials" count={matGroup.length} />}
            {visMat.map(({ entry, material: entryMat, others }) => { const i = rowIdx++; return (
              <EntryRow key={entry.id} entry={entry} material={entryMat} isEstimate={entry.isEstimate} priceDatabase={priceDatabase} materials={materials} others={others} active={i === activeIdx}
                onSelect={() => handleSelectEntry(entry, entryMat)} />
            ); })}
            {!search && matGroup.length > 3 && <ShowMore open={!!expanded.mat} n={matGroup.length - 3} onClick={() => setExpanded(e => ({ ...e, mat: !e.mat }))} />}

            {visQuote.length > 0 && <GroupHeader label="Quotes" count={quoteGroup.length} />}
            {visQuote.map(({ entry, material: entryMat, others }) => { const i = rowIdx++; return (
              <EntryRow key={entry.id} entry={entry} material={entryMat} isEstimate={entry.isEstimate} priceDatabase={priceDatabase} materials={materials} others={others} active={i === activeIdx}
                onSelect={() => handleSelectEntry(entry, entryMat)} />
            ); })}
            {!search && quoteGroup.length > 3 && <ShowMore open={!!expanded.quote} n={quoteGroup.length - 3} onClick={() => setExpanded(e => ({ ...e, quote: !e.quote }))} />}

            {!hasAnyResults && (
              <div className="px-3 py-4 text-center text-[11px] text-muted-foreground">
                {priceDatabase.length === 0
                  ? 'No quotation items uploaded yet'
                  : search
                    ? 'No results for search'
                    : 'No matching prices found — try searching above'}
              </div>
            )}
          </div>

          {/* Manual rate option */}
          <div className="border-t border-border/40">
            <button
              onClick={() => { setManualMode(true); setManualValue(value > 0 ? value.toFixed(2) : ''); setTimeout(() => manualRef.current?.focus(), 50); }}
              className="w-full px-2.5 py-2 text-left flex items-center gap-2 hover:bg-muted/50 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5 text-warning shrink-0" />
              <span className="text-[11px]">
                <span className="text-muted-foreground">Enter rate manually</span>
                <span className="text-[9px] text-warning ml-1.5">● manual rate</span>
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="inline-flex items-center gap-0.5">
      {hasSource && (
        <span title={`Rate from ${rateSource!.supplierName}${rateSource!.quoteRef ? ` — ${rateSource!.quoteRef}` : ''}`}>
          <Link2 className="w-3 h-3 text-success shrink-0" />
        </span>
      )}
      {isManualRate && (
        <span title="Manual rate — not from uploaded codes">
          <Pencil className="w-2.5 h-2.5 text-warning/70 shrink-0" />
        </span>
      )}

      <button
        ref={triggerRef}
        data-cell-trigger=""
        title="Space/F2/click: search rates · Enter: next row"
        onClick={openDropdown}
        className="font-mono text-xs hover:text-primary transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm px-0.5"
      >
        <EstimatedRate entry={linkedEntry}>{displayRate}</EstimatedRate>
      </button>

      {open && portalStyle && createPortal(
        <div ref={dropdownRef} style={portalStyle}
          className="bg-card border border-border rounded-lg shadow-lg overflow-hidden"
        >
          {dropdownContent}
        </div>,
        document.body
      )}
    </div>
  );
}
