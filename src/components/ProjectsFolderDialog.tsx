import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getKeepMode, setKeepMode, type KeepMode } from '@/platform/folderBackup';
import { chooseWorkspace, forgetWorkspace, fsSupported, getWorkspace, hasPermission, workspaceInfo, type WorkspaceInfo } from '@/platform/workspace';

export const OPEN_PROJECTS_FOLDER_EVENT = 'wxp:open-projects-folder';
export const openProjectsFolder = () => window.dispatchEvent(new Event(OPEN_PROJECTS_FOLDER_EVENT));

/** File ▸ "Projects folder…" — one folder on the PC; wXp keeps a sub-folder per project inside it. */
export default function ProjectsFolderDialog() {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<WorkspaceInfo>({ supported: true, ready: false });
  const [keep, setKeep] = useState<KeepMode>(getKeepMode());
  const refresh = () => workspaceInfo().then(setInfo);
  useEffect(() => {
    const h = () => { refresh(); setOpen(true); };
    window.addEventListener(OPEN_PROJECTS_FOLDER_EVENT, h);
    return () => window.removeEventListener(OPEN_PROJECTS_FOLDER_EVENT, h);
  }, []);
  const choose = async () => { await chooseWorkspace(); refresh(); };
  const allow = async () => { const h = await getWorkspace(); if (h) await hasPermission(h, true); refresh(); };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>wXp folder</DialogTitle>
          <DialogDescription>Pick ONE folder on this computer (for example Documents ▸ wXp). wXp creates everything inside it: your projects, backups, JSON exports and the quotes database.</DialogDescription>
        </DialogHeader>
        {!fsSupported() ? <p className="text-sm text-muted-foreground">This browser can't save into a folder. Use Chrome or Edge on the computer, or the wXp Windows app — finished PDFs will download instead.</p> : <>
          <div className="rounded-md border border-border p-3 text-sm">
            {info.name ? <><b>{info.name}</b>{info.path && <div className="text-xs text-muted-foreground break-all">{info.path}</div>} {info.missing ? <span className="text-warning">· not found</span> : info.ready ? <span className="text-success">· ready</span> : <span className="text-warning">· needs your OK each time you open wXp</span>}</> : 'No folder chosen yet.'}
          </div>
          {info.missing && <div className="rounded-md border border-warning/50 bg-warning/10 p-3 text-xs" data-tour="folder-missing">This folder can't be found. It was probably moved or renamed. Press <b>Pick it again</b> and choose it in its new place. Nothing in wXp is lost: your projects and prices are kept inside the app.</div>}
          <pre className="text-[11px] bg-muted rounded-md p-3 leading-5">{`${info.name || 'wXp'}
├─ Projects
│   └─ EXAMPLE PROJECT    (Project ▸ Create project folder)
│       ├─ project.wxp.json  the project record
│       ├─ sketchup   model + take-off file (wXp extension)
│       ├─ views      plan, elevations, perspectives
│       ├─ cad        DXF / DWG drawings
│       ├─ packages   client packs, quotes, variations
│       ├─ Drawings   original drawing PDFs
│       └─ Final      finished Final Package PDFs (+ Previous)
├─ Backups        latest backup + History (rotating)
├─ Exports        JSON exports
└─ Database       quotes, prices, materials, notes (always current)`}</pre>
          <div className="text-xs space-y-1.5"><div className="font-semibold">When a backup is made</div>
            {([['rotate', 'Keep the last 10 copies (recommended)'], ['overwrite', 'Overwrite one file each time']] as [KeepMode, string][]).map(([v, l]) => (
              <label key={v} className="flex items-center gap-2 cursor-pointer"><input type="radio" name="keep" checked={keep === v} onChange={() => { setKeep(v); setKeepMode(v); }} /> {l}</label>))}
            <p className="text-muted-foreground">Backups are compressed and skipped when nothing has changed.</p></div>
          <div className="flex gap-2 flex-wrap">
            <Button className="gap-1.5" onClick={choose} data-tour="folder-choose"><FolderOpen className="w-4 h-4" /> {info.missing ? 'Pick it again…' : info.name ? 'Change folder…' : 'Choose folder…'}</Button>
            {info.name && !info.ready && !info.missing && <Button variant="secondary" onClick={allow}>Allow access</Button>}
            {info.name && <Button variant="ghost" onClick={async () => { await forgetWorkspace(); refresh(); }}>Forget folder</Button>}
          </div>
        </>}
      </DialogContent>
    </Dialog>
  );
}
