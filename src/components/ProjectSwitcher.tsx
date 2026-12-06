import { useState, useMemo } from 'react';
import { FolderOpen, Plus, ChevronDown, Check, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { formatDistanceToNow } from 'date-fns';
import { SavedProject } from '../types';

interface Props {
  currentProjectName: string;
  projects: SavedProject[];
  onSwitch: (id: string) => void;
  onNew: () => void;
  onSave: () => void;
}

export default function ProjectSwitcher({ currentProjectName, projects, onSwitch, onNew, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    if (!search.trim()) return projects;
    const s = search.toLowerCase();
    return projects.filter(p => p.projectName.toLowerCase().includes(s));
  }, [projects, search]);

  const handleSwitch = (id: string) => {
    onSwitch(id);
    setOpen(false);
    setSearch('');
  };

  const displayName = currentProjectName || 'Untitled Project';
  const truncatedName = displayName.length > 20 ? displayName.slice(0, 18) + '…' : displayName;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-muted/50 transition-colors max-w-[150px] 2xl:max-w-[220px] min-w-0 group">
          <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="text-xs font-medium text-foreground truncate">{truncatedName}</span>
          <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0 group-hover:text-foreground transition-colors" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[300px] p-0">
        <div className="p-2 border-b border-border/60">
          <div className="flex items-center gap-1.5 bg-muted/50 rounded-md px-2 h-8">
            <Search className="w-3.5 h-3.5 text-muted-foreground" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              autoFocus
            />
          </div>
        </div>
        <div className="max-h-[260px] overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              {projects.length === 0 ? 'No saved projects yet.' : 'No matching projects.'}
            </p>
          ) : (
            filtered.map(p => {
              const isCurrent = p.projectName === currentProjectName ||
                p.projectName === `${currentProjectName} - Desktop` ||
                p.projectName === `${currentProjectName} - Mobile`;
              return (
                <button
                  key={p.id}
                  onClick={() => handleSwitch(p.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-md flex items-start gap-2 transition-colors ${
                    isCurrent ? 'bg-primary/10' : 'hover:bg-muted/50'
                  }`}
                >
                  <FolderOpen className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${isCurrent ? 'text-primary' : 'text-muted-foreground'}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-xs font-medium truncate ${isCurrent ? 'text-primary' : 'text-foreground'}`}>
                        {p.projectName}
                      </span>
                      {isCurrent && <Check className="w-3 h-3 text-primary shrink-0" />}
                    </div>
                    <span className="text-[10px] text-muted-foreground">
                      {(() => { try { return formatDistanceToNow(new Date(p.savedAt), { addSuffix: true }); } catch { return p.savedAt; } })()}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
        <div className="border-t border-border/60 p-1.5 flex gap-1.5">
          <Button variant="outline" size="sm" className="flex-1 text-[10px] h-7 gap-1" onClick={() => { onSave(); setOpen(false); }}>
            Save Current
          </Button>
          <Button variant="default" size="sm" className="flex-1 text-[10px] h-7 gap-1" onClick={() => { onNew(); setOpen(false); }}>
            <Plus className="w-3 h-3" /> New Project
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
