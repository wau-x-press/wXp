import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Printer } from 'lucide-react';
import { AppState, PrintSheet, TransmittalData } from '../types';

const PURPOSES: TransmittalData['purpose'][] = [
  'For Approval', 'For Construction', 'For Information', 'For Review', 'As Requested',
];

interface Props {
  state: AppState;
  onStateChange: (p: Partial<AppState>) => void;
  drawings: AppState['drawingRegister'];
  onClose: () => void;
  onPrintSheet: (s: PrintSheet) => void;
}

export default function TransmittalForm({ state, onStateChange, drawings, onClose, onPrintSheet }: Props) {
  const tx = state.transmittal;
  const update = (patch: Partial<TransmittalData>) => {
    onStateChange({ transmittal: { ...tx, ...patch } });
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Transmittal Form</span>
            <div className="flex gap-2">
              <Button size="sm" className="gap-1.5" onClick={() => { onClose(); onPrintSheet('transmittal'); }}>
                <Printer className="w-3.5 h-3.5" /> Preview & Print
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">To</label>
              <Input data-field="transmittal.to" value={tx.to} onChange={e => update({ to: e.target.value })} placeholder="Recipient name / company" className="h-8 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">From</label>
              <Input data-field="transmittal.from" value={tx.from} onChange={e => update({ from: e.target.value })} placeholder="Sender name / company" className="h-8 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Date</label>
              <Input type="date" value={tx.date} onChange={e => update({ date: e.target.value })} className="h-8 text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Project Reference</label>
              <Input value={tx.projectRef} onChange={e => update({ projectRef: e.target.value })} placeholder="e.g. PRJ-2024-001" className="h-8 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Purpose</label>
              <Select value={tx.purpose} onValueChange={v => update({ purpose: v as TransmittalData['purpose'] })}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PURPOSES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground">Notes / Instructions</label>
            <Textarea value={tx.notes} onChange={e => update({ notes: e.target.value })} placeholder="Additional notes or instructions..." rows={3} className="text-sm" />
          </div>

          {/* Preview of drawings table */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Drawings to be Transmitted ({drawings.length})</label>
            <div className="border border-border rounded overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted text-muted-foreground">
                    <th className="p-1.5 text-left font-medium w-10">#</th>
                    <th className="p-1.5 text-left font-medium w-16">Dwg No.</th>
                    <th className="p-1.5 text-left font-medium">Title</th>
                    <th className="p-1.5 text-left font-medium w-10">Rev</th>
                    <th className="p-1.5 text-left font-medium w-16">Size</th>
                    <th className="p-1.5 text-left font-medium w-24">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {drawings.map((d, i) => (
                    <tr key={d.id} className="border-t border-border/50">
                      <td className="p-1.5 text-muted-foreground">{i + 1}</td>
                      <td className="p-1.5 font-mono font-bold text-primary">{d.number}</td>
                      <td className="p-1.5">{d.title || 'Untitled'}</td>
                      <td className="p-1.5 font-mono">{d.revision}</td>
                      <td className="p-1.5">{d.paperSize || state.paperSize}</td>
                      <td className="p-1.5">{d.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
