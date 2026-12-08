import { useState } from 'react';
import { ChevronDown, Copy, Clock, Check, Hammer, Upload } from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import type { VersionEntry } from '../types';
import { getDefaultVersionHistory } from '../versionHistory';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: VersionEntry[];
}

const isExport = (e: VersionEntry) => e.id.startsWith('vh_export_') || /WS61 Export/i.test(e.title);
const time = (e: VersionEntry) => new Date(e.timestamp).getTime() || 0;

/** Newest version first; same version → newest time first. */
function sortEntries(list: VersionEntry[]) {
  return [...list].sort((a, b) => {
    const v = b.version.localeCompare(a.version, undefined, { numeric: true });
    return v !== 0 ? v : time(b) - time(a);
  });
}

type View = 'builds' | 'exports' | 'all';

export default function VersionHistoryDrawer({ open, onOpenChange, entries: own }: Props) {
  const [view, setView] = useState<View>('builds');
  // v6.0: the built-in build log lives in this lazily loaded chunk; state only holds entries of its own
  const [builtIn] = useState(getDefaultVersionHistory);
  const entries = [...builtIn, ...own.filter(e => !builtIn.some(b => b.id === e.id))];
  const builds = sortEntries(entries.filter(e => !isExport(e)));
  const exports = [...entries.filter(isExport)].sort((a, b) => time(b) - time(a));
  const shown = view === 'builds' ? builds : view === 'exports' ? exports : sortEntries(entries);
  const latestBuildId = builds[0]?.id;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[420px] sm:w-[480px] p-0 flex flex-col">
        <SheetHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border space-y-3">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Clock className="w-4 h-4 text-primary" />
            Version History
          </SheetTitle>
          <p className="text-xs text-muted-foreground">
            <b className="text-foreground">Builds</b> are app updates (new features &amp; fixes).{' '}
            <b className="text-foreground">Exports</b> are workspace saves stamped with the version current at the time.
          </p>
          <Tabs value={view} onValueChange={(v) => setView(v as View)}>
            <TabsList className="grid grid-cols-3 w-full">
              <TabsTrigger value="builds" className="text-xs">Builds ({builds.length})</TabsTrigger>
              <TabsTrigger value="exports" className="text-xs">Exports ({exports.length})</TabsTrigger>
              <TabsTrigger value="all" className="text-xs">All ({entries.length})</TabsTrigger>
            </TabsList>
          </Tabs>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {shown.map((entry) => (
            <VersionCard key={entry.id} entry={entry} exported={isExport(entry)} isLatest={entry.id === latestBuildId} />
          ))}
          {shown.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">Nothing here yet.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function VersionCard({ entry, isLatest, exported }: { entry: VersionEntry; isLatest: boolean; exported: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(entry.continuationPrompt);
      setCopied(true);
      toast.success('Continuation prompt copied to clipboard');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  };

  const dateStr = (() => {
    const d = new Date(entry.timestamp);
    if (isNaN(d.getTime())) return entry.timestamp;
    const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const t = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${date} · ${t}`;
  })();

  const title = exported ? 'Workspace export' : entry.title;
  const Icon = exported ? Upload : Hammer;

  return (
    <div className={`rounded-lg border transition-colors ${isLatest ? 'border-primary/40 bg-primary/5' : 'border-border bg-card'}`}>
      <button onClick={() => setExpanded(!expanded)} className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left">
        <Badge variant={isLatest ? 'default' : 'secondary'} className="text-[10px] font-mono shrink-0 px-1.5 min-w-[52px] justify-center">
          v{entry.version.replace(/^v/, '')}
        </Badge>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate flex items-center gap-1.5">
            <Icon className={`w-3 h-3 shrink-0 ${exported ? 'text-muted-foreground' : 'text-primary'}`} />
            {title}
          </p>
          <p className="text-[10px] text-muted-foreground">
            {exported ? 'Export' : 'Build'} · {dateStr}
          </p>
        </div>
        {isLatest && <Badge variant="outline" className="text-[9px] shrink-0 border-primary/30 text-primary">Latest build</Badge>}
        <ChevronDown className={`w-3.5 h-3.5 text-muted-foreground shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <div className="px-3.5 pb-3.5 space-y-3">
          <Separator />
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">
              {exported ? 'Export details' : 'What changed'}
            </p>
            <p className="text-xs text-foreground leading-relaxed">{entry.description}</p>
          </div>
          {entry.conversationLog && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1">Conversation Summary</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{entry.conversationLog}</p>
            </div>
          )}
          {entry.continuationPrompt && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Continuation Prompt</p>
                <Button variant="ghost" size="sm" className="h-6 gap-1 text-[10px] px-2" onClick={copyPrompt}>
                  {copied ? <Check className="w-3 h-3 text-success" /> : <Copy className="w-3 h-3" />}
                  {copied ? 'Copied!' : 'Copy'}
                </Button>
              </div>
              <div className="bg-muted/50 border border-border rounded-md p-2.5 max-h-[200px] overflow-y-auto">
                <pre className="text-[11px] text-foreground whitespace-pre-wrap font-mono leading-relaxed">{entry.continuationPrompt}</pre>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
