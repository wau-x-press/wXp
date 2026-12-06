import { useState, useEffect } from 'react';
import { Camera, Trash2, RotateCcw, Loader2, Archive } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { getSnapshots, deleteSnapshot, snapshotsReady } from '../store';
import type { AutoSaveSnapshot } from '../types';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onRestore: (snapshotId: string) => void;
}

export default function SnapshotDialog({ open, onOpenChange, onRestore }: Props) {
  const [snapshots, setSnapshots] = useState<AutoSaveSnapshot[]>([]);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);

  useEffect(() => {
    if (open) snapshotsReady.then(() => setSnapshots(getSnapshots()));
  }, [open]);

  const handleDelete = (id: string) => {
    deleteSnapshot(id);
    setSnapshots(getSnapshots());
  };

  const handleRestore = (id: string) => {
    onRestore(id);
    onOpenChange(false);
  };

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      const day = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()];
      const mon = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
      const h = d.getHours() % 12 || 12;
      const m = String(d.getMinutes()).padStart(2, '0');
      const ampm = d.getHours() < 12 ? 'AM' : 'PM';
      return `${day} ${d.getDate()} ${mon}, ${h}:${m} ${ampm}`;
    } catch { return iso; }
  };

  const relative = (iso: string) => {
    try {
      const diff = Date.now() - new Date(iso).getTime();
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return 'just now';
      if (mins < 60) return `${mins}m ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs}h ago`;
      return `${Math.floor(hrs / 24)}d ago`;
    } catch { return ''; }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-hidden flex flex-col p-0">
          <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-border">
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <Camera className="w-4 h-4 text-primary" />
              Snapshots
              <Badge variant="secondary" className="text-[10px] ml-auto">{snapshots.length} / 10</Badge>
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Named restore points. Max 10 — oldest are removed when full.
            </p>
          </DialogHeader>

          <div className="flex-1 overflow-auto px-4 py-3">
            {snapshots.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-14 text-muted-foreground">
                <div className="w-12 h-12 rounded-xl bg-muted/60 flex items-center justify-center mb-3">
                  <Archive className="w-6 h-6 opacity-40" />
                </div>
                <p className="text-sm font-medium text-foreground/80 mb-1">No snapshots yet</p>
                <p className="text-xs text-center leading-relaxed">Tap the <Camera className="w-3 h-3 inline" /> button to save a restore point.</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {snapshots.map((snap, i) => (
                  <div key={snap.id} className={`flex items-center gap-3 p-2.5 rounded-lg border transition-colors ${i === 0 ? 'border-primary/30 bg-primary/5' : 'border-border hover:bg-accent/50'}`}>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{snap.name}</span>
                        {i === 0 && <span className="text-[9px] text-primary font-semibold uppercase tracking-wide bg-primary/10 px-1.5 py-0.5 rounded shrink-0">Latest</span>}
                      </div>
                      <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                        {snap.projectName} · {formatDate(snap.timestamp)}
                        <span className="opacity-70"> ({relative(snap.timestamp)})</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button variant="outline" size="sm" className="text-xs h-7 px-2.5 gap-1" onClick={() => setConfirmRestore(snap.id)}>
                        <RotateCcw className="w-3 h-3" /> Restore
                      </Button>
                      <Button variant="ghost" size="icon" aria-label="Delete snapshot" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(snap.id)}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmRestore} onOpenChange={(v) => { if (!v) setConfirmRestore(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore this snapshot?</AlertDialogTitle>
            <AlertDialogDescription>
              This will replace your current working session with the snapshot's data. Your current state will be lost unless you save it first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (confirmRestore) handleRestore(confirmRestore); setConfirmRestore(null); }}>
              Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
