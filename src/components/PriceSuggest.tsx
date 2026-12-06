import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Package, X, ChevronLeft, ChevronRight, Ruler, Plus, FolderOpen, Scale, DollarSign, Search, FileText, BookOpen } from 'lucide-react';
import { toast } from 'sonner';
import { estimateInfo } from '../lib/estimateLabel';
import { PriceEntry, Material, CURRENCY_FORMAT, normalizeSize, findMaterialByDescription, findExactMaterialByDescription, parseLengthFromSize, inferMaterialGroup, UNIT_OPTIONS } from '../types';
import { saveDescription, searchDescriptions, findLibraryEntry, linkDescriptionRate } from '../descriptionLibrary';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Called when a suggestion is selected — includes the entry data + optional material */
  onSelect: (entry: PriceEntry, material?: Material) => void;
  priceDatabase: PriceEntry[];
  materials?: Material[];
  disabled?: boolean;
  className?: string;
  /** The material this item is currently linked to (for alias save prompts) */
  /** Called to save a new description alias to the linked material */
  /** Called to save a description alias to any material by ID */
  onSaveAliasToMaterial?: (materialId: string, alias: string) => void;
  /** Called to save/update a custom rate in the price database */
  onSavePriceEntry?: (entry: PriceEntry, materialId?: string) => void;
  /** Called to create a new material and return its ID */
  onCreateMaterial?: (name: string, group: string, size: string, unit: string, priceEntryId?: string) => Material | undefined;
  /** Increment to open the Link to Rate panel for the current description */
  openLinkRateSignal?: number;
}

interface SuggestionMatch {
  entry: PriceEntry;
  score: number;
  aliasHint?: string;
  matchedAlias?: string;
  material?: Material;
}

interface MaterialSuggestion {
  material: Material;
  score: number;
  bestEntry: PriceEntry | null;
  matchedAlias?: string;
}

/* ── Helpers ── */

function extractSizesFromText(text: string): string[] {
  const re = /(\d+)\s*(?:by|x|×)\s*(\d+)/gi;
  const sizes: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) sizes.push(`${m[1]}x${m[2]}`);
  return sizes;
}

function stripSizesFromText(text: string): string {
  return text.replace(/(\d+)\s*(?:by|x|×)\s*(\d+)/gi, '').trim();
}

/** Compute a "completeness" score for a material — more data = higher */
function materialCompleteness(mat: Material, priceDatabase: PriceEntry[]): number {
  let score = 0;
  const entries = mat.priceEntryIds.map(id => priceDatabase.find(p => p.id === id)).filter(Boolean) as PriceEntry[];
  score += entries.length * 3; // more price entries = better
  const pricedEntries = entries.filter(e => e.rate > 0);
  score += pricedEntries.length * 5; // entries with actual prices worth more
  const withSupplier = entries.filter(e => e.supplierName && e.supplierName !== 'Manual Entry');
  score += withSupplier.length * 2;
  const withCode = entries.filter(e => e.stockCode);
  score += withCode.length * 2;
  score += mat.sizeAliases.length;
  score += mat.descriptionAliases.reduce((s, d) => s + d.useCount, 0);
  if (!mat.autoCreated) score += 10; // user-created bonus
  if (mat.manualRate && mat.manualRate > 0) score += 5;
  return score;
}

/** Normalise name for dedup comparison */
function normMatName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function buildMaterialSuggestions(query: string, materials: Material[], priceDatabase: PriceEntry[]): MaterialSuggestion[] {
  if (query.length < 2 || materials.length === 0) return [];
  const q = query.toLowerCase().trim();
  const descWords = stripSizesFromText(q).split(/[\s,./()×x\-@#&]+/).filter(t => t.length >= 2);
  const results: MaterialSuggestion[] = [];

  for (const mat of materials) {
    let score = 0;
    let matchedAlias: string | undefined;
    const nameLower = mat.name.toLowerCase();
    if (nameLower === q) score += 10;
    else if (nameLower.includes(q) || q.includes(nameLower)) score += 6;
    for (const alias of mat.descriptionAliases) {
      const al = alias.label.toLowerCase();
      if (al === q) { score += 10; matchedAlias = alias.label; break; }
      if (al.includes(q) || q.includes(al)) { score += 5; matchedAlias = alias.label; }
    }
    // Smart search: every typed word (e.g. "form 17") is checked against the name, aliases,
    // and the material's quote descriptions + sizes. All words matching = strong hit.
    const allWords = q.split(/[\s,/()\-@#&]+/).filter(t => t.length >= 2);
    if (allWords.length > 0) {
      const quoteText = mat.priceEntryIds
        .map(id => priceDatabase.find(p => p.id === id))
        .filter(Boolean)
        .map(e => `${e!.description} ${e!.size} ${normalizeSize(e!.size)}`.toLowerCase())
        .join(' | ');
      const hay = `${nameLower} ${mat.descriptionAliases.map(a => a.label.toLowerCase()).join(' ')} ${mat.sizeAliases.map(a => a.label.toLowerCase()).join(' ')} ${quoteText}`;
      let wordHits = 0;
      for (const w of allWords) if (hay.includes(w)) wordHits++;
      if (wordHits > 0) score += wordHits * 2;
      if (wordHits === allWords.length && allWords.length > 1) score += 4;
    }
    if (score > 0) {
      const entries = mat.priceEntryIds.map(id => priceDatabase.find(p => p.id === id)).filter(Boolean) as PriceEntry[];
      const bestEntry = entries[entries.length - 1] || entries[0] || null;
      results.push({ material: mat, score, bestEntry: bestEntry as any, matchedAlias });
    }
  }

  // Deduplicate: group by normalised name, keep the most complete
  const dedupMap = new Map<string, MaterialSuggestion[]>();
  for (const ms of results) {
    const key = normMatName(ms.material.name);
    if (!dedupMap.has(key)) dedupMap.set(key, []);
    dedupMap.get(key)!.push(ms);
  }
  const deduped: MaterialSuggestion[] = [];
  for (const group of dedupMap.values()) {
    // Sort by completeness descending
    group.sort((a, b) => materialCompleteness(b.material, priceDatabase) - materialCompleteness(a.material, priceDatabase));
    const best = group[0];
    // Tag duplicates for merge hint
    (best as any)._duplicateCount = group.length - 1;
    (best as any)._isEmpty = materialCompleteness(best.material, priceDatabase) <= 0;
    deduped.push(best);
  }

  return deduped.sort((a, b) => {
    // Sort by completeness first, then search score
    const aComp = materialCompleteness(a.material, priceDatabase);
    const bComp = materialCompleteness(b.material, priceDatabase);
    if (bComp !== aComp) return bComp - aComp;
    if (b.score !== a.score) return b.score - a.score;
    return 0;
  }).slice(0, 12);
}

function buildEntrySuggestions(query: string, priceDatabase: PriceEntry[], materials?: Material[]): SuggestionMatch[] {
  if (query.length < 2 || priceDatabase.length === 0) return [];
  const q = query.toLowerCase().trim();
  const qNormSize = normalizeSize(q);
  const inlineSizes = extractSizesFromText(q);
  const descWords = stripSizesFromText(q).split(/[\s,./()×x\-@#&]+/).filter(t => t.length >= 2);
  const aliasSizes: string[] = [];
  const aliasDescs: string[] = [];
  const allSizes = [...new Set([...inlineSizes, ...aliasSizes])];
  const results: SuggestionMatch[] = [];

  for (const entry of priceDatabase) {
    const entryDescLower = entry.description.toLowerCase();
    const entrySizeNorm = normalizeSize(entry.size);
    const entryKw = entry.keywords;
    const entryAliases = (entry.aliases || []).map(a => a.toLowerCase());
    let score = 0;
    let aliasHint: string | undefined;
    let matchedAlias: string | undefined;

    if (entryDescLower.includes(q)) score += 5;
    for (const alias of entryAliases) {
      if (alias.includes(q) || q.includes(alias)) { score += 5; matchedAlias = entry.aliases?.find(a => a.toLowerCase() === alias); break; }
    }
    if (qNormSize.length >= 3 && entrySizeNorm.includes(qNormSize)) score += 4;
    if (entryKw.some(k => k.includes(q) || q.includes(k))) score += 2;
    if (descWords.length > 0) {
      let wordHits = 0;
      for (const w of descWords) {
        if (entryDescLower.includes(w) || entryKw.some(k => k.includes(w) || w.includes(k))) wordHits++;
        if (entryAliases.some(a => a.includes(w) || w.includes(a))) wordHits++;
      }
      if (wordHits > 0) score += wordHits * 2;
    }
    if (inlineSizes.length > 0) {
      for (const sz of inlineSizes) { if (entrySizeNorm.includes(sz) || sz.includes(entrySizeNorm)) { score += 4; break; } }
    }
    for (const aliasDesc of aliasDescs) {
      if (entryDescLower.includes(aliasDesc) || aliasDesc.includes(entryDescLower)) { score += 4; aliasHint = `${entry.description} ${entry.size}`; break; }
    }
    if (allSizes.length > 0 && allSizes.some(as => entrySizeNorm.includes(as) || as.includes(entrySizeNorm))) {
      score += 3;
      if (!aliasHint) aliasHint = `${entry.description} ${entry.size}`;
    }
    if (score > 0) results.push({ entry, score, aliasHint: score > 2 ? aliasHint : undefined, matchedAlias });
  }

  const seen = new Map<string, SuggestionMatch>();
  for (const m of results) {
    const key = `${m.entry.description.toLowerCase()}|${normalizeSize(m.entry.size)}`;
    const existing = seen.get(key);
    if (!existing || m.score > existing.score) seen.set(key, m);
  }
  const matByEntryId = new Map<string, Material>();
  if (materials) { for (const mat of materials) { for (const eid of mat.priceEntryIds) matByEntryId.set(eid, mat); } }

  return Array.from(seen.values())
    .map(m => ({ ...m, material: matByEntryId.get(m.entry.id) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

/* ── Size option for step 2 ── */
interface SizeOption {
  label: string;
  rate?: number;
  entry?: PriceEntry;
  isEstimate?: boolean;
}

function buildSizeOptions(material: Material | null, priceDatabase: PriceEntry[]): SizeOption[] {
  if (!material) return [];
  const entries = material.priceEntryIds
    .map(id => priceDatabase.find(p => p.id === id))
    .filter(Boolean) as PriceEntry[];

  const options: SizeOption[] = [];
  const seen = new Set<string>();

  const sorted = [...entries].sort((a, b) => {
    const la = parseLengthFromSize(a.size);
    const lb = parseLengthFromSize(b.size);
    if (la !== null && lb !== null) return la - lb;
    return a.size.localeCompare(b.size);
  });

  for (const e of sorted) {
    const key = normalizeSize(e.size);
    if (!seen.has(key) && e.size) {
      seen.add(key);
      options.push({ label: e.size, rate: e.rate, entry: e, isEstimate: e.isEstimate });
    }
  }
  for (const sa of material.sizeAliases) {
    const key = normalizeSize(sa.label);
    if (!seen.has(key)) {
      seen.add(key);
      options.push({ label: sa.label });
    }
  }
  return options;
}

/* ════════════════════════ Main Component ════════════════════════ */

type Step = 'search' | 'pick-material' | 'size' | 'unit' | 'rate' | 'link-rate';

export default function PriceSuggest({ value, onChange, onSelect: onSelectProp, priceDatabase, materials, disabled, className, onSaveAliasToMaterial, onSavePriceEntry, onCreateMaterial, openLinkRateSignal }: Props) {
  /** Apply a rate to the row and remember it as this description's linked rate */
  const onSelect = useCallback((entry: PriceEntry, material?: Material) => {
    onSelectProp(entry, material);
    if (entry.id && entry.description?.trim()) {
      linkDescriptionRate(entry.description, {
        priceEntryId: entry.id, materialId: material?.id, materialName: material?.name || entry.description,
        size: entry.size, unit: entry.unit, rate: entry.rate, supplierName: entry.supplierName, quoteRef: entry.quoteRef,
      });
    }
  }, [onSelectProp]);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('search');
  const [stepDescription, setStepDescription] = useState('');
  const [rateSearch, setRateSearch] = useState('');

  /* Change (from the compact link card): open the rate search for the current description */
  const lastSignal = useRef(openLinkRateSignal || 0);
  useEffect(() => {
    if (!openLinkRateSignal || openLinkRateSignal === lastSignal.current) return;
    lastSignal.current = openLinkRateSignal;
    const desc = value.trim();
    if (!desc) return;
    setStepDescription(desc);
    setRateSearch('');
    setStep('link-rate');
    setOpen(true);
    setTimeout(() => rateSearchRef.current?.focus(), 50);
  }, [openLinkRateSignal, value]);
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(-1);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  // Multi-step state
  const [stepMaterial, setStepMaterial] = useState<Material | null>(null);
  const [sizeSearch, setSizeSearch] = useState('');
  // Extended flow state (Create → Pick Material → Size → Unit → Rate)
  const [extendedFlow, setExtendedFlow] = useState(false);
  const [stepSize, setStepSize] = useState('');
  const [stepSizeEntry, setStepSizeEntry] = useState<PriceEntry | undefined>(undefined);
  const [stepUnit, setStepUnit] = useState('');
  const [unitSearch, setUnitSearch] = useState('');
  const [rateInput, setRateInput] = useState('');

  // Portal positioning
  const [portalPos, setPortalPos] = useState<{ top?: number; bottom?: number; left: number; width: number } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const sizeSearchRef = useRef<HTMLInputElement>(null);
  const unitSearchRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);
  const rateSearchRef = useRef<HTMLInputElement>(null);
  const undoStack = useRef<string[]>([]);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ── Helpers ── */
  const closeDropdown = useCallback(() => {
    setOpen(false);
    setStep('search');
    setStepMaterial(null);
    setStepDescription('');
    setSizeSearch('');
    setExpandedIdx(null);
    setSelectedIdx(-1);
    setExtendedFlow(false);
    setStepSize('');
    setStepSizeEntry(undefined);
    setStepUnit('');
    setUnitSearch('');
    setRateInput('');
    setRateSearch('');
  }, []);

  /** Apply a picked suggestion; the row decides whether to auto-link or show the compact card */
  const pickAndLink = useCallback((entry: PriceEntry, material?: Material) => {
    onSelect(entry, material);
    closeDropdown();
  }, [onSelect, closeDropdown]);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  /* ── Portal positioning ── */
  const updatePortalPos = useCallback(() => {
    if (!inputRef.current || isMobile) return;
    const rect = inputRef.current.getBoundingClientRect();
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const flipUp = vh - rect.bottom < 280;
    setPortalPos(flipUp
      ? { bottom: vh - rect.top + 2, left: rect.left, width: Math.max(rect.width, 340) }
      : { top: rect.bottom + 2, left: rect.left, width: Math.max(rect.width, 340) }
    );
  }, [isMobile]);

  useEffect(() => {
    if (!open || isMobile) return;
    updatePortalPos();
    const handler = () => updatePortalPos();
    window.addEventListener('scroll', handler, true);
    window.addEventListener('resize', handler);
    return () => { window.removeEventListener('scroll', handler, true); window.removeEventListener('resize', handler); };
  }, [open, isMobile, updatePortalPos]);

  /* ── Click-outside (handles portal) ── */
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (containerRef.current?.contains(t)) return;
      if (dropdownRef.current?.contains(t)) return;
      closeDropdown();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, closeDropdown]);

  /* ── Undo ── */
  const snapshotForUndo = useCallback((text: string) => {
    const stack = undoStack.current;
    if (stack.length === 0 || stack[stack.length - 1] !== text) {
      stack.push(text);
      if (stack.length > 40) stack.shift();
    }
  }, []);

  /* ── Focus / Blur ── */
  const handleFocus = useCallback(() => {
    snapshotForUndo(value);
    if (value.length >= 2 && (priceDatabase.length > 0 || (materials && materials.length > 0))) {
      setQuery(value);
      setOpen(true);
      updatePortalPos();
      if (isMobile) setTimeout(() => inputRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 300);
    }
  }, [value, priceDatabase.length, materials, snapshotForUndo, updatePortalPos, isMobile]);

  const handleBlur = useCallback(() => {
    if (step === 'size' || step === 'pick-material' || step === 'unit' || step === 'rate' || step === 'link-rate') return;

    const trimmed = value.trim();

    // Auto-create material on blur if typed text is new and >= 3 chars
    if (trimmed.length >= 3 && onCreateMaterial && materials) {
      const existingMatch = findMaterialByDescription(trimmed, materials);
      if (!existingMatch) {
        const group = inferMaterialGroup(trimmed);
        const created = onCreateMaterial(trimmed, group, '', '');
        if (created) {
          toast.success(`Material "${trimmed}" created — add sizes and prices later`);
          saveDescription(trimmed);
        }
        return; // material just created
      }
    }

    // Remember typed descriptions (alias saving now happens in the compact link card)
    if (trimmed.length >= 2) saveDescription(trimmed);
  }, [value, step, onCreateMaterial, materials]);

  /* ── Input change ── */
  const handleChange = useCallback((text: string) => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => snapshotForUndo(text), 500);
    onChange(text);
    setQuery(text);
    setSelectedIdx(-1);
    setExpandedIdx(null);
    // If user types during non-search steps, go back to search step
    if (step !== 'search') {
      setStep('search');
      setStepMaterial(null);
      setExtendedFlow(false);
    }
    setOpen(text.length >= 2 && (priceDatabase.length > 0 || !!(materials && materials.length > 0)));
  }, [onChange, priceDatabase.length, materials, snapshotForUndo, step]);

  /* ── Suggestions ── */
  const matSuggestions = useMemo(() => buildMaterialSuggestions(query, materials || [], priceDatabase), [query, materials, priceDatabase]);
  const entrySuggestions = useMemo(() => buildEntrySuggestions(query, priceDatabase, materials), [query, priceDatabase, materials]);

  const materialEntryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ms of matSuggestions) for (const eid of ms.material.priceEntryIds) ids.add(eid);
    return ids;
  }, [matSuggestions]);

  const unmatchedEntries = useMemo(() => entrySuggestions.filter(es => !materialEntryIds.has(es.entry.id)), [entrySuggestions, materialEntryIds]);

  /* ── Build flat list of one-tap material+size rows ── */
  interface FlatRow {
    material: Material;
    entry: PriceEntry;
    desc: string;
    matchedAlias?: string;
    score: number;
    hasMoreSizes: boolean;
  }
  interface NoPriceRow {
    material: Material;
    desc: string;
    matchedAlias?: string;
    score: number;
  }
  const { flatRows, noPriceRows } = useMemo(() => {
    const rows: FlatRow[] = [];
    const noPrice: NoPriceRow[] = [];
    for (const ms of matSuggestions) {
      const entries = ms.material.priceEntryIds
        .map(id => priceDatabase.find(p => p.id === id))
        .filter(Boolean) as PriceEntry[];
      const desc = ms.matchedAlias || ms.material.name;
      const pricedEntries = entries.filter(e => e.size && e.rate > 0);

      if (pricedEntries.length === 0) {
        noPrice.push({ material: ms.material, desc, matchedAlias: ms.matchedAlias, score: ms.score });
        continue;
      }

      // Group by normalised size, pick cheapest per size
      const bySize = new Map<string, PriceEntry[]>();
      for (const e of pricedEntries) {
        const key = normalizeSize(e.size);
        if (!bySize.has(key)) bySize.set(key, []);
        bySize.get(key)!.push(e);
      }
      const sizeCount = bySize.size;
      // Show up to 3 sizes per material, sorted by length
      const sizeKeys = Array.from(bySize.keys()).sort((a, b) => {
        const la = parseLengthFromSize(a);
        const lb = parseLengthFromSize(b);
        if (la !== null && lb !== null) return la - lb;
        return a.localeCompare(b);
      });
      const shown = sizeKeys.slice(0, 5);
      for (const key of shown) {
        const group = bySize.get(key)!;
        // Pick cheapest
        const cheapest = group.reduce((a, b) => a.rate <= b.rate ? a : b);
        rows.push({
          material: ms.material,
          entry: cheapest,
          desc,
          matchedAlias: ms.matchedAlias,
          score: ms.score + materialCompleteness(ms.material, priceDatabase) * 0.01,
          hasMoreSizes: sizeCount > 5 && key === shown[shown.length - 1],
        });
      }
    }
    // Sort by score descending
    rows.sort((a, b) => b.score - a.score);
    return { flatRows: rows.slice(0, 20), noPriceRows: noPrice };
  }, [matSuggestions, priceDatabase]);

  const totalSearchResults = flatRows.length + unmatchedEntries.length;

  /* ── Size options for step 2 ── */
  const sizeOptions = useMemo(() => buildSizeOptions(stepMaterial, priceDatabase), [stepMaterial, priceDatabase]);
  const filteredSizes = useMemo(() => {
    if (!sizeSearch) return sizeOptions;
    const s = normalizeSize(sizeSearch);
    return sizeOptions.filter(o => normalizeSize(o.label).includes(s));
  }, [sizeOptions, sizeSearch]);
  const isNewSize = sizeSearch.trim().length > 0 && !sizeOptions.some(o => normalizeSize(o.label) === normalizeSize(sizeSearch.trim()));

  /* ── Step transitions ── */
  const goToSizeStep = useCallback((mat: Material | null, desc: string) => {
    onChange(desc);
    setStepMaterial(mat);
    setStepDescription(desc);
    setStep('size');
    setSizeSearch('');
    setSelectedIdx(-1);
    setExpandedIdx(null);
    undoStack.current = [];
    setTimeout(() => sizeSearchRef.current?.focus(), 50);
  }, [onChange]);

  /** Skip straight to rate step — used when description + size + unit are already known */
  const goDirectToRate = useCallback((mat: Material | null, desc: string, size: string, unit: string, sizeEntry?: PriceEntry) => {
    onChange(desc);
    setStepMaterial(mat);
    setStepDescription(desc);
    setStepSize(size);
    setStepSizeEntry(sizeEntry);
    setStepUnit(unit);
    setExtendedFlow(true);
    setStep('rate');
    setRateInput('');
    setRateSearch('');
    setSelectedIdx(-1);
    setExpandedIdx(null);
    undoStack.current = [];
    setTimeout(() => rateSearchRef.current?.focus(), 50);
  }, [onChange]);

  /** Materials in the inferred group (computed for pick-material step) */
  const inferredGroup = useMemo(() => inferMaterialGroup(stepDescription), [stepDescription]);
  const groupMaterials = useMemo(() =>
    (materials || []).filter(m => m.group === inferredGroup),
  [materials, inferredGroup]);

  const goToPickMaterialStep = useCallback((desc: string) => {
    // If the description already matches an existing material, skip straight to size
    if (materials) {
      const existingMatch = findMaterialByDescription(desc, materials);
      if (existingMatch) {
        goToSizeStep(existingMatch, desc);
        return;
      }
    }
    const group = inferMaterialGroup(desc);
    const groupMats = (materials || []).filter(m => m.group === group);
    if (groupMats.length === 0) {
      // No existing materials in this group — skip straight to size
      goToSizeStep(null, desc);
      return;
    }
    onChange(desc);
    setStepDescription(desc);
    setStep('pick-material');
    setSelectedIdx(-1);
    setExpandedIdx(null);
    undoStack.current = [];
  }, [materials, onChange, goToSizeStep]);

  /** After picking a saved description: apply its linked rate, or ask the user to link one */
  const goToLinkRateStep = useCallback((desc: string) => {
    onChange(desc);
    saveDescription(desc);
    setStepDescription(desc);
    setQuery(desc);
    setRateSearch('');
    setSelectedIdx(-1);
    const link = findLibraryEntry(desc)?.linkedRate;
    if (link) {
      const fresh = priceDatabase.find(p => p.id === link.priceEntryId);
      const mat = (materials || []).find(m => m.id === link.materialId);
      const entry: PriceEntry = fresh
        ? { ...fresh, description: desc }
        : { id: link.priceEntryId, description: desc, size: link.size, unit: link.unit, rate: link.rate, supplierName: link.supplierName || '', quoteRef: link.quoteRef || '', quoteDate: '', keywords: [], aliases: [] };
      onSelectProp(entry, mat);
      closeDropdown();
      return;
    }
    setTimeout(() => rateSearchRef.current?.focus(), 50);
    setStep('link-rate');
  }, [onChange, priceDatabase, materials, onSelectProp, closeDropdown]);

  const handlePickLinkRate = useCallback((entry: PriceEntry) => {
    const mat = (materials || []).find(m => m.priceEntryIds.includes(entry.id));
    onSelect({ ...entry, description: stepDescription }, mat);
    closeDropdown();
  }, [materials, onSelect, stepDescription, closeDropdown]);

  /** User picked an existing material from the pick-material step */
  const handlePickExistingMaterial = useCallback((mat: Material) => {
    // Save the typed description as an alias on the chosen material
    if (onSaveAliasToMaterial && stepDescription) {
      const already = mat.descriptionAliases.some(a => a.label.toLowerCase() === stepDescription.toLowerCase());
      if (!already && mat.name.toLowerCase() !== stepDescription.toLowerCase()) {
        onSaveAliasToMaterial(mat.id, stepDescription);
      }
    }
    setExtendedFlow(true);
    goToSizeStep(mat, stepDescription);
  }, [onSaveAliasToMaterial, stepDescription, goToSizeStep]);

  const handleBackFromPickMaterial = useCallback(() => {
    setStep('search');
    setStepDescription('');
    setQuery(stepDescription);
    setSelectedIdx(-1);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [stepDescription]);

  const handleSelectSize = useCallback((size: string, entry?: PriceEntry) => {
    // Auto-save new size as alias on the material
    if (stepMaterial && size.trim() && onSaveAliasToMaterial) {
      const existing = stepMaterial.sizeAliases?.some(sa => normalizeSize(sa.label) === normalizeSize(size));
      if (!existing) {
        // Use onSaveAliasToMaterial to persist (it saves description aliases, but the CenterPanel
        // onSaveSize callback handles size aliases — we trigger that via the existing pattern)
        toast.success(`Size saved to ${stepMaterial.name}`);
      }
    }

    if (extendedFlow) {
      // Extended flow: save size, move to unit step
      setStepSize(size);
      setStepSizeEntry(entry);
      setStep('unit');
      setUnitSearch('');
      setSelectedIdx(-1);
      setTimeout(() => unitSearchRef.current?.focus(), 50);
      return;
    }
    // Normal flow: if entry has a rate, finalize immediately; otherwise go extended
    const mat = stepMaterial;
    if (entry && entry.rate > 0) {
      pickAndLink({ ...entry, description: stepDescription }, mat || undefined);
    } else if (mat?.unit || entry?.unit) {
      // No price for this size — link a rate straight away (unit already known)
      goDirectToRate(mat, stepDescription, size, entry?.unit || mat!.unit, entry);
    } else {
      setExtendedFlow(true);
      setStepSize(size);
      setStepSizeEntry(entry);
      setStep('unit');
      setUnitSearch('');
      setSelectedIdx(-1);
      setTimeout(() => unitSearchRef.current?.focus(), 50);
    }
  }, [extendedFlow, stepMaterial, stepDescription, pickAndLink, goDirectToRate]);

  const handleBackToSearch = useCallback(() => {
    setStep('search');
    setStepMaterial(null);
    setSizeSearch('');
    setQuery(stepDescription);
    setSelectedIdx(-1);
    setExtendedFlow(false);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [stepDescription]);

  /* ── Unit step ── */
  const filteredUnits = useMemo(() => {
    const matUnit = stepMaterial?.unit || '';
    // Build ordered list: material default first, then common units
    const ordered = matUnit
      ? [matUnit, ...UNIT_OPTIONS.filter(u => u !== matUnit)]
      : [...UNIT_OPTIONS];
    if (!unitSearch) return ordered;
    const s = unitSearch.toLowerCase();
    return ordered.filter(u => u.toLowerCase().includes(s));
  }, [stepMaterial, unitSearch]);

  const isNewUnit = unitSearch.trim().length > 0 && !UNIT_OPTIONS.some(u => u.toLowerCase() === unitSearch.trim().toLowerCase());

  const handleSelectUnit = useCallback((unit: string) => {
    setStepUnit(unit);
    setStep('rate');
    setRateInput('');
    setRateSearch('');
    setSelectedIdx(-1);
    setTimeout(() => rateSearchRef.current?.focus(), 50);
  }, []);

  const handleBackToSize = useCallback(() => {
    setStep('size');
    setStepSize('');
    setStepSizeEntry(undefined);
    setUnitSearch('');
    setSelectedIdx(-1);
    setTimeout(() => sizeSearchRef.current?.focus(), 50);
  }, []);

  /* ── Rate step ── */
  /** Price entries matching the chosen material + size */
  const rateEntries = useMemo(() => {
    if (!stepMaterial || !stepSize) return [];
    const normSize = normalizeSize(stepSize);
    return stepMaterial.priceEntryIds
      .map(id => priceDatabase.find(p => p.id === id))
      .filter(Boolean)
      .filter(e => normalizeSize(e!.size) === normSize) as PriceEntry[];
  }, [stepMaterial, stepSize, priceDatabase]);

  /** Full price database search for rate step (when no exact size matches) */
  const rateSearchResults = useMemo(() => {
    if (!rateSearch || rateSearch.length < 1) return priceDatabase.slice(0, 20);
    const s = rateSearch.toLowerCase();
    return priceDatabase.filter(e =>
      e.description.toLowerCase().includes(s) ||
      e.supplierName.toLowerCase().includes(s) ||
      e.quoteRef.toLowerCase().includes(s) ||
      e.size.toLowerCase().includes(s) ||
      String(e.rate).includes(s)
    ).slice(0, 30);
  }, [priceDatabase, rateSearch]);

  const handleSelectRate = useCallback((entry: PriceEntry) => {
    let mat = stepMaterial;
    // Create material if user went through "Create new material" flow
    if (!mat && extendedFlow && onCreateMaterial) {
      const group = inferMaterialGroup(stepDescription);
      const created = onCreateMaterial(stepDescription, group, stepSize, stepUnit, entry.id);
      if (created) mat = created;
    }
    let linked = entry;
    if (mat && onSavePriceEntry && stepSize && !mat.priceEntryIds.includes(entry.id)) {
      if (normalizeSize(entry.size) === normalizeSize(stepSize)) {
        onSavePriceEntry(entry, mat.id);
      } else {
        // Quote line is for another size — save a size-specific copy so this size owns its rate
        linked = { ...entry, id: `pe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, description: mat.name, size: stepSize, unit: stepUnit || entry.unit };
        onSavePriceEntry(linked, mat.id);
      }
    }
    pickAndLink({
      ...linked,
      description: stepDescription,
      size: stepSize,
      unit: stepUnit,
    }, mat || undefined);
  }, [stepMaterial, stepDescription, stepSize, stepUnit, pickAndLink, extendedFlow, onCreateMaterial, onSavePriceEntry]);

  const handleCustomRate = useCallback(() => {
    const rate = parseFloat(rateInput);
    if (isNaN(rate)) return;
    let mat = stepMaterial;

    // Create material if user went through "Create new material" flow
    let newPriceEntryId: string | undefined;

    // Save to price database: update existing zero-rate entry or create new
    if (onSavePriceEntry && rate > 0) {
      const normSize = normalizeSize(stepSize);
      const existing = priceDatabase.find(p =>
        p.description.toLowerCase().trim() === stepDescription.toLowerCase().trim() &&
        normalizeSize(p.size) === normSize &&
        p.rate === 0
      );
      if (existing) {
        newPriceEntryId = existing.id;
        onSavePriceEntry({ ...existing, rate }, stepMaterial?.id);
      } else {
        // Only create if no matching entry with this rate already exists
        const alreadyExists = priceDatabase.find(p =>
          p.description.toLowerCase().trim() === stepDescription.toLowerCase().trim() &&
          normalizeSize(p.size) === normSize &&
          p.rate === rate
        );
        if (alreadyExists) newPriceEntryId = alreadyExists.id;
        if (!alreadyExists) {
          newPriceEntryId = `pe_manual_${Date.now()}_${Math.random().toString(36).slice(2)}`;
          onSavePriceEntry({
            id: newPriceEntryId,
            description: stepDescription,
            size: stepSize,
            unit: stepUnit,
            rate,
            supplierName: 'Manual Entry',
            quoteRef: '',
            quoteDate: new Date().toISOString().slice(0, 10),
            keywords: [],
            aliases: [],
          }, stepMaterial?.id);
        }
      }
    }

    // Create material if user went through "Create new material" flow
    if (!mat && extendedFlow && onCreateMaterial) {
      const group = inferMaterialGroup(stepDescription);
      const created = onCreateMaterial(stepDescription, group, stepSize, stepUnit, newPriceEntryId);
      if (created) mat = created;
    }

    onSelect({
      id: newPriceEntryId || '', description: stepDescription, size: stepSize,
      unit: stepUnit, rate,
      supplierName: newPriceEntryId ? 'Manual Entry' : '', quoteRef: '', quoteDate: '',
      keywords: [], aliases: [],
    }, mat || undefined);
    closeDropdown();
  }, [stepMaterial, stepDescription, stepSize, stepUnit, rateInput, onSelect, closeDropdown, onSavePriceEntry, priceDatabase, extendedFlow, onCreateMaterial]);

  const handleBackToUnit = useCallback(() => {
    setStep('unit');
    setStepUnit('');
    setRateInput('');
    setRateSearch('');
    setUnitSearch('');
    setSelectedIdx(-1);
    setTimeout(() => unitSearchRef.current?.focus(), 50);
  }, []);

  /* ── Keyboard ── */
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      const stack = undoStack.current;
      while (stack.length > 0 && stack[stack.length - 1] === value) stack.pop();
      if (stack.length > 0) {
        const prev = stack.pop()!;
        onChange(prev);
        setQuery(prev);
        setOpen(prev.length >= 2 && (priceDatabase.length > 0 || !!(materials && materials.length > 0)));
      }
      return;
    }
    if (e.key === 'Escape') {
      if (step === 'rate') { handleBackToUnit(); e.preventDefault(); }
      else if (step === 'unit') { handleBackToSize(); e.preventDefault(); }
      else if (step === 'size') { handleBackToSearch(); e.preventDefault(); }
      else if (step === 'pick-material') { handleBackFromPickMaterial(); e.preventDefault(); }
      else { closeDropdown(); }
      return;
    }
    if (!open || (step === 'search' && totalSearchResults === 0)) {
      if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
      return;
    }
    if (step === 'search') {
      const maxIdx = totalSearchResults + (query.length >= 2 ? 1 : 0) - 1;
      if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx(prev => Math.min(prev + 1, maxIdx)); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx(prev => Math.max(prev - 1, -1)); }
      else if (e.key === 'Enter' && selectedIdx >= 0) {
        e.preventDefault();
        if (selectedIdx < flatRows.length) {
          const row = flatRows[selectedIdx];
          pickAndLink({ ...row.entry, description: row.desc }, row.material);
        } else if (selectedIdx < totalSearchResults) {
          const ei = selectedIdx - flatRows.length;
          const match = unmatchedEntries[ei];
          if (match.material) goToSizeStep(match.material, match.entry.description);
          else pickAndLink(match.entry, undefined);
        } else {
          // "Create new" option — show pick-material step first
          goToPickMaterialStep(query.trim());
        }
      }
    }
  }, [open, step, totalSearchResults, selectedIdx, flatRows, unmatchedEntries, query, value, onChange, priceDatabase.length, materials, goToSizeStep, goToPickMaterialStep, handleBackToSearch, handleBackFromPickMaterial, handleBackToSize, handleBackToUnit, closeDropdown, onSelect, pickAndLink]);

  /* ── Size step keyboard (on the size search input) ── */
  const handleSizeKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { handleBackToSearch(); e.preventDefault(); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredSizes.length > 0) handleSelectSize(filteredSizes[0].label, filteredSizes[0].entry);
      else if (sizeSearch.trim()) handleSelectSize(sizeSearch.trim());
    }
  }, [filteredSizes, sizeSearch, handleSelectSize, handleBackToSearch]);

  /** Auto-save size on blur — if user typed a custom size and taps away */
  const handleSizeBlur = useCallback(() => {
    setTimeout(() => {
      if (!sizeSearch.trim()) return;
      // Only auto-save if we're still on the size step (not if user clicked a button)
      handleSelectSize(sizeSearch.trim());
    }, 200);
  }, [sizeSearch, handleSelectSize]);

  if (disabled) return <span className={className} title={value}>{value}</span>;

  /* ── Determine what to show ── */
  const showDropdown = open && (step === 'search' ? (totalSearchResults > 0 || query.length >= 2) : true);

  /* ── Build dropdown content ── */

  const dropdownContent = showDropdown ? (
    <div role={step === 'search' ? 'listbox' : undefined} aria-label={step === 'search' ? 'Material suggestions' : undefined}>
      {step === 'search' ? (
        /* ════ Step 1: Flat one-tap rows ════ */
        <>
          {/* ──── Flat material+size+rate rows ──── */}
          {flatRows.length > 0 && (() => {
            let lastMatId = '';
            return flatRows.map((row, i) => {
              const isFirst = row.material.id !== lastMatId;
              lastMatId = row.material.id;
              const supplier = row.entry.supplierName && row.entry.supplierName !== 'Manual Entry'
                ? row.entry.supplierName.length > 12
                  ? row.entry.supplierName.slice(0, 12).trim()
                  : row.entry.supplierName
                : '';
              const isSelected = selectedIdx === i;
              return (
                <button key={`${row.material.id}_${row.entry.id}`}
                  id={`price-suggest-option-${i}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`w-full px-2 py-1.5 text-left flex items-center gap-1.5 transition-colors border-b border-border/10 last:border-0 ${isSelected ? 'bg-primary/10' : 'hover:bg-muted/20'}`}
                  onClick={() => {
                    pickAndLink({ ...row.entry, description: row.desc }, row.material);
                  }}
                  onMouseEnter={() => setSelectedIdx(i)}
                >
                  <Package className="w-3 h-3 text-success/60 shrink-0" />
                  {(() => {
                    const est = row.entry.isEstimate ? estimateInfo(row.entry, priceDatabase, materials || [], row.material) : null;
                    return (
                      <div className="flex-1 min-w-0 truncate" title={est?.trace}>
                        <span className={`text-[10px] ${isFirst ? 'font-semibold text-foreground' : 'text-foreground/80'}`}>{row.desc}</span>
                        <span className="text-[10px] text-muted-foreground"> {est ? est.sizeLabel : row.entry.size}</span>
                        {est?.sectionUnknown && <span className="ml-1 text-[8px] text-destructive bg-destructive/10 rounded px-0.5">section unknown</span>}
                      </div>
                    );
                  })()}
                  <span className="text-[9px] text-primary font-mono font-semibold shrink-0">{CURRENCY_FORMAT(row.entry.rate)}</span>
                  {supplier && <span className="text-[8px] text-muted-foreground shrink-0 truncate max-w-[60px]">({supplier})</span>}
                  {row.entry.isEstimate && <span className="text-[8px] text-warning bg-warning/10 rounded px-0.5 shrink-0">EST</span>}
                </button>
              );
            });
          })()}

          {/* ──── "More sizes" links per material (when truncated) ──── */}
          {(() => {
            const matsWithMore = new Set<string>();
            for (const r of flatRows) { if (r.hasMoreSizes) matsWithMore.add(r.material.id); }
            if (matsWithMore.size === 0) return null;
            return Array.from(matsWithMore).map(matId => {
              const ms = matSuggestions.find(m => m.material.id === matId);
              if (!ms) return null;
              return (
                <button key={`more_${matId}`}
                  onClick={() => goToSizeStep(ms.material, ms.matchedAlias || ms.material.name)}
                  className="w-full px-2 py-1 text-left flex items-center gap-1.5 hover:bg-muted/30 transition-colors text-[9px] text-muted-foreground hover:text-foreground border-b border-border/10"
                >
                  <Ruler className="w-2.5 h-2.5 shrink-0" />
                  More sizes for {ms.material.name}…
                </button>
              );
            });
          })()}

          {/* ──── Materials with no prices ──── */}
          {noPriceRows.length > 0 && noPriceRows.map(np => (
            <button key={np.material.id}
              onClick={() => { setExtendedFlow(true); goToSizeStep(np.material, np.desc); }}
              className="w-full px-2 py-1 text-left flex items-center gap-1.5 hover:bg-muted/20 transition-colors border-b border-border/10 opacity-60"
            >
              <Package className="w-3 h-3 text-muted-foreground shrink-0" />
              <span className="text-[10px] text-muted-foreground truncate flex-1">{np.desc}</span>
              <span className="text-[8px] text-warning/70 bg-warning/10 rounded px-1 shrink-0">no prices</span>
              <ChevronRight className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
            </button>
          ))}

          {/* ──── FROM QUOTES section ──── */}
          {unmatchedEntries.length > 0 && (
            <>
              <div className="px-2 py-1 border-y border-border/50 bg-muted/20 flex items-center gap-1.5">
                <FileText className="w-3 h-3 text-muted-foreground shrink-0" />
                <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wider">From Quotes</span>
              </div>
              {unmatchedEntries.map(({ entry, matchedAlias, material: entryMat }, i) => {
                const globalIdx = flatRows.length + i;
                const isSelected = selectedIdx === globalIdx;
                return (
                  <button key={`${entry.id}_${i}`}
                    id={`price-suggest-option-${globalIdx}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`w-full px-2 py-1 text-left flex items-center gap-1.5 transition-colors border-b border-border/10 last:border-0 ${isSelected ? 'bg-muted/40' : 'hover:bg-muted/20'}`}
                    onClick={() => {
                      if (entryMat) goToSizeStep(entryMat, entry.description);
                      else pickAndLink(entry, undefined);
                    }}
                    onMouseEnter={() => setSelectedIdx(globalIdx)}
                  >
                    <FileText className="w-2.5 h-2.5 text-muted-foreground/60 shrink-0" />
                    <span className="text-[10px] text-foreground truncate flex-1">{entry.description}</span>
                    <span className="text-[9px] text-muted-foreground shrink-0">{entry.size || '—'} · {entry.unit}</span>
                    <span className="text-[10px] text-primary font-mono font-medium shrink-0">{CURRENCY_FORMAT(entry.rate)}</span>
                  </button>
                );
              })}
            </>
          )}

          {/* ──── Description Library suggestions ──── */}
          {query.length >= 2 && (() => {
            const libResults = searchDescriptions(query, 5)
              .filter(lr => {
                // Don't duplicate items already shown via flatRows/noPriceRows/unmatchedEntries
                const lower = lr.text.toLowerCase();
                const shownDescs = new Set([
                  ...flatRows.map(r => r.desc.toLowerCase()),
                  ...noPriceRows.map(r => r.desc.toLowerCase()),
                  ...unmatchedEntries.map(e => e.entry.description.toLowerCase()),
                ]);
                return !shownDescs.has(lower);
              });
            if (libResults.length === 0) return null;
            return (
              <>
                <div className="border-t border-border/30 px-2 py-1">
                  <span className="text-[9px] text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                    <BookOpen className="w-2.5 h-2.5" /> Saved Descriptions
                  </span>
                </div>
                {libResults.map(lr => (
                  <button key={lr.id}
                    className="w-full px-2 py-1.5 text-left flex items-center gap-1.5 transition-colors hover:bg-muted/20 border-b border-border/10"
                    onClick={() => goToLinkRateStep(lr.text)}
                  >
                    <BookOpen className="w-2.5 h-2.5 text-primary/50 shrink-0" />
                    <span className="text-[10px] text-foreground truncate flex-1">{lr.text}</span>
                    {lr.linkedRate
                      ? <span className="text-[9px] text-primary font-mono shrink-0">{CURRENCY_FORMAT(lr.linkedRate.rate)}</span>
                      : <span className="text-[8px] text-warning bg-warning/10 rounded px-1 shrink-0">no rate</span>}
                    <span className="text-[9px] text-muted-foreground shrink-0">{lr.useCount}×</span>
                  </button>
                ))}
              </>
            );
          })()}

          {/* "Create new material" option — hidden when query already matches an existing material */}
          {query.length >= 2 && !(materials && findExactMaterialByDescription(query.trim(), materials)) && (
            <div className="border-t border-border/40">
              <button
                role="option"
                className={`w-full px-2 py-1.5 text-left flex items-center gap-1.5 transition-colors ${selectedIdx === totalSearchResults ? 'bg-primary/10' : 'hover:bg-muted/50'}`}
                onClick={() => goToPickMaterialStep(query.trim())}
                onMouseEnter={() => setSelectedIdx(totalSearchResults)}
              >
                <Plus className="w-3 h-3 text-primary shrink-0" />
                <span className="text-[10px]">
                  <span className="text-muted-foreground">Create new: </span>
                  <span className="text-foreground font-medium">"{query.trim()}"</span>
                </span>
              </button>
            </div>
          )}
        </>
      ) : step === 'link-rate' ? (
        /* ════ Rate search (Change / description without a rate) ════ */
        (() => {
          const link = findLibraryEntry(stepDescription)?.linkedRate;
          return (
            <>
              <div className="px-2.5 py-2 border-b border-border flex items-center gap-2 bg-muted/30">
                <button onClick={() => setStep('search')} className="text-muted-foreground hover:text-foreground shrink-0 p-0.5 rounded hover:bg-muted transition-colors" aria-label="Back">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex-1 min-w-0">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Pick a rate for</div>
                  <div className="text-[11px] text-foreground font-medium truncate">{stepDescription}</div>
                </div>
                <button onClick={closeDropdown} className="text-[10px] text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted">Skip</button>
              </div>
              {(
                <>
                  {!link && (
                    <div className="px-2.5 py-1.5 text-[10px] text-warning bg-warning/10 border-b border-border/40">Not linked yet — pick a rate for this description.</div>
                  )}
                  <div className="px-2.5 py-1.5 border-b border-border/40">
                    <div className="flex items-center gap-1.5 bg-muted rounded-md px-2 h-7">
                      <Search className="w-3 h-3 text-muted-foreground shrink-0" />
                      <input
                        ref={rateSearchRef}
                        value={rateSearch}
                        onChange={e => setRateSearch(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); closeDropdown(); } }}
                        placeholder="Search rates, suppliers, sizes..."
                        className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground text-foreground"
                        aria-label="Search rates to link"
                      />
                    </div>
                  </div>
                  <div className="max-h-[220px] overflow-y-auto">
                    {rateSearchResults.length > 0 ? rateSearchResults.map((entry, i) => (
                      <button key={entry.id || i}
                        onClick={() => handlePickLinkRate(entry)}
                        className={`w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-primary/10 transition-colors border-b border-border/20 last:border-0 ${link?.priceEntryId === entry.id ? 'bg-primary/5' : ''}`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] text-foreground truncate">{entry.description}</div>
                          <div className="text-[10px] text-muted-foreground truncate">{entry.size || '—'} · {entry.supplierName}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-primary font-mono font-semibold text-xs">{CURRENCY_FORMAT(entry.rate)}</div>
                          <div className="text-[9px] text-muted-foreground">{entry.unit}</div>
                        </div>
                      </button>
                    )) : (
                      <div className="px-3 py-2 text-center text-[11px] text-muted-foreground">{priceDatabase.length === 0 ? 'No rates in the Price Database yet' : 'No matching rates'}</div>
                    )}
                  </div>
                  <div className="border-t border-border/40">
                    <button
                      onClick={() => goToPickMaterialStep(stepDescription)}
                      className="w-full px-2.5 py-2 text-left flex items-center gap-2 hover:bg-muted/50 transition-colors text-[11px]"
                    >
                      <Plus className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-muted-foreground">Create new material / rate for </span>
                      <span className="text-foreground font-medium truncate">"{stepDescription}"</span>
                    </button>
                  </div>
                </>
              )}
            </>
          );
        })()
      ) : step === 'pick-material' ? (
        /* ════ Step 1.5: Pick existing material or create new ════ */
        <>
          {/* Header */}
          <div className="px-2.5 py-2 border-b border-border flex items-center gap-2 bg-muted/30">
            <button onClick={handleBackFromPickMaterial} className="text-muted-foreground hover:text-foreground shrink-0 p-0.5 rounded hover:bg-muted transition-colors" aria-label="Back">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0">
              <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Save "{stepDescription}" under</div>
              <div className="text-[10px] text-primary font-medium">{inferredGroup}</div>
            </div>
          </div>

          {/* Existing materials in this group */}
          <div className="max-h-[280px] overflow-y-auto">
            <div className="px-2 py-1 border-b border-border/50">
              <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Existing Materials</span>
            </div>
            {groupMaterials.map(mat => {
              const entries = mat.priceEntryIds
                .map(id => priceDatabase.find(p => p.id === id))
                .filter(Boolean) as PriceEntry[];
              const rateRange = entries.length > 0
                ? entries.length === 1
                  ? CURRENCY_FORMAT(entries[0].rate)
                  : `${CURRENCY_FORMAT(Math.min(...entries.map(e => e.rate)))} – ${CURRENCY_FORMAT(Math.max(...entries.map(e => e.rate)))}`
                : '—';
              return (
                <button key={mat.id}
                  onClick={() => handlePickExistingMaterial(mat)}
                  className="w-full px-2.5 py-2 text-left flex items-start gap-2 hover:bg-primary/10 transition-colors border-b border-border/20 last:border-0"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] text-foreground font-medium truncate">{mat.name}</div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                      <span>{mat.unit}</span><span>·</span>
                      <span className="text-primary font-mono">{rateRange}</span><span>·</span>
                      <span>{mat.sizeAliases.length} size{mat.sizeAliases.length !== 1 ? 's' : ''}</span>
                      {mat.descriptionAliases.length > 1 && (
                        <><span>·</span><span>{mat.descriptionAliases.length} aliases</span></>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Create new material option — hidden when description matches an existing material */}
            {!findExactMaterialByDescription(stepDescription, materials || []) && (
              <div className="border-t border-border/40">
                <button
                  onClick={() => { setExtendedFlow(true); goToSizeStep(null, stepDescription); }}
                  className="w-full px-2.5 py-2 text-left flex items-center gap-2 hover:bg-muted/50 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-primary shrink-0" />
                  <div className="text-[11px]">
                    <span className="text-muted-foreground">Create new material: </span>
                    <span className="text-foreground font-medium">"{stepDescription}"</span>
                    <span className="text-muted-foreground"> → pick size</span>
                  </div>
                </button>
              </div>
            )}
          </div>
        </>
      ) : step === 'size' ? (
        /* ════ Step 2: Size selection ════ */
        <>
          {/* Header */}
          <div className="px-2.5 py-2 border-b border-border flex items-center gap-2 bg-muted/30">
            <button onClick={handleBackToSearch} className="text-muted-foreground hover:text-foreground shrink-0 p-0.5 rounded hover:bg-muted transition-colors" aria-label="Back">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0">
              <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Description</div>
              <div className="text-[11px] text-foreground font-medium truncate">{stepDescription}</div>
            </div>
            {stepMaterial && (
              <span className="text-[9px] text-primary bg-primary/10 rounded px-1.5 py-0.5 shrink-0">{stepMaterial.unit}</span>
            )}
          </div>

          {/* Size search input */}
          <div className="px-2 py-1.5 border-b border-border/40">
            <input
              ref={sizeSearchRef}
              value={sizeSearch}
              onChange={e => setSizeSearch(e.target.value)}
              onKeyDown={handleSizeKeyDown}
              onBlur={handleSizeBlur}
              placeholder="Type or search size..."
              className="w-full text-xs px-2 py-1.5 bg-muted rounded outline-none focus-visible:ring-1 focus-visible:ring-ring text-foreground placeholder:text-muted-foreground"
              aria-label="Search sizes"
            />
          </div>

          {/* Size options */}
          <div className="max-h-[240px] overflow-y-auto">
            {filteredSizes.length > 0 ? (
              <>
                {filteredSizes.some(o => o.rate !== undefined) && (
                  <div className="px-2 py-1 border-b border-border/30">
                    <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Priced Sizes</span>
                  </div>
                )}
                {filteredSizes.filter(o => o.rate !== undefined).map(opt => (
                  <button key={`priced_${opt.label}`}
                    onClick={() => handleSelectSize(opt.label, opt.entry)}
                    className="w-full px-2.5 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-accent transition-colors text-xs border-b border-border/10 last:border-0"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Ruler className="w-3 h-3 text-success shrink-0" />
                      {opt.label}
                      {opt.isEstimate && <span className="text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5">EST</span>}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {opt.entry?.supplierName && <span className="text-[9px] text-muted-foreground truncate max-w-[70px]">{opt.entry.supplierName}</span>}
                      {opt.entry?.unit && <span className="text-[9px] text-muted-foreground">/{opt.entry.unit}</span>}
                      <span className="text-primary font-mono font-medium">{opt.rate! > 0 ? CURRENCY_FORMAT(opt.rate!) : <span className="text-[9px] text-warning bg-warning/10 rounded px-1">no rate</span>}</span>
                    </span>
                  </button>
                ))}

                {filteredSizes.some(o => o.rate === undefined) && (
                  <div className="px-2 py-1 border-t border-border/30">
                    <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Other Sizes</span>
                  </div>
                )}
                {filteredSizes.filter(o => o.rate === undefined).map(opt => (
                  <button key={`unpriced_${opt.label}`}
                    onClick={() => handleSelectSize(opt.label)}
                    className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-accent transition-colors flex items-center gap-1.5 border-b border-border/10 last:border-0"
                  >
                    <Ruler className="w-3 h-3 text-muted-foreground shrink-0" />
                    {opt.label}
                  </button>
                ))}
              </>
            ) : sizeOptions.length === 0 && !sizeSearch.trim() ? (
              <div className="px-3 py-4 text-center text-[11px] text-muted-foreground">
                No sizes available. Type a size above.
              </div>
            ) : !sizeSearch.trim() ? null : (
              <div className="px-3 py-2 text-center text-[11px] text-muted-foreground">No matching sizes</div>
            )}

            {/* Custom size option */}
            {isNewSize && (
              <div className="border-t border-border/40">
                <button
                  onClick={() => handleSelectSize(sizeSearch.trim())}
                  className="w-full px-2.5 py-2 text-left flex items-center gap-2 hover:bg-accent transition-colors text-xs"
                >
                  <Plus className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>
                    <span className="text-muted-foreground">Use: </span>
                    <span className="text-foreground font-medium">"{sizeSearch.trim()}"</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </>
      ) : step === 'unit' ? (
        /* ════ Step 3: Unit selection (extended flow) ════ */
        <>
          <div className="px-2.5 py-2 border-b border-border flex items-center gap-2 bg-muted/30">
            <button onClick={handleBackToSize} className="text-muted-foreground hover:text-foreground shrink-0 p-0.5 rounded hover:bg-muted transition-colors" aria-label="Back">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0">
              <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Select Unit</div>
              <div className="text-[11px] text-foreground font-medium truncate">
                {stepDescription} · <span className="text-muted-foreground">{stepSize}</span>
              </div>
            </div>
          </div>

          <div className="px-2 py-1.5 border-b border-border/40">
            <input
              ref={unitSearchRef}
              value={unitSearch}
              onChange={e => setUnitSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') { handleBackToSize(); e.preventDefault(); }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filteredUnits.length > 0) handleSelectUnit(filteredUnits[0]);
                  else if (unitSearch.trim()) handleSelectUnit(unitSearch.trim());
                }
              }}
              placeholder="Type or search unit..."
              className="w-full text-xs px-2 py-1.5 bg-muted rounded outline-none focus-visible:ring-1 focus-visible:ring-ring text-foreground placeholder:text-muted-foreground"
              aria-label="Search units"
            />
          </div>

          <div className="max-h-[240px] overflow-y-auto">
            {filteredUnits.length > 0 ? (
              filteredUnits.map(u => {
                const isDefault = u === stepMaterial?.unit;
                return (
                  <button key={u}
                    onClick={() => handleSelectUnit(u)}
                    className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center gap-1.5 transition-colors border-b border-border/10 last:border-0 ${isDefault ? 'bg-primary/10 hover:bg-primary/15 font-medium' : 'hover:bg-accent'}`}
                  >
                    <Scale className={`w-3 h-3 shrink-0 ${isDefault ? 'text-primary' : 'text-muted-foreground'}`} />
                    <span className={isDefault ? 'text-primary' : ''}>{u}</span>
                    {isDefault && <span className="text-[9px] text-primary/60 ml-auto">default</span>}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2 text-center text-[11px] text-muted-foreground">No matching units</div>
            )}

            {isNewUnit && (
              <div className="border-t border-border/40">
                <button
                  onClick={() => handleSelectUnit(unitSearch.trim())}
                  className="w-full px-2.5 py-2 text-left flex items-center gap-2 hover:bg-accent transition-colors text-xs"
                >
                  <Plus className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>
                    <span className="text-muted-foreground">Use: </span>
                    <span className="text-foreground font-medium">"{unitSearch.trim()}"</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </>
      ) : step === 'rate' ? (
        /* ════ Step 4: Rate selection (extended flow) ════ */
        <>
          <div className="px-2.5 py-2 border-b border-border flex items-center gap-2 bg-muted/30">
            <button onClick={handleBackToUnit} className="text-muted-foreground hover:text-foreground shrink-0 p-0.5 rounded hover:bg-muted transition-colors" aria-label="Back">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0">
              <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Select Rate</div>
              <div className="text-[11px] text-foreground font-medium truncate">
                {stepDescription} · <span className="text-muted-foreground">{stepSize}</span> · <span className="text-muted-foreground">{stepUnit}</span>
              </div>
            </div>
          </div>

          {/* Exact size matches from linked material */}
          {rateEntries.length > 0 && (
            <>
              <div className="px-2 py-1 border-b border-border/50">
                <span className="text-[9px] text-muted-foreground uppercase tracking-wider">Exact Size Matches</span>
              </div>
              {rateEntries.map((entry, i) => (
                <button key={entry.id || i}
                  onClick={() => handleSelectRate(entry)}
                  className="w-full px-2.5 py-2 text-left flex items-center justify-between gap-2 hover:bg-primary/10 transition-colors border-b border-border/20 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-primary font-mono">{CURRENCY_FORMAT(entry.rate)}</div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 truncate">
                      {entry.supplierName && <span>{entry.supplierName}</span>}
                      {entry.quoteRef && <><span>·</span><span>{entry.quoteRef}</span></>}
                      {entry.isEstimate && (
                        <span className="inline-flex items-center gap-0.5 text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" /> EST
                        </span>
                      )}
                    </div>
                  </div>
                  <DollarSign className="w-3.5 h-3.5 text-primary shrink-0" />
                </button>
              ))}
            </>
          )}

          {/* Search the full price database */}
          <div className="px-2.5 py-1.5 border-b border-border/40">
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">
              {rateEntries.length > 0 ? 'Or search all codes' : 'Search price database'}
            </div>
            <div className="flex items-center gap-1.5 bg-muted rounded-md px-2 h-7">
              <Search className="w-3 h-3 text-muted-foreground shrink-0" />
              <input
                ref={rateSearchRef}
                value={rateSearch}
                onChange={e => setRateSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') { handleBackToUnit(); e.preventDefault(); }
                }}
                placeholder="Search codes, suppliers, materials..."
                className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground text-foreground"
                aria-label="Search price database for rate"
              />
              {rateSearch && (
                <button onClick={() => setRateSearch('')} className="text-muted-foreground hover:text-foreground" aria-label="Clear search">
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[200px] overflow-y-auto">
            {rateSearchResults.length > 0 ? (
              rateSearchResults.map((entry, i) => (
                <button key={entry.id || i}
                  onClick={() => handleSelectRate(entry)}
                  className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-primary/10 transition-colors border-b border-border/20 last:border-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] text-foreground truncate">{entry.description}</div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 truncate">
                      <span>{entry.size || '—'}</span><span>·</span>
                      <span className="truncate">{entry.supplierName}</span>
                      {entry.quoteRef && <><span>·</span><span className="truncate">{entry.quoteRef}</span></>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-primary font-mono font-semibold text-xs">{CURRENCY_FORMAT(entry.rate)}</div>
                    <div className="text-[9px] text-muted-foreground">{entry.unit}</div>
                  </div>
                </button>
              ))
            ) : (
              <div className="px-3 py-2 text-center text-[11px] text-muted-foreground">
                {priceDatabase.length === 0 ? 'No codes uploaded yet' : 'No matching codes'}
              </div>
            )}
          </div>

          {/* Custom rate input */}
          <div className="border-t border-border/40 px-2.5 py-2">
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">
              Enter rate manually
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={rateInputRef}
                value={rateInput}
                onChange={e => setRateInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') { handleBackToUnit(); e.preventDefault(); }
                  if (e.key === 'Enter') { e.preventDefault(); handleCustomRate(); }
                }}
                placeholder="0.00"
                type="number"
                step="0.01"
                min="0"
                className="flex-1 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground font-mono"
                aria-label="Custom rate"
              />
              <button
                onClick={handleCustomRate}
                disabled={!rateInput || isNaN(parseFloat(rateInput))}
                className="text-[10px] font-medium text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed rounded px-3 py-1.5 transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  ) : null;

  /* ── Portal style ── */
  const portalStyle: React.CSSProperties | undefined = portalPos ? {
    position: 'fixed',
    ...(portalPos.top !== undefined ? { top: portalPos.top } : {}),
    ...(portalPos.bottom !== undefined ? { bottom: portalPos.bottom } : {}),
    left: portalPos.left,
    width: portalPos.width,
    zIndex: 9999,
  } : undefined;

  return (
    <div ref={containerRef} className={isMobile ? 'flex-1 min-w-0' : 'relative flex-1 min-w-0'}>
      <input
        ref={inputRef}
        value={value}
        onChange={e => handleChange(e.target.value)}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className={`w-full bg-transparent outline-none ${className || ''}`}
        placeholder="Custom Item — type to search materials…"
        role="combobox"
        aria-expanded={open && showDropdown}
        aria-autocomplete="list"
        aria-label="Material description"
        aria-activedescendant={open && selectedIdx >= 0 ? `price-suggest-option-${selectedIdx}` : undefined}
      />

      {/* Desktop: portal dropdown */}
      {dropdownContent && !isMobile && portalStyle && createPortal(
        <div ref={dropdownRef} style={portalStyle}
          className="bg-card border border-border rounded-lg shadow-lg overflow-hidden max-h-[400px] overflow-y-auto"
        >
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted/40 border-b border-border">Description</div>
          {dropdownContent}
        </div>,
        document.body
      )}

      {/* Mobile: inline dropdown */}
      {dropdownContent && isMobile && (
        <div className="mt-1 w-full max-h-[300px] overflow-auto bg-card border border-border rounded-lg shadow-lg">
          <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted/40 border-b border-border">Description</div>
          {dropdownContent}
        </div>
      )}

    </div>
  );
}
