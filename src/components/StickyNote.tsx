import { useState } from 'react';
import { StickyNote as StickyIcon, Check } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import type { EstimateItem } from '../types';

/** v3.57 — per-row sticky note: hover to read, click to write / clear */
export default function StickyNote({ note, onChange, size = 'sm' }: {
  note: EstimateItem['stickyNote'];
  onChange: (n: EstimateItem['stickyNote'] | undefined) => void;
  size?: 'sm' | 'xs';
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const has = !!note?.text;
  const icon = size === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3';

  const save = () => {
    const t = draft.trim();
    onChange(t ? { text: t, at: new Date().toISOString() } : undefined);
    setOpen(false);
  };

  const trigger = (
    <button type="button" data-tour="sticky-note"
      onClick={e => { e.stopPropagation(); setDraft(note?.text || ''); setOpen(true); }}
      className={`flex items-center justify-center rounded-sm transition-colors ${size === 'xs' ? 'p-0.5' : 'min-w-[22px] min-h-[22px]'} ${has ? 'sticky-note-on' : 'text-muted-foreground/40 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 hover:text-foreground'}`}
      aria-label={has ? 'Sticky note — click to edit' : 'Add sticky note'}>
      <StickyIcon className={icon} />
    </button>
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {has && !open ? (
        <HoverCard openDelay={120} closeDelay={80}>
          <HoverCardTrigger asChild><PopoverTrigger asChild>{trigger}</PopoverTrigger></HoverCardTrigger>
          <HoverCardContent side="right" align="start" className="sticky-note-card w-64 p-3">
            <p className="text-sm whitespace-pre-wrap leading-snug">{note!.text}</p>
            <p className="text-[10px] mt-2 opacity-70">{formatDistanceToNow(new Date(note!.at), { addSuffix: true })} · click to edit or clear</p>
          </HoverCardContent>
        </HoverCard>
      ) : (
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      )}
      <PopoverContent side="right" align="start" className="w-72 p-3 space-y-2" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-1.5 text-xs font-semibold"><StickyIcon className="w-3.5 h-3.5 text-warning" /> Sticky note</div>
        <Textarea autoFocus value={draft} onChange={e => setDraft(e.target.value)} rows={3}
          placeholder="e.g. Check size with site, ask supplier for price"
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); } if (e.key === 'Escape') setOpen(false); }}
          className="text-sm" />
        <div className="flex items-center gap-2">
          {has && (
            <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => { onChange(undefined); setOpen(false); }}>
              <Check className="w-3.5 h-3.5" /> Done — clear note
            </Button>
          )}
          <div className="flex-1" />
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpen(false)}>Cancel</Button>
          <Button size="sm" className="h-7 text-xs" onClick={save}>Save</Button>
        </div>
        <p className="text-[10px] text-muted-foreground">Ctrl+Enter saves. Saving an empty note clears it.</p>
      </PopoverContent>
    </Popover>
  );
}
