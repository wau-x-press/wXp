/** v6.4: choose which folder in wXp ▸ Projects belongs to this project, when the names differ. */
import { useEffect, useState } from 'react';
import { listProjectFolders, projectFolderName, safeFolderName } from '@/platform/workspace';
import { setJobFolder } from '@/business/store';

export default function JobFolderPicker({ projectName, onPicked }: { projectName: string; onPicked?: () => void }) {
  const [folders, setFolders] = useState<string[]>([]);
  const [current, setCurrent] = useState(() => projectFolderName(projectName));
  useEffect(() => { let live = true; setCurrent(projectFolderName(projectName)); listProjectFolders().then(f => live && setFolders(f)).catch(() => {}); return () => { live = false; }; }, [projectName]);
  const own = safeFolderName(projectName);
  const options = [...new Set([own, current, ...folders])];
  return (
    <label className="flex flex-col gap-1 text-xs min-w-0" data-tour="job-folder">
      <span className="text-muted-foreground">Job folder (in wXp ▸ Projects)</span>
      <select className="h-8 w-full rounded-md border border-border bg-background px-2 text-sm" value={current} aria-label="Job folder"
        onChange={e => { const v = e.target.value; setJobFolder(projectName, v === own ? '' : v); setCurrent(v); onPicked?.(); }}>
        {options.map(o => <option key={o} value={o}>{o}{o === own ? ' (same as the project)' : ''}</option>)}
      </select>
    </label>
  );
}
