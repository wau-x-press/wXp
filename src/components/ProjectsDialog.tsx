import { useState, useEffect } from 'react';
import { Trash2, FolderOpen, Clock, Monitor, Smartphone, FileText, User, ArrowUpFromLine, ArrowDownToLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { formatDistanceToNow } from 'date-fns';
import { SavedProject } from '../types';
import { getSavedProjects, deleteProjectVersion, getImportProvenance, type ImportProvenance } from '../store';

interface ProjectsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoad: (id: string) => void;
}

function getBaseName(projectName: string): string {
  if (projectName.endsWith(' - Desktop')) return projectName.slice(0, -10);
  if (projectName.endsWith(' - Mobile')) return projectName.slice(0, -9);
  return projectName;
}

function getSuffix(projectName: string): 'Desktop' | 'Mobile' | null {
  if (projectName.endsWith(' - Desktop')) return 'Desktop';
  if (projectName.endsWith(' - Mobile')) return 'Mobile';
  return null;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  const h = d.getHours() % 12 || 12;
  const min = String(d.getMinutes()).padStart(2, '0');
  const ampm = d.getHours() < 12 ? 'AM' : 'PM';
  const day = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()];
  const date = d.getDate();
  const mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
  const year = d.getFullYear();
  return `${h}:${min} ${ampm}, ${day} ${date} ${mon} ${year}`;
}

function formatRelativeTime(iso: string) {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true });
  } catch {
    return '';
  }
}

function DeviceIcon({ device, className }: { device: string; className?: string }) {
  return device === 'Mobile'
    ? <Smartphone className={className} />
    : <Monitor className={className} />;
}

export default function ProjectsDialog({ open, onOpenChange, onLoad }: ProjectsDialogProps) {
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [provenance, setProvenance] = useState<ImportProvenance | null>(null);

  useEffect(() => {
    if (open) {
      setProjects(getSavedProjects());
      setProvenance(getImportProvenance());
    }
  }, [open]);

  // Group by base project name
  const grouped: Record<string, SavedProject[]> = {};
  projects.forEach(p => {
    const base = getBaseName(p.projectName);
    if (!grouped[base]) grouped[base] = [];
    grouped[base].push(p);
  });
  Object.values(grouped).forEach(arr => arr.sort((a, b) =>
    new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  ));
  const groupEntries = Object.entries(grouped).sort((a, b) => {
    const latestA = Math.max(...a[1].map(p => new Date(p.savedAt).getTime()));
    const latestB = Math.max(...b[1].map(p => new Date(p.savedAt).getTime()));
    return latestB - latestA;
  });

  const handleDelete = (id: string) => {
    deleteProjectVersion(id);
    setProjects(getSavedProjects());
    setDeleteId(null);
  };

  const handleLoad = (id: string) => {
    onLoad(id);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg max-h-[75vh] overflow-hidden flex flex-col p-0">
          <DialogHeader className="px-5 pt-5 pb-3 border-b border-border shrink-0">
            <DialogTitle className="flex items-center gap-2 text-base">
              <FolderOpen className="w-5 h-5 text-primary" />
              Projects
            </DialogTitle>
            {provenance && (
              <div className="mt-1.5 space-y-0.5">
                {provenance.exportedFrom && (
                  <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <ArrowUpFromLine className="w-3 h-3 shrink-0" />
                    <DeviceIcon device={provenance.exportedFrom.device} className="w-3 h-3 shrink-0" />
                    <span>Exported from <strong>{provenance.exportedFrom.device}</strong>{provenance.exportedFrom.method === 'drive' ? ' via the wXp folder' : ' via JSON'} · {formatDate(provenance.exportedFrom.at)} <span className="opacity-70">({formatRelativeTime(provenance.exportedFrom.at)})</span></span>
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  <ArrowDownToLine className="w-3 h-3 shrink-0" />
                  <DeviceIcon device={provenance.importedFrom.device} className="w-3 h-3 shrink-0" />
                  <span>Imported on <strong>{provenance.importedFrom.device}</strong>{provenance.importedFrom.method === 'drive' ? ' via the wXp folder' : ' via JSON'} · {formatDate(provenance.importedFrom.at)} <span className="opacity-70">({formatRelativeTime(provenance.importedFrom.at)})</span></span>
                </p>
              </div>
            )}
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {groupEntries.length === 0 && (
              <div className="flex flex-col items-center justify-center py-14 px-6">
                <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center mb-3">
                  <FolderOpen className="w-6 h-6 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium text-foreground/80 mb-1">No saved projects yet</p>
                <p className="text-xs text-muted-foreground text-center leading-relaxed">
                  Click &quot;Save&quot; to save your first project.
                </p>
              </div>
            )}

            {groupEntries.map(([baseName, entries]) => (
              <div key={baseName} className="border border-border/70 rounded-lg overflow-hidden shadow-sm">
                <div className="bg-muted/70 px-3.5 py-2.5 flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
                    <FolderOpen className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <span className="text-sm font-semibold truncate">{baseName}</span>
                  <span className="text-[10px] text-muted-foreground ml-auto shrink-0 tabular-nums">{entries.length} file{entries.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="divide-y divide-border">
                  {entries.map(v => {
                    const suffix = getSuffix(v.projectName);
                    const label = suffix || 'Save';
                    const Icon = suffix === 'Mobile' ? Smartphone : suffix === 'Desktop' ? Monitor : FileText;
                    return (
                      <div key={v.id} className="flex items-center px-3 py-2 gap-3 hover:bg-muted/50 transition-colors">
                        <div className="flex-1 min-w-0">
                          <span className="text-xs font-semibold text-primary flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5" />
                            {label}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                              <Clock className="w-3 h-3" />
                              {formatDate(v.savedAt)} <span className="opacity-70">({formatRelativeTime(v.savedAt)})</span>
                            </span>
                            {v.savedByName && (
                              <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                <User className="w-3 h-3" />
                                {v.savedByName}
                              </span>
                            )}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => handleLoad(v.id)}
                        >
                          Load
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Delete project"
                          className="h-7 w-7 text-destructive/70 hover:text-destructive"
                          onClick={() => setDeleteId(v.id)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete project?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this project. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && handleDelete(deleteId)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
