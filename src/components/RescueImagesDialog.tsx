import { useEffect, useState } from 'react';
import { ImageDown } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { rescueRemoteImages, rescueFromFiles, scanRemoteImages, type RescueResult } from '@/platform/rescueImages';

export const OPEN_RESCUE_IMAGES_EVENT = 'wxp:open-rescue-images';
export const openRescueImages = () => window.dispatchEvent(new Event(OPEN_RESCUE_IMAGES_EVENT));

/** "Fix old Zite pictures" — v6.0.1: no longer in the File menu; offered only from the Overview's
 * What's left list while saved data still points at Zite. See platform/rescueImages.ts. */
export const RESCUE_DONE_EVENT = 'wxp:rescue-done';

export default function RescueImagesDialog() {
  const [open, setOpen] = useState(false);
  const setOpenAndTell = (v: boolean) => { setOpen(v); if (!v) window.dispatchEvent(new Event(RESCUE_DONE_EVENT)); };
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<RescueResult | null>(null);
  const [manualMsg, setManualMsg] = useState('');

  useEffect(() => {
    const h = () => { setResult(null); setManualMsg(''); setProgress({ done: 0, total: 0 }); setCount(scanRemoteImages().length); setOpen(true); };
    window.addEventListener(OPEN_RESCUE_IMAGES_EVENT, h);
    return () => window.removeEventListener(OPEN_RESCUE_IMAGES_EVENT, h);
  }, []);

  const run = async () => {
    setBusy(true);
    try { setResult(await rescueRemoteImages((done, total) => setProgress({ done, total }))); }
    finally { setBusy(false); }
  };

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const r = await rescueFromFiles([...list]);
    const left = scanRemoteImages();
    setManualMsg(`${r.matched} picture${r.matched === 1 ? '' : 's'} matched and saved${r.unmatched.length ? `; no match for: ${r.unmatched.join(', ')}` : ''}.`);
    setResult(prev => prev ? { ...prev, saved: prev.saved + r.matched, failed: prev.failed.filter(f => left.includes(f.url)) } : prev);
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!busy) setOpenAndTell(o); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ImageDown className="w-4 h-4" /> Save Zite images into wXp</DialogTitle>
          <DialogDescription>
            Signatures, cover photos, sketches and thumbnails from the old Zite app are still stored on Zite's servers. This copies them onto this device so they keep working after Zite is gone.
          </DialogDescription>
        </DialogHeader>
        {!result && (
          <div className="space-y-3 text-sm">
            <p>{count === 0 ? 'No Zite image links found — nothing to do.' : `${count} image link${count === 1 ? '' : 's'} found.`}</p>
            {busy && <div className="space-y-1"><Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} /><p className="text-xs text-muted-foreground">{progress.done} of {progress.total}</p></div>}
            <Button onClick={run} disabled={busy || count === 0} className="w-full">{busy ? 'Copying…' : 'Copy images to this device'}</Button>
          </div>
        )}
        {result && (
          <div className="space-y-3 text-sm">
            <p><b>{result.saved}</b> image{result.saved === 1 ? '' : 's'} saved to this device{result.failed.length ? `, ${result.failed.length} could not be fetched.` : '.'}</p>
            {result.failed.length > 0 && (
              <details className="rounded border border-border p-2 text-xs">
                <summary className="cursor-pointer">Which ones failed</summary>
                <ul className="mt-2 max-h-40 overflow-auto space-y-1 break-all">{result.failed.map(f => <li key={f.url}>{f.reason} — {f.url.split('/').pop()}</li>)}</ul>
                <p className="mt-2 text-muted-foreground">Failed links are left as they were. Zite's server may refuse downloads from other sites, so save them by hand:</p>
                <ol className="mt-1 list-decimal pl-4 space-y-1 text-muted-foreground">
                  <li>Click each link below (opens in a new tab), right-click the picture ▸ <b>Save image as…</b>, keep the name.</li>
                  <li>Then press <b>Add the saved pictures</b> and select them all.</li>
                </ol>
                <ul className="mt-2 max-h-32 overflow-auto space-y-1 break-all">{result.failed.map(f => <li key={'l' + f.url}><a className="text-primary underline" href={f.url} target="_blank" rel="noreferrer">{f.url.split('/').pop()}</a></li>)}</ul>
                <label className="mt-2 inline-flex cursor-pointer items-center rounded border border-border px-2 py-1 text-foreground hover:bg-muted">
                  Add the saved pictures…
                  <input type="file" accept="image/*" multiple className="hidden" onChange={e => { void addFiles(e.target.files); e.target.value = ''; }} />
                </label>
              </details>
            )}
            {manualMsg && <p className="text-xs">{manualMsg}</p>}
            <Button className="w-full" onClick={() => location.reload()}>Reload wXp</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
