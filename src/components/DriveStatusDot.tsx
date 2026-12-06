import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { checkDriveOnce, getDriveState, subscribeDriveState, DriveState } from '../lib/driveGuard';

/** The dot / "Check wXp folder": asks for access if needed, opens the folder chooser if none is linked, then reports. */
export async function testDriveConnection() {
  const { ensureAccess } = await import('@/platform/workspace');
  const access = await ensureAccess();
  if (access === 'none') { toast.info('No wXp folder linked yet — choose one.'); (await import('./ProjectsFolderDialog')).openProjectsFolder(); await checkDriveOnce(); return; }
  const r = await checkDriveOnce();
  if (r.connected) {
    const b = r.latestBackup;
    toast.success(`wXp folder ready${r.email ? `: ${r.email}` : ''}`, { description: b ? `Latest backup: ${new Date(b.modifiedTime).toLocaleString()}` : 'No backup made yet — use Backup ▸ Backup to wXp folder.', duration: 8000 });
  } else toast.error("The wXp folder isn't available", { description: access === 'denied' ? 'Access was not allowed. Click the dot again and choose Allow.' : (r.error || '').slice(0, 200) });
}

const LABEL: Record<DriveState, string> = {
  connected: 'wXp folder ready',
  checking: 'Checking the wXp folder…',
  connecting: 'Connecting to the wXp folder…',
  disconnected: 'wXp folder not linked or needs access — click',
};

/** Small green/amber/red dot showing Drive status. App.tsx warms Drive up on load; this re-checks every 5 minutes. */
export default function DriveStatusDot({ poll = true }: { poll?: boolean }) {
  const [{ state, email }, setS] = useState(getDriveState());
  useEffect(() => {
    const unsub = subscribeDriveState(() => setS(getDriveState()));
    if (!poll) return unsub;
    const t = setInterval(() => checkDriveOnce(), 5 * 60 * 1000);
    return () => { unsub(); clearInterval(t); };
  }, [poll]);

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button onClick={testDriveConnection} aria-label={LABEL[state]}
            className="h-8 w-8 flex items-center justify-center rounded-md hover:bg-muted shrink-0">
            <span className={cn('h-2.5 w-2.5 rounded-full ring-2 ring-background',
              state === 'connected' && 'bg-success',
              (state === 'checking' || state === 'connecting') && 'bg-warning animate-pulse',
              state === 'disconnected' && 'bg-destructive')} />
          </button>
        </TooltipTrigger>
        <TooltipContent className="text-xs">
          {LABEL[state]}{state === 'connected' && email ? ` · ${email}` : ''} 
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
