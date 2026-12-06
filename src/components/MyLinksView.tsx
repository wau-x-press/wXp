import { useMemo, useState } from 'react';
import { Search, Pencil, Trash2, Check, X, Star } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { CURRENCY_FORMAT } from '../types';
import { useConfirmedLinks, updateConfirmedLink, deleteConfirmedLink, getMyLinksSettings, setMyLinksSettings, type ConfirmedLink } from '../myLinks';

export default function MyLinksView() {
  const links = useConfirmedLinks();
  const [q, setQ] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [settings, setSettings] = useState(getMyLinksSettings);

  const filtered = useMemo(() => {
    const t = q.toLowerCase().trim();
    const list = [...links].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    if (!t) return list;
    return list.filter(l => [l.description, ...(l.aliases || []), l.size, l.source, l.supplier, l.unit].join(' ').toLowerCase().includes(t));
  }, [links, q]);

  const updateSettings = (s: typeof settings) => { setSettings(s); setMyLinksSettings(s); };
  const toDelete = links.find(l => l.id === deleteId);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="p-3 space-y-2 border-b border-border shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search my links…" className="pl-8 h-8 text-xs" />
        </div>
        <label className="flex items-center justify-between gap-2 text-xs">
          <span>Use My Links as source of truth <span className="text-muted-foreground">(offer the confirmed rate when description + size match)</span></span>
          <Switch checked={settings.sourceOfTruth} onCheckedChange={v => updateSettings({ ...settings, sourceOfTruth: v })} />
        </label>
        {settings.sourceOfTruth && (
          <label className="flex items-center justify-between gap-2 text-xs pl-3">
            <span>Apply automatically without asking</span>
            <Switch checked={settings.autoConfirm} onCheckedChange={v => updateSettings({ ...settings, autoConfirm: v })} />
          </label>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {links.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <Star className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm font-medium text-foreground">No confirmed links yet</p>
            <p className="text-xs mt-1">Link a BOQ row to a rate and press <b>Done</b> — it will be saved here.</p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="p-6 text-center text-xs text-muted-foreground">No links match “{q}”.</p>
        ) : filtered.map(l => editId === l.id
          ? <EditRow key={l.id} link={l} onClose={() => setEditId(null)} />
          : (
            <div key={l.id} data-record-id={l.id} className="px-3 py-2 border-b border-border/50 flex items-start gap-2 hover:bg-muted/30">
              <div className="flex-1 min-w-0">
                <AliasEditor link={l} />
                <p className="text-[11px] text-muted-foreground break-words">{l.source}{l.unit ? ` · ${l.unit}` : ''}{l.supplier ? ` · ${l.supplier}` : ''}</p>
              </div>
              <span className="text-xs font-mono font-bold text-primary tabular-nums shrink-0">{CURRENCY_FORMAT(l.rate)}</span>
              <button onClick={() => setEditId(l.id)} className="p-1 text-muted-foreground hover:text-foreground" aria-label="Edit link"><Pencil className="w-3.5 h-3.5" /></button>
              <button onClick={() => setDeleteId(l.id)} className="p-1 text-muted-foreground hover:text-destructive" aria-label="Delete link"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
      </div>

      <AlertDialog open={!!deleteId} onOpenChange={o => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this link?</AlertDialogTitle>
            <AlertDialogDescription>{toDelete ? `${toDelete.description} – ${toDelete.size} → ${CURRENCY_FORMAT(toDelete.rate)}` : ''}. BOQ rates already set won't change.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteId) deleteConfirmedLink(deleteId); setDeleteId(null); toast.success('Link deleted'); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function EditRow({ link, onClose }: { link: ConfirmedLink; onClose: () => void }) {
  const [d, setD] = useState({ description: link.description, size: link.size, unit: link.unit, rate: String(link.rate), supplier: link.supplier || '' });
  const rate = parseFloat(d.rate);
  const valid = d.description.trim() && !isNaN(rate) && rate >= 0;
  const save = () => {
    if (!valid) return;
    updateConfirmedLink(link.id, { ...d, rate, supplier: d.supplier || undefined });
    toast.success('Link updated');
    onClose();
  };
  return (
    <div className="px-3 py-2 border-b border-border/50 bg-muted/30 grid grid-cols-2 gap-1.5">
      <Input className="h-7 text-xs col-span-2" value={d.description} onChange={e => setD({ ...d, description: e.target.value })} placeholder="Description" />
      <Input className="h-7 text-xs" value={d.size} onChange={e => setD({ ...d, size: e.target.value })} placeholder="Size" />
      <Input className="h-7 text-xs" value={d.unit} onChange={e => setD({ ...d, unit: e.target.value })} placeholder="Unit" />
      <Input className="h-7 text-xs" type="number" step="0.01" value={d.rate} onChange={e => setD({ ...d, rate: e.target.value })} placeholder="Rate" />
      <Input className="h-7 text-xs" value={d.supplier} onChange={e => setD({ ...d, supplier: e.target.value })} placeholder="Supplier" />
      <div className="col-span-2 flex justify-end gap-1.5">
        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={onClose}><X className="w-3 h-3 mr-1" />Cancel</Button>
        <Button size="sm" className="h-7 text-xs" disabled={!valid} onClick={save}><Check className="w-3 h-3 mr-1" />Save</Button>
      </div>
    </div>
  );
}

/** Tap the description to save another name (alias) for this link */
function AliasEditor({ link }: { link: ConfirmedLink }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(link.description);
  const aliases = link.aliases || [];
  const t = text.trim();
  const exists = [link.description, ...aliases].some(a => a.toLowerCase() === t.toLowerCase());
  const save = () => {
    if (!t || exists) return;
    updateConfirmedLink(link.id, { aliases: [...aliases, t] });
    toast.success(`Alias "${t}" saved`);
    setEditing(false);
  };
  const remove = (a: string) => updateConfirmedLink(link.id, { aliases: aliases.filter(x => x !== a) });

  return (
    <div className="space-y-1">
      {editing ? (
        <div className="flex items-center gap-1">
          <Input autoFocus className="h-7 text-xs" value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setEditing(false); }}
            onFocus={e => e.currentTarget.select()} aria-label="Alias" />
          <Button size="sm" className="h-7 px-2 text-xs" disabled={!t || exists} onClick={save}>Save</Button>
          <button onClick={() => setEditing(false)} className="p-1 text-muted-foreground hover:text-foreground" aria-label="Cancel"><X className="w-3.5 h-3.5" /></button>
        </div>
      ) : (
        <button onClick={() => { setText(link.description); setEditing(true); }} title="Tap to add an alias"
          className="text-left text-xs font-semibold text-foreground hover:text-primary truncate max-w-full block">
          {link.description}{link.size ? ` – ${link.size}` : ''}
        </button>
      )}
      {editing && exists && t && <p className="text-[10px] text-muted-foreground">Change the text to save it as a new alias.</p>}
      {aliases.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {aliases.map(a => (
            <span key={a} className="inline-flex items-center gap-1 rounded bg-primary/10 text-primary text-[10px] px-1.5 py-0.5">
              {a}
              <button onClick={() => remove(a)} aria-label={`Remove alias ${a}`} className="hover:text-destructive"><X className="w-2.5 h-2.5" /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
