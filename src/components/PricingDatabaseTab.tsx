import { useState, useMemo, useRef, useEffect, useCallback, forwardRef } from 'react';
import MissingPricesView from './MissingPricesView';
import { isPriceMissing } from '@/takeoff/boq';
import { createPortal } from 'react-dom';
import { Plus, Trash2, Search, X, Pencil, Check, ChevronDown, ChevronRight, Package, Tag, Ruler, FileText, Calendar, AlertCircle, AlertTriangle, RefreshCw, ArrowUpDown, Archive, RotateCcw, Phone, Mail, MapPin, Hash, User, Info, Link2, Layers, Unlink, BookOpen, History, Zap, BarChart3, Settings, CheckSquare, FolderInput, RefreshCcw, Wand2 } from 'lucide-react';
import MobileEditDialog from './MobileEditDialog';
import MaterialWizard from './MaterialWizard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from 'sonner';
import {
  AppState, Material, MaterialAlias,
  PriceEntry, SupplierQuote, CURRENCY_FORMAT, rebuildMaterials, isPriceEntryAssigned,
  crossReferenceItems, EstimateItem, Category, MaterialGroupName, inferMaterialGroup,
  getAllMaterialGroups, DEFAULT_MATERIAL_GROUPS, UNIT_OPTIONS, findSimilarMaterials,
  CategoryMappingRule, DEFAULT_MAPPING_RULES, quoteOnlyEntryIds,
} from '../types';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import PriceDatabase from './PriceDatabase';
import { UnlinkedQuickLink } from './QuickLinkPopup';
import { CHART_COLORS } from './ProjectDashboard';
import PriceGuide from './PriceGuide';
import MyLinksView from './MyLinksView';
import { useConfirmedLinks } from '../myLinks';
import { useFocusRecord, focusRecord, flashWhenReady } from '../lib/focusRecord';
import { scoreMatch, prepare, highlightParts } from '../lib/smartSearch';
import AutoEstimateDialog from './AutoEstimateDialog';
import EstimatedView, { useEstimateFlashCount } from './EstimatedView';
import { OPEN_ESTIMATE_EVENT, openEstimateFor } from '../lib/autoEstimate';

interface Props {
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
}

type TabPage = 'materials' | 'quotes' | 'mylinks' | 'attention' | 'estimated' | 'missing';

export default function PricingDatabaseTab({ state, onChange }: Props) {
  const myLinks = useConfirmedLinks();
  const isMobile = state.viewMode === 'mobile';
  const [page, setPage] = useState<TabPage>('materials');
  const [importing, setImporting] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  useFocusRecord(['material', 'quote', 'quoteLine', 'link'], d => {
    setImporting(false);
    setPage(d.kind === 'material' ? 'materials' : d.kind === 'quote' || d.kind === 'quoteLine' ? 'quotes' : 'mylinks');
    if (d.kind === 'quoteLine' && window.innerWidth < 1024) window.dispatchEvent(new Event('wxp:go-price-entry'));
  });
  // v3.48 — "Go to quote" from a rate: resolve a price entry to its material or supplier quote
  useFocusRecord(['price'], d => {
    const mat = (state.materials || []).find(m => (m.priceEntryIds || []).includes(d.id));
    const quote = mat ? null : (state.supplierQuotes || []).find(q => q.items.some((x: { id: string }) => x.id === d.id));
    if (mat) focusRecord('material', mat.id); else if (quote) focusRecord('quote', quote.id);
  });

  const mats = state.materials || [];
  const dbIds = useMemo(() => new Set(state.priceDatabase.map(p => p.id)), [state.priceDatabase]);

  // Count all "needs attention" items for the badge
  const unlinkedCount = useMemo(() => {
    let count = 0;
    for (const cat of state.categories) {
      for (const item of cat.items) {
        if (item.unlinked === true) count++;
      }
    }
    return count;
  }, [state.categories]);

  const incompleteCount = useMemo(() => {
    return mats.filter(m => (m.priceEntryIds || []).filter(id => dbIds.has(id)).length === 0).length;
  }, [mats, dbIds]);

  const unmatchedCount = useMemo(() => {
    return state.priceDatabase.filter(p => !isPriceEntryAssigned(p.id, mats)).length;
  }, [state.priceDatabase, mats]);

  const similarCount = useMemo(() => findSimilarMaterials(mats).length, [mats]);

  const recycleBinCount = (state.recycleBin || []).length + (state.materialRecycleBin || []).length;

  const totalAttention = unlinkedCount + incompleteCount + unmatchedCount + similarCount + recycleBinCount;

  // v3.47 Estimated (auto-calculated) materials
  const estimateCount = useMemo(() => state.priceDatabase.filter(p => p.autoCalc).length, [state.priceDatabase]);
  const missingCount = useMemo(() => state.priceDatabase.filter(isPriceMissing).length, [state.priceDatabase]);
  const estimateFlash = useEstimateFlashCount(state.priceDatabase);
  const [estDialog, setEstDialog] = useState<{ source?: PriceEntry; existing?: PriceEntry } | null>(null);
  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent<{ entryId?: string }>).detail?.entryId;
      setEstDialog({ source: id ? state.priceDatabase.find(p => p.id === id) : undefined });
    };
    window.addEventListener(OPEN_ESTIMATE_EVENT, h);
    return () => window.removeEventListener(OPEN_ESTIMATE_EVENT, h);
  }, [state.priceDatabase]);

  const handleChange = (partial: Partial<AppState>) => {
    const next = { ...state, ...partial };
    if (partial.priceDatabase || partial.supplierQuotes) {
      const db = [...(partial.priceDatabase ?? state.priceDatabase)];
      const mats = partial.materials ?? state.materials;
      next.materials = rebuildMaterials(db, mats);
      next.priceDatabase = db;
      // Auto-link BOQ items after import
      const { categories: linkedCats, linked } = crossReferenceItems(next.categories, next.materials, next.priceDatabase);
      next.categories = linkedCats;
      if (linked > 0) toast.success(`Auto-linked ${linked} BOQ items to prices`);
    }
    if ('recycleBin' in partial) {
      next.recycleBin = partial.recycleBin ?? [];
    }
    if ('materialRecycleBin' in partial) {
      next.materialRecycleBin = partial.materialRecycleBin ?? [];
    }
    onChange(next);
  };

  const saveEstimate = (entry: PriceEntry, meta: { group: string; name: string }) => {
    const exists = state.priceDatabase.some(p => p.id === entry.id);
    const all = state.materials || [];
    const own = all.find(m => m.isEstimate && (m.priceEntryIds || []).includes(entry.id));
    const alias = (label: string) => ({ id: `da_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, label, useCount: 0 });
    const fields = {
      name: meta.name, group: meta.group, unit: entry.unit, defaultSize: entry.size, defaultRate: entry.rate,
      sizeAliases: [{ id: `sa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, label: entry.size, useCount: 0 }],
      descriptionAliases: [...new Set([meta.name, entry.description])].map(alias),
    };
    // The estimate belongs only to its own new material — detach it from the source (or any other) material
    let materials = all.map(m => m === own ? m : { ...m, priceEntryIds: (m.priceEntryIds || []).filter(id => id !== entry.id) });
    materials = own
      ? materials.map(m => m.id === own.id ? { ...m, ...fields } : m)
      : [...materials, {
          id: `mat_auto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, weight: 0, priceEntryIds: [entry.id],
          isEstimate: true, completedSteps: { description: true, size: true, unit: true, rate: true }, ...fields,
        } as Material];
    handleChange({
      priceDatabase: exists ? state.priceDatabase.map(p => p.id === entry.id ? entry : p) : [...state.priceDatabase, entry],
      materials,
    });
    setPage('estimated');
    toast.success(exists ? 'Estimate recalculated' : 'Auto-calculated material saved');
  };

  const estimateDialog = (
    <AutoEstimateDialog open={!!estDialog} onOpenChange={o => { if (!o) setEstDialog(null); }}
      db={state.priceDatabase} source={estDialog?.source} existing={estDialog?.existing} onSave={saveEstimate}
      groups={getAllMaterialGroups(state.customMaterialGroups)} materials={state.materials || []} />
  );

  if (importing) {
    return (
      <div className="h-full flex flex-col overflow-hidden">
        <div className="px-3 py-2 border-b border-border flex items-center justify-between shrink-0">
          <h3 className="text-xs font-semibold text-foreground">Import Supplier Quote</h3>
          <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setImporting(false)}>
            <X className="w-3 h-3 mr-1" /> Back
          </Button>
        </div>
        <div className="flex-1 overflow-hidden">
          <PriceDatabase state={state} onChange={(p) => { handleChange(p); if ('priceDatabase' in p) setImporting(false); }} />
        </div>
        {estimateDialog}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 pt-2 pb-0 shrink-0">
        <div className="flex items-center gap-1.5">
          <div className="flex-1 flex gap-0.5 bg-muted/50 rounded-md p-0.5" role="group" aria-label="Database view">
            <button onClick={() => setPage('materials')}
              aria-pressed={page === 'materials'}
              className={`flex-1 text-[10px] font-semibold py-1.5 rounded-sm transition-colors ${page === 'materials' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              Materials
            </button>
            <button onClick={() => setPage('quotes')}
              aria-pressed={page === 'quotes'}
              className={`flex-1 text-[10px] font-semibold py-1.5 rounded-sm transition-colors ${page === 'quotes' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              Quotes ({state.supplierQuotes.length})
            </button>
            <button onClick={() => setPage('mylinks')}
              aria-pressed={page === 'mylinks'}
              className={`flex-1 text-[10px] font-semibold py-1.5 rounded-sm transition-colors ${page === 'mylinks' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              ⭐ My Links ({myLinks.length})
            </button>
            <button onClick={() => setPage('estimated')}
              aria-pressed={page === 'estimated'}
              className={`flex-1 text-[10px] font-semibold py-1.5 rounded-sm transition-colors relative ${page === 'estimated' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              Estimated ({estimateCount})
              {estimateFlash > 0 && (
                <span className="absolute -top-1 -right-1 bg-success text-success-foreground text-[8px] font-bold rounded-full min-w-[14px] h-[14px] flex items-center justify-center px-0.5 animate-pulse" title="Real quotes found for estimates">
                  {estimateFlash}
                </span>
              )}
            </button>
            {missingCount > 0 && <button onClick={() => setPage('missing')} data-tour="prices-missing-tab"
              aria-pressed={page === 'missing'}
              className={`flex-1 text-[10px] font-semibold py-1.5 rounded-sm transition-colors ${page === 'missing' ? 'bg-background text-foreground shadow-sm' : 'text-amber-600 hover:text-foreground'}`}>
              Price missing ({missingCount})
            </button>}
            <button onClick={() => setPage('attention')}
              aria-pressed={page === 'attention'}
              className={`flex-1 text-[10px] font-semibold py-1.5 rounded-sm transition-colors relative ${page === 'attention' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              Attention
              {totalAttention > 0 && (
                <span className="absolute -top-1 -right-1 bg-warning text-warning-foreground text-[8px] font-bold rounded-full min-w-[14px] h-[14px] flex items-center justify-center px-0.5">
                  {totalAttention}
                </span>
              )}
            </button>
          </div>
          <button onClick={() => setGuideOpen(true)} className="text-primary/70 hover:text-primary p-1 rounded hover:bg-muted/50 transition-colors shrink-0" title="Price Database Guide" aria-label="Price Database Guide">
            <BookOpen className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {page === 'materials' && <MaterialsView state={state} onChange={handleChange} onImport={() => setImporting(true)} isMobile={isMobile} />}
        {page === 'quotes' && <QuotesView state={state} onChange={handleChange} onImport={() => setImporting(true)} />}
        {page === 'mylinks' && <MyLinksView />}
        {page === 'estimated' && <EstimatedView state={state} onChange={handleChange} onRecalculate={e => setEstDialog({ existing: e })} />}
        {page === 'missing' && <MissingPricesView state={state} onChange={handleChange} />}
        {page === 'attention' && <AttentionView state={state} onChange={onChange} onChangeWithRebuild={handleChange} />}
      </div>

      <PriceGuide open={guideOpen} onOpenChange={setGuideOpen} />
      {estimateDialog}
    </div>
  );
}

/* ─────────── Materials View ─────────── */
function MaterialsView({ state, onChange: rawOnChange, onImport, isMobile }: Props & { onImport: () => void; isMobile?: boolean }) {
  // v3.58 Any change that moves a material to another group marks it "Moved" until confirmed
  const onChange: Props['onChange'] = (partial) => {
    if (partial.materials) {
      const prevGroup = new Map((state.materials || []).map(m => [m.id, m.group || 'Other']));
      const now = new Date().toISOString();
      partial = {
        ...partial,
        materials: partial.materials.map(m => {
          const g = prevGroup.get(m.id);
          return g !== undefined && g !== (m.group || 'Other') ? { ...m, movedAt: now } : m;
        }),
      };
    }
    rawOnChange(partial);
  };
  const confirmMoved = (ids: string[]) => {
    const set = new Set(ids);
    rawOnChange({ materials: (state.materials || []).map(m => set.has(m.id) ? { ...m, movedAt: undefined } : m) });
  };
  const [movedOnly, setMovedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name-asc' | 'name-desc' | 'group' | 'prices' | 'rate'>('name-asc');
  const [selectedMatId, setSelectedMatId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
  const [deleteMatId, setDeleteMatId] = useState<string | null>(null);
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [creatingMaterial, setCreatingMaterial] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardEditId, setWizardEditId] = useState<string | undefined>(undefined);
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [mergeParentName, setMergeParentName] = useState('');
  // ── Unified Select Mode ──
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [moveToGroupOpen, setMoveToGroupOpen] = useState(false);
  const [changeUnitOpen, setChangeUnitOpen] = useState(false);

  const mats = state.materials || [];
  const totalItems = state.priceDatabase.length;

  // Show ALL materials in the main list (both complete and incomplete), excluding children
  const allDisplayMats = mats.filter(m => !m.parentMaterialId);
  const movedCount = allDisplayMats.filter(m => m.movedAt).length;
  useEffect(() => { if (movedCount === 0) setMovedOnly(false); }, [movedCount]);

  const filtered = useMemo(() => {
    const source = movedOnly ? allDisplayMats.filter(m => m.movedAt) : allDisplayMats;
    if (!search) return source;
    const s = search.toLowerCase();
    return source.filter(m => {
      if ((m.name || '').toLowerCase().includes(s)) return true;
      if ((m.group || '').toLowerCase().includes(s)) return true;
      if ((m.descriptionAliases || []).some(a => (a.label || '').toLowerCase().includes(s))) return true;
      if ((m.sizeAliases || []).some(sz => (sz.label || '').toLowerCase().includes(s))) return true;
      return (m.priceEntryIds || []).some(id => {
        const entry = state.priceDatabase.find(p => p.id === id);
        return entry && ((entry.description || '').toLowerCase().includes(s) || (entry.supplierName || '').toLowerCase().includes(s));
      });
    });
  }, [allDisplayMats, search, state.priceDatabase, movedOnly]);

  // Group filtered materials by their group
  const allGroups = getAllMaterialGroups(state.customMaterialGroups);
  const grouped = useMemo(() => {
    const sortMats = (arr: Material[]) => {
      const sorted = [...arr];
      // Always sort user-created before auto-created, then apply selected sort
      sorted.sort((a, b) => {
        // Moved (unconfirmed) materials always sit at the top of their group
        const aMoved = a.movedAt ? 0 : 1;
        const bMoved = b.movedAt ? 0 : 1;
        if (aMoved !== bMoved) return aMoved - bMoved;
        const aAuto = a.autoCreated ? 1 : 0;
        const bAuto = b.autoCreated ? 1 : 0;
        if (aAuto !== bAuto) return aAuto - bAuto;
        switch (sortBy) {
          case 'name-asc': return a.name.localeCompare(b.name);
          case 'name-desc': return b.name.localeCompare(a.name);
          case 'prices': return b.priceEntryIds.length - a.priceEntryIds.length;
          case 'rate': return (b.defaultRate || 0) - (a.defaultRate || 0);
          default: return a.name.localeCompare(b.name);
        }
      });
      return sorted;
    };
    const groups = new Map<string, Material[]>();
    for (const g of allGroups) groups.set(g, []);
    for (const m of filtered) {
      const g = m.group || 'Other';
      const arr = groups.get(g);
      if (arr) arr.push(m);
      else {
        const other = groups.get('Other')!;
        other.push(m);
      }
    }
    let entries = Array.from(groups.entries()).filter(([, items]) => items.length > 0);
    if (sortBy === 'group') entries.sort((a, b) => a[0].localeCompare(b[0]));
    return entries.map(([name, items]) => [name, sortMats(items)] as [string, Material[]]);
  }, [filtered, allGroups, sortBy]);

  useFocusRecord(['material'], d => {
    setSearch('');
    const m = mats.find(x => x.id === d.id);
    const g = m ? (allGroups.includes(m.group || 'Other') ? (m.group || 'Other') : 'Other') : null;
    if (g) setExpandedGroups(prev => prev.includes(g) ? prev : [...prev, g]);
    setSelectedMatId(d.id);
  });

  const toggleMat = (id: string) => {
    setSelectedMatId(prev => prev === id ? null : id);
  };

  const toggleGroup = (group: string) => {
    setExpandedGroups(prev => prev.includes(group) ? prev.filter(x => x !== group) : [...prev, group]);
  };

  const handleDeleteMat = () => {
    if (!deleteMatId) return;
    const mat = mats.find(m => m.id === deleteMatId);
    if (!mat) return;
    const idsToRemove = new Set(mat.priceEntryIds);
    const entriesToRecycle = state.priceDatabase.filter(p => idsToRemove.has(p.id));
    onChange({
      priceDatabase: state.priceDatabase.filter(p => !idsToRemove.has(p.id)),
      materials: mats.filter(m => m.id !== deleteMatId),
      recycleBin: [...(state.recycleBin || []), ...entriesToRecycle],
      materialRecycleBin: [...(state.materialRecycleBin || []), mat],
    });
    setDeleteMatId(null);
    toast.success(`"${mat.name}" moved to recycle bin`);
  };

  const updateMat = (matId: string, updates: Partial<Material>) => {
    const g = updates.group as string | undefined;
    const isNewGroup = !!g && !allGroups.includes(g);
    onChange({
      materials: mats.map(m => m.id === matId ? { ...m, ...updates } : m),
      ...(isNewGroup ? { customMaterialGroups: [...(state.customMaterialGroups || []), g!] } : {}),
    });
    if (isNewGroup) toast.success(`Created group "${g}"`);
  };

  const addPriceEntry = (entry: PriceEntry) => {
    // Find the material that matches this entry's description and link the entry to it
    const mat = mats.find(m => m.name.toLowerCase() === entry.description.toLowerCase());
    const updatedMats = mat
      ? mats.map(m => m.id === mat.id ? { ...m, priceEntryIds: [...m.priceEntryIds, entry.id] } : m)
      : mats;
    onChange({
      priceDatabase: [...state.priceDatabase, entry],
      materials: updatedMats,
    });
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleMerge = () => {
    if (selected.length < 2 || !mergeParentName.trim()) return;
    const parentId = `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const childMats = mats.filter(m => selected.includes(m.id));
    const group = childMats[0]?.group || 'Other';
    const unit = childMats[0]?.unit || 'ea';
    // Collect all price entry IDs from children
    const allPriceIds = childMats.flatMap(m => m.priceEntryIds);
    const allDescAliases = childMats.flatMap(m => m.descriptionAliases);
    const allSizeAliases = childMats.flatMap(m => m.sizeAliases);

    const parentMat: Material = {
      id: parentId,
      name: mergeParentName.trim(),
      group,
      unit,
      weight: 0,
      descriptionAliases: [
        { id: `da_${Date.now()}`, label: mergeParentName.trim(), useCount: 0 },
        ...allDescAliases.filter(a => a.label.toLowerCase() !== mergeParentName.trim().toLowerCase()),
      ],
      sizeAliases: allSizeAliases,
      priceEntryIds: allPriceIds,
      defaultSize: childMats[0]?.defaultSize || '',
      defaultRate: childMats[0]?.defaultRate || 0,
      childMaterialIds: selected,
    };

    // Mark children with parentMaterialId
    const updatedMats = mats.map(m =>
      selected.includes(m.id) ? { ...m, parentMaterialId: parentId } : m
    );

    onChange({ materials: [parentMat, ...updatedMats] });
    setSelected([]);
    setSelectMode(false);
    setMergeDialogOpen(false);
    setMergeParentName('');
    toast.success(`Merged ${selected.length} materials under "${mergeParentName.trim()}"`);
  };

  const handleUnmerge = (parentId: string) => {
    const parent = mats.find(m => m.id === parentId);
    if (!parent) return;
    const childIds = new Set(parent.childMaterialIds || []);
    // Free children and remove parent
    const updatedMats = mats
      .filter(m => m.id !== parentId)
      .map(m => childIds.has(m.id) ? { ...m, parentMaterialId: undefined } : m);
    onChange({ materials: updatedMats });
    toast.success(`Unmerged "${parent.name}" — ${childIds.size} materials restored`);
  };

  // Build a flat list of visible material IDs for keyboard navigation
  const flatMatIds = useMemo(() => {
    const ids: string[] = [];
    for (const [groupName, groupMats] of grouped) {
      const isGroupExpanded = expandedGroups.includes(groupName) || !!search || movedOnly;
      if (isGroupExpanded) {
        for (const mat of groupMats) ids.push(mat.id);
      }
    }
    return ids;
  }, [grouped, expandedGroups, search, movedOnly]);

  const listRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Keyboard navigation on the list
  const handleListKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const currentIdx = selectedMatId ? flatMatIds.indexOf(selectedMatId) : -1;
      let nextIdx: number;
      if (e.key === 'ArrowDown') {
        nextIdx = currentIdx < flatMatIds.length - 1 ? currentIdx + 1 : 0;
      } else {
        nextIdx = currentIdx > 0 ? currentIdx - 1 : flatMatIds.length - 1;
      }
      const nextId = flatMatIds[nextIdx];
      if (nextId) {
        setSelectedMatId(nextId);
        rowRefs.current.get(nextId)?.scrollIntoView({ block: 'nearest' });
      }
    } else if (e.key === 'Enter' && selectedMatId) {
      // Already selected — popup is showing. Enter on list is a no-op (focus goes to popup)
    } else if (e.key === 'Escape') {
      setSelectedMatId(null);
    }
  }, [selectedMatId, flatMatIds]);

  // The selected material and its data
  const selectedMat = selectedMatId ? mats.find(m => m.id === selectedMatId) : null;
  const selectedChildren = selectedMat
    ? (selectedMat.childMaterialIds || []).map(cid => mats.find(m => m.id === cid)).filter(Boolean) as Material[]
    : [];

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-border shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 mb-1.5">
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-foreground">Materials</h3>
            <p className="text-[10px] text-muted-foreground whitespace-nowrap">
              {allDisplayMats.length} material{allDisplayMats.length !== 1 ? 's' : ''} · {totalItems} price{totalItems !== 1 ? 's' : ''}
              {' · '}{grouped.length} group{grouped.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {selectMode ? (
              <Button size="sm" variant="outline" className="text-xs h-7 gap-1" onClick={() => { setSelectMode(false); setSelected([]); }}>
                <X className="w-3 h-3" /> Cancel{selected.length > 0 ? ` (${selected.length})` : ''}
              </Button>
            ) : (
              <>
                <Button size="sm" variant="ghost" className="text-xs h-7 gap-1" onClick={() => setSelectMode(true)} title="Select materials for bulk actions">
                  <CheckSquare className="w-3 h-3" /> Select
                </Button>
                <Button size="sm" variant="ghost" className="text-xs h-7 gap-1" onClick={() => {
                  const rules = [...DEFAULT_MAPPING_RULES, ...(state.categoryMappingRules || [])];
                  let moved = 0;
                  const updatedMats = mats.map(m => {
                    if (!m.parentMaterialId) {
                      const newGroup = inferMaterialGroup(m.name, rules);
                      if (newGroup !== m.group) { moved++; return { ...m, group: newGroup }; }
                    }
                    return m;
                  });
                  const { categories: linkedCats, linked } = crossReferenceItems(state.categories, updatedMats, state.priceDatabase);
                  onChange({ materials: updatedMats, categories: linkedCats });
                  toast.success(`Re-categorised ${moved} material${moved !== 1 ? 's' : ''}, updated ${linked} BOQ rate${linked !== 1 ? 's' : ''}`);
                }} title="Re-categorise materials + update BOQ rates">
                  <RefreshCcw className="w-3 h-3" /> Sync All
                </Button>
                <button onClick={() => setRulesOpen(true)} className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted/50 transition-colors shrink-0" title="Category mapping rules" aria-label="Category mapping rules">
                  <Settings className="w-3.5 h-3.5" />
                </button>
                <Button size="sm" variant="outline" className="text-xs h-7 gap-1" onClick={() => { setWizardEditId(undefined); setWizardOpen(true); }}>
                  <Plus className="w-3 h-3" /> Create
                </Button>
                <Button size="sm" variant="default" className="text-xs h-7 gap-1" onClick={onImport}>
                  <Plus className="w-3 h-3" /> Import
                </Button>
              </>
            )}
          </div>
        </div>
        {allDisplayMats.length > 0 && (
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-7">
              <Search className="w-3 h-3 text-muted-foreground shrink-0" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search materials or groups..." className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
              {search && <button onClick={() => setSearch('')} aria-label="Clear search" className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>}
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <ArrowUpDown className="w-3 h-3 text-muted-foreground" />
              <select aria-label="Sort materials" value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}
                className="bg-muted/50 border border-border/50 rounded text-[10px] px-1.5 h-6 outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground cursor-pointer">
                <option value="name-asc">Name A→Z</option>
                <option value="name-desc">Name Z→A</option>
                <option value="group">Group</option>
                <option value="prices">Most Prices</option>
                <option value="rate">Highest Rate</option>
              </select>
            </div>
          </div>
        )}
        {movedCount > 0 && (
          <div className="flex items-center gap-1.5 mt-1.5">
            <Button size="sm" variant={movedOnly ? 'default' : 'outline'} className="text-[10px] h-6 gap-1 px-2"
              onClick={() => setMovedOnly(v => !v)} aria-pressed={movedOnly} title="Show only materials that moved group and need confirming">
              <ArrowUpDown className="w-3 h-3" /> Moved ({movedCount})
            </Button>
            {movedOnly && (
              <Button size="sm" variant="ghost" className="text-[10px] h-6 gap-1 px-2"
                onClick={() => { confirmMoved(allDisplayMats.filter(m => m.movedAt).map(m => m.id)); toast.success('All moves confirmed'); }}>
                <Check className="w-3 h-3" /> Confirm all
              </Button>
            )}
          </div>
        )}
      </div>

      <div ref={listRef} className="flex-1 overflow-auto" tabIndex={0} onKeyDown={handleListKeyDown} data-material-list>
        {filtered.length === 0 && !search ? (
          <div className="text-center text-muted-foreground text-xs py-12">
            {totalItems === 0 && allDisplayMats.length === 0 ? 'No materials yet. Import a supplier quote to get started.' : 'No matching materials.'}
          </div>
        ) : (
          <div>
            {grouped.map(([groupName, groupMats]) => {
              const isGroupExpanded = expandedGroups.includes(groupName) || !!search || movedOnly;
              const isCustom = !DEFAULT_MATERIAL_GROUPS.includes(groupName);
              const groupMovedIds = groupMats.filter(m => m.movedAt).map(m => m.id);
              return (
                <div key={groupName}>
                  <div role="button" tabIndex={0} aria-expanded={isGroupExpanded}
                    onClick={() => toggleGroup(groupName)}
                    onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleGroup(groupName); } }}
                    className="cursor-pointer w-full flex items-center gap-2 px-3 py-2 bg-card border-b border-border border-l-[3px] border-l-primary hover:text-primary transition-colors sticky top-0 z-[15] shadow-sm isolate [background-clip:padding-box]"
                  >
                    {selectMode && (() => {
                      const groupIds = groupMats.map(m => m.id);
                      const allSelected = groupIds.length > 0 && groupIds.every(id => selected.includes(id));
                      return (
                        <button
                          onClick={e => { e.stopPropagation(); if (allSelected) { setSelected(prev => prev.filter(id => !groupIds.includes(id))); } else { setSelected(prev => [...new Set([...prev, ...groupIds])]); } }}
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${allSelected ? 'bg-primary border-primary text-primary-foreground' : 'border-border hover:border-primary/50'}`}
                          aria-label={allSelected ? `Deselect all in ${groupName}` : `Select all in ${groupName}`}
                        >
                          {allSelected && <Check className="w-3 h-3" />}
                        </button>
                      );
                    })()}
                    <ChevronRight className={`w-3.5 h-3.5 text-primary transition-transform ${isGroupExpanded ? 'rotate-90' : ''}`} />
                    <Package className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="text-xs font-bold text-foreground tracking-wide">{groupName}</span>
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4 ml-1 bg-primary/10 text-primary">{groupMats.length}</Badge>
                    {groupMovedIds.length > 0 && (
                      <>
                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 border-warning text-warning">{groupMovedIds.length} to confirm</Badge>
                        <Button size="sm" variant="ghost" className="text-[10px] h-5 px-1.5 gap-1 ml-auto"
                          onClick={e => { e.stopPropagation(); confirmMoved(groupMovedIds); toast.success(`Confirmed ${groupMovedIds.length} in ${groupName}`); }}>
                          <Check className="w-3 h-3" /> Confirm all
                        </Button>
                      </>
                    )}
                    {isCustom && (
                      <button onClick={e => { e.stopPropagation(); onChange({ customMaterialGroups: (state.customMaterialGroups || []).filter(g => g !== groupName) }); }}
                        className={`${groupMovedIds.length > 0 ? '' : 'ml-auto '}text-muted-foreground hover:text-destructive transition-colors p-0.5`} aria-label={`Delete ${groupName} group`}>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {isGroupExpanded && (
                    <GroupMaterialsList
                      groupMats={groupMats}
                      mats={mats}
                      state={state}
                      selectedMatId={selectedMatId}
                      selectMode={selectMode}
                      selected={selected}
                      rowRefs={rowRefs}
                      toggleSelect={toggleSelect}
                      toggleMat={toggleMat}
                      setDeleteMatId={setDeleteMatId}
                      handleUnmerge={handleUnmerge}
                      setWizardEditId={setWizardEditId}
                      setWizardOpen={setWizardOpen}
                      onConfirmMoved={id => confirmMoved([id])}
                    />
                  )}
                </div>
              );
            })}
            {/* Add Group button */}
            <div className="px-3 py-2 border-b border-border/30">
              {addingGroup ? (
                <div className="flex items-center gap-1.5">
                  <input
                    value={newGroupName}
                    onChange={e => setNewGroupName(e.target.value)}
                    placeholder="Group name..."
                    className="flex-1 text-xs bg-muted/50 border border-border/50 rounded px-2 py-1 outline-none"
                    autoFocus
                    onKeyDown={e => {
                      if (e.key === 'Enter' && newGroupName.trim()) {
                        const name = newGroupName.trim();
                        if (!allGroups.includes(name)) {
                          onChange({ customMaterialGroups: [...(state.customMaterialGroups || []), name] });
                        }
                        setNewGroupName('');
                        setAddingGroup(false);
                      }
                      if (e.key === 'Escape') { setAddingGroup(false); setNewGroupName(''); }
                    }}
                  />
                  <button onClick={() => {
                    const name = newGroupName.trim();
                    if (name && !allGroups.includes(name)) {
                      onChange({ customMaterialGroups: [...(state.customMaterialGroups || []), name] });
                    }
                    setNewGroupName('');
                    setAddingGroup(false);
                  }} className="text-primary hover:text-primary/80 p-1" aria-label="Save group"><Check className="w-3.5 h-3.5" /></button>
                  <button onClick={() => { setAddingGroup(false); setNewGroupName(''); }} aria-label="Cancel" className="text-muted-foreground hover:text-foreground p-1"><X className="w-3.5 h-3.5" /></button>
                </div>
              ) : (
                <button onClick={() => setAddingGroup(true)} className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors">
                  <Plus className="w-3.5 h-3.5" /> Add Material Group
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Floating Action Bar (Gmail-style) ── */}
      {selectMode && selected.length > 0 && (
        <div className="shrink-0 border-t border-border bg-card/95 backdrop-blur px-3 py-2 flex items-center gap-1.5 shadow-lg animate-in slide-in-from-bottom-2 duration-200">
          <span className="text-[10px] font-bold text-primary bg-primary/10 rounded-full px-2 py-0.5 shrink-0">
            {selected.length} selected
          </span>
          <div className="flex-1" />
          {/* Move to Group */}
          <Popover open={moveToGroupOpen} onOpenChange={setMoveToGroupOpen}>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="text-[10px] h-7 gap-1 px-2">
                <FolderInput className="w-3 h-3" /> Move
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[240px] p-0" align="end" side="top">
              <MoveToGroupPanel
                allGroups={allGroups}
                groupedMats={grouped}
                customMaterialGroups={state.customMaterialGroups}
                onMove={(targetGroup) => {
                  const updated = mats.map(m => selected.includes(m.id) ? { ...m, group: targetGroup } : m);
                  onChange({ materials: updated });
                  toast.success(`Moved ${selected.length} material${selected.length !== 1 ? 's' : ''} to ${targetGroup}`);
                  setSelected([]);
                  setSelectMode(false);
                  setMoveToGroupOpen(false);
                }}
                onCreateGroup={(name) => {
                  if (!allGroups.includes(name)) {
                    onChange({ customMaterialGroups: [...(state.customMaterialGroups || []), name] });
                  }
                  const updated = mats.map(m => selected.includes(m.id) ? { ...m, group: name } : m);
                  onChange({ materials: updated, customMaterialGroups: [...(state.customMaterialGroups || []).filter(g => g !== name), name] });
                  toast.success(`Moved ${selected.length} material${selected.length !== 1 ? 's' : ''} to new group "${name}"`);
                  setSelected([]);
                  setSelectMode(false);
                  setMoveToGroupOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
          {/* Merge */}
          <Button size="sm" variant="outline" className="text-[10px] h-7 gap-1 px-2"
            disabled={selected.length < 2}
            onClick={() => { setMergeParentName(''); setMergeDialogOpen(true); }}>
            <Layers className="w-3 h-3" /> Merge
          </Button>
          {/* Delete */}
          <Button size="sm" variant="outline" className="text-[10px] h-7 gap-1 px-2 text-destructive border-destructive/30 hover:bg-destructive/10"
            onClick={() => setBulkDeleteOpen(true)}>
            <Trash2 className="w-3 h-3" /> Delete
          </Button>
          {/* Change Unit */}
          <Popover open={changeUnitOpen} onOpenChange={setChangeUnitOpen}>
            <PopoverTrigger asChild>
              <Button size="sm" variant="outline" className="text-[10px] h-7 gap-1 px-2">
                <Tag className="w-3 h-3" /> Unit
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[160px] p-1" align="end" side="top">
              <div className="max-h-[200px] overflow-auto">
                {UNIT_OPTIONS.map(u => (
                  <button key={u} onClick={() => {
                    onChange({ materials: mats.map(m => selected.includes(m.id) ? { ...m, unit: u } : m) });
                    toast.success(`Changed unit to "${u}" for ${selected.length} material${selected.length !== 1 ? 's' : ''}`);
                    setSelected([]);
                    setSelectMode(false);
                    setChangeUnitOpen(false);
                  }} className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-muted/50 rounded transition-colors">
                    {u}
                  </button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          {/* Update Rates */}
          <Button size="sm" variant="outline" className="text-[10px] h-7 gap-1 px-2"
            onClick={() => {
              const selectedMats = mats.filter(m => selected.includes(m.id));
              const { categories: linkedCats, linked } = crossReferenceItems(state.categories, selectedMats, state.priceDatabase);
              onChange({ categories: linkedCats });
              toast.success(linked > 0 ? `Updated rates on ${linked} BOQ item${linked !== 1 ? 's' : ''}` : 'All BOQ items already up to date');
              setSelected([]);
              setSelectMode(false);
            }}>
            <Zap className="w-3 h-3" /> Rates
          </Button>
        </div>
      )}

      {/* ── Bulk Delete Dialog ── */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selected.length} Material{selected.length !== 1 ? 's' : ''}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will move {selected.length} material{selected.length !== 1 ? 's' : ''} and their price entries to the recycle bin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              const toDelete = new Set(selected);
              const matsToDelete = mats.filter(m => toDelete.has(m.id));
              const idsToRemove = new Set(matsToDelete.flatMap(m => m.priceEntryIds));
              const entriesToRecycle = state.priceDatabase.filter(p => idsToRemove.has(p.id));
              onChange({
                priceDatabase: state.priceDatabase.filter(p => !idsToRemove.has(p.id)),
                materials: mats.filter(m => !toDelete.has(m.id)),
                recycleBin: [...(state.recycleBin || []), ...entriesToRecycle],
                materialRecycleBin: [...(state.materialRecycleBin || []), ...matsToDelete],
              });
              toast.success(`Moved ${selected.length} material${selected.length !== 1 ? 's' : ''} to recycle bin`);
              setSelected([]);
              setSelectMode(false);
              setBulkDeleteOpen(false);
            }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Category Mapping Rules Panel ── */}
      <Sheet open={rulesOpen} onOpenChange={setRulesOpen}>
        <SheetContent side="right" className="w-[360px] sm:w-[420px] p-0 flex flex-col">
          <RulesSettingsPanel
            rules={state.categoryMappingRules || []}
            allGroups={allGroups}
            onChange={(rules) => onChange({ categoryMappingRules: rules })}
            onClose={() => setRulesOpen(false)}
          />
        </SheetContent>
      </Sheet>

      {/* Material Editor Popup — portal to left of price panel (desktop only) */}
      {selectedMat && !isMobile && (
        <MaterialEditorPopup
          material={selectedMat}
          priceDatabase={state.priceDatabase}
          onUpdate={(updates) => updateMat(selectedMat.id, updates)}
          onDelete={() => setDeleteMatId(selectedMat.id)}
          onClose={() => setSelectedMatId(null)}
          allGroups={allGroups}
          onAddPriceEntry={addPriceEntry}
          supplierQuotes={state.supplierQuotes || []}
          onUnmerge={selectedChildren.length > 0 ? () => handleUnmerge(selectedMat.id) : undefined}
          childMaterials={selectedChildren}
        />
      )}

      {/* Mobile: sheet dialog */}
      {selectedMat && isMobile && (
        <MobileEditDialog open={true} onOpenChange={(open) => { if (!open) setSelectedMatId(null); }} title={selectedMat.name} sheet>
          <MaterialEditorContent
            material={selectedMat}
            priceDatabase={state.priceDatabase}
            onUpdate={(updates) => updateMat(selectedMat.id, updates)}
            allGroups={allGroups}
            onAddPriceEntry={addPriceEntry}
            supplierQuotes={state.supplierQuotes || []}
            onUnmerge={selectedChildren.length > 0 ? () => handleUnmerge(selectedMat.id) : undefined}
            childMaterials={selectedChildren}
          />
        </MobileEditDialog>
      )}

      <AlertDialog open={!!deleteMatId} onOpenChange={() => setDeleteMatId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Material?</AlertDialogTitle>
            <AlertDialogDescription>This will remove this material and all its price entries from the database.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteMat}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Merge Dialog */}
      <AlertDialog open={mergeDialogOpen} onOpenChange={setMergeDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" /> Merge Materials
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p className="mb-2">Create a parent material that groups {selected.length} materials together. Each child keeps its own sizes and prices.</p>
                <div className="mb-2">
                  <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Parent Material Name</label>
                  <Input
                    value={mergeParentName}
                    onChange={e => setMergeParentName(e.target.value)}
                    placeholder="e.g. Plywood Boards"
                    className="h-8 text-xs mt-1"
                    autoFocus
                  />
                </div>
                <div className="text-[10px] text-muted-foreground">Materials to merge:</div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {selected.map(id => {
                    const m = mats.find(x => x.id === id);
                    return m ? (
                      <span key={id} className="inline-flex items-center gap-0.5 bg-primary/10 text-primary text-[10px] rounded px-1.5 py-0.5">
                        <Package className="w-2.5 h-2.5" /> {m.name}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setMergeDialogOpen(false); setMergeParentName(''); }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleMerge} disabled={!mergeParentName.trim() || selected.length < 2}>
              Merge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Create Material Form (legacy) */}
      <Sheet open={creatingMaterial} onOpenChange={setCreatingMaterial}>
        <SheetContent side="right" className="w-[360px] sm:w-[420px] p-0 flex flex-col">
          <CreateMaterialForm
            state={state}
            onChange={onChange}
            onClose={() => setCreatingMaterial(false)}
          />
        </SheetContent>
      </Sheet>

      {/* Material Wizard (primary) */}
      <MaterialWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        state={state}
        onChange={onChange}
        editMaterialId={wizardEditId}
      />
    </div>
  );
}

/* ─────────── Supplier Reference Popup ─────────── */
type QuoteDetailKey = 'quotationNumber' | 'salesperson' | 'tinNumber' | 'supplierAddress' | 'supplierPhone' | 'supplierEmail' | 'date';
const QUOTE_DETAIL_FIELDS: { key: QuoteDetailKey; label: string; icon: JSX.Element }[] = [
  { key: 'quotationNumber', label: 'Quote #', icon: <Hash className="w-3 h-3" /> },
  { key: 'salesperson', label: 'Salesperson', icon: <User className="w-3 h-3" /> },
  { key: 'tinNumber', label: 'TIN', icon: <Hash className="w-3 h-3" /> },
  { key: 'supplierAddress', label: 'Address', icon: <MapPin className="w-3 h-3" /> },
  { key: 'supplierPhone', label: 'Phone', icon: <Phone className="w-3 h-3" /> },
  { key: 'supplierEmail', label: 'Email', icon: <Mail className="w-3 h-3" /> },
  { key: 'date', label: 'Date', icon: <Calendar className="w-3 h-3" /> },
];

/** Supplier details in one consistent layout. Editable inline when onSave is given. */
function QuoteDetailRows({ quote, onSave, compact }: {
  quote: SupplierQuote;
  onSave?: (key: QuoteDetailKey, value: string) => void;
  compact?: boolean;
}) {
  const [editing, setEditing] = useState<QuoteDetailKey | null>(null);
  const [draft, setDraft] = useState('');
  const commit = () => {
    if (editing && onSave && editing !== 'date') onSave(editing, draft);
    if (editing === 'date' && onSave && draft.trim()) onSave(editing, draft);
    setEditing(null);
  };
  return (
    <div className={compact ? 'space-y-1' : 'mb-2 bg-muted/20 rounded-md px-2.5 py-2 border border-border/20 space-y-1'}>
      {QUOTE_DETAIL_FIELDS.map(f => {
        const value = (quote[f.key] as string | undefined)?.trim();
        return (
          <div key={f.key} className="flex items-center gap-2 text-[10px] min-h-[20px]">
            <span className="text-muted-foreground shrink-0">{f.icon}</span>
            <span className={`text-muted-foreground shrink-0 ${compact ? 'w-16' : 'w-20'}`}>{f.label}</span>
            {editing === f.key ? (
              <Input autoFocus value={draft} onChange={e => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(null); }}
                type={f.key === 'date' ? 'date' : 'text'}
                className="h-6 text-[11px] px-1.5 flex-1" />
            ) : onSave ? (
              <button type="button" onClick={() => { setEditing(f.key); setDraft(value || ''); }}
                className="flex-1 min-w-0 text-left truncate rounded px-1 -mx-1 hover:bg-muted/40 group inline-flex items-center gap-1"
                title="Click to edit">
                <span className={value ? 'text-foreground truncate' : 'text-muted-foreground italic'}>{value || 'Not on quote'}</span>
                <Pencil className="w-2.5 h-2.5 text-muted-foreground opacity-0 group-hover:opacity-100 focus-within:opacity-100 shrink-0" />
              </button>
            ) : (
              <span className={value ? 'text-foreground truncate' : 'text-muted-foreground italic'}>{value || 'Not on quote'}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** One compact card layout for every quote's lines (new rawLines or older items). Display only. */
function Hl({ text, q }: { text: string; q: string }) {
  if (!q.trim()) return <>{text}</>;
  return <>{highlightParts(text, q).map((p, i) => p.hit ? <mark key={i} className="bg-primary/25 text-foreground rounded-sm px-px">{p.s}</mark> : <span key={i}>{p.s}</span>)}</>;
}

type QuoteRow = { lineNo?: string; stockCode?: string; description: string; size?: string; qty?: number; unit?: string; rate: number; amount?: number; priceEntryId: string };
function quoteRows(quote: SupplierQuote): QuoteRow[] {
  return quote.rawLines && quote.rawLines.length > 0
    ? quote.rawLines.map(r => ({ lineNo: r.lineNo, stockCode: r.stockCode, description: r.description, size: r.size, qty: r.qty, unit: r.unit, rate: r.rate, amount: r.amount, priceEntryId: r.priceEntryId }))
    : quote.items.map(i => ({ stockCode: i.stockCode, description: i.description, size: i.size, unit: i.unit, rate: i.rate, priceEntryId: i.id }));
}
const rowPrep = (r: QuoteRow) => prepare([r.description, r.size, r.stockCode, r.unit, r.lineNo].filter(Boolean).join(' '), [r.rate, r.amount ?? 0, r.qty ?? 0].filter(n => n));

function QuoteLineCards({ quote, priceDatabase, mats, query = '', showAll = true, onShowAll }: { quote: SupplierQuote; priceDatabase: PriceEntry[]; mats: Material[]; query?: string; showAll?: boolean; onShowAll?: () => void }) {
  const rows = quoteRows(quote);
  const hasTotals = rows.some(r => r.amount != null || r.qty != null);
  const total = rows.reduce((s, r) => s + (r.amount ?? (r.qty ?? 0) * r.rate), 0);
  const firstIdx = new Map<string, number>();
  rows.forEach((r, i) => { if (!firstIdx.has(r.priceEntryId)) firstIdx.set(r.priceEntryId, i); });
  const filtering = !!query.trim() && !showAll;
  const visible = rows.map((r, index) => ({ r, index })).filter(({ r }) => !filtering || scoreMatch(query, rowPrep(r)) > 0);
  return (
    <div className="space-y-1">
      {visible.map(({ r, index }) => {
        const inDb = priceDatabase.some(p => p.id === r.priceEntryId);
        const assigned = isPriceEntryAssigned(r.priceEntryId, mats);
        const isDup = firstIdx.get(r.priceEntryId) !== index;
        const meta = [r.size || '', r.unit || ''].filter(Boolean).join(' · ');
        return (
          <div key={`${quote.id}_${index}`} data-record-id={firstIdx.get(r.priceEntryId) === index ? r.priceEntryId : undefined} className={`flex items-start gap-2 rounded-md px-2.5 py-2 ${!inDb ? 'bg-destructive/5 border border-destructive/20' : !assigned ? 'bg-warning/10 border border-warning/20' : 'bg-muted/30'}`}>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-medium text-foreground truncate" title={r.description}><Hl text={r.description} q={query} /></div>
              <div className="flex items-center gap-1 flex-wrap mt-0.5">
                {meta && <span className="text-[10px] text-muted-foreground"><Hl text={meta} q={query} /></span>}
                {r.stockCode && query.trim() && <span className="text-[10px] text-muted-foreground">· <Hl text={r.stockCode} q={query} /></span>}
                {!inDb && <Badge variant="destructive" className="h-4 px-1 text-[9px]">removed</Badge>}
                {inDb && !assigned && <Badge variant="outline" className="h-4 px-1 text-[9px] border-warning/40 text-warning bg-warning/10">not linked</Badge>}
                {isDup && <Badge variant="outline" className="h-4 px-1 text-[9px]">duplicate</Badge>}
              </div>
            </div>
            <span className="text-sm text-primary font-mono font-semibold shrink-0">{CURRENCY_FORMAT(r.rate)}</span>
          </div>
        );
      })}
      {filtering && visible.length < rows.length && onShowAll && (
        <Button variant="ghost" size="sm" className="w-full h-7 text-[11px] text-muted-foreground" onClick={onShowAll}>
          Show all {rows.length} lines ({visible.length} matching)
        </Button>
      )}
      {hasTotals && (
        <div className="flex justify-between px-2.5 py-1.5 border-t border-border text-[11px] font-semibold">
          <span className="text-muted-foreground">{rows.length} lines</span>
          <span className="font-mono text-primary">{CURRENCY_FORMAT(total)}</span>
        </div>
      )}
    </div>
  );
}

function SupplierRefPopup({ material, priceDatabase, supplierQuotes }: {
  material: Material;
  priceDatabase: PriceEntry[];
  supplierQuotes: SupplierQuote[];
}) {
  const entries = material.priceEntryIds
    .map(id => priceDatabase.find(p => p.id === id))
    .filter(Boolean) as PriceEntry[];

  // Find unique quotes that contain these entries
  const linkedQuotes = useMemo(() => {
    const quoteMap = new Map<string, { quote: SupplierQuote; items: PriceEntry[] }>();
    for (const entry of entries) {
      for (const q of supplierQuotes) {
        if (q.items.some(qi => qi.id === entry.id)) {
          if (!quoteMap.has(q.id)) quoteMap.set(q.id, { quote: q, items: [] });
          quoteMap.get(q.id)!.items.push(entry);
          break;
        }
      }
    }
    // Also include entries matched by supplier+quoteRef for entries not directly in quote.items
    for (const entry of entries) {
      if (entry.supplierName && entry.supplierName !== 'Manual Entry') {
        const q = supplierQuotes.find(sq =>
          sq.supplierName === entry.supplierName &&
          (sq.quoteRef === entry.quoteRef || sq.quotationNumber === entry.quoteRef)
        );
        if (q && !quoteMap.has(q.id)) {
          quoteMap.set(q.id, { quote: q, items: [entry] });
        } else if (q && quoteMap.has(q.id)) {
          const existing = quoteMap.get(q.id)!;
          if (!existing.items.some(e => e.id === entry.id)) existing.items.push(entry);
        }
      }
    }
    return Array.from(quoteMap.values());
  }, [entries, supplierQuotes]);

  if (entries.length === 0) return null;

  if (linkedQuotes.length === 0 && entries.every(e => e.supplierName === 'Manual Entry' || !e.supplierName)) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="text-primary/70 hover:text-primary transition-colors p-0.5 shrink-0" title="Supplier reference" aria-label="View supplier reference">
          <Info className="w-3.5 h-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="end" side="bottom">
        <div className="px-3 py-2 border-b border-border bg-muted/30">
          <div className="text-[10px] font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Link2 className="w-3 h-3 text-primary" />
            Supplier References
          </div>
          <div className="text-[10px] text-muted-foreground mt-0.5">{material.name} — {entries.length} price{entries.length !== 1 ? 's' : ''} linked</div>
        </div>
        <div className="max-h-[350px] overflow-auto divide-y divide-border/30">
          {linkedQuotes.map(({ quote, items }) => (
            <div key={quote.id} className="px-3 py-2.5">
              <div className="text-xs font-semibold text-foreground mb-1.5">{quote.supplierName}</div>
              <div className="space-y-1">
                <QuoteDetailRows quote={quote} compact />
                {/* Items from this quote */}
                <div className="mt-1.5 pt-1.5 border-t border-border/30">
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Items</div>
                  {items.map(item => (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-[10px] py-0.5">
                      <span className="text-foreground truncate flex-1">{item.description}</span>
                      <span className="text-muted-foreground shrink-0">{item.size}</span>
                      <span className="text-primary font-mono font-semibold shrink-0">{CURRENCY_FORMAT(item.rate)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
          {/* Entries not matched to any quote */}
          {entries.filter(e => !linkedQuotes.some(lq => lq.items.some(i => i.id === e.id))).length > 0 && (
            <div className="px-3 py-2.5">
              <div className="text-xs font-semibold text-muted-foreground mb-1.5">Other Entries</div>
              {entries.filter(e => !linkedQuotes.some(lq => lq.items.some(i => i.id === e.id))).map(entry => (
                <div key={entry.id} className="flex items-center justify-between gap-2 text-[10px] py-0.5">
                  <span className="text-foreground truncate flex-1">{entry.description}</span>
                  <span className="text-muted-foreground shrink-0">{entry.supplierName || 'Manual'}</span>
                  <span className="text-primary font-mono font-semibold shrink-0">{CURRENCY_FORMAT(entry.rate)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ─────────── Create Material Form ─────────── */
function CreateMaterialForm({ state, onChange, onClose }: {
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('ea');
  const [group, setGroup] = useState('Other');
  const [sizes, setSizes] = useState<string[]>([]);
  const [newSize, setNewSize] = useState('');
  const [linkedEntryIds, setLinkedEntryIds] = useState<string[]>([]);
  const [priceSearch, setPriceSearch] = useState('');

  const allGroups = getAllMaterialGroups(state.customMaterialGroups);

  // Search price database
  const searchResults = useMemo(() => {
    if (!priceSearch || priceSearch.length < 2) return [];
    const s = priceSearch.toLowerCase();
    return state.priceDatabase.filter(p =>
      p.description.toLowerCase().includes(s) ||
      p.supplierName.toLowerCase().includes(s) ||
      p.quoteRef.toLowerCase().includes(s) ||
      (p.stockCode || '').toLowerCase().includes(s) ||
      p.size.toLowerCase().includes(s)
    ).slice(0, 20);
  }, [state.priceDatabase, priceSearch]);

  // Get linked entries
  const linkedEntries = linkedEntryIds
    .map(id => state.priceDatabase.find(p => p.id === id))
    .filter(Boolean) as PriceEntry[];

  // Find quote metadata for linked entries
  const linkedQuoteInfo = useMemo(() => {
    const info: { entry: PriceEntry; quote?: SupplierQuote }[] = [];
    for (const entry of linkedEntries) {
      const quote = state.supplierQuotes.find(q =>
        q.items.some(qi => qi.id === entry.id) ||
        (q.supplierName === entry.supplierName && (q.quoteRef === entry.quoteRef || q.quotationNumber === entry.quoteRef))
      );
      info.push({ entry, quote });
    }
    return info;
  }, [linkedEntries, state.supplierQuotes]);

  const addSize = () => {
    const s = newSize.trim();
    if (s && !sizes.includes(s)) {
      setSizes([...sizes, s]);
      setNewSize('');
    }
  };

  const toggleEntry = (entryId: string) => {
    setLinkedEntryIds(prev =>
      prev.includes(entryId) ? prev.filter(id => id !== entryId) : [...prev, entryId]
    );
  };

  const handleSave = () => {
    if (!name.trim()) return;

    const matId = `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newMat: Material = {
      id: matId,
      name: name.trim(),
      group: group || 'Other',
      unit: unit || 'ea',
      weight: 0,
      descriptionAliases: [{ id: `da_${Date.now()}`, label: name.trim(), useCount: 0 }],
      sizeAliases: sizes.map((s, i) => ({ id: `sa_${Date.now()}_${i}`, label: s, useCount: 0 })),
      priceEntryIds: linkedEntryIds,
      defaultSize: sizes[0] || '',
      defaultRate: linkedEntries.length > 0 ? linkedEntries[linkedEntries.length - 1].rate : 0,
    };

    onChange({
      materials: [...(state.materials || []), newMat],
    });
    toast.success(`Created "${name.trim()}" under ${group}`);
    onClose();
  };

  return (
    <>
      <SheetHeader className="px-4 py-3 border-b border-border shrink-0">
        <SheetTitle className="flex items-center gap-2 text-sm">
          <Plus className="w-4 h-4 text-primary" /> Create New Material
        </SheetTitle>
      </SheetHeader>

      <div className="flex-1 overflow-auto px-4 py-3 space-y-4">
        {/* Name */}
        <div>
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Material Name *</label>
          <Input value={name} onChange={e => { setName(e.target.value); if (e.target.value.trim()) setGroup(inferMaterialGroup(e.target.value.trim())); }} className="h-8 text-xs mt-0.5" placeholder="e.g. Formply" autoFocus />
        </div>

        {/* Unit */}
        <div>
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Unit</label>
          <select aria-label="Unit" value={unit} onChange={e => setUnit(e.target.value)}
            className="w-full h-8 text-xs mt-0.5 bg-muted/50 border border-border rounded-md px-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
        </div>

        {/* Category */}
        <div>
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Material Category</label>
          <select aria-label="Material category" value={group} onChange={e => setGroup(e.target.value)}
            className="w-full h-8 text-xs mt-0.5 bg-muted/50 border border-border rounded-md px-2 text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {allGroups.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
          <p className="text-[9px] text-muted-foreground mt-0.5">
            Auto-detected: <span className="text-primary font-medium">{name.trim() ? inferMaterialGroup(name.trim()) : 'Other'}</span>
          </p>
        </div>

        {/* Sizes */}
        <div>
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Sizes</label>
          {sizes.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1 mb-1">
              {sizes.map((s, i) => (
                <span key={i} className="inline-flex items-center gap-0.5 bg-success/10 text-success text-[10px] rounded-md px-1.5 py-0.5">
                  {s}
                  <button onClick={() => setSizes(sizes.filter((_, j) => j !== i))} className="hover:text-destructive">
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-1 mt-0.5">
            <Input value={newSize} onChange={e => setNewSize(e.target.value)} className="h-7 text-xs flex-1"
              placeholder="e.g. 1200×2400mm"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSize(); } }} />
            <Button aria-label="Add size" size="sm" variant="secondary" className="h-7 text-[10px] px-2" onClick={addSize} disabled={!newSize.trim()}>
              <Plus className="w-2.5 h-2.5" />
            </Button>
          </div>
        </div>

        {/* Link Price from Quotations */}
        <div>
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Link Price from Quotations</label>
          <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-7 mt-0.5">
            <Search className="w-3 h-3 text-muted-foreground shrink-0" />
            <input value={priceSearch} onChange={e => setPriceSearch(e.target.value)}
              placeholder="Search codes, suppliers, items..."
              className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" />
            {priceSearch && <button onClick={() => setPriceSearch('')} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>}
          </div>

          {/* Search results */}
          {priceSearch.length >= 2 && (
            <div className="mt-1 max-h-[180px] overflow-auto border border-border/50 rounded-md">
              {searchResults.length === 0 ? (
                <div className="text-center text-[10px] text-muted-foreground py-3">No matching items</div>
              ) : (
                searchResults.map(entry => {
                  const isLinked = linkedEntryIds.includes(entry.id);
                  const quote = state.supplierQuotes.find(q =>
                    q.items.some(qi => qi.id === entry.id) ||
                    (q.supplierName === entry.supplierName && (q.quoteRef === entry.quoteRef || q.quotationNumber === entry.quoteRef))
                  );
                  return (
                    <button key={entry.id} onClick={() => toggleEntry(entry.id)}
                      className={`w-full text-left px-2.5 py-1.5 flex items-center gap-2 text-xs border-b border-border/20 last:border-0 transition-colors ${isLinked ? 'bg-primary/10' : 'hover:bg-muted/30'}`}>
                      <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${isLinked ? 'bg-primary border-primary text-primary-foreground' : 'border-border'}`}>
                        {isLinked && <Check className="w-3 h-3" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-foreground truncate">{entry.description}</div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {entry.size} · {entry.unit} · {entry.supplierName}
                          {entry.stockCode && <span className="text-primary"> · {entry.stockCode}</span>}
                          {quote?.quotationNumber && <span className="text-primary"> · Q#{quote.quotationNumber}</span>}
                        </div>
                      </div>
                      <span className="text-primary font-mono font-semibold shrink-0">{CURRENCY_FORMAT(entry.rate)}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Linked entries summary */}
          {linkedEntries.length > 0 && (
            <div className="mt-2">
              <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Linked Prices ({linkedEntries.length})</div>
              <div className="space-y-1">
                {linkedQuoteInfo.map(({ entry, quote }) => (
                  <div key={entry.id} className="flex items-start gap-2 bg-primary/5 rounded-md px-2 py-1.5 border border-primary/20">
                    <Link2 className="w-3 h-3 text-primary mt-0.5 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] text-foreground truncate font-medium">{entry.description}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {entry.size} · {entry.unit} · <span className="text-primary font-mono">{CURRENCY_FORMAT(entry.rate)}</span>
                      </div>
                      {quote && (
                        <div className="text-[9px] text-primary mt-0.5">
                          {quote.supplierName}
                          {quote.quotationNumber && ` · Q#${quote.quotationNumber}`}
                          {quote.salesperson && ` · ${quote.salesperson}`}
                        </div>
                      )}
                    </div>
                    <button onClick={() => toggleEntry(entry.id)} className="text-destructive/70 hover:text-destructive shrink-0 p-0.5">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Save footer */}
      <div className="px-4 py-3 border-t border-border shrink-0 flex items-center justify-between">
        <Button size="sm" variant="ghost" className="text-xs h-8" onClick={onClose}>Cancel</Button>
        <Button size="sm" className="text-xs h-8 gap-1" onClick={handleSave} disabled={!name.trim()}>
          <Check className="w-3 h-3" /> Save Material
        </Button>
      </div>
    </>
  );
}

/* ─────────── Quotes View ─────────── */
function QuotesView({ state, onChange, onImport }: Props & { onImport: () => void }) {
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [deleteQuoteId, setDeleteQuoteId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'name' | 'date-new' | 'date-old' | 'items'>('date-new');

  const quotes = state.supplierQuotes || [];
  const mats = state.materials || [];

  const sortedQuotes = useMemo(() => {
    const sorted = [...quotes];
    switch (sortBy) {
      case 'name': sorted.sort((a, b) => a.supplierName.localeCompare(b.supplierName)); break;
      case 'date-new': sorted.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()); break;
      case 'date-old': sorted.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()); break;
      case 'items': sorted.sort((a, b) => b.items.length - a.items.length); break;
    }
    return sorted;
  }, [quotes, sortBy]);

  const [search, setSearch] = useState('');
  const [showAllIds, setShowAllIds] = useState<string[]>([]);
  const [limit, setLimit] = useState(20);
  useEffect(() => { setShowAllIds([]); setLimit(20); }, [search]);

  // Score every quote: its header (supplier, ref, date) and each line. Best line wins.
  const lineHits = useMemo(() => {
    const m = new Map<string, { score: number; lines: number; headerOnly: boolean }>();
    if (!search.trim()) return m;
    const now = Date.now();
    for (const q of quotes) {
      const header = prepare([q.supplierName, q.quoteRef, q.quotationNumber, q.salesperson, q.date, new Date(q.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })].filter(Boolean).join(' '));
      const hScore = scoreMatch(search, header);
      let best = 0, lines = 0;
      for (const r of quoteRows(q)) { const s = scoreMatch(search, rowPrep(r)); if (s > 0) { lines++; best = Math.max(best, s); } }
      // Also allow "supplier + item" style searches across header and line together
      if (!best && !hScore) {
        for (const r of quoteRows(q)) {
          const s = scoreMatch(search, prepare(header.text + ' ' + rowPrep(r).text, rowPrep(r).nums));
          if (s > 0) { lines++; best = Math.max(best, s - 5); }
        }
      }
      const top = Math.max(best, hScore);
      if (top <= 0) continue;
      const ageDays = (now - new Date(q.date).getTime()) / 86400000;
      const recency = isFinite(ageDays) ? Math.max(0, 8 - ageDays / 45) : 0;
      m.set(q.id, { score: top + recency, lines, headerOnly: lines === 0 });
    }
    return m;
  }, [quotes, search]); // eslint-disable-line react-hooks/exhaustive-deps

  const shownQuotes = useMemo(() => {
    if (!search.trim()) return sortedQuotes;
    return sortedQuotes.filter(q => lineHits.has(q.id)).sort((a, b) => lineHits.get(b.id)!.score - lineHits.get(a.id)!.score);
  }, [sortedQuotes, lineHits, search]);
  const totalLineHits = useMemo(() => [...lineHits.values()].reduce((s, h) => s + h.lines, 0), [lineHits]);

  useFocusRecord(['quote'], d => setExpandedIds(prev => prev.includes(d.id) ? prev : [...prev, d.id]));
  // Ctrl+K picked a single quote line: clear filters, open its quote, show every line, then flash the line
  useFocusRecord(['quoteLine'], d => {
    const qid = d.parentId || quotes.find(q => q.items.some(i => i.id === d.id))?.id;
    if (!qid) return;
    setSearch('');
    setExpandedIds(prev => prev.includes(qid) ? prev : [...prev, qid]);
    setShowAllIds(prev => [...prev, qid]);
    flashWhenReady(d.id);
  });

  const toggleQuote = (id: string) => {
    setExpandedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleDeleteQuote = () => {
    if (!deleteQuoteId) return;
    const quote = quotes.find(q => q.id === deleteQuoteId);
    if (!quote) return;
    const itemIds = quoteOnlyEntryIds(quote, quotes);
    const entriesToRecycle = state.priceDatabase.filter(p => itemIds.has(p.id));
    onChange({
      supplierQuotes: quotes.filter(q => q.id !== deleteQuoteId),
      priceDatabase: state.priceDatabase.filter(p => !itemIds.has(p.id)),
      recycleBin: [...(state.recycleBin || []), ...entriesToRecycle],
    });
    toast.success(`Moved ${entriesToRecycle.length} item${entriesToRecycle.length !== 1 ? 's' : ''} to recycle bin`);
    setDeleteQuoteId(null);
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch { return dateStr; }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2 border-b border-border shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-foreground">Imported Quotes</h3>
            <p className="text-[10px] text-muted-foreground">
              {quotes.length} quote{quotes.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5">
              <ArrowUpDown className="w-3 h-3 text-muted-foreground" />
              <select aria-label="Sort quotes" value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}
                className="bg-muted/50 border border-border/50 rounded text-[10px] px-1.5 h-6 outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground cursor-pointer">
                <option value="date-new">Newest</option>
                <option value="date-old">Oldest</option>
                <option value="name">Supplier A→Z</option>
                <option value="items">Most Items</option>
              </select>
            </div>
            <Button size="sm" variant="default" className="text-xs h-7 gap-1" onClick={onImport}>
              <Plus className="w-3 h-3" /> Import
            </Button>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-1.5 bg-muted/50 border border-border/50 rounded-md px-2 h-7">
          <Search className="w-3 h-3 text-muted-foreground shrink-0" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search suppliers, refs, dates, items, sizes, codes, amounts…"
            aria-label="Search quotes" className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground min-w-0" />
          {search && <button onClick={() => setSearch('')} aria-label="Clear search" className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>}
        </div>
        {search.trim() && (
          <p className="text-[10px] text-muted-foreground mt-1">
            {shownQuotes.length} quote{shownQuotes.length !== 1 ? 's' : ''} · {totalLineHits} matching line{totalLineHits !== 1 ? 's' : ''}
          </p>
        )}
      </div>

      <div className="flex-1 overflow-auto">
        {quotes.length === 0 ? (
          <div className="text-center text-muted-foreground text-xs py-12">
            No quotes imported yet.
          </div>
        ) : shownQuotes.length === 0 ? (
          <div className="text-center text-muted-foreground text-xs py-12 px-4">
            No quotes match “{search}”.
            <div><Button variant="link" size="sm" className="text-xs h-6" onClick={() => setSearch('')}>Clear search</Button></div>
          </div>
        ) : (
          <div>
            {shownQuotes.slice(0, search.trim() ? limit : undefined).map(quote => {
              const isExpanded = expandedIds.includes(quote.id) || (!!search.trim() && !!lineHits.get(quote.id)?.lines);
              const itemCount = quote.items.length;
              return (
                <div key={quote.id} data-record-id={quote.id} className="border-b border-border">
                  <button onClick={() => toggleQuote(quote.id)}
                    className="w-full px-3 py-2.5 flex items-center gap-2 hover:bg-muted/20 transition-colors">
                    {isExpanded
                      ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                    <FileText className="w-4 h-4 text-primary shrink-0" />
                    <div className="flex-1 text-left min-w-0">
                      <div className="text-xs font-semibold text-foreground"><Hl text={quote.supplierName} q={search} /></div>
                      <div className="text-[10px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                        {quote.quoteRef && <span><Hl text={quote.quoteRef} q={search} /></span>}
                        {quote.quoteRef && <span>·</span>}
                        <span className="inline-flex items-center gap-0.5">
                          <Calendar className="w-2.5 h-2.5" /> {formatDate(quote.date)}
                        </span>
                        <span>·</span>
                        <span>{itemCount} item{itemCount !== 1 ? 's' : ''}</span>
                      </div>
                    </div>
                    <button onClick={e => { e.stopPropagation(); setDeleteQuoteId(quote.id); }}
                      className="text-destructive/70 hover:text-destructive shrink-0 p-1" title="Delete quote" aria-label="Delete quote">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </button>

                  {isExpanded && (
                    <div className="bg-muted/5 border-t border-border/30 px-3 py-2">
                      {/* Quote metadata — same fields, same order for every supplier */}
                      <QuoteDetailRows quote={quote} onSave={(key, value) => onChange({
                        supplierQuotes: state.supplierQuotes.map(q => q.id === quote.id ? { ...q, [key]: value.trim() || undefined } : q),
                      })} />
                      <QuoteLineCards quote={quote} priceDatabase={state.priceDatabase} mats={mats}
                        query={search} showAll={!search.trim() || showAllIds.includes(quote.id) || !!lineHits.get(quote.id)?.headerOnly}
                        onShowAll={() => setShowAllIds(p => [...p, quote.id])} />
                    </div>
                  )}
                </div>
              );
            })}
            {search.trim() && shownQuotes.length > limit && (
              <div className="p-2">
                <Button variant="outline" size="sm" className="w-full h-7 text-xs" onClick={() => setLimit(l => l + 20)}>
                  See more ({shownQuotes.length - limit} more quote{shownQuotes.length - limit !== 1 ? 's' : ''})
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={!!deleteQuoteId} onOpenChange={() => setDeleteQuoteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Quote?</AlertDialogTitle>
            <AlertDialogDescription>This will remove this quote and all its price entries from the database.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteQuote}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─────────── Attention View (consolidated cleanup workspace) ─────────── */
function AttentionView({ state, onChange, onChangeWithRebuild }: Props & { onChangeWithRebuild: (p: Partial<AppState>) => void }) {
  const [openSections, setOpenSections] = useState<string[]>(['unlinked', 'incomplete', 'similar', 'recyclebin']);
  const [scanning, setScanning] = useState(false);
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);
  const [mergeParentName, setMergeParentName] = useState('');
  const [confirmEmptyBin, setConfirmEmptyBin] = useState(false);

  const mats = state.materials || [];
  const dbIds = useMemo(() => new Set(state.priceDatabase.map(p => p.id)), [state.priceDatabase]);

  // Unlinked BOQ items
  const unlinkedGroups = useMemo(() => {
    const result: { category: Category; items: EstimateItem[] }[] = [];
    for (const cat of state.categories) {
      const unlinked = cat.items.filter(it => it.unlinked === true);
      if (unlinked.length > 0) result.push({ category: cat, items: unlinked });
    }
    return result;
  }, [state.categories]);
  const totalUnlinked = unlinkedGroups.reduce((sum, g) => sum + g.items.length, 0);

  // Incomplete materials (no valid price entries)
  const incompleteMats = useMemo(() => {
    return mats.filter(m => (m.priceEntryIds || []).filter(id => dbIds.has(id)).length === 0);
  }, [mats, dbIds]);

  // Unmatched price entries
  const unmatchedEntries = useMemo(() => {
    return state.priceDatabase.filter(p => !isPriceEntryAssigned(p.id, mats));
  }, [state.priceDatabase, mats]);

  // Similar materials
  const similarGroups = useMemo(() => findSimilarMaterials(mats), [mats]);

  // Recycle bin
  const recycleBinMats = state.materialRecycleBin || [];
  const recycleBinEntries = state.recycleBin || [];
  const recycleBinCount = recycleBinMats.length + recycleBinEntries.length;

  const totalIssues = totalUnlinked + incompleteMats.length + unmatchedEntries.length + similarGroups.length + recycleBinCount;

  const toggle = (section: string) => {
    setOpenSections(prev => prev.includes(section) ? prev.filter(s => s !== section) : [...prev, section]);
  };

  // Unlinked handlers
  const handleRescan = () => {
    setScanning(true);
    const { categories } = crossReferenceItems(state.categories, mats, state.priceDatabase);
    onChange({ categories });
    setTimeout(() => setScanning(false), 300);
  };

  const handleLinkItem = (itemId: string, updates: { materialId: string; rate: number; unlinked: boolean; rateSource: { priceEntryId: string; supplierName: string; quoteRef: string } }) => {
    const newCats = state.categories.map(cat => ({
      ...cat,
      items: cat.items.map(it => {
        if (it.id !== itemId) return it;
        const ov = { ...it.overrides };
        ov.rate = updates.rate;
        ov.materialId = updates.materialId;
        ov.rateSource = updates.rateSource;
        return { ...it, ...updates, overrides: ov };
      }),
    }));
    onChange({ categories: newCats });
  };

  const handleCreateAndLink = (itemId: string, name: string) => {
    const newMat: Material = {
      id: `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      group: inferMaterialGroup(name),
      unit: 'ea',
      weight: 0,
      descriptionAliases: [{ id: `da_${Date.now()}`, label: name, useCount: 1 }],
      sizeAliases: [],
      priceEntryIds: [],
      defaultSize: '',
      defaultRate: 0,
    };
    const updatedCats = state.categories.map(cat => ({
      ...cat,
      items: cat.items.map(it => it.id === itemId
        ? { ...it, materialId: newMat.id, unlinked: false, overrides: { ...it.overrides, materialId: newMat.id } }
        : it),
    }));
    onChange({ materials: [...mats, newMat], categories: updatedCats });
  };

  // Merge handler for similar materials
  const handleMergeSimilar = (group: Material[]) => {
    setSelectedForMerge(group.map(m => m.id));
    setMergeParentName(group[0]?.name || '');
    setMergeDialogOpen(true);
  };

  const handleMerge = () => {
    if (selectedForMerge.length < 2 || !mergeParentName.trim()) return;
    const parentId = `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const childMats = mats.filter(m => selectedForMerge.includes(m.id));
    const group = childMats[0]?.group || 'Other';
    const unit = childMats[0]?.unit || 'ea';
    const allPriceIds = childMats.flatMap(m => m.priceEntryIds);
    const allDescAliases = childMats.flatMap(m => m.descriptionAliases);
    const allSizeAliases = childMats.flatMap(m => m.sizeAliases);

    const parentMat: Material = {
      id: parentId, name: mergeParentName.trim(), group, unit, weight: 0,
      descriptionAliases: [
        { id: `da_${Date.now()}`, label: mergeParentName.trim(), useCount: 0 },
        ...allDescAliases.filter(a => a.label.toLowerCase() !== mergeParentName.trim().toLowerCase()),
      ],
      sizeAliases: allSizeAliases, priceEntryIds: allPriceIds,
      defaultSize: childMats[0]?.defaultSize || '', defaultRate: childMats[0]?.defaultRate || 0,
      childMaterialIds: selectedForMerge,
    };
    const updatedMats = mats.map(m => selectedForMerge.includes(m.id) ? { ...m, parentMaterialId: parentId } : m);
    onChange({ materials: [parentMat, ...updatedMats] });
    setSelectedForMerge([]);
    setMergeDialogOpen(false);
    setMergeParentName('');
    toast.success(`Merged ${selectedForMerge.length} materials under "${mergeParentName.trim()}"`);
  };

  const SectionHeader = ({ id, icon, title, count, color }: { id: string; icon: React.ReactNode; title: string; count: number; color: string }) => (
    <button onClick={() => toggle(id)}
      className={`w-full flex items-center gap-2 px-3 py-2.5 hover:bg-muted/20 transition-colors border-b border-border/40 ${count === 0 ? 'opacity-50' : ''}`}>
      {openSections.includes(id)
        ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
      <span className={`shrink-0 ${color}`}>{icon}</span>
      <span className="text-xs font-semibold text-foreground flex-1 text-left">{title}</span>
      {count > 0 ? (
        <Badge variant="secondary" className={`text-[9px] px-1.5 py-0 h-4 ${color.includes('warning') ? 'bg-warning/15 text-warning' : color.includes('destructive') ? 'bg-destructive/15 text-destructive' : 'bg-primary/15 text-primary'}`}>
          {count}
        </Badge>
      ) : (
        <span className="text-[10px] text-muted-foreground">✓ Clear</span>
      )}
    </button>
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Summary header */}
      <div className="px-3 py-2 border-b border-border shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-foreground">Needs Attention</h3>
            <p className="text-[10px] text-muted-foreground">
              {totalIssues === 0 ? 'Everything looks good — your price database is complete.' : `${totalIssues} item${totalIssues !== 1 ? 's' : ''} need${totalIssues === 1 ? 's' : ''} your attention`}
            </p>
          </div>
          <Button size="sm" variant="default" className="text-xs h-7 gap-1" onClick={handleRescan} disabled={scanning}>
            <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} /> Re-scan
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        {totalIssues === 0 ? (
          <div className="text-center py-16">
            <Check className="w-10 h-10 text-success/40 mx-auto mb-3" />
            <div className="text-sm font-medium text-foreground">All clear!</div>
            <p className="text-xs text-muted-foreground mt-1">Your materials, prices, and BOQ links are all in order.</p>
          </div>
        ) : (
          <div>
            {/* ── 1. Unlinked BOQ Items ── */}
            <SectionHeader id="unlinked" icon={<Unlink className="w-4 h-4" />} title="Unlinked BOQ Items" count={totalUnlinked} color="text-warning" />
            {openSections.includes('unlinked') && totalUnlinked > 0 && (
              <div className="bg-warning/5">
                {unlinkedGroups.map(({ category, items }) => {
                  const catIndex = state.categories.findIndex(c => c.id === category.id);
                  const color = CHART_COLORS[catIndex % CHART_COLORS.length];
                  return (
                    <div key={category.id}>
                      <div className="px-3 py-1.5 flex items-center gap-1.5 rounded-sm" style={{ backgroundColor: color, color: '#000' }}>
                        <AlertTriangle className="w-3 h-3 shrink-0" style={{ color: '#000' }} />
                        <span className="text-[10px] font-semibold">{category.label}</span>
                        <span className="text-[9px] opacity-70">({items.length})</span>
                      </div>
                      {items.map(item => (
                        <div key={item.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted/10 transition-colors border-b border-border/20" style={{ borderLeft: '3px solid ' + color }}>
                          <UnlinkedQuickLink
                            item={item}
                            materials={mats}
                            priceDatabase={state.priceDatabase}
                            onLink={(updates) => handleLinkItem(item.id, updates as Parameters<typeof handleLinkItem>[1])}
                            onCreateAndLink={(name) => handleCreateAndLink(item.id, name)}
                            customMaterialGroups={state.customMaterialGroups}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-[11px] text-foreground truncate font-medium">{item.overrides?.description || item.description}</div>
                            <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                              <span>{item.overrides?.size || item.size || '—'}</span>
                              <span>·</span>
                              <span>Qty {item.qty}</span>
                              <span>·</span>
                              <span>{item.unit}</span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[11px] font-mono text-primary font-semibold">{CURRENCY_FORMAT(item.rate)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── 2. Incomplete Materials ── */}
            <SectionHeader id="incomplete" icon={<AlertCircle className="w-4 h-4" />} title={`Incomplete Materials${unmatchedEntries.length > 0 ? ` + ${unmatchedEntries.length} Unmatched Prices` : ''}`} count={incompleteMats.length + unmatchedEntries.length} color="text-warning" />
            {openSections.includes('incomplete') && (incompleteMats.length > 0 || unmatchedEntries.length > 0) && (
              <div className="bg-warning/5">
                {incompleteMats.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 flex items-center justify-between">
                      <span className="text-[10px] text-warning font-semibold">Materials with no valid price entries</span>
                      <Button size="sm" variant="outline" className="text-[10px] h-6 px-2 gap-1 border-warning/30 text-warning hover:bg-warning/10"
                        onClick={() => {
                          onChange({ materials: mats.filter(m => !incompleteMats.includes(m)) });
                          toast.success(`Removed ${incompleteMats.length} incomplete material${incompleteMats.length !== 1 ? 's' : ''}`);
                        }}>
                        <Trash2 className="w-3 h-3" /> Remove All
                      </Button>
                    </div>
                    {incompleteMats.map(mat => (
                      <div key={mat.id} className="flex items-center gap-2 px-3 py-1.5 border-b border-border/20 hover:bg-muted/10">
                        <Package className="w-3.5 h-3.5 text-warning shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-foreground font-medium truncate">{mat.name}</div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {mat.group || 'Other'} · {mat.unit}
                            {mat.descriptionAliases.length > 0 && ` · ${mat.descriptionAliases.length} alias${mat.descriptionAliases.length !== 1 ? 'es' : ''}`}
                          </div>
                        </div>
                        <button onClick={() => {
                          onChange({ materials: mats.filter(m => m.id !== mat.id) });
                          toast.success(`Removed "${mat.name}"`);
                        }} className="text-destructive/70 hover:text-destructive shrink-0 p-1" title="Delete" aria-label="Delete">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {unmatchedEntries.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5">
                      <span className="text-[10px] text-warning font-semibold">Price entries not assigned to any material</span>
                    </div>
                    {unmatchedEntries.map(entry => (
                      <div key={entry.id} className="flex items-center gap-2 px-3 py-1.5 border-b border-border/20 hover:bg-muted/10">
                        <AlertCircle className="w-3 h-3 text-warning shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-foreground truncate">{entry.description}</div>
                          <div className="text-[10px] text-muted-foreground truncate">{entry.size} · {entry.unit} · {entry.supplierName}</div>
                        </div>
                        <span className="text-primary font-mono font-semibold text-xs shrink-0">{CURRENCY_FORMAT(entry.rate)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── 3. Similar Materials ── */}
            <SectionHeader id="similar" icon={<Layers className="w-4 h-4" />} title="Similar Materials" count={similarGroups.length} color="text-primary" />
            {openSections.includes('similar') && similarGroups.length > 0 && (
              <div className="bg-primary/5 px-3 py-2 space-y-1.5">
                <p className="text-[10px] text-primary mb-1">These materials have similar names and could be merged.</p>
                {similarGroups.map((group, gi) => (
                  <div key={gi} className="bg-background rounded-md border border-primary/15 px-2.5 py-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] text-muted-foreground">{group.length} similar materials</span>
                      <button onClick={() => handleMergeSimilar(group)}
                        className="text-[10px] font-medium text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/15 rounded px-2 py-0.5 flex items-center gap-1 transition-colors">
                        <Layers className="w-2.5 h-2.5" /> Merge
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {group.map(m => (
                        <span key={m.id} className="inline-flex items-center gap-1 bg-muted/50 border border-border/50 rounded px-1.5 py-0.5 text-[10px] text-foreground">
                          <Package className="w-2.5 h-2.5 text-primary" />
                          {m.name}
                          {m.autoCreated && <span className="text-[8px] text-muted-foreground italic">auto</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ── 4. Recycle Bin ── */}
            <SectionHeader id="recyclebin" icon={<Archive className="w-4 h-4" />} title="Recycle Bin" count={recycleBinCount} color="text-destructive" />
            {openSections.includes('recyclebin') && recycleBinCount > 0 && (
              <div>
                {/* Deleted Materials */}
                {recycleBinMats.length > 0 && (
                  <>
                    <div className="px-3 py-1 bg-muted/30 border-b border-border/30">
                      <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wider">Deleted Materials</span>
                    </div>
                    {recycleBinMats.map(mat => (
                      <div key={mat.id} className="flex items-center gap-2 px-3 py-1.5 border-b border-border/20 hover:bg-muted/10">
                        <Package className="w-3.5 h-3.5 text-primary shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-foreground font-medium truncate">{mat.name}</div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {mat.group || 'Other'} · {mat.unit} · {mat.priceEntryIds.length} price{mat.priceEntryIds.length !== 1 ? 's' : ''}
                          </div>
                        </div>
                        <button onClick={() => {
                          const entryIds = new Set(mat.priceEntryIds);
                          const entriesToRestore = recycleBinEntries.filter(p => entryIds.has(p.id));
                          onChangeWithRebuild({
                            materialRecycleBin: recycleBinMats.filter(m => m.id !== mat.id),
                            recycleBin: recycleBinEntries.filter(p => !entryIds.has(p.id)),
                            priceDatabase: [...state.priceDatabase, ...entriesToRestore],
                            materials: [...mats, mat],
                          });
                          toast.success(`Restored "${mat.name}"`);
                        }} className="text-primary hover:text-primary/80 p-1 shrink-0" title="Restore" aria-label="Restore">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => {
                          const entryIds = new Set(mat.priceEntryIds);
                          onChangeWithRebuild({
                            materialRecycleBin: recycleBinMats.filter(m => m.id !== mat.id),
                            recycleBin: recycleBinEntries.filter(p => !entryIds.has(p.id)),
                          });
                        }} className="text-destructive/70 hover:text-destructive p-1 shrink-0" title="Delete forever" aria-label="Delete forever">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </>
                )}

                {/* Deleted Price Entries */}
                {recycleBinEntries.length > 0 && (
                  <>
                    {recycleBinMats.length > 0 && (
                      <div className="px-3 py-1 bg-muted/30 border-b border-border/30">
                        <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wider">Deleted Price Entries</span>
                      </div>
                    )}
                    {recycleBinEntries.map(entry => (
                      <div key={entry.id} className="flex items-center gap-2 px-3 py-1.5 border-b border-border/20 hover:bg-muted/10">
                        <div className="flex-1 min-w-0">
                          <div className="text-xs text-foreground truncate">{entry.description}</div>
                          <div className="text-[10px] text-muted-foreground truncate">{entry.size} · {entry.unit} · {entry.supplierName}</div>
                        </div>
                        <span className="text-xs text-primary font-mono font-semibold shrink-0">{CURRENCY_FORMAT(entry.rate)}</span>
                        <button onClick={() => {
                          onChangeWithRebuild({
                            recycleBin: recycleBinEntries.filter(p => p.id !== entry.id),
                            priceDatabase: [...state.priceDatabase, entry],
                          });
                          toast.success('Restored to price database');
                        }} className="text-primary hover:text-primary/80 p-1 shrink-0" title="Restore" aria-label="Restore">
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => {
                          onChangeWithRebuild({ recycleBin: recycleBinEntries.filter(p => p.id !== entry.id) });
                        }} className="text-destructive/70 hover:text-destructive p-1 shrink-0" title="Delete forever" aria-label="Delete forever">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </>
                )}

                {/* Bin actions */}
                <div className="px-3 py-2 flex gap-2 border-b border-border/30">
                  <Button size="sm" variant="outline" className="flex-1 text-xs h-7 gap-1" onClick={() => {
                    onChangeWithRebuild({
                      priceDatabase: [...state.priceDatabase, ...recycleBinEntries],
                      materials: [...mats, ...recycleBinMats],
                      recycleBin: [],
                      materialRecycleBin: [],
                    });
                    toast.success('Restored all items');
                  }}>
                    <RotateCcw className="w-3 h-3" /> Restore All
                  </Button>
                  <Button size="sm" variant="destructive" className="flex-1 text-xs h-7 gap-1" onClick={() => setConfirmEmptyBin(true)}>
                    <Trash2 className="w-3 h-3" /> Empty Bin
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Merge Dialog */}
      <AlertDialog open={mergeDialogOpen} onOpenChange={setMergeDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" /> Merge Materials
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p className="mb-2">Create a parent material that groups {selectedForMerge.length} materials together.</p>
                <div className="mb-2">
                  <label className="text-[10px] text-muted-foreground uppercase tracking-wide">Parent Material Name</label>
                  <Input value={mergeParentName} onChange={e => setMergeParentName(e.target.value)}
                    placeholder="e.g. Plywood Boards" className="h-8 text-xs mt-1" autoFocus />
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {selectedForMerge.map(id => {
                    const m = mats.find(x => x.id === id);
                    return m ? (
                      <span key={id} className="inline-flex items-center gap-0.5 bg-primary/10 text-primary text-[10px] rounded px-1.5 py-0.5">
                        <Package className="w-2.5 h-2.5" /> {m.name}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setMergeDialogOpen(false); setMergeParentName(''); }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleMerge} disabled={!mergeParentName.trim() || selectedForMerge.length < 2}>Merge</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Empty Bin Confirm */}
      <AlertDialog open={confirmEmptyBin} onOpenChange={setConfirmEmptyBin}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Empty Recycle Bin?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete {recycleBinCount} item{recycleBinCount !== 1 ? 's' : ''}. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              onChangeWithRebuild({ recycleBin: [], materialRecycleBin: [] });
              toast.info('Recycle bin emptied');
              setConfirmEmptyBin(false);
            }}>Delete All</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* ─────────── Material Card ─────────── */
/* ─────────── Material Row (compact selection list item) ─────────── */
/* ─────────── Sub-Category Section ─────────── */
function SubCategorySection({ label, mats, renderMat }: {
  label: string;
  mats: Material[];
  renderMat: (mat: Material) => React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div>
      <button
        onClick={() => setCollapsed(c => !c)}
        className="w-full flex items-center gap-1.5 px-2 py-1 bg-muted/30 hover:bg-muted/50 transition-colors rounded-sm"
      >
        <ChevronRight className={`w-3 h-3 text-muted-foreground transition-transform ${!collapsed ? 'rotate-90' : ''}`} />
        <span className="text-[10px] font-semibold text-foreground">{label || 'Uncategorized'}</span>
        <Badge variant="secondary" className="text-[8px] px-1 py-0 h-3.5 ml-1">{mats.length}</Badge>
      </button>
      {!collapsed && (
        <div className="pl-3 border-l border-border/20 ml-2">
          {mats.map(mat => <div key={mat.id} data-record-id={mat.id}>{renderMat(mat)}</div>)}
        </div>
      )}
    </div>
  );
}

/* ─────────── Group Materials List (with sub-category support) ─────────── */
function GroupMaterialsList({ groupMats, mats, state, selectedMatId, selectMode, selected, rowRefs, toggleSelect, toggleMat, setDeleteMatId, handleUnmerge, setWizardEditId, setWizardOpen, onConfirmMoved }: {
  groupMats: Material[];
  mats: Material[];
  state: AppState;
  selectedMatId: string | null;
  selectMode: boolean;
  selected: string[];
  rowRefs: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  toggleSelect: (id: string) => void;
  toggleMat: (id: string) => void;
  setDeleteMatId: (id: string | null) => void;
  handleUnmerge: (id: string) => void;
  setWizardEditId: (id: string | undefined) => void;
  setWizardOpen: (open: boolean) => void;
  onConfirmMoved: (id: string) => void;
}) {
  // Group by sub-category
  const subCatMap = useMemo(() => {
    const map = new Map<string, Material[]>();
    for (const mat of groupMats) {
      const sc = mat.subCategory || '';
      if (!map.has(sc)) map.set(sc, []);
      map.get(sc)!.push(mat);
    }
    return map;
  }, [groupMats]);

  const hasSubCats = subCatMap.size > 1 || (subCatMap.size === 1 && !subCatMap.has(''));

  const renderMat = (mat: Material) => {
    const children = (mat.childMaterialIds || [])
      .map(cid => mats.find(m => m.id === cid))
      .filter(Boolean) as Material[];
    return (
      <MaterialRow
        ref={(el: HTMLButtonElement | null) => { if (el) rowRefs.current.set(mat.id, el); else rowRefs.current.delete(mat.id); }}
        material={mat}
        priceDatabase={state.priceDatabase}
        isSelected={selectedMatId === mat.id}
        onSelect={() => selectMode ? toggleSelect(mat.id) : toggleMat(mat.id)}
        onDelete={() => setDeleteMatId(mat.id)}
        supplierQuotes={state.supplierQuotes || []}
        onUnmerge={children.length > 0 ? () => handleUnmerge(mat.id) : undefined}
        childCount={children.length}
        selectMode={selectMode}
        isChecked={selected.includes(mat.id)}
        onCheckChange={() => toggleSelect(mat.id)}
        onResume={mat.incomplete ? () => { setWizardEditId(mat.id); setWizardOpen(true); } : undefined}
        onConfirmMoved={mat.movedAt ? () => onConfirmMoved(mat.id) : undefined}
      />
    );
  };

  return (
    <div className="pl-2 border-l border-border/30 ml-3 mb-1">
      {hasSubCats ? (
        Array.from(subCatMap.entries())
          .sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b)))
          .map(([subCat, subMats]) => (
            <SubCategorySection key={subCat || '__none__'} label={subCat} mats={subMats} renderMat={renderMat} />
          ))
      ) : (
        groupMats.map(mat => <div key={mat.id} data-record-id={mat.id}>{renderMat(mat)}</div>)
      )}
    </div>
  );
}

const MaterialRow = forwardRef<HTMLButtonElement, {
  material: Material;
  priceDatabase: PriceEntry[];
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  supplierQuotes: SupplierQuote[];
  onUnmerge?: () => void;
  childCount: number;
  selectMode?: boolean;
  isChecked?: boolean;
  onCheckChange?: () => void;
  onResume?: () => void;
  onConfirmMoved?: () => void;
}>(function MaterialRow({ material, priceDatabase, isSelected, onSelect, onDelete, supplierQuotes, onUnmerge, childCount, selectMode, isChecked, onCheckChange, onResume, onConfirmMoved }, ref) {
  const entries = material.priceEntryIds
    .map(id => priceDatabase.find(p => p.id === id))
    .filter(Boolean) as PriceEntry[];
  const suppliers = [...new Set(entries.map(e => e.supplierName))];
  const minRate = entries.length > 0 ? Math.min(...entries.map(e => e.rate)) : 0;
  const maxRate = entries.length > 0 ? Math.max(...entries.map(e => e.rate)) : 0;

  return (
    <div
      className={`border-b border-border/20 transition-colors ${isSelected ? 'bg-primary/10 border-l-2 border-l-primary' : onConfirmMoved ? 'bg-warning/10 border-l-[3px] border-l-warning' : ''} ${isChecked ? 'bg-primary/5' : ''}`}
    >
      <div
        ref={ref as React.Ref<HTMLDivElement>}
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
        className={`w-full px-3 py-1.5 flex items-center gap-2 hover:bg-muted/20 transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${isSelected ? 'bg-primary/5' : ''}`}
      >
        {selectMode && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); onCheckChange?.(); }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); } }}
            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none ${isChecked ? 'bg-primary border-primary text-primary-foreground' : 'border-border hover:border-primary/50'}`}
            role="checkbox"
            aria-checked={isChecked}
            aria-label={`Select ${material.name}`}
          >
            {isChecked && <Check className="w-3 h-3" />}
          </button>
        )}
        <span className={`text-xs font-medium truncate ${material.autoCreated ? 'text-muted-foreground' : 'text-foreground'}`}>
          {material.name}
        </span>
        {material.isEstimate && (
          <Badge variant="outline" className="text-[8px] px-1 py-0 h-3.5 border-warning text-warning shrink-0">AUTO</Badge>
        )}
        {material.incomplete && (
          <Badge variant="outline" className="text-[8px] px-1 py-0 h-3.5 border-warning text-warning shrink-0">Incomplete</Badge>
        )}
        {onConfirmMoved && (
          <>
            <Badge className="text-[8px] px-1 py-0 h-3.5 bg-warning text-warning-foreground shrink-0">Moved</Badge>
            <Button size="sm" variant="outline" className="text-[10px] h-5 px-1.5 gap-1 shrink-0 border-warning text-warning"
              onClick={e => { e.stopPropagation(); onConfirmMoved(); }} onKeyDown={e => e.stopPropagation()}
              aria-label={`Confirm move of ${material.name}`}>
              <Check className="w-3 h-3" /> Confirm
            </Button>
          </>
        )}
        {material.subCategory && (
          <span className="text-[8px] text-muted-foreground shrink-0 bg-muted/50 rounded px-1 py-0.5">{material.subCategory}</span>
        )}
        <span className="text-[9px] text-muted-foreground shrink-0">{material.unit}</span>
        {entries.length > 0 && (
          <span className="text-[10px] text-primary font-mono shrink-0">{CURRENCY_FORMAT(minRate)}{maxRate !== minRate ? `–${CURRENCY_FORMAT(maxRate)}` : ''}</span>
        )}
        <span className="text-[9px] text-muted-foreground shrink-0 ml-auto">
          {entries.length}p · {suppliers.length}s
        </span>
        {material.autoCreated && (
          <span className="text-[8px] text-muted-foreground italic shrink-0">auto</span>
        )}
        {childCount > 0 && (
          <span className="text-[8px] text-primary bg-primary/10 rounded px-1 py-0.5 shrink-0">{childCount} merged</span>
        )}
        <div className="flex items-center gap-0 shrink-0" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
          <SupplierRefPopup material={material} priceDatabase={priceDatabase} supplierQuotes={supplierQuotes} />
          {onUnmerge && (
            <button onClick={e => { e.stopPropagation(); onUnmerge(); }}
              className="text-primary/70 hover:text-primary shrink-0 p-0.5" title="Unmerge materials" aria-label="Unmerge materials">
              <Unlink className="w-3 h-3" />
            </button>
          )}
          {material.incomplete && onResume && (
            <button onClick={e => { e.stopPropagation(); onResume(); }}
              className="text-warning hover:text-warning/80 shrink-0 p-0.5" title="Resume workflow" aria-label="Resume workflow">
              <AlertCircle className="w-3 h-3" />
            </button>
          )}
          <button onClick={e => { e.stopPropagation(); onDelete(); }}
            className="text-destructive/70 hover:text-destructive shrink-0 p-0.5" title="Delete material" aria-label="Delete material">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
});

/* ─────────── Material Editor Content (shared between popup and mobile sheet) ─────────── */
function MaterialEditorContent({ material, priceDatabase, onUpdate, allGroups, onAddPriceEntry, onUnmerge, childMaterials }: {
  material: Material;
  priceDatabase: PriceEntry[];
  onUpdate: (u: Partial<Material>) => void;
  allGroups: string[];
  onAddPriceEntry: (entry: PriceEntry) => void;
  supplierQuotes: SupplierQuote[];
  onUnmerge?: () => void;
  childMaterials?: Material[];
}) {
  const [nameVal, setNameVal] = useState(material.name);
  const [unitVal, setUnitVal] = useState(material.unit);
  const [weightVal, setWeightVal] = useState(String(material.weight || 0));

  // Sync when material changes
  useEffect(() => { setNameVal(material.name); }, [material.name]);
  useEffect(() => { setUnitVal(material.unit); }, [material.unit]);
  useEffect(() => { setWeightVal(String(material.weight || 0)); }, [material.weight]);

  const entries = material.priceEntryIds
    .map(id => priceDatabase.find(p => p.id === id))
    .filter(Boolean) as PriceEntry[];

  // Auto-save on blur
  const saveName = () => { const v = nameVal.trim(); if (v && v !== material.name) onUpdate({ name: v }); };
  const saveWeight = () => { const w = parseFloat(weightVal) || 0; if (w !== material.weight) onUpdate({ weight: w }); };
  const [newGroup, setNewGroup] = useState<string | null>(null);
  const saveNewGroup = () => {
    const v = (newGroup || '').trim();
    setNewGroup(null);
    if (!v) return;
    const existing = allGroups.find(g => g.toLowerCase() === v.toLowerCase());
    onUpdate({ group: (existing || v) as MaterialGroupName });
  };

  return (
    <div className="space-y-0">
      {/* Core fields — tabular layout */}
      <div className="px-3 py-2 space-y-1.5 border-b border-border/30">
        <div className="flex items-center gap-2">
          <label className="text-[9px] text-muted-foreground uppercase tracking-wide w-12 shrink-0">Name</label>
          <input
            value={nameVal}
            onChange={e => setNameVal(e.target.value)}
            onBlur={saveName}
            onKeyDown={e => { if (e.key === 'Enter') { saveName(); (e.target as HTMLInputElement).blur(); } if (e.key === 'Escape') { setNameVal(material.name); (e.target as HTMLInputElement).blur(); } }}
            className="flex-1 text-xs font-medium bg-muted/30 border border-border/40 rounded px-2 py-1 text-foreground outline-none focus:border-primary/50 focus:bg-muted/50 transition-colors"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[9px] text-muted-foreground uppercase tracking-wide w-12 shrink-0">Unit</label>
          <select aria-label="Unit"
            value={unitVal}
            onChange={e => { setUnitVal(e.target.value); onUpdate({ unit: e.target.value }); }}
            className="text-xs bg-muted/30 border border-border/40 rounded px-2 py-1 text-foreground outline-none focus:border-primary/50 cursor-pointer w-20"
          >
            {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
          <label className="text-[9px] text-muted-foreground uppercase tracking-wide w-12 shrink-0 ml-2">Weight</label>
          <input
            type="number"
            value={weightVal}
            onChange={e => setWeightVal(e.target.value)}
            onBlur={saveWeight}
            onKeyDown={e => { if (e.key === 'Enter') { saveWeight(); (e.target as HTMLInputElement).blur(); } }}
            className="w-16 text-xs bg-muted/30 border border-border/40 rounded px-2 py-1 text-foreground outline-none focus:border-primary/50 font-mono"
            placeholder="kg"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-[9px] text-muted-foreground uppercase tracking-wide w-12 shrink-0">Group</label>
          {newGroup !== null ? (
            <input
              autoFocus value={newGroup} placeholder="New group name…"
              onChange={e => setNewGroup(e.target.value)}
              onBlur={saveNewGroup}
              onKeyDown={e => { if (e.key === 'Enter') saveNewGroup(); if (e.key === 'Escape') setNewGroup(null); }}
              className="flex-1 text-xs bg-muted/30 border border-primary/50 rounded px-2 py-1 text-foreground outline-none"
            />
          ) : (
          <select aria-label="Material group"
            value={material.group || 'Other'}
            onChange={e => { if (e.target.value === '__new__') { setNewGroup(''); return; } onUpdate({ group: e.target.value as MaterialGroupName }); }}
            className="text-xs bg-muted/30 border border-border/40 rounded px-2 py-1 text-foreground outline-none focus:border-primary/50 cursor-pointer flex-1"
          >
            {allGroups.map(g => <option key={g} value={g}>{g}</option>)}
            <option value="__new__">+ New group…</option>
          </select>
          )}
        </div>
      </div>

      {/* Description aliases */}
      <AliasEditor icon={<Tag className="w-3 h-3 text-primary" />} label="Description Aliases"
        placeholder="e.g. Wall Stud, Nogging, Top Plate..."
        items={material.descriptionAliases} onChange={descs => onUpdate({ descriptionAliases: descs })}
        chipColor="bg-primary/10 text-primary" showUseCount />

      {/* Size aliases */}
      <AliasEditor icon={<Ruler className="w-3 h-3 text-success" />} label="Size Aliases"
        placeholder="e.g. 75×50mm, 4mm, 2400×1200..."
        items={material.sizeAliases} onChange={sizes => onUpdate({ sizeAliases: sizes })}
        chipColor="bg-success/10 text-success" />

      {/* Prices by size */}
      <PricesBySize entries={entries} material={material} onAddPriceEntry={onAddPriceEntry} priceDatabase={priceDatabase} onUpdate={onUpdate} />

      {/* Supplier comparison */}
      <SupplierComparison entries={entries} />

      {/* Merged children */}
      {(childMaterials || []).length > 0 && (
        <div className="border-t border-border/30 px-3 py-2">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Layers className="w-3 h-3 text-primary" />
            <span className="text-[9px] text-muted-foreground uppercase tracking-wide">Merged Materials ({(childMaterials || []).length})</span>
            {onUnmerge && (
              <button onClick={onUnmerge} className="ml-auto text-[10px] text-primary hover:text-primary/80 flex items-center gap-0.5">
                <Unlink className="w-3 h-3" /> Unmerge
              </button>
            )}
          </div>
          <div className="space-y-1">
            {(childMaterials || []).map(child => {
              const childEntries = child.priceEntryIds
                .map(id => priceDatabase.find(p => p.id === id))
                .filter(Boolean) as PriceEntry[];
              const childMinRate = childEntries.length > 0 ? Math.min(...childEntries.map(e => e.rate)) : 0;
              const childMaxRate = childEntries.length > 0 ? Math.max(...childEntries.map(e => e.rate)) : 0;
              return (
                <div key={child.id} className="flex items-center gap-2 bg-muted/20 rounded-md px-2 py-1 border border-border/20">
                  <Package className="w-3 h-3 text-primary/70 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-medium text-foreground truncate">{child.name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {child.unit} · {childEntries.length} price{childEntries.length !== 1 ? 's' : ''}
                      {childEntries.length > 0 && (
                        <> · <span className="text-primary font-mono">{CURRENCY_FORMAT(childMinRate)}{childMaxRate !== childMinRate ? ` – ${CURRENCY_FORMAT(childMaxRate)}` : ''}</span></>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────── Material Editor Popup (portal, appears to the left) ─────────── */
function MaterialEditorPopup({ material, priceDatabase, onUpdate, onDelete, onClose, allGroups, onAddPriceEntry, supplierQuotes, onUnmerge, childMaterials }: {
  material: Material;
  priceDatabase: PriceEntry[];
  onUpdate: (u: Partial<Material>) => void;
  onDelete: () => void;
  onClose: () => void;
  allGroups: string[];
  onAddPriceEntry: (entry: PriceEntry) => void;
  supplierQuotes: SupplierQuote[];
  onUnmerge?: () => void;
  childMaterials?: Material[];
}) {
  const popupRef = useRef<HTMLDivElement>(null);

  // Move keyboard focus into the panel on open, and hand it back on close (WCAG 2.4.3)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    popupRef.current?.focus();
    return () => prev?.focus?.();
  }, []);

  // Close on click outside
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        // Don't close if clicking on the material list itself (let selection change handle it)
        const target = e.target as HTMLElement;
        if (target.closest('[data-material-list]')) return;
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('mousedown', handler);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('mousedown', handler); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  const entries = material.priceEntryIds
    .map(id => priceDatabase.find(p => p.id === id))
    .filter(Boolean) as PriceEntry[];
  const suppliers = [...new Set(entries.map(e => e.supplierName))];
  const minRate = entries.length > 0 ? Math.min(...entries.map(e => e.rate)) : 0;
  const maxRate = entries.length > 0 ? Math.max(...entries.map(e => e.rate)) : 0;

  return createPortal(
    <div className="fixed inset-0 z-50 pointer-events-none">
      {/* Backdrop — subtle, doesn't block the estimate panel */}
      <div className="absolute inset-0 bg-black/10 pointer-events-auto" onClick={onClose} />
      {/* Panel — positioned to the right side, like a properties palette */}
      <div
        ref={popupRef}
        role="dialog"
        tabIndex={-1}
        aria-label={`${material.name} prices`}
        className="absolute right-0 top-0 bottom-0 w-[380px] max-w-[90vw] bg-card border-l border-border shadow-2xl shadow-black/30 pointer-events-auto flex flex-col overflow-hidden animate-in slide-in-from-right-4 duration-200"
      >
        {/* Header */}
        <div className="px-3 py-2 border-b border-border bg-card/95 shrink-0 flex items-center gap-2">
          <Package className={`w-4 h-4 shrink-0 ${material.autoCreated ? 'text-muted-foreground' : 'text-primary'}`} />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-foreground truncate">{material.name}</div>
            <div className="text-[10px] text-muted-foreground">
              {entries.length} price{entries.length !== 1 ? 's' : ''} · {suppliers.length} supplier{suppliers.length !== 1 ? 's' : ''}
              {entries.length > 0 && (
                <> · <span className="text-primary font-mono">{CURRENCY_FORMAT(minRate)}{maxRate !== minRate ? `–${CURRENCY_FORMAT(maxRate)}` : ''}</span></>
              )}
            </div>
          </div>
          <button onClick={onDelete}
            className="text-destructive/70 hover:text-destructive p-1 rounded hover:bg-destructive/10 transition-colors" title="Delete material" aria-label="Delete material">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted transition-colors" title="Close (Esc)" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-auto">
          <MaterialEditorContent
            material={material}
            priceDatabase={priceDatabase}
            onUpdate={onUpdate}
            allGroups={allGroups}
            onAddPriceEntry={onAddPriceEntry}
            supplierQuotes={supplierQuotes}
            onUnmerge={onUnmerge}
            childMaterials={childMaterials}
          />
        </div>

        {/* Footer hint */}
        <div className="px-3 py-1.5 border-t border-border/40 bg-muted/20 shrink-0">
          <div className="text-[9px] text-muted-foreground flex items-center gap-3">
            <span><kbd className="bg-muted px-1 rounded text-[8px]">↑↓</kbd> navigate</span>
            <span><kbd className="bg-muted px-1 rounded text-[8px]">Esc</kbd> close</span>
            <span><kbd className="bg-muted px-1 rounded text-[8px]">Tab</kbd> next field</span>
            <span className="ml-auto text-primary/60">Auto-saves on blur</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ─────────── Prices grouped by cross-section ─────────── */
function PricesBySize({ entries, material, onAddPriceEntry, priceDatabase, onUpdate }: {
  entries: PriceEntry[]; material: Material; onAddPriceEntry: (entry: PriceEntry) => void;
  priceDatabase: PriceEntry[]; onUpdate: (u: Partial<Material>) => void;
}) {
  const [expandedSections, setExpandedSections] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [addSize, setAddSize] = useState('');
  const [addUnit, setAddUnit] = useState(material.unit || 'ea');
  const [addRate, setAddRate] = useState('');
  // Link-existing mode
  const [linking, setLinking] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');
  const linkSearchRef = useRef<HTMLInputElement>(null);

  const linkedIds = useMemo(() => new Set(material.priceEntryIds), [material.priceEntryIds]);

  // Searchable results from full priceDatabase, excluding already-linked
  const linkResults = useMemo(() => {
    const available = priceDatabase.filter(p => !linkedIds.has(p.id) && p.rate > 0);
    if (!linkSearch || linkSearch.length < 1) return available.slice(0, 25);
    const s = linkSearch.toLowerCase();
    return available.filter(e =>
      e.description.toLowerCase().includes(s) ||
      e.supplierName.toLowerCase().includes(s) ||
      e.quoteRef.toLowerCase().includes(s) ||
      e.size.toLowerCase().includes(s) ||
      String(e.rate).includes(s)
    ).slice(0, 30);
  }, [priceDatabase, linkSearch, linkedIds]);

  const handleLinkEntry = useCallback((entry: PriceEntry) => {
    if (linkedIds.has(entry.id)) return;
    onUpdate({ priceEntryIds: [...material.priceEntryIds, entry.id] });
    toast.success(`Linked ${entry.size || entry.description} · ${CURRENCY_FORMAT(entry.rate)}`);
  }, [material.priceEntryIds, linkedIds, onUpdate]);

  const grouped = useMemo(() => {
    const groups = new Map<string, { display: string; entries: (PriceEntry & { length: number | null })[] }>();

    for (const entry of entries) {
      const sizeStr = entry.size || '';
      const csMatch = sizeStr.replace(/×/g, 'x').match(/(\d+)\s*x\s*(\d+)/i);
      const csKey = csMatch ? `${csMatch[1]}x${csMatch[2]}` : 'other';
      const csDisplay = csMatch ? `${csMatch[1]}×${csMatch[2]}mm` : 'Other Sizes';

      if (!groups.has(csKey)) groups.set(csKey, { display: csDisplay, entries: [] });

      const lenMatch = sizeStr.match(/(\d+\.?\d*)\s*m(?:tr?s?)?/i);
      const length = lenMatch ? parseFloat(lenMatch[1]) : null;

      groups.get(csKey)!.entries.push({ ...entry, length });
    }

    for (const group of groups.values()) {
      group.entries.sort((a, b) => {
        if (a.length === null && b.length === null) return 0;
        if (a.length === null) return 1;
        if (b.length === null) return -1;
        return a.length - b.length;
      });
    }

    return Array.from(groups.entries()).sort((a, b) => {
      if (a[0] === 'other') return 1;
      if (b[0] === 'other') return -1;
      const aNum = parseInt(a[0]);
      const bNum = parseInt(b[0]);
      return aNum - bNum;
    });
  }, [entries]);

  const toggle = (key: string) => {
    setExpandedSections(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };

  const handleAddPrice = () => {
    const rate = parseFloat(addRate);
    if (!addSize.trim() || isNaN(rate) || rate <= 0) return;
    const newId = `pe_manual_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const newEntry: PriceEntry = {
      id: newId,
      description: material.name,
      size: addSize.trim(),
      unit: addUnit || material.unit || 'ea',
      rate,
      supplierName: 'Manual Entry',
      quoteRef: '',
      quoteDate: new Date().toISOString().slice(0, 10),
      keywords: [],
      aliases: [],
    };
    onAddPriceEntry(newEntry);
    setAddSize('');
    setAddRate('');
    setAdding(false);
    toast.success('Price added');
  };

  // Shared link-search UI
  const renderLinkSearch = () => (
    <div className="space-y-1.5 py-1">
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-1.5 flex-1 bg-muted rounded-md px-2 h-7">
          <Search className="w-3 h-3 text-muted-foreground shrink-0" />
          <input
            ref={linkSearchRef}
            value={linkSearch}
            onChange={e => setLinkSearch(e.target.value)}
            placeholder="Search quotes, suppliers, sizes..."
            className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground text-foreground"
            autoFocus
          />
          {linkSearch && (
            <button onClick={() => setLinkSearch('')} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>
          )}
        </div>
        <button onClick={() => { setLinking(false); setLinkSearch(''); }} className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted transition-colors">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="max-h-[200px] overflow-y-auto rounded-md border border-border/30 bg-card">
        {linkResults.length > 0 ? linkResults.map(entry => (
          <button key={entry.id}
            onClick={() => handleLinkEntry(entry)}
            className="w-full px-2.5 py-1.5 text-left flex items-center gap-2 hover:bg-primary/10 transition-colors border-b border-border/20 last:border-0"
          >
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-foreground truncate">{entry.description}</div>
              <div className="text-[10px] text-muted-foreground flex items-center gap-1 truncate">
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
        )) : (
          <div className="px-3 py-3 text-center text-[11px] text-muted-foreground">
            {priceDatabase.length === 0 ? 'No quotes uploaded yet' : 'No matching prices'}
          </div>
        )}
      </div>
    </div>
  );

  // Action buttons row (Add Manual + Link Existing)
  const renderActions = () => (
    <div className="flex items-center gap-1.5 py-1.5">
      <button
        onClick={() => { setAdding(true); setLinking(false); }}
        className="text-[10px] font-medium text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/15 rounded px-2.5 py-1 flex items-center gap-1 transition-colors"
      >
        <Plus className="w-3 h-3" /> Add Manual
      </button>
      <button
        onClick={() => { setLinking(true); setAdding(false); setTimeout(() => linkSearchRef.current?.focus(), 50); }}
        className="text-[10px] font-medium text-primary hover:text-primary/80 bg-primary/10 hover:bg-primary/15 rounded px-2.5 py-1 flex items-center gap-1 transition-colors"
      >
        <Link2 className="w-3 h-3" /> Link from Quotes
      </button>
    </div>
  );

  if (entries.length === 0) {
    return (
      <div className="px-3 py-2 border-t border-border/30">
        {!adding && !linking ? (
          <div className="flex flex-col items-center gap-1.5 py-2">
            <div className="text-[10px] text-muted-foreground">No prices linked</div>
            {renderActions()}
          </div>
        ) : linking ? (
          <div>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Link Price from Quotes</div>
            {renderLinkSearch()}
          </div>
        ) : (
          <div className="space-y-2 py-1">
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Add Price Entry</div>
            <div className="flex items-center gap-1.5">
              <input
                value={addSize}
                onChange={e => setAddSize(e.target.value)}
                placeholder="Size (e.g. 90x45 3.0m)"
                className="flex-1 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground"
                autoFocus
              />
              <input
                value={addUnit}
                onChange={e => setAddUnit(e.target.value)}
                placeholder="Unit"
                className="w-14 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground text-center"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <input
                value={addRate}
                onChange={e => setAddRate(e.target.value)}
                placeholder="Rate (e.g. 12.50)"
                type="number"
                step="0.01"
                min="0"
                className="flex-1 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground font-mono"
                onKeyDown={e => { if (e.key === 'Enter') handleAddPrice(); }}
              />
              <button
                onClick={handleAddPrice}
                disabled={!addSize.trim() || !addRate || isNaN(parseFloat(addRate)) || parseFloat(addRate) <= 0}
                className="text-[10px] font-medium text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed rounded px-3 py-1.5 transition-colors"
              >
                Save
              </button>
              <button
                onClick={() => { setAdding(false); setAddSize(''); setAddRate(''); }}
                className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="border-t border-border/30">
      <div className="px-3 py-1.5">
        <div className="text-[9px] text-muted-foreground uppercase tracking-wide">Quoted Prices by Size</div>
      </div>
      {grouped.map(([key, { display, entries: groupEntries }]) => {
        const isExpanded = expandedSections.includes(key);
        const minRate = Math.min(...groupEntries.map(e => e.rate));
        const maxRate = Math.max(...groupEntries.map(e => e.rate));
        const rateRange = minRate === maxRate
          ? CURRENCY_FORMAT(minRate)
          : `${CURRENCY_FORMAT(minRate)} – ${CURRENCY_FORMAT(maxRate)}`;

        return (
          <div key={key} className="border-t border-border/20">
            <button
              onClick={() => toggle(key)}
              className="w-full px-3 py-1.5 flex items-center gap-2 hover:bg-muted/20 transition-colors"
            >
              {isExpanded
                ? <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" />
                : <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />}
              <Ruler className="w-3 h-3 text-success shrink-0" />
              <span className="text-[11px] font-semibold text-foreground">{display}</span>
              <span className="text-[10px] text-muted-foreground ml-1">
                {groupEntries.length} price{groupEntries.length !== 1 ? 's' : ''}
              </span>
              <span className="text-[10px] text-primary font-mono font-medium ml-auto shrink-0">
                {rateRange}
              </span>
            </button>
            {isExpanded && (
              <div className="bg-muted/10 px-3 pb-1.5">
                <div className="space-y-0.5">
                  {groupEntries.map(entry => (
                    <div key={entry.id} className="flex items-center gap-2 text-xs bg-muted/30 rounded-md px-2 py-1.5">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          {entry.length !== null ? (
                            <span className="text-foreground font-medium">{entry.length}m</span>
                          ) : (
                            <span className="text-foreground font-medium truncate">{entry.size}</span>
                          )}
                          {entry.isEstimate && (
                            <span className="text-[9px] text-warning bg-warning/10 rounded px-1 py-0.5">{entry.autoCalc ? 'AUTO' : 'EST'}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate">
                          {entry.description} · {entry.unit} · {entry.supplierName}
                          {entry.quoteRef && <> · {entry.quoteRef}</>}
                        </div>
                      </div>
                      {entry.priceHistory && entry.priceHistory.length > 0 && (
                        <Popover>
                          <PopoverTrigger asChild>
                            <button className="text-muted-foreground hover:text-primary p-0.5 shrink-0 transition-colors" title="Price history" aria-label="Price history">
                              <History className="w-3 h-3" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent className="w-[220px] p-0" align="end" side="top">
                            <div className="px-3 py-2 border-b border-border bg-muted/30">
                              <div className="text-[10px] font-semibold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                                <History className="w-3 h-3 text-primary" /> Price History
                              </div>
                            </div>
                            <div className="px-3 py-2 space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-medium text-foreground border-b border-border/30 pb-1">
                                <span>Current</span>
                                <span className="text-primary font-mono">{CURRENCY_FORMAT(entry.rate)}</span>
                              </div>
                              {entry.priceHistory.map((h, i) => (
                                <div key={i} className="flex items-center justify-between text-[10px] text-muted-foreground">
                                  <span className="truncate">{h.date || 'Unknown'} · {h.supplierName}</span>
                                  <span className="font-mono shrink-0 ml-2">{CURRENCY_FORMAT(h.rate)}</span>
                                </div>
                              ))}
                            </div>
                          </PopoverContent>
                        </Popover>
                      )}
                      <button onClick={() => openEstimateFor(entry.id)} className="text-muted-foreground hover:text-warning p-0.5 shrink-0 transition-colors" title="Estimate missing size/supplier" aria-label="Estimate missing size/supplier">
                        <Wand2 className="w-3 h-3" />
                      </button>
                      <span className="text-primary font-mono font-semibold shrink-0">{CURRENCY_FORMAT(entry.rate)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
      {/* Add / Link actions below grouped prices */}
      <div className="px-3 py-1.5 border-t border-border/30">
        {!adding && !linking ? (
          renderActions()
        ) : linking ? (
          <div>
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider mb-1">Link Price from Quotes</div>
            {renderLinkSearch()}
          </div>
        ) : (
          <div className="space-y-2 py-1">
            <div className="text-[9px] text-muted-foreground uppercase tracking-wider">Add Price Entry</div>
            <div className="flex items-center gap-1.5">
              <input value={addSize} onChange={e => setAddSize(e.target.value)} placeholder="Size (e.g. 90x45 3.0m)"
                className="flex-1 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground" autoFocus />
              <input value={addUnit} onChange={e => setAddUnit(e.target.value)} placeholder="Unit"
                className="w-14 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground text-center" />
            </div>
            <div className="flex items-center gap-1.5">
              <input value={addRate} onChange={e => setAddRate(e.target.value)} placeholder="Rate (e.g. 12.50)" type="number" step="0.01" min="0"
                className="flex-1 text-xs px-2 py-1.5 bg-muted rounded outline-none text-foreground placeholder:text-muted-foreground font-mono"
                onKeyDown={e => { if (e.key === 'Enter') handleAddPrice(); }} />
              <button onClick={handleAddPrice}
                disabled={!addSize.trim() || !addRate || isNaN(parseFloat(addRate)) || parseFloat(addRate) <= 0}
                className="text-[10px] font-medium text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed rounded px-3 py-1.5 transition-colors">Save</button>
              <button onClick={() => { setAdding(false); setAddSize(''); setAddRate(''); }}
                className="text-muted-foreground hover:text-foreground p-1 rounded hover:bg-muted transition-colors"><X className="w-3.5 h-3.5" /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────── Supplier Comparison ─────────── */
function SupplierComparison({ entries }: { entries: PriceEntry[] }) {
  const suppliers = useMemo(() => [...new Set(entries.map(e => e.supplierName))], [entries]);
  const sizes = useMemo(() => {
    const s = [...new Set(entries.map(e => e.size))];
    s.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return s;
  }, [entries]);

  // Build lookup: size → supplier → rate
  const lookup = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const e of entries) {
      if (!map.has(e.size)) map.set(e.size, new Map());
      const existing = map.get(e.size)!.get(e.supplierName);
      // Keep the lowest rate per supplier per size
      if (existing === undefined || e.rate < existing) {
        map.get(e.size)!.set(e.supplierName, e.rate);
      }
    }
    return map;
  }, [entries]);

  if (suppliers.length < 2 || sizes.length === 0) return null;

  return (
    <div className="border-t border-border/30 px-3 py-2">
      <div className="flex items-center gap-1.5 mb-1.5">
        <BarChart3 className="w-3 h-3 text-primary" />
        <span className="text-[9px] text-muted-foreground uppercase tracking-wide">Supplier Comparison</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[10px]">
          <thead>
            <tr className="border-b border-border/30">
              <th className="text-left py-1 pr-2 text-muted-foreground font-medium">Size</th>
              {suppliers.map(s => (
                <th key={s} className="text-right py-1 px-1.5 text-muted-foreground font-medium truncate max-w-[80px]" title={s}>
                  {s.length > 12 ? s.slice(0, 10) + '…' : s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sizes.map(size => {
              const row = lookup.get(size);
              const rates = suppliers.map(s => row?.get(s) ?? null);
              const validRates = rates.filter((r): r is number => r !== null);
              const minRate = validRates.length > 0 ? Math.min(...validRates) : null;
              return (
                <tr key={size} className="border-b border-border/20">
                  <td className="py-1 pr-2 text-foreground font-medium truncate max-w-[100px]" title={size}>{size}</td>
                  {rates.map((rate, i) => (
                    <td key={suppliers[i]} className={`py-1 px-1.5 text-right font-mono ${rate !== null && rate === minRate ? 'text-success font-bold' : rate !== null ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {rate !== null ? CURRENCY_FORMAT(rate) : '—'}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────── Alias Editor (descriptions or sizes) ─────────── */
function AliasEditor({ icon, label, placeholder, items, onChange, chipColor, showUseCount }: {
  icon: React.ReactNode;
  label: string;
  placeholder: string;
  items: MaterialAlias[];
  onChange: (items: MaterialAlias[]) => void;
  chipColor: string;
  showUseCount?: boolean;
}) {
  const [newLabel, setNewLabel] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');

  const add = () => {
    const val = newLabel.trim();
    if (!val || items.some(i => i.label.toLowerCase() === val.toLowerCase())) return;
    onChange([...items, { id: `alias_${Date.now()}_${Math.random().toString(36).slice(2)}`, label: val, useCount: 0 }]);
    setNewLabel('');
  };

  const remove = (id: string) => onChange(items.filter(i => i.id !== id));

  const startEdit = (item: MaterialAlias) => { setEditId(item.id); setEditLabel(item.label); };

  const saveEdit = () => {
    if (!editId) return;
    const val = editLabel.trim();
    if (!val) return;
    onChange(items.map(i => i.id === editId ? { ...i, label: val } : i));
    setEditId(null);
    setEditLabel('');
  };

  return (
    <div className="px-3 py-2 border-t border-border/30">
      <div className="flex items-center gap-1.5 mb-1.5">
        {icon}
        <span className="text-[9px] text-muted-foreground uppercase tracking-wide">{label}</span>
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-1.5">
          {[...items].sort((a, b) => b.useCount - a.useCount).map(item => (
            <span key={item.id} className={`inline-flex items-center gap-0.5 ${chipColor} text-[10px] rounded-md px-1.5 py-0.5 group`}>
              {editId === item.id ? (
                <span className="flex items-center gap-0.5">
                  <input value={editLabel} onChange={e => setEditLabel(e.target.value)} autoFocus
                    className="bg-transparent outline-none text-[10px] w-20"
                    onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditId(null); }} />
                  <button onClick={saveEdit} aria-label="Save" className="hover:text-foreground"><Check className="w-2.5 h-2.5" /></button>
                  <button onClick={() => setEditId(null)} aria-label="Cancel" className="hover:text-destructive"><X className="w-2.5 h-2.5" /></button>
                </span>
              ) : (
                <>
                  {item.label}
                  {showUseCount && item.useCount > 0 && (
                    <span className="text-[8px] opacity-60 ml-0.5">({item.useCount})</span>
                  )}
                  <button onClick={() => startEdit(item)} className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 hover:text-foreground ml-0.5 transition-opacity" aria-label="Edit item">
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                  <button onClick={() => remove(item.id)} className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 hover:text-destructive transition-opacity" aria-label="Remove item">
                    <X className="w-2.5 h-2.5" />
                  </button>
                </>
              )}
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-1">
        <Input value={newLabel} onChange={e => setNewLabel(e.target.value)}
          className="h-6 text-[10px] flex-1 bg-muted" placeholder={placeholder}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button aria-label="Add" size="sm" variant="secondary" className="h-6 text-[10px] px-2" onClick={add} disabled={!newLabel.trim()}>
          <Plus className="w-2.5 h-2.5" />
        </Button>
      </div>
    </div>
  );
}

/* ─────────── Move to Group Panel (popover content) ─────────── */
function MoveToGroupPanel({ allGroups, groupedMats, onMove, onCreateGroup }: {
  allGroups: string[];
  groupedMats: [string, Material[]][];
  customMaterialGroups: string[];
  onMove: (group: string) => void;
  onCreateGroup: (name: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const [name, mats] of groupedMats) counts.set(name, mats.length);
    return counts;
  }, [groupedMats]);

  const filtered = search
    ? allGroups.filter(g => g.toLowerCase().includes(search.toLowerCase()))
    : allGroups;

  return (
    <div>
      <div className="px-3 py-2 border-b border-border">
        <div className="text-[10px] font-semibold text-foreground uppercase tracking-wider mb-1.5">Move to Group</div>
        <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-7">
          <Search className="w-3 h-3 text-muted-foreground shrink-0" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search groups..." className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground" autoFocus />
          {search && <button onClick={() => setSearch('')} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>}
        </div>
      </div>
      <div className="max-h-[250px] overflow-auto">
        {filtered.map(g => (
          <button key={g} onClick={() => onMove(g)}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-muted/30 transition-colors text-left">
            <Package className="w-3 h-3 text-primary shrink-0" />
            <span className="flex-1 truncate text-foreground">{g}</span>
            <span className="text-[10px] text-muted-foreground shrink-0">{groupCounts.get(g) || 0}</span>
          </button>
        ))}
      </div>
      <div className="px-3 py-2 border-t border-border">
        {creating ? (
          <div className="flex items-center gap-1.5">
            <input value={newName} onChange={e => setNewName(e.target.value)}
              placeholder="New group name..." className="flex-1 text-xs bg-muted/50 border border-border/50 rounded px-2 py-1 outline-none" autoFocus
              onKeyDown={e => { if (e.key === 'Enter' && newName.trim()) { onCreateGroup(newName.trim()); } if (e.key === 'Escape') { setCreating(false); setNewName(''); } }} />
            <button onClick={() => { if (newName.trim()) onCreateGroup(newName.trim()); }} className="text-primary hover:text-primary/80 p-1"><Check className="w-3.5 h-3.5" /></button>
            <button onClick={() => { setCreating(false); setNewName(''); }} className="text-muted-foreground hover:text-foreground p-1"><X className="w-3.5 h-3.5" /></button>
          </div>
        ) : (
          <button onClick={() => setCreating(true)} className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors">
            <Plus className="w-3.5 h-3.5" /> Create new group...
          </button>
        )}
      </div>
    </div>
  );
}

/* ─────────── Rules Settings Panel (Sheet content) ─────────── */
function RulesSettingsPanel({ rules, allGroups, onChange, onClose }: {
  rules: CategoryMappingRule[];
  allGroups: string[];
  onChange: (rules: CategoryMappingRule[]) => void;
  onClose: () => void;
}) {
  const [newKeyword, setNewKeyword] = useState('');
  const [newGroup, setNewGroup] = useState(allGroups[0] || 'Other');

  const addRule = () => {
    const kw = newKeyword.trim().toLowerCase();
    if (!kw) return;
    if (rules.some(r => r.keyword.toLowerCase() === kw)) { toast.error('Rule already exists'); return; }
    onChange([...rules, { id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, keyword: kw, group: newGroup }]);
    setNewKeyword('');
    toast.success(`Added rule: "${kw}" → ${newGroup}`);
  };

  const removeRule = (id: string) => onChange(rules.filter(r => r.id !== id));

  const updateRule = (id: string, updates: Partial<CategoryMappingRule>) => {
    onChange(rules.map(r => r.id === id ? { ...r, ...updates } : r));
  };

  const loadDefaults = () => {
    const existing = new Set(rules.map(r => r.keyword.toLowerCase()));
    const toAdd = DEFAULT_MAPPING_RULES.filter(r => !existing.has(r.keyword.toLowerCase()));
    if (toAdd.length === 0) { toast.info('All default rules already loaded'); return; }
    onChange([...rules, ...toAdd.map(r => ({ ...r, id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${r.keyword}` }))]);
    toast.success(`Added ${toAdd.length} default rule${toAdd.length !== 1 ? 's' : ''}`);
  };

  return (
    <>
      <SheetHeader className="px-4 py-3 border-b border-border shrink-0">
        <SheetTitle className="flex items-center gap-2 text-sm">
          <Settings className="w-4 h-4 text-primary" /> Category Mapping Rules
        </SheetTitle>
      </SheetHeader>

      <div className="flex-1 overflow-auto px-4 py-3 space-y-3">
        <p className="text-[11px] text-muted-foreground">
          When a material description contains a keyword, it gets auto-assigned to the matching group.
          These rules are checked before the built-in keyword matching.
        </p>

        <Button size="sm" variant="outline" className="text-xs h-7 gap-1 w-full" onClick={loadDefaults}>
          <RefreshCcw className="w-3 h-3" /> Load Default Rules ({DEFAULT_MAPPING_RULES.length})
        </Button>

        {rules.length > 0 ? (
          <div className="border border-border/50 rounded-md overflow-hidden">
            <div className="grid grid-cols-[1fr_1fr_28px] gap-0 bg-muted/30 px-2.5 py-1.5 border-b border-border/30">
              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Keyword</span>
              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Group</span>
              <span />
            </div>
            <div className="max-h-[350px] overflow-auto">
              {rules.map(rule => (
                <div key={rule.id} className="grid grid-cols-[1fr_1fr_28px] gap-0 items-center px-2.5 py-1 border-b border-border/20 hover:bg-muted/10 group">
                  <input aria-label="Rule keyword" value={rule.keyword} onChange={e => updateRule(rule.id, { keyword: e.target.value })}
                    className="text-xs bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground pr-2 focus:bg-muted/30 rounded px-1 py-0.5" />
                  <select aria-label="Rule group" value={rule.group} onChange={e => updateRule(rule.id, { group: e.target.value })}
                    className="text-xs bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground cursor-pointer focus:bg-muted/30 rounded px-1 py-0.5">
                    {allGroups.map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <button onClick={() => removeRule(rule.id)}
                    className="text-destructive/50 hover:text-destructive opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity p-0.5" aria-label="Delete rule">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center text-muted-foreground text-xs py-6 border border-dashed border-border/50 rounded-md">
            No custom rules yet. Click "Load Default Rules" to get started.
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-[9px] text-muted-foreground uppercase tracking-wide font-bold">Add New Rule</label>
          <div className="flex items-center gap-1.5">
            <input aria-label="New rule keyword" value={newKeyword} onChange={e => setNewKeyword(e.target.value)}
              placeholder="keyword (e.g. bracket)"
              className="flex-1 text-xs bg-muted/50 border border-border/50 rounded px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground placeholder:text-muted-foreground"
              onKeyDown={e => { if (e.key === 'Enter') addRule(); }} />
            <span className="text-[10px] text-muted-foreground shrink-0">→</span>
            <select aria-label="Group for new rule" value={newGroup} onChange={e => setNewGroup(e.target.value)}
              className="text-xs bg-muted/50 border border-border/50 rounded px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground cursor-pointer flex-1">
              {allGroups.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
            <Button aria-label="Add rule" size="sm" variant="default" className="h-7 text-[10px] px-2" onClick={addRule} disabled={!newKeyword.trim()}>
              <Plus className="w-3 h-3" />
            </Button>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-border shrink-0 flex items-center justify-between">
        <span className="text-[10px] text-muted-foreground">{rules.length} rule{rules.length !== 1 ? 's' : ''}</span>
        <Button size="sm" className="text-xs h-8 gap-1" onClick={onClose}>
          <Check className="w-3 h-3" /> Done
        </Button>
      </div>
    </>
  );
}
