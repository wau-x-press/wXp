import { withSpinner } from '@/lib/busy';
import { getViewChoice, setViewChoice, resolveViewMode, type ViewChoice } from './platform/viewMode';
import { useState, useEffect, useCallback, useRef, lazy, Suspense, MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { FloatingDesk, type DeskItem } from '@/components/ui/window-frame';
import { useWindows, readLayout, writeLayout, activateLayout, zoneRect, isPageWin, PAGE_WINS, FLOAT_WINDOW_EVENT, type WinId, type WinMode, type WinSize, type FrameId, type PageWin } from './lib/windows';
import { WindowRoleContext } from './lib/windowRole';
import { resetView, RESET_VIEW_EVENT } from './lib/resetView';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import SplitPackagePreview from './components/SplitPackagePreview';
import { useUpload } from '@/platform/upload';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { notify, formatErrorDetails, importErrorLog } from './notificationStore';
import { importDescriptionLibrary } from './descriptionLibrary';
import { ADD_ITEM_EVENT } from './lib/cellNav';
import ShortcutsGuide from './components/ShortcutsGuide';
import PageHelpDesk from './components/PageHelpDesk';
import LookSettings from './components/LookSettings';
import HoverHelp from './components/HoverHelp';
import { importSearchPriority } from './lib/searchPriority';
import { importCalcData } from './lib/calcStore';
import { importSearchHistory } from './lib/searchHistory';
import { importConfirmedLinks, getConfirmedLinks } from './myLinks';
import { ensureDriveReady, withDriveRetry, isDriveAuthError, reportDriveUnavailable, handleNotPublished, warmUpDrive, getDriveState } from './lib/driveGuard';
import { formatDistanceToNow } from 'date-fns';
import { Menu as MenuIcon, PackageCheck, ClipboardList, Settings, Database, CloudUpload, CloudDownload, Loader2, Archive, AlertTriangle as AlertTriangleIcon, Download, LayoutDashboard, Monitor, Smartphone, Ruler, Layers, PanelsTopLeft, StickyNote as StickyNoteIcon, Calculator as CalculatorIcon, Minimize2, Box, Columns2, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import Header from './components/Header';
import { useViewport, setZoomMode, applyZoom, zoomIn, zoomOut, zoomReset } from './lib/useViewport';
import ProjectDashboard from './components/ProjectDashboard';
import FinalListDialog from './components/FinalListDialog';
const FinalPackageView = lazy(() => import('./components/FinalPackageView'));
import { OPEN_FINAL_PACKAGE_EVENT, openFinalPackage, EDIT_PACKAGE_DOC_EVENT, DOC_EDIT_TARGET } from './lib/finalPackage';
import { SplitDivider, useSplitWidth, useSplitLock } from './components/SplitDivider';
import type { PackageDocKey } from './components/PrintView';
import { OPEN_FINAL_LIST_EVENT, openFinalList } from './lib/finalList';
import { useFocusRecord, useRevealField } from './lib/focusRecord';
import { revealBoqRow } from './lib/boqGrouping';
import ProjectSettingsDrawer from './components/ProjectSettingsDrawer';
import CenterPanel from './components/CenterPanel';
import { useTourReveal, GOTO_PAGE_EVENT } from './lib/tour';
import RightPanel from './components/RightPanel';
import PrintView from './components/PrintView';
import ProjectsDialog from './components/ProjectsDialog';
import HelpGuide from './components/HelpGuide';
import QuickCalculator from './components/QuickCalculator';
import NotepadFab, { useNoteCount, TOGGLE_VOICE_NOTE_EVENT } from './components/NotepadFab';
import NotificationLog from './components/NotificationLog';
const PricingDatabaseTab = lazy(() => import('./components/PricingDatabaseTab'));
const VersionHistoryDrawer = lazy(() => import('./components/VersionHistoryDrawer'));
import QuickSearch from './components/QuickSearch';
import { describeChange } from './lib/historyLabel';
import { appendChange, mergeChangeLogs } from './lib/changeLog';
import { AppState, HistoryEntry, SavedProject, crossReferenceItems, rebuildMaterials, PrintSheet } from './types';
import { recalculate } from './engine';
import { setBoqCategories } from './lib/usedElsewhere';
import { getDescriptionLibrary } from './descriptionLibrary';
import { getInitialState, loadOverflowSession, saveState, clearState, defaultState, saveProjectVersion, loadProjectVersion, exportAllData, importProjects, getSavedProjects, saveImportProvenance, mergeTeamData, restoreFromBackup, recordBackupDate, getLastBackupDate, dismissBackupPrompt, getLastDismissDate, defaultInvoice, getNotes, saveNotes, recordAutoSave, getLastAutoSaveTime, analyzeBackupSize, formatBytes } from './store';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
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
  const notepadCount = useNoteCount();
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
  // v6.0 Reset view: Notes and Calc close too; Ctrl+Alt+0 is the shortcut
  useEffect(() => {
    const h = () => { setShowNotepad(false); setShowCalc(false); setShowCalcDialog(false); };
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0')) { e.preventDefault(); resetView(); } };
    window.addEventListener(RESET_VIEW_EVENT, h);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener(RESET_VIEW_EVENT, h); window.removeEventListener('keydown', key); };
  }, []);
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


  const printCurrent = () => {
    const s = stateRef.current;
    setPrintSheet(previewSheetFor(s.activeCategoryId));
  };

  const shortcutActionsRef = useRef({
    openShortcuts: () => {}, toggleHelp: () => {}, backup: () => {}, exportJson: () => {},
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
        if (k === 'e') { e.preventDefault(); a.exportJson(); return; }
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
  const MOBILE_TABS = ['takeoff', 'drawings', 'cover', 'invoice', 'rentInvoice', 'timber', 'poster', 'photoId', '3dDraft', 'compare', 'dashboard'];
  const goTab = (id: string) => {
    if (id === 'prices') { window.dispatchEvent(new Event('wxp:show-prices')); return; }
    if (id === 'overview') { window.dispatchEvent(new Event('wxp:show-overview')); return; }
    if (id === 'setup') { window.dispatchEvent(new Event('wxp:show-settings')); return; }
    update({ activeCategoryId: id, mobileTab: (MOBILE_TABS.includes(id) ? id : 'boq') as AppState['mobileTab'] });
  };
  // v5.7: tours (and the e2e tour check) can go to any page: 'boq' = the first BOQ category
  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id !== 'string') return;
      goTab(id === 'boq' ? (stateRef.current.categories[0]?.id || 'formwork') : id);
    };
    window.addEventListener('wxp:goto-page', h);
    return () => window.removeEventListener('wxp:goto-page', h);
  }); // eslint-disable-line react-hooks/exhaustive-deps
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
  useRevealField(f => { if (f.startsWith('project.') && stateRef.current.viewMode === 'mobile') setFinalPackageOpen(false); });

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
    const h = () => { if (stateRef.current.viewMode === 'mobile') window.dispatchEvent(new Event('wxp:show-prices')); };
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
      if (fresh.length) saveNotes([...getNotes(), ...fresh.map((n: any) => ({ id: n.id || `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, text: n.text || '', completed: n.completed ?? false, createdAt: n.createdAt || new Date().toISOString() }))]);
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

  // v6.4: a spinner shows while the save file is read and merged
  const handleImport = (file: File) => { void withSpinner('Importing the save file…', () => new Promise<void>(done => readImport(file, done))); };
  const readImport = (file: File, done: () => void) => {
    const reader = new FileReader();
    reader.onloadend = () => done();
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
              id: n.id || `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
            id: n.id || `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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

  // Handle restore confirmation
  const [bringBackDeleted, setBringBackDeleted] = useState(false);
  const handleRestoreConfirm = () => {
    if (!restoreConfirm) return;
    setIgnoreDeletionsOnce(bringBackDeleted); setBringBackDeleted(false);
    const { type, file } = restoreConfirm;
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
  const activeCat = state.categories.find(c => c.id === state.activeCategoryId);
  const noteContext = [state.project?.name, activeCat ? `BOQ · ${activeCat.label}` : state.activeCategoryId].filter(Boolean).join(' · ');

  shortcutActionsRef.current = {
    openShortcuts: () => setShowShortcuts(true),
    toggleHelp: () => setShowHelp(o => !o),
    backup: () => { if (!isDriveBackingUp) handleBackupDrive(); },
    exportJson: () => handleExport(),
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
      <input ref={jsonFallbackRef} type="file" accept=".json" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleImportRequest(f); e.target.value = ''; }} />
      <Header state={state} onViewMode={m => chooseView(m)} viewChoice={viewChoice} onNewProject={() => setShowNewConfirm(true)}
        onPrint={() => setPrintSheet('summary')} onPrintSheet={setPrintSheet} onSave={handleSave} onOpenProjects={() => setShowProjects(true)}
        onUndo={handleUndo} onRedo={handleRedo} canUndo={canUndo} canRedo={canRedo}
        undoSteps={historyRef.current.map(h => ({ label: h.label, at: h.at }))} undoIndex={historyIndexRef.current}
        onJumpHistory={jumpToHistory}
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
        autoSaveStatus={autoSaveStatus}
        lastSavedAt={lastSavedAt}
        isDriveBackingUp={isDriveBackingUp} isDriveRestoring={isDriveRestoring}
        onOpenVersionHistory={() => setShowVersionHistory(true)}
        savedProjects={savedProjects} onSwitchProject={handleLoadProject} />

      {/* Main content */}

      {state.viewMode === 'desktop' || state.viewMode === 'laptop' ? (
        <main className="flex-1 overflow-hidden tier-5">
          <DesktopLayout state={state} onChange={update} onPrintSheet={setPrintSheet} highlightedItemId={highlightedItemId}
            onOpenCalc={() => setShowCalcDialog(true)} forceCollapseLeft={false}
            floats={{ notes: showNotepad, calc: showCalc }} setFloat={(id, o) => (id === 'notes' ? setShowNotepad : setShowCalc)(o)} />
        </main>
      ) : (
        <MobileLayout state={state} onChange={update} highlightedItemId={highlightedItemId} onPrintSheet={setPrintSheet}
          onOpenCalc={() => setShowCalcDialog(true)} />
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

      {/* Weekly backup prompt banner: one slim line (v6.0.2) */}
      {showBackupPrompt && (
        <div role="status" data-tour="backup-banner" className="fixed bottom-[3.75rem] left-2 right-2 lg:left-auto lg:bottom-6 lg:right-14 z-50 bg-card/95 backdrop-blur border border-warning/30 rounded-full shadow-md pl-3 pr-1 h-9 flex items-center gap-2 lg:max-w-sm animate-in fade-in slide-in-from-bottom-1 duration-300">
          <AlertTriangleIcon className="w-3.5 h-3.5 text-warning shrink-0" />
          <p className="text-xs font-semibold text-foreground leading-tight flex-1 truncate">Backup overdue</p>
          <Button size="sm" variant="ghost" className="text-xs h-7 px-2 text-muted-foreground" title="Hide this for 7 days" onClick={() => { setShowBackupPrompt(false); dismissBackupPrompt(); }}>
            Later
          </Button>
          <Button size="sm" variant="secondary" className="text-xs h-7 px-2 gap-1 rounded-full" title="Export a save file" aria-label="Export" onClick={() => { setShowBackupPrompt(false); handleExport(); }}>
            <Download className="w-3.5 h-3.5" /><span className="hidden sm:inline">Export</span>
          </Button>
          <Button size="sm" className="text-xs h-7 px-2.5 gap-1 rounded-full" onClick={() => { setShowBackupPrompt(false); handleBackupDrive(); }}>
            <CloudUpload className="w-3.5 h-3.5" /> Back up
          </Button>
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
        isBoqCategory={state.categories.some(c => c.id === state.activeCategoryId)} phone={state.viewMode === 'mobile'}
        onOpenFullGuide={() => setShowHelp(true)} />
      <QuickCalculator open={showCalc} onClose={() => setShowCalc(false)}
        onMinimise={state.viewMode === 'mobile' ? undefined : () => window.dispatchEvent(new CustomEvent(FLOAT_WINDOW_EVENT, { detail: { id: 'calc', min: true } }))} />
      <NotepadFab open={showNotepad} onClose={() => setShowNotepad(false)} context={noteContext}
        onMinimise={state.viewMode === 'mobile' ? undefined : () => window.dispatchEvent(new CustomEvent(FLOAT_WINDOW_EVENT, { detail: { id: 'notes', min: true } }))} />
      <NotificationLog open={showNotifications} onOpenChange={setShowNotifications} />
      {showVersionHistory && <Suspense fallback={null}><VersionHistoryDrawer open={showVersionHistory} onOpenChange={setShowVersionHistory} entries={state.versionHistory || []} /></Suspense>}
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
          { id: 'json', label: 'Export JSON (save file)', hint: 'Ctrl+Shift+E', run: handleExport },
          { id: 'restore', label: 'Restore from the wXp folder', run: handleRestoreDriveRequest },
          { id: 'archives', label: 'Browse backup archives', run: () => setShowArchives(true) },
          { id: 'projects', label: 'Open Projects', run: () => setShowProjects(true) },
          { id: 'new', label: 'New project', run: () => setShowNewConfirm(true) },
          { id: 'undo', label: 'Undo', hint: 'Ctrl+Z', run: handleUndo },
          { id: 'redo', label: 'Redo', hint: 'Ctrl+Shift+Z', run: handleRedo },
          { id: 'buildVersion', label: 'Add build version (compare builds)', run: () => { const c = state.categories.find(x => x.id === state.activeCategoryId) || state.categories[0]; if (c) goTab(c.id); setTimeout(() => window.dispatchEvent(new Event('wxp:add-build-version')), 250); } },
          { id: 'priceBuild', label: 'Price active build (new hardware quote)', run: () => { const c = state.categories.find(x => x.id === state.activeCategoryId) || state.categories[0]; if (c) goTab(c.id); setTimeout(() => window.dispatchEvent(new CustomEvent('wxp:open-build-pricing', { detail: { buildId: state.activeVersionId ?? state.buildVersions[0]?.id } })), 250); } },
          { id: 'finalList', label: 'Open Final List (best price across hardwares)', run: () => openFinalList() },
          { id: 'finalPackage', label: 'Open Final Package (all documents as one PDF)', run: () => openFinalPackage() },
          { id: 'log', label: 'Activity Log', hint: 'Ctrl+Shift+L', run: () => setShowNotifications(true) },
          { id: 'versions', label: 'Version History', run: () => setShowVersionHistory(true) },
          { id: 'shortcuts', label: 'Keyboard Shortcuts guide', hint: '?', run: () => setShowShortcuts(true) },
          { id: 'help', label: 'Help Guide', hint: 'Ctrl+/', run: () => { setHelpQuery(''); setShowHelp(true); } },
        ]} />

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
      {finalPackageOpen && <Suspense fallback={null}><FinalPackageView state={state} onChange={update} onClose={() => setFinalPackageOpen(false)} /></Suspense>}
      <Toaster />
      <LookSettings />
      <HoverHelp />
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
    case 'takeoff': return 'materials';
    case 'dashboard': case 'compare': return 'summary';
    default: return 'full';
  }
}

/** Title of the Work window: the page you are on. */
const PAGE_TITLES: Record<string, string> = {
  business: 'Business', takeoff: 'Take-Off', timber: 'Timber', compare: 'Compare', dashboard: 'Dashboard', cover: 'Cover Page',
  drawings: 'Drawing Register', '3dDraft': '3D Draft', invoice: 'Invoice', rentInvoice: 'Rent Invoice', poster: 'Poster', photoId: 'Photo ID',
};

/**
 * Computer layout (v6.0): free floating windows on a desk — Project Overview, up to three page
 * windows (BOQ, Take-Off, Drawings, 3D Draft… each its own page) and the Price Database. Drag a
 * window by its title bar, resize it from any edge, drop it on a screen edge to snap it; the ◫
 * menu snaps it or opens another page beside it. The page window you last clicked is the one the
 * tabs, search and dock change. Minimised and closed windows wait in the dock bar at the bottom,
 * which also has ready-made side-by-side pairs and Reset view.
 */
const DOCK_PAGES: { id: string; label: string; icon: ReactNode }[] = [
  { id: 'boq', label: 'BOQ', icon: <ClipboardList /> },
  { id: 'takeoff', label: 'Take-Off', icon: <Ruler /> },
  { id: 'drawings', label: 'Drawings', icon: <Layers /> },
  { id: '3dDraft', label: '3D Draft', icon: <Box /> },
];
const SPECIAL_PAGES = ['business', 'takeoff', 'timber', 'compare', 'dashboard', 'cover', 'drawings', '3dDraft', 'invoice', 'rentInvoice', 'poster', 'photoId'];
function pageKind(state: AppState, page: string): string {
  return state.categories.some(c => c.id === page) ? 'boq' : page;
}
function pageTitle(state: AppState, page: string): string {
  const cat = state.categories.find(c => c.id === page);
  return cat ? `BOQ · ${cat.label}` : (PAGE_TITLES[page] || 'Work');
}
function pageIcon(state: AppState, page: string): ReactNode {
  const k = pageKind(state, page);
  return k === 'boq' ? <ClipboardList /> : k === 'takeoff' ? <Ruler /> : k === 'drawings' ? <Layers /> : k === '3dDraft' ? <Box /> : <PanelsTopLeft />;
}

function DesktopLayout({ state, onChange, onPrintSheet, highlightedItemId, onOpenCalc, forceCollapseLeft, floats, setFloat }: {
  state: AppState; onChange: (p: Partial<AppState>) => void;
  onPrintSheet: (s: PrintSheet) => void;
  highlightedItemId: string | null;
  onOpenCalc: () => void;
  forceCollapseLeft?: boolean;
  floats: { notes: boolean; calc: boolean };
  setFloat: (id: 'notes' | 'calc', open: boolean) => void;
}) {
  const viewport = useViewport();
  const isLaptop = !!forceCollapseLeft || viewport === 'laptop';
  const size: WinSize = isLaptop || viewport === 'mobile' ? 'laptop' : 'desktop';
  const win = useWindows(size);
  const { mode, max, active } = win.layout;
  const shown = (id: WinId) => mode[id] === 'open' && (!max || max === id);
  const stateRef = useRef(state);
  stateRef.current = state;
  // The BOQ category you last looked at (the dock's BOQ button goes back to it)
  const lastBoq = useRef<string>('');
  if (state.categories.some(c => c.id === state.activeCategoryId)) lastBoq.current = state.activeCategoryId;
  const resolvePage = (p: string | undefined): string => {
    const s = stateRef.current;
    if (p && (SPECIAL_PAGES.includes(p) || s.categories.some(c => c.id === p))) return p;
    if (s.categories.some(c => c.id === lastBoq.current && c.items.some(i => i.enabled))) return lastBoq.current;
    // Otherwise the first category that has rows (e.g. where the take-off just put them)
    return (s.categories.find(c => c.items.some(i => i.enabled))?.id || s.categories[0]?.id) || 'takeoff';
  };
  const pageFor = (id: PageWin) => id === active ? state.activeCategoryId : resolvePage(win.layout.pages[id]);

  /** Make a window the one you work in: a page window takes over the tabs, search and dock. */
  const activate = (id: FrameId) => {
    const l = readLayout(size);
    if (isPageWin(id) && l.active !== id) {
      writeLayout(size, activateLayout(l, id, stateRef.current.activeCategoryId));
      const next = resolvePage(l.pages[id]);
      if (next !== stateRef.current.activeCategoryId) onChange({ activeCategoryId: next });
    } else win.focus(id);
  };

  useEffect(() => {
    const prices = () => win.open('prices');
    const overview = () => win.open('overview');
    window.addEventListener('wxp:show-prices', prices);
    window.addEventListener('wxp:show-overview', overview);
    return () => { window.removeEventListener('wxp:show-prices', prices); window.removeEventListener('wxp:show-overview', overview); };
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  // Going to a page (search, tour, dock) brings the page window you work in back
  useEffect(() => {
    const h = () => { const l = readLayout(size); if (!(l.mode[l.active] === 'open' && (!l.max || l.max === l.active))) win.open(l.active); };
    window.addEventListener(GOTO_PAGE_EVENT, h);
    return () => window.removeEventListener(GOTO_PAGE_EVENT, h);
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  // Notes and Calc float over the page: keep the dock in step with them
  useEffect(() => {
    (['notes', 'calc'] as const).forEach(id => {
      const cur = readLayout(size).mode[id];
      if (floats[id] && cur !== 'open') win.open(id);
      else if (!floats[id] && cur === 'open') win.close(id);
    });
  }, [floats.notes, floats.calc, size]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = (e: Event) => {
      const id = (e as CustomEvent<{ id: 'notes' | 'calc'; min?: boolean }>).detail?.id;
      if (id !== 'notes' && id !== 'calc') return;
      win.minimise(id); setFloat(id, false);
    };
    window.addEventListener(FLOAT_WINDOW_EVENT, h);
    return () => window.removeEventListener(FLOAT_WINDOW_EVENT, h);
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  // Reset view puts every window back to its default (src/lib/resetView.ts)
  useEffect(() => {
    const h = () => { win.reset(); if (!splitLockedRef.current) { setSplitPreview(false); setSplitFromPackage(false); } };
    window.addEventListener('wxp:reset-layout', h);
    return () => window.removeEventListener('wxp:reset-layout', h);
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  const [showSettings, setShowSettings] = useState(false);
  useEffect(() => {
    const h = () => setShowSettings(true);
    window.addEventListener('wxp:show-settings', h);
    return () => window.removeEventListener('wxp:show-settings', h);
  }, []);
  // Pre-flight "Go to" for project details opens Project Settings
  useRevealField(f => { if (f.startsWith('project.')) setShowSettings(true); });
  // Tours: open the Overview, Prices or page window when a step points at something inside it
  useTourReveal(a => {
    if (a === 'show:overview') win.open('overview');
    else if (a === 'show:prices') win.open('prices');
    else if (a === 'show:work') win.open(readLayout(size).active);
  });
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
  const splitW = useSplitWidth('main', () => Math.round((splitRowRef.current?.clientWidth || 1200) * 0.45));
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

  /** Dock / pairs: show a page — in the window that already has it, else in the window you work in. */
  const goPage = (kind: string, e?: ReactMouseEvent) => {
    const l = readLayout(size);
    if (e?.shiftKey) { openBeside(kind); return; }
    const holder = PAGE_WINS.find(id => l.mode[id] !== 'closed' && pageKind(state, pageFor(id)) === kind);
    if (holder) {
      const isShown = l.mode[holder] === 'open' && (!l.max || l.max === holder);
      const onTop = l.max === holder || l.z[l.z.length - 1] === holder;
      if (isShown && onTop && l.active === holder) { win.minimise(holder); return; }
      win.open(holder);
      activate(holder);
      return;
    }
    if (!(l.mode[l.active] === 'open' && (!l.max || l.max === l.active))) win.open(l.active);
    onChange({ activeCategoryId: kind === 'boq' ? resolvePage('') : kind });
  };
  const openBeside = (kind: string, from?: PageWin) => {
    const page = kind === 'boq' ? resolvePage('') : kind;
    if (kind === 'prices') {
      const l = readLayout(size);
      const f = from || l.active;
      writeLayout(size, { ...l, max: null, mode: { ...l.mode, prices: 'open', [f]: 'open' }, rect: { ...l.rect, [f]: zoneRect('left'), prices: zoneRect('right') }, z: [...l.z.filter(o => o !== 'prices'), 'prices'] });
      return;
    }
    const f = from || readLayout(size).active;
    const used = win.openBeside(page, f, f === readLayout(size).active ? state.activeCategoryId : pageFor(f));
    if (!used) toast.info('Three page windows are open already — close or minimise one first.');
  };
  const pair = (left: string, right: string) => {
    const lp = left === 'boq' ? resolvePage('') : left;
    const rp = right === 'boq' ? resolvePage('') : right;
    win.pair(lp, rp, state.activeCategoryId);
    if (lp !== state.activeCategoryId) onChange({ activeCategoryId: lp });
  };
  const floatClick = (id: 'notes' | 'calc') => {
    if (floats[id]) { win.minimise(id); setFloat(id, false); } else setFloat(id, true);
  };
  const settingsBtn = (
    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowSettings(true)} title="Project Settings" data-tour="project-settings">
      <Settings className="w-3.5 h-3.5" />
    </Button>
  );

  // A page window that is not the one you work in shows its own page; its tabs change only it
  const subState = (id: PageWin): AppState => id === active ? state : { ...state, activeCategoryId: pageFor(id) };
  const subChange = (id: PageWin) => (p: Partial<AppState>) => {
    if (readLayout(size).active === id || !('activeCategoryId' in p)) { onChange(p); return; }
    const { activeCategoryId, ...rest } = p;
    if (activeCategoryId) win.setPage(id, activeCategoryId);
    if (Object.keys(rest).length) onChange(rest);
  };
  const besideMenu = (id: PageWin) => (
    <>
      <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">Open beside this one</DropdownMenuLabel>
      {DOCK_PAGES.map(p => (
        <DropdownMenuItem key={p.id} data-tour={`beside-${p.id}`} onClick={() => openBeside(p.id, id)} className="text-xs gap-2 [&>svg]:w-3.5 [&>svg]:h-3.5">{p.icon} {p.label}</DropdownMenuItem>
      ))}
      <DropdownMenuItem onClick={() => openBeside('prices', id)} className="text-xs gap-2"><Database className="w-3.5 h-3.5" /> Price Database</DropdownMenuItem>
    </>
  );

  const items: DeskItem[] = [];
  if (shown('overview')) items.push({
    id: 'overview', tour: 'overview-panel', title: 'Project Overview', icon: <LayoutDashboard />, right: settingsBtn, closable: true,
    content: <div className="flex-1 overflow-hidden"><ProjectDashboard state={state} onChange={onChange} /></div>,
  });
  PAGE_WINS.forEach(id => {
    if (!shown(id)) return;
    const page = pageFor(id);
    const isActive = id === active;
    const s = subState(id);
    const change = subChange(id);
    const split = isActive && splitPreview;
    items.push({
      id, tour: isActive ? 'win-work' : `win-${id}`, title: pageTitle(state, page), icon: pageIcon(state, page), closable: true, active: isActive,
      menu: besideMenu(id),
      content: split ? (
        <div ref={splitRowRef} className="flex-1 flex overflow-hidden">
          <div className="min-w-[360px] flex-1 overflow-hidden flex flex-col border-r border-border/40">
            <CenterPanel state={s} onChange={change} highlightedItemId={highlightedItemId} onPrintSheet={(sh) => setSplitSheet(sh)} onOpenCalc={onOpenCalc} onToggleSplit={closeSplit} splitActive={true} />
          </div>
          <SplitDivider side="right" width={splitW.width} onWidth={splitW.setWidth} onReset={() => splitW.setWidth(null)} />
          <div style={{ width: splitW.width }} className="shrink-0 min-w-[280px] overflow-hidden bg-muted/20">
            <SplitPackagePreview state={s} onChange={change} sheet={splitSheet} onClose={closeSplit} fromPackage={splitFromPackage} locked={splitLock.locked} onToggleLock={splitLock.toggle} />
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-hidden">
          <WindowRoleContext.Provider value={isActive}>
            <CenterPanel state={s} onChange={change} highlightedItemId={isActive ? highlightedItemId : null} onPrintSheet={onPrintSheet} onOpenCalc={onOpenCalc}
              onToggleSplit={isActive ? () => { setSplitSheet(previewSheetFor(state.activeCategoryId)); setSplitPreview(true); } : undefined} splitActive={false} />
          </WindowRoleContext.Provider>
        </div>
      ),
    });
  });
  if (shown('prices')) items.push({
    id: 'prices', tour: 'prices-panel', title: 'Price Database', icon: <Database />, closable: true,
    content: <div className="flex-1 overflow-hidden"><Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading prices…</div>}><PricingDatabaseTab state={state} onChange={onChange} /></Suspense></div>,
  });

  const kindState = (kind: string): WinMode => {
    const ids = PAGE_WINS.filter(id => mode[id] !== 'closed' && pageKind(state, pageFor(id)) === kind);
    if (ids.some(id => shown(id))) return 'open';
    if (ids.some(id => mode[id] === 'min')) return 'min';
    return 'closed';
  };
  const extraPages = PAGE_WINS.filter(id => mode[id] !== 'closed' && !DOCK_PAGES.some(p => p.id === pageKind(state, pageFor(id))));

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <ProjectSettingsDrawer open={showSettings} onOpenChange={setShowSettings} state={state} onChange={onChange} />
      <FloatingDesk layout={win.layout} win={win} items={items} onActivate={activate}
        empty={(
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-muted-foreground p-6" data-tour="win-empty">
            <PanelsTopLeft className="w-8 h-8 opacity-40" />
            <p className="text-sm font-medium">Every window is minimised</p>
            <p className="text-xs">Click a window in the dock bar below to bring it back, or press Reset view.</p>
          </div>
        )} />
      {/* Dock bar — every window lives here; minimised ones glow */}
      <nav data-tour="dock" aria-label="Windows" className="wxp-dock h-9 shrink-0 flex items-center gap-1 px-2 overflow-x-auto">
        <DockChip id="overview" label="Overview" icon={<LayoutDashboard />} state={shown('overview') ? 'open' : mode.overview} onClick={() => win.dockClick('overview')} />
        <span className="w-px h-4 bg-border/60 mx-0.5 shrink-0" />
        {DOCK_PAGES.map(p => (
          <DockChip key={p.id} id={p.id} label={p.label} icon={p.icon} state={kindState(p.id)} onClick={e => goPage(p.id, e)} hint="Shift-click: open beside" />
        ))}
        {extraPages.map(id => (
          <DockChip key={id} id={id} label={PAGE_TITLES[pageFor(id)] || 'Work'} icon={<PanelsTopLeft />} state={shown(id) ? 'open' : mode[id]} onClick={() => { win.dockClick(id); if (mode[id] !== 'open') activate(id); }} />
        ))}
        <span className="w-px h-4 bg-border/60 mx-0.5 shrink-0" />
        <DockChip id="prices" label="Prices" icon={<Database />} state={shown('prices') ? 'open' : mode.prices} onClick={() => win.dockClick('prices')} />
        <DockChip id="notes" label="Notes" icon={<StickyNoteIcon />} state={floats.notes ? 'open' : mode.notes} onClick={() => floatClick('notes')} />
        <DockChip id="calc" label="Calc" icon={<CalculatorIcon />} state={floats.calc ? 'open' : mode.calc} onClick={() => floatClick('calc')} />
        <div className="flex-1" />
        {max && (
          <button type="button" onClick={() => win.toggleMax(max)} data-tour="dock-restore"
            className="h-7 px-2 rounded-md text-[11px] font-medium text-primary hover:bg-primary/10 flex items-center gap-1 shrink-0" title="Put the other windows back">
            <Minimize2 className="w-3 h-3" /> Restore
          </button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" data-tour="dock-pairs" className="h-7 px-2.5 rounded-md text-[11px] font-semibold flex items-center gap-1.5 shrink-0 text-foreground bg-muted/60 hover:bg-primary/15 hover:text-primary" title="Put two pages side by side">
              <Columns2 className="w-3.5 h-3.5" /> Side by side
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="min-w-[220px]">
            <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">Two pages side by side</DropdownMenuLabel>
            <DropdownMenuItem data-tour="pair-takeoff-boq" onClick={() => pair('takeoff', 'boq')} className="text-xs gap-2"><Ruler className="w-3.5 h-3.5" /> Take-Off + BOQ</DropdownMenuItem>
            <DropdownMenuItem data-tour="pair-3d-drawings" onClick={() => pair('3dDraft', 'drawings')} className="text-xs gap-2"><Box className="w-3.5 h-3.5" /> 3D Draft + Drawings</DropdownMenuItem>
            <DropdownMenuItem data-tour="pair-drawings-takeoff" onClick={() => pair('drawings', 'takeoff')} className="text-xs gap-2"><Layers className="w-3.5 h-3.5" /> Drawings + Take-Off</DropdownMenuItem>
            <DropdownMenuItem data-tour="pair-boq-prices" onClick={() => { pair('boq', 'boq'); openBeside('prices', readLayout(size).active); }} className="text-xs gap-2"><Database className="w-3.5 h-3.5" /> BOQ + Prices</DropdownMenuItem>
            <DropdownMenuSeparator />
            <p className="px-2 py-1.5 text-[10px] text-muted-foreground leading-snug max-w-[220px]">Or drag any window's title bar to the left or right edge of the screen.</p>
          </DropdownMenuContent>
        </DropdownMenu>
        <button type="button" onClick={() => resetView()} data-tour="dock-reset" className="h-7 px-2.5 rounded-md text-[11px] font-semibold flex items-center gap-1.5 shrink-0 text-primary-foreground bg-primary hover:bg-primary/90" title="Reset view (Ctrl+Alt+0): every window back in place, extras closed, zoom 100 %">
          <RotateCcw className="w-3.5 h-3.5" /> Reset view
        </button>
        {!shown('overview') && (
          <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => setShowSettings(true)} title="Project Settings" data-tour="project-settings">
            <Settings className="w-3.5 h-3.5" />
          </Button>
        )}
      </nav>
    </div>
  );
}

function DockChip({ id, label, icon, state, onClick, hint }: { id: string; label: string; icon: ReactNode; state: WinMode; onClick: (e: ReactMouseEvent) => void; hint?: string }) {
  const tip = (state === 'open' ? `${label} — click to minimise` : state === 'min' ? `${label} (minimised) — click to restore` : `Open ${label}`) + (hint ? ` · ${hint}` : '');
  return (
    <button type="button" onClick={onClick} data-tour={`dock-${id}`} data-state={state} title={tip} aria-pressed={state === 'open'}
      className={`relative h-7 px-2.5 rounded-md text-[11px] font-medium flex items-center gap-1.5 shrink-0 transition-colors [&>svg]:w-3.5 [&>svg]:h-3.5
        ${state === 'open' ? 'bg-primary/15 text-primary' : state === 'min' ? 'bg-muted text-foreground ring-1 ring-primary/40 hover:bg-primary/10' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
      {icon}
      <span>{label}</span>
      {state === 'open' && <span className="absolute left-2 right-2 -bottom-[2px] h-[2px] rounded-full bg-primary" />}
      {state === 'min' && <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />}
    </button>
  );
}

/**
 * Phone layout — an app on top of the same screens as the computer (think Facebook / WhatsApp on a phone):
 *   top     → Section ▾ · Page ▾ · ⋯ tools · View | Edit   (inside CenterPanel, same sections as the computer)
 *   middle  → the very same CenterPanel as desktop (View = computer-style rows/previews, Edit = big cards)
 *   bottom  → thumb bar: Overview · Work · Prices · Package · Menu (Menu = the computer's menu bar)
 */
function MobileLayout({ state, onChange, highlightedItemId, onPrintSheet, onOpenCalc }: {
  state: AppState; onChange: (p: Partial<AppState>) => void;
  highlightedItemId: string | null;
  onPrintSheet: (s: PrintSheet) => void;
  onOpenCalc: () => void;
}) {
  const [tab, setTab] = useState<'work' | 'overview' | 'prices'>('work');
  const [showSettings, setShowSettings] = useState(false);
  useEffect(() => {
    const prices = () => setTab('prices');
    const overview = () => setTab('overview');
    const settings = () => setShowSettings(true);
    window.addEventListener('wxp:show-prices', prices);
    window.addEventListener('wxp:show-overview', overview);
    window.addEventListener('wxp:show-settings', settings);
    return () => { window.removeEventListener('wxp:show-prices', prices); window.removeEventListener('wxp:show-overview', overview); window.removeEventListener('wxp:show-settings', settings); };
  }, []);
  // Going to a page (search, a link, Section ▾) always shows the work area
  const lastCat = useRef(state.activeCategoryId);
  useEffect(() => { if (lastCat.current !== state.activeCategoryId) { lastCat.current = state.activeCategoryId; setTab('work'); } }, [state.activeCategoryId]);
  useRevealField(f => { if (f.startsWith('project.')) setShowSettings(true); });
  // v5.7 tours: show the tab a step needs; going to a page always shows the work area
  useTourReveal(a => { if (a === 'show:overview') setTab('overview'); else if (a === 'show:prices') setTab('prices'); else if (a === 'show:work') setTab('work'); });
  useEffect(() => { const h = () => setTab('work'); window.addEventListener(GOTO_PAGE_EVENT, h); return () => window.removeEventListener(GOTO_PAGE_EVENT, h); }, []);

  const tabs: { id: string; label: string; icon: typeof Settings; on: boolean; run: () => void }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, on: tab === 'overview', run: () => setTab('overview') },
    { id: 'work', label: 'Work', icon: ClipboardList, on: tab === 'work', run: () => setTab('work') },
    { id: 'prices', label: 'Prices', icon: Database, on: tab === 'prices', run: () => setTab('prices') },
    { id: 'package', label: 'Package', icon: PackageCheck, on: false, run: () => window.dispatchEvent(new Event('wxp:open-final-package')) },
    { id: 'menu', label: 'Menu', icon: MenuIcon, on: false, run: () => window.dispatchEvent(new Event('wxp:open-phone-menu')) },
  ];
  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <ProjectSettingsDrawer open={showSettings} onOpenChange={setShowSettings} state={state} onChange={onChange} />
      <main className="wxp-phone-center flex-1 min-h-0 overflow-hidden tier-5 flex flex-col">
        {tab === 'work' && <CenterPanel state={state} onChange={onChange} highlightedItemId={highlightedItemId} onPrintSheet={onPrintSheet} onOpenCalc={onOpenCalc} />}
        {tab === 'overview' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-3.5 py-2 border-b border-border/40 flex items-center justify-between shrink-0 bg-card/50 panel-header">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Project Overview</span>
              <Button variant="ghost" size="sm" className="h-9 gap-1.5 text-xs" onClick={() => setShowSettings(true)} data-tour="project-settings"><Settings className="w-4 h-4" /> Project Settings</Button>
            </div>
            <div className="flex-1 overflow-auto" data-tour="overview-panel"><ProjectDashboard state={state} onChange={onChange} /></div>
          </div>
        )}
        {tab === 'prices' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-3.5 py-2 border-b border-border flex items-center shrink-0 panel-header">
              <span className="text-[10px] font-bold uppercase tracking-[0.15em] text-muted-foreground">Price Database</span>
            </div>
            <div className="flex-1 overflow-hidden"><Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading prices…</div>}><PricingDatabaseTab state={state} onChange={onChange} /></Suspense></div>
          </div>
        )}
      </main>
      {/* Thumb bar */}
      <nav aria-label="App sections" className="wxp-thumbbar border-t border-border/80 bg-card/95 backdrop-blur-sm flex shrink-0 safe-area-pb">
        {tabs.map(t => (
          <button key={t.id} onClick={t.run} aria-label={t.label} aria-current={t.on ? 'page' : undefined} data-tour={`nav-${t.id}`}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[56px] relative transition-colors ${t.on ? 'text-primary' : 'text-muted-foreground active:text-foreground'}`}>
            {t.on && <span className="absolute top-0 left-3 right-3 h-[2px] bg-primary rounded-full" aria-hidden="true" />}
            <t.icon className="w-5 h-5" />
            <span className="text-[11px] font-semibold">{t.label}</span>
          </button>
        ))}
      </nav>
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
            id: n.id || `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
