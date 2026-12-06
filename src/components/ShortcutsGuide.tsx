import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Keyboard, Search } from 'lucide-react';
import { SHORTCUT_GROUPS, keyLabel, Shortcut } from '../shortcuts';

export function KeyCombo({ keys }: { keys: string[][] }) {
  return (
    <span className="flex flex-wrap items-center gap-1 justify-end">
      {keys.map((combo, i) => (
        <span key={i} className="flex items-center gap-0.5">
          {i > 0 && <span className="text-[10px] text-muted-foreground mx-0.5">or</span>}
          {combo.map((k, j) => (
            <kbd key={j} className="min-w-[22px] h-[22px] px-1.5 inline-flex items-center justify-center rounded-md border border-border border-b-2 bg-muted text-[10px] font-mono font-semibold text-foreground">
              {keyLabel(k)}
            </kbd>
          ))}
        </span>
      ))}
    </span>
  );
}

const matches = (s: Shortcut, q: string) =>
  s.desc.toLowerCase().includes(q) || s.keys.flat().map(keyLabel).join(' ').toLowerCase().includes(q);

export default function ShortcutsGuide({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const t = q.trim().toLowerCase();
    return SHORTCUT_GROUPS.map(g => ({ ...g, items: t ? g.items.filter(s => matches(s, t) || g.title.toLowerCase().includes(t)) : g.items }))
      .filter(g => g.items.length > 0);
  }, [q]);

  return (
    <Dialog open={open} onOpenChange={o => { onOpenChange(o); if (!o) setQ(''); }}>
      <DialogContent className="max-w-lg w-full h-[100dvh] sm:h-auto sm:max-h-[85vh] max-sm:rounded-none overflow-hidden flex flex-col p-0">
        <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border space-y-2">
          <DialogTitle className="text-sm font-semibold flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-primary" /> Keyboard Shortcuts
          </DialogTitle>
          <p className="text-xs text-muted-foreground">Every shortcut in wXp. Press <kbd className="font-mono text-[10px] px-1 rounded border border-border bg-muted">?</kbd> anywhere to open this.</p>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search shortcuts… (e.g. rate, undo, tab)" className="h-8 pl-8 text-xs" />
          </div>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {groups.map(g => (
            <section key={g.title} className="bg-card border border-border/50 rounded-xl shadow-sm overflow-hidden">
              <h4 className="px-4 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-primary">{g.title}</h4>
              <div className="divide-y divide-border/40">
                {g.items.map((s, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-2">
                    <span className="text-xs leading-relaxed">{s.desc}</span>
                    <KeyCombo keys={s.keys} />
                  </div>
                ))}
              </div>
            </section>
          ))}
          {groups.length === 0 && <p className="text-xs text-muted-foreground text-center py-8">No shortcuts match "{q}".</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
