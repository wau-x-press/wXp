import { RotateCcw } from 'lucide-react';
import { openRescueImages } from './RescueImagesDialog';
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
import { useRef, useState } from 'react';
import { Plus, Save, FolderOpen, Undo2, Redo2, Menu, Download, Upload, Monitor, Laptop, Smartphone, CloudUpload, CloudDownload, Loader2, Archive, HelpCircle, StickyNote, Bell, Camera, CheckCircle2, AlertCircle, FileText, ClipboardList, TreePine, Receipt, ListChecks, PackageCheck, Newspaper, ChevronDown, Check, Pencil, Eye, Cloud, Printer, Clock, PackageOpen, Search, Keyboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Separator } from '@/components/ui/separator';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { AppState, PrintSheet, SavedProject } from '../types';
import { getUnreadErrorCount } from '../notificationStore';
import ProjectSwitcher from './ProjectSwitcher';
import DriveStatusDot, { testDriveConnection } from './DriveStatusDot';
import IdeasButton from './IdeasButton';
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
  onSaveSnapshot: () => void;
  onOpenSnapshots: () => void;
  autoSaveStatus: 'saved' | 'unsaved' | 'saving';
  lastSavedAt: string | null;
  isDriveBackingUp?: boolean;
  isDriveRestoring?: boolean;
  onOpenVersionHistory: () => void;
  onExportWorkspace: () => void;
  isExportingWorkspace?: boolean;
  savedProjects: SavedProject[];
  onSwitchProject: (id: string) => void;
  undoSteps: UndoStep[];
  undoIndex: number;
  onJumpHistory: (i: number) => void;
  onOpenHistoryPanel: () => void;
}

export default function Header(props: HeaderProps) {
  const { state, onViewMode, onNewProject, onPrint, onPrintSheet, onSave, onOpenProjects, onUndo, onRedo, canUndo, canRedo, onExport, onImport, onBackupDrive, onRestoreDrive, onOpenArchives, onOpenHelp, onOpenShortcuts, onOpenSearch, onOpenNotifications, notepadOpen, onToggleNotepad, notepadCount, onSaveSnapshot, onOpenSnapshots, autoSaveStatus, lastSavedAt, isDriveBackingUp, isDriveRestoring, onOpenVersionHistory, onExportWorkspace, isExportingWorkspace, savedProjects, onSwitchProject } = props;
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

  const menuBtn = 'px-2 2xl:px-3 py-1 shrink-0 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/60 rounded-md transition-colors cursor-pointer h-8 flex items-center gap-1.5';

  return (
    <header className="h-12 tier-1 flex items-center px-3 gap-0 shrink-0">
      <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleFile} />

      {/* Logo */}
      <div className="flex items-center gap-2 mr-3 select-none shrink-0">
        <span className="text-lg font-extrabold tracking-tight leading-none">
          <span className="text-muted-foreground">w</span>
          <span className="text-primary">X</span>
          <span className="text-muted-foreground">p</span>
        </span>
        {__WXP_CHANNEL__ === 'beta' && <span className="text-[9px] font-bold tracking-wider px-1.5 py-0.5 rounded bg-warning text-black" title="Test version: its data is kept separate from your real wXp">BETA</span>}
      </div>

      {/* Desktop/laptop menu bar */}
      <nav className="hidden md:flex items-center gap-0.5 flex-1 min-w-0">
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
            <DropdownMenuItem onClick={onSaveSnapshot} className="gap-2 text-xs"><Camera className="w-3.5 h-3.5" /> Save Snapshot</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onExport} className="gap-2 text-xs"><Download className="w-3.5 h-3.5" /> Export JSON</DropdownMenuItem>
            <DropdownMenuItem onClick={() => fileRef.current?.click()} className="gap-2 text-xs"><Upload className="w-3.5 h-3.5" /> Import JSON</DropdownMenuItem>
            <DropdownMenuItem onClick={() => window.dispatchEvent(new Event('wxp:import-projects-only'))} className="gap-2 text-xs"><Upload className="w-3.5 h-3.5" /> Import projects only (keep my quotes)…</DropdownMenuItem>
            <DropdownMenuItem onClick={openProjectsFolder} className="gap-2 text-xs"><FolderOpen className="w-3.5 h-3.5" /> wXp folder (backups, projects)…</DropdownMenuItem>
            <DropdownMenuItem onClick={openRescueImages} className="gap-2 text-xs"><Download className="w-3.5 h-3.5" /> Save Zite images into wXp…</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={runUpdateCheck} className="gap-2 text-xs"><CheckCircle2 className="w-3.5 h-3.5" /> Check for updates (v{APP_VERSION})</DropdownMenuItem>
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
            <DropdownMenuItem onClick={props.onOpenHistoryPanel} className="gap-2 text-xs"><Clock className="w-3.5 h-3.5" /> Change History…</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onOpenSnapshots} className="gap-2 text-xs"><Archive className="w-3.5 h-3.5" /> Snapshots</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* View */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}><Eye className="w-3.5 h-3.5 text-primary" />View</DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[220px]">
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
        <DriveStatusDot />
        <ZoomControl />
        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Reset layout (panel and column widths)" aria-label="Reset layout"
          onClick={() => { window.dispatchEvent(new Event('wxp:reset-layout')); toast.success('Layout reset to default'); }}>
          <RotateCcw className="w-3.5 h-3.5" />
        </Button>
        <IdeasButton state={props.state} />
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
            <DropdownMenuItem onClick={() => onPrintSheet('package')} className="gap-2 text-xs font-semibold"><PackageCheck className="w-3.5 h-3.5" /> Print Package (All)</DropdownMenuItem>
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
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Workspace */}
        <DropdownMenu>
          <DropdownMenuTrigger className={menuBtn}>
            {isExportingWorkspace && <Loader2 className="w-3 h-3 animate-spin" />}
            <PackageOpen className="w-3.5 h-3.5 text-primary" />Workspace
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[200px]">
            <DropdownMenuItem onClick={onOpenVersionHistory} className="gap-2 text-xs"><Clock className="w-3.5 h-3.5" /> Version History</DropdownMenuItem>
            <DropdownMenuItem onClick={onExportWorkspace} disabled={isExportingWorkspace} className="gap-2 text-xs">
              {isExportingWorkspace ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PackageOpen className="w-3.5 h-3.5" />} Export Workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Project switcher inline */}
        <div className="ml-1 pl-2 border-l border-border/40 min-w-0 flex overflow-hidden">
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
            <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs text-muted-foreground" onClick={onOpenSearch} aria-label="Quick search">
              <Search className="w-3.5 h-3.5" /> <span className="hidden 2xl:inline">Search</span> <kbd className="hidden 2xl:inline font-mono text-[10px] opacity-70">Ctrl K</kbd>
            </Button>
          )}
          <UndoHistoryButtons steps={props.undoSteps} index={props.undoIndex} onUndo={onUndo} onRedo={onRedo} onJump={props.onJumpHistory} onOpenPanel={props.onOpenHistoryPanel} />
          <div className="flex items-center gap-1 text-[10px]">
            {autoSaveStatus === 'saved' && <span className="flex items-center gap-1 text-success"><CheckCircle2 className="w-3 h-3" /> Saved</span>}
            {autoSaveStatus === 'unsaved' && <span className="flex items-center gap-1 text-warning"><AlertCircle className="w-3 h-3" /> Unsaved</span>}
            {autoSaveStatus === 'saving' && <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Saving…</span>}
          </div>
          {props.onOpenPageHelp && (
            <Button size="sm" variant="outline" onClick={props.onOpenPageHelp} className="h-7 px-2 gap-1 text-[11px] border-primary/40 text-primary" title="Help for this page (F1)">
              <HelpCircle className="w-3.5 h-3.5" /> Page help
            </Button>
          )}
          <button onClick={onOpenShortcuts} className="relative p-1.5 rounded-md hover:bg-accent/50 transition-colors" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
            <Keyboard className="w-3.5 h-3.5 text-muted-foreground" />
          </button>
          <button onClick={onToggleNotepad} className={`relative p-1.5 rounded-md transition-colors ${notepadOpen ? 'bg-primary/15 text-primary' : 'hover:bg-accent/50'}`} aria-label="Notepad">
            <StickyNote className={`w-3.5 h-3.5 ${notepadOpen ? 'text-primary' : 'text-muted-foreground'}`} />
            {!notepadOpen && notepadCount > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[8px] font-bold px-0.5">{notepadCount}</span>}
          </button>
          <button onClick={onOpenNotifications} className="relative p-1.5 rounded-md hover:bg-accent/50 transition-colors" aria-label="Activity log">
            <Bell className="w-3.5 h-3.5 text-muted-foreground" />
            {unreadErrors > 0 && <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-destructive" />}
          </button>
        </div>
      </nav>

      {/* Mobile: undo/redo + hamburger */}
      <div className="flex md:hidden items-center gap-0.5 flex-1 min-w-0 justify-end">
       <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <DriveStatusDot poll={false} />
        <IdeasButton state={props.state} />
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Final Package" onClick={() => window.dispatchEvent(new Event('wxp:open-final-package'))}><PackageCheck className="w-4 h-4 text-primary" /></Button>
        {onOpenSearch && <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onOpenSearch} aria-label="Quick search"><Search className="w-4 h-4" /></Button>}
        {props.onOpenPageHelp && <Button variant="ghost" size="icon" className="h-9 w-9 text-primary" onClick={props.onOpenPageHelp} aria-label="Help for this page"><HelpCircle className="w-4 h-4" /></Button>}
        <Button variant="ghost" size="icon" className="h-9 w-9 hidden sm:inline-flex" onClick={onOpenShortcuts} aria-label="Keyboard shortcuts"><Keyboard className="w-4 h-4" /></Button>
        <Button variant={notepadOpen ? 'secondary' : 'ghost'} size="icon" className="h-9 w-9 relative" onClick={onToggleNotepad} aria-label="Notepad">
          <StickyNote className="w-4 h-4" />
          {!notepadOpen && notepadCount > 0 && <span className="absolute top-1 right-1 min-w-[14px] h-[14px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[8px] font-bold px-0.5">{notepadCount}</span>}
        </Button>
        <Button variant="ghost" size="icon" className="h-9 w-9 relative" onClick={onOpenNotifications} aria-label="Activity log">
          <Bell className="w-4 h-4" />
          {unreadErrors > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-destructive" />}
        </Button>
        <UndoHistoryButtons compact steps={props.undoSteps} index={props.undoIndex} onUndo={onUndo} onRedo={onRedo} onJump={props.onJumpHistory} onOpenPanel={props.onOpenHistoryPanel} />
       </div>

        <MobileMenuSheet
          viewChoice={props.viewChoice ?? 'auto'}
          onViewMode={onViewMode}
          fileRef={fileRef}
          onSave={onSave}
          onOpenProjects={onOpenProjects}
          onNewProject={onNewProject}
          onExport={onExport}
          onBackupDrive={onBackupDrive}
          onRestoreDrive={onRestoreDrive}
          onOpenArchives={onOpenArchives}
          onPrintSheet={onPrintSheet}
          onOpenNotifications={onOpenNotifications}
          onOpenHelp={onOpenHelp}
          onSaveSnapshot={onSaveSnapshot}
          onOpenSnapshots={onOpenSnapshots}
          autoSaveStatus={autoSaveStatus}
          isDriveBackingUp={isDriveBackingUp}
          isDriveRestoring={isDriveRestoring}
          unreadErrors={unreadErrors}
          onOpenVersionHistory={onOpenVersionHistory}
          onExportWorkspace={onExportWorkspace}
          isExportingWorkspace={isExportingWorkspace}
        />
      </div>
    </header>
  );
}

function MobileMenuSheet({ viewChoice, onViewMode, fileRef, onSave, onOpenProjects, onNewProject, onExport, onBackupDrive, onRestoreDrive, onOpenArchives, onPrintSheet, onOpenNotifications, onOpenHelp, onSaveSnapshot, onOpenSnapshots, autoSaveStatus, isDriveBackingUp, isDriveRestoring, unreadErrors, onOpenVersionHistory, onExportWorkspace, isExportingWorkspace }: {
  viewChoice: 'desktop' | 'laptop' | 'mobile' | 'auto'; onViewMode: (m: 'desktop' | 'laptop' | 'mobile' | 'auto') => void;
  fileRef: React.RefObject<HTMLInputElement | null>;
  onSave: () => void | Promise<void>; onOpenProjects: () => void; onNewProject: () => void;
  onExport: () => void; onBackupDrive: () => void; onRestoreDrive: () => void; onOpenArchives: () => void;
  onPrintSheet: (sheet: PrintSheet) => void; onOpenNotifications: () => void; onOpenHelp: () => void;
  onSaveSnapshot: () => void; onOpenSnapshots: () => void; autoSaveStatus: 'saved' | 'unsaved' | 'saving';
  isDriveBackingUp?: boolean; isDriveRestoring?: boolean; unreadErrors: number;
  onOpenVersionHistory: () => void; onExportWorkspace: () => void; isExportingWorkspace?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const act = (fn: () => void) => () => { setOpen(false); fn(); };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Menu"><Menu className="w-5 h-5" /></Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[280px] p-0">
        <div className="h-full overflow-y-auto p-4 pt-8 space-y-1">
          <div className="flex items-center gap-1.5 px-3 py-1 mb-1 text-[10px]">
            {autoSaveStatus === 'saved' && <span className="flex items-center gap-1 text-success"><CheckCircle2 className="w-3 h-3" /> Auto-saved</span>}
            {autoSaveStatus === 'unsaved' && <span className="flex items-center gap-1 text-warning"><AlertCircle className="w-3 h-3" /> Unsaved changes</span>}
            {autoSaveStatus === 'saving' && <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="w-3 h-3 animate-spin" /> Saving…</span>}
          </div>
          <MobileGroup label="Screen layout" icon={<Eye className="w-3.5 h-3.5 text-primary" />} defaultOpen>
            {([['auto', 'Automatic (fits this screen)', <Eye key="a" className="w-4 h-4" />], ['mobile', 'Phone', <Smartphone key="m" className="w-4 h-4" />], ['laptop', 'Laptop', <Laptop key="l" className="w-4 h-4" />], ['desktop', 'Desktop', <Monitor key="d" className="w-4 h-4" />]] as const).map(([v, l, ic]) => (
              <MobileAction key={v} icon={viewChoice === v ? <Check className="w-4 h-4 text-primary" /> : ic} label={l} onClick={act(() => onViewMode(v))} />
            ))}
          </MobileGroup>
          <MobileGroup label="Project" icon={<FolderOpen className="w-3.5 h-3.5 text-primary" />} defaultOpen>
            <MobileAction icon={<Save className="w-4 h-4" />} label="Save" onClick={act(onSave)} />
            <MobileAction icon={<Camera className="w-4 h-4" />} label="Save Snapshot" onClick={act(onSaveSnapshot)} />
            <MobileAction icon={<FolderOpen className="w-4 h-4" />} label="Open Projects" onClick={act(onOpenProjects)} />
            <MobileAction icon={<Plus className="w-4 h-4" />} label="New Project" onClick={act(onNewProject)} />
          </MobileGroup>
          <MobileGroup label="JSON" icon={<Download className="w-3.5 h-3.5 text-primary" />} defaultOpen>
            <MobileAction icon={<Download className="w-4 h-4" />} label="Export JSON" onClick={act(onExport)} />
            <MobileAction icon={<Upload className="w-4 h-4" />} label="Import JSON" onClick={act(() => fileRef.current?.click())} />
            <MobileAction icon={<FolderOpen className="w-4 h-4" />} label="wXp folder…" onClick={act(openProjectsFolder)} />
            <MobileAction icon={<Download className="w-4 h-4" />} label="Save Zite images into wXp…" onClick={act(openRescueImages)} />
            <MobileAction icon={<CheckCircle2 className="w-4 h-4" />} label={`Check for updates (v${APP_VERSION})`} onClick={act(runUpdateCheck)} />
          </MobileGroup>
          <MobileGroup label="Backup" icon={<Cloud className="w-3.5 h-3.5 text-primary" />} defaultOpen>
            <MobileAction icon={isDriveBackingUp ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudUpload className="w-4 h-4" />} label="Backup to wXp folder" onClick={act(onBackupDrive)} />
            <MobileAction icon={isDriveRestoring ? <Loader2 className="w-4 h-4 animate-spin" /> : <CloudDownload className="w-4 h-4" />} label="Restore from wXp folder" onClick={act(onRestoreDrive)} />
            <MobileAction icon={<CheckCircle2 className="w-4 h-4" />} label="Check wXp folder" onClick={act(testDriveConnection)} />
            <MobileAction icon={<Archive className="w-4 h-4" />} label="Archives" onClick={act(onOpenArchives)} />
          </MobileGroup>
          <MobileGroup label="Print Sheets" icon={<Printer className="w-3.5 h-3.5 text-primary" />} defaultOpen>
            <MobileAction icon={<FileText className="w-4 h-4" />} label="Cost Summary" onClick={act(() => onPrintSheet('summary'))} />
            <MobileAction icon={<ClipboardList className="w-4 h-4" />} label="Full Estimate (BOQ)" onClick={act(() => onPrintSheet('full'))} />
            <MobileAction icon={<ListChecks className="w-4 h-4" />} label="Materials List" onClick={act(() => onPrintSheet('materials'))} />
            <MobileAction icon={<TreePine className="w-4 h-4" />} label="Timber Schedule" onClick={act(() => onPrintSheet('timber'))} />
            <MobileAction icon={<Receipt className="w-4 h-4" />} label="Invoice" onClick={act(() => onPrintSheet('invoice'))} />
            <MobileAction icon={<Receipt className="w-4 h-4" />} label="Rent Invoice" onClick={act(() => onPrintSheet('rentInvoice'))} />
            <MobileAction icon={<FileText className="w-4 h-4" />} label="Project Cover Sheet" onClick={act(() => onPrintSheet('cover'))} />
            <MobileAction icon={<ClipboardList className="w-4 h-4" />} label="Drawing Register (Preview)" onClick={act(() => onPrintSheet('drawingsPreview'))} />
            <MobileAction icon={<ClipboardList className="w-4 h-4" />} label="Drawing Transmittal" onClick={act(() => onPrintSheet('drawings'))} />
            <MobileAction icon={<ClipboardList className="w-4 h-4" />} label="3D Draft Sketches" onClick={act(() => onPrintSheet('3dDraft'))} />
            <MobileAction icon={<FileText className="w-4 h-4" />} label="Poster" onClick={act(() => onPrintSheet('poster'))} />
            <MobileAction icon={<PackageCheck className="w-4 h-4" />} label="Print Package (All)" onClick={act(() => onPrintSheet('package'))} />
          </MobileGroup>
          <MobileGroup label="Workspace" icon={<PackageOpen className="w-3.5 h-3.5 text-primary" />} defaultOpen>
            <MobileAction icon={<Clock className="w-4 h-4" />} label="Version History" onClick={act(onOpenVersionHistory)} />
            <MobileAction icon={isExportingWorkspace ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageOpen className="w-4 h-4" />} label="Export Workspace" onClick={act(onExportWorkspace)} />
          </MobileGroup>
          <Separator className="my-2" />
          <MobileAction icon={<Bell className="w-4 h-4" />} label={`Activity Log${unreadErrors > 0 ? ` (${unreadErrors} error${unreadErrors > 1 ? 's' : ''})` : ''}`} onClick={act(onOpenNotifications)} />
          <MobileAction icon={<Archive className="w-4 h-4" />} label="Snapshots" onClick={act(onOpenSnapshots)} />
          <MobileAction icon={<HelpCircle className="w-4 h-4" />} label="Help Guide" onClick={act(onOpenHelp)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function MobileAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 w-full px-3 py-2 rounded-lg hover:bg-accent text-foreground text-sm min-h-[44px] transition-colors">
      <span className="text-muted-foreground">{icon}</span>
      {label}
    </button>
  );
}

function MobileGroup({ label, icon, defaultOpen, children }: { label: string; icon?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen ?? true);
  return (
    <div>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex items-center justify-between w-full px-3 py-1.5 min-h-[32px]">
        <span className="flex items-center gap-1.5 text-[11px] font-bold text-muted-foreground uppercase tracking-widest">{icon}{label}</span>
        <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}
