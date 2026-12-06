import { useState, useRef, useEffect, useMemo } from 'react';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown, ChevronRight, Save, Ruler, Zap, Link2, X, Plus } from 'lucide-react';
import ConfirmPricePanel from './ConfirmPricePanel';
import { findUsedElsewhere } from '../lib/usedElsewhere';
import { Material, PriceEntry, TIMBER_SIZES, CURRENCY_FORMAT, extractCrossSection, parseLengthFromSize, RateSource, IMPERIAL_SIZE_MAP, normalizeSize, interpolatePrice } from '../types';

interface Props {
  value: string;
  onChange: (v: string) => void;
  /** The material this item is linked to — shows material-specific sizes */
  material?: Material | null;
  /** All materials in the system — for cross-material size suggestions */
  allMaterials?: Material[];
  /** Price entries for this material (to show rates next to sizes) */
  priceDatabase?: PriceEntry[];
  /** Called when a size selection resolves to a known price */
  onRateResolved?: (rate: number, source: RateSource) => void;
  /** Called when the user wants to save a manually-typed size to the material */
  onSaveSize?: (size: string) => void;
  /** Called when a size was hand-edited — the row's rate should be marked unconfirmed */
  onRateUnconfirmed?: () => void;
  /** Current rate on the row (used for "Add this size + rate to price list") */
  currentRate?: number;
  /** Save the edited size + current rate as a new price entry and link it */
  onAddPriceEntry?: (size: string, rate: number, description: string) => void;
  /** Link a price entry from the Confirm price box in one update (size + rate + source), attaching it to the material */
  onLinkEntry?: (entry: PriceEntry, size: string) => void;
  /** Row description — seeds the Confirm price search when no material is linked */
  description?: string;
  disabled?: boolean;
  className?: string;
  width?: string;
}

interface SizeOption {
  label: string;
  rate?: number;
  priceEntry?: PriceEntry;
  isEstimate?: boolean;
}

/** Group price entries by cross-section, then by length */
interface SizeGroup {
  crossSection: string; // e.g. "75×50mm"
  csKey: string; // e.g. "75x50"
  options: SizeOption[];
}

function buildSizeGroups(material: Material | null | undefined, priceDatabase: PriceEntry[]): SizeGroup[] {
  if (!material || priceDatabase.length === 0) return [];

  // Get entries for this material
  const entries = material.priceEntryIds
    .map(id => priceDatabase.find(p => p.id === id))
    .filter(Boolean) as PriceEntry[];

  if (entries.length === 0) return [];

  // Group by cross-section
  const groups = new Map<string, { display: string; entries: PriceEntry[] }>();

  for (const entry of entries) {
    const cs = extractCrossSection(entry.size);
    const csKey = cs || 'other';
    const csDisplay = cs ? cs.replace('x', '×') + 'mm' : 'Other';

    if (!groups.has(csKey)) groups.set(csKey, { display: csDisplay, entries: [] });
    groups.get(csKey)!.entries.push(entry);
  }

  const result: SizeGroup[] = [];

  for (const [csKey, { display, entries: groupEntries }] of groups) {
    // Sort by length
    const sorted = [...groupEntries].sort((a, b) => {
      const la = parseLengthFromSize(a.size);
      const lb = parseLengthFromSize(b.size);
      if (la === null && lb === null) return 0;
      if (la === null) return 1;
      if (lb === null) return -1;
      return la - lb;
    });

    const options: SizeOption[] = sorted.map(entry => {
      const len = parseLengthFromSize(entry.size);
      const label = len !== null ? `${display} / ${len}m` : entry.size;
      return {
        label,
        rate: entry.rate,
        priceEntry: entry,
        isEstimate: entry.isEstimate,
      };
    });

    result.push({ crossSection: display, csKey, options });
  }

  // Sort by first dimension
  result.sort((a, b) => {
    if (a.csKey === 'other') return 1;
    if (b.csKey === 'other') return -1;
    const an = parseInt(a.csKey);
    const bn = parseInt(b.csKey);
    return an - bn;
  });

  return result;
}

export default function MaterialSizeDropdown({ value, onChange, material, allMaterials = [], priceDatabase = [], onRateResolved, onSaveSize, onRateUnconfirmed, currentRate = 0, onAddPriceEntry, onLinkEntry, description, disabled, className = '', width = 'w-[180px]' }: Props) {
  const [open, setOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [confirm, setConfirm] = useState<{ size: string } | null>(null);
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [rateSuggestion, setRateSuggestion] = useState<{ rate: number; source: string } | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const normalize = (s: string) => s.toLowerCase().replace(/x/g, '×').replace(/\s/g, '');
  // The input is pre-filled with the current size — only filter once the user actually edits it
  const search = normalize(inputText) === normalize(value || '') ? '' : inputText;

  // Build price-aware size groups from material's price entries
  const sizeGroups = useMemo(
    () => buildSizeGroups(material, priceDatabase),
    [material, priceDatabase]
  );

  // Size → Rate link: this material's own price entry for an exact (normalised) size
  const ownEntries = useMemo(() => material
    ? (material.priceEntryIds.map(id => priceDatabase.find(p => p.id === id)).filter(Boolean) as PriceEntry[])
    : [], [material, priceDatabase]);
  const linkedEntryForSize = (label: string): PriceEntry | undefined => {
    const n = normalizeSize(label);
    const matches = ownEntries.filter(e => normalizeSize(e.size) === n);
    return matches.find(e => e.rate > 0) || matches[0];
  };
  const [manualRate, setManualRate] = useState('');
  /** v3.52 "Set rate" opens the full Confirm price box: searches quotes, manual prices, links and estimates, plus own description + rate */
  const openRateForm = (size: string) => { setOpen(false); setConfirm({ size }); };

  const hasPriceGroups = sizeGroups.length > 0 && sizeGroups.some(g => g.options.length > 0);

  // Fallback: material sizes (from aliases) + general timber sizes
  const materialSizes = [...(material?.sizeAliases || [])].sort((a, b) => {
    if (b.useCount !== a.useCount) return b.useCount - a.useCount;
    return a.id < b.id ? 1 : -1;
  }).map(s => s.label);
  const otherSizes = TIMBER_SIZES.filter(ts => !materialSizes.some(ms => normalize(ms) === normalize(ts)));

  const allFallbackOptions = [...materialSizes, ...otherSizes];
  const filteredFallback = search
    ? allFallbackOptions.filter(o => {
        const s = normalize(search);
        return normalize(o).includes(s);
      })
    : allFallbackOptions;

  // Cross-material sizes: collect sizes from ALL other materials, deduped
  const crossMaterialSizes = useMemo(() => {
    if (allMaterials.length === 0) return [];
    const s = search.trim() ? normalize(search.trim()) : '';
    const currentIds = new Set(materialSizes.map(ms => normalize(ms)));
    const seen = new Set<string>();
    const results: { label: string; materialName: string; materialId: string }[] = [];
    for (const mat of allMaterials) {
      if (material && mat.id === material.id) continue;
      const entrySizes = (mat.priceEntryIds || []).map(id => priceDatabase.find(p => p.id === id)?.size).filter((x): x is string => !!x && x !== '-');
      for (const label of [...(mat.sizeAliases || []).map(a => a.label), ...entrySizes]) {
        const alias = { label };
        const n = normalize(alias.label);
        // Only hide it when this material already has a RATED entry for the same size (v3.63)
        if ((linkedEntryForSize(alias.label)?.rate ?? 0) > 0) continue;
        const nk = normalizeSize(alias.label) || n;
        if ((!s || n.includes(s)) && !seen.has(nk)) {
          seen.add(nk);
          results.push({ label: alias.label, materialName: mat.name, materialId: mat.id });
        }
      }
    }
    return results;
  }, [search, allMaterials, material, materialSizes, priceDatabase, ownEntries]); // eslint-disable-line react-hooks/exhaustive-deps

  // v3.52 Saved rates on OTHER materials whose description (or size) matches the search
  const savedRateMatches = useMemo(() => {
    const s = search.trim() ? normalize(search.trim()) : '';
    if (!s) return [];
    const out: { entry: PriceEntry; materialName: string }[] = [];
    const seen = new Set<string>();
    for (const mat of allMaterials) {
      if (material && mat.id === material.id) continue;
      for (const id of mat.priceEntryIds || []) {
        const e = priceDatabase.find(p => p.id === id);
        if (!e || e.rate <= 0 || seen.has(e.id)) continue;
        if (normalize(e.description || '') === normalize(mat.name)) continue; // only custom descriptions
        if (normalize(e.description || '').includes(s) || normalize(e.size || '').includes(s)) { seen.add(e.id); out.push({ entry: e, materialName: mat.name }); }
      }
    }
    return out.slice(0, 8);
  }, [search, allMaterials, material, priceDatabase]);

  // v3.63 Same timber used elsewhere (BOQ rows, My Links, saved descriptions) — searches straight away when the current size has no rate
  const valueUnrated = !!value && value !== '-' && !((linkedEntryForSize(value)?.rate ?? 0) > 0);
  const elsewhereQuery = search.trim() || (valueUnrated ? value : '');
  const elsewhere = open && elsewhereQuery
    ? findUsedElsewhere(elsewhereQuery, priceDatabase, new Set(ownEntries.filter(e => e.rate > 0 && normalizeSize(e.size) === normalizeSize(value || '')).map(e => e.id)))
    : [];
  const pickElsewhere = (entry: PriceEntry, size: string) => {
    linkEntry(entry, size);
    if (material && onSaveSize && !materialSizes.some(ms => normalizeSize(ms) === normalizeSize(size))) onSaveSize(size);
    setOpen(false);
  };

  // Typed text, or the row's current size when the box is untouched
  const rateTarget = inputText.trim() && inputText.trim() !== '-' ? inputText.trim() : '';
  const typedLinked = rateTarget ? linkedEntryForSize(rateTarget) : undefined;
  const typedRate = typedLinked && typedLinked.rate > 0 ? typedLinked.rate : 0;
  const showSetRateRow = !!rateTarget && !!onAddPriceEntry;

  // Filter price groups by search — match against display label AND the original price entry size/description
  const filteredGroups = useMemo(() => {
    if (!search) return sizeGroups;
    const s = normalize(search);
    return sizeGroups
      .map(g => ({
        ...g,
        options: g.options.filter(o =>
          normalize(o.label).includes(s) ||
          (o.priceEntry && normalize(o.priceEntry.size).includes(s)) ||
          (o.priceEntry && normalize(o.priceEntry.description).includes(s))
        ),
      }))
      .filter(g => g.options.length > 0 || normalize(g.crossSection).includes(s));
  }, [sizeGroups, search]);

  // Check if manually typed size is new
  const isNewSize = search.trim() && material && !materialSizes.some(ms => normalize(ms) === normalize(search.trim()));

  const handleSelectPriced = (opt: SizeOption) => {
    onChange(opt.label);
    if (opt.priceEntry && onRateResolved) {
      onRateResolved(opt.priceEntry.rate, {
        priceEntryId: opt.priceEntry.id,
        supplierName: opt.priceEntry.supplierName,
        quoteRef: opt.priceEntry.quoteRef,
      });
    }
    setOpen(false);
  };

  /** Resolve a rate from a set of price entries for a given size label. Returns true if resolved. */
  const resolveRateFromEntries = (sizeLabel: string, entries: PriceEntry[]): boolean => {
    if (entries.length === 0 || !onRateResolved) return false;

    // 1. Exact match
    const match = entries.find(e => normalize(e.size) === normalize(sizeLabel));
    if (match) {
      onRateResolved(match.rate, {
        priceEntryId: match.id,
        supplierName: match.supplierName,
        quoteRef: match.quoteRef,
      });
      return true;
    }

    // 2. Cross-section match
    const cs = extractCrossSection(sizeLabel);
    if (cs) {
      const csMatches = entries.filter(e => extractCrossSection(e.size) === cs);
      if (csMatches.length > 0) {
        const targetLen = parseLengthFromSize(sizeLabel);
        if (targetLen !== null) {
          const exactLenMatch = csMatches.find(e => {
            const eLen = parseLengthFromSize(e.size);
            return eLen !== null && Math.abs(eLen - targetLen) < 0.05;
          });
          if (exactLenMatch) {
            onRateResolved(exactLenMatch.rate, {
              priceEntryId: exactLenMatch.id,
              supplierName: exactLenMatch.supplierName,
              quoteRef: exactLenMatch.quoteRef,
            });
            return true;
          }
          // Try interpolation
          const withLens = csMatches
            .map(e => ({ length: parseLengthFromSize(e.size)!, rate: e.rate, size: e.size, entry: e }))
            .filter(x => x.length !== null);
          const interp = interpolatePrice(targetLen, withLens);
          if (interp) {
            const closest = withLens.reduce((a, b) => Math.abs(a.length - targetLen) < Math.abs(b.length - targetLen) ? a : b);
            onRateResolved(interp.rate, {
              priceEntryId: closest.entry.id,
              supplierName: closest.entry.supplierName,
              quoteRef: closest.entry.quoteRef,
            });
            setRateSuggestion({ rate: interp.rate, source: `Interpolated from ${interp.lowSize} (K${interp.lowRate}) – ${interp.highSize} (K${interp.highRate})` });
            setTimeout(() => setRateSuggestion(null), 5000);
            return true;
          }
          // Fallback: cheapest cross-section match
          const cheapest = csMatches.reduce((a, b) => a.rate < b.rate ? a : b);
          onRateResolved(cheapest.rate, {
            priceEntryId: cheapest.id,
            supplierName: cheapest.supplierName,
            quoteRef: cheapest.quoteRef,
          });
          return true;
        } else {
          const cheapest = csMatches.reduce((a, b) => a.rate < b.rate ? a : b);
          onRateResolved(cheapest.rate, {
            priceEntryId: cheapest.id,
            supplierName: cheapest.supplierName,
            quoteRef: cheapest.quoteRef,
          });
          return true;
        }
      }
    }
    return false;
  };

  /** Search ALL materials' price entries for a size match */
  const resolveRateFromAllMaterials = (sizeLabel: string): boolean => {
    if (priceDatabase.length === 0 || !onRateResolved) return false;
    for (const mat of allMaterials) {
      if (material && mat.id === material.id) continue;
      const entries = mat.priceEntryIds
        .map(id => priceDatabase.find(p => p.id === id))
        .filter(Boolean) as PriceEntry[];
      if (resolveRateFromEntries(sizeLabel, entries)) return true;
    }
    return false;
  };

  /** v3.49 Shared sizes: every rated entry for this (normalised) size on OTHER materials */
  const [rateChoice, setRateChoice] = useState<{ size: string; options: { entry: PriceEntry; materialName: string }[] } | null>(null);
  const sharedRatesFor = (sizeLabel: string) => {
    const n = normalizeSize(sizeLabel);
    if (!n) return [];
    const out: { entry: PriceEntry; materialName: string }[] = [];
    const seenIds = new Set<string>();
    for (const mat of allMaterials) {
      if (material && mat.id === material.id) continue;
      for (const id of mat.priceEntryIds || []) {
        const e = priceDatabase.find(p => p.id === id);
        if (e && e.rate > 0 && !seenIds.has(e.id) && normalizeSize(e.size) === n) { seenIds.add(e.id); out.push({ entry: e, materialName: mat.name }); }
      }
    }
    return out;
  };
  /** Returns true when the size was handled through a shared rate (linked, or a chooser shown) */
  const tryShared = (sizeLabel: string): boolean => {
    if (!onRateResolved) return false;
    const opts = sharedRatesFor(sizeLabel);
    if (opts.length === 0) return false;
    const distinct = new Set(opts.map(o => o.entry.rate.toFixed(2)));
    setOpen(false);
    if (distinct.size === 1) {
      linkEntry(opts[0].entry, sizeLabel);
      if (material && onSaveSize && !materialSizes.some(ms => normalizeSize(ms) === normalizeSize(sizeLabel))) onSaveSize(sizeLabel);
    } else {
      onChange(sizeLabel);
      setRateChoice({ size: sizeLabel, options: opts });
    }
    return true;
  };

  const handleSelectPlain = (sizeLabel: string) => {
    // Size is the link: use this size's own price entry, otherwise unlink and ask for a rate
    const linked = linkedEntryForSize(sizeLabel);
    if (linked && linked.rate > 0) {
      onChange(sizeLabel);
      onRateResolved?.(linked.rate, { priceEntryId: linked.id, supplierName: linked.supplierName, quoteRef: linked.quoteRef });
    } else if (tryShared(sizeLabel)) {
      return;
    } else if (material) {
      handleEditedSize(sizeLabel);
    } else {
      onChange(sizeLabel);
      if (priceDatabase.length > 0 && onRateResolved && !resolveRateFromAllMaterials(sizeLabel)) handleEditedSize(sizeLabel);
    }
    // Show save prompt if new size
    if (isNewSize && onSaveSize) {
      setShowSavePrompt(true);
      setTimeout(() => setShowSavePrompt(false), 4000);
    }
    setOpen(false);
  };

  /** Handle selecting a size from the cross-material pool — resolve price from the SOURCE material */
  const handleSelectCrossMaterial = (sizeLabel: string, sourceMaterialId: string) => {
    if (tryShared(sizeLabel)) return;
    onChange(sizeLabel);
    if (priceDatabase.length > 0 && onRateResolved) {
      // Try source material's price entries first
      const sourceMat = allMaterials.find(m => m.id === sourceMaterialId);
      if (sourceMat) {
        const entries = sourceMat.priceEntryIds
          .map(id => priceDatabase.find(p => p.id === id))
          .filter(Boolean) as PriceEntry[];
        if (!resolveRateFromEntries(sizeLabel, entries)) {
          // Fall back: try current material, then all materials
          if (material) {
            const currentEntries = material.priceEntryIds
              .map(id => priceDatabase.find(p => p.id === id))
              .filter(Boolean) as PriceEntry[];
            if (!resolveRateFromEntries(sizeLabel, currentEntries)) {
              resolveRateFromAllMaterials(sizeLabel);
            }
          } else {
            resolveRateFromAllMaterials(sizeLabel);
          }
        }
      }
    }
    // Show save prompt if new size
    if (isNewSize && onSaveSize) {
      setShowSavePrompt(true);
      setTimeout(() => setShowSavePrompt(false), 4000);
    }
    setOpen(false);
  };

  /** Hand-edited size: save it, mark rate unconfirmed, and ask the user to confirm the price */
  const handleEditedSize = (size: string) => {
    onChange(size);
    setOpen(false);
    if (!onRateResolved) return;
    onRateUnconfirmed?.();
    setConfirm({ size });
  };

  const linkEntry = (e: PriceEntry, size: string) => {
    if (onLinkEntry) onLinkEntry(e, size);
    else {
      if (size !== value) onChange(size);
      onRateResolved?.(e.rate, { priceEntryId: e.id, supplierName: e.supplierName, quoteRef: e.quoteRef });
    }
    setConfirm(null);
  };

  const commitSearch = () => {
    if (search.trim()) handleEditedSize(search.trim());
  };

  const toggleGroup = (csKey: string) => {
    setExpandedGroups(prev =>
      prev.includes(csKey) ? prev.filter(k => k !== csKey) : [...prev, csKey]
    );
  };

  useEffect(() => {
    if (open) {
      setInputText(value || '');
      setShowSavePrompt(false);
      setConfirm(null);
      // Auto-expand all groups on open
      setExpandedGroups(sizeGroups.map(g => g.csKey));
      setTimeout(() => {
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        const end = el.value.length;
        el.setSelectionRange(end, end);
      }, 50);
    }
  }, [open]);

  if (disabled) {
    return <span className={`text-xs text-muted-foreground ${className}`}>{value || '—'}</span>;
  }

  return (
    <div className="relative">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className={`flex items-center justify-between gap-0.5 h-7 text-xs border border-transparent hover:border-border bg-transparent px-1 rounded cursor-pointer ${className}`}>
            <span className="truncate">{!value || value === '-' ? '—' : value}</span>
            <ChevronDown className="w-3 h-3 opacity-50 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent className={`${width} min-w-[220px] p-1`} align="start">
          <div className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Size</div>
          <input
            ref={inputRef}
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            placeholder="Type or search size..."
            aria-label="Filter sizes"
            className="w-full text-xs px-2 py-1.5 bg-muted rounded outline-none focus-visible:ring-1 focus-visible:ring-ring mb-1 text-foreground placeholder:text-muted-foreground"
            onKeyDown={e => {
              if (e.key === 'Escape') {
                // Excel feel: Esc closes but keeps what was typed
                if (search.trim() && search.trim() !== (value || '').trim()) { e.preventDefault(); commitSearch(); }
                return;
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                const typed = search.trim();
                if (!typed) { setOpen(false); return; } // unchanged
                const n = normalize(typed);
                const exactPriced = sizeGroups.flatMap(g => g.options).find(o =>
                  normalize(o.label) === n || (o.priceEntry && normalize(o.priceEntry.size) === n));
                if (exactPriced) handleSelectPriced(exactPriced);
                else commitSearch();
              }
            }}
          />

          <button
            onClick={() => { onChange('-'); setOpen(false); }}
            className={`w-full text-left text-xs px-2 py-1.5 mb-1 rounded border border-dashed border-border hover:bg-accent transition-colors ${!value || value === '-' ? 'text-foreground font-medium' : 'text-muted-foreground'}`}
          >
            — No size
          </button>
          <div className="max-h-[300px] overflow-y-auto">
            {showSetRateRow && (
              <button onClick={() => openRateForm(rateTarget)}
                className="w-full text-left text-xs px-2 py-1.5 mb-1 rounded bg-primary/10 text-primary font-medium hover:bg-primary/20 transition-colors flex items-center gap-1.5">
                <Plus className="w-3 h-3 shrink-0" /><span className="truncate">{typedRate ? 'Set new rate' : 'Set rate'} for "{rateTarget}"</span>
                {typedRate > 0 && <span className="ml-auto text-[9px] text-muted-foreground font-normal shrink-0">now {CURRENCY_FORMAT(typedRate)}</span>}
              </button>
            )}
            {elsewhere.length > 0 && (
              <>
                <div className="px-2 py-1"><span className="text-[9px] text-primary uppercase tracking-wider font-semibold">Same timber used elsewhere</span></div>
                {elsewhere.map(m => (
                  <button key={`else_${m.entry.id}`} onClick={() => pickElsewhere(m.entry, m.size)}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-accent transition-colors flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block text-xs text-foreground truncate">{m.description}</span>
                      <span className="block text-[10px] text-muted-foreground truncate">{m.size}{m.supplier ? ` · ${m.supplier}` : ''} · {m.from}</span>
                    </span>
                    <span className="text-primary font-mono font-semibold text-[11px] shrink-0">{CURRENCY_FORMAT(m.entry.rate)}</span>
                  </button>
                ))}
              </>
            )}
            {savedRateMatches.length > 0 && (
              <>
                <div className="px-2 py-1"><span className="text-[9px] text-muted-foreground uppercase tracking-wider">Saved rates</span></div>
                {savedRateMatches.map(({ entry, materialName }) => (
                  <button key={`saved_${entry.id}`} onClick={() => { linkEntry(entry, entry.size); if (material && onSaveSize && !materialSizes.some(ms => normalizeSize(ms) === normalizeSize(entry.size))) onSaveSize(entry.size); setOpen(false); }}
                    className="w-full text-left px-2 py-1.5 rounded hover:bg-accent transition-colors flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block text-xs text-foreground truncate">{entry.description}</span>
                      <span className="block text-[10px] text-muted-foreground truncate">{entry.size} · {materialName}</span>
                    </span>
                    <span className="text-primary font-mono font-semibold text-[11px] shrink-0">{CURRENCY_FORMAT(entry.rate)}</span>
                  </button>
                ))}
              </>
            )}
            {/* Price-aware grouped view (when material has linked prices) */}
            {hasPriceGroups && (
              <>
                {filteredGroups.map(group => {
                  const isExpanded = expandedGroups.includes(group.csKey);
                  return (
                    <div key={group.csKey} className="mb-0.5">
                      <button
                        onClick={() => toggleGroup(group.csKey)}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 text-left bg-muted/60 hover:bg-muted transition-colors rounded border-l-2 border-l-primary"
                      >
                        {isExpanded
                          ? <ChevronDown className="w-3 h-3 text-primary shrink-0" />
                          : <ChevronRight className="w-3 h-3 text-primary shrink-0" />}
                        <Ruler className="w-3 h-3 text-success shrink-0" />
                        <span className="text-[11px] font-bold text-foreground">{group.crossSection}</span>
                        {IMPERIAL_SIZE_MAP[group.crossSection] && (
                          <span className="text-[10px] text-muted-foreground font-medium">({IMPERIAL_SIZE_MAP[group.crossSection]})</span>
                        )}
                        <span className="text-[10px] text-muted-foreground ml-auto">{group.options.length} len.</span>
                      </button>
                      {isExpanded && (
                        <div className="ml-3 mb-1 pl-2 border-l border-primary/20">
                          {group.options.map(opt => {
                            const len = opt.priceEntry ? parseLengthFromSize(opt.priceEntry.size) : null;
                            return (
                            <button
                              key={opt.priceEntry?.id || opt.label}
                              onClick={() => handleSelectPriced(opt)}
                              className={`w-full text-left text-xs px-2 py-1.5 rounded hover:bg-accent transition-colors flex items-center justify-between gap-1 ${
                                normalize(opt.label) === normalize(value) ? 'bg-accent text-accent-foreground font-medium' : 'text-foreground'
                              }`}
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                {len !== null ? (
                                  <span className="font-mono font-medium">{len}m</span>
                                ) : (
                                  <span className="truncate">{opt.label}</span>
                                )}
                                {opt.isEstimate && (
                                  <span className="text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5 shrink-0">EST</span>
                                )}
                              </span>
                              {opt.rate !== undefined && (
                                <span className="text-primary font-mono font-semibold shrink-0 text-[11px]">
                                  {CURRENCY_FORMAT(opt.rate)}
                                </span>
                              )}
                            </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Divider before fallback sizes */}
                {!search && (materialSizes.length > 0 || otherSizes.length > 0) && (
                  <div className="px-2 py-1 border-t border-border/30 mt-1">
                    <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Other Sizes (no price linked)</span>
                  </div>
                )}
              </>
            )}

            {/* Fallback: plain size list (when no price groups or for non-priced sizes) */}
            {(!hasPriceGroups || !search) && (
              <>
                {/* Material-specific sizes section header (only when no price groups) */}
                {!hasPriceGroups && materialSizes.length > 0 && !search && (
                  <div className="px-2 py-1 border-b border-border/30">
                    <span className="text-[9px] text-primary uppercase tracking-wider font-medium">
                      {material?.name} Sizes
                    </span>
                  </div>
                )}
                {(search ? filteredFallback : (hasPriceGroups ? otherSizes : materialSizes)).map(opt => (
                  <button
                    key={`plain_${opt}`}
                    onClick={() => handleSelectPlain(opt)}
                    className={`w-full text-left text-xs px-2 py-1.5 rounded hover:bg-accent transition-colors ${opt === value ? 'bg-accent text-accent-foreground font-medium' : 'text-foreground'}`}
                  >
                    <span className="flex items-center justify-between gap-1 w-full">
                      <span className="truncate">
                        {opt}
                        {!hasPriceGroups && materialSizes.includes(opt) && !search && (
                          <span className="text-[9px] text-primary ml-1">★</span>
                        )}
                      </span>
                      {material && materialSizes.includes(opt) && (() => {
                        const le = linkedEntryForSize(opt);
                        return le && le.rate > 0
                          ? <span className="text-primary font-mono font-semibold text-[11px] shrink-0">{CURRENCY_FORMAT(le.rate)}</span>
                          : <span className="text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5 shrink-0 flex items-center gap-0.5" title="No rate linked — click to link one"><Link2 className="w-2.5 h-2.5" />no rate</span>;
                      })()}
                      {onAddPriceEntry && !(material && materialSizes.includes(opt) && (linkedEntryForSize(opt)?.rate ?? 0) > 0) && (
                        <span role="button" tabIndex={0} onClick={e => { e.stopPropagation(); openRateForm(opt); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); openRateForm(opt); } }}
                          className="text-[9px] text-primary hover:underline shrink-0 ml-1">Set rate…</span>
                      )}
                    </span>
                  </button>
                ))}

                {/* General sizes (when no price groups) */}
                {!hasPriceGroups && !search && otherSizes.length > 0 && materialSizes.length > 0 && (
                  <>
                    <div className="px-2 py-1 border-t border-border/30 mt-1">
                      <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Other Sizes</span>
                    </div>
                    {otherSizes.map(opt => (
                      <button
                        key={`other_${opt}`}
                        onClick={() => handleSelectPlain(opt)}
                        className={`w-full text-left text-xs px-2 py-1.5 rounded hover:bg-accent transition-colors flex items-center justify-between ${opt === value ? 'bg-accent text-accent-foreground font-medium' : 'text-foreground'}`}
                      >
                        <span className="truncate">{opt}</span>
                        {onAddPriceEntry && !(material && materialSizes.includes(opt) && (linkedEntryForSize(opt)?.rate ?? 0) > 0) && (
                        <span role="button" tabIndex={0} onClick={e => { e.stopPropagation(); openRateForm(opt); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); e.preventDefault(); openRateForm(opt); } }}
                          className="text-[9px] text-primary hover:underline shrink-0 ml-1">Set rate…</span>
                      )}
                      </button>
                    ))}
                  </>
                )}
              </>
            )}

            {/* Cross-material sizes (global shared pool) */}
            {crossMaterialSizes.length > 0 && (
              <>
                <div className="px-2 py-1 border-t border-border/30 mt-1">
                  <span className="text-[9px] text-muted-foreground uppercase tracking-wider">From other materials</span>
                </div>
                {crossMaterialSizes.map(cs => (
                  <button
                    key={`xmat_${cs.label}`}
                    onClick={() => handleSelectCrossMaterial(cs.label, cs.materialId)}
                    className={`w-full text-left text-xs px-2 py-1.5 rounded hover:bg-accent transition-colors flex items-center justify-between gap-1 ${normalize(cs.label) === normalize(value) ? 'bg-accent text-accent-foreground font-medium' : 'text-foreground'}`}
                  >
                    <span className="break-words">{cs.label}</span>
                    <span className="text-[9px] text-muted-foreground shrink-0">({cs.materialName})</span>
                  </button>
                ))}
              </>
            )}

            {filteredFallback.length === 0 && filteredGroups.length === 0 && crossMaterialSizes.length === 0 && elsewhere.length === 0 && (
              <div className="px-2 py-2 text-center">
                <p className="text-xs text-muted-foreground">No match</p>
                {search.trim() && (
                  <button
                    onClick={commitSearch}
                    className="mt-1 text-[10px] text-primary hover:text-primary/80 flex items-center gap-1 mx-auto"
                  >
                    Use "{search.trim()}"
                  </button>
                )}
              </div>
            )}

            {/* Save to database option for new manual sizes */}
            {search.trim() && isNewSize && onSaveSize && (filteredFallback.length > 0 || filteredGroups.length > 0) && (
              <div className="border-t border-border/30 mt-1 px-2 py-1.5">
                <button
                  onClick={() => {
                    const sz = search.trim();
                    handleSelectPlain(sz);
                    onSaveSize(sz);
                  }}
                  className="w-full flex items-center gap-1.5 text-[10px] text-primary hover:text-primary/80 transition-colors"
                >
                  <Save className="w-3 h-3" />
                  Use &amp; save "{search.trim()}" to {material?.name}
                </button>
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Post-edit save prompt */}
      {showSavePrompt && !confirm && !rateChoice && onSaveSize && material && (
        <div className="absolute left-0 top-full mt-1 z-50 bg-card border border-border rounded-lg shadow-lg px-2.5 py-1.5 flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">Save to {material.name}?</span>
          <button
            onClick={() => { onSaveSize(value); setShowSavePrompt(false); }}
            className="text-[10px] text-primary font-medium hover:text-primary/80 flex items-center gap-0.5"
          >
            <Save className="w-3 h-3" /> Save
          </button>
          <button onClick={() => setShowSavePrompt(false)} className="text-[10px] text-muted-foreground hover:text-foreground">
            Skip
          </button>
        </div>
      )}
      <Popover open={!!confirm || !!rateChoice} onOpenChange={o => { if (!o) { setConfirm(null); setRateChoice(null); } }}>
        <PopoverAnchor className="absolute left-0 top-full h-0 w-full" />
        <PopoverContent align="start" collisionPadding={8}
          className="z-[100] w-auto p-2 pointer-events-auto border-warning/40"
          onOpenAutoFocus={e => { if (rateChoice) e.preventDefault(); }}
          onCloseAutoFocus={e => e.preventDefault()}
          onFocusOutside={e => e.preventDefault()}>
      {confirm && (
        <ConfirmPricePanel size={confirm.size} material={material} description={description} allMaterials={allMaterials}
          priceDatabase={priceDatabase} onLink={linkEntry} onAddPriceEntry={onAddPriceEntry} onClose={() => setConfirm(null)} />
      )}
      {!confirm && rateChoice && (
        <div className="w-[300px] space-y-1">
          <div className="text-[11px] font-semibold text-foreground">Different rates for {rateChoice.size}</div>
          <div className="text-[10px] text-muted-foreground pb-1">Pick which rate to link to this size.</div>
          {rateChoice.options.map(o => (
            <button key={o.entry.id} onClick={() => { linkEntry(o.entry, rateChoice.size); if (material && onSaveSize) onSaveSize(rateChoice.size); setRateChoice(null); }}
              className="w-full text-left px-2 py-1.5 rounded hover:bg-accent flex items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="block text-[11px] text-foreground truncate">{o.materialName}</span>
                <span className="block text-[10px] text-muted-foreground truncate">
                  {o.entry.isEstimate || o.entry.autoCalc ? 'Estimated' : o.entry.supplierName || 'Manual'}{o.entry.quoteDate ? ` · ${o.entry.quoteDate}` : ''}
                </span>
              </span>
              <span className="text-primary font-mono font-semibold text-[11px] shrink-0">{CURRENCY_FORMAT(o.entry.rate)}</span>
            </button>
          ))}
          <button onClick={() => setRateChoice(null)} className="w-full text-[10px] text-muted-foreground hover:text-foreground pt-1">Cancel</button>
        </div>
      )}
        </PopoverContent>
      </Popover>
      {rateSuggestion && !confirm && !rateChoice && (
        <div className="absolute left-0 top-full mt-1 z-50 bg-card border border-primary/30 rounded-lg shadow-lg px-2.5 py-1.5 flex items-center gap-2 max-w-[260px]">
          <Zap className="w-3 h-3 text-primary shrink-0" />
          <div className="text-[10px] text-muted-foreground min-w-0">
            <span className="text-primary font-semibold">{CURRENCY_FORMAT(rateSuggestion.rate)}</span>
            <span className="ml-1">{rateSuggestion.source}</span>
          </div>
          <button onClick={() => setRateSuggestion(null)} className="text-[10px] text-muted-foreground hover:text-foreground shrink-0">✕</button>
        </div>
      )}
    </div>
  );
}
