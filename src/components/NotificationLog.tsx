import { useState, useEffect, useSyncExternalStore, useReducer } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Check, Copy, Trash2, AlertCircle, CheckCircle2, AlertTriangle, Info, ChevronDown, CloudUpload, CloudDownload, FolderOpen, StickyNote, Cpu, FileImage, Receipt } from 'lucide-react';
import {
  getNotifications, subscribe, markAllRead, clearAll, copyText,
  NotificationEntry, NotificationType, NotificationCategory,
} from '../notificationStore';

const typeConfig: Record<NotificationType, { icon: typeof Info; color: string; bg: string }> = {
  success: { icon: CheckCircle2, color: 'text-success', bg: 'bg-success/10' },
  error: { icon: AlertCircle, color: 'text-destructive', bg: 'bg-destructive/10 border border-destructive/20' },
  warning: { icon: AlertTriangle, color: 'text-warning', bg: 'bg-warning/10' },
  info: { icon: Info, color: 'text-info', bg: 'bg-info/10' },
};

const categoryMeta: Record<NotificationCategory, { label: string; icon: typeof Info }> = {
  backup: { label: 'Backup & Restore', icon: CloudUpload },
  restore: { label: 'Backup & Restore', icon: CloudDownload },
  project: { label: 'Projects', icon: FolderOpen },
  notes: { label: 'Notes', icon: StickyNote },
  sync: { label: 'Cloud Sync', icon: CloudUpload },
  drawing: { label: 'Drawings', icon: FileImage },
  invoice: { label: 'Invoices', icon: Receipt },
  system: { label: 'System', icon: Cpu },
};

/** Merge backup+restore into one group key */
function groupKey(cat: NotificationCategory): string {
  if (cat === 'backup' || cat === 'restore') return 'backup';
  return cat;
}

const GROUP_ORDER: string[] = ['backup', 'project', 'sync', 'drawing', 'invoice', 'notes', 'system'];
const GROUP_LABELS: Record<string, string> = {
  backup: 'Backup & Restore',
  project: 'Projects',
  sync: 'Cloud Sync',
  drawing: 'Drawings',
  invoice: 'Invoices',
  notes: 'Notes',
  system: 'System',
};

function useNotifications() {
  return useSyncExternalStore(subscribe, getNotifications, getNotifications);
}

export { useNotifications };

export default function NotificationLog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const entries = useNotifications();
  const [activeSection, setActiveSection] = useState<'activity' | 'errors'>('activity');
  useTick(10000); // re-render every 10s so relative timestamps update

  useEffect(() => {
    if (open) markAllRead();
  }, [open]);

  const errorEntries = entries.filter(e => e.type === 'error');
  const nonErrorEntries = entries;

  // Group non-error entries by category
  const grouped: Record<string, NotificationEntry[]> = {};
  for (const entry of nonErrorEntries) {
    const key = groupKey(entry.category);
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(entry);
  }
  const sortedGroups = GROUP_ORDER.filter(k => grouped[k] && grouped[k].length > 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:w-[560px] sm:max-w-[92vw] p-0 flex flex-col overflow-hidden">
        <SheetHeader className="px-4 pt-5 pb-3 border-b border-border shrink-0">
          <div className="flex items-center justify-between pr-8">
            <SheetTitle className="text-sm font-semibold flex items-center gap-2">
              Activity Log
              {entries.length > 0 && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5">
                  {entries.length}
                </Badge>
              )}
            </SheetTitle>
            <div className="flex items-center gap-1">
            {errorEntries.length > 0 && (
              <Button variant="outline" size="sm" className="text-xs h-7 gap-1.5" onClick={() => copyAllErrors(errorEntries)}>
                <Copy className="w-3 h-3" /> Copy All Errors
              </Button>
            )}
            {entries.length > 0 && (
              <Button variant="ghost" size="sm" className="text-xs h-7 gap-1.5 text-muted-foreground" onClick={clearAll}>
                <Trash2 className="w-3 h-3" /> Clear All
              </Button>
            )}
            </div>
          </div>
          {/* Section tabs */}
          <div className="flex items-center gap-1 mt-2">
            <button
              onClick={() => setActiveSection('activity')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${activeSection === 'activity' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
            >
              Activity
            </button>
            <button
              onClick={() => setActiveSection('errors')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1.5 ${activeSection === 'errors' ? 'bg-destructive text-destructive-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
            >
              <AlertCircle className="w-3 h-3" />
              Errors
              {errorEntries.length > 0 && (
                <Badge variant="destructive" className="text-[9px] px-1 py-0 h-4 min-w-[16px] justify-center">
                  {errorEntries.length}
                </Badge>
              )}
            </button>
          </div>
        </SheetHeader>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
          {activeSection === 'activity' ? (
            <ActivitySection groups={sortedGroups} grouped={grouped} />
          ) : (
            <ErrorSection errors={errorEntries} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ─── Activity Section ─── */

function ActivitySection({ groups, grouped }: { groups: string[]; grouped: Record<string, NotificationEntry[]> }) {
  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <Info className="w-8 h-8 mb-2 opacity-30" />
        <p className="text-sm">No activity yet</p>
        <p className="text-xs mt-1">Events will appear here as you use the app.</p>
      </div>
    );
  }

  return (
    <div className="p-2 space-y-1">
      {groups.map(key => (
        <CategoryGroup key={key} groupKey={key} entries={grouped[key]} />
      ))}
    </div>
  );
}

function CategoryGroup({ groupKey: gk, entries }: { groupKey: string; entries: NotificationEntry[] }) {
  const [collapsed, setCollapsed] = useState(false);
  const label = GROUP_LABELS[gk] || gk;
  const meta = categoryMeta[gk as NotificationCategory] || categoryMeta.system;
  const Icon = meta.icon;

  return (
    <div className="rounded-lg border border-border/50 overflow-hidden">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full flex items-center gap-2 px-3 py-2 bg-muted/30 hover:bg-muted/50 transition-colors"
      >
        <Icon className="w-3.5 h-3.5 text-primary shrink-0" />
        <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide flex-1 text-left">{label}</span>
        <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4">{entries.length}</Badge>
        <ChevronDown className={`w-3 h-3 text-muted-foreground transition-transform ${collapsed ? '-rotate-90' : ''}`} />
      </button>
      {!collapsed && (
        <div className="divide-y divide-border/30">
          {entries.map(entry => (
            <ActivityRow key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}

function ActivityRow({ entry }: { entry: NotificationEntry }) {
  const [copied, setCopied] = useState(false);
  const cfg = typeConfig[entry.type];
  const Icon = cfg.icon;

  const handleCopy = () => {
    const text = `[${entry.type.toUpperCase()}] ${formatTime(entry.timestamp)} — ${entry.message}`;
    copyText(text).then(ok => {
      if (!ok) { toast.error('Copy failed — select the text manually'); return; }
      setCopied(true); toast.success('Copied');
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <div className={`px-3 py-2 ${cfg.bg} group relative`}>
      <div className="flex items-start gap-2">
        <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${cfg.color}`} />
        <div className="flex-1 min-w-0">
          <p className={`text-xs leading-relaxed break-words ${entry.type === 'error' ? 'text-destructive' : 'text-foreground'}`}>
            {entry.message}
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">{formatTime(entry.timestamp)}</p>
        </div>
        <button
          onClick={handleCopy}
          className="shrink-0 p-1 rounded hover:bg-accent/50 text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover:opacity-100 focus-within:opacity-100"
          title="Copy to clipboard"
          aria-label="Copy to clipboard"
        >
          {copied ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
        </button>
      </div>
    </div>
  );
}

/* ─── Error Log Section ─── */

function ErrorSection({ errors }: { errors: NotificationEntry[] }) {
  if (errors.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <CheckCircle2 className="w-8 h-8 mb-2 opacity-30" />
        <p className="text-sm">No errors</p>
        <p className="text-xs mt-1">Error details will appear here when something goes wrong.</p>
      </div>
    );
  }

  return (
    <div className="p-2 space-y-2">
      <p className="text-[10px] text-muted-foreground px-1">
        Full error details are shown below. Use "Copy Full Error" to copy the raw error for debugging.
      </p>
      {errors.map(entry => (
        <ErrorDetailCard key={entry.id} entry={entry} />
      ))}
    </div>
  );
}

function ErrorDetailCard({ entry }: { entry: NotificationEntry }) {
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedFull, setCopiedFull] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const catLabel = categoryMeta[entry.category]?.label || entry.category;

  const fullErrorText = [
    `=== wXp Error Report ===`,
    `Time: ${entry.timestamp.toISOString()}`,
    `Category: ${catLabel}`,
    `Message: ${entry.message}`,
    entry.details ? `\n--- Raw Details ---\n${entry.details}` : '(No raw details captured)',
    `=== End ===`,
  ].join('\n');

  const handleCopyMessage = () => {
    copyText(entry.message).then(ok => {
      if (!ok) { toast.error('Copy failed — select the text manually'); return; }
      toast.success('Copied');
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1500);
    });
  };

  const handleCopyFull = () => {
    copyText(fullErrorText).then(ok => {
      if (!ok) { toast.error('Copy failed — select the text manually'); return; }
      toast.success('Copied full error');
      setCopiedFull(true);
      setTimeout(() => setCopiedFull(false), 2000);
    });
  };

  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 overflow-hidden min-w-0 select-text">
      {/* Top copy button */}
      <div className="px-3 pt-2">
        <Button variant="destructive" size="sm" className="w-full h-8 text-xs gap-1.5" onClick={handleCopyFull}>
          {copiedFull ? <><Check className="w-3.5 h-3.5" /> Copied!</> : <><Copy className="w-3.5 h-3.5" /> Copy Full Error</>}
        </Button>
      </div>
      {/* Header */}
      <div className="px-3 py-2 flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="destructive" className="text-[9px] px-1.5 py-0 h-4">{catLabel}</Badge>
            <span className="text-[10px] text-muted-foreground">{formatTime(entry.timestamp)}</span>
          </div>
          <p className="text-xs text-destructive font-medium mt-1 break-words [overflow-wrap:anywhere] leading-relaxed select-text">
            {entry.message}
          </p>
        </div>
        <button
          onClick={handleCopyMessage}
          className="shrink-0 p-1 rounded hover:bg-accent/50 text-muted-foreground hover:text-foreground transition-colors"
          title="Copy error message"
          aria-label="Copy error message"
        >
          {copiedMsg ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
        </button>
      </div>

      {/* Details */}
      {entry.details && (
        <>
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full px-3 py-1 bg-destructive/10 border-t border-destructive/20 text-[10px] font-semibold text-destructive/80 flex items-center gap-1 hover:bg-destructive/15 transition-colors"
          >
            <ChevronDown className={`w-3 h-3 transition-transform ${expanded ? '' : '-rotate-90'}`} />
            Raw Error Details
          </button>
          {expanded && (
            <div className="border-t border-destructive/20">
              <pre className="px-3 py-2 text-[10px] leading-relaxed font-mono text-foreground/80 whitespace-pre-wrap break-all max-h-[300px] overflow-y-auto overflow-x-hidden bg-card/50 select-text cursor-text">
                {entry.details}
              </pre>
            </div>
          )}
        </>
      )}

      {/* Copy Full Error button */}
      <div className="px-3 py-2 border-t border-destructive/20 bg-destructive/10">
        <Button
          variant="outline"
          size="sm"
          className="w-full h-7 text-xs gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/20 hover:text-destructive"
          onClick={handleCopyFull}
        >
          {copiedFull ? <><Check className="w-3 h-3" /> Copied!</> : <><Copy className="w-3 h-3" /> Copy Full Error</>}
        </Button>
      </div>
    </div>
  );
}

/* ─── Helpers ─── */

function copyAllErrors(errors: NotificationEntry[]) {
  const text = errors.map((e, i) => [
    `=== wXp Error ${i + 1}/${errors.length} ===`,
    `Time: ${e.timestamp.toISOString()}`,
    `Category: ${categoryMeta[e.category]?.label || e.category}`,
    `Message: ${e.message}`,
    e.details ? `--- Raw Details ---\n${e.details}` : '(No raw details captured)',
  ].join('\n')).join('\n\n');
  copyText(text).then(ok => ok ? toast.success(`Copied ${errors.length} error(s)`) : toast.error('Copy failed — select the text manually'));
}

/** Hook that forces a re-render every `ms` so relative timestamps stay fresh. */
function useTick(ms = 10000) {
  const [, forceUpdate] = useReducer(x => x + 1, 0);
  useEffect(() => {
    const id = setInterval(forceUpdate, ms);
    return () => clearInterval(id);
  }, [ms]);
}

function formatTime(d: Date) {
  const now = Date.now();
  const diffMs = now - d.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec} seconds ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin !== 1 ? 's' : ''} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr !== 1 ? 's' : ''} ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} day${diffDay !== 1 ? 's' : ''} ago`;
}
