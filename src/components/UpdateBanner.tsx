import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { applyUpdate, useDesktopUpdate, useUpdateAvailable } from '@/platform/updates';
import { getDesktop } from '@/platform/electron';
import { flushNow } from '@/platform/kv';

/** Slim bar at the very top: a newer wXp has been downloaded and is waiting. Your work is saved first. */
export default function UpdateBanner() {
  const available = useUpdateAvailable();
  const [hidden, setHidden] = useState(false);
  const desk = useDesktopUpdate();
  if (desk && ['downloading', 'ready', 'manual'].includes(desk.state) && !hidden) {
    const ready = desk.state === 'ready', manual = desk.state === 'manual';
    return (
      <div role="status" className="fixed top-0 inset-x-0 z-[200] flex items-center justify-center gap-3 bg-primary text-primary-foreground px-3 py-1.5 text-xs shadow-lg">
        <RefreshCw className={`w-3.5 h-3.5 ${desk.state === 'downloading' ? 'animate-spin' : ''}`} />
        <span className="font-medium">{ready ? `wXp ${desk.version} is ready to install.` : manual ? `wXp ${desk.version} is available.` : `Downloading wXp ${desk.version}… ${desk.percent ?? 0}%`}</span>
        {(ready || manual) && <Button size="sm" variant="secondary" className="h-6 px-2 text-xs" onClick={async () => { await flushNow(); getDesktop()?.updater.install(); }}>{ready ? 'Restart and update' : 'Download'}</Button>}
        <button aria-label="Later" className="opacity-80 hover:opacity-100" onClick={() => setHidden(true)}><X className="w-3.5 h-3.5" /></button>
      </div>
    );
  }
  if (!available || hidden) return null;
  return (
    <div role="status" className="fixed top-0 inset-x-0 z-[200] flex items-center justify-center gap-3 bg-primary text-primary-foreground px-3 py-1.5 text-xs shadow-lg">
      <RefreshCw className="w-3.5 h-3.5" />
      <span className="font-medium">A new version of wXp is ready.</span>
      <Button size="sm" variant="secondary" className="h-6 px-2 text-xs" onClick={async () => { await flushNow(); applyUpdate(); }}>Update now</Button>
      <button aria-label="Later" className="opacity-80 hover:opacity-100" onClick={() => setHidden(true)}><X className="w-3.5 h-3.5" /></button>
    </div>
  );
}
