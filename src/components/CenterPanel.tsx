import { useState, useRef, useEffect, useMemo, Fragment, lazy, Suspense } from 'react';
import { Plus, Trash2, Receipt, TreePine, Pencil, Check, X, GripVertical, ChevronUp, ChevronDown, ChevronLeft, ChevronRight, MoreVertical, Copy, FileEdit, Lock, Unlock, LayoutGrid, Search, Link2, Database, AlertTriangle, FileImage, Layers, Newspaper, ClipboardList, Home, Eye, Printer, RefreshCw, FileText, Columns, Tag, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { AppState, EstimateItem, BuildVersion, CURRENCY_FORMAT, UNIT_OPTIONS, RateSource, PriceEntry, Material, findMaterialByDescription, incrementDescriptionUse, PrintSheet, inferMaterialGroup, normalizeSize, getBestPrice } from '../types';
import { getCategorySubtotal, getGrandTotal, getVersionGrandTotal, getVersionItemQty, getVersionItemTotal, getVersionItemRate, isRemovedInVersion } from '../engine';
import BuildPricingDialog from './BuildPricingDialog';
import FinalListDialog from './FinalListDialog';
import { computeFinalList } from '../lib/finalList';
import { Trophy, Ruler } from 'lucide-react';
import BuildRateCell, { type BuildRateLink } from './BuildRateCell';
import { EditableCell } from './EditableCell';
import SearchableDropdown from './SearchableDropdown';
import PriceSuggest from './PriceSuggest';
import MaterialSizeDropdown from './MaterialSizeDropdown';
import QuickLinkPopup from './QuickLinkPopup';
import RateSearchDropdown from './RateSearchDropdown';
import ItemStepWizard, { getWizardAutoOpen } from './ItemStepWizard';
import { useLinkConfirm } from './useLinkConfirm';
import { useConfirmedLinks, linkMatches, getMyLinksSettings } from '../myLinks';
import { Link2 as LinkRateIcon, ListTree, MoreHorizontal, ListChecks, Minus } from 'lucide-react';
import StickyNote from './StickyNote';
import { flashWhenReady, useFocusRecord } from '../lib/focusRecord';
import { useBoqGrouping, groupItems, rowStatus, rowHasWarning, RowStatus } from '../lib/boqGrouping';

/** Collapsible group header used by the desktop table and mobile list (v3.56) */
function BoqGroupHeader({ status, label, count, collapsed, onToggle }: { status: RowStatus; label: string; count: number; collapsed: boolean; onToggle: () => void }) {
  const tone = status === 'complete' ? 'text-success' : status === 'attention' ? 'text-warning' : status === 'off' ? 'text-muted-foreground' : 'text-primary';
  return (
    <button type="button" onClick={onToggle} aria-expanded={!collapsed}
      className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-left bg-background/80 hover:bg-muted/60 border-y border-border">
      <ChevronDown className={`w-3.5 h-3.5 transition-transform ${collapsed ? '-rotate-90' : ''} ${tone}`} />
      {status === 'complete' && <Lock className="w-3 h-3 text-success" />}
      {status === 'attention' && <AlertTriangle className="w-3 h-3 text-warning" />}
      <span className={tone}>{label}</span>
      <span className="text-muted-foreground font-mono">· {count}</span>
    </button>
  );
}
import MobileEditDialog from './MobileEditDialog';
import SplitPackagePreview from './SplitPackagePreview';
import { usePhoneMode } from '../lib/phoneMode';
import { useIsActiveWindow } from '../lib/windowRole';
/** Phone "View" shows these pages as the finished document instead of the editor */
const PHONE_PREVIEW_PAGES = ['cover', 'invoice', 'rentInvoice', 'poster', 'photoId', '3dDraft', 'timber'];
const InvoiceEditor = lazy(() => import('./InvoiceEditor'));
const RentInvoiceEditor = lazy(() => import('./RentInvoiceEditor'));
const CoverPageEditor = lazy(() => import('./CoverPageEditor'));
import DrawingRegister from './DrawingRegister';
const PosterEditor = lazy(() => import('./PosterEditor'));
const PhotoIdEditor = lazy(() => import('./PhotoIdEditor'));
import { CHART_COLORS } from './ProjectDashboard';
import { toast } from 'sonner';
import { notify } from '../notificationStore';
import TemplatesDialog from './TemplatesDialog';
const DashboardView = lazy(() => import('./DashboardView'));
const TakeoffPage = lazy(() => import('./TakeoffPage'));
import DraftSketchEditor from './DraftSketchEditor';
import { useViewport } from '../lib/useViewport';
import { focusRowCell, moveCell, ADD_ITEM_EVENT } from '../lib/cellNav';
import QtyFormulaCell, { QtyFormulaContext, type QtyFormulaCtx } from './QtyFormulaCell';
import { buildRows, dependentsCount, recalcDependents, freezeLinksTo } from '../lib/qtyFormula';
import { pushNotification } from '../notificationStore';

/** Pick black or white text for best contrast on a given CSS color string. */
function contrastTextColor(cssColor: string | undefined): string {
  if (!cssColor) return '#fff';
  // Parse hsl(...) or bare hsl values
  const m = cssColor.match(/hsl\(\s*([\d.]+)[\s,]+([\d.]+)%[\s,]+([\d.]+)%/);
  if (!m) return '#000';
  const l = parseFloat(m[3]) / 100;
  // Approximate: light backgrounds get black, dark get white
  return l > 0.55 ? '#000' : '#fff';
}
const TimberTab = lazy(() => import('./TimberTab'));
/** Pages above load the first time they are opened, so the app starts faster. */
function PageSuspense({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<div className="flex-1 flex items-center justify-center p-8 text-sm text-muted-foreground">Loading…</div>}>{children}</Suspense>;
}
const SupplierCompare = lazy(() => import('./SupplierCompare'));
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import BuildSplitter, { useBuildColWidth } from './BuildSplitter';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { mergedDrawings, applyDrawingsChange } from '../lib/sketchDrawings';

interface Props {
  state: AppState;
  onChange: (partial: Partial<AppState>) => void;
  highlightedItemId?: string | null;
  onPrintSheet?: (s: PrintSheet) => void;
  onOpenCalc?: () => void;
  onToggleSplit?: () => void;
  splitActive?: boolean;
}

export default function CenterPanel({ state, onChange, highlightedItemId, onPrintSheet, onOpenCalc, onToggleSplit, splitActive }: Props) {
  const [showTemplates, setShowTemplates] = useState(false);
  const isInvoice = state.activeCategoryId === 'invoice';
  const isRentInvoice = state.activeCategoryId === 'rentInvoice';
  const isTimber = state.activeCategoryId === 'timber';
  const isCover = state.activeCategoryId === 'cover';
  const isDrawings = state.activeCategoryId === 'drawings';
  const is3dDraft = state.activeCategoryId === '3dDraft';
  const isPoster = state.activeCategoryId === 'poster';
  const isPhotoId = state.activeCategoryId === 'photoId';
  const isCompare = state.activeCategoryId === 'compare';
  const isDashboard = state.activeCategoryId === 'dashboard';
  const isTakeoff = state.activeCategoryId === 'takeoff';
  const activeCat = state.categories.find(c => c.id === state.activeCategoryId) || state.categories[0];
  const activeCatIndex = state.categories.findIndex(c => c.id === state.activeCategoryId);
  const activeCatColor = CHART_COLORS[Math.max(0, activeCatIndex) % CHART_COLORS.length];
  const isMobile = state.viewMode === 'mobile';
  // v6.0: with several page windows open, only the one you work in answers app-wide commands
  const activeWin = useIsActiveWindow();
  const activeWinRef = useRef(activeWin);
  activeWinRef.current = activeWin;
  const [phoneMode, setPhoneMode] = usePhoneMode();
  const grouping = useBoqGrouping();
  const versions = state.buildVersions;
  const dense = useViewport() === 'laptop';
  const [buildColW, setBuildColW] = useBuildColWidth();
  const [boqView, setBoqView] = useState<'cards' | 'list'>('cards');
  const [mobileSearch, setMobileSearch] = useState('');

  // Highlight a row whenever its status group changes (lock, unlock, or an edit that
  // moves it between Needs attention / In progress / Locked & complete). The highlight
  // holds until the user hovers the row to confirm its new place.
  const prevStatusRef = useRef<Map<string, RowStatus>>(new Map());
  useEffect(() => {
    const prev = prevStatusRef.current;
    const next = new Map<string, RowStatus>();
    let moved: { id: string; status: RowStatus } | null = null;
    for (const it of activeCat?.items ?? []) {
      const s = rowStatus(it);
      next.set(it.id, s);
      const before = prev.get(it.id);
      if (before && before !== s) moved = { id: it.id, status: s };
    }
    prevStatusRef.current = next;
    if (!moved) return;
    if (grouping.grouped && grouping.collapsed.includes(moved.status)) grouping.toggleCollapsed(moved.status);
    flashWhenReady(moved.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCat]);

  // Clear search when category changes
  useEffect(() => { setMobileSearch(''); }, [state.activeCategoryId]);
  // A "go to" a BOQ row must not be hidden by a search filter
  useFocusRecord(['boq'], () => setMobileSearch(''));

  // Excel-style fast entry: focus the new row's Description as soon as it renders
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(null);
  const [autoWizardId, setAutoWizardId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingFocusId || isMobile) return;
    if (!document.querySelector(`tr[data-item-id="${window.CSS.escape(pendingFocusId)}"]`)) return;
    focusRowCell(pendingFocusId, 'desc');
    setPendingFocusId(null);
  });
  const isBoqCategory = state.categories.some(c => c.id === state.activeCategoryId);
  const addItemRef = useRef<() => void>(() => {});
  useEffect(() => {
    const h = () => { if (isBoqCategory && activeWinRef.current) addItemRef.current(); };
    window.addEventListener(ADD_ITEM_EVENT, h);
    return () => window.removeEventListener(ADD_ITEM_EVENT, h);
  }, [isBoqCategory]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } })
  );

  // Latest state, so back-to-back updates in one handler (e.g. size then rate) build on each other
  const latestRef = useRef(state);
  latestRef.current = state;

  const commit = (partial: Partial<AppState>) => {
    latestRef.current = { ...latestRef.current, ...partial };
    onChange(partial);
  };

  /* ---- Item CRUD ---- */
  const updateItem = (itemId: string, updates: Partial<EstimateItem> & { _rateOverridden?: boolean }, material?: Material) => {
    const latest = latestRef.current;
    const newCats = latest.categories.map(cat => ({
      ...cat,
      items: cat.items.map(it => {
        if (it.id !== itemId) return it;
        const ov = { ...it.overrides };
        if ('qty' in updates && updates.qty !== undefined) ov.qty = updates.qty;
        if ('rate' in updates && updates.rate !== undefined) ov.rate = updates.rate;
        if ('description' in updates) ov.description = updates.description;
        if ('size' in updates) ov.size = updates.size;
        if ('unit' in updates) ov.unit = updates.unit;
        if ('rateSource' in updates) ov.rateSource = updates.rateSource as RateSource | undefined;
        if ('materialId' in updates) ov.materialId = updates.materialId;
        // Track manual rate overrides
        if (updates._rateOverridden === true) ov.rateOverridden = true;
        else if (updates._rateOverridden === false) delete ov.rateOverridden;
        // When rate is set via auto-link (rateSource provided), clear rateOverridden
        if ('rateSource' in updates && updates.rateSource && !updates._rateOverridden) delete ov.rateOverridden;
        return { ...it, ...updates, overrides: ov };
      }),
    }));

    // v3.26: live recalculation of every formula that links to this row (follows chains)
    const partial: Partial<AppState> = { categories: 'qty' in updates || 'qtyFormula' in updates ? recalcDependents(newCats, [itemId]) : newCats };

    // If a material was selected, increment description use count
    if (material && updates.description) {
      const updatedMat = incrementDescriptionUse(material, updates.description);
      partial.materials = (latest.materials || []).map(m => m.id === updatedMat.id ? updatedMat : m);
    }

    latestRef.current = { ...latest, ...partial };
    onChange(partial);
  };

  /** Save a new size alias to a material */
  const saveSizeToMaterial = (materialId: string, size: string) => {
    const mats = latestRef.current.materials || [];
    commit({
      materials: mats.map(m => {
        if (m.id !== materialId) return m;
        // Don't add if already exists
        if (m.sizeAliases.some(s => s.label.toLowerCase() === size.toLowerCase())) return m;
        return {
          ...m,
          sizeAliases: [...m.sizeAliases, {
            id: `sa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            label: size,
            useCount: 0,
          }],
        };
      }),
    });
  };

  /** Save a new description alias to a material */
  const saveDescriptionAlias = (materialId: string, alias: string) => {
    const mats = latestRef.current.materials || [];
    commit({
      materials: mats.map(m => {
        if (m.id !== materialId) return m;
        if (m.descriptionAliases.some(a => a.label.toLowerCase() === alias.toLowerCase())) return m;
        return {
          ...m,
          descriptionAliases: [...m.descriptionAliases, {
            id: `da_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            label: alias,
            useCount: 1,
          }],
        };
      }),
    });
  };

  /** Save or update a price entry in the price database */
  const savePriceEntry = (entry: PriceEntry, materialId?: string) => {
    const db = latestRef.current.priceDatabase || [];
    const existing = db.find(p => p.id === entry.id);
    if (existing) {
      commit({ priceDatabase: db.map(p => p.id === entry.id ? { ...p, ...entry } : p) });
    } else {
      commit({ priceDatabase: [...db, entry] });
    }
    if (materialId) {
      const mats = latestRef.current.materials || [];
      commit({ materials: mats.map(m => m.id === materialId && !m.priceEntryIds.includes(entry.id) ? { ...m, priceEntryIds: [...m.priceEntryIds, entry.id] } : m) });
    }
  };

  /** Refresh all BOQ links: unlink stale, update rates, auto-link unlinked */
  const refreshLinks = () => {
    const db = latestRef.current.priceDatabase || [];
    const dbById = new Map(db.map(p => [p.id, p]));
    // Build lookup for auto-linking: key = desc|normSize
    const dbByDescSize = new Map<string, PriceEntry>();
    for (const p of db) {
      const key = `${p.description.toLowerCase().trim()}|${normalizeSize(p.size)}`;
      // prefer entries with a rate > 0
      const existing = dbByDescSize.get(key);
      if (!existing || (existing.rate === 0 && p.rate > 0)) {
        dbByDescSize.set(key, p);
      }
    }

    let unlinked = 0;
    let updated = 0;
    let autoLinked = 0;

    const newCats = latestRef.current.categories.map(cat => ({
      ...cat,
      items: cat.items.map(it => {
        const src = it.overrides?.rateSource || it.rateSource;
        const entryId = (src as RateSource | undefined)?.priceEntryId;

        if (entryId) {
          const dbEntry = dbById.get(entryId);
          if (!dbEntry) {
            // Stale link — price entry was deleted
            unlinked++;
            const ov = { ...it.overrides };
            delete ov.rateSource;
            return { ...it, rateSource: undefined, unlinked: true, overrides: ov };
          } else if (dbEntry.rate !== it.rate && dbEntry.rate > 0) {
            // Rate changed in database
            updated++;
            const ov = { ...it.overrides, rate: dbEntry.rate };
            return { ...it, rate: dbEntry.rate, overrides: ov };
          }
          return it;
        }

        // No rateSource — try auto-link
        if (it.description?.trim()) {
          const key = `${it.description.toLowerCase().trim()}|${normalizeSize(it.size || '')}`;
          const match = dbByDescSize.get(key);
          if (match) {
            autoLinked++;
            const newSrc: RateSource = { priceEntryId: match.id, supplierName: match.supplierName, quoteRef: match.quoteRef };
            const mat = findMaterialByDescription(it.description, latestRef.current.materials || []);
            const ov = { ...it.overrides, rate: match.rate > 0 ? match.rate : it.rate, rateSource: newSrc, materialId: mat?.id };
            return {
              ...it,
              rate: match.rate > 0 ? match.rate : it.rate,
              rateSource: newSrc,
              materialId: mat?.id || it.materialId,
              unlinked: false,
              overrides: ov,
            };
          }
        }

        return it;
      }),
    }));

    // Collect all BOQ descriptions+sizes for orphan detection
    const boqKeys = new Set<string>();
    for (const cat of newCats) {
      for (const it of cat.items) {
        if (it.description?.trim()) {
          boqKeys.add(`${it.description.toLowerCase().trim()}|${normalizeSize(it.size || '')}`);
        }
      }
    }

    // Move orphaned zero-rate entries to recycle bin
    const orphans: PriceEntry[] = [];
    const keptDb: PriceEntry[] = [];
    for (const p of db) {
      if (p.rate === 0 && !boqKeys.has(`${p.description.toLowerCase().trim()}|${normalizeSize(p.size)}`)) {
        orphans.push(p);
      } else {
        keptDb.push(p);
      }
    }

    const partial: Partial<AppState> = { categories: newCats };
    if (orphans.length > 0) {
      partial.priceDatabase = keptDb;
      partial.recycleBin = [...(state.recycleBin || []), ...orphans];
    }

    // Count incomplete materials (zero valid price entries)
    const finalDb = partial.priceDatabase || db;
    const finalDbIds = new Set(finalDb.map(p => p.id));
    const incompleteMats = (latestRef.current.materials || []).filter(m =>
      (m.priceEntryIds || []).filter(id => finalDbIds.has(id)).length === 0
    );

    onChange(partial);

    const parts: string[] = [];
    if (updated) parts.push(`${updated} updated`);
    if (unlinked) parts.push(`${unlinked} unlinked`);
    if (autoLinked) parts.push(`${autoLinked} auto-linked`);
    if (orphans.length) parts.push(`${orphans.length} recycled`);
    if (incompleteMats.length) parts.push(`${incompleteMats.length} incomplete material${incompleteMats.length !== 1 ? 's' : ''}`);
    const msg = parts.length > 0 ? `Refreshed: ${parts.join(', ')}` : 'All links are up to date';
    toast.success(msg);
    notify('info', msg, { category: 'system' });
  };

  /** Create a new material and link a BOQ item to it — marked incomplete for wizard completion */
  const createAndLinkMaterial = (itemId: string, name: string) => {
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
      incomplete: true,
      completedSteps: { description: true, size: false, unit: false, rate: false },
    };
    const updatedCats = latestRef.current.categories.map(cat => ({
      ...cat,
      items: cat.items.map(it => it.id === itemId
        ? { ...it, materialId: newMat.id, unlinked: false, overrides: { ...it.overrides, materialId: newMat.id } }
        : it),
    }));
    commit({ materials: [...(latestRef.current.materials || []), newMat], categories: updatedCats });
  };

  /** Create a full material with size, unit, and price entry linkage (used by PriceSuggest extended flow) */
  const createMaterialFull = (name: string, group: string, size: string, unit: string, priceEntryId?: string): Material => {
    const newMat: Material = {
      id: `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      group,
      unit: unit || 'ea',
      weight: 0,
      descriptionAliases: [{ id: `da_${Date.now()}`, label: name, useCount: 1 }],
      sizeAliases: size ? [{ id: `sa_${Date.now()}`, label: size, useCount: 1 }] : [],
      priceEntryIds: priceEntryId ? [priceEntryId] : [],
      defaultSize: size || '',
      defaultRate: 0,
    };
    commit({ materials: [...(latestRef.current.materials || []), newMat] });
    return newMat;
  };

  /** Find the material linked to an item */
  const getItemMaterial = (item: EstimateItem): Material | null => {
    const matId = item.overrides?.materialId || item.materialId;
    if (matId) {
      const mat = (state.materials || []).find(m => m.id === matId);
      if (mat) return mat;
    }
    // Fallback: try to find by description
    return findMaterialByDescription(item.description, state.materials || []);
  };

  const duplicateCategory = (catId: string) => {
    const cat = state.categories.find(c => c.id === catId);
    if (!cat) return;
    const newId = `cat_${Date.now()}`;
    const newCat = {
      ...cat,
      id: newId,
      label: `${cat.label} (Copy)`,
      items: cat.items.map(it => ({
        ...it,
        id: `${it.id}_dup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        categoryId: newId,
        overrides: { ...it.overrides },
      })),
    };
    const idx = state.categories.findIndex(c => c.id === catId);
    const newCats = [...state.categories];
    newCats.splice(idx + 1, 0, newCat);
    onChange({ categories: newCats, activeCategoryId: newId });
  };

  const duplicateItem = (itemId: string) => {
    const newCats = state.categories.map(cat => {
      const idx = cat.items.findIndex(it => it.id === itemId);
      if (idx === -1) return cat;
      const orig = cat.items[idx];
      const dup = {
        ...orig,
        id: `dup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        overrides: { ...orig.overrides },
        locked: false,
      };
      const newItems = [...cat.items];
      newItems.splice(idx + 1, 0, dup);
      return { ...cat, items: newItems };
    });
    onChange({ categories: newCats });
  };

  const moveItemToCategory = (itemId: string, targetCatId: string) => {
    let movedItem: EstimateItem | null = null;
    const withoutItem = state.categories.map(cat => {
      const item = cat.items.find(it => it.id === itemId);
      if (item) movedItem = { ...item, categoryId: targetCatId };
      return { ...cat, items: cat.items.filter(it => it.id !== itemId) };
    });
    if (!movedItem) return;
    const withItem = withoutItem.map(cat =>
      cat.id === targetCatId ? { ...cat, items: [...cat.items, movedItem!] } : cat
    );
    onChange({ categories: withItem });
  };

  const addItem = () => {
    const newId = `custom_${Date.now()}`;
    setPendingFocusId(newId);
    if (!isMobile && getWizardAutoOpen()) setAutoWizardId(newId);
    const newCats = state.categories.map(cat => {
      if (cat.id !== activeCat.id) return cat;
      const prefix = state.categories.indexOf(cat) + 1;
      let maxSuffix = 0;
      cat.items.forEach(it => {
        const parts = it.itemNo.split('.');
        if (parts.length === 2) { const s = parseInt(parts[1]); if (!isNaN(s) && s > maxSuffix) maxSuffix = s; }
      });
      return {
        ...cat,
        items: [...cat.items, {
          id: newId, categoryId: cat.id, enabled: true,
          itemNo: `${prefix}.${maxSuffix + 1}`, displayNo: '', description: '',
          size: '-', qty: 0, unit: 'ea', rate: 0, total: 0, overrides: {},
        }],
      };
    });
    onChange({ categories: newCats });
  };
  addItemRef.current = addItem;

  const deleteItem = (itemId: string) => {
    const latest = latestRef.current;
    const rowsBefore = buildRows(latest.categories);
    const kept = latest.categories.map(cat => ({ ...cat, items: cat.items.filter(it => it.id !== itemId) }));
    const { categories, frozen } = freezeLinksTo(kept, [itemId], rowsBefore);
    if (frozen.length) {
      const gone = rowsBefore.find(r => r.id === itemId);
      pushNotification('warning', `Deleted row ${gone?.no ?? ''} was linked by ${frozen.length} qty formula${frozen.length > 1 ? 's' : ''} — kept their last values`, {
        category: 'project',
        details: frozen.map(f => `${f.no} ${f.description}: ${f.formula}`).join('\n'),
      });
    }
    commit({ categories });
  };

  /* ---- Qty formulas: shared lookup for links, hover cards and the @ picker ---- */
  const formulaCtx = useMemo<QtyFormulaCtx>(() => {
    const rows = buildRows(state.categories);
    const fm = new Map<string, string | undefined>();
    state.categories.forEach(c => c.items.forEach(it => fm.set(it.id, it.qtyFormula)));
    return {
      rows,
      byId: new Map(rows.map(r => [r.id, r])),
      deps: dependentsCount(state.categories),
      formulaOf: id => fm.get(id),
      goTo: id => {
        const row = rows.find(r => r.id === id);
        if (!row) return;
        window.dispatchEvent(new Event('wxp:close-item-edit'));
        if (latestRef.current.activeCategoryId !== row.categoryId) onChange({ activeCategoryId: row.categoryId });
        setTimeout(() => {
          const el = document.querySelector<HTMLElement>(`[data-item-id="${window.CSS.escape(id)}"]`);
          if (!el) return;
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('animate-highlight');
          setTimeout(() => el.classList.remove('animate-highlight'), 2200);
        }, 120);
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.categories]);

  const moveItem = (itemId: string, direction: 'up' | 'down') => {
    const items = activeCat.items;
    const idx = items.findIndex(i => i.id === itemId);
    if (idx === -1) return;
    const newIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= items.length) return;
    onChange({ categories: state.categories.map(cat => cat.id === activeCat.id ? { ...cat, items: arrayMove(cat.items, idx, newIdx) } : cat) });
  };

  const moveCategory = (catId: string, direction: 'left' | 'right') => {
    const idx = state.categories.findIndex(c => c.id === catId);
    if (idx === -1) return;
    const newIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (newIdx < 0 || newIdx >= state.categories.length) return;
    onChange({ categories: arrayMove(state.categories, idx, newIdx) });
  };

  const handleItemDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const items = activeCat.items;
    const oldIndex = items.findIndex(i => i.id === active.id);
    const newIndex = items.findIndex(i => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    onChange({ categories: state.categories.map(cat => cat.id === activeCat.id ? { ...cat, items: arrayMove(cat.items, oldIndex, newIndex) } : cat) });
  };

  /* ---- Version CRUD ---- */
  const addVersion = () => {
    const newV: BuildVersion = {
      id: `ver_${Date.now()}`,
      name: `Build ${versions.length + 1}`,
      description: '',
      // Start from the base quantities so you only change what differs
      itemQuantities: Object.fromEntries(state.categories.flatMap(c => c.items.map(it => [it.id, it.qty] as const))),
      itemQtyFormulas: {},
    };
    onChange({ buildVersions: [...versions, newV], activeVersionId: newV.id });
  };
  const addVersionRef = useRef(addVersion);
  addVersionRef.current = addVersion;
  useEffect(() => {
    const h = () => { if (activeWinRef.current) addVersionRef.current(); };
    window.addEventListener('wxp:add-build-version', h);
    return () => window.removeEventListener('wxp:add-build-version', h);
  }, []);

  const deleteVersion = (id: string) => {
    const newVersions = versions.filter(v => v.id !== id);
    onChange({
      buildVersions: newVersions,
      activeVersionId: state.activeVersionId === id ? null : state.activeVersionId,
    });
  };

  const renameVersion = (id: string, name: string) => {
    onChange({ buildVersions: versions.map(v => v.id === id ? { ...v, name } : v) });
  };

  const updateVersionDesc = (id: string, description: string) => {
    onChange({ buildVersions: versions.map(v => v.id === id ? { ...v, description } : v) });
  };

  const updateVersionQty = (versionId: string, itemId: string, qty: number, formula?: string) => {
    onChange({
      buildVersions: versions.map(v => {
        if (v.id !== versionId) return v;
        const f = { ...(v.itemQtyFormulas || {}) };
        if (formula) f[itemId] = formula; else delete f[itemId];
        return { ...v, itemQuantities: { ...v.itemQuantities, [itemId]: qty }, itemQtyFormulas: f, itemQtyManual: { ...(v.itemQtyManual || {}), [itemId]: true } };
      }),
    });
  };

  /** v3.37 — set (or clear with null) one build row's own rate link */
  const updateVersionRate = (versionId: string, itemId: string, link: BuildRateLink | null) => {
    onChange({
      buildVersions: versions.map(v => {
        if (v.id !== versionId) return v;
        const rates = { ...(v.itemRates || {}) };
        const sources = { ...(v.itemRateSources || {}) };
        const refs = { ...(v.itemRateRefs || {}) };
        if (link) {
          rates[itemId] = link.rate;
          sources[itemId] = link.source;
          if (link.priceEntryId || link.supplierName) refs[itemId] = { priceEntryId: link.priceEntryId, supplierName: link.supplierName };
          else delete refs[itemId];
        } else { delete rates[itemId]; delete sources[itemId]; delete refs[itemId]; }
        return { ...v, itemRates: rates, itemRateSources: sources, itemRateRefs: refs };
      }),
    });
  };

  const copyBaseToVersion = (versionId: string) => {
    const quantities: Record<string, number> = {};
    state.categories.forEach(cat => cat.items.forEach(it => { quantities[it.id] = it.qty; }));
    onChange({
      buildVersions: versions.map(v =>
        v.id === versionId ? { ...v, itemQuantities: { ...v.itemQuantities, ...quantities } } : v
      ),
    });
  };

  /* ---- Active version for mobile ---- */
  const openPricingFor = (buildId: string) =>
    window.dispatchEvent(new CustomEvent('wxp:open-build-pricing', { detail: { buildId } }));
  const fillMissingFromBase = (versionId: string) => {
    onChange({
      buildVersions: versions.map(v => {
        if (v.id !== versionId) return v;
        const q = { ...v.itemQuantities };
        state.categories.forEach(c => c.items.forEach(it => { if (!(it.id in q)) q[it.id] = it.qty; }));
        return { ...v, itemQuantities: q };
      }),
    });
    toast.success('Missing quantities filled from base — your changes were kept');
  };
  const missingByBuild = versions.map(v => ({
    v, count: state.categories.reduce((n, c) => n + c.items.filter(it => !(it.id in v.itemQuantities)).length, 0),
  })).filter(x => x.count > 0);
  const activeVersion = versions.find(v => v.id === state.activeVersionId) || null;
  const [pricingOpen, setPricingOpen] = useState(false);
  const [finalOpen, setFinalOpen] = useState(false);
  const finalTotal = useMemo(() => computeFinalList(state), [state]);
  const updateBuild = (id: string, patch: Partial<BuildVersion>) =>
    onChange({ buildVersions: versions.map(v => v.id === id ? { ...v, ...patch } : v) });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    const open = (e: Event) => {
      if (!activeWinRef.current) return;
      const buildId = (e as CustomEvent<{ buildId?: string }>).detail?.buildId;
      const s = latestRef.current;
      const patch: Partial<AppState> = {};
      if (buildId && s.buildVersions.some(v => v.id === buildId)) patch.activeVersionId = buildId;
      if (!s.categories.some(c => c.id === s.activeCategoryId) && s.categories[0]) patch.activeCategoryId = s.categories[0].id;
      const targetId = patch.activeVersionId ?? s.activeVersionId;
      if (!targetId) { toast('Select a build version first, then click Price'); return; }
      if (Object.keys(patch).length) onChangeRef.current(patch);
      setPricingOpen(true);
    };
    window.addEventListener('wxp:open-build-pricing', open);
    return () => window.removeEventListener('wxp:open-build-pricing', open);
  }, []);
  const baseGrand = getGrandTotal(state);

  /** Determine the appropriate print sheet for the current section */
  /* ---- Real-time stale-link check ---- */
  useEffect(() => {
    const db = state.priceDatabase || [];
    const dbById = new Map(db.map(p => [p.id, p]));
    let changed = false;

    const newCats = state.categories.map(cat => ({
      ...cat,
      items: cat.items.map(it => {
        const src = it.overrides?.rateSource || it.rateSource;
        const entryId = (src as RateSource | undefined)?.priceEntryId;
        if (!entryId) return it;

        const dbEntry = dbById.get(entryId);
        if (!dbEntry) {
          // Stale link
          changed = true;
          const ov = { ...it.overrides };
          delete ov.rateSource;
          return { ...it, rateSource: undefined, unlinked: true, overrides: ov };
        }
        if (dbEntry.rate !== it.rate && dbEntry.rate > 0) {
          // Rate changed
          changed = true;
          const ov = { ...it.overrides, rate: dbEntry.rate };
          return { ...it, rate: dbEntry.rate, overrides: ov };
        }
        return it;
      }),
    }));

    if (changed) onChange({ categories: newCats });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.priceDatabase]);

  const getPreviewSheet = (): PrintSheet | null => {
    if (isInvoice) return 'invoice';
    if (isRentInvoice) return 'rentInvoice';
    if (isTimber) return 'timber';
    if (isTakeoff) return 'materials';
    if (isCover) return 'cover';
    if (isDrawings) return 'drawingsPreview';
    if (is3dDraft) return '3dDraft';
    if (isPoster) return 'poster';
    if (isPhotoId) return 'photoId';
    return 'full'; // BOQ categories default to full estimate
  };

  const isBoqView = !isInvoice && !isRentInvoice && !isTimber && !isCover && !isDrawings && !is3dDraft && !isPoster && !isPhotoId && !isCompare && !isDashboard && !isTakeoff;
  const jumpToItem = (id: string) => {
    document.querySelector(`[data-item-id="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <QtyFormulaContext.Provider value={formulaCtx}>
    <div className="h-full min-h-0 flex flex-col overflow-hidden">
      {isMobile ? (
        <CategoryTabs state={state} onChange={onChange} onMoveCategory={moveCategory} onDuplicateCategory={duplicateCategory} phone
          phoneRight={<>
            {/* ⋯ Tools — the computer's toolbar (Preview, Summary, Materials, Refresh Links, Templates, Group, Calc, Print) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="h-9 w-9 shrink-0 rounded-lg grid place-items-center text-muted-foreground hover:bg-muted/60" aria-label="Tools" data-tour="tools"><MoreHorizontal className="w-5 h-5" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-[210px]">
                {onPrintSheet && <DropdownMenuItem className="gap-2 py-2.5 text-sm" onClick={() => { const s2 = getPreviewSheet(); if (s2) onPrintSheet(s2); }}><Printer className="w-4 h-4 text-primary" /> Print / PDF</DropdownMenuItem>}
                {onPrintSheet && isBoqView && <>
                  <DropdownMenuItem className="gap-2 py-2.5 text-sm" onClick={() => onPrintSheet('summary')}><FileText className="w-4 h-4" /> Summary</DropdownMenuItem>
                  <DropdownMenuItem className="gap-2 py-2.5 text-sm" onClick={() => onPrintSheet('materials')}><ListChecks className="w-4 h-4" /> Materials list</DropdownMenuItem>
                </>}
                {isBoqView && <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="gap-2 py-2.5 text-sm" onClick={refreshLinks}><RefreshCw className="w-4 h-4" /> Refresh Links</DropdownMenuItem>
                  <DropdownMenuItem className="gap-2 py-2.5 text-sm" onClick={() => setShowTemplates(true)}><FileText className="w-4 h-4" /> Templates</DropdownMenuItem>
                  <DropdownMenuItem className="gap-2 py-2.5 text-sm" onClick={() => grouping.setGrouped(!grouping.grouped)}><ListTree className="w-4 h-4" /> {grouping.grouped ? 'Number order' : 'Group rows'}</DropdownMenuItem>
                </>}
                {onOpenCalc && <><DropdownMenuSeparator /><DropdownMenuItem className="gap-2 py-2.5 text-sm" onClick={onOpenCalc}><Database className="w-4 h-4" /> Calc</DropdownMenuItem></>}
              </DropdownMenuContent>
            </DropdownMenu>
            {/* View | Edit — always in reach */}
            {!isCompare && !isDashboard && (
              <div role="group" aria-label="View or edit" data-tour="phone-mode" className="flex shrink-0 rounded-lg bg-muted/60 p-0.5">
                <button onClick={() => setPhoneMode('view')} aria-pressed={phoneMode === 'view'} aria-label="View"
                  className={`h-8 px-2 rounded-md flex items-center gap-1 text-xs font-semibold ${phoneMode === 'view' ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground'}`}><Eye className="w-4 h-4" /><span className="hidden min-[380px]:inline">View</span></button>
                <button onClick={() => setPhoneMode('edit')} aria-pressed={phoneMode === 'edit'} aria-label="Edit"
                  className={`h-8 px-2 rounded-md flex items-center gap-1 text-xs font-semibold ${phoneMode === 'edit' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground'}`}><Pencil className="w-4 h-4" /><span className="hidden min-[380px]:inline">Edit</span></button>
              </div>
            )}
          </>} />
      ) : (
        <CategoryTabs state={state} onChange={onChange} onMoveCategory={moveCategory} onDuplicateCategory={duplicateCategory} merged />
      )}

      {/* Preview & Print bar — computer only (the phone has it under ⋯). v5.6: the Take-Off puts these
          tools on its own step row instead, so it has one row of buttons fewer. */}
      {onPrintSheet && !isMobile && !isTakeoff && (
        <div data-tour="page-tools" className="relative flex items-center gap-0.5 px-2.5 py-1 tier-4 shrink-0 overflow-x-auto scrollbar-none [&>*]:shrink-0 [&_button]:whitespace-nowrap">
          <Button variant="ghost" size="sm"
            onClick={() => {
              const s = getPreviewSheet(); if (s) onPrintSheet(s);
            }}
            className="text-xs h-7 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground" data-tour="preview"
          >
            <Eye className="w-3.5 h-3.5" /> Preview
          </Button>
          {!isInvoice && !isRentInvoice && !isTimber && !isCover && !isDrawings && !is3dDraft && !isPoster && !isPhotoId && !isCompare && !isDashboard && !isTakeoff && (
            <>
              <Button variant="ghost" size="sm" onClick={() => onPrintSheet('summary')} title="Open the cost summary print preview" className="text-xs h-7 px-2.5 text-muted-foreground hover:text-foreground">
                Summary
              </Button>
              <Button variant="ghost" size="sm" onClick={() => onPrintSheet('materials')} title="Open the materials list print preview" className="text-xs h-7 px-2.5 text-muted-foreground hover:text-foreground">
                Materials
              </Button>
              <Button variant="ghost" size="sm" onClick={refreshLinks} data-tour="refresh-links" className="text-xs h-7 px-2.5 gap-1.5 text-muted-foreground hover:text-foreground" title="Refresh all BOQ links against the price database">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh Links
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowTemplates(true)} data-tour="templates" className="text-xs h-7 px-2.5 gap-1.5 text-muted-foreground hover:text-foreground" title="BOQ Templates">
                <FileText className="w-3.5 h-3.5" /> Templates
              </Button>
              <Button variant={grouping.grouped ? 'secondary' : 'ghost'} size="sm" data-tour="boq-group" onClick={() => grouping.setGrouped(!grouping.grouped)}
                className={`text-xs h-7 px-2.5 gap-1.5 ${grouping.grouped ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground'}`}
                title={grouping.grouped ? 'Back to number order' : 'Group rows: Locked & complete, In progress, Needs attention, Off'}>
                <ListTree className="w-3.5 h-3.5" /> {grouping.grouped ? 'Grouped' : 'Group'}
              </Button>
            </>
          )}
          <div className="flex-1" />
          {!isMobile && isBoqView && <CategoryProgressInline items={activeCat.items} onJumpToUnlinked={jumpToItem} />}
          {onOpenCalc && (
            <Button variant="ghost" size="sm" onClick={onOpenCalc} data-tour="calc" className="text-xs h-7 gap-1.5 px-2.5 text-muted-foreground hover:text-foreground" title="Material Calculation">
              <Database className="w-3.5 h-3.5" /> Calc
            </Button>
          )}
          {onToggleSplit && (
            <Button variant={splitActive ? 'secondary' : 'ghost'} size="sm" onClick={onToggleSplit} data-tour="split-view"
              className={`text-xs h-7 gap-1.5 px-2.5 shrink-0 whitespace-nowrap ${splitActive ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground'}`}
              title={splitActive ? 'Close split preview' : 'Split screen: editor + print preview'}>
              <Columns className="w-3.5 h-3.5" /> {splitActive ? 'Close Split' : 'Split View'}
            </Button>
          )}
          <Button variant="ghost" size="sm"
            onClick={() => {
              const s = getPreviewSheet(); if (s) onPrintSheet(s);
            }}
            className="text-xs h-7 gap-1.5 px-2.5 text-primary hover:text-primary/80 hover:bg-primary/10" data-tour="print-pdf"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </Button>
        </div>
      )}

      {(isMobile || !onPrintSheet) && isBoqView && <CategoryProgressBar items={activeCat.items} onJumpToUnlinked={jumpToItem} />}

      {isMobile && phoneMode === 'view' && PHONE_PREVIEW_PAGES.includes(state.activeCategoryId) ? (
        <div className="flex-1 min-h-0 overflow-hidden bg-muted/20"><SplitPackagePreview state={state} onChange={onChange} sheet={getPreviewSheet() || 'full'} onClose={() => setPhoneMode('edit')} /></div>
      ) : isDashboard ? <PageSuspense><DashboardView state={state} /></PageSuspense>
       : isTakeoff ? <PageSuspense><TakeoffPage state={state} onChange={onChange} toolbar={!isMobile && onPrintSheet ? (
          <>
            {onOpenCalc && <Button variant="ghost" size="sm" onClick={onOpenCalc} data-tour="calc" className="text-xs h-7 gap-1.5 px-2 text-muted-foreground hover:text-foreground" title="Material Calculation"><Database className="w-3.5 h-3.5" /> Calc</Button>}
            {onToggleSplit && <Button variant={splitActive ? 'secondary' : 'ghost'} size="sm" onClick={onToggleSplit} data-tour="split-view" className={`text-xs h-7 gap-1.5 px-2 ${splitActive ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground'}`} title={splitActive ? 'Close split preview' : 'Split screen: editor + print preview'}><Columns className="w-3.5 h-3.5" /> {splitActive ? 'Close Split' : 'Split'}</Button>}
            <Button variant="ghost" size="sm" onClick={() => { const sh = getPreviewSheet(); if (sh) onPrintSheet(sh); }} data-tour="print-pdf" className="text-xs h-7 gap-1.5 px-2 text-primary hover:text-primary/80 hover:bg-primary/10" title="Preview and print / save as PDF"><Printer className="w-3.5 h-3.5" /> Print / PDF</Button>
          </>
        ) : undefined} /></PageSuspense>
       : is3dDraft ? <div className="h-full overflow-auto p-3"><DraftSketchEditor state={state} onChange={onChange} onOpenPrintPreview={() => onPrintSheet?.('3dDraft')} /></div>
       : isDrawings ? <div className="h-full overflow-auto p-3"><DrawingRegister drawings={mergedDrawings(state)} projectName={state.project.name} onChange={drawings => onChange(applyDrawingsChange(state, drawings))} onPrintSheet={onPrintSheet || (() => {})} titleBlock={state.titleBlock} paperSize={state.paperSize} project={state.project} state={state} onStateChange={onChange} /></div>
       : isPoster ? <div className="h-full overflow-auto"><PageSuspense><PosterEditor state={state} onChange={onChange} onPrintSheet={onPrintSheet} /></PageSuspense></div>
       : isPhotoId ? <div className="h-full overflow-auto"><PageSuspense><PhotoIdEditor state={state} onChange={onChange} onPrintSheet={onPrintSheet} /></PageSuspense></div>
       : isCover ? <PageSuspense><CoverPageEditor state={state} onChange={onChange} onPrintSheet={onPrintSheet} /></PageSuspense>
       : isInvoice ? <PageSuspense><InvoiceEditor state={state} onChange={onChange} /></PageSuspense>
       : isRentInvoice ? <PageSuspense><RentInvoiceEditor state={state} onChange={onChange} /></PageSuspense>
       : isTimber ? <PageSuspense><TimberTab state={state} onChange={onChange} /></PageSuspense>
       : isCompare ? <PageSuspense><SupplierCompare state={state} onChange={onChange} /></PageSuspense>
       : (
        <>
          {/* Build versions bar — compare builds of the same project */}
          {(!isMobile || versions.length === 0) && (
            <div data-tour="builds" className="flex items-center gap-1.5 px-3 py-1 border-b border-border/40 shrink-0 overflow-x-auto">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground shrink-0 mr-1">Builds</span>
              {versions.length > 0 && (() => {
                const active = !state.activeVersionId;
                return (
                  <button onClick={() => onChange({ activeVersionId: null })} title="Base build"
                    className={`flex items-center gap-1.5 px-2.5 h-7 rounded-md text-[11px] font-medium shrink-0 border transition-colors ${active ? 'bg-primary/10 text-primary border-primary/40' : 'text-muted-foreground border-border/50 hover:bg-muted'}`}>
                    Base <span className="font-mono text-foreground/80">{CURRENCY_FORMAT(baseGrand)}</span>
                  </button>
                );
              })()}
              {versions.map(v => {
                const total = getVersionGrandTotal(state, v);
                const diff = total - baseGrand;
                const active = state.activeVersionId === v.id;
                return (
                  <div key={v.id} className={`flex items-center shrink-0 rounded-md border transition-colors ${active ? 'bg-primary/10 border-primary/40' : 'border-border/50'}`}>
                    <button onClick={() => onChange({ activeVersionId: v.id })} title={v.description || v.name}
                      className={`flex items-center gap-1.5 pl-2.5 pr-1.5 h-7 text-[11px] font-medium rounded-l-md ${active ? 'text-primary' : 'text-muted-foreground hover:bg-muted'}`}>
                      {v.name}
                      {v.supplierName && <span className="text-[9px] px-1 rounded bg-success/15 text-success">{v.supplierName}</span>}
                      <span className="font-mono text-foreground/80">{CURRENCY_FORMAT(total)}</span>
                      {Math.abs(diff) >= 0.005 && (
                        <span className={`font-mono text-[10px] ${diff > 0 ? 'text-warning' : 'text-success'}`}>
                          {diff > 0 ? '+' : '−'}{CURRENCY_FORMAT(Math.abs(diff))}
                        </span>
                      )}
                    </button>
                    <button data-tour="build-pricing" onClick={() => openPricingFor(v.id)} title={`Price ${v.name}`}
                      className="flex items-center gap-1 h-7 px-2 text-[11px] font-medium text-primary border-l border-border/50 hover:bg-primary/10 rounded-r-md">
                      <Tag className="w-3 h-3" /> Price {v.name}
                    </button>
                  </div>
                );
              })}
              <Button size="sm" variant="outline" className="h-7 text-[11px] gap-1 px-2 shrink-0" onClick={addVersion}>
                <Plus className="w-3 h-3" /> Build version
              </Button>
              <Button data-tour="final-list" size="sm" variant={finalTotal.rows.length ? 'default' : 'outline'} className="h-7 text-[11px] gap-1 px-2 shrink-0" onClick={() => setFinalOpen(true)}
                title="Compare hardwares and pick the cheapest price for every locked row">
                <Trophy className="w-3 h-3" /> Final List{finalTotal.rows.length > 0 && <span className="font-mono">{CURRENCY_FORMAT(finalTotal.finalGrand)}</span>}
              </Button>
              {(() => {
                const help = versions.length === 0
                  ? "Add a build to try different quantities or price it from another hardware's quote — it starts as a copy of the base"
                  : "Pick a build, then Price it from another hardware's quote, or change its quantities in its column. The base never changes.";
                return isMobile && versions.length === 0
                  ? <span className="text-[10px] text-muted-foreground truncate">{help}</span>
                  : (
                    <TooltipProvider delayDuration={150}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button type="button" className="text-muted-foreground hover:text-foreground shrink-0 p-0.5 rounded" aria-label="About builds">
                            <Info className="w-3.5 h-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-xs text-xs">{help}</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  );
              })()}
              {!isMobile && missingByBuild.map(({ v, count }) => (
                <div key={v.id} data-tour="build-missing" className="flex items-center gap-1.5 h-7 pl-2 pr-0.5 ml-1 rounded-md border border-warning/40 bg-warning/10 text-[11px] shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0" />
                  <span className="text-foreground whitespace-nowrap"><b>{v.name}</b>: {count} missing qty — using base</span>
                  <Button size="sm" className="h-6 text-[11px] px-2" onClick={() => fillMissingFromBase(v.id)}>Fill from base</Button>
                </div>
              ))}
            </div>
          )}
          {isMobile && missingByBuild.length > 0 && (
            <div data-tour="build-missing" className="flex flex-col gap-1 px-3 py-1.5 border-b border-warning/30 bg-warning/10 shrink-0">
              {missingByBuild.map(({ v, count }) => (
                <div key={v.id} className="flex items-center gap-2 text-[11px]">
                  <AlertTriangle className="w-3.5 h-3.5 text-warning shrink-0" />
                  <span className="text-foreground flex-1 min-w-0 truncate"><b>{v.name}</b> is missing quantities for {count} item{count === 1 ? '' : 's'} — showing base qty for now</span>
                  <Button size="sm" className="h-6 text-[11px] px-2 shrink-0" onClick={() => fillMissingFromBase(v.id)}>Fill from base</Button>
                </div>
              ))}
            </div>
          )}
          {/* Mobile version tabs */}
          {isMobile && versions.length > 0 && (
            <div data-tour="builds"><MobileVersionTabs
              versions={versions} activeVersionId={state.activeVersionId}
              onSelect={id => onChange({ activeVersionId: id })}
              onAdd={addVersion} onDelete={deleteVersion} onRename={renameVersion}
              onUpdateDesc={updateVersionDesc} onCopyBase={copyBaseToVersion}
            /></div>
          )}
          {isMobile && versions.length > 0 && (
            <div className="px-3 pt-1.5">
              <Button data-tour="final-list" size="sm" variant="outline" className="w-full h-8 text-xs gap-1" onClick={() => setFinalOpen(true)}>
                <Trophy className="w-3.5 h-3.5" /> Final List — best price{finalTotal.rows.length > 0 && ` · ${CURRENCY_FORMAT(finalTotal.finalGrand)}`}
              </Button>
            </div>
          )}
          {isMobile && activeVersion && (
            <div className="px-3 py-1.5 border-b border-border/40">
              <Button data-tour="build-pricing" size="sm" className="w-full h-8 text-xs gap-1" onClick={() => setPricingOpen(true)}>
                <Tag className="w-3.5 h-3.5" /> Price {activeVersion.name} (new quote, add/remove items)
              </Button>
            </div>
          )}
          <FinalListDialog open={finalOpen} onOpenChange={setFinalOpen} state={state} onChange={onChange} />
          {activeVersion && (
            <BuildPricingDialog open={pricingOpen} onOpenChange={setPricingOpen} state={state}
              version={activeVersion} onUpdate={patch => updateBuild(activeVersion.id, patch)} />
          )}

          {isMobile ? (
            /* ---- Mobile: Compact spreadsheet rows + popup edit ---- */
            <>
              {/* Search bar */}
              <div data-tour="mobile-search" className="px-1.5 py-1 shrink-0">
                <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-8" role="search">
                  <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  <input
                    value={mobileSearch}
                    onChange={e => setMobileSearch(e.target.value)}
                    placeholder="Search items..."
                    aria-label="Search BOQ items"
                    className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                  />
                  {mobileSearch && (
                    <button onClick={() => setMobileSearch('')} className="text-muted-foreground hover:text-foreground" aria-label="Clear search">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <MobileSpreadsheetView
                mode={phoneMode}
                items={activeCat.items}
                searchTerm={mobileSearch}
                onMoveItem={moveItem}
                onUpdateItem={(id, u, mat) => updateItem(id, u, mat)}
                onDeleteItem={deleteItem}
                onDuplicateItem={duplicateItem}
                onMoveItemToCategory={moveItemToCategory}
                categories={state.categories}
                highlightedItemId={highlightedItemId}
                activeVersion={activeVersion}
                onVersionQtyChange={activeVersion ? (itemId, qty, f) => updateVersionQty(activeVersion.id, itemId, qty, f) : undefined}
                priceDatabase={state.priceDatabase}
                materials={state.materials}
                getItemMaterial={getItemMaterial}
                onSaveSize={saveSizeToMaterial}
                onSaveAlias={saveDescriptionAlias}
                onCreateAndLink={(itemId, name) => createAndLinkMaterial(itemId, name)}
                categoryColor={activeCatColor}
                onSavePriceEntry={savePriceEntry}
                onCreateMaterial={createMaterialFull}
                autoEditId={pendingFocusId}
                onAutoEditDone={() => setPendingFocusId(null)}
              />
            </>
          ) : (
            /* ---- Desktop: Table layout ---- */
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleItemDragEnd}>
            <SortableContext items={activeCat.items.map(i => i.id)} strategy={verticalListSortingStrategy}>
            <div className="flex-1 min-h-0 overflow-auto overscroll-contain pb-16" data-boq-scroll="">
              <div>
                <table data-tour="boq-table" className={`w-full text-xs min-w-[640px] boq-table ${dense ? 'boq-dense' : ''}`}>
                  <thead className="sticky top-0 bg-card z-10 sticky-header-shadow">
                    <tr className="text-muted-foreground border-b border-border text-[10px] uppercase tracking-wider [&>th]:align-bottom"
                      style={{ backgroundColor: activeCatColor + '12' }}>
                      <th className="w-8 py-2" style={{ borderLeft: `3px solid ${activeCatColor}` }} data-tour="col-drag"></th>
                      <th className="w-10 py-2 text-center font-semibold" data-tour="col-on">ON</th>
                      <th className="w-12 py-2 text-left font-semibold" data-tour="col-num">#</th>
                      <th className="py-2 text-left min-w-[120px] font-semibold" data-tour="col-desc">Description</th>
                      <th className="w-36 py-2 text-left font-semibold" data-tour="col-size">Size</th>
                      <th className="w-24 py-2 pr-1 text-right font-semibold" data-tour="col-qty">Qty</th>
                      <th className="w-20 py-2 pl-2 text-left font-semibold">Unit</th>
                      <th className="w-24 py-2 pr-3 text-right font-semibold whitespace-nowrap" data-tour="col-rate">{dense ? 'Rate' : 'Rate (K)'}</th>
                      <th className={`${dense ? 'w-24' : 'w-32'} py-2 text-right font-semibold whitespace-nowrap`} data-tour="col-total">{dense ? 'Total' : 'Total (K)'}</th>
                      {versions.map((ver, vi) => (
                        <th key={ver.id} colSpan={3} style={{ width: buildColW, minWidth: buildColW }} className={`relative pt-1 pb-2 pl-3 text-center border-l-[3px] border-primary/40 normal-case tracking-normal ${state.activeVersionId === ver.id ? 'bg-primary/10' : ''}`}>
                          {vi === 0 && <BuildSplitter width={buildColW} onChange={setBuildColW} />}
                          <div className="flex items-center justify-center gap-1 pb-0.5">
                            <VersionColumnHeader version={ver} onRename={renameVersion} onUpdateDesc={updateVersionDesc}
                              onDelete={deleteVersion} onCopyBase={copyBaseToVersion} />
                            {ver.supplierName && <span className="text-[9px] px-1.5 py-0.5 rounded bg-success/15 text-success font-medium truncate max-w-[110px]" title={`Priced from ${ver.supplierName}'s quote`}>{ver.supplierName}</span>}
                            <button data-tour="build-col-price" onClick={() => openPricingFor(ver.id)}
                              className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded border border-primary/40 text-primary hover:bg-primary/10">
                              <Tag className="w-2.5 h-2.5" /> Price
                            </button>
                            <span className="text-muted-foreground cursor-help" role="img" title="Grey = same as base. Rows that follow the base estimate are shown in grey; only rows that differ are coloured." aria-label="Grey means same as base">
                              <Info className="w-3 h-3" />
                            </span>
                          </div>
                          <div className="grid grid-cols-3 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                            <span className="text-right pr-1">Qty</span><span className="text-right pr-1">Rate</span><span className="text-right pr-1">Total</span>
                          </div>
                        </th>
                      ))}
                      <th className="w-8 py-2">
                        <button onClick={addVersion} className="text-muted-foreground hover:text-primary" aria-label="Add Build Version" title="Add build version" data-tour="add-build-col">
                          <Plus className="w-3.5 h-3.5 mx-auto" />
                        </button>
                      </th>
                      <th className="w-10 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {(grouping.grouped ? groupItems(activeCat.items) : [{ key: null as RowStatus | null, label: '', items: activeCat.items }]).map(sec => (
                      <Fragment key={sec.key || 'all'}>
                        {sec.key && (
                          <tr className="boq-group-row"><td colSpan={11 + versions.length * 3} className="!p-0">
                            <BoqGroupHeader status={sec.key} label={sec.label} count={sec.items.length}
                              collapsed={grouping.collapsed.includes(sec.key)} onToggle={() => grouping.toggleCollapsed(sec.key!)} />
                          </td></tr>
                        )}
                    {!(sec.key && grouping.collapsed.includes(sec.key)) && sec.items.map(item => (
                      <SortableItemRow key={item.id} item={item}
                        dragDisabled={grouping.grouped}
                        onUpdate={(u, mat) => updateItem(item.id, u, mat)} onDelete={() => deleteItem(item.id)}
                        onDuplicate={() => duplicateItem(item.id)}
                        onMoveToCategory={(catId) => moveItemToCategory(item.id, catId)}
                        categories={state.categories}
                        highlighted={highlightedItemId === item.id}
                        autoOpenWizard={autoWizardId === item.id}
                        onWizardAutoOpened={() => setAutoWizardId(null)}
                        versions={versions}
                        activeVersionId={state.activeVersionId}
                        onVersionQtyChange={(verId, qty, f) => updateVersionQty(verId, item.id, qty, f)}
                        onVersionRateChange={(verId, link) => updateVersionRate(verId, item.id, link)}
                        priceDatabase={state.priceDatabase}
                        materials={state.materials}
                        getItemMaterial={getItemMaterial}
                        onSaveSize={saveSizeToMaterial}
                        onSaveAlias={saveDescriptionAlias}
                        onCreateAndLink={(itemId, name) => createAndLinkMaterial(itemId, name)}
                        categoryColor={activeCatColor}
                        onSavePriceEntry={savePriceEntry}
                        onCreateMaterial={createMaterialFull}
                      />
                    ))}
                      </Fragment>
                    ))}
                    {activeCat.items.length === 0 && (
                      <tr><td colSpan={11 + versions.length * 3} className="py-16 text-center">
                        <div className="text-sm font-medium text-foreground">No items in {activeCat.label} yet</div>
                        <div className="text-xs text-muted-foreground mt-1 mb-3">The project total includes your other categories. Add the first item for this one.</div>
                        <Button size="sm" className="gap-1" onClick={addItem}><Plus className="w-3.5 h-3.5" /> Add item</Button>
                      </td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            </SortableContext>
            </DndContext>
          )}

          {/* Bottom bar with totals */}
          <BottomBar
            activeCat={activeCat} state={state} isMobile={isMobile}
            versions={versions} activeVersion={activeVersion}
            onAddItem={addItem} onAddVersion={addVersion} onChange={onChange}
            boqView={boqView} onBoqViewChange={setBoqView}
          />
        </>
      )}
      {showTemplates && (
        <TemplatesDialog
          open={showTemplates}
          onOpenChange={setShowTemplates}
          currentCategories={state.categories}
          onLoadTemplate={(cats) => onChange({ categories: cats, activeCategoryId: cats[0]?.id })}
        />
      )}
    </div>
    </QtyFormulaContext.Provider>
  );
}

/* ---- Inline progress (desktop toolbar): text on the right + slim 2px line along the toolbar's bottom edge ---- */
function CategoryProgressInline({ items, onJumpToUnlinked }: { items: EstimateItem[]; onJumpToUnlinked?: (id: string) => void }) {
  const total = items.length;
  if (total === 0) return null;
  const locked = items.filter(it => it.locked).length;
  const unlinkedItems = items.filter(it => it.unlinked === true);
  const pct = Math.round((locked / total) * 100);
  const complete = pct === 100;
  return (
    <>
      <span className="text-[10px] text-muted-foreground whitespace-nowrap flex items-center gap-1 px-2 shrink-0">
        {complete && <Check className="w-3 h-3 shrink-0 text-success" />}
        <span className="font-mono text-foreground">{locked}/{total}</span> locked
        {!complete && <span>· {pct}%</span>}
      </span>
      {unlinkedItems.length > 0 && (
        <button onClick={() => onJumpToUnlinked?.(unlinkedItems[0].id)} title="Jump to next unlinked item"
          className="flex items-center gap-1 text-[10px] text-warning hover:text-warning/80 whitespace-nowrap pr-2 shrink-0">
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span className="font-mono font-semibold">{unlinkedItems.length}</span> unlinked
        </button>
      )}
      <div className="absolute left-0 right-0 bottom-0 h-[2px] bg-muted pointer-events-none" aria-hidden="true">
        <div className={`h-full transition-all ${complete ? 'bg-success' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
      </div>
    </>
  );
}

/* ---- Category Progress Bar ---- */
function CategoryProgressBar({ items, onJumpToUnlinked }: { items: EstimateItem[]; onJumpToUnlinked?: (id: string) => void }) {
  const total = items.length;
  const locked = items.filter(it => it.locked).length;
  const unlinkedItems = items.filter(it => it.unlinked === true);
  const unlinkedCount = unlinkedItems.length;
  if (total === 0) return null;
  const pct = Math.round((locked / total) * 100);
  const complete = pct === 100;

  return (
    <div className="flex items-center gap-2.5 px-3 py-1.5 shrink-0 tier-4">
      <Progress value={pct} className={`h-1.5 flex-1 ${complete ? 'progress-success' : ''}`} />
      <span className="text-[10px] text-muted-foreground whitespace-nowrap flex items-center gap-1">
        {complete && <Check className="w-3 h-3 shrink-0 text-success" />}
        <span className="font-mono text-foreground">{locked}/{total}</span> locked
        {!complete && <span className="text-muted-foreground">· {pct}%</span>}
      </span>
      {unlinkedCount > 0 && (
        <button
          onClick={() => { if (onJumpToUnlinked && unlinkedItems[0]) onJumpToUnlinked(unlinkedItems[0].id); }}
          className="flex items-center gap-1 text-[10px] text-warning hover:text-warning/80 transition-colors ml-1 whitespace-nowrap"
          title="Jump to next unlinked item"
        >
          <AlertTriangle className="w-3 h-3 shrink-0" />
          <span className="font-mono font-semibold">{unlinkedCount}</span> unlinked
        </button>
      )}
    </div>
  );
}

/* ---- Overall progress helper ---- */
function useOverallProgress(categories: { items: EstimateItem[] }[]) {
  let total = 0, locked = 0;
  categories.forEach(cat => {
    total += cat.items.length;
    locked += cat.items.filter(it => it.locked).length;
  });
  const pct = total > 0 ? Math.round((locked / total) * 100) : 0;
  return { total, locked, pct, complete: total > 0 && locked === total };
}

/* ---- Version Column Header (desktop) ---- */
function VersionColumnHeader({ version, onRename, onUpdateDesc, onDelete, onCopyBase }: {
  version: BuildVersion;
  onRename: (id: string, name: string) => void;
  onUpdateDesc: (id: string, desc: string) => void;
  onDelete: (id: string) => void;
  onCopyBase: (id: string) => void;
}) {
  const [editing, setEditing] = useState<'name' | 'desc' | null>(null);
  const [editVal, setEditVal] = useState('');

  const startEdit = (type: 'name' | 'desc') => {
    setEditVal(type === 'name' ? version.name : version.description);
    setEditing(type);
  };

  const confirmEdit = () => {
    if (editing === 'name' && editVal.trim()) onRename(version.id, editVal.trim());
    if (editing === 'desc') onUpdateDesc(version.id, editVal.trim());
    setEditing(null);
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1 px-1">
        <input value={editVal} onChange={e => setEditVal(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditing(null); }}
          className="bg-transparent text-[10px] outline-none border-b border-primary w-[70px] text-foreground" autoFocus
          aria-label={editing === 'name' ? 'Version name' : 'Version description'}
          placeholder={editing === 'name' ? 'Version name' : 'Description'} />
        <button onClick={confirmEdit} className="text-primary" aria-label="Confirm"><Check className="w-3 h-3" /></button>
        <button onClick={() => setEditing(null)} className="text-muted-foreground" aria-label="Cancel"><X className="w-3 h-3" /></button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-0.5 px-1">
      <span className="text-[10px] font-semibold text-foreground truncate max-w-[150px]" title={version.description || version.name}>
        {version.name}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="text-muted-foreground hover:text-foreground" aria-label={`Options for ${version.name}`}><MoreVertical className="w-3 h-3" /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="text-xs">
          <DropdownMenuItem onClick={() => startEdit('name')}><Pencil className="w-3 h-3 mr-1.5" /> Rename</DropdownMenuItem>
          <DropdownMenuItem onClick={() => startEdit('desc')}><FileEdit className="w-3 h-3 mr-1.5" /> Edit Description</DropdownMenuItem>
          <DropdownMenuItem onClick={() => onCopyBase(version.id)}><Copy className="w-3 h-3 mr-1.5" /> Copy Base Quantities</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => onDelete(version.id)} className="text-destructive"><Trash2 className="w-3 h-3 mr-1.5" /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/* ---- Mobile Version Tabs ---- */
function MobileVersionTabs({ versions, activeVersionId, onSelect, onAdd, onDelete, onRename, onUpdateDesc, onCopyBase }: {
  versions: BuildVersion[]; activeVersionId: string | null;
  onSelect: (id: string | null) => void; onAdd: () => void;
  onDelete: (id: string) => void; onRename: (id: string, name: string) => void;
  onUpdateDesc: (id: string, desc: string) => void; onCopyBase: (id: string) => void;
}) {
  const [editing, setEditing] = useState<{ id: string; field: 'name' | 'desc'; value: string } | null>(null);

  const startEdit = (ver: BuildVersion, field: 'name' | 'desc') => {
    setEditing({ id: ver.id, field, value: field === 'name' ? ver.name : ver.description });
  };

  const confirmEdit = () => {
    if (!editing) return;
    if (editing.field === 'name' && editing.value.trim()) onRename(editing.id, editing.value.trim());
    if (editing.field === 'desc') onUpdateDesc(editing.id, editing.value.trim());
    setEditing(null);
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1.5 tier-4 shrink-0 px-2 py-1.5">
        <span className="text-[10px] text-muted-foreground shrink-0">{editing.field === 'name' ? 'Name:' : 'Desc:'}</span>
        <input
          value={editing.value}
          onChange={e => setEditing({ ...editing, value: e.target.value })}
          onKeyDown={e => { if (e.key === 'Enter') confirmEdit(); if (e.key === 'Escape') setEditing(null); }}
          className="flex-1 bg-transparent text-xs outline-none border-b border-primary text-foreground min-w-0"
          autoFocus
          aria-label={editing.field === 'name' ? 'Version name' : 'Version description'}
          placeholder={editing.field === 'name' ? 'Version name' : 'Description (optional)'}
        />
        <button onClick={confirmEdit} className="text-primary shrink-0 min-w-[28px] min-h-[28px] flex items-center justify-center" aria-label="Confirm"><Check className="w-3.5 h-3.5" /></button>
        <button onClick={() => setEditing(null)} className="text-muted-foreground shrink-0 min-w-[28px] min-h-[28px] flex items-center justify-center" aria-label="Cancel"><X className="w-3.5 h-3.5" /></button>
      </div>
    );
  }

  return (
    <div className="flex items-center tier-4 overflow-x-auto shrink-0">
      <button onClick={() => onSelect(null)}
        className={`px-3 py-1.5 text-[10px] font-medium whitespace-nowrap border-b-2 min-h-[32px] ${!activeVersionId ? 'border-primary text-primary' : 'border-transparent text-muted-foreground'}`}
        aria-pressed={!activeVersionId}>
        Base
      </button>
      {versions.map(ver => (
        <div key={ver.id} className={`flex items-center border-b-2 shrink-0 ${ver.id === activeVersionId ? 'border-primary' : 'border-transparent'}`}>
          <button onClick={() => onSelect(ver.id)}
            className={`px-2 py-1.5 text-[10px] font-medium whitespace-nowrap min-h-[32px] ${ver.id === activeVersionId ? 'text-primary' : 'text-muted-foreground'}`}
            aria-pressed={ver.id === activeVersionId}>
            {ver.name}
          </button>
          {ver.id === activeVersionId && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="text-muted-foreground hover:text-foreground mr-1" aria-label={`Options for ${ver.name}`}><MoreVertical className="w-3 h-3" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="text-xs">
                <DropdownMenuItem onClick={() => startEdit(ver, 'name')}><Pencil className="w-3 h-3 mr-1.5" /> Rename</DropdownMenuItem>
                <DropdownMenuItem onClick={() => startEdit(ver, 'desc')}><FileEdit className="w-3 h-3 mr-1.5" /> Edit Description</DropdownMenuItem>
                <DropdownMenuItem onClick={() => onCopyBase(ver.id)}><Copy className="w-3 h-3 mr-1.5" /> Copy Base Qty</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => onDelete(ver.id)} className="text-destructive"><Trash2 className="w-3 h-3 mr-1.5" /> Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      ))}
      <button onClick={onAdd} className="px-2 py-1.5 text-muted-foreground hover:text-primary shrink-0 min-h-[32px]" aria-label="Add version">
        <Plus className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/* ---- Desktop Sortable Row ---- */
function SortableItemRow({ item, dragDisabled, onUpdate, onDelete, onDuplicate, onMoveToCategory, categories, highlighted, versions, activeVersionId, onVersionQtyChange, onVersionRateChange, priceDatabase, materials, getItemMaterial, onSaveSize, onSaveAlias, onCreateAndLink, categoryColor, onSavePriceEntry, onCreateMaterial, autoOpenWizard, onWizardAutoOpened }: {
  activeVersionId?: string | null;
  autoOpenWizard?: boolean; onWizardAutoOpened?: () => void;
  item: EstimateItem; dragDisabled?: boolean; onUpdate: (u: Partial<EstimateItem>, mat?: Material) => void; onDelete: () => void;
  onDuplicate: () => void; onMoveToCategory: (catId: string) => void; categories: { id: string; label: string }[];
  highlighted?: boolean;
  versions: BuildVersion[]; onVersionQtyChange: (verId: string, qty: number, formula?: string) => void;
  onVersionRateChange: (verId: string, link: BuildRateLink | null) => void;
  priceDatabase: PriceEntry[];
  materials?: Material[];
  getItemMaterial: (item: EstimateItem) => Material | null;
  onSaveSize: (materialId: string, size: string) => void;
  onSaveAlias: (materialId: string, alias: string) => void;
  onCreateAndLink?: (itemId: string, name: string) => void;
  categoryColor: string;
  onSavePriceEntry?: (entry: PriceEntry, materialId?: string) => void;
  onCreateMaterial?: (name: string, group: string, size: string, unit: string, priceEntryId?: string) => Material | undefined;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: dragDisabled });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: 'relative' as const,
    zIndex: isDragging ? 10 : undefined,
  };
  const hasOverride = ['qty', 'rate', 'description', 'size', 'unit'].some(k => k in item.overrides);
  const isLocked = item.locked ?? false;
  const rowRef = useRef<HTMLTableRowElement>(null);
  const itemMaterial = getItemMaterial(item);
  const isUnlinked = item.unlinked === true;
  const [ratePulse, setRatePulse] = useState(false);
  const [linkRateSignal, setLinkRateSignal] = useState(0);
  const dense = useViewport() === 'laptop';
  const [wizardOpen, setWizardOpen] = useState(false);
  const linkFlow = useLinkConfirm(item, priceDatabase, onUpdate, { onChangeRequested: () => { setWizardOpen(false); setLinkRateSignal(n => n + 1); }, onSaveAlias });
  const requestLink = linkFlow.requestLink;

  // My Links: confirmed rate for this exact description + size
  const confirmedLinks = useConfirmedLinks();
  const myLink = useMemo(() => item.description?.trim() ? confirmedLinks.find(l => linkMatches(l, item.description, item.size || '')) : undefined, [confirmedLinks, item.description, item.size]);
  const myLinkDiffers = !!myLink && Math.abs(myLink.rate - item.rate) > 0.005;
  const myLinkUpdates = (): Partial<EstimateItem> => ({ rate: myLink!.rate, unlinked: false, rateSource: { priceEntryId: myLink!.priceEntryId || '', supplierName: myLink!.supplier || '', quoteRef: '' } });
  const autoAppliedRef = useRef<string>('');
  useEffect(() => {
    if (!myLink || !myLinkDiffers || isLocked || item.overrides?.rateOverridden) return;
    const s = getMyLinksSettings();
    if (!s.sourceOfTruth) return;
    const sig = `${myLink.id}|${myLink.updatedAt}|${item.rate}`;
    if (autoAppliedRef.current === sig) return;
    autoAppliedRef.current = sig;
    if (s.autoConfirm) { onUpdate(myLinkUpdates()); setRatePulse(true); setTimeout(() => setRatePulse(false), 3000); }
    else requestLink(myLinkUpdates());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myLink?.id, myLink?.updatedAt, myLinkDiffers]);

  useEffect(() => {
    if (highlighted && rowRef.current) rowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlighted]);

  // Excel-style keys: Tab / Shift+Tab across Description → Size → Qty → Unit → Rate; Enter or Tab on Rate → new row
  const handleRowKeys = (e: React.KeyboardEvent<HTMLTableRowElement>) => {
    const t = e.target as HTMLElement;
    const td = t.closest<HTMLElement>('[data-cell]');
    if (!td || !e.currentTarget.contains(td)) return; // ignore keys inside portal popups
    const col = td.dataset.cell;
    const onRateTrigger = col === 'rate' && t.hasAttribute('data-cell-trigger');
    if (e.key === 'Tab') {
      e.preventDefault(); e.stopPropagation();
      if (!moveCell(t, e.shiftKey ? -1 : 1) && !e.shiftKey && col === 'rate') window.dispatchEvent(new Event(ADD_ITEM_EVENT));
      t.blur();
    } else if (e.key === 'Enter' && onRateTrigger && !e.ctrlKey && !e.metaKey) {
      e.preventDefault(); e.stopPropagation();
      window.dispatchEvent(new Event(ADD_ITEM_EVENT));
    } else if (e.key === 'F2' && onRateTrigger) {
      e.preventDefault(); t.click();
    }
  };

  return (
    <tr ref={(node) => { setNodeRef(node); (rowRef as React.MutableRefObject<HTMLTableRowElement | null>).current = node; }}
      style={style} {...attributes} data-item-id={item.id} onKeyDownCapture={handleRowKeys}
      className={`group/row border-b border-border/50 hover:bg-muted/30 ${!item.enabled ? 'row-off' : ''} ${isLocked && item.enabled ? 'row-complete' : ''} ${!isLocked && item.enabled ? 'row-open' : ''} ${item.enabled && !isLocked && rowHasWarning(item) ? 'row-warn' : ''} ${hasOverride && !isLocked ? 'override-amber' : ''} ${highlighted ? 'animate-highlight' : ''} ${isUnlinked ? 'bg-warning/5' : ''} ${ratePulse || linkFlow.pulse ? 'bg-success/10 ring-2 ring-inset ring-success/60 transition-all duration-500' : ''}`}>
      <td data-tour="row-drag" className={`py-1.5 px-1 text-center ${isLocked || dragDisabled ? '' : 'cursor-grab'}`} {...(isLocked || dragDisabled ? {} : listeners)}
        title={dragDisabled ? 'Drag to reorder is off while rows are grouped — switch Group off to reorder' : undefined}
        style={{ borderLeft: isLocked && item.enabled ? '3px solid hsl(var(--success))' : isUnlinked ? '3px dashed hsl(var(--warning))' : `3px solid ${categoryColor}` }}>
        {isLocked || dragDisabled ? <GripVertical className="w-3.5 h-3.5 text-muted-foreground/20 mx-auto" /> : <GripVertical className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground mx-auto" />}
      </td>
      <td className="text-center py-1.5 px-1"><Switch data-tour="row-switch" checked={item.enabled} onCheckedChange={v => onUpdate({ enabled: v })} className="scale-75" disabled={isLocked} aria-label={`Include item ${item.itemNo ?? ''} in estimate`} data-category-color style={item.enabled ? { '--switch-color': categoryColor } as React.CSSProperties : undefined} /></td>
      <td className="py-1.5 text-muted-foreground font-mono">
        <div className="flex items-center gap-1" data-tour="row-number">
          <span>{item.displayNo || item.itemNo}</span>
          {item.takeoffKey && <Ruler className="w-3 h-3 text-primary shrink-0" aria-label="Quantity from the take-off"><title>Quantity follows the take-off</title></Ruler>}
          <button onClick={() => onUpdate({ locked: !isLocked })} className={`min-w-[24px] min-h-[24px] flex items-center justify-center ${isLocked ? (item.enabled ? 'lock-badge' : 'text-warning hover:text-warning/80') : 'text-muted-foreground hover:text-foreground'}`} aria-label={isLocked ? 'Unlock item' : 'Lock item'}>
            {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          </button>
          <StickyNote note={item.stickyNote} onChange={n => onUpdate({ stickyNote: n })} />
        </div>
      </td>
      <td data-cell="desc" title={dense && item.description ? item.description : undefined} className="py-1.5 focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring rounded-sm">
        <div className="flex items-center gap-1">
          {isLocked ? (
            <EditableCell value={item.description} onChange={v => onUpdate({ description: v })} disabled={true} />
          ) : (
            <PriceSuggest
              value={item.description}
              onChange={v => onUpdate({ description: v })}
              onSelect={(entry, mat) => requestLink({
                description: entry.description,
                size: entry.size,
                unit: entry.unit,
                rate: entry.rate,
                materialId: mat?.id,
                unlinked: false,
                rateSource: { priceEntryId: entry.id, supplierName: entry.supplierName, quoteRef: entry.quoteRef },
              }, mat)}
              priceDatabase={priceDatabase}
              materials={materials}
              disabled={isLocked}
              className="text-xs"
              onSaveAliasToMaterial={onSaveAlias}
              onSavePriceEntry={onSavePriceEntry}
              onCreateMaterial={onCreateMaterial}
              openLinkRateSignal={linkRateSignal}
            />
          )}
          {!isLocked && (
            <ItemStepWizard itemName={item.description} disabled={isLocked}
              open={wizardOpen} onOpenChange={setWizardOpen}
              autoOpen={autoOpenWizard} onAutoOpened={onWizardAutoOpened}
              linkPanel={linkFlow.inline}
              description={
            <PriceSuggest
              value={item.description}
              onChange={v => onUpdate({ description: v })}
              onSelect={(entry, mat) => requestLink({
                description: entry.description,
                size: entry.size,
                unit: entry.unit,
                rate: entry.rate,
                materialId: mat?.id,
                unlinked: false,
                rateSource: { priceEntryId: entry.id, supplierName: entry.supplierName, quoteRef: entry.quoteRef },
              }, mat)}
              priceDatabase={priceDatabase}
              materials={materials}
              disabled={isLocked}
              className="text-xs"
              onSaveAliasToMaterial={onSaveAlias}
              onSavePriceEntry={onSavePriceEntry}
              onCreateMaterial={onCreateMaterial}
            />
              }
              size={
        <MaterialSizeDropdown
          value={item.size}
          onChange={v => onUpdate({ size: v })}
          material={itemMaterial}
          allMaterials={materials}
          priceDatabase={priceDatabase}
onRateUnconfirmed={() => onUpdate(item.overrides?.rateOverridden ? { rateSource: undefined, unlinked: true } : { rate: 0, rateSource: undefined, unlinked: true })}
          currentRate={item.rate}
          onAddPriceEntry={onSavePriceEntry ? (sz, rate, desc) => {
            const entry: PriceEntry = { id: `pe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, description: desc || itemMaterial?.name || item.description, size: sz, unit: item.unit, rate, supplierName: 'Manual', quoteRef: '', quoteDate: new Date().toISOString().slice(0, 10), keywords: [], aliases: [] };
            onSavePriceEntry(entry, itemMaterial?.id);
            onUpdate({ size: sz, ...(item.overrides?.rateOverridden ? {} : { rate }), rateSource: { priceEntryId: entry.id, supplierName: entry.supplierName, quoteRef: '' }, unlinked: false });
          } : undefined}
          onRateResolved={(rate, source) => { onUpdate(item.overrides?.rateOverridden ? { rateSource: source, unlinked: false } : { rate, rateSource: source, unlinked: false }); setRatePulse(true); setTimeout(() => setRatePulse(false), 2000); }}
          description={item.description}
          onLinkEntry={(e, sz) => {
            if (itemMaterial && !itemMaterial.priceEntryIds.includes(e.id)) onSavePriceEntry?.(e, itemMaterial.id);
            onUpdate({ size: sz, ...(item.overrides?.rateOverridden ? {} : { rate: e.rate }), rateSource: { priceEntryId: e.id, supplierName: e.supplierName, quoteRef: e.quoteRef }, unlinked: false });
          }}
          onSaveSize={itemMaterial ? (sz) => onSaveSize(itemMaterial.id, sz) : undefined}
          disabled={isLocked}
          width="w-[160px]"
        />
              }
              rate={
          <RateSearchDropdown
            value={item.rate}
            onChange={v => onUpdate({ rate: v, _rateOverridden: true } as any)}
            onSelectRate={(rate, source, materialId) => requestLink({
              rate,
              rateSource: source,
              ...(materialId ? { materialId, unlinked: false } : {}),
            }, materialId ? (materials || []).find(m => m.id === materialId) : undefined)}
            description={item.description}
            size={item.size}
            priceDatabase={priceDatabase}
            materials={materials}
            linkedMaterial={itemMaterial}
            rateSource={item.overrides?.rateSource || item.rateSource}
            disabled={isLocked}
            onCreateMaterial={onCreateAndLink ? (name) => onCreateAndLink(item.id, name) : undefined}
            onLinkMaterial={materialId => onUpdate({ materialId, unlinked: false })}
          />
              }
              summary={<div className="space-y-1.5">
                <div className="grid grid-cols-[70px_1fr] gap-x-2 gap-y-1">
                  <span className="text-muted-foreground">Description</span><span className="truncate">{item.description || '—'}</span>
                  <span className="text-muted-foreground">Size</span><span>{item.size || '—'}</span>
                  <span className="text-muted-foreground">Qty</span><span className="font-mono tabular-nums">{item.qty} {item.unit}</span>
                  <span className="text-muted-foreground">Rate</span><span className="font-mono tabular-nums whitespace-nowrap">{CURRENCY_FORMAT(item.rate)}{(item.overrides?.rateSource || item.rateSource)?.supplierName ? ` · ${(item.overrides?.rateSource || item.rateSource)!.supplierName}` : ''}</span>
                  <span className="text-muted-foreground">Total</span><span className="font-mono tabular-nums font-semibold whitespace-nowrap">{CURRENCY_FORMAT(item.total)}</span>
                </div>
                {item.description?.trim() && <button type="button" onClick={() => linkFlow.reviewLink(itemMaterial || undefined)} className="text-primary hover:underline text-[11px]">Review rate link…</button>}
                <div className="text-[10px] text-muted-foreground">Enter = Keep · Esc closes and keeps what you typed</div>
              </div>}
            />
          )}
          {!wizardOpen && linkFlow.dialog}
        </div>
      </td>
      <td data-cell="size" className="py-1.5 focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring rounded-sm">
        <MaterialSizeDropdown
          value={item.size}
          onChange={v => onUpdate({ size: v })}
          material={itemMaterial}
          allMaterials={materials}
          priceDatabase={priceDatabase}
onRateUnconfirmed={() => onUpdate(item.overrides?.rateOverridden ? { rateSource: undefined, unlinked: true } : { rate: 0, rateSource: undefined, unlinked: true })}
          currentRate={item.rate}
          onAddPriceEntry={onSavePriceEntry ? (sz, rate, desc) => {
            const entry: PriceEntry = { id: `pe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, description: desc || itemMaterial?.name || item.description, size: sz, unit: item.unit, rate, supplierName: 'Manual', quoteRef: '', quoteDate: new Date().toISOString().slice(0, 10), keywords: [], aliases: [] };
            onSavePriceEntry(entry, itemMaterial?.id);
            onUpdate({ size: sz, ...(item.overrides?.rateOverridden ? {} : { rate }), rateSource: { priceEntryId: entry.id, supplierName: entry.supplierName, quoteRef: '' }, unlinked: false });
          } : undefined}
          onRateResolved={(rate, source) => { onUpdate(item.overrides?.rateOverridden ? { rateSource: source, unlinked: false } : { rate, rateSource: source, unlinked: false }); setRatePulse(true); setTimeout(() => setRatePulse(false), 2000); }}
          description={item.description}
          onLinkEntry={(e, sz) => {
            if (itemMaterial && !itemMaterial.priceEntryIds.includes(e.id)) onSavePriceEntry?.(e, itemMaterial.id);
            onUpdate({ size: sz, ...(item.overrides?.rateOverridden ? {} : { rate: e.rate }), rateSource: { priceEntryId: e.id, supplierName: e.supplierName, quoteRef: e.quoteRef }, unlinked: false });
          }}
          onSaveSize={itemMaterial ? (sz) => onSaveSize(itemMaterial.id, sz) : undefined}
          disabled={isLocked}
          width="w-[160px]"
        />
      </td>
      <td data-cell="qty" className="py-1.5 pr-1 text-right font-bold focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring rounded-sm"><QtyFormulaCell itemId={item.id} qty={item.qty} formula={item.qtyFormula} error={item.qtyFormulaError} broken={item.qtyFormulaBroken} onCommit={u => onUpdate(u)} disabled={isLocked}
        manual={item.overrides?.qty !== undefined && !!item.autoQty && Math.abs(item.qty - item.autoQty) > 1e-9}
        hint={item.overrides?.qty !== undefined && !!item.autoQty && Math.abs(item.qty - item.autoQty) > 1e-9 ? `Typed over · ${item.takeoffKey ? 'take-off' : 'calculated'} qty is ${item.autoQty} · click to edit` : undefined} /></td>
      <td data-cell="unit" className="py-1.5 text-center focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring rounded-sm">
        <SearchableDropdown title="Unit" value={item.unit} options={UNIT_OPTIONS} onChange={v => onUpdate({ unit: v })} width="w-[120px]" disabled={isLocked} />
      </td>
      <td data-cell="rate" className="py-1.5 pr-3 text-right text-primary focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring rounded-sm">
        <div className="flex items-center justify-end gap-0.5">
          {isUnlinked && (
            <QuickLinkPopup
              materials={materials || []}
              priceDatabase={priceDatabase}
              itemDescription={item.description}
              itemSize={item.size}
              onLink={(updates) => updates.rateSource?.priceEntryId ? requestLink(updates, (materials || []).find(m => m.id === updates.materialId)) : onUpdate(updates)}
              onCreateAndLink={onCreateAndLink ? (name) => onCreateAndLink(item.id, name) : undefined}
            />
          )}
          {/* Rate change indicator — show when material's best price differs from item rate */}
          {itemMaterial && !isLocked && (() => {
            const best = getBestPrice(itemMaterial, priceDatabase);
            if (best && Math.abs(best.rate - item.rate) > 0.005 && !item.overrides?.rateOverridden) {
              return (
                <button
                  onClick={() => onUpdate({ rate: best.rate, rateSource: { priceEntryId: best.entryId, supplierName: best.supplierName, quoteRef: best.quoteRef } })}
                  className="text-warning hover:text-warning/80 shrink-0 p-0.5 rounded hover:bg-warning/10 transition-colors"
                  title={`Price updated: was ${CURRENCY_FORMAT(item.rate)}, now ${CURRENCY_FORMAT(best.rate)} (${best.supplierName}). Click to update.`}
                  aria-label="Update to new price"
                >
                  <AlertTriangle className="w-3 h-3" />
                </button>
              );
            }
            return null;
          })()}
          {(ratePulse || linkFlow.pulse) && <span className="text-[9px] text-success font-semibold animate-pulse shrink-0">●&thinsp;linked</span>}
          {myLinkDiffers && !isLocked && (
            <button
              onClick={() => requestLink(myLinkUpdates())}
              className="text-warning hover:text-warning/80 shrink-0 p-0.5 rounded hover:bg-warning/10 text-[11px] leading-none"
              title={`My Link: ${myLink!.source} – ${CURRENCY_FORMAT(myLink!.rate)}${myLink!.supplier ? ' – ' + myLink!.supplier : ''}. Click to apply.`}
              aria-label="Apply my confirmed link"
            >⭐</button>
          )}
          {!isLocked && item.description?.trim() && (
            <button
              onClick={() => linkFlow.reviewLink(itemMaterial || undefined)}
              className="text-muted-foreground hover:text-primary shrink-0 p-0.5 rounded hover:bg-primary/10 transition-colors"
              title="Link this description to a rate"
              aria-label="Link to rate"
              data-tour="link-rate"
            >
              <LinkRateIcon className="w-3 h-3" />
            </button>
          )}
          <RateSearchDropdown
            value={item.rate}
            onChange={v => onUpdate({ rate: v, _rateOverridden: true } as any)}
            onSelectRate={(rate, source, materialId) => requestLink({
              rate,
              rateSource: source,
              ...(materialId ? { materialId, unlinked: false } : {}),
            }, materialId ? (materials || []).find(m => m.id === materialId) : undefined)}
            description={item.description}
            size={item.size}
            priceDatabase={priceDatabase}
            materials={materials}
            linkedMaterial={itemMaterial}
            rateSource={item.overrides?.rateSource || item.rateSource}
            disabled={isLocked}
            onCreateMaterial={onCreateAndLink ? (name) => onCreateAndLink(item.id, name) : undefined}
            onLinkMaterial={materialId => onUpdate({ materialId, unlinked: false })}
          />
        </div>
      </td>
      <td className={`py-1.5 text-right font-mono font-bold ${dense ? 'text-xs' : 'text-sm'} text-foreground tabular-nums whitespace-nowrap`}>{item.total > 0 ? CURRENCY_FORMAT(item.total) : '—'}</td>
      {/* Version columns */}
      {versions.map(ver => {
        const vQty = getVersionItemQty(ver, item);
        const vTotal = getVersionItemTotal(ver, item);
        const removed = isRemovedInVersion(ver, item.id);
        const vRate = getVersionItemRate(ver, item);
        const changed = removed || Math.abs(vQty - item.qty) > 1e-9 || Math.abs(vRate - item.rate) > 1e-9;
        const qtyChanged = !removed && Math.abs(vQty - item.qty) > 1e-9;
        const qtyManual = !removed && !!ver.itemQtyManual?.[item.id];
        const qtyFlag = qtyChanged || qtyManual;
        const diff = vTotal - (item.enabled ? item.total : 0);
        const tint = changed && !removed ? 'wxp-build-changed' : activeVersionId === ver.id ? 'bg-primary/5' : '';
        return (
          <Fragment key={ver.id}>
            <td data-bcell="qty" data-ver={ver.id} className={`py-1.5 text-right border-l-[3px] pl-3 pr-1 ${changed && !removed ? 'border-l-primary' : 'border-primary/40'} ${tint} ${item.enabled ? '' : 'opacity-40'}`}
              title={removed ? 'Removed in this build' : qtyChanged ? `Changed in this build · was ${item.qty} (base)` : qtyManual ? 'Manually entered in this build' : 'Same as base qty'}>
              <div className={qtyFlag ? '' : '[&_[role=button]]:text-muted-foreground'}>
                <QtyFormulaCell itemId={item.id} cellKey={`ver:${ver.id}:${item.id}`} qty={vQty} formula={ver.itemQtyFormulas?.[item.id]} manual={qtyFlag}
                  hint={qtyChanged ? `Changed in this build · was ${item.qty} (base) · click to edit` : qtyManual ? 'Manually entered in this build · click to edit' : undefined}
                  onCommit={u => u.qty !== undefined ? onVersionQtyChange(ver.id, u.qty, u.qtyFormula) : toast.error(`Qty formula: ${u.qtyFormulaError}`)} disabled={isLocked} />
              </div>
            </td>
            {/* Build columns always show Qty · Rate · Total on desktop */}
            {false ? (
              <td data-bcell="rate" data-ver={ver.id} className={`py-1.5 text-right font-mono px-1 tabular-nums whitespace-nowrap ${item.enabled ? '' : 'opacity-40'} ${tint}`}>
                {removed ? (
                  <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-sans">Removed</span>
                ) : (
                  <>
                    <BuildRateCell ver={ver} item={item} priceDatabase={priceDatabase || []} materials={materials || []} removed={removed} disabled={isLocked}
                      onChange={link => onVersionRateChange(ver.id, link)}
                      compactTotal={{ text: vTotal > 0 ? CURRENCY_FORMAT(vTotal) : '—', changed }} />
                    {changed && item.enabled && Math.abs(diff) >= 0.005 ? (
                      <div className={`text-[10px] font-semibold ${diff > 0 ? 'text-destructive' : 'text-success'}`}>{diff > 0 ? `+${CURRENCY_FORMAT(diff)}` : `−${CURRENCY_FORMAT(-diff)}`}</div>
                    ) : null}
                  </>
                )}
              </td>
            ) : (<>
            <td data-bcell="rate" data-ver={ver.id} className={`py-1.5 text-right font-mono px-1 tabular-nums text-xs whitespace-nowrap ${item.enabled ? '' : 'opacity-40'} ${tint}`}>
              <BuildRateCell ver={ver} item={item} priceDatabase={priceDatabase || []} materials={materials || []} removed={removed} disabled={isLocked}
                onChange={link => onVersionRateChange(ver.id, link)} />
            </td>
            <td className={`py-1.5 text-right font-mono px-1 tabular-nums whitespace-nowrap ${item.enabled ? '' : 'opacity-40'} ${tint}`}>
              {removed ? (
                <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-sans">Removed</span>
              ) : (
                <>
                  <div className={changed ? 'text-foreground font-bold' : 'text-muted-foreground'}>{vTotal > 0 ? CURRENCY_FORMAT(vTotal) : '—'}</div>
                  {changed && item.enabled && Math.abs(diff) >= 0.005 ? (
                    <span className={`inline-block mt-0.5 text-[10px] font-semibold px-1.5 py-px rounded ${diff > 0 ? 'bg-destructive/20 text-destructive' : 'bg-success/20 text-success'}`}>
                      {diff > 0 ? `+${CURRENCY_FORMAT(diff)}` : `−${CURRENCY_FORMAT(-diff)} saved`}
                    </span>
                  ) : null}
                </>
              )}
            </td>
            </>)}
          </Fragment>
        );
      })}
      <td></td>
      <td className="py-1.5 text-center">
        {!isLocked && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="text-muted-foreground hover:text-foreground" aria-label="Item actions" data-tour="row-menu"><MoreVertical className="w-3.5 h-3.5" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="text-xs">
              <DropdownMenuItem onClick={onDuplicate}><Copy className="w-3 h-3 mr-1.5" /> Duplicate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <div className="px-2 py-1 text-[10px] text-muted-foreground font-medium">Move to…</div>
              {categories.filter(c => c.id !== item.categoryId).map(c => (
                <DropdownMenuItem key={c.id} onClick={() => onMoveToCategory(c.id)} className="pl-4">{c.label}</DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-destructive"><Trash2 className="w-3 h-3 mr-1.5" /> Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </td>
    </tr>
  );
}

/* ---- Mobile Spreadsheet View (compact rows + popup edit) ---- */
function MobileSpreadsheetView({ mode = 'view', items, searchTerm, onMoveItem, onUpdateItem, onDeleteItem, onDuplicateItem, onMoveItemToCategory, categories, highlightedItemId, activeVersion, onVersionQtyChange, priceDatabase, materials, getItemMaterial, onSaveSize, onSaveAlias, onCreateAndLink, categoryColor, onSavePriceEntry, onCreateMaterial, autoEditId, onAutoEditDone }: {
  /** 'view' = compact rows like the computer; 'edit' = big tap-friendly cards with a quick Qty stepper */
  mode?: 'view' | 'edit';
  items: EstimateItem[]; searchTerm: string;
  autoEditId?: string | null; onAutoEditDone?: () => void;
  onMoveItem: (id: string, dir: 'up' | 'down') => void;
  onUpdateItem: (id: string, u: Partial<EstimateItem>, mat?: Material) => void;
  onDeleteItem: (id: string) => void;
  onDuplicateItem: (id: string) => void;
  onMoveItemToCategory: (id: string, catId: string) => void;
  categories: { id: string; label: string }[];
  highlightedItemId?: string | null;
  activeVersion: BuildVersion | null;
  onVersionQtyChange?: (itemId: string, qty: number, formula?: string) => void;
  priceDatabase: PriceEntry[];
  materials?: Material[];
  getItemMaterial: (item: EstimateItem) => Material | null;
  onSaveSize: (materialId: string, size: string) => void;
  onSaveAlias: (materialId: string, alias: string) => void;
  onCreateAndLink?: (itemId: string, name: string) => void;
  categoryColor: string;
  onSavePriceEntry?: (entry: PriceEntry, materialId?: string) => void;
  onCreateMaterial?: (name: string, group: string, size: string, unit: string, priceEntryId?: string) => Material | undefined;
}) {
  const [editingItem, setEditingItem] = useState<EstimateItem | null>(null);
  // Jumping to a linked row from a formula card closes the edit card so the highlight is visible
  useEffect(() => {
    const h = () => setEditingItem(null);
    window.addEventListener('wxp:close-item-edit', h);
    return () => window.removeEventListener('wxp:close-item-edit', h);
  }, []);
  // New item: open its edit dialog with Description focused, ready to type
  useEffect(() => {
    if (!autoEditId) return;
    const it = items.find(i => i.id === autoEditId);
    if (!it) return;
    setEditingItem(it);
    onAutoEditDone?.();
    setTimeout(() => document.querySelector<HTMLInputElement>('[role="dialog"] input[aria-label="Material description"]')?.focus(), 250);
  }, [autoEditId, items]);

  const filteredItems = searchTerm
    ? items.filter(it => {
        const s = searchTerm.toLowerCase();
        return (it.description || '').toLowerCase().includes(s) || (it.itemNo || '').toLowerCase().includes(s) || (it.displayNo && it.displayNo.toLowerCase().includes(s));
      })
    : items;
  const grouping = useBoqGrouping();

  return (
    <>
      <div className="flex-1 overflow-auto">
        {/* Compact header */}
        {mode === 'view' && <div className="flex items-center text-[9px] text-muted-foreground uppercase tracking-wider px-2 py-1 border-b border-border/40 bg-muted/20 shrink-0 sticky top-0 z-[5]">
          <span className="w-6 shrink-0">#</span>
          <span className="flex-1 min-w-0">Description</span>
          <span className="w-12 text-right shrink-0">Qty</span>
          <span className="w-14 text-right shrink-0">Rate</span>
          <span className="w-16 text-right shrink-0">Total</span>
        </div>}
        {(grouping.grouped ? groupItems(filteredItems) : [{ key: null as RowStatus | null, label: '', items: filteredItems }]).map(sec => (
          <Fragment key={sec.key || 'all'}>
            {sec.key && <BoqGroupHeader status={sec.key} label={sec.label} count={sec.items.length}
              collapsed={grouping.collapsed.includes(sec.key)} onToggle={() => grouping.toggleCollapsed(sec.key!)} />}
        {!(sec.key && grouping.collapsed.includes(sec.key)) && sec.items.map((item) => {
          const showVersion = activeVersion && onVersionQtyChange;
          const vQty = activeVersion ? getVersionItemQty(activeVersion, item) : 0;
          const vTotal = activeVersion ? getVersionItemTotal(activeVersion, item) : 0;
          const displayTotal = showVersion ? (vTotal > 0 ? CURRENCY_FORMAT(vTotal) : '—') : (item.total > 0 ? CURRENCY_FORMAT(item.total) : '—');
          const isLocked = item.locked ?? false;
          const isUnlinked = item.unlinked === true;
          const hasRateSource = !!(item.overrides?.rateSource || item.rateSource);

          if (mode === 'edit') {
            const q = showVersion ? vQty : item.qty;
            const hasFormula = !showVersion && !!item.qtyFormula;
            const canStep = item.enabled && !isLocked && !hasFormula;
            const setQty = (n: number) => {
              const v = Math.max(0, Math.round(n * 1000) / 1000);
              if (showVersion) onVersionQtyChange!(item.id, v);
              else onUpdateItem(item.id, { qty: v, qtyFormula: undefined, qtyFormulaError: undefined, qtyFormulaBroken: undefined } as Partial<EstimateItem>);
            };
            const stop = (e: React.SyntheticEvent) => e.stopPropagation();
            return (
              <div key={item.id} data-item-id={item.id} role="button" tabIndex={0} data-tour="boq-card"
                onClick={() => setEditingItem(item)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setEditingItem(item); } }}
                aria-label={`${item.displayNo || item.itemNo} ${item.description} — tap to edit`}
                className={`mx-2 my-1.5 rounded-xl border border-border/60 bg-card px-3 py-2.5 shadow-sm active:scale-[0.99] transition-transform cursor-pointer
                  ${!item.enabled ? 'opacity-55' : ''} ${highlightedItemId === item.id ? 'animate-highlight' : ''}`}
                style={{ borderLeft: isLocked && item.enabled ? '4px solid hsl(var(--success))' : isUnlinked ? '4px dashed hsl(var(--warning))' : `4px solid ${categoryColor}` }}>
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground inline-flex items-center gap-1">{item.displayNo || item.itemNo}{item.takeoffKey && <Ruler className="w-3 h-3 text-primary shrink-0" aria-label="Quantity from the take-off"><title>Quantity follows the take-off</title></Ruler>}</span>
                  <div className="flex-1 min-w-0">
                    <div className={`text-sm font-semibold leading-snug line-clamp-2 ${item.description ? '' : 'italic text-muted-foreground'}`}>{item.description || 'Custom Item — tap to fill in'}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
                      {isLocked && <Lock className="w-3 h-3 text-success shrink-0" />}
                      {hasRateSource && <Link2 className="w-3 h-3 text-success shrink-0" />}
                      <span className="truncate">{[item.size && item.size !== '-' ? item.size : '', item.unit].filter(Boolean).join(' · ') || 'No size yet'}</span>
                    </div>
                  </div>
                  <Pencil className="w-4 h-4 text-primary/70 shrink-0 mt-0.5" />
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex items-center rounded-lg border border-border/70 bg-muted/40" onClick={stop} onKeyDown={stop}>
                    <button className="h-9 w-9 grid place-items-center disabled:opacity-30" disabled={!canStep || q <= 0} onClick={() => setQty(q - 1)} aria-label="Less"><Minus className="w-4 h-4" /></button>
                    <span className="min-w-[44px] text-center font-mono text-sm font-bold tabular-nums">{hasFormula && <span className="italic font-serif text-primary/70 mr-0.5">ƒ</span>}{q}</span>
                    <button className="h-9 w-9 grid place-items-center disabled:opacity-30" disabled={!canStep} onClick={() => setQty(q + 1)} aria-label="More"><Plus className="w-4 h-4" /></button>
                  </div>
                  <span className="text-xs text-muted-foreground font-mono">× {item.rate > 0 ? CURRENCY_FORMAT(item.rate) : '—'}</span>
                  <span className="ml-auto font-mono text-sm font-bold">{displayTotal}</span>
                </div>
              </div>
            );
          }

          return (
            <div
              key={item.id}
              data-item-id={item.id}
              role="button"
              tabIndex={0}
              onClick={() => setEditingItem(item)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setEditingItem(item); } }}
              className={`flex items-center px-2 py-1.5 text-[11px] border-b border-border/30 cursor-pointer active:bg-muted/60 transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none
                ${!item.enabled ? 'row-off' : ''}
                ${isLocked && item.enabled ? 'row-complete' : ''}
                ${!isLocked && item.enabled ? 'row-open' : ''}
                ${item.enabled && !isLocked && rowHasWarning(item) ? 'row-warn' : ''}
                ${highlightedItemId === item.id ? 'animate-highlight' : ''}
                ${isUnlinked ? 'bg-warning/5' : ''}`}
              style={{ borderLeft: isLocked && item.enabled ? '3px solid hsl(var(--success))' : isUnlinked ? '3px dashed hsl(var(--warning))' : `3px solid ${categoryColor}` }}
              aria-label={`${item.displayNo || item.itemNo} ${item.description} — tap to edit`}
            >
              <span className="min-w-6 shrink-0 font-mono text-[10px] text-muted-foreground inline-flex items-center gap-0.5">{item.displayNo || item.itemNo}{item.takeoffKey && <Ruler className="w-3 h-3 text-primary shrink-0" aria-label="Quantity from the take-off"><title>Quantity follows the take-off</title></Ruler>}</span>
              <div className="flex-1 min-w-0 flex items-center gap-1">
                {isLocked && <Lock className={`w-2.5 h-2.5 shrink-0 ${item.enabled ? 'text-success' : 'text-warning'}`} />}
                {item.stickyNote?.text && <span className="shrink-0" onKeyDown={e => e.stopPropagation()}><StickyNote size="xs" note={item.stickyNote} onChange={n => onUpdateItem(item.id, { stickyNote: n })} /></span>}
                {hasRateSource && <Link2 className="w-2.5 h-2.5 shrink-0 text-success" />}
                <span className={`truncate ${item.description ? "" : "text-muted-foreground italic"}`}>{item.description || "Custom Item"}</span>
              </div>
              <span className="w-12 relative pl-2.5 text-right shrink-0 font-mono font-bold text-[10px] tabular-nums">
                {!showVersion && item.qtyFormula && <span className={`absolute left-0 italic font-serif ${item.qtyFormulaError ? 'text-destructive' : 'text-primary/60'}`}>ƒ</span>}
                {!showVersion && item.qtyFormulaBroken && <span className="absolute left-0 text-warning">!</span>}
                {showVersion ? vQty : item.qty}
              </span>
              <span className="w-14 text-right shrink-0 font-mono text-primary text-[10px]">
                {item.rate > 0 ? item.rate.toFixed(0) : '—'}
              </span>
              <span className="w-16 text-right shrink-0 font-mono font-bold text-[10px]">
                {displayTotal}
              </span>
            </div>
          );
        })}
          </Fragment>
        ))}
        {filteredItems.length === 0 && items.length > 0 && (
          <div className="text-center text-muted-foreground text-xs py-8">No matching items</div>
        )}
        {items.length === 0 && (
          <div className="text-center text-muted-foreground text-xs py-8">No items yet. Tap "Add" below.</div>
        )}
      </div>

      {/* Popup edit card */}
      {editingItem && (
        <MobileEditDialog open={!!editingItem} onOpenChange={(open) => { if (!open) setEditingItem(null); }}
          title={`${editingItem.displayNo || editingItem.itemNo} — ${editingItem.description}`}>
          <MobileItemEditCard
            item={editingItem}
            items={items}
            onUpdate={(u, mat) => { onUpdateItem(editingItem.id, u, mat); setEditingItem(prev => prev ? { ...prev, ...u } : prev); }}
            onDelete={() => { onDeleteItem(editingItem.id); setEditingItem(null); }}
            onDuplicate={() => { onDuplicateItem(editingItem.id); setEditingItem(null); }}
            onMoveToCategory={(catId) => { onMoveItemToCategory(editingItem.id, catId); setEditingItem(null); }}
            categories={categories}
            onMove={(dir) => { onMoveItem(editingItem.id, dir); }}
            activeVersion={activeVersion}
            onVersionQtyChange={onVersionQtyChange ? (qty, f) => onVersionQtyChange(editingItem.id, qty, f) : undefined}
            priceDatabase={priceDatabase}
            materials={materials}
            getItemMaterial={getItemMaterial}
            onSaveSize={onSaveSize}
            onSaveAlias={onSaveAlias}
            onCreateAndLink={onCreateAndLink}
            categoryColor={categoryColor}
            onSavePriceEntry={onSavePriceEntry}
            onCreateMaterial={onCreateMaterial}
          />
        </MobileEditDialog>
      )}
    </>
  );
}

/* ---- Mobile Item Edit Card (popup content) ---- */
function MobileItemEditCard({ item, items, onUpdate, onDelete, onDuplicate, onMoveToCategory, categories, onMove, activeVersion, onVersionQtyChange, priceDatabase, materials, getItemMaterial, onSaveSize, onSaveAlias, onCreateAndLink, categoryColor, onSavePriceEntry, onCreateMaterial }: {
  item: EstimateItem;
  items: EstimateItem[];
  onUpdate: (u: Partial<EstimateItem>, mat?: Material) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMoveToCategory: (catId: string) => void;
  categories: { id: string; label: string }[];
  onMove: (dir: 'up' | 'down') => void;
  activeVersion: BuildVersion | null;
  onVersionQtyChange?: (qty: number, formula?: string) => void;
  priceDatabase: PriceEntry[];
  materials?: Material[];
  getItemMaterial: (item: EstimateItem) => Material | null;
  onSaveSize: (materialId: string, size: string) => void;
  onSaveAlias: (materialId: string, alias: string) => void;
  onCreateAndLink?: (itemId: string, name: string) => void;
  categoryColor: string;
  onSavePriceEntry?: (entry: PriceEntry, materialId?: string) => void;
  onCreateMaterial?: (name: string, group: string, size: string, unit: string, priceEntryId?: string) => Material | undefined;
}) {
  const isLocked = item.locked ?? false;
  const itemMaterial = getItemMaterial(item);
  const isUnlinked = item.unlinked === true;
  const showVersionQty = activeVersion && onVersionQtyChange;
  const vQty = activeVersion ? getVersionItemQty(activeVersion, item) : 0;
  const idx = items.findIndex(i => i.id === item.id);
  const [mLinkSignal, setMLinkSignal] = useState(0);
  const { requestLink: mRequestLink, dialog: mLinkDialog, pulse: mPulse } = useLinkConfirm(item, priceDatabase, onUpdate, { onSaveAlias, onChangeRequested: () => setMLinkSignal(n => n + 1) });

  return (
    <div className={`space-y-3 text-xs rounded-md transition-all duration-500 ${mPulse ? 'ring-2 ring-success/60 bg-success/5' : ''}`}>
      {mLinkDialog}
      {/* Controls row */}
      <div className="flex items-center gap-1.5">
        <Switch checked={item.enabled} onCheckedChange={v => onUpdate({ enabled: v })} className="scale-75 shrink-0" disabled={isLocked} aria-label={`Include item ${item.itemNo ?? ''} in estimate`}
          data-category-color style={item.enabled ? { '--switch-color': categoryColor } as React.CSSProperties : undefined} />
        <span className="font-mono text-muted-foreground">{item.displayNo || item.itemNo}</span>
        {item.takeoffKey && <Ruler className="w-3 h-3 text-primary shrink-0" aria-label="Quantity from the take-off"><title>Quantity follows the take-off</title></Ruler>}
        <button onClick={() => onUpdate({ locked: !isLocked })}
          className={`min-w-[28px] min-h-[28px] flex items-center justify-center shrink-0 ${isLocked ? 'text-warning' : 'text-muted-foreground'}`}
          aria-label={isLocked ? 'Unlock' : 'Lock'}>
          {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
        </button>
        <div className="flex-1" />
        {!isLocked && (
          <>
            <button onClick={() => onMove('up')} disabled={idx <= 0} className="min-w-[28px] min-h-[28px] flex items-center justify-center text-muted-foreground disabled:opacity-20" aria-label="Move item up"><ChevronUp className="w-4 h-4" /></button>
            <button onClick={() => onMove('down')} disabled={idx >= items.length - 1} className="min-w-[28px] min-h-[28px] flex items-center justify-center text-muted-foreground disabled:opacity-20" aria-label="Move item down"><ChevronDown className="w-4 h-4" /></button>
            <button onClick={onDuplicate} className="min-w-[28px] min-h-[28px] flex items-center justify-center text-muted-foreground" aria-label="Duplicate item"><Copy className="w-3.5 h-3.5" /></button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="min-w-[28px] min-h-[28px] flex items-center justify-center text-muted-foreground" aria-label="Move to category"><ChevronRight className="w-3.5 h-3.5" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="text-xs">
                {categories.filter(c => c.id !== item.categoryId).map(c => (
                  <DropdownMenuItem key={c.id} onClick={() => onMoveToCategory(c.id)}>{c.label}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <button onClick={onDelete} className="min-w-[28px] min-h-[28px] flex items-center justify-center text-destructive/70" aria-label="Delete item"><Trash2 className="w-3.5 h-3.5" /></button>
          </>
        )}
      </div>

      {/* Description */}
      <div>
        <label className="text-[9px] text-muted-foreground uppercase tracking-wide block mb-1">Description</label>
        <PriceSuggest
          openLinkRateSignal={mLinkSignal}
          value={item.description}
          onChange={v => onUpdate({ description: v })}
          onSelect={(entry, mat) => mRequestLink({
            description: entry.description, size: entry.size, unit: entry.unit, rate: entry.rate,
            materialId: mat?.id, unlinked: false,
            rateSource: { priceEntryId: entry.id, supplierName: entry.supplierName, quoteRef: entry.quoteRef },
          }, mat)}
          priceDatabase={priceDatabase} materials={materials} disabled={isLocked}
          className="text-sm font-medium"
          onSaveAliasToMaterial={onSaveAlias}
          onSavePriceEntry={onSavePriceEntry}
          onCreateMaterial={onCreateMaterial}
        />
      </div>

      {/* Size */}
      <div>
        <label className="text-[9px] text-muted-foreground uppercase tracking-wide block mb-1">Size</label>
        <MaterialSizeDropdown
          value={item.size} onChange={v => onUpdate({ size: v })}
          material={itemMaterial} allMaterials={materials} priceDatabase={priceDatabase}
onRateUnconfirmed={() => onUpdate(item.overrides?.rateOverridden ? { rateSource: undefined, unlinked: true } : { rate: 0, rateSource: undefined, unlinked: true })}
          currentRate={item.rate}
          onAddPriceEntry={onSavePriceEntry ? (sz, rate, desc) => {
            const entry: PriceEntry = { id: `pe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, description: desc || itemMaterial?.name || item.description, size: sz, unit: item.unit, rate, supplierName: 'Manual', quoteRef: '', quoteDate: new Date().toISOString().slice(0, 10), keywords: [], aliases: [] };
            onSavePriceEntry(entry, itemMaterial?.id);
            onUpdate({ size: sz, ...(item.overrides?.rateOverridden ? {} : { rate }), rateSource: { priceEntryId: entry.id, supplierName: entry.supplierName, quoteRef: '' }, unlinked: false });
          } : undefined}
          onRateResolved={(rate, source) => onUpdate(item.overrides?.rateOverridden ? { rateSource: source, unlinked: false } : { rate, rateSource: source, unlinked: false })}
          description={item.description}
          onLinkEntry={(e, sz) => {
            if (itemMaterial && !itemMaterial.priceEntryIds.includes(e.id)) onSavePriceEntry?.(e, itemMaterial.id);
            onUpdate({ size: sz, ...(item.overrides?.rateOverridden ? {} : { rate: e.rate }), rateSource: { priceEntryId: e.id, supplierName: e.supplierName, quoteRef: e.quoteRef }, unlinked: false });
          }}
          onSaveSize={itemMaterial ? (sz) => onSaveSize(itemMaterial.id, sz) : undefined}
          disabled={isLocked} width="w-full"
        />
      </div>

      {/* 2x2 grid: Qty, Unit, Rate, Total */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-muted/40 rounded-lg px-3 py-2">
          <div className="text-[9px] text-muted-foreground uppercase tracking-wide mb-1">
            {showVersionQty ? <span className="text-primary">{activeVersion!.name} Qty</span> : 'Qty'}
          </div>
          <div className="min-h-[28px] font-bold text-base">
            {showVersionQty
              ? <QtyFormulaCell variant="mobile" itemId={item.id} cellKey={`ver:${activeVersion!.id}:${item.id}`} qty={vQty} formula={activeVersion!.itemQtyFormulas?.[item.id]}
                  manual={!!activeVersion!.itemQtyManual?.[item.id] || Math.abs(vQty - item.qty) > 1e-9}
                  onCommit={u => u.qty !== undefined ? onVersionQtyChange!(u.qty, u.qtyFormula) : toast.error(`Qty formula: ${u.qtyFormulaError}`)} disabled={isLocked} />
              : <QtyFormulaCell variant="mobile" itemId={item.id} qty={item.qty} formula={item.qtyFormula} error={item.qtyFormulaError} broken={item.qtyFormulaBroken} onCommit={u => onUpdate(u)} disabled={isLocked}
                  manual={item.overrides?.qty !== undefined && !!item.autoQty && Math.abs(item.qty - item.autoQty) > 1e-9} />
            }
          </div>
        </div>
        <div className="bg-muted/40 rounded-lg px-3 py-2">
          <div className="text-[9px] text-muted-foreground uppercase tracking-wide mb-1">Unit</div>
          <div className="min-h-[28px] flex items-center">
            <SearchableDropdown title="Unit" value={item.unit} options={UNIT_OPTIONS} onChange={v => onUpdate({ unit: v })} width="w-full" disabled={isLocked} />
          </div>
        </div>
        <div className="bg-muted/40 rounded-lg px-3 py-2">
          <div className="text-[9px] text-muted-foreground uppercase tracking-wide mb-1">Rate (K)</div>
          <div className="min-h-[28px] flex items-center text-primary gap-1">
            {isUnlinked && (
              <QuickLinkPopup materials={materials || []} priceDatabase={priceDatabase}
                itemDescription={item.description} itemSize={item.size}
                onLink={(updates) => updates.rateSource?.priceEntryId ? mRequestLink(updates, (materials || []).find(m => m.id === updates.materialId)) : onUpdate(updates)}
                onCreateAndLink={onCreateAndLink ? (name) => onCreateAndLink(item.id, name) : undefined}
              />
            )}
            <RateSearchDropdown
              value={item.rate}
              onChange={v => onUpdate({ rate: v, _rateOverridden: true } as any)}
              onSelectRate={(rate, source, materialId) => mRequestLink({
                rate,
                rateSource: source,
                ...(materialId ? { materialId, unlinked: false } : {}),
              }, materialId ? (materials || []).find(m => m.id === materialId) : undefined)}
              description={item.description}
              size={item.size}
              priceDatabase={priceDatabase}
              materials={materials}
              linkedMaterial={itemMaterial}
              rateSource={item.overrides?.rateSource || item.rateSource}
              disabled={isLocked}
              onCreateMaterial={onCreateAndLink ? (name) => onCreateAndLink(item.id, name) : undefined}
              onLinkMaterial={materialId => onUpdate({ materialId, unlinked: false })}
            />
          </div>
        </div>
        <div className="bg-muted/40 rounded-lg px-3 py-2">
          <div className="text-[9px] text-muted-foreground uppercase tracking-wide mb-1">Total (K)</div>
          <div className="min-h-[28px] flex items-center font-mono font-bold text-base text-foreground">
            {item.total > 0 ? CURRENCY_FORMAT(item.total) : '—'}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---- Bottom Bar ---- */
function BottomBar({ activeCat, state, isMobile, versions, activeVersion, onAddItem, onAddVersion, onChange }: {
  activeCat: { items: EstimateItem[]; id: string; label: string };
  state: AppState; isMobile: boolean;
  versions: BuildVersion[]; activeVersion: BuildVersion | null;
  onAddItem: () => void; onAddVersion: () => void;
  onChange: (p: Partial<AppState>) => void;
  boqView: 'cards' | 'list'; onBoqViewChange: (v: 'cards' | 'list') => void;
}) {
  const allLocked = activeCat.items.length > 0 && activeCat.items.every(it => it.locked);
  const toggleLock = () => {
    onChange({ categories: state.categories.map(c => c.id === activeCat.id ? { ...c, items: c.items.map(it => ({ ...it, locked: !allLocked })) } : c) });
  };
  const overall = useOverallProgress(state.categories);

  if (isMobile) {
    const total = activeVersion
      ? CURRENCY_FORMAT(getVersionGrandTotal(state, activeVersion))
      : CURRENCY_FORMAT(getGrandTotal(state));
    const label = activeVersion ? activeVersion.name : 'Total';
    return (
      <div data-tour="bottom-bar" className="border-t border-border/60 px-2.5 py-2 flex items-center justify-between shrink-0 bg-card/90 backdrop-blur-md">
        <div className="flex items-center gap-0.5">
          <Button size="sm" variant="ghost" className="text-xs h-8 gap-1 px-2" onClick={onAddItem} data-tour="add-item"><Plus className="w-3 h-3" /> Add</Button>
          {activeCat.items.length > 0 && (
            <Button size="sm" variant="ghost" className="text-xs h-8 px-2" onClick={toggleLock}>
              {allLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
            </Button>
          )}
          {versions.length === 0 && (
            <Button size="sm" variant="ghost" className="text-xs h-8 gap-1 px-2" onClick={onAddVersion}><Plus className="w-3 h-3" /> Ver</Button>
          )}

        </div>
        <div className="text-right shrink-0">
          <div className="text-xs font-semibold">
            {label}: <span className="text-primary font-mono tabular-nums">{total}</span>
          </div>
          {overall.total > 0 && (
            <div className="text-[9px] text-muted-foreground flex items-center justify-end gap-1">
              {overall.complete && <Check className="w-2.5 h-2.5 text-success" />}
              <span className="font-mono text-foreground tabular-nums">{overall.locked}/{overall.total}</span> locked · {overall.pct}%
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div data-tour="bottom-bar" className="border-t border-border/60 pl-3 pr-3 sm:pr-44 py-2 flex items-center justify-between shrink-0 bg-card/90 backdrop-blur-md gap-3">
      <div className="flex items-center gap-1.5 shrink-0">
        <Button size="sm" variant="ghost" className="text-xs h-8 gap-1" onClick={onAddItem} data-tour="add-item"><Plus className="w-3 h-3" /> Add Item</Button>
        {activeCat.items.length > 0 && (
          <Button size="sm" variant="ghost" className="text-xs h-8 gap-1" onClick={toggleLock}>
            {allLocked ? <><Unlock className="w-3 h-3" /> Unlock All</> : <><Lock className="w-3 h-3" /> Lock All</>}
          </Button>
        )}
      </div>
      <div className="flex items-center gap-3 min-w-0" data-tour="totals">
        {/* Lock progress */}
        {overall.total > 0 && (
          <div className="hidden 2xl:flex items-center gap-2">
            <Progress value={overall.pct} className={`h-1.5 w-20 ${overall.complete ? 'progress-success' : ''}`} />
            <span className="text-[11px] text-muted-foreground whitespace-nowrap flex items-center gap-1">
              {overall.complete && <Check className="w-3 h-3 shrink-0 text-success" />}
              <span className="font-mono text-foreground font-medium tabular-nums">{overall.locked}/{overall.total}</span> locked in project
            </span>
          </div>
        )}
        {/* Category subtotal */}
        <div className="hidden xl:block text-xs text-muted-foreground whitespace-nowrap border-l border-border/60 pl-3">
          Category: <span className="font-mono font-semibold text-foreground tabular-nums">{CURRENCY_FORMAT(getCategorySubtotal(activeCat))}</span>
        </div>
        {/* Grand total */}
        <div className="text-xs font-bold whitespace-nowrap border-l border-border/60 pl-3 shrink-0">
          Total: <span className="text-primary font-mono text-sm tracking-tight tabular-nums">{CURRENCY_FORMAT(getGrandTotal(state))}</span>
        </div>
      </div>
    </div>
  );
}

/* ---- Price Lookup Popover ---- */

/* ---- Rate Source Indicator ---- */

/* ---- Top-level tab group + sub-navigation ---- */

type TopGroup = 'estimate' | 'drawings' | 'publish' | 'marketing';

function deriveTopGroup(activeCategoryId: string): TopGroup {
  if (activeCategoryId === 'cover' || activeCategoryId === 'drawings' || activeCategoryId === '3dDraft') return 'drawings';
  if (activeCategoryId === 'invoice' || activeCategoryId === 'rentInvoice') return 'publish';
  if (activeCategoryId === 'poster' || activeCategoryId === 'photoId') return 'marketing';
  return 'estimate'; // BOQ categories + take-off + timber + compare
}

const TOP_TABS: { id: TopGroup; label: string; icon: typeof ClipboardList }[] = [
  { id: 'estimate', label: 'Estimate', icon: ClipboardList },
  { id: 'drawings', label: 'Drawings', icon: Layers },
  { id: 'publish', label: 'Publish', icon: Receipt },
  { id: 'marketing', label: 'Marketing', icon: Newspaper },
];

function CategoryTabs({ state, onChange, onMoveCategory, onDuplicateCategory, merged = false, phone = false, phoneRight }: {
  state: AppState; onChange: (p: Partial<AppState>) => void;
  /** Phone: one row of two drop-downs — Section ▾ and Page ▾ — plus the caller's tools on the right */
  phone?: boolean; phoneRight?: React.ReactNode;
  onMoveCategory: (catId: string, direction: 'left' | 'right') => void;
  onDuplicateCategory: (catId: string) => void;
  /** Desktop/laptop: main tabs and sub-tabs share one compact row */
  merged?: boolean;
}) {
  const subRowCls = merged ? 'flex items-center gap-0.5 shrink-0' : 'flex items-center tier-3 shrink-0 px-2 py-1 gap-1 overflow-x-auto scrollbar-hide [&>*]:shrink-0 [&_button]:whitespace-nowrap';
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const startRename = (id: string, label: string) => { setRenaming(id); setRenameVal(label); };
  const confirmRename = () => {
    if (renaming && renameVal.trim()) {
      onChange({ categories: state.categories.map(c => c.id === renaming ? { ...c, label: renameVal.trim() } : c) });
    }
    setRenaming(null);
  };

  const addCategory = () => {
    const newId = `cat_${Date.now()}`;
    onChange({
      categories: [...state.categories, { id: newId, label: 'New Category', items: [] }],
      activeCategoryId: newId,
    });
    startRename(newId, 'New Category');
  };

  const confirmDelete = () => {
    if (!deleteId) return;
    const remaining = state.categories.filter(c => c.id !== deleteId);
    const newActive = state.activeCategoryId === deleteId ? (remaining[0]?.id || 'invoice') : state.activeCategoryId;
    onChange({ categories: remaining, activeCategoryId: newActive });
    setDeleteId(null);
  };

  const topGroup = deriveTopGroup(state.activeCategoryId);
  const isTimber = state.activeCategoryId === 'timber';
  const isCompare = state.activeCategoryId === 'compare';
  const isDashboard = state.activeCategoryId === 'dashboard';
  const isTakeoff = state.activeCategoryId === 'takeoff';
  const isEstimateBOQ = topGroup === 'estimate' && !isTimber && !isCompare && !isDashboard && !isTakeoff;
  const activeCatIndex = state.categories.findIndex(c => c.id === state.activeCategoryId);
  const activeLabel = state.categories.find(c => c.id === state.activeCategoryId)?.label || 'Category';

  const switchToGroup = (g: TopGroup) => {
    if (g === topGroup) return;
    // Jump to the default sub-section of each group
    if (g === 'estimate') onChange({ activeCategoryId: state.categories[0]?.id || 'formwork' });
    else if (g === 'drawings') onChange({ activeCategoryId: 'cover' });
    else if (g === 'publish') onChange({ activeCategoryId: 'invoice' });
    else if (g === 'marketing') onChange({ activeCategoryId: 'poster' });
  };

  if (phone) {
    const SUB: Record<TopGroup, { id: string; label: string; icon: typeof ClipboardList }[]> = {
      estimate: [{ id: 'takeoff', label: 'Take-Off', icon: Ruler }, { id: 'timber', label: 'Timber', icon: TreePine }, { id: 'compare', label: 'Compare', icon: Eye }, { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid }],
      drawings: [{ id: 'cover', label: 'Cover Page', icon: FileImage }, { id: 'drawings', label: 'Drawing Register', icon: Layers }, { id: '3dDraft', label: '3D Draft', icon: Eye }],
      publish: [{ id: 'invoice', label: 'Invoice', icon: Receipt }, { id: 'rentInvoice', label: 'Rent Invoice', icon: Home }],
      marketing: [{ id: 'poster', label: 'Poster', icon: Newspaper }, { id: 'photoId', label: 'Photo ID', icon: FileImage }],
    };
    const top = TOP_TABS.find(t => t.id === topGroup)!;
    const sub = SUB[topGroup].find(x => x.id === state.activeCategoryId);
    const pageLabel = isEstimateBOQ ? activeLabel : (sub?.label || 'Page');
    const catColor = CHART_COLORS[Math.max(0, activeCatIndex) % CHART_COLORS.length];
    const trig = 'h-9 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 min-w-0 transition-colors';
    const item = (on: boolean) => `gap-2 py-2.5 text-sm ${on ? 'text-primary font-semibold' : ''}`;
    return (
      <div data-tour="top-tabs" className="flex items-center gap-1.5 px-2 py-1.5 tier-2 shrink-0 border-b border-border/50">
        {/* Section ▾ — the same four sections as the computer's tabs */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className={`${trig} bg-primary/10 text-primary shrink-0`} aria-label="Section" data-tour="sections">
              <top.icon className="w-4 h-4" /> {top.label} <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[200px]">
            {TOP_TABS.map(t => (
              <DropdownMenuItem key={t.id} onClick={() => switchToGroup(t.id)} className={item(t.id === topGroup)}>
                <t.icon className="w-4 h-4" /> {t.label} {t.id === topGroup && <Check className="w-4 h-4 ml-auto" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {/* Page ▾ — the sub-tabs of that section */}
        {renaming ? (
          <div className="flex items-center gap-1 min-w-0 flex-1">
            <input value={renameVal} onChange={e => setRenameVal(e.target.value)} autoFocus aria-label="Category name"
              onKeyDown={e => { if (e.key === 'Enter') confirmRename(); if (e.key === 'Escape') setRenaming(null); }}
              className="h-9 flex-1 min-w-0 rounded-lg bg-muted/60 px-2 text-sm outline-none border border-primary" />
            <button onClick={confirmRename} className="h-9 w-9 grid place-items-center text-primary" aria-label="Confirm rename"><Check className="w-4 h-4" /></button>
            <button onClick={() => setRenaming(null)} className="h-9 w-9 grid place-items-center text-muted-foreground" aria-label="Cancel rename"><X className="w-4 h-4" /></button>
          </div>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={`${trig} flex-1 justify-between`} aria-label="Page" data-tour="page-tabs"
                style={isEstimateBOQ ? { backgroundColor: catColor, color: contrastTextColor(catColor) } : { backgroundColor: 'hsl(var(--muted) / 0.6)' }}>
                <span className="truncate">{pageLabel}</span><ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[240px] max-h-[70vh] overflow-y-auto">
              {topGroup === 'estimate' && (<>
                <div className="px-2 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">BOQ</div>
                {state.categories.map((cat, idx) => (
                  <DropdownMenuItem key={cat.id} onClick={() => onChange({ activeCategoryId: cat.id })} className={item(cat.id === state.activeCategoryId)}>
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                    <span className="truncate">{cat.label}</span>{cat.id === state.activeCategoryId && <Check className="w-4 h-4 ml-auto shrink-0" />}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
              </>)}
              {SUB[topGroup].map(x => (
                <DropdownMenuItem key={x.id} onClick={() => onChange({ activeCategoryId: x.id })} className={item(x.id === state.activeCategoryId)}>
                  <x.icon className="w-4 h-4" /> {x.label} {x.id === state.activeCategoryId && <Check className="w-4 h-4 ml-auto" />}
                </DropdownMenuItem>
              ))}
              {topGroup === 'estimate' && (<>
                <DropdownMenuSeparator />
                {isEstimateBOQ && <>
                  <DropdownMenuItem onClick={() => startRename(state.activeCategoryId, activeLabel)} className="gap-2 py-2 text-xs"><Pencil className="w-3.5 h-3.5" /> Rename "{activeLabel}"</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onMoveCategory(state.activeCategoryId, 'left')} disabled={activeCatIndex <= 0} className="gap-2 py-2 text-xs"><ChevronLeft className="w-3.5 h-3.5" /> Move up</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onMoveCategory(state.activeCategoryId, 'right')} disabled={activeCatIndex >= state.categories.length - 1} className="gap-2 py-2 text-xs"><ChevronRight className="w-3.5 h-3.5" /> Move down</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onDuplicateCategory(state.activeCategoryId)} className="gap-2 py-2 text-xs"><Copy className="w-3.5 h-3.5" /> Duplicate</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setDeleteId(state.activeCategoryId)} className="gap-2 py-2 text-xs text-destructive"><Trash2 className="w-3.5 h-3.5" /> Delete</DropdownMenuItem>
                </>}
                <DropdownMenuItem onClick={addCategory} className="gap-2 py-2 text-xs"><Plus className="w-3.5 h-3.5" /> Add category</DropdownMenuItem>
              </>)}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {phoneRight}
        <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Delete Category?</AlertDialogTitle><AlertDialogDescription>This will permanently delete this category and all its items.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  return (
    <div data-tour="top-tabs" className={merged ? 'flex items-center tier-3 shrink-0 pr-1.5 gap-0.5 overflow-x-auto scrollbar-hide [&_button]:shrink-0 [&_button]:whitespace-nowrap' : 'contents'}>
      {/* ── Top-level group tabs ── */}
      <div data-tour="sections" className={merged ? 'flex items-center self-stretch shrink-0 px-1.5 gap-0.5 border-r border-border/70' : 'flex items-center tier-2 shrink-0 px-1.5 gap-0.5'}
        style={merged ? { backgroundColor: 'hsl(var(--tier-2))' } : undefined}>
        {TOP_TABS.map(tab => {
          const isActive = topGroup === tab.id;
          return (
            <button key={tab.id} onClick={() => switchToGroup(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-1.5 text-xs font-semibold transition-all duration-150 relative ${merged ? 'px-3 py-2 min-h-[36px]' : 'flex-1 justify-center px-1.5 py-2.5 min-h-[42px]'}
                ${isActive ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-foreground hover:bg-muted/30'}`}>
              <tab.icon className={`w-3.5 h-3.5 transition-colors ${isActive ? 'text-primary' : ''} ${merged ? '' : 'hidden min-[400px]:inline'}`} />
              {tab.label}
              {isActive && <span className="absolute bottom-0 left-3 right-3 h-[2px] bg-primary rounded-full" />}
            </button>
          );
        })}
      </div>
      {merged && <span className="w-1 shrink-0" aria-hidden="true" />}

      {/* ── Sub-navigation per group ── */}
      {topGroup === 'estimate' && (
        <div className={subRowCls} data-tour="page-tabs">
          {renaming ? (
            <div className="flex items-center gap-1 px-1 py-1">
              <input value={renameVal} onChange={e => setRenameVal(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') confirmRename(); if (e.key === 'Escape') setRenaming(null); }}
                className="bg-transparent text-xs outline-none border-b border-primary w-[80px] text-foreground" autoFocus
                aria-label="Category name" />
              <button onClick={confirmRename} className="text-primary" aria-label="Confirm rename"><Check className="w-3 h-3" /></button>
              <button onClick={() => setRenaming(null)} className="text-muted-foreground" aria-label="Cancel rename"><X className="w-3 h-3" /></button>
            </div>
          ) : (
            <>
              {/* BOQ category dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  {isEstimateBOQ ? (
                    <button data-tour="category-menu"
                      className="text-xs font-semibold px-2.5 py-1.5 flex items-center gap-1.5 min-h-[32px] rounded-md shadow-sm transition-colors"
                      style={{
                        backgroundColor: CHART_COLORS[activeCatIndex % CHART_COLORS.length],
                        color: contrastTextColor(CHART_COLORS[activeCatIndex % CHART_COLORS.length]),
                      }}
                    >
                      <span className="truncate max-w-[140px]">{activeLabel}</span>
                      <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                    </button>
                  ) : (
                    <button className="text-xs font-medium px-2.5 py-1.5 flex items-center gap-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/50 min-h-[32px] transition-colors">
                      <LayoutGrid className="w-3 h-3" />
                      <span>BOQ</span>
                      <ChevronDown className="w-3 h-3 opacity-50 shrink-0" />
                    </button>
                  )}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="text-xs min-w-[180px]">
                  {state.categories.map((cat, idx) => {
                    const live = cat.items.filter(it => it.enabled);
                    const doneCount = live.filter(it => rowStatus(it) === 'complete').length;
                    const isDone = live.length > 0 && doneCount === live.length;
                    return (
                    <DropdownMenuItem key={cat.id} onClick={() => onChange({ activeCategoryId: cat.id })}
                      className="flex items-center gap-2">
                      {cat.id === state.activeCategoryId
                        ? <Check className="w-3 h-3 text-primary shrink-0" />
                        : <span className="w-3 shrink-0" />}
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                      <span className="truncate">{cat.label}</span>
                      {isDone && <span className="w-1.5 h-1.5 rounded-full bg-success shrink-0 ml-auto" title="All rows locked & complete" />}
                    </DropdownMenuItem>
                    );
                  })}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={addCategory} className="flex items-center gap-2">
                    <Plus className="w-3 h-3 shrink-0" /> Add Category
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Take-Off sub-tab */}
              <button onClick={() => onChange({ activeCategoryId: 'takeoff' })} data-testid="tab-takeoff"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
                  ${isTakeoff ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
                <Ruler className="w-3 h-3" /> Take-Off
              </button>

              {/* Timber sub-tab */}
              <button onClick={() => onChange({ activeCategoryId: 'timber' })}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
                  ${isTimber ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
                <TreePine className="w-3 h-3" /> Timber
              </button>

              {/* Compare sub-tab */}
              <button onClick={() => onChange({ activeCategoryId: 'compare' })}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
                  ${isCompare ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
                <Eye className="w-3 h-3" /> Compare
              </button>

              {/* Dashboard sub-tab */}
              <button onClick={() => onChange({ activeCategoryId: 'dashboard' })}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
                  ${isDashboard ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
                <LayoutGrid className="w-3 h-3" /> Dashboard
              </button>

              {/* Category options (rename / move / delete) */}
              {isEstimateBOQ && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="text-muted-foreground hover:text-foreground min-w-[28px] min-h-[28px] flex items-center justify-center" aria-label="Category options" data-tour="category-options">
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="text-xs">
                    <DropdownMenuItem onClick={() => startRename(state.activeCategoryId, activeLabel)}>
                      <Pencil className="w-3 h-3 mr-1.5" /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onMoveCategory(state.activeCategoryId, 'left')} disabled={activeCatIndex <= 0}>
                      <ChevronLeft className="w-3 h-3 mr-1.5" /> Move Left
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onMoveCategory(state.activeCategoryId, 'right')} disabled={activeCatIndex >= state.categories.length - 1}>
                      <ChevronRight className="w-3 h-3 mr-1.5" /> Move Right
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onDuplicateCategory(state.activeCategoryId)}>
                      <Copy className="w-3 h-3 mr-1.5" /> Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setDeleteId(state.activeCategoryId)} className="text-destructive">
                      <Trash2 className="w-3 h-3 mr-1.5" /> Delete
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={addCategory}>
                      <Plus className="w-3 h-3 mr-1.5" /> Add Category
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </>
          )}
        </div>
      )}

      {topGroup === 'drawings' && (
        <div className={subRowCls} data-tour="page-tabs">
          <button onClick={() => onChange({ activeCategoryId: 'cover' })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
              ${state.activeCategoryId === 'cover' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <FileImage className="w-3 h-3" /> Cover Page
          </button>
          <button onClick={() => onChange({ activeCategoryId: 'drawings' })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
              ${state.activeCategoryId === 'drawings' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <Layers className="w-3 h-3" /> Drawing Register
          </button>
          <button onClick={() => onChange({ activeCategoryId: '3dDraft' })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
              ${state.activeCategoryId === '3dDraft' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <Eye className="w-3 h-3" /> 3D Draft
          </button>
        </div>
      )}

      {/* Publish sub-nav: Invoice / Rent Invoice */}
      {topGroup === 'publish' && (
        <div className={subRowCls} data-tour="page-tabs">
          <button onClick={() => onChange({ activeCategoryId: 'invoice' })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
              ${state.activeCategoryId === 'invoice' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <Receipt className="w-3 h-3" /> Invoice
          </button>
          <button onClick={() => onChange({ activeCategoryId: 'rentInvoice' })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
              ${state.activeCategoryId === 'rentInvoice' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <Home className="w-3 h-3" /> Rent Invoice
          </button>
        </div>
      )}

      {/* Marketing sub-nav: Poster / Photo ID */}
      {topGroup === 'marketing' && (
        <div className={subRowCls} data-tour="page-tabs">
          <button onClick={() => onChange({ activeCategoryId: 'poster' })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
              ${state.activeCategoryId === 'poster' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <Newspaper className="w-3 h-3" /> Poster
          </button>
          <button onClick={() => onChange({ activeCategoryId: 'photoId' })}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md min-h-[32px] transition-colors
              ${state.activeCategoryId === 'photoId' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
            <FileImage className="w-3 h-3" /> Photo ID
          </button>
        </div>
      )}

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete Category?</AlertDialogTitle><AlertDialogDescription>This will permanently delete this category and all its items.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={confirmDelete}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
