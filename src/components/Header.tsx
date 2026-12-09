import { RotateCcw, FlaskConical } from 'lucide-react';
import { getDesktop } from '@/platform/electron';
import { flushNow } from '@/platform/kv';
import { resetView } from '@/lib/resetView';
import { OPEN_LOOK_EVENT } from '@/lib/look';
import { openProjectsFolder } from './ProjectsFolderDialog';
import { checkForUpdate, APP_VERSION } from '@/platform/updates';
import { toast } from 'sonner';

const runUpdateCheck = async () => {
  const t = toast.loading('Checking for a new version…');
  const r = await checkForUpdate();
  toast.dismiss(t);
  if (r === 'update-ready') toast.success('A new version is ready — use the bar at the top to update.');
  else if (r === 'up-to-date') toast.success(`wXp is up to date (v${APP_VERSION}).`);
  else toast.info('Update checks are not available in this copy of wXp.');
};
import { useEffect, useRef, useState } from 'react';

/* Windows app only: restart in Beta mode (the test version, with its own separate storage) or back. */
function BetaSwitchItem() {
  const desk = getDesktop();
  const [channel, setChannel] = useState<'stable' | 'beta' | null>(null);
  useEffect(() => { if (desk?.switchChannel) desk.info().then(i => setChannel(i.channel === 'beta' ? 'beta' : 'stable')).catch(() => {}); }, [desk]);
  if (!desk?.switchChannel || !channel) return null;
  const beta = channel === 'beta';
  return (
    <DropdownMenuItem data-tour="switch-beta" className="gap-2 text-xs" onClick={async () => {
      await flushNow();
      const r = await desk.switchChannel!(beta ? 'stable' : 'beta');
      if (!r.ok && r.message) toast.error(r.message);
    }}><FlaskConical className="w-3.5 h-3.5" /> {beta ? 'Back to normal wXp' : 'Switch to wXp Beta (test copy)…'}</DropdownMenuItem>
  );
}
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Plus, Save, FolderOpen, Undo2, Redo2, Download, Upload, Monitor, Laptop, Smartphone, CloudUpload, CloudDownload, Loader2, Archive, HelpCircle, StickyNote, Bell, CheckCircle2, AlertCircle, FileText, ClipboardList, TreePine, Palette, Receipt, ListChecks, PackageCheck, Newspaper, Check, Pencil, Eye, Cloud, Printer, Clock, Search, Keyboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { AppState, PrintSheet, SavedProject } from '../types';
import { getUnreadErrorCount } from '../notificationStore';
import ProjectSwitcher from './ProjectSwitcher';
import DriveStatusDot, { testDriveConnection } from './DriveStatusDot';
import ZoomControl from './ZoomControl';
import { UndoHistoryButtons, type UndoStep } from './UndoHistory';

interface HeaderProps {
  state: AppState;
  onViewMode: (m: 'desktop' | 'laptop' | 'mobile' | 'auto') => void;
  viewChoice?: 'desktop' | 'laptop' | 'mobile' | 'auto';
  onNewProject: () => void;
  onPrint: () => void;
  onPrintSheet: (sheet: PrintSheet) => void;
  onSave: () => void | Promise<void>;
  onOpenProjects: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onExport: () => void;
  onImport: (file: File) => void;
  onBackupDrive: () => void;
  onRestoreDrive: () => void;
  onOpenArchives: () => void;
  onOpenHelp: () => void;
  onOpenShortcuts: () => void;
  onOpenPageHelp?: () => void;
  onOpenSearch?: () => void;
  onOpenNotifications: () => void;
  notepadOpen: boolean;
  onToggleNotepad: () => void;
  notepadCount: number;
  autoSaveStatus: 'saved' | 'unsaved' | 'saving';
  lastSavedAt: string | null;
  isDriveBackingUp?: boolean;
  isDriveRestoring?: boolean;
  onOpenVersionHistory: () => void;
  savedProjects: SavedProject[];
  onSwitchProject: (id: string) => void;
  undoSteps: UndoStep[];
  undoIndex: number;
  onJumpHistory: (i: number) => void;
}

export default function Header(props: HeaderProps) {
  const { state, onViewMode, onNewProject, onPrintSheet, onSave, onOpenProjects, onUndo, onRedo, canUndo, canRedo, onExport, onImport, onBackupDrive, onRestoreDrive, onOpenArchives, onOpenHelp, onOpenShortcuts, onOpenSearch, onOpenNotifications, notepadOpen, onToggleNotepad, notepadCount, autoSaveStatus, isDriveBackingUp, isDriveRestoring, onOpenVersionHistory, savedProjects, onSwitchProject } = props;
  const fileRef = useRef<HTMLInputElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const unreadErrors = getUnreadErrorCount();

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onImport(f);
    e.target.value = '';
  };

  const handleSave = async () => {
    setIsSaving(true);
    try { await onSave(); } finally { setIsSaving(false); }
  };

  // Phone layout follows the chosen screen layout (not just the width), so a phone turned sideways keeps it
  const phone = state.viewMode === 'mobile';
  const [phoneMenu, setPhoneMenu] = useState(false);
  useEffect(() => { const h = () => setPhoneMenu(true); window.addEventListener('wxp:open-phone-menu', h); return () => window.removeEventListener('wxp:open-phone-menu', h); }, []);
  // Choosing anything from the Menu page closes it, so you land straight on what you picked
  useEffect(() => {
    if (!phoneMenu) return;
    const h = (e: Event) => { const t = e.target as HTMLElement | null; if (t?.closest('[role=menuitem]:not([data-disabled]), [data-tour=final-package], [data-close-menu]')) setTimeout(() => setPhoneMenu(false), 60); };
    document.addEventListener('click', h, true);
    return () => document.removeEventListener('click', h, true);
  }, [phoneMenu]);
  const menuBtn = 'px-2 2xl:px-3 py-1 shrink-0 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/60 rounded-md transition-colors cursor-pointer h-8 flex items-center gap-1.5';

  // The SAME menus are used on desktop, laptop and phone, so the phone works by muscle memory.
  const menusA = (
      <>
        {/* File */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}><FolderOpen className="w-3.5 h-3.5 text-primary" />File</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[200px]">
            <DropdownMenuItem onClick={onNewProject} className="gap-2 text-xs"><Plus className="w-3.5 h-3.5" /> New Project</DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenProjects} className="gap-2 text-xs"><FolderOpen className="w-3.5 h-3.5" /> Open Projects</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSave} disabled={isSaving} className="gap-2 text-xs">
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onExport} className="gap-2 text-xs"><Download className="w-3.5 h-3.5" /> Export JSON</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fileRef.current?.click()} className="gap-2 text-xs"><Upload className="w-3.5 h-3.5" /> Import JSON</DropdownMenuItem>
            <DropdownMenuItem onClick={openProjectsFolder} className="gap-2 text-xs"><FolderOpen className="w-3.5 h-3.5" /> wXp folder (backups, projects)…</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={runUpdateCheck} className="gap-2 text-xs"><CheckCircle2 className="w-3.5 h-3.5" /> Check for updates (v{APP_VERSION})</DropdownMenuItem>
            <BetaSwitchItem />
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Edit */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}><Pencil className="w-3.5 h-3.5 text-primary" />Edit</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[200px]">
            <DropdownMenuItem onClick={onUndo} disabled={!canUndo} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><Undo2 className="w-3.5 h-3.5" /> Undo</span>
              <span className="text-[10px] text-muted-foreground ml-4">Ctrl+Z</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onRedo} disabled={!canRedo} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><Redo2 className="w-3.5 h-3.5" /> Redo</span>
              <span className="text-[10px] text-muted-foreground ml-4">Ctrl+Shift+Z</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* View */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}><Eye className="w-3.5 h-3.5 text-primary" />View</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[220px]">
            <DropdownMenuItem onClick={() => window.dispatchEvent(new Event(OPEN_LOOK_EVENT))} className="gap-2 text-xs"><Palette className="w-3.5 h-3.5 text-primary" /> Preferences…</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { resetView(); toast.success('View reset — every window is back in place'); }} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><RotateCcw className="w-3.5 h-3.5 text-primary" /> Reset view</span><span className="text-[10px] text-muted-foreground">Ctrl+Alt+0</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onViewMode('auto')} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><Eye className="w-3.5 h-3.5" /> Automatic (fits this screen)</span>
              {(props.viewChoice ?? 'auto') === 'auto' && <Check className="w-3.5 h-3.5 text-primary" />}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onViewMode('desktop')} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><Monitor className="w-3.5 h-3.5" /> Desktop</span>
              {props.viewChoice === 'desktop' && <Check className="w-3.5 h-3.5 text-primary" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onViewMode('laptop')} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><Laptop className="w-3.5 h-3.5" /> Laptop</span>
              {props.viewChoice === 'laptop' && <Check className="w-3.5 h-3.5 text-primary" />}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onViewMode('mobile')} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><Smartphone className="w-3.5 h-3.5" /> Phone</span>
              {props.viewChoice === 'mobile' && <Check className="w-3.5 h-3.5 text-primary" />}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Drive */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}>
            {(isDriveBackingUp || isDriveRestoring) && <Loader2 className="w-3 h-3 animate-spin" />}
            <Cloud className="w-3.5 h-3.5 text-primary" />Backup
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[200px]">
            <DropdownMenuItem onClick={onBackupDrive} disabled={isDriveBackingUp} className="gap-2 text-xs">
              {isDriveBackingUp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />} Backup to wXp folder
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onRestoreDrive} disabled={isDriveRestoring} className="gap-2 text-xs">
              {isDriveRestoring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudDownload className="w-3.5 h-3.5" />} Restore from wXp folder
            </DropdownMenuItem>
            <DropdownMenuItem onClick={testDriveConnection} className="gap-2 text-xs">
              <CheckCircle2 className="w-3.5 h-3.5" /> Check wXp folder
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onOpenArchives} className="gap-2 text-xs"><Archive className="w-3.5 h-3.5" /> Archives</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </>
  );
  const menusB = (
      <>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs shrink-0" data-tour="final-package" title="Final Package — all documents as one PDF"
          onClick={() => window.dispatchEvent(new Event('wxp:open-final-package'))}>
          <PackageCheck className="w-3.5 h-3.5 text-primary" />Final Package
        </Button>

        {/* Print */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}><Printer className="w-3.5 h-3.5 text-primary" />Print</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[220px]">
            <DropdownMenuItem onClick={() => onPrintSheet('summary')} className="gap-2 text-xs"><FileText className="w-3.5 h-3.5" /> Cost Summary</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('full')} className="gap-2 text-xs"><ClipboardList className="w-3.5 h-3.5" /> Full Estimate (BOQ)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('materials')} className="gap-2 text-xs"><ListChecks className="w-3.5 h-3.5" /> Materials List</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('timber')} className="gap-2 text-xs"><TreePine className="w-3.5 h-3.5" /> Timber Schedule</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onPrintSheet('invoice')} className="gap-2 text-xs"><Receipt className="w-3.5 h-3.5" /> Invoice</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('rentInvoice')} className="gap-2 text-xs"><Receipt className="w-3.5 h-3.5" /> Rent Invoice</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => onPrintSheet('cover')} className="gap-2 text-xs"><FileText className="w-3.5 h-3.5" /> Project Cover Sheet</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('drawingsPreview')} className="gap-2 text-xs"><ClipboardList className="w-3.5 h-3.5" /> Drawing Register (Preview)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('drawings')} className="gap-2 text-xs"><ClipboardList className="w-3.5 h-3.5" /> Drawing Transmittal</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('3dDraft')} className="gap-2 text-xs"><ClipboardList className="w-3.5 h-3.5" /> 3D Draft Sketches</DropdownMenuItem>
            <DropdownMenuItem onClick={() => onPrintSheet('poster')} className="gap-2 text-xs"><Newspaper className="w-3.5 h-3.5" /> Poster</DropdownMenuItem>
            <DropdownMenuSeparator />
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Help */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}><HelpCircle className="w-3.5 h-3.5 text-primary" />Help</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[180px]">
            <DropdownMenuItem onClick={onOpenHelp} className="gap-2 text-xs"><HelpCircle className="w-3.5 h-3.5" /> Help Guide</DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenShortcuts} className="gap-2 text-xs justify-between">
              <span className="flex items-center gap-2"><Keyboard className="w-3.5 h-3.5" /> Keyboard Shortcuts</span>
              <span className="text-[10px] text-muted-foreground ml-4">?</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenNotifications} className="gap-2 text-xs">
              <Bell className="w-3.5 h-3.5" /> Activity Log
              {unreadErrors > 0 && <span className="ml-auto text-[10px] bg-destructive text-destructive-foreground px-1.5 py-0.5 rounded-full font-bold">{unreadErrors}</span>}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onOpenVersionHistory} className="gap-2 text-xs"><Clock className="w-3.5 h-3.5" /> Version History</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

      </>
  );

  return (
    <header className="tier-1 shrink-0" style={phone ? { height: 'auto' } : undefined}>
     <div className="h-12 flex items-center px-3 gap-0">
      <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleFile} />

      {/* Logo */}
      <div className={`flex items-center gap-2 ${phone ? 'mr-1.5' : 'mr-3'} select-none shrink-0`}>
        <span className="text-lg font-extrabold tracking-tight leading-none">
          <span className="text-muted-foreground">w</span>
          <span className="text-primary">X</span>
          <span className="text-muted-foreground">p</span>
        </span>
        {__WXP_CHANNEL__ === 'beta' && <span className="text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-warning text-black" title="Test version: its data is kept separate from your real wXp">BETA</span>}
      </div>

      {/* Desktop/laptop menu bar */}
      <nav className={`${phone ? 'hidden' : 'flex'} items-center gap-0.5 flex-1 min-w-0`}>
        <div data-tour="menus" className="flex items-center gap-0.5 shrink-0">{menusA}</div>
        <DriveStatusDot />
        <ZoomControl />
        <Button variant="ghost" size="sm" className="h-7 px-2 gap-1.5 text-xs shrink-0 text-primary" data-tour="reset-view" title="Reset view (Ctrl+Alt+0): every window back in place, extra windows closed, zoom 100 %" aria-label="Reset view"
          onClick={() => { resetView(); toast.success('View reset — every window is back in place'); }}>
          <RotateCcw className="w-3.5 h-3.5" /><span className="hidden xl:inline">Reset view</span>
        </Button>
        {menusB}

        {/* Project switcher inline */}
        <div className="ml-1 pl-2 border-l border-border/40 min-w-0 flex overflow-hidden" data-tour="project">
          <ProjectSwitcher
            currentProjectName={state.project.name ? `${state.project.client ? state.project.client + ' — ' : ''}${state.project.name}` : 'Untitled Project'}
            projects={savedProjects}
            onSwitch={onSwitchProject}
            onNew={onNewProject}
            onSave={() => onSave()}
          />
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Right side: auto-save + bell */}
        <div className="flex items-center gap-1.5 2xl:gap-2 shrink-0 pl-2">
          {onOpenSearch && (
            <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs text-muted-foreground" onClick={onOpenSearch} aria-label="Quick search" data-tour="search">
              <Search className="w-3.5 h-3.5" /> <span className="hidden 2xl:inline">Search</span> <kbd className="hidden 2xl:inline font-mono text-[10px] opacity-70">Ctrl K</kbd>
            </Button>
          )}
          <div data-tour="undo" className="flex items-center"><UndoHistoryButtons steps={props.undoSteps} index={props.undoIndex} onUndo={onUndo} onRedo={onRedo} onJump={props.onJumpHistory} /></div>
          <div className="flex items-center gap-1 text-[10px]" data-tour="save-status">
            {autoSaveStatus === 'saved' && <span className="flex items-center gap-1 text-success"><CheckCircle2 className="w-3 h-3" /> Saved</span>}
            {autoSaveStatus === 'unsaved' && <span className="flex items-center gap-1 text-warning"><AlertCircle className="w-3 h-3" /> Unsaved</span>}
            {autoSaveStatus === 'saving' && <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Saving…</span>}
          </div>
          {props.onOpenPageHelp && (
            <Button size="sm" variant="outline" onClick={props.onOpenPageHelp} className="h-7 px-2 gap-1 text-[11px] border-primary/40 text-primary" title="Help for this page (F1)" data-tour="page-help">
              <HelpCircle className="w-3.5 h-3.5" /> Page help
            </Button>
          )}
          <button onClick={() => window.dispatchEvent(new Event(OPEN_LOOK_EVENT))} className="relative p-1.5 rounded-md hover:bg-accent/50 transition-colors" aria-label="Preferences" title="Preferences: look, hover help, windows" data-tour="look-open">
            <Palette className="w-3.5 h-3.5 text-primary" />
          </button>
          <button onClick={onOpenShortcuts} className="relative p-1.5 rounded-md hover:bg-accent/50 transition-colors" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
            <Keyboard className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
          <button onClick={onToggleNotepad} className={`relative p-1.5 rounded-md transition-colors ${notepadOpen ? 'bg-primary/15 text-primary' : 'hover:bg-accent/50'}`} aria-label="Notepad" data-tour="notepad">
            <StickyNote className={`w-3.5 h-3.5 ${notepadOpen ? 'text-primary' : 'text-muted-foreground'}`} />
            {!notepadOpen && notepadCount > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[8px] font-bold px-0.5">{notepadCount}</span>}
          </button>
          <button onClick={onOpenNotifications} className="relative p-1.5 rounded-md hover:bg-accent/50 transition-colors" aria-label="Activity log" data-tour="activity-log">
            <Bell className="w-3.5 h-3.5 text-muted-foreground" />
            {unreadErrors > 0 && <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-destructive" />}
          </button>
        </div>
      </nav>

      {/* Phone, row 1: project + quick buttons */}
      <div className={`${phone ? 'flex' : 'hidden'} items-center gap-0.5 flex-1 min-w-0`}>
        <DriveStatusDot poll={false} />
        <div className="min-w-[72px] flex-1 flex overflow-hidden px-0.5 [&_button>svg:first-child]:hidden [&_button]:max-w-full" data-tour="project">
          <ProjectSwitcher
            currentProjectName={state.project.name || 'Untitled Project'}
            projects={savedProjects}
            onSwitch={onSwitchProject}
            onNew={onNewProject}
            onSave={() => onSave()}
          />
        </div>
        {onOpenSearch && <Button variant="ghost" size="icon" className="h-9 w-8 shrink-0" onClick={onOpenSearch} aria-label="Quick search" data-tour="search"><Search className="w-4 h-4" /></Button>}
        <Button variant={notepadOpen ? 'secondary' : 'ghost'} size="icon" className="h-9 w-8 shrink-0 relative" onClick={onToggleNotepad} aria-label="Notepad" data-tour="notepad">
          <StickyNote className="w-4 h-4" />
          {!notepadOpen && notepadCount > 0 && <span className="absolute top-1 right-1 min-w-[14px] h-[14px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[8px] font-bold px-0.5">{notepadCount}</span>}
        </Button>
        <Button variant="ghost" size="icon" className="h-9 w-8 shrink-0 relative" onClick={onOpenNotifications} aria-label="Activity log" data-tour="activity-log">
          <Bell className="w-4 h-4" />
          {unreadErrors > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-destructive" />}
        </Button>
        {/* Redo lives in Edit ▸ Redo on a phone, to leave room for the project name */}
        <div className="shrink-0 [&_button[aria-label=Redo]]:hidden" data-tour="undo"><UndoHistoryButtons compact steps={props.undoSteps} index={props.undoIndex} onUndo={onUndo} onRedo={onRedo} onJump={props.onJumpHistory} /></div>
      </div>
     </div>
      {/* Phone: the computer's menu bar as a "Menu" page (opened from the bottom bar's Menu button) */}
      {phone && (
        <Sheet open={phoneMenu} onOpenChange={setPhoneMenu}>
          <SheetContent side="right" className="w-full sm:max-w-sm p-0 flex flex-col gap-0">
            <div className="px-4 pt-4 pb-3 border-b border-border/50">
              <SheetTitle className="text-lg font-bold">Menu</SheetTitle>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">{state.project.name || 'Untitled Project'} · wXp v{APP_VERSION}</p>
            </div>
            <p className="px-4 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Same menus as the computer</p>
            <div className="px-2 pb-4 flex flex-col gap-1 overflow-y-auto [&>button]:w-full [&>button]:h-12 [&>button]:justify-start [&>button]:text-sm [&>button]:px-3 [&>button]:rounded-lg [&>button]:bg-muted/40 [&_svg]:w-4 [&_svg]:h-4"
             >
              {menusA}
              {menusB}
              {props.onOpenPageHelp && <button data-close-menu onClick={props.onOpenPageHelp} className={menuBtn + ' text-primary'}><HelpCircle className="w-3.5 h-3.5" />Help for this page</button>}
            </div>
          </SheetContent>
        </Sheet>
      )}
    </header>
  );
}
