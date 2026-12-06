import { getViewChoice, setViewChoice, resolveViewMode, type ViewChoice } from './platform/viewMode';
import { kv } from '@/platform/kv';
import { useState, useEffect, useCallback, useRef, MouseEvent as ReactMouseEvent } from 'react';
import SplitPackagePreview from './components/SplitPackagePreview';
import { useUpload } from '@/platform/upload';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { notify, formatErrorDetails, importErrorLog } from './notificationStore';
import { importDescriptionLibrary } from './descriptionLibrary';
import { ADD_ITEM_EVENT } from './lib/cellNav';
import ShortcutsGuide from './components/ShortcutsGuide';
import PageHelpDesk from './components/PageHelpDesk';
import { importIdeaStates } from './ideasScanner';
import { importSearchPriority } from './lib/searchPriority';
import { importCalcData } from './lib/calcStore';
import { importSearchHistory } from './lib/searchHistory';
import { importConfirmedLinks, getConfirmedLinks } from './myLinks';
import { ensureDriveReady, withDriveRetry, isDriveAuthError, reportDriveUnavailable, handleNotPublished, warmUpDrive, getDriveState } from './lib/driveGuard';
import { formatDistanceToNow } from 'date-fns';
import { Settings, ClipboardList, FileText, TreePine, Receipt, Printer, ChevronDown, ChevronLeft, ChevronRight, Database, Calculator, Package, CloudUpload, CloudDownload, Loader2, Archive, AlertTriangle as AlertTriangleIcon, Download, LayoutDashboard, FileImage, Monitor, Smartphone, Layers, Newspaper, Home, Eye, GripVertical } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import Header from './components/Header';
import LeftPanel from './components/LeftPanel';
import { useViewport, readPanelPref, writePanelPref, setZoomMode, applyZoom, zoomIn, zoomOut, zoomReset } from './lib/useViewport';
import ProjectDashboard from './components/ProjectDashboard';
import FinalListDialog from './components/FinalListDialog';
import FinalPackageView from './components/FinalPackageView';
import { OPEN_FINAL_PACKAGE_EVENT, openFinalPackage, EDIT_PACKAGE_DOC_EVENT, DOC_EDIT_TARGET } from './lib/finalPackage';
import { SplitDivider, useSplitWidth, useSplitLock } from './components/SplitDivider';
import type { PackageDocKey } from './components/PrintView';
import { OPEN_FINAL_LIST_EVENT, openFinalList } from './lib/finalList';
import { useFocusRecord, useRevealField } from './lib/focusRecord';
import { revealBoqRow } from './lib/boqGrouping';
import ProjectSettingsDrawer from './components/ProjectSettingsDrawer';
import CenterPanel from './components/CenterPanel';
import RightPanel from './components/RightPanel';
import PrintView from './components/PrintView';
import ProjectsDialog from './components/ProjectsDialog';
import InvoiceEditor from './components/InvoiceEditor';
import HelpGuide from './components/HelpGuide';
import QuickCalculator from './components/QuickCalculator';
import NotepadFab, { useNoteCount, TOGGLE_VOICE_NOTE_EVENT } from './components/NotepadFab';
import NotificationLog from './components/NotificationLog';
import SnapshotDialog from './components/SnapshotDialog';
import TimberTab from './components/TimberTab';
import SupplierCompare from './components/SupplierCompare';
import PricingDatabaseTab from './components/PricingDatabaseTab';
import CoverPageEditor from './components/CoverPageEditor';
import PosterEditor from './components/PosterEditor';
import DraftSketchEditor from './components/DraftSketchEditor';
import PhotoIdEditor from './components/PhotoIdEditor';
import DrawingRegister from './components/DrawingRegister';
import RentInvoiceEditor from './components/RentInvoiceEditor';
import DashboardView from './components/DashboardView';
import VersionHistoryDrawer from './components/VersionHistoryDrawer';
import QuickSearch from './components/QuickSearch';
import { UndoHistoryPanel } from './components/UndoHistory';
import { describeChange } from './lib/historyLabel';
import { appendChange, mergeChangeLogs } from './lib/changeLog';
import { AppState, HistoryEntry, SavedProject, VersionEntry, crossReferenceItems, rebuildMaterials, PrintSheet } from './types';
import { recalculate } from './engine';
import { setBoqCategories } from './lib/usedElsewhere';
import { getDescriptionLibrary } from './descriptionLibrary';
import { getInitialState, loadOverflowSession, snapshotsReady, saveState, clearState, defaultState, saveProjectVersion, loadProjectVersion, exportAllData, importProjects, getSavedProjects, migrateState, saveImportProvenance, mergeTeamData, restoreFromBackup, recordBackupDate, getLastBackupDate, dismissBackupPrompt, getLastDismissDate, defaultInvoice, defaultRentInvoice, getNotes, saveNotes, saveSnapshot, restoreSnapshot as restoreSnapshotFn, recordAutoSave, getLastAutoSaveTime, computeExportVersion, recordExportVersion, getLastExportVersion, getDefaultVersionHistory, analyzeBackupSize, formatBytes } from './store';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { mergedDrawings, applyDrawingsChange } from './lib/sketchDrawings';
import { upgradeBackup, UnsupportedBackupError } from './platform/schema';
import { setIgnoreDeletionsOnce, getTombstones, saveTombstones, mergeTombstones, newNotes } from './platform/rollover';

const MAX_HISTORY = 50;

export default function App() {
  // Ensure dark class is on <html> for shadcn dark styles
  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  return <AppMain />;
}

function AppMain() {
  const [state, setState] = useState<AppState>(() => recalculate({ ...getInitialState(), viewMode: resolveViewMode() }));
  const [viewChoice, setViewChoiceState] = useState<ViewChoice>(() => getViewChoice());
  // Large sessions overflow to IndexedDB — start reading immediately (before any auto-save) and swap in the full copy
  const [overflowLoad] = useState(() => loadOverflowSession());
  useEffect(() => {
    overflowLoad.then(full => { if (full) setState(recalculate(full)); });
  }, [overflowLoad]);
  // Laptop view = desktop layout scaled down; set the class during render so layout hooks see it on first mount
  if (typeof document !== 'undefined') {
    const laptop = state.viewMode === 'laptop';
    document.documentElement.classList.toggle('wxp-laptop', laptop);
    // Whole-app zoom is stored per view mode (laptop defaults to 75%)
    setZoomMode(state.viewMode || 'desktop');
    applyZoom();
  }
  // Ctrl/Cmd +, −, 0 → app zoom (replaces the browser's zoom)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key === '=' || e.key === '+') { e.preventDefault(); zoomIn(); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomOut(); }
      else if (e.key === '0') { e.preventDefault(); zoomReset(); }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, []);
  useEffect(() => { window.dispatchEvent(new Event('resize')); }, [state.viewMode]);
  // The layout belongs to this device: a project, import or save file can never switch it.
  useEffect(() => { const want = resolveViewMode(viewChoice); if (state.viewMode !== want) setState(prev => recalculate({ ...prev, viewMode: want })); }, [state.viewMode, viewChoice]);
  useEffect(() => {
    if (viewChoice !== 'auto') return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => { clearTimeout(t); t = setTimeout(() => { const want = resolveViewMode('auto'); setState(prev => prev.viewMode === want ? prev : recalculate({ ...prev, viewMode: want })); }, 350); };
    window.addEventListener('resize', onResize); window.addEventListener('orientationchange', onResize);
    return () => { clearTimeout(t); window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize); };
  }, [viewChoice]);
  const chooseView = (c: ViewChoice) => { setViewChoice(c); setViewChoiceState(c); const want = resolveViewMode(c); setState(prev => recalculate({ ...prev, viewMode: want })); };
  // Single user, no sign-in: change-log entries carry no author.
  const authorRef = useRef<string | undefined>(undefined);
  
  /** Restoring a backup of the same project keeps one continuous change history */
  const withMergedLog = (incoming: AppState): AppState => {
    const cur = stateRef.current;
    const same = (cur.project?.name || '') === (incoming.project?.name || '');
    return same ? { ...incoming, changeLog: mergeChangeLogs(cur.changeLog, incoming.changeLog) } : incoming;
  };
  const [printSheet, setPrintSheet] = useState<PrintSheet | null>(null);
  const [showNewConfirm, setShowNewConfirm] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [highlightedItemId, setHighlightedItemId] = useState<string | null>(null);
  const [showCalcDialog, setShowCalcDialog] = useState(false);
  const [showArchives, setShowArchives] = useState(false);
  const [showBackupPrompt, setShowBackupPrompt] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showPageHelp, setShowPageHelp] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showNotepad, setShowNotepad] = useState(false);
  const [helpQuery, setHelpQuery] = useState('');
  const [showUndoHistory, setShowUndoHistory] = useState(false);
  const notepadCount = useNoteCount();
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [finalListOpen, setFinalListOpen] = useState(false);
  const [finalPackageOpen, setFinalPackageOpen] = useState(false);
  useEffect(() => {
    const h = () => setFinalPackageOpen(true);
    window.addEventListener(OPEN_FINAL_PACKAGE_EVENT, h);
    return () => window.removeEventListener(OPEN_FINAL_PACKAGE_EVENT, h);
  }, []);
  useEffect(() => {
    const h = () => setFinalListOpen(true);
    window.addEventListener(OPEN_FINAL_LIST_EVENT, h);
    return () => window.removeEventListener(OPEN_FINAL_LIST_EVENT, h);
  }, []);
  const [showCalc, setShowCalc] = useState(false);
  const [isExportingWorkspace, setIsExportingWorkspace] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState<{ type: 'drive' | 'json' | 'archive'; file?: File; archiveId?: string } | null>(null);
  const [backupConfirm, setBackupConfirm] = useState(false);
  const [isOnline, setIsOnline] = useState(() => typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() => getSavedProjects());
  const [autoSaveStatus, setAutoSaveStatus] = useState<'saved' | 'unsaved' | 'saving'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(getLastAutoSaveTime());
  const autoSaveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stateRef = useRef(state);
  const { upload: uploadFile } = useUpload();

  const historyRef = useRef<HistoryEntry[]>([{ state, changedTab: state.activeCategoryId }]);
  const historyIndexRef = useRef(0);
  const skipHistoryRef = useRef(false);

  setBoqCategories(state.categories);
  useEffect(() => { saveState(state); stateRef.current = state; setAutoSaveStatus('unsaved'); }, [state]);

  // Background auto-save every 30 seconds
  useEffect(() => {
    autoSaveTimerRef.current = setInterval(() => {
      setAutoSaveStatus('saving');
      saveState(stateRef.current);
      recordAutoSave();
      setLastSavedAt(new Date().toISOString());
      // Brief delay to show "Saving…"
      setTimeout(() => setAutoSaveStatus('saved'), 400);
    }, 30000);
    return () => { if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current); };
  }, []);

  // Automatic safety snapshots: every 10 minutes (only if something changed) and when the tab is hidden/closed.
  // Stored in IndexedDB, so a full browser session can never wipe them.
  useEffect(() => {
    let lastSnapped: AppState | null = null;
    const autoSnap = () => {
      const s = stateRef.current;
      if (!s || s === lastSnapped) return;
      lastSnapped = s;
      const t = new Date().toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      snapshotsReady.then(() => saveSnapshot(s, `Auto-save ${t}`));
    };
    const first = setTimeout(() => { lastSnapped = stateRef.current; }, 5000);
    const timer = setInterval(autoSnap, 10 * 60 * 1000);
    const onHide = () => { if (document.visibilityState === 'hidden') autoSnap(); };
    document.addEventListener('visibilitychange', onHide);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', onHide); };
  }, []);

  // Connect to Google Drive straight away, and again whenever the app comes back online or into view
  useEffect(() => {
    warmUpDrive();
    const onBack = () => { if (document.visibilityState === 'visible' && getDriveState().state !== 'connected') warmUpDrive(); };
    window.addEventListener('online', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => { window.removeEventListener('online', onBack); document.removeEventListener('visibilitychange', onBack); };
  }, []);

  // Online/offline detection
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => { window.removeEventListener('online', goOnline); window.removeEventListener('offline', goOffline); };
  }, []);

  useEffect(() => {
    // Weekly backup prompt check — show only if 7+ days since last backup AND 7+ days since last dismiss
    const lastBackup = getLastBackupDate();
    const lastDismiss = getLastDismissDate();
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    const backupOverdue = !lastBackup || (Date.now() - lastBackup.getTime()) > sevenDays;
    const notRecentlyDismissed = !lastDismiss || (Date.now() - lastDismiss.getTime()) > sevenDays;
    if (backupOverdue && notRecentlyDismissed) {
      // Delay slightly so it doesn't fight the splash screen
      setTimeout(() => setShowBackupPrompt(true), 3000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushHistory = useCallback((newState: AppState, changedTab?: string, changedItemId?: string, label?: string) => {
    const history = historyRef.current;
    const prevState = history[historyIndexRef.current]?.state;
    historyRef.current = history.slice(0, historyIndexRef.current + 1);
    historyRef.current.push({ state: newState, changedTab: changedTab || newState.activeCategoryId, changedItemId, label: label ?? describeChange(prevState, newState) ?? 'Change', at: Date.now() });
    if (historyRef.current.length > MAX_HISTORY) historyRef.current = historyRef.current.slice(-MAX_HISTORY);
    historyIndexRef.current = historyRef.current.length - 1;
  }, []);

  const update = useCallback((partial: Partial<AppState>) => {
    setState(prev => {
      let next = recalculate({ ...prev, ...partial });
      if (!skipHistoryRef.current) {
        // Only real edits become history steps — tab switches and recalculations don't
        const label = describeChange(prev, next);
        if (label) {
          next = { ...next, changeLog: appendChange(prev.changeLog, label, next, authorRef.current) };
          pushHistory(next, partial.activeCategoryId || next.activeCategoryId, undefined, label);
        }
      }
      stateRef.current = next;
      return next;
    });
  }, [pushHistory]);

  const canUndo = historyIndexRef.current > 0;
  const canRedo = historyIndexRef.current < historyRef.current.length - 1;

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current--;
    const entry = historyRef.current[historyIndexRef.current];
    skipHistoryRef.current = true;
    // The change log keeps growing — undo moves the work back, not the record of it
    setState(cur => ({ ...entry.state, changeLog: cur.changeLog }));
    if (entry.changedItemId) { setHighlightedItemId(entry.changedItemId); setTimeout(() => setHighlightedItemId(null), 1500); }
    skipHistoryRef.current = false;
  }, []);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current++;
    const entry = historyRef.current[historyIndexRef.current];
    skipHistoryRef.current = true;
    // The change log keeps growing — undo moves the work back, not the record of it
    setState(cur => ({ ...entry.state, changeLog: cur.changeLog }));
    if (entry.changedItemId) { setHighlightedItemId(entry.changedItemId); setTimeout(() => setHighlightedItemId(null), 1500); }
    skipHistoryRef.current = false;
  }, []);

  /** Jump straight to any point in the undo history (skips several undos/redos at once) */
  const jumpToHistory = useCallback((index: number) => {
    if (index < 0 || index >= historyRef.current.length || index === historyIndexRef.current) return;
    historyIndexRef.current = index;
    const entry = historyRef.current[index];
    skipHistoryRef.current = true;
    // The change log keeps growing — undo moves the work back, not the record of it
    setState(cur => ({ ...entry.state, changeLog: cur.changeLog }));
    if (entry.changedItemId) { setHighlightedItemId(entry.changedItemId); setTimeout(() => setHighlightedItemId(null), 1500); }
    skipHistoryRef.current = false;
  }, []);

  /** Go back to a saved point in the continuous change history (works across backups, exports and accounts) */
  const restoreChange = useCallback((entryId: string) => {
    setState(prev => {
      const entry = prev.changeLog?.find(e => e.id === entryId);
      if (!entry?.snapshot) return prev;
      const label = `Went back to: ${entry.label}`;
      let next = recalculate({ ...prev, ...entry.snapshot });
      next = { ...next, changeLog: appendChange(prev.changeLog, label, next, authorRef.current) };
      pushHistory(next, next.activeCategoryId, undefined, label);
      stateRef.current = next;
      return next;
    });
    toast.success('Restored that point — use Undo if you change your mind');
  }, [pushHistory]);

  const printCurrent = () => {
    const s = stateRef.current;
    if (s.viewMode === 'mobile' && s.mobileTab !== 'boq') {
      const m: Record<string, PrintSheet> = { prices: 'materials', overview: 'summary', setup: 'summary', dashboard: 'summary', compare: 'summary' };
      setPrintSheet(m[s.mobileTab] || previewSheetFor(s.mobileTab));
    } else setPrintSheet(previewSheetFor(s.activeCategoryId));
  };

  const shortcutActionsRef = useRef({
    openShortcuts: () => {}, toggleHelp: () => {}, backup: () => {}, exportWorkspace: () => {},
    toggleNotepad: () => {}, toggleLog: () => {}, goCategory: (_i: number) => {}, stepCategory: (_d: number) => {},
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Excel-style fast entry: Numpad + (when not typing) or Ctrl+Enter adds a BOQ item ready to type
      const inTextarea = !!(e.target as HTMLElement)?.closest?.('textarea,[contenteditable="true"]');
      const typingAny = !!(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable="true"]');
      // Numpad + opens Global Search (only when not typing, so "+" still types in fields)
      // Numpad 0 toggles the Quick Calculator (only when not typing)
      if (e.code === 'Numpad0' && !typingAny && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShowCalc(o => !o);
        return;
      }
      if (e.code === 'NumpadAdd' && !typingAny && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setShowSearch(o => !o);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !inTextarea) {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        window.dispatchEvent(new Event(ADD_ITEM_EVENT));
        return;
      }
      const a = shortcutActionsRef.current;
      // F1 opens the Help Desk for the current page
      if (e.key === 'F1') { e.preventDefault(); setShowPageHelp(o => !o); return; }
      // ? opens the Shortcuts guide (not while typing)
      if (e.key === '?' && !typingAny && !e.ctrlKey && !e.metaKey) { e.preventDefault(); a.openShortcuts(); return; }
      // Ctrl/⌘+Shift+Space anywhere: start / stop a voice note (Alt+R is reserved by a browser extension)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.code === 'Space') { e.preventDefault(); window.dispatchEvent(new Event(TOGGLE_VOICE_NOTE_EVENT)); return; }
      // Alt+1…9 switch BOQ category tabs (plain Alt+arrows are left to the browser)
      if (e.altKey && !e.ctrlKey && !e.metaKey && !typingAny && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); a.goCategory(Number(e.code.slice(5)) - 1); return; }
      // Ctrl+Alt+←/→ previous / next BOQ category tab
      if (e.altKey && (e.ctrlKey || e.metaKey) && !e.shiftKey && !typingAny && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); a.stepCategory(e.key === 'ArrowLeft' ? -1 : 1); return; }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === '/') { e.preventDefault(); a.toggleHelp(); return; }
      if (e.shiftKey) {
        if (k === 'u') { e.preventDefault(); a.backup(); return; }
        if (k === 'o') { e.preventDefault(); a.toggleNotepad(); return; }
        if (k === 'l') { e.preventDefault(); a.toggleLog(); return; }
        if (k === 'e') { e.preventDefault(); a.exportWorkspace(); return; }
      }
      const typing = !!(e.target as HTMLElement)?.closest?.('input,textarea,[contenteditable="true"]');
      if (k === 'z') {
        e.preventDefault();
        e.shiftKey ? handleRedo() : handleUndo();
      } else if (k === 's') {
        e.preventDefault();
        handleSaveRef.current();
      } else if (k === 'p' && !typing) {
        e.preventDefault();
        printCurrent();
      } else if (k === 'k') {
        e.preventDefault();
        setShowSearch(o => !o);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleUndo, handleRedo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Quick search navigation
  const MOBILE_TABS = ['drawings', 'cover', 'invoice', 'rentInvoice', 'timber', 'poster', 'photoId', '3dDraft', 'compare', 'dashboard'];
  const goTab = (id: string) => update({ activeCategoryId: id, mobileTab: (MOBILE_TABS.includes(id) ? id : 'boq') as AppState['mobileTab'] });
  useEffect(() => {
    const h = (e: Event) => {
      const doc = (e as CustomEvent<{ doc: PackageDocKey }>).detail?.doc;
      if (!doc) return;
      const t = DOC_EDIT_TARGET[doc];
      setFinalPackageOpen(false);
      goTab(t.tab ?? stateRef.current.categories[0]?.id ?? 'dashboard');
      if (stateRef.current.viewMode === 'mobile') setPrintSheet(t.sheet);
    };
    window.addEventListener(EDIT_PACKAGE_DOC_EVENT, h);
    return () => window.removeEventListener(EDIT_PACKAGE_DOC_EVENT, h);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const goThen = (tab: string, event: string, id: string) => {
    goTab(tab);
    setTimeout(() => window.dispatchEvent(new CustomEvent(event, { detail: id })), 250);
  };
  const openItem = (catId: string, itemId: string) => {
    goTab(catId);
    setTimeout(() => {
      document.querySelector(`[data-item-id="${itemId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedItemId(itemId);
      setTimeout(() => setHighlightedItemId(null), 2000);
    }, 250);
  };

  // Any "go to" for a BOQ row / drawing / invoice line (Final Package pre-flight, etc.) opens its page first
  useFocusRecord(['boq', 'drawing', 'invoice'], d => {
    setFinalPackageOpen(false);
    if (d.kind === 'boq') {
      const cat = stateRef.current.categories.find(c => c.items.some(i => i.id === d.id));
      const it = cat?.items.find(i => i.id === d.id);
      if (cat && it) { window.dispatchEvent(new Event('wxp:close-item-edit')); revealBoqRow(it); openItem(cat.id, d.id); }
    } else goTab(d.kind === 'drawing' ? 'drawings' : 'invoice');
  });
  // Project-detail fields live on the Setup page on mobile
  useRevealField(f => { if (f.startsWith('project.') && stateRef.current.viewMode === 'mobile') { setFinalPackageOpen(false); goTab('setup'); } });

  const confirmNew = () => {
    clearState();
    const base = defaultState();
    // Preserve team-shared data from current session
    base.priceDatabase = state.priceDatabase;
    base.supplierQuotes = state.supplierQuotes;
    base.materials = state.materials;
    // Preserve invoice company/banking details (built up over time)
    const inv = defaultInvoice();
    inv.companyName = state.invoice.companyName;
    inv.companyAddress = state.invoice.companyAddress;
    inv.companyPhone = state.invoice.companyPhone;
    inv.companyEmail = state.invoice.companyEmail;
    inv.useDefaultBranding = state.invoice.useDefaultBranding;
    inv.customLogoUrl = state.invoice.customLogoUrl;
    inv.accountName = state.invoice.accountName;
    inv.accountNumber = state.invoice.accountNumber;
    inv.bankName = state.invoice.bankName;
    inv.bankBranch = state.invoice.bankBranch;
    base.invoice = inv;
    // Preserve rent invoice details
    base.rentInvoice = state.rentInvoice;
    const fresh = recalculate(base);
    setState(fresh);
    historyRef.current = [{ state: fresh, changedTab: 'formwork' }];
    historyIndexRef.current = 0;
    setShowNewConfirm(false);
    notify('success', 'New project created', { category: 'project' });
  };

  const handleSave = () => {
    // Use the latest state — handleSave is also called mid-export after async drawing uploads
    let saved;
    try {
      saved = saveProjectVersion(stateRef.current);
    } catch (err) {
      setAutoSaveStatus('unsaved');
      notify('error', err instanceof Error ? err.message : 'Could not save project', { category: 'project' });
      return;
    }
    recordAutoSave();
    setAutoSaveStatus('saved');
    setLastSavedAt(new Date().toISOString());
    setSavedProjects(getSavedProjects());
    notify('success', `Saved: ${saved.projectName}`, { category: 'project' });
  };

  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;

  const handleSaveSnapshot = () => {
    const snap = saveSnapshot(state);
    notify('success', `Snapshot saved: "${snap.name}"`, { category: 'project' });
  };

  const handleRestoreSnapshot = (id: string) => {
    const restored = restoreSnapshotFn(id);
    if (restored) {
      const r = recalculate(restored);
      setState(r);
      saveState(r);
      historyRef.current = [{ state: r, changedTab: r.activeCategoryId }];
      historyIndexRef.current = 0;
      notify('success', 'Snapshot restored', { category: 'project' });
    }
  };

  const handleLoadProject = (id: string) => {
    const loaded = loadProjectVersion(id);
    if (loaded) {
      // Preserve current price database — it's shared infrastructure, not project-specific
      loaded.priceDatabase = state.priceDatabase;
      loaded.supplierQuotes = state.supplierQuotes;
      loaded.materials = state.materials;

      // Cross-reference all BOQ items against the current price database
      const xref = crossReferenceItems(loaded.categories, loaded.materials, loaded.priceDatabase);
      loaded.categories = xref.categories;

      const r = recalculate(loaded);
      setState(r);
      historyRef.current = [{ state: r, changedTab: r.activeCategoryId }];
      historyIndexRef.current = 0;

      const parts = ['Project loaded'];
      if (xref.linked > 0) parts.push(`${xref.linked} item(s) linked to database`);
      if (xref.unlinked > 0) parts.push(`${xref.unlinked} unmatched item(s) flagged`);
      notify('success', parts.join(' · '), { category: 'project' });
      setSavedProjects(getSavedProjects());
    }
  };

  // v3.48 — "Go to quote" from a rate cell also opens the Prices tab on mobile
  useEffect(() => {
    const h = () => { if (stateRef.current.mobileTab !== 'prices' && window.innerWidth < 1024) update({ mobileTab: 'prices' }); };
    window.addEventListener('wxp:go-price-entry', h);
    return () => window.removeEventListener('wxp:go-price-entry', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExport = () => {
    const data = exportAllData(stateRef.current);
    // Compact JSON (no indentation) — roughly half the size; restore reads old pretty files too
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const breakdown = analyzeBackupSize(data);
    notify('info', `JSON export ${formatBytes(breakdown.totalBytes)} — ${breakdown.parts.filter(p => p.bytes > 0).map(p => `${p.label} ${formatBytes(p.bytes)}`).join(' · ')}`, { category: 'backup' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date();
    const h = now.getHours() % 12 || 12;
    const m = String(now.getMinutes()).padStart(2, '0');
    const ampm = now.getHours() < 12 ? 'am' : 'pm';
    const day = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][now.getDay()];
    const month = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][now.getMonth()];
    const device = window.innerWidth < 768 ? 'Mobile' : 'Desktop';
    a.download = `${device}-${h}.${m}${ampm}-${day}-wXp-${month}-${now.getFullYear()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    const projects = getSavedProjects();
    import('@/platform/folderBackup').then(fb => fb.saveExportCopy(a.download, blob)).then(ok => ok && notify('info', 'A copy was also saved in your wXp folder › Exports', { category: 'backup' }));
    notify('success', `Exported ${projects.length} project(s), ${(state.priceDatabase || []).length} price item(s)`, { category: 'backup' });
    recordBackupDate();
  };

  /** Import ONLY projects from a file; quotes, prices, materials and notes are merged in (never replaced or rolled back). */
  const handleImportProjectsOnly = (file: File) => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = upgradeBackup(JSON.parse(e.target?.result as string)).data;
        const n = Array.isArray(data.projects) ? importProjects(data.projects as SavedProject[]) : 0;
        const merged = mergeTeamData(stateRef.current, {
          priceDatabase: data.priceDatabase || data.session?.priceDatabase || [],
          supplierQuotes: data.supplierQuotes || data.session?.supplierQuotes || [],
          materials: data.materials || data.session?.materials || [],
        });
        const ns = { ...stateRef.current, priceDatabase: merged.priceDatabase, supplierQuotes: merged.supplierQuotes, materials: merged.materials };
        const added = (merged.priceDatabase.length - (stateRef.current.priceDatabase || []).length) + (merged.materials.length - (stateRef.current.materials || []).length);
        setState(ns); saveState(ns);
        notify('success', `${n} project(s) added. Your own quotes, prices and notes were kept${added > 0 ? ` (${added} missing item(s) filled in from the file)` : ''}.`, { category: 'restore' });
      } catch (err: any) { notify('error', `Could not read that file: ${err?.message || 'invalid backup'}`, { category: 'restore' }); }
    };
    reader.readAsText(file);
  };
  const projectsOnlyRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const h = () => projectsOnlyRef.current?.click();
    window.addEventListener('wxp:import-projects-only', h);
    return () => window.removeEventListener('wxp:import-projects-only', h);
  }, []);
  // Rollover: when the app starts, whatever the wXp folder's database holds that this app does not is ADDED (never replaces).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fb = await import('@/platform/folderBackup');
      const file = await fb.readDatabaseFile();
      if (!file || cancelled) return;
      const cur = stateRef.current;
      const merged = mergeTeamData(cur, { priceDatabase: file.priceDatabase, supplierQuotes: file.supplierQuotes, materials: file.materials });
      saveTombstones(mergeTombstones(getTombstones(), file.tombstones, { price: new Set(merged.priceDatabase.map((x: any) => x.id)), quote: new Set(merged.supplierQuotes.map((x: any) => x.id)), material: new Set(merged.materials.map((x: any) => x.id)) }));
      const fresh = newNotes(getNotes(), file.notes || [], getTombstones().note);
      if (fresh.length) saveNotes([...getNotes(), ...fresh.map((n: any) => ({ id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: n.text || '', completed: n.completed ?? false, createdAt: n.createdAt || new Date().toISOString() }))]);
      importDescriptionLibrary(file.descriptionLibrary); importConfirmedLinks(file.confirmedLinks);
      if (merged.report.added === 0 && merged.report.updated === 0) return;
      const ns = { ...cur, priceDatabase: merged.priceDatabase, supplierQuotes: merged.supplierQuotes, materials: rebuildMaterials(merged.priceDatabase, merged.materials) };
      setState(ns); saveState(ns);
      notify('info', `Database rolled over from your wXp folder: ${merged.report.added} added, ${merged.report.updated} updated. Nothing was removed.`, { category: 'restore' });
    })().catch(() => {});
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The shared database (quotes, prices, materials, notes) is kept current in the wXp folder, quietly
  useEffect(() => {
    import('@/platform/folderBackup').then(fb => fb.scheduleDatabaseSave(() => ({
      app: 'wXp-database', savedAt: new Date().toISOString(), priceDatabase: stateRef.current.priceDatabase, supplierQuotes: stateRef.current.supplierQuotes,
      materials: stateRef.current.materials, notes: getNotes(), descriptionLibrary: getDescriptionLibrary(),
      confirmedLinks: getConfirmedLinks(), tombstones: getTombstones(),
    })));
  }, [state.priceDatabase, state.supplierQuotes, state.materials]);

  const jsonFallbackRef = useRef<HTMLInputElement>(null);
  const handleImportRequest = (file: File) => {
    setRestoreConfirm({ type: 'json', file });
  };

  const handleImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        // Any wXp backup (Zite-era files have no schemaVersion = schema 1) is upgraded to the current data schema first.
        const upgraded = upgradeBackup(JSON.parse(e.target?.result as string));
        const data = upgraded.data;
        const parts: string[] = [];

        // 0. Save global import provenance
        const importDevice = window.innerWidth < 768 ? 'Mobile' : 'Desktop';
        const importStamp = { device: importDevice, at: new Date().toISOString() };
        if (data.exportedFrom) {
          saveImportProvenance({ exportedFrom: data.exportedFrom, importedFrom: importStamp });
        } else {
          saveImportProvenance({ importedFrom: importStamp });
        }

        // 1. Import projects (local)
        let projectCount = 0;
        if (data.projects && Array.isArray(data.projects)) {
          projectCount = importProjects(data.projects as SavedProject[]);
        }
        if (projectCount > 0) parts.push(`${projectCount} project(s)`);

        // One shared routine: the file's database is ADDED to yours, history stays the app's, current work is kept
        const restored = restoreFromBackup(data, stateRef.current);
        let newState = restored.state; const merged = restored.merged;
        if (restored.categoriesFallback) notify('warning', 'Your BOQ categories were not found in this backup — default template was used. Your projects and price database were still restored.', { category: 'restore' });
        if (merged.report.skippedDeleted > 0) notify('info', `${merged.report.skippedDeleted} item(s) you had deleted were not brought back.`, { category: 'restore' });

        const priceCount = merged.priceDatabase.length;
        if (priceCount > 0) parts.push(`${priceCount} price item(s)`);

        // Apply state
        // Cross-reference BOQ items against current price database
        const xref = crossReferenceItems(newState.categories, newState.materials || [], newState.priceDatabase || []);
        newState.categories = xref.categories;
        if (xref.linked > 0) parts.push(`${xref.linked} item(s) linked`);
        if (xref.unlinked > 0) parts.push(`${xref.unlinked} unmatched`);

        newState = withMergedLog(newState);
        setState(newState);
        saveState(newState);
        historyRef.current = [{ state: newState, changedTab: newState.activeCategoryId }];
        historyIndexRef.current = 0;

        importErrorLog(data.errorLog);
        importDescriptionLibrary(data.descriptionLibrary);
        importIdeaStates(data.ideaStates);
      importSearchPriority(data.searchPriority);
      importSearchHistory(data.searchHistory);
      importCalcData(data.calculator);
        importConfirmedLinks(data.confirmedLinks);
        // Restore notes from import
        if (restored.notes.length > 0) {
          const existing = getNotes();
          const existingTexts = new Set(existing.map((n: any) => (n.text || '').trim().toLowerCase()));
          const newNotes = restored.notes
            .filter((n: any) => !existingTexts.has((n.text || '').trim().toLowerCase()))
            .map((n: any) => ({
              id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              text: n.text || '',
              completed: n.completed ?? false,
              createdAt: n.createdAt || new Date().toISOString(),
            }));
          if (newNotes.length > 0) {
            saveNotes([...existing, ...newNotes]);
            parts.push(`${newNotes.length} note(s)`);
          }
        }

        // Record as backup activity so weekly reminder doesn't nag
        recordBackupDate();

        if (parts.length > 0) {
          notify('success', `Imported ${parts.join(', ')}`, { category: 'restore' });
        } else {
          notify('success', 'Backup restored — session state updated', { category: 'restore' });
        }
      } catch (err) {
        console.error('Import failed', err);
        notify('error', err instanceof UnsupportedBackupError ? err.message : `Invalid backup file${err instanceof Error && err.message ? ` (${err.message})` : ''}`, { category: 'restore' });
      }
    };
    reader.readAsText(file);
  };

  // Google Drive backup/restore
  const [isDriveBackingUp, setIsDriveBackingUp] = useState(false);
  const [isDriveRestoring, setIsDriveRestoring] = useState(false);
  const [driveWarning, setDriveWarning] = useState<{
    device: string;
    exportedAt: string;
    relativeTime: string;
  } | null>(null);

  const currentDevice = typeof window !== 'undefined' && window.innerWidth < 768 ? 'Mobile' : 'Desktop';

  const performBackupDrive = async (): Promise<boolean> => {
    setIsDriveBackingUp(true);

    // Safety: refuse to backup if the export is trivially small (< 5KB = basically empty)
    const preCheck = exportAllData(stateRef.current);
    const preJson = JSON.stringify(preCheck);
    if (preJson.length < 5000 && (!Array.isArray(stateRef.current.categories) || stateRef.current.categories.length === 0) && getSavedProjects().length === 0) {
      notify('warning', 'Backup aborted — your current session appears empty. This prevents overwriting a good backup with empty data. Load or restore a project first, then try again.', { category: 'backup' });
      setIsDriveBackingUp(false);
      return false;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      notify('warning', "You're offline — Backup skipped. Use Export JSON to save a copy to this device.", { category: 'backup' });
      toast.warning("You're offline — Backup skipped", {
        duration: 15000,
        action: { label: 'Export JSON instead', onClick: () => handleExport() },
      });
      setIsDriveBackingUp(false);
      return false;
    }
    try {
      await ensureDriveReady();
    } catch (e) {
      reportDriveUnavailable('Backup', e, 'backup', { label: 'Export JSON instead', onClick: () => handleExport() }, () => performBackupDrive());
      setIsDriveBackingUp(false);
      return false;
    }
    const toastId = toast.loading('Backing up to the wXp folder…');
    try {
      const { backupToDrive } = await import('@/platform/api');

      // Build backup data and upload as a file to get a URL (avoids request size limits)
      const data = exportAllData(stateRef.current);
      const dataJson = JSON.stringify(data);
      const sizeInfo = analyzeBackupSize(data);
      toast.loading(`Backing up to the wXp folder… (${formatBytes(sizeInfo.totalBytes)})`, { id: toastId });
      const blob = new Blob([dataJson], { type: 'application/json' });
      const file = new File([blob], 'wXp-Backup.json', { type: 'application/json' });
      const isNetErr = (e: any) => /failed to fetch|network|load failed/i.test(e?.message || '');
      const waits = [2000, 5000, 10000];
      let fileUrl = '';
      for (let attempt = 0; ; attempt++) {
        try { fileUrl = (await uploadFile(file)).url; break; }
        catch (e) {
          if (!isNetErr(e) || attempt >= waits.length) throw e;
          toast.loading(`Upload interrupted — retrying (${attempt + 1}/${waits.length})…`, { id: toastId });
          await new Promise(r => setTimeout(r, waits[attempt]));
        }
      }
      toast.loading('Saving backup into the wXp folder…', { id: toastId });

      let result;
      try { result = await withDriveRetry(() => backupToDrive({ fileUrl })); }
      catch (e) {
        if (!isNetErr(e)) throw e;
        toast.loading('Connection dropped — retrying the wXp folder copy…', { id: toastId });
        await new Promise(r => setTimeout(r, 3000));
        result = await withDriveRetry(() => backupToDrive({ fileUrl }));
      }
      toast.dismiss(toastId);
      const projects = getSavedProjects();
      notify('success', `${result.message} — ${projects.length} project(s), ${(stateRef.current.priceDatabase || []).length} price item(s)`, { category: 'backup' });
      recordBackupDate();

      // Also create a timestamped archive copy (best-effort)
      try {
        const { archiveToDrive } = await import('@/platform/api');
        await withDriveRetry(() => archiveToDrive({ fileUrl, viewMode: stateRef.current.viewMode }));
      } catch { /* archive is best-effort */ }
      return true;
    } catch (err: any) {
      toast.dismiss(toastId);
      const msg = err?.message || 'Unknown error';
      const details = formatErrorDetails(err);
      if (isDriveAuthError(err)) {
        reportDriveUnavailable('Backup', err, 'backup', { label: 'Export JSON instead', onClick: () => handleExport() }, () => performBackupDrive());
      } else if (handleNotPublished('Backup', err, 'backup')) {
        // publish message shown
      } else if (msg.includes('Failed to fetch')) {
        notify('error', 'Backup failed — network problem or the backup may be too large to send. Your data is safe: use Export JSON as the reliable alternative, then try the wXp folder backup again.', { details, category: 'backup' });
        toast.error('Backup failed after 3 retries', {
          description: 'Your data is safe. Save a copy to this device instead.',
          duration: 15000,
          action: { label: 'Export JSON instead', onClick: () => handleExport() },
        });
      } else {
        notify('error', `Backup failed: ${msg}`, { details, category: 'backup' });
      }
      return false;
    } finally {
      setIsDriveBackingUp(false);
    }
  };

  const getRelativeTime = (dateStr: string) => {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diffMs = now - then;
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
    const days = Math.floor(hrs / 24);
    return `${days} day${days === 1 ? '' : 's'} ago`;
  };

  const handleBackupDrive = () => {
    setBackupConfirm(true);
  };

  /** Folder access must be (re)granted from a click — do it first, then carry on. */
  const folderAccess = async (what: string) => {
    const { ensureAccess } = await import('@/platform/workspace');
    const a = await ensureAccess();
    if (a === 'ok') return true;
    notify('warning', a === 'none' ? `${what}: no wXp folder is linked yet — choose one in the window that just opened.` : `${what}: access to the wXp folder was not allowed.`, { category: 'backup' });
    if (a === 'none') (await import('./components/ProjectsFolderDialog')).openProjectsFolder();
    return false;
  };

  const handleBackupDriveConfirmed = async () => {
    setBackupConfirm(false);
    if (!(await folderAccess('Backup'))) return;
    // Pre-check: is there an existing backup from a different device?
    setIsDriveBackingUp(true);
    try {
      const { checkDriveBackup } = await import('@/platform/api');
      const meta = await withDriveRetry(() => checkDriveBackup({}));

      if (meta.exists && meta.device && meta.device !== currentDevice) {
        // Different device made the last backup — show warning
        const exportedAt = meta.exportedAt || meta.modifiedTime || '';
        setDriveWarning({
          device: meta.device,
          exportedAt,
          relativeTime: exportedAt ? getRelativeTime(exportedAt) : 'unknown time',
        });
        setIsDriveBackingUp(false);
        return; // Don't backup yet — wait for user decision
      }

      // Same device or no existing backup — proceed silently
      await performBackupDrive();
    } catch (e) {
      if (isDriveAuthError(e)) {
        reportDriveUnavailable('Backup', e, 'backup', { label: 'Export JSON instead', onClick: () => handleExport() }, () => performBackupDrive());
        setIsDriveBackingUp(false);
        return;
      }
      // If check fails for another reason, proceed with backup anyway
      await performBackupDrive();
    }
  };

  const handleRestoreDriveRequest = () => {
    setRestoreConfirm({ type: 'drive' });
  };

  const handleRestoreDrive = async () => {
    if (!(await folderAccess('Restore'))) return;
    setIsDriveRestoring(true);
    try {
      await ensureDriveReady();
    } catch (e) {
      reportDriveUnavailable('Drive restore', e, 'restore', { label: 'Import JSON instead', onClick: () => jsonFallbackRef.current?.click() }, () => handleRestoreDrive());
      setIsDriveRestoring(false);
      return;
    }
    const toastId = toast.loading('Restoring from the wXp folder…');
    try {
      const { restoreFromDrive } = await import('@/platform/api');
      const result = await withDriveRetry(() => restoreFromDrive({}));
      if (!result.found || !result.dataJson) {
        toast.dismiss(toastId);
        notify('warning', 'No backup found in the wXp folder yet', { category: 'restore' });
        return;
      }
      const data = JSON.parse(result.dataJson);

      // Check if main backup has a broken/empty session — fall back to archives
      const sessionHasCats = data.session?.categories && Array.isArray(data.session.categories) && data.session.categories.length > 0;
      if (!sessionHasCats) {
        notify('warning', 'Main backup has an incomplete session — searching archives for complete data…', { category: 'restore' });
        try {
          const { listDriveArchives, restoreArchive } = await import('@/platform/api');
          const { archives } = await withDriveRetry(() => listDriveArchives({}));
          let archiveRestored = false;
          for (const arch of archives) {
            try {
              const archResult = await withDriveRetry(() => restoreArchive({ fileId: arch.id }));
              if (!archResult.found || !archResult.dataJson) continue;
              const archData = JSON.parse(archResult.dataJson);
              const archHasCats = archData.session?.categories && Array.isArray(archData.session.categories) && archData.session.categories.length > 0;
              if (archHasCats) {
                // Use archive data instead — merge its session into data
                data.session = archData.session;
                if (archData.projects && Array.isArray(archData.projects) && archData.projects.length > 0) {
                  data.projects = archData.projects;
                }
                if (archData.notes && Array.isArray(archData.notes) && archData.notes.length > (data.notes?.length || 0)) {
                  data.notes = archData.notes;
                }
                // Keep whichever priceDatabase is larger (union happens later)
                if (archData.priceDatabase && archData.priceDatabase.length > (data.priceDatabase?.length || 0)) {
                  data.priceDatabase = archData.priceDatabase;
                }
                if (archData.supplierQuotes && archData.supplierQuotes.length > (data.supplierQuotes?.length || 0)) {
                  data.supplierQuotes = archData.supplierQuotes;
                }
                if (archData.materials && archData.materials.length > (data.materials?.length || 0)) {
                  data.materials = archData.materials;
                }
                notify('success', `Main backup was incomplete — restored from archive "${arch.name}" instead.`, { category: 'restore' });
                archiveRestored = true;
                break;
              }
            } catch { continue; }
          }
          if (!archiveRestored) {
            notify('warning', 'No complete archive found either — restoring with available data (default categories will be used).', { category: 'restore' });
          }
        } catch (archErr: any) {
          notify('warning', `Could not search archives: ${archErr?.message || 'unknown error'}. Restoring with available data.`, { category: 'restore' });
        }
      }

      const parts: string[] = [];

      // 0. Save provenance (same as JSON import)
      const importDevice = window.innerWidth < 768 ? 'Mobile' : 'Desktop';
      const importStamp = { device: importDevice, at: new Date().toISOString(), method: 'drive' as string };
      if (data.exportedFrom) {
        saveImportProvenance({ exportedFrom: { ...data.exportedFrom, method: data.exportedFrom.method || 'drive' }, importedFrom: importStamp });
      } else {
        saveImportProvenance({ importedFrom: importStamp });
      }

      // 1. Import projects — dedup by ID
      let projectCount = 0;
      if (data.projects && Array.isArray(data.projects)) {
        projectCount = importProjects(data.projects as SavedProject[]);
      }
      if (projectCount > 0) parts.push(`${projectCount} project(s)`);

      // One shared routine: the file's database is ADDED to yours, history stays the app's, current work is kept
      const restored = restoreFromBackup(data, stateRef.current);
      let newState = restored.state; const merged = restored.merged;
      if (restored.categoriesFallback) notify('warning', 'Your BOQ categories were not found in this backup — default template was used. Your projects and price database were still restored.', { category: 'restore' });
      if (merged.report.skippedDeleted > 0) notify('info', `${merged.report.skippedDeleted} item(s) you had deleted were not brought back.`, { category: 'restore' });

      const priceCount = merged.priceDatabase.length;
      if (priceCount > 0) parts.push(`${priceCount} price item(s)`);

      // Apply state (same as JSON import)
      // Cross-reference all BOQ items against the current price database
      const xref = crossReferenceItems(newState.categories, newState.materials || [], newState.priceDatabase || []);
      newState.categories = xref.categories;
      if (xref.linked > 0) parts.push(`${xref.linked} item(s) linked`);
      if (xref.unlinked > 0) parts.push(`${xref.unlinked} unmatched`);

      newState = withMergedLog(newState);
      setState(newState);
      saveState(newState);
      historyRef.current = [{ state: newState, changedTab: newState.activeCategoryId }];
      historyIndexRef.current = 0;

      importErrorLog(data.errorLog);
      importDescriptionLibrary(data.descriptionLibrary);
      importIdeaStates(data.ideaStates);
      importSearchPriority(data.searchPriority);
      importSearchHistory(data.searchHistory);
      importCalcData(data.calculator);
      importConfirmedLinks(data.confirmedLinks);
      // Restore notes from backup
      if (restored.notes.length > 0) {
        const existing = getNotes();
        const existingTexts = new Set(existing.map((n: any) => (n.text || '').trim().toLowerCase()));
        const newNotes = restored.notes
          .filter((n: any) => !existingTexts.has((n.text || '').trim().toLowerCase()))
          .map((n: any) => ({
            id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            text: n.text || '',
            completed: n.completed ?? false,
            createdAt: n.createdAt || new Date().toISOString(),
          }));
        if (newNotes.length > 0) {
          saveNotes([...existing, ...newNotes]);
          notify('success', `${newNotes.length} note(s) restored`, { category: 'notes' });
        }
      }

      toast.dismiss(toastId);
      // Record as backup activity so weekly reminder resets
      recordBackupDate();
      if (parts.length > 0) {
        notify('success', `Restored from the wXp folder: ${parts.join(', ')}`, { category: 'restore' });
      } else {
        notify('success', 'Backup restored from the wXp folder', { category: 'restore' });
      }
    } catch (err: any) {
      toast.dismiss(toastId);
      if (isDriveAuthError(err)) {
        reportDriveUnavailable('Drive restore', err, 'restore', { label: 'Import JSON instead', onClick: () => jsonFallbackRef.current?.click() }, () => handleRestoreDrive());
      } else if (handleNotPublished('Drive restore', err, 'restore')) {
        // publish message shown
      } else {
        notify('error', `Drive restore failed: ${err?.message || 'Unknown error'}`, { details: formatErrorDetails(err), category: 'restore' });
      }
    } finally {
      setIsDriveRestoring(false);
    }
  };

  // Workspace Export — Save + Version Check + Backup to Drive + Export JSON in sequence
  const [unsyncedDrawings, setUnsyncedDrawings] = useState<AppState['drawingRegister']>([]);
  const [syncingDrawings, setSyncingDrawings] = useState(false);

  const handleExportWorkspace = () => {
    const unsynced = (stateRef.current.drawingRegister || []).filter(d => d.fileUrl && !d.driveFileId && !d.fileUrl.startsWith('data:'));
    if (unsynced.length > 0) { setUnsyncedDrawings(unsynced); return; }
    runExportWorkspace();
  };

  const syncDrawingsThenExport = async () => {
    setSyncingDrawings(true);
    try { await ensureDriveReady(); }
    catch (e) {
      reportDriveUnavailable('Drawing upload', e, 'backup');
      setSyncingDrawings(false);
      setUnsyncedDrawings([]);
      runExportWorkspace();
      return;
    }
    const { uploadDrawingToDrive } = await import('@/platform/api');
    let register = [...(stateRef.current.drawingRegister || [])];
    let failed = 0;
    for (const d of unsyncedDrawings) {
      try {
        const res = await withDriveRetry(() => uploadDrawingToDrive({
          fileUrl: d.fileUrl!,
          fileName: [d.number, d.title].filter(Boolean).join(' - ') || 'Drawing',
          projectName: stateRef.current.project.name || 'Untitled Project',
          mimeType: d.fileType === 'pdf' ? 'application/pdf' : /\.png(\?|$)/i.test(d.fileUrl!) ? 'image/png' : 'image/jpeg',
        }));
        register = register.map(r => r.id === d.id ? { ...r, driveFileId: res.driveFileId, ...(res.thumbnailUrl ? { thumbnailUrl: res.thumbnailUrl } : {}) } : r);
      } catch { failed++; }
    }
    update({ drawingRegister: register });
    stateRef.current = recalculate({ ...stateRef.current, drawingRegister: register });
    setSyncingDrawings(false);
    setUnsyncedDrawings([]);
    if (failed > 0) notify('warning', `${failed} drawing(s) could not be uploaded to the wXp folder — their files are kept as links in this backup.`, { category: 'backup' });
    else notify('success', `${unsyncedDrawings.length} drawing(s) uploaded to the wXp folder`, { category: 'backup' });
    runExportWorkspace();
  };

  const runExportWorkspace = async () => {
    setIsExportingWorkspace(true);
    const toastId = toast('Exporting workspace…', {
      duration: Infinity,
      description: '① Checking version…',
      icon: <Loader2 className="w-4 h-4 animate-spin text-primary" />,
    });

    try {
      // Step 0: Version auto-bump
      const versionInfo = computeExportVersion(stateRef.current);
      const sizeAnalysis = analyzeBackupSize(exportAllData(stateRef.current));
      const sizeLabel = formatBytes(sizeAnalysis.totalBytes);
      const sizeTop = sizeAnalysis.parts.filter(p => p.bytes > 0).slice(0, 4).map(p => `${p.label} ${formatBytes(p.bytes)}`).join(' · ');
      const versionLabel = versionInfo.bumpType === 'none'
        ? `v${versionInfo.version}`
        : `v${versionInfo.version} (${versionInfo.bumpType} bump — ${versionInfo.newEntries} new update${versionInfo.newEntries !== 1 ? 's' : ''})`;

      toast('Exporting workspace…', {
        id: toastId,
        duration: Infinity,
        description: `✓ Version ${versionLabel} · ${sizeLabel}  ② Saving project…`,
        icon: <Loader2 className="w-4 h-4 animate-spin text-primary" />,
      });

      // Step 1: Save
      handleSave();
      toast('Exporting workspace…', {
        id: toastId,
        duration: Infinity,
        description: `✓ ${versionLabel}  ✓ Saved  ③ Backing up to the wXp folder…`,
        icon: <Loader2 className="w-4 h-4 animate-spin text-primary" />,
      });

      // Step 2: Backup to Drive
      const driveOk = await performBackupDrive();
      const driveMark = driveOk ? '✓ Backup' : '✗ Backup failed';
      toast('Exporting workspace…', {
        id: toastId,
        duration: Infinity,
        description: `✓ ${versionLabel}  ✓ Saved  ${driveMark}  ④ Exporting JSON…`,
        icon: <Loader2 className="w-4 h-4 animate-spin text-primary" />,
      });

      // Step 3: Merge any new hardcoded version history entries, record version, and add export entry BEFORE exporting JSON
      let currentHistory = [...(stateRef.current.versionHistory || [])];
      // Merge new default entries that may have been added in code but not yet synced to state
      const existingIds = new Set(currentHistory.map(e => e.id));
      for (const entry of getDefaultVersionHistory()) {
        if (!existingIds.has(entry.id)) {
          currentHistory.push(entry);
        }
      }
      recordExportVersion(versionInfo.version, currentHistory.length + 1);

      const exportEntry: VersionEntry = {
        id: `vh_export_${Date.now()}`,
        version: versionInfo.version,
        timestamp: new Date().toISOString(),
        title: `WXP v${versionInfo.version} — WS61 Export`,
        description: `WXP workspace export — project saved, backed up to the wXp folder, and JSON exported.${versionInfo.bumpType !== 'none' ? ` Version ${versionInfo.bumpType} bump (${versionInfo.newEntries} new update${versionInfo.newEntries !== 1 ? 's' : ''} since last export).` : ''}`,
        conversationLog: '',
        continuationPrompt: '',
      };
      update({ versionHistory: [...currentHistory, exportEntry] });

      // Step 4: Export JSON (now includes the version entry via stateRef)
      handleExport();

      if (!driveOk) {
        toast.warning(`Workspace exported without Backup — ${versionLabel}`, {
          id: toastId,
          description: '✓ Version stamped  ✓ Saved  ✗ Backup failed  ✓ JSON exported',
          duration: 8000,
        });
        notify('warning', `Workspace export (${versionLabel}) saved and exported JSON, but the the wXp folder backup failed — see the Activity Log for details`, { category: 'backup' });
        return;
      }
      toast.success(`Workspace exported — ${versionLabel}`, {
        id: toastId,
        description: `✓ Version stamped  ✓ Saved  ✓ Backup  ✓ JSON exported · ${sizeLabel} — largest: ${sizeTop}`,
        duration: 8000,
      });
      notify('success', `Workspace export complete (${versionLabel}) — project saved, backed up to the wXp folder, and JSON exported`, { category: 'backup' });
    } catch (err: any) {
      toast.error('Workspace export failed', {
        id: toastId,
        description: `Error: ${err?.message || 'Unknown error'}`,
        duration: 8000,
      });
      notify('error', `Workspace export failed: ${err?.message || 'Unknown error'}`, { details: formatErrorDetails(err), category: 'backup' });
    } finally {
      setIsExportingWorkspace(false);
    }
  };

  // Handle restore confirmation
  const [bringBackDeleted, setBringBackDeleted] = useState(false);
  const handleRestoreConfirm = () => {
    if (!restoreConfirm) return;
    setIgnoreDeletionsOnce(bringBackDeleted); setBringBackDeleted(false);
    const { type, file, archiveId } = restoreConfirm;
    setRestoreConfirm(null);
    if (type === 'drive') {
      handleRestoreDrive();
    } else if (type === 'json' && file) {
      handleImport(file);
    }
    // archive is handled inside ArchiveBrowserDialog
  };

  if (printSheet) return <><PrintView state={state} sheet={printSheet} onClose={() => setPrintSheet(null)} /><Toaster /></>;

  // Redirect stale mobile tabs
  const effectiveTab = (state.mobileTab === 'formulas') ? 'setup' : state.mobileTab;
  const activeCat = state.categories.find(c => c.id === state.activeCategoryId);
  const noteContext = [state.project?.name, activeCat ? `BOQ · ${activeCat.label}` : state.activeCategoryId].filter(Boolean).join(' · ');

  shortcutActionsRef.current = {
    openShortcuts: () => setShowShortcuts(true),
    toggleHelp: () => setShowHelp(o => !o),
    backup: () => { if (!isDriveBackingUp) handleBackupDrive(); },
    exportWorkspace: () => { if (!isExportingWorkspace) handleExportWorkspace(); },
    toggleNotepad: () => setShowNotepad(o => !o),
    toggleLog: () => setShowNotifications(o => !o),
    goCategory: (i: number) => { const c = state.categories[i]; if (c) goTab(c.id); },
    stepCategory: (d: number) => {
      const cats = state.categories; if (!cats.length) return;
      const cur = cats.findIndex(c => c.id === state.activeCategoryId);
      const next = cur === -1 ? 0 : (cur + d + cats.length) % cats.length;
      goTab(cats[next].id);
    },
  };

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      <input ref={projectsOnlyRef} type="file" accept=".json,application/json" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleImportProjectsOnly(f); e.target.value = ''; }} />
      <input ref={jsonFallbackRef} type="file" accept=".json" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleImportRequest(f); e.target.value = ''; }} />
      <Header state={state} onViewMode={m => chooseView(m)} viewChoice={viewChoice} onNewProject={() => setShowNewConfirm(true)}
        onPrint={() => setPrintSheet('summary')} onPrintSheet={setPrintSheet} onSave={handleSave} onOpenProjects={() => setShowProjects(true)}
        onUndo={handleUndo} onRedo={handleRedo} canUndo={canUndo} canRedo={canRedo}
        undoSteps={historyRef.current.map(h => ({ label: h.label, at: h.at }))} undoIndex={historyIndexRef.current}
        onJumpHistory={jumpToHistory} onOpenHistoryPanel={() => setShowUndoHistory(true)}
        onExport={handleExport} onImport={handleImportRequest}
        onBackupDrive={handleBackupDrive} onRestoreDrive={handleRestoreDriveRequest} onOpenArchives={() => setShowArchives(true)}
        onOpenHelp={() => setShowHelp(true)}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onOpenPageHelp={() => setShowPageHelp(true)}
        onOpenSearch={() => setShowSearch(true)}
        notepadOpen={showNotepad}
        onToggleNotepad={() => setShowNotepad(o => !o)}
        notepadCount={notepadCount}
        onOpenNotifications={() => setShowNotifications(true)}
        onSaveSnapshot={handleSaveSnapshot}
        onOpenSnapshots={() => setShowSnapshots(true)}
        autoSaveStatus={autoSaveStatus}
        lastSavedAt={lastSavedAt}
        isDriveBackingUp={isDriveBackingUp} isDriveRestoring={isDriveRestoring}
        onOpenVersionHistory={() => setShowVersionHistory(true)}
        onExportWorkspace={handleExportWorkspace}
        isExportingWorkspace={isExportingWorkspace}
        savedProjects={savedProjects} onSwitchProject={handleLoadProject} />

      {/* Main content */}

      {state.viewMode === 'desktop' || state.viewMode === 'laptop' ? (
        <main className="flex-1 overflow-hidden tier-5">
          <DesktopLayout state={state} onChange={update} onPrintSheet={setPrintSheet} highlightedItemId={highlightedItemId}
            onOpenCalc={() => setShowCalcDialog(true)} forceCollapseLeft={false} />
        </main>
      ) : (
        <MobileLayout state={state} onChange={update} highlightedItemId={highlightedItemId} onPrintSheet={setPrintSheet}
          onOpenCalc={() => setShowCalcDialog(true)} effectiveTab={effectiveTab} />
      )}

      {/* Material Calculation dialog */}
      <Dialog open={showCalcDialog} onOpenChange={setShowCalcDialog}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-hidden flex flex-col p-0">
          <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border">
            <DialogTitle className="text-base font-semibold">Material Calculation</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-auto">
            <RightPanel state={state} onChange={update} onPrintSheet={setPrintSheet} />
          </div>
        </DialogContent>
      </Dialog>

      <ProjectsDialog open={showProjects} onOpenChange={setShowProjects} onLoad={handleLoadProject} />

      <AlertDialog open={showNewConfirm} onOpenChange={setShowNewConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>New Project?</AlertDialogTitle><AlertDialogDescription>This will reset the BOQ, dimensions, and project details to defaults. Your price database, materials library, and invoice company details will be preserved.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={confirmNew}>Start New</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Drive cross-device backup warning */}
      <AlertDialog open={!!driveWarning} onOpenChange={(open) => { if (!open) setDriveWarning(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CloudUpload className="w-5 h-5 text-warning" />
              Overwrite backup from {driveWarning?.device}?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">
                The current the wXp folder backup was made from your <strong>{driveWarning?.device}</strong> — <strong>{driveWarning?.relativeTime}</strong>.
              </span>
              <span className="block">
                You're now on <strong>{currentDevice}</strong>. Backing up will <strong>overwrite</strong> that {driveWarning?.device} backup with your current {currentDevice} data.
              </span>
              <span className="block text-warning font-medium">
                If you've made changes on your {driveWarning?.device} that aren't on this {currentDevice} yet, consider restoring first.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button variant="outline" onClick={() => { setDriveWarning(null); handleRestoreDrive(); }}>
              <CloudDownload className="w-4 h-4 mr-1.5" /> Restore First
            </Button>
            <AlertDialogAction onClick={() => { setDriveWarning(null); performBackupDrive(); }}
              className="bg-warning hover:bg-warning/85 text-warning-foreground">
              Overwrite Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Backup confirmation dialog */}
      <AlertDialog open={backupConfirm} onOpenChange={(open) => { if (!open) setBackupConfirm(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <CloudUpload className="w-5 h-5 text-primary" />
              Back up to the wXp folder?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">
                This will <strong>overwrite your existing the wXp folder backup</strong> with your current session data.
              </span>
              <span className="block text-warning font-medium">
                If you've accidentally deleted items or made unwanted changes, backing up now will replace the previous good backup. A timestamped archive copy is saved automatically, but check your work before proceeding.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBackupDriveConfirmed}>
              <CloudUpload className="w-4 h-4 mr-1.5" /> Back Up Now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Weekly backup prompt banner */}
      {showBackupPrompt && (
        <div role="status" className="fixed bottom-20 right-4 lg:bottom-24 lg:right-14 z-50 bg-card/95 backdrop-blur border border-warning/30 rounded-lg shadow-md pl-2 pr-1 py-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 w-[calc(100%-2rem)] lg:w-auto max-w-md animate-in fade-in slide-in-from-bottom-1 duration-300">
          <div className="flex items-center gap-2 flex-1 min-w-[150px]">
            <div className="w-7 h-7 rounded-md bg-warning/10 flex items-center justify-center shrink-0">
              <AlertTriangleIcon className="w-3.5 h-3.5 text-warning" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground leading-tight">Backup overdue · 7+ days</p>
            </div>
          </div>
          <div className="flex gap-1 ml-auto">
            <Button size="sm" variant="ghost" className="text-xs h-7 px-2 text-muted-foreground" onClick={() => { setShowBackupPrompt(false); dismissBackupPrompt(); }}>
              Dismiss
            </Button>
            <Button size="sm" variant="secondary" className="text-xs h-7 px-2.5 gap-1.5" onClick={() => { setShowBackupPrompt(false); handleExport(); }}>
              <Download className="w-3.5 h-3.5" /> Export
            </Button>
            <Button size="sm" className="text-xs h-7 px-2.5 gap-1.5" onClick={() => { setShowBackupPrompt(false); handleBackupDrive(); }}>
              <CloudUpload className="w-3.5 h-3.5" /> Back up
            </Button>
          </div>
        </div>
      )}

      {/* Archive browser dialog */}
      <ArchiveBrowserDialog
        open={showArchives}
        onOpenChange={setShowArchives}
        currentState={state}
        onRestore={(restored) => {
          const newState = withMergedLog(restored);
          setState(newState);
          saveState(newState);
          historyRef.current = [{ state: newState, changedTab: newState.activeCategoryId }];
          historyIndexRef.current = 0;
        }}
      />

      <HelpGuide open={showHelp} onOpenChange={setShowHelp} initialQuery={helpQuery} onOpenShortcuts={() => { setShowHelp(false); setShowShortcuts(true); }} />
      <ShortcutsGuide open={showShortcuts} onOpenChange={setShowShortcuts} />
      <PageHelpDesk open={showPageHelp} onOpenChange={setShowPageHelp} pageId={state.activeCategoryId}
        isBoqCategory={state.categories.some(c => c.id === state.activeCategoryId)}
        onOpenFullGuide={() => setShowHelp(true)} />
      <UndoHistoryPanel open={showUndoHistory} onOpenChange={setShowUndoHistory}
        log={state.changeLog || []} onRestore={restoreChange} />
      <QuickCalculator open={showCalc} onClose={() => setShowCalc(false)} />
      <NotepadFab open={showNotepad} onClose={() => setShowNotepad(false)} context={noteContext} />
      <NotificationLog open={showNotifications} onOpenChange={setShowNotifications} />
      <VersionHistoryDrawer open={showVersionHistory} onOpenChange={setShowVersionHistory} entries={state.versionHistory || []} />
      <QuickSearch open={showSearch} onOpenChange={setShowSearch} state={state}
        onGoTab={goTab}
        onGoPrices={() => { window.dispatchEvent(new Event('wxp:show-prices')); update({ mobileTab: 'prices' }); }}
        onOpenDrawing={id => goThen('drawings', 'wxp:open-drawing', id)}
        onOpenSketch={id => goThen('3dDraft', 'wxp:open-sketch', id)}
        onOpenItem={openItem}
        onLoadProject={handleLoadProject}
        onSelectVersion={id => { const c = state.categories.find(x => x.id === state.activeCategoryId) || state.categories[0]; if (c) goTab(c.id); update({ activeVersionId: id }); }}
        onOpenHelp={q => { setHelpQuery(q); setShowHelp(true); }}
        actions={[
          { id: 'save', label: 'Save project', hint: 'Ctrl+S', run: () => handleSaveRef.current() },
          { id: 'print', label: 'Print / PDF current sheet', hint: 'Ctrl+P', run: printCurrent },
          { id: 'add', label: 'Add BOQ item', hint: 'Ctrl+Enter', run: () => window.dispatchEvent(new Event(ADD_ITEM_EVENT)) },
          { id: 'voice', label: 'Record voice note', hint: 'Ctrl+Shift+Space', run: () => window.dispatchEvent(new Event(TOGGLE_VOICE_NOTE_EVENT)) },
          { id: 'notepad', label: 'Open Notepad', hint: 'Ctrl+Shift+O', run: () => setShowNotepad(true) },
          { id: 'backup', label: 'Back up to the wXp folder', hint: 'Ctrl+Shift+U', run: () => shortcutActionsRef.current.backup() },
          { id: 'export', label: 'Export Workspace', hint: 'Ctrl+Shift+E', run: () => shortcutActionsRef.current.exportWorkspace() },
          { id: 'json', label: 'Export JSON backup', run: handleExport },
          { id: 'restore', label: 'Restore from the wXp folder', run: handleRestoreDriveRequest },
          { id: 'archives', label: 'Browse backup archives', run: () => setShowArchives(true) },
          { id: 'projects', label: 'Open Projects', run: () => setShowProjects(true) },
          { id: 'new', label: 'New project', run: () => setShowNewConfirm(true) },
          { id: 'undo', label: 'Undo', hint: 'Ctrl+Z', run: handleUndo },
          { id: 'redo', label: 'Redo', hint: 'Ctrl+Shift+Z', run: handleRedo },
          { id: 'history', label: 'Change History (undo list)', run: () => setShowUndoHistory(true) },
          { id: 'buildVersion', label: 'Add build version (compare builds)', run: () => { const c = state.categories.find(x => x.id === state.activeCategoryId) || state.categories[0]; if (c) goTab(c.id); setTimeout(() => window.dispatchEvent(new Event('wxp:add-build-version')), 250); } },
          { id: 'priceBuild', label: 'Price active build (new hardware quote)', run: () => { const c = state.categories.find(x => x.id === state.activeCategoryId) || state.categories[0]; if (c) goTab(c.id); setTimeout(() => window.dispatchEvent(new CustomEvent('wxp:open-build-pricing', { detail: { buildId: state.activeVersionId ?? state.buildVersions[0]?.id } })), 250); } },
          { id: 'finalList', label: 'Open Final List (best price across hardwares)', run: () => openFinalList() },
          { id: 'finalPackage', label: 'Open Final Package (all documents as one PDF)', run: () => openFinalPackage() },
          { id: 'log', label: 'Activity Log', hint: 'Ctrl+Shift+L', run: () => setShowNotifications(true) },
          { id: 'versions', label: 'Version History', run: () => setShowVersionHistory(true) },
          { id: 'snapshots', label: 'Snapshots', run: () => setShowSnapshots(true) },
          { id: 'shortcuts', label: 'Keyboard Shortcuts guide', hint: '?', run: () => setShowShortcuts(true) },
          { id: 'help', label: 'Help Guide', hint: 'Ctrl+/', run: () => { setHelpQuery(''); setShowHelp(true); } },
        ]} />
      <SnapshotDialog open={showSnapshots} onOpenChange={setShowSnapshots} onRestore={handleRestoreSnapshot} />

      {/* Unsynced drawings warning — before Export Workspace */}
      <AlertDialog open={unsyncedDrawings.length > 0} onOpenChange={(open) => { if (!open && !syncingDrawings) setUnsyncedDrawings([]); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangleIcon className="w-5 h-5 text-warning" />
              {unsyncedDrawings.length} drawing{unsyncedDrawings.length === 1 ? '' : 's'} not in the wXp folder
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">These drawings have a file that hasn't been copied to the wXp folder yet, so it may not come back after a restore:</span>
              <span className="block text-foreground font-medium">
                {unsyncedDrawings.slice(0, 5).map(d => [d.number, d.title].filter(Boolean).join(' — ') || 'Untitled drawing').join(', ')}
                {unsyncedDrawings.length > 5 ? ` and ${unsyncedDrawings.length - 5} more` : ''}
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel disabled={syncingDrawings}>Cancel</AlertDialogCancel>
            <Button variant="outline" disabled={syncingDrawings} onClick={() => { setUnsyncedDrawings([]); runExportWorkspace(); }}>
              Export Anyway
            </Button>
            <Button disabled={syncingDrawings} onClick={syncDrawingsThenExport}>
              {syncingDrawings ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <CloudUpload className="w-4 h-4 mr-1.5" />}
              {syncingDrawings ? 'Uploading…' : 'Upload to the wXp folder First'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Restore confirmation — always shown before any restore */}
      <AlertDialog open={!!restoreConfirm} onOpenChange={(open) => { if (!open) setRestoreConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangleIcon className="w-5 h-5 text-warning" />
              Restore this save file?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <span className="block">
                This opens the working project from the {restoreConfirm?.type === 'drive' ? 'wXp folder backup' : restoreConfirm?.type === 'json' ? 'save file' : 'archive'}. Your quotes, price database, materials and notes are <strong>added to, never replaced</strong>: newer prices stay, older prices go into the price history, and nothing is removed.
              </span>
              <span className="block text-muted-foreground">
                The project you have open now is kept first as a saved project, so nothing is lost.
              </span>
              <label className="flex items-start gap-2 text-xs cursor-pointer">
                <input type="checkbox" className="mt-0.5" checked={bringBackDeleted} onChange={e => setBringBackDeleted(e.target.checked)} />
                <span>Also bring back things I deleted on purpose (use this after an accidental wipe)</span>
              </label>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRestoreConfirm} className="bg-warning hover:bg-warning/85 text-warning-foreground">
              Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Offline indicator */}
      {!isOnline && (
        <div className="fixed top-12 left-0 right-0 z-50 bg-warning/90 text-warning-foreground text-center py-1.5 text-xs font-semibold flex items-center justify-center gap-2 shadow-md">
          <AlertTriangleIcon className="w-3.5 h-3.5" />
          You're offline — changes are saved locally but backup & sync won't work until you reconnect
        </div>
      )}

      <FinalListDialog open={finalListOpen} onOpenChange={setFinalListOpen} state={state} onChange={update} />
      {finalPackageOpen && <FinalPackageView state={state} onChange={update} onClose={() => setFinalPackageOpen(false)} />}
      <Toaster />
    </div>
  );
}

/** Print sheet shown in Split View / printed for a given tab */
function previewSheetFor(activeCategoryId: string): PrintSheet {
  switch (activeCategoryId) {
    case 'drawings': return 'drawingsPreview';
    case '3dDraft': return '3dDraft';
    case 'cover': return 'cover';
    case 'poster': return 'poster';
    case 'photoId': return 'photoId';
    case 'invoice': return 'invoice';
    case 'rentInvoice': return 'rentInvoice';
    case 'timber': return 'timber';
    case 'dashboard': case 'compare': return 'summary';
    default: return 'full';
  }
}

function DesktopLayout({ state, onChange, onPrintSheet, highlightedItemId, onOpenCalc, forceCollapseLeft }: {
  state: AppState; onChange: (p: Partial<AppState>) => void;
  onPrintSheet: (s: PrintSheet) => void;
  highlightedItemId: string | null;
  onOpenCalc: () => void;
  forceCollapseLeft?: boolean;
}) {
  const DEFAULT_LEFT = 260;
  const containerRef = useRef<HTMLDivElement>(null);
  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT);
  const viewport = useViewport();
  const isLaptop = !!forceCollapseLeft || viewport === 'laptop';
  const prefVp = forceCollapseLeft ? 'laptop' : viewport;
  const [showPrices, setShowPrices] = useState(() => readPanelPref('prices', prefVp, false));
  useEffect(() => {
    const h = () => setShowPrices(true);
    window.addEventListener('wxp:show-prices', h);
    return () => window.removeEventListener('wxp:show-prices', h);
  }, []);
  const [leftCollapsed, setLeftCollapsed] = useState(() => readPanelPref('left', prefVp, isLaptop));
  // Remember each panel choice per device size
  useEffect(() => { writePanelPref('left', prefVp, leftCollapsed); }, [leftCollapsed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { writePanelPref('prices', prefVp, showPrices); }, [showPrices]); // eslint-disable-line react-hooks/exhaustive-deps
  // When the device size bucket changes, restore that size's remembered choices
  const prevPrefVp = useRef(prefVp);
  useEffect(() => {
    if (prevPrefVp.current === prefVp) return;
    prevPrefVp.current = prefVp;
    setLeftCollapsed(readPanelPref('left', prefVp, prefVp === 'laptop'));
    setShowPrices(readPanelPref('prices', prefVp, false));
  }, [prefVp]);
  // Header "Reset layout" puts every panel back to its default
  useEffect(() => {
    const h = () => { setLeftWidth(DEFAULT_LEFT); setLeftCollapsed(isLaptop); setShowPrices(false); if (!splitLockedRef.current) { setSplitPreview(false); setSplitFromPackage(false); } };
    window.addEventListener('wxp:reset-layout', h);
    return () => window.removeEventListener('wxp:reset-layout', h);
  }, [isLaptop]);
  const [showSettings, setShowSettings] = useState(false);
  // Pre-flight "Go to" for project details opens Project Settings
  useRevealField(f => { if (f.startsWith('project.')) setShowSettings(true); });
  const dragging = useRef<'left' | null>(null);
  const startX = useRef(0);
  const startW = useRef(0);
  const [splitPreview, setSplitPreview] = useState(false);
  const [splitSheet, setSplitSheet] = useState<PrintSheet>(() => previewSheetFor(state.activeCategoryId));
  const splitLock = useSplitLock('main');
  const splitLockedRef = useRef(splitLock.locked);
  splitLockedRef.current = splitLock.locked;
  // Split preview follows whichever tab is active — unless it's locked
  useEffect(() => { if (!splitLockedRef.current) setSplitSheet(previewSheetFor(state.activeCategoryId)); }, [state.activeCategoryId]);
  // Unlocking snaps the preview back to the tab you're on
  useEffect(() => { if (!splitLock.locked) setSplitSheet(previewSheetFor(state.activeCategoryId)); }, [splitLock.locked]); // eslint-disable-line react-hooks/exhaustive-deps
  const [splitFromPackage, setSplitFromPackage] = useState(false);
  const closeSplit = () => { setSplitPreview(false); setSplitFromPackage(false); };
  const splitRowRef = useRef<HTMLDivElement>(null);
  const splitW = useSplitWidth('main', () => Math.round((splitRowRef.current?.clientWidth || containerRef.current?.clientWidth || 1200) * 0.45));
  // Final Package "Edit" → open split view on that document (App switches the tab first)
  useEffect(() => {
    const h = (e: Event) => {
      const doc = (e as CustomEvent<{ doc: PackageDocKey }>).detail?.doc;
      if (!doc) return;
      setSplitPreview(true); setSplitFromPackage(true);
      // after the tab change effect has run
      setTimeout(() => setSplitSheet(DOC_EDIT_TARGET[doc].sheet), 80);
    };
    window.addEventListener(EDIT_PACKAGE_DOC_EVENT, h);
    return () => window.removeEventListener(EDIT_PACKAGE_DOC_EVENT, h);
  }, []);

  // Auto-collapse left when prices open, auto-restore when prices close
  const prevShowPrices = useRef(showPrices);
  useEffect(() => {
    if (showPrices && !prevShowPrices.current) {
      setLeftCollapsed(true);
    } else if (!showPrices && prevShowPrices.current) {
      // Don't auto-expand in laptop mode
      if (!isLaptop) setLeftCollapsed(false);
    }
    prevShowPrices.current = showPrices;
  }, [showPrices, isLaptop]);

  // Laptop: there isn't room for the split preview AND the price panel next to the BOQ — opening one closes the other
  const prevSplit = useRef(splitPreview);
  useEffect(() => {
    if (isLaptop) {
      if (splitPreview && !prevSplit.current && showPrices) setShowPrices(false);
      else if (showPrices && !prevShowPricesForSplit.current && splitPreview && !splitLockedRef.current) setSplitPreview(false);
    }
    prevSplit.current = splitPreview;
    prevShowPricesForSplit.current = showPrices;
  }, [splitPreview, showPrices, isLaptop]);
  const prevShowPricesForSplit = useRef(showPrices);
  // Entering laptop mode with both open: keep the split preview, close prices
  useEffect(() => {
    if (isLaptop && splitPreview && showPrices) setShowPrices(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLaptop]);


  const onLeftDividerDown = (e: ReactMouseEvent) => {
    e.preventDefault();
    dragging.current = 'left';
    startX.current = e.clientX;
    startW.current = leftWidth;
  };

  useEffect(() => {
    const onMove = (e: globalThis.MouseEvent) => {
      if (!dragging.current || !containerRef.current) return;
      const totalW = containerRef.current.offsetWidth;
      const delta = e.clientX - startX.current;
      if (dragging.current === 'left') {
        setLeftWidth(Math.max(180, Math.min(startW.current + delta, totalW - 500)));
      }
    };
    const onUp = () => { dragging.current = null; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [leftWidth]);


  return (
    <div ref={containerRef} className="h-full flex overflow-hidden">
      {/* Settings Drawer */}
      <ProjectSettingsDrawer open={showSettings} onOpenChange={setShowSettings} state={state} onChange={onChange} />
      {/* Left panel — Project Overview (independent collapse) */}
      {leftCollapsed ? (
        <div className="w-11 shrink-0 border-r border-border/30 bg-card/30 flex flex-col items-center justify-between py-3 gap-1.5">
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => setShowSettings(true)} title="Project Settings">
            <Settings className="w-3.5 h-3.5" />
          </Button>
          <button onClick={() => setLeftCollapsed(false)}
            className="flex-1 flex flex-col items-center justify-center gap-2.5 group cursor-pointer"
            aria-label="Show project overview">
            <LayoutDashboard className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
            <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground group-hover:text-primary/80 transition-colors" style={{ writingMode: 'vertical-rl' }}>
              Overview
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary/60 transition-colors" />
          </button>
        </div>
      ) : (
        <>
          <div style={{ width: leftWidth }} className="shrink-0 overflow-hidden flex flex-col bg-card/15 border-r border-border/40">
            <div className="px-3.5 py-2.5 border-b border-border/40 flex items-center justify-between shrink-0 bg-card/50 panel-header">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Project Overview</span>
              <div className="flex items-center gap-0.5">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowSettings(true)} title="Project Settings">
                  <Settings className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setLeftCollapsed(true)} title="Collapse overview">
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
            <div className="flex-1 overflow-hidden"><ProjectDashboard state={state} onChange={onChange} /></div>
          </div>
          {/* Left divider */}
          <div onMouseDown={onLeftDividerDown} onDoubleClick={() => setLeftWidth(DEFAULT_LEFT)} role="separator" aria-orientation="vertical"
            title="Drag to resize · double-click to reset" className="wxp-splitter relative w-3 shrink-0 mx-0.5">
            <GripVertical className="w-3 h-3 pointer-events-none" />
          </div>
        </>
      )}
      {/* Center panel — Estimate (flex: 3 when prices open, else flex-1) */}
      <div className={`min-w-0 flex flex-col overflow-hidden ${showPrices ? 'flex-[3]' : 'flex-1'}`}>
        {splitPreview ? (
          <div ref={splitRowRef} className="flex-1 flex overflow-hidden">
            <div className={`${forceCollapseLeft ? 'min-w-[480px]' : 'min-w-[360px]'} flex-1 overflow-hidden flex flex-col border-r border-border/40`}>
              <CenterPanel state={state} onChange={onChange} highlightedItemId={highlightedItemId} onPrintSheet={(s) => setSplitSheet(s)} onOpenCalc={onOpenCalc} onToggleSplit={closeSplit} splitActive={true} />
            </div>
            <SplitDivider side="right" width={splitW.width} onWidth={splitW.setWidth} onReset={() => splitW.setWidth(null)} />
            <div style={{ width: splitW.width }} className="shrink-0 min-w-[280px] overflow-hidden bg-muted/20">
              <SplitPackagePreview state={state} onChange={onChange} sheet={splitSheet} onClose={closeSplit} fromPackage={splitFromPackage} locked={splitLock.locked} onToggleLock={splitLock.toggle} />
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-hidden"><CenterPanel state={state} onChange={onChange} highlightedItemId={highlightedItemId} onPrintSheet={onPrintSheet} onOpenCalc={onOpenCalc} onToggleSplit={() => { setSplitSheet(previewSheetFor(state.activeCategoryId)); setSplitPreview(true); }} splitActive={false} /></div>
        )}
      </div>
      {/* Right panel — Prices, collapsible, flex-based sizing */}
      {showPrices ? (
        <>
          <div className="w-[3px] shrink-0 bg-border/30" />
          <div className={`${forceCollapseLeft ? 'flex-none w-[360px] xl:w-[400px]' : 'flex-[2] min-w-[220px] max-w-[50%]'} overflow-hidden flex flex-col border-l border-border/50`}>
            {forceCollapseLeft ? (
              <div className="px-2 py-1 border-b border-border/40 flex items-center justify-end shrink-0">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowPrices(false)} aria-label="Hide price database panel">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <div className="px-3 py-2.5 border-b border-border flex items-center justify-between shrink-0 panel-header">
                <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">Price Database</span>
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowPrices(false)} aria-label="Hide price database panel">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
            <div className="flex-1 overflow-hidden">
              <PricingDatabaseTab state={state} onChange={onChange} />
            </div>
          </div>
        </>
      ) : (
        <button onClick={() => setShowPrices(true)}
          className="w-11 shrink-0 border-l border-border/30 bg-card/30 hover:bg-accent/40 flex flex-col items-center justify-center gap-2.5 transition-colors group cursor-pointer"
          aria-label="Show price database panel">
          <Database className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
          <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground group-hover:text-primary/80 transition-colors" style={{ writingMode: 'vertical-rl' }}>
            Prices
          </span>
          <ChevronLeft className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary/60 transition-colors" />
        </button>
      )}
    </div>
  );
}

function MobileLayout({ state, onChange, highlightedItemId, onPrintSheet, onOpenCalc, effectiveTab }: {
  state: AppState; onChange: (p: Partial<AppState>) => void;
  highlightedItemId: string | null;
  onPrintSheet: (s: PrintSheet) => void;
  onOpenCalc: () => void;
  effectiveTab: AppState['mobileTab'];
}) {
  const [isNarrow, setIsNarrow] = useState(() => window.innerWidth < 400);

  useEffect(() => {
    const check = () => setIsNarrow(window.innerWidth < 400);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Group definitions
  type GroupId = 'estimate' | 'drawings' | 'publish' | 'marketing';
  const groups: { id: GroupId; icon: typeof Settings; label: string }[] = [
    { id: 'estimate', icon: ClipboardList, label: 'Estimate' },
    { id: 'drawings', icon: Layers, label: 'Drawings' },
    { id: 'publish', icon: Receipt, label: 'Publish' },
    { id: 'marketing', icon: Newspaper, label: 'Marketing' },
  ];

  const subTabs: Record<GroupId, { id: AppState['mobileTab']; icon: typeof Settings; label: string }[]> = {
    estimate: [
      { id: 'overview', icon: LayoutDashboard, label: 'Overview' },
      { id: 'setup', icon: Settings, label: 'Setup' },
      { id: 'boq', icon: ClipboardList, label: 'BOQ' },
      { id: 'prices', icon: Package, label: 'Prices' },
      { id: 'timber', icon: TreePine, label: 'Timber' },
      { id: 'compare', icon: Eye, label: 'Compare' },
      { id: 'dashboard', icon: Calculator, label: 'Dashboard' },
    ],
    drawings: [
      { id: 'cover', icon: FileImage, label: 'Cover Page' },
      { id: 'drawings', icon: Layers, label: 'Drawing Register' },
      { id: '3dDraft', icon: ClipboardList, label: '3D Draft' },
    ],
    publish: [
      { id: 'invoice', icon: Receipt, label: 'Invoice' },
      { id: 'rentInvoice', icon: Home, label: 'Rent Invoice' },
    ],
    marketing: [
      { id: 'poster', icon: Newspaper, label: 'Poster' },
      { id: 'photoId', icon: FileImage, label: 'Photo ID' },
    ],
  };

  // Derive active group from current tab
  const activeGroup: GroupId =
    ['overview', 'setup', 'boq', 'prices', 'timber', 'compare', 'dashboard'].includes(effectiveTab) ? 'estimate'
    : ['cover', 'drawings', '3dDraft'].includes(effectiveTab) ? 'drawings'
    : effectiveTab === 'invoice' ? 'publish'
    : effectiveTab === 'rentInvoice' ? 'publish'
    : ['poster', 'photoId'].includes(effectiveTab) ? 'marketing'
    : 'estimate';

  const handleGroupTap = (groupId: GroupId) => {
    // If already in this group, do nothing
    if (groupId === activeGroup) return;
    // Auto-select first sub-tab of the group
    const firstTab = subTabs[groupId][0].id;
    onChange({ mobileTab: firstTab });
  };

  const currentSubTabs = subTabs[activeGroup];

  const tabSheetMap: Record<string, { sheet: PrintSheet; label: string }> = {
    '3dDraft': { sheet: '3dDraft', label: '3D Draft' },
    photoId: { sheet: 'photoId', label: 'Photo ID' },
    overview: { sheet: 'summary', label: 'Summary' },
    setup: { sheet: 'summary', label: 'Summary' },
    boq: { sheet: 'full', label: 'BOQ' },
    timber: { sheet: 'timber', label: 'Timber' },
    invoice: { sheet: 'invoice', label: 'Invoice' },
    rentInvoice: { sheet: 'rentInvoice', label: 'Rent Invoice' },
    prices: { sheet: 'materials', label: 'Materials' },
    cover: { sheet: 'cover', label: 'Cover' },
    drawings: { sheet: 'drawings', label: 'Drawings' },
    poster: { sheet: 'poster', label: 'Poster' },
    dashboard: { sheet: 'summary', label: 'Dashboard' },
    compare: { sheet: 'summary', label: 'Summary' },
  };

  const currentDefault = tabSheetMap[effectiveTab] || tabSheetMap.boq;
  const showContextBar = effectiveTab !== 'prices' && effectiveTab !== 'overview';

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <main className="flex-1 overflow-hidden tier-5">
        <div className="h-full flex flex-col overflow-hidden">
          {/* Sub-tab strip for active group */}
          <div className="px-1.5 py-1.5 border-b border-border/50 bg-card/50 shrink-0 flex items-center gap-1 overflow-x-auto scrollbar-hide mobile-tab-strip" style={{ WebkitOverflowScrolling: 'touch' } as React.CSSProperties}>
            {currentSubTabs.map(tab => {
              const isActive = effectiveTab === tab.id;
              return (
                <button key={tab.id} onClick={() => onChange({ mobileTab: tab.id })}
                  aria-current={isActive ? 'page' : undefined}
                  className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium transition-colors min-h-[40px]
                    ${isActive ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>
                  <tab.icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          {showContextBar && (
            <ContextPrintBar defaultSheet={currentDefault.sheet} defaultLabel={currentDefault.label} onPrintSheet={onPrintSheet} isNarrow={isNarrow} onOpenCalc={onOpenCalc} />
          )}
          <div className="flex-1 overflow-hidden">
            {effectiveTab === 'overview' && <div className="h-full overflow-auto"><ProjectDashboard state={state} onChange={onChange} /></div>}
            {effectiveTab === 'setup' && <div className="h-full overflow-auto"><LeftPanel state={state} onChange={onChange} /></div>}
            {effectiveTab === 'boq' && <CenterPanel state={state} onChange={onChange} highlightedItemId={highlightedItemId} onPrintSheet={onPrintSheet} />}
            {effectiveTab === 'prices' && <div className="h-full overflow-auto"><PricingDatabaseTab state={state} onChange={onChange} /></div>}
            {effectiveTab === 'timber' && <div className="h-full overflow-auto"><TimberTab state={state} onChange={onChange} /></div>}
            {effectiveTab === 'compare' && <div className="h-full overflow-hidden"><SupplierCompare state={state} onChange={onChange} /></div>}
            {effectiveTab === 'invoice' && <div className="h-full overflow-auto"><InvoiceEditor state={state} onChange={onChange} /></div>}
            {effectiveTab === 'rentInvoice' && <div className="h-full overflow-auto"><RentInvoiceEditor state={state} onChange={onChange} /></div>}
            {effectiveTab === 'cover' && <div className="h-full overflow-auto"><CoverPageEditor state={state} onChange={onChange} onPrintSheet={onPrintSheet} /></div>}
            {effectiveTab === 'drawings' && <div className="h-full overflow-auto p-3"><DrawingRegister drawings={mergedDrawings(state)} projectName={state.project.name} onChange={drawings => onChange(applyDrawingsChange(state, drawings))} onPrintSheet={onPrintSheet} titleBlock={state.titleBlock} paperSize={state.paperSize} project={state.project} state={state} onStateChange={onChange} /></div>}
            {effectiveTab === '3dDraft' && <div className="h-full overflow-auto p-3"><DraftSketchEditor state={state} onChange={onChange} onOpenPrintPreview={() => onPrintSheet('3dDraft')} /></div>}
            {effectiveTab === 'photoId' && <div className="h-full overflow-auto"><PhotoIdEditor state={state} onChange={onChange} onPrintSheet={onPrintSheet} /></div>}
            {effectiveTab === 'poster' && <div className="h-full overflow-auto"><PosterEditor state={state} onChange={onChange} onPrintSheet={onPrintSheet} /></div>}
            {effectiveTab === 'dashboard' && <div className="h-full overflow-auto"><DashboardView state={state} /></div>}
          </div>
        </div>
      </main>
      {/* Bottom nav — 3 group tabs */}
      <nav aria-label="App sections" className="border-t border-border/80 bg-card/95 backdrop-blur-sm flex shrink-0 safe-area-pb">
        {groups.map(group => {
          const isActive = activeGroup === group.id;
          return (
            <button key={group.id} onClick={() => handleGroupTap(group.id)}
              aria-label={group.label} aria-current={isActive ? 'page' : undefined}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[56px] transition-colors relative
                ${isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}>
              {isActive && <span className="absolute top-0 left-3 right-3 h-[2px] bg-primary rounded-full" aria-hidden="true" />}
              <group.icon className="w-5 h-5" />
              <span className="text-[11px] font-semibold">{group.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function ContextPrintBar({ defaultSheet, defaultLabel, onPrintSheet, isNarrow, onOpenCalc }: {
  defaultSheet: PrintSheet;
  defaultLabel: string;
  onPrintSheet: (s: PrintSheet) => void;
  isNarrow?: boolean;
  onOpenCalc: () => void;
}) {
  return (
    <div className="px-2 py-1.5 border-b border-border/60 flex items-center justify-between shrink-0 bg-card/50">
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" size="sm" className="text-xs h-8 gap-1.5" onClick={onOpenCalc} aria-label="Material calculation">
          <Calculator className="w-3.5 h-3.5" /> {isNarrow ? '' : 'Calc'}
        </Button>
      </div>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" className="text-xs h-8 gap-1.5" onClick={() => onPrintSheet(defaultSheet)} aria-label={`Print ${defaultLabel}`}>
          <Printer className="w-3.5 h-3.5" /> {isNarrow ? '' : `Print ${defaultLabel}`}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-7" aria-label="More print options">
              <ChevronDown className="w-3.5 h-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onPrintSheet('summary')}>Cost Summary</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('full')}>Full Estimate (BOQ)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('materials')}>Materials List</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('timber')}>Timber Schedule</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('invoice')}>Invoice</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('rentInvoice')}>Rent Invoice</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('cover')}>Project Cover Sheet</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('drawingsPreview')}>Drawing Register (Preview)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('drawings')}>Drawing Transmittal</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('poster')}>Poster</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function parseArchiveDevice(name: string): 'Desktop' | 'Mobile' | null {
  if (name.includes('-Desktop-')) return 'Desktop';
  if (name.includes('-Mobile-')) return 'Mobile';
  return null;
}

function ArchiveBrowserDialog({ open, onOpenChange, currentState, onRestore }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  currentState: AppState;
  onRestore: (s: AppState) => void;
}) {
  const [archives, setArchives] = useState<{ id: string; name: string; modifiedTime: string; size: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setLoadFailed(false);
    import('@/platform/api').then(({ listDriveArchives }) => {
      import('@/platform/workspace').then(w => w.ensureAccess()).then(() => ensureDriveReady()).then(() => withDriveRetry(() => listDriveArchives({}))).then(res => {
        setArchives(res.archives);
      }).catch((e) => {
        setLoadFailed(true);
        if (isDriveAuthError(e)) reportDriveUnavailable('Loading archives', e, 'restore', undefined, () => setReloadKey(k => k + 1));
        else if (handleNotPublished('Loading archives', e, 'restore')) { /* shown */ }
        else notify('error', 'Failed to load archives', { details: formatErrorDetails(e), category: 'restore' });
      }).finally(() => setLoading(false));
    });
  }, [open, reloadKey]);

  const handleRestore = async (fileId: string) => {
    setRestoring(fileId);
    try {
      const { restoreArchive } = await import('@/platform/api');
      const result = await withDriveRetry(() => restoreArchive({ fileId }));
      if (!result.found || !result.dataJson) {
        notify('error', 'Archive file not found or empty', { category: 'restore' });
        return;
      }
      const data = JSON.parse(result.dataJson);

      // One shared routine: the file's database is ADDED to yours, history stays the app's, current work is kept
      const restored = restoreFromBackup(data, currentState);
      let newState = restored.state; const merged = restored.merged;
      if (restored.categoriesFallback) notify('warning', 'Your BOQ categories were not found in this backup — default template was used. Your projects and price database were still restored.', { category: 'restore' });
      if (merged.report.skippedDeleted > 0) notify('info', `${merged.report.skippedDeleted} item(s) you had deleted were not brought back.`, { category: 'restore' });

      const xref = crossReferenceItems(newState.categories, newState.materials || [], newState.priceDatabase || []);
      newState.categories = xref.categories;

      // Bring back the rest of the backup too, same as Drive / JSON restore
      const projectCount = Array.isArray(data.projects) ? importProjects(data.projects as SavedProject[]) : 0;
      importErrorLog(data.errorLog);
      importDescriptionLibrary(data.descriptionLibrary);
      importIdeaStates(data.ideaStates);
      importSearchPriority(data.searchPriority);
      importSearchHistory(data.searchHistory);
      importCalcData(data.calculator);
      importConfirmedLinks(data.confirmedLinks);
      let noteCount = 0;
      if (restored.notes.length > 0) {
        const existing = getNotes();
        const existingTexts = new Set(existing.map((n: any) => (n.text || '').trim().toLowerCase()));
        const newNotes = restored.notes
          .filter((n: any) => !existingTexts.has((n.text || '').trim().toLowerCase()))
          .map((n: any) => ({
            id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            text: n.text || '',
            completed: n.completed ?? false,
            createdAt: n.createdAt || new Date().toISOString(),
          }));
        if (newNotes.length > 0) { saveNotes([...existing, ...newNotes]); noteCount = newNotes.length; }
      }

      // Same as Drive / JSON restore: counts as backup activity so the weekly reminder resets
      recordBackupDate();
      const r = recalculate(newState);
      onRestore(r);
      onOpenChange(false);
      const extras = [projectCount > 0 && `${projectCount} project(s)`, noteCount > 0 && `${noteCount} note(s)`].filter(Boolean).join(', ');
      notify('success', `Archive restored${extras ? ` — ${extras}` : ''}. ${xref.linked} item(s) linked, ${xref.unlinked} unmatched.`, { category: 'restore' });
    } catch (err: any) {
      if (isDriveAuthError(err)) { reportDriveUnavailable('Archive restore', err, 'restore', undefined, () => handleRestore(fileId)); return; }
      if (handleNotPublished('Archive restore', err, 'restore')) return;
      notify('error', `Restore failed: ${err?.message || 'Unknown error'}`, { details: formatErrorDetails(err), category: 'restore' });
    } finally {
      setRestoring(null);
    }
  };

  const formatDate = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    const day = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()];
    const mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
    const h = d.getHours() % 12 || 12;
    const m = String(d.getMinutes()).padStart(2, '0');
    const ampm = d.getHours() < 12 ? 'AM' : 'PM';
    return `${day} ${d.getDate()} ${mon} ${d.getFullYear()}, ${h}:${m} ${ampm}`;
  };

  const formatRelative = (iso: string) => {
    try {
      return formatDistanceToNow(new Date(iso), { addSuffix: true });
    } catch { return ''; }
  };

  const formatSize = (bytes: string) => {
    const n = parseInt(bytes);
    if (isNaN(n) || n === 0) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
  };

  return (<>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-hidden flex flex-col p-0">
        <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border">
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <Archive className="w-4 h-4 text-primary" /> Backup history
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-auto px-4 py-3">
          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2 text-muted-foreground text-sm">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading archives…
            </div>
          ) : archives.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-muted-foreground">
              <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center mb-3">
                <Archive className="w-6 h-6 opacity-40" />
              </div>
              <p className="text-sm font-medium text-foreground/80 mb-1">{loadFailed ? "Couldn't load archives" : 'No archives found'}</p>
              <p className="text-xs text-center leading-relaxed">{loadFailed ? 'the wXp folder could not be reached — check the Activity Log for details.' : 'Archives are created automatically with each Backup.'}</p>
              {loadFailed && (
                <Button variant="outline" size="sm" className="mt-3 text-xs h-8" onClick={() => setReloadKey(k => k + 1)}>
                  Try again
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              {archives.map((a, i) => {
                const device = parseArchiveDevice(a.name);
                const DeviceIcon = device === 'Mobile' ? Smartphone : Monitor;
                const relative = formatRelative(a.modifiedTime);
                return (
                  <div key={a.id} className={`flex items-center gap-3 p-2.5 rounded-lg border transition-colors ${i === 0 ? 'border-primary/30 bg-primary/5' : 'border-border hover:bg-accent/50'}`}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {device && (
                          <span className="flex items-center gap-1 text-xs font-semibold text-primary">
                            <DeviceIcon className="w-3.5 h-3.5" />
                            {device}
                          </span>
                        )}
                        {i === 0 && <span className="text-[9px] text-primary font-semibold uppercase tracking-wide bg-primary/10 px-1.5 py-0.5 rounded">Latest</span>}
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        {formatDate(a.modifiedTime)}
                        {relative && <span className="opacity-70"> ({relative})</span>}
                        {formatSize(a.size) && ` · ${formatSize(a.size)}`}
                      </p>
                    </div>
                    <Button
                      variant="outline" size="sm" className="text-xs h-7 px-3 shrink-0"
                      disabled={restoring !== null}
                      onClick={() => setConfirmArchiveId(a.id)}
                    >
                      {restoring === a.id ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Restore'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="px-4 py-3 border-t border-border bg-card/50 text-[10px] text-muted-foreground">
          A copy is kept with each Backup that changed something — the last 10 (see File ▸ wXp folder). Your price database and materials are always protected during restore.
        </div>
      </DialogContent>
    </Dialog>
    <AlertDialog open={!!confirmArchiveId} onOpenChange={(v) => { if (!v) setConfirmArchiveId(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangleIcon className="w-5 h-5 text-warning" />
            Restore this save file?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This will replace all your current working session with the archive data. Any unsaved changes will be lost.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => { if (confirmArchiveId) handleRestore(confirmArchiveId); setConfirmArchiveId(null); }} className="bg-warning hover:bg-warning/85 text-warning-foreground">
            Restore
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>);
}
