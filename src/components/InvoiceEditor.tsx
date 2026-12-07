import { useState } from 'react';
import { Plus, Trash2, PenTool, Pencil, GripVertical, ChevronUp, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AppState, InvoiceData, InvoiceExtraCharge, InvoiceLineItem, PaymentReceived, CURRENCY_FORMAT } from '../types';
import { getInvoiceBase } from '../engine';
import { EditableCell, EditableNumber } from './EditableCell';
import SignaturePad from './SignaturePad';
import MobileEditDialog from './MobileEditDialog';
import { useRevealField, useFocusRecord } from '../lib/focusRecord';
import { getPackageSettings, applyEstimateSource } from '../lib/finalPackage';
import { overviewSourceLabel } from '../lib/finalList';

interface Props {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
}

export default function InvoiceEditor({ state, onChange }: Props) {
  const inv = state.invoice;
  // Use the same estimate the Final Package prints from (e.g. Final List best price), not always Base
  const pkgSource = getPackageSettings(state).source;
  const base = getInvoiceBase(applyEstimateSource(state, pkgSource));
  const baseSourceLabel = overviewSourceLabel(state, pkgSource);
  const isMobile = state.viewMode === 'mobile';
  const [editSection, setEditSection] = useState<string | null>(null);
  // Pre-flight "Go to": on mobile, open the dialog that holds the field / line
  useRevealField(f => {
    if (!isMobile || !f.startsWith('invoice.')) return;
    const k = f.slice(8);
    setEditSection(k.startsWith('company') ? 'branding' : k === 'invoiceNo' || k === 'invoiceDate' ? 'info' : k === 'signature' ? 'signature' : k === 'lines' ? 'lines' : null);
  });
  useFocusRecord(['invoice'], () => { if (isMobile) setEditSection('lines'); });

  const setInv = (p: Partial<InvoiceData>) => onChange({ invoice: { ...inv, ...p } });

  const updateLine = (id: string, u: Partial<InvoiceLineItem>) => {
    const lineItems = inv.lineItems.map(li => {
      if (li.id !== id) return li;
      const updated = { ...li, ...u };
      updated.amount = (updated.percentage / 100) * base;
      return updated;
    });
    setInv({ lineItems });
  };

  const addLine = () => {
    setInv({ lineItems: [...inv.lineItems, { id: `invl_${Date.now()}`, description: 'New Item', percentage: 1.0, amount: base * 0.01 }] });
  };

  const [dragId, setDragId] = useState<string | null>(null);
  const moveLine = (from: string, to: string) => {
    if (from === to) return;
    const list = [...inv.lineItems];
    const a = list.findIndex(l => l.id === from), b = list.findIndex(l => l.id === to);
    if (a < 0 || b < 0) return;
    const [m] = list.splice(a, 1); list.splice(b, 0, m);
    setInv({ lineItems: list });
  };
  const nudgeLine = (id: string, dir: -1 | 1) => {
    const i = inv.lineItems.findIndex(l => l.id === id); const t = inv.lineItems[i + dir];
    if (t) moveLine(id, t.id);
  };
  const removeLine = (id: string) => setInv({ lineItems: inv.lineItems.filter(li => li.id !== id) });

  const extras = inv.extraCharges || [];
  const billedExtra = extras.filter(c => c.billNow).reduce((s, c) => s + (c.amount || 0), 0);
  const subtotal = inv.lineItems.reduce((s, li) => s + Math.round((li.percentage / 100) * base * 100) / 100, 0) + billedExtra;
  const setExtras = (list: InvoiceExtraCharge[]) => setInv({ extraCharges: list });
  const updateExtra = (id: string, u: Partial<InvoiceExtraCharge>) => setExtras(extras.map(c => c.id === id ? { ...c, ...u } : c));
  const addExtra = (billNow: boolean) => setExtras([...extras, { id: `ext_${Date.now()}`, description: billNow ? 'Additional site visit' : 'Construction stage consultation', amount: 0, billNow, note: billNow ? '' : 'To be billed upon milestone' }]);
  const totalPercent = inv.lineItems.reduce((s, li) => s + li.percentage, 0);
  const gstAmount = 0; // not GST-registered: never charge GST
  const totalDue = subtotal + gstAmount;
  const totalPayments = (inv.paymentsReceived || []).reduce((s, p) => s + Math.abs(p.amount || 0), 0);
  const balanceOwing = totalDue - totalPayments;

  const addPayment = () => {
    setInv({ paymentsReceived: [...(inv.paymentsReceived || []), { id: `pay_${Date.now()}`, description: 'Payment received', amount: 0, date: new Date().toISOString().slice(0, 10) }] });
  };
  const updatePayment = (id: string, u: Partial<PaymentReceived>) => {
    setInv({ paymentsReceived: (inv.paymentsReceived || []).map(p => p.id === id ? { ...p, ...u } : p) });
  };
  const removePayment = (id: string) => {
    setInv({ paymentsReceived: (inv.paymentsReceived || []).filter(p => p.id !== id) });
  };

  if (isMobile) {
    const subtotalM = subtotal;
    const gstM = 0;
    const totalDueM = subtotalM + gstM;
    const totalPaymentsM = (inv.paymentsReceived || []).reduce((s, p) => s + Math.abs(p.amount || 0), 0);

    return (
      <div className="flex-1 overflow-auto p-3 space-y-2">
        {/* Grand total */}
        <div className="bg-primary/10 rounded-xl p-4 text-center">
          <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Total Due</div>
          <div className="text-2xl font-bold text-primary font-mono">{CURRENCY_FORMAT(totalDueM)}</div>
          {inv.showPayments && totalPaymentsM > 0 && (
            <div className="text-xs text-muted-foreground mt-1">Balance: <span className="font-mono font-bold text-foreground">{CURRENCY_FORMAT(totalDueM - totalPaymentsM)}</span></div>
          )}
        </div>

        {/* Company branding card */}
        <MobileCard tour="invoice-branding" title="Company Branding" onEdit={() => setEditSection('branding')}>
          <div className="text-xs text-foreground">{inv.companyName || '—'}</div>
          <div className="text-[10px] text-muted-foreground">{inv.companyEmail || ''} · {inv.companyPhone || ''}</div>
        </MobileCard>

        {/* Invoice info card */}
        <MobileCard tour="invoice-base" title="Invoice Info" onEdit={() => setEditSection('info')}>
          <div className="flex gap-3 text-[10px]">
            <span>No: <span className="text-foreground font-mono">{inv.invoiceNo || '—'}</span></span>
            <span>Date: <span className="text-foreground">{inv.invoiceDate || '—'}</span></span>
            <span>Base: <span className="text-primary font-mono">{CURRENCY_FORMAT(base)}</span></span>
          </div>
        </MobileCard>

        {/* Line Items card */}
        <MobileCard tour="invoice-lines" title={`Line Items (${inv.lineItems.length})`} onEdit={() => setEditSection('lines')}>
          {inv.lineItems.slice(0, 4).map(li => (
            <div key={li.id} className="flex items-center justify-between text-[10px] py-0.5">
              <span className="truncate flex-1 min-w-0">{li.description}</span>
              <span className="font-mono text-foreground ml-2">{li.percentage}%</span>
              <span className="font-mono text-primary ml-2 w-16 text-right">{CURRENCY_FORMAT((li.percentage / 100) * base)}</span>
            </div>
          ))}
          {inv.lineItems.length > 4 && <div className="text-[10px] text-muted-foreground">+{inv.lineItems.length - 4} more</div>}
        </MobileCard>

        {/* Payment details card */}
        <MobileCard tour="invoice-bank" title="Payment Details" onEdit={() => setEditSection('payment')}>
          <div className="text-[10px] text-muted-foreground">
            {inv.bankName || '—'} · {inv.accountName || '—'} · {inv.accountNumber || '—'}
          </div>
        </MobileCard>

        {/* Signature card */}
        <MobileCard tour="invoice-signature" title="Signature" onEdit={() => setEditSection('signature')}>
          <div className="text-[10px] text-muted-foreground">
            {inv.useDigitalSignature ? (inv.signature ? '✓ Signed' : 'Not signed yet') : 'Manual signature'}
          </div>
        </MobileCard>

        {/* Edit dialogs */}
        <MobileEditDialog open={editSection === 'branding'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Company Branding">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Use wXp Default</span>
              <Switch checked={inv.useDefaultBranding} onCheckedChange={v => setInv({ useDefaultBranding: v, companyName: v ? 'wXp' : '' })} />
            </div>
            {[{ k: 'companyName', l: 'Company Name' }, { k: 'companyEmail', l: 'Email' }, { k: 'companyAddress', l: 'Address' }, { k: 'companyPhone', l: 'Phone' }].map(f => (
              <div key={f.k}>
                <Label className="text-xs text-muted-foreground">{f.l}</Label>
                <Input data-field={`invoice.${f.k}`} value={(inv as any)[f.k]} onChange={e => setInv({ [f.k]: e.target.value } as any)} className="h-10 text-sm bg-muted mt-1" disabled={inv.useDefaultBranding} />
              </div>
            ))}
          </div>
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'info'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Invoice Info">
          <div className="space-y-3">
            <div><Label className="text-xs text-muted-foreground">Invoice No</Label><Input data-field="invoice.invoiceNo" value={inv.invoiceNo} onChange={e => setInv({ invoiceNo: e.target.value })} className="h-10 text-sm bg-muted mt-1" /></div>
            <div><Label className="text-xs text-muted-foreground">Invoice Date</Label><Input data-field="invoice.invoiceDate" type="date" value={inv.invoiceDate} onChange={e => setInv({ invoiceDate: e.target.value })} className="h-10 text-sm bg-muted mt-1" /></div>
            <div className="flex gap-2">
              <Button size="sm" variant={inv.percentageBase === 'project' ? 'default' : 'secondary'} className="flex-1 text-xs" onClick={() => setInv({ percentageBase: 'project' })}>Project Cost</Button>
              <Button size="sm" variant={inv.percentageBase === 'materials' ? 'default' : 'secondary'} className="flex-1 text-xs" onClick={() => setInv({ percentageBase: 'materials' })}>Materials Only</Button>
            </div>
            <p className="text-xs text-muted-foreground">Not registered for GST, so no GST is charged.</p>
          </div>
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'lines'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Line Items">
          <div className="space-y-2">
            {inv.lineItems.map((li, idx) => (
              <div key={li.id} data-record-id={li.id} className="bg-muted/30 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex flex-col">
                    <Button variant="ghost" size="icon" className="h-5 w-6" disabled={idx === 0} onClick={() => nudgeLine(li.id, -1)} aria-label="Move up"><ChevronUp className="w-4 h-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-5 w-6" disabled={idx === inv.lineItems.length - 1} onClick={() => nudgeLine(li.id, 1)} aria-label="Move down"><ChevronDown className="w-4 h-4" /></Button>
                  </div>
                  <input value={li.description} onChange={e => updateLine(li.id, { description: e.target.value })} className="flex-1 h-9 px-3 text-sm bg-muted rounded-md border border-border" />
                  <button onClick={() => removeLine(li.id)} className="text-destructive" aria-label="Delete line item"><Trash2 className="w-4 h-4" /></button>
                </div>
                <div className="flex items-center gap-2">
                  <input type="number" value={li.percentage} onChange={e => updateLine(li.id, { percentage: parseFloat(e.target.value) || 0 })} className="w-20 h-9 px-3 text-sm bg-muted rounded-md border border-border font-mono text-right" />
                  <span className="text-xs text-muted-foreground">%</span>
                  <div className="flex-1" />
                  <span className="text-sm font-mono text-primary font-bold">{CURRENCY_FORMAT((li.percentage / 100) * base)}</span>
                </div>
              </div>
            ))}
            <Button size="sm" variant="outline" className="text-xs h-9 gap-1 w-full" onClick={addLine}><Plus className="w-3 h-3" /> Add Line</Button>
          </div>
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'payment'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Payment Details">
          <div className="space-y-3">
            {[{ k: 'bankName', l: 'Bank Name' }, { k: 'bankBranch', l: 'Branch' }, { k: 'accountName', l: 'Account Name' }, { k: 'accountNumber', l: 'Account Number' }].map(f => (
              <div key={f.k}>
                <Label className="text-xs text-muted-foreground">{f.l}</Label>
                <Input value={(inv as any)[f.k]} onChange={e => setInv({ [f.k]: e.target.value } as any)} className="h-10 text-sm bg-muted mt-1" />
              </div>
            ))}
            <div>
              <Label className="text-xs text-muted-foreground">Notes / Payment Terms</Label>
              <Textarea value={inv.notes} onChange={e => setInv({ notes: e.target.value })} className="text-sm bg-muted min-h-[60px] mt-1" rows={3} />
            </div>
          </div>
        </MobileEditDialog>

        <MobileEditDialog open={editSection === 'signature'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Signature">
          <div className="space-y-3" data-field="invoice.signature">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Use Digital Signature</Label>
              <Switch checked={inv.useDigitalSignature} onCheckedChange={v => setInv({ useDigitalSignature: v })} />
            </div>
            {inv.useDigitalSignature ? (
              <SignaturePad value={inv.signature} onChange={sig => setInv({ signature: sig })} />
            ) : (
              <p className="text-sm text-muted-foreground italic py-3 text-center">Signature will be added manually after printing.</p>
            )}
          </div>
        </MobileEditDialog>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-3 md:p-4 space-y-5">
      {/* Branding Toggle */}
      <div data-tour="invoice-branding" className="bg-muted/40 border border-border/50 border-l-[3px] border-l-primary rounded-xl p-4 md:p-5">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-base font-bold text-foreground uppercase tracking-wide">Company Branding</h4>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Use wXp Default</span>
            <Switch checked={inv.useDefaultBranding} onCheckedChange={v => setInv({ useDefaultBranding: v, companyName: v ? 'wXp' : '' })} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <Label className="text-sm text-muted-foreground">Company Name</Label>
            <Input data-field="invoice.companyName" value={inv.companyName} onChange={e => setInv({ companyName: e.target.value })} className="h-11 text-base bg-card" disabled={inv.useDefaultBranding} />
          </div>
          <div>
            <Label className="text-sm text-muted-foreground">Email</Label>
            <Input data-field="invoice.companyEmail" value={inv.companyEmail} onChange={e => setInv({ companyEmail: e.target.value })} className="h-11 text-base bg-card" disabled={inv.useDefaultBranding} />
          </div>
          <div>
            <Label className="text-sm text-muted-foreground">Address</Label>
            <Input value={inv.companyAddress} onChange={e => setInv({ companyAddress: e.target.value })} className="h-11 text-base bg-card" disabled={inv.useDefaultBranding} />
          </div>
          <div>
            <Label className="text-sm text-muted-foreground">Phone</Label>
            <Input data-field="invoice.companyPhone" value={inv.companyPhone} onChange={e => setInv({ companyPhone: e.target.value })} className="h-11 text-base bg-card" disabled={inv.useDefaultBranding} />
          </div>
          {!inv.useDefaultBranding && (
            <div className="col-span-1 sm:col-span-2">
              <Label className="text-sm text-muted-foreground">Custom Logo URL</Label>
              <Input value={inv.customLogoUrl} onChange={e => setInv({ customLogoUrl: e.target.value })} placeholder="https://..." className="h-11 text-base bg-card" />
            </div>
          )}
        </div>
      </div>

      {/* Invoice Info */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-4">
        <div>
          <Label className="text-sm text-muted-foreground">Invoice No</Label>
          <Input data-field="invoice.invoiceNo" value={inv.invoiceNo} onChange={e => setInv({ invoiceNo: e.target.value })} className="h-11 text-base bg-muted" />
        </div>
        <div>
          <Label className="text-sm text-muted-foreground">Invoice Date</Label>
          <Input data-field="invoice.invoiceDate" type="date" value={inv.invoiceDate} onChange={e => setInv({ invoiceDate: e.target.value })} className="h-11 text-base bg-muted" />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Label className="text-sm text-muted-foreground">
            {inv.percentageBase === 'project' ? 'Project Cost' : 'Materials Cost'}
          </Label>
          <div className="h-8 flex items-center text-xs font-mono text-primary font-semibold">{CURRENCY_FORMAT(base)}</div>
          <div className="text-[10px] text-muted-foreground -mt-1">From {baseSourceLabel}</div>
        </div>
      </div>

      {/* Percentage Base */}
      <div className="flex flex-wrap items-center gap-4 bg-muted rounded-lg p-3" data-tour="invoice-base">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Base:</span>
          <Button size="sm" variant={inv.percentageBase === 'project' ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setInv({ percentageBase: 'project' })}>Project Cost</Button>
          <Button size="sm" variant={inv.percentageBase === 'materials' ? 'default' : 'outline'} className="h-7 text-xs" onClick={() => setInv({ percentageBase: 'materials' })}>Materials Only</Button>
        </div>
        <span className="text-xs text-muted-foreground ml-auto">Not registered for GST, so no GST is charged</span>
      </div>

      {/* Line Items Table */}
      <div className="overflow-x-auto" data-tour="invoice-lines">
        <table className="w-full text-xs min-w-[400px]">
          <thead>
            <tr className="text-muted-foreground border-b border-border">
              <th className="py-2 text-left">Description</th>
              <th className="w-28 py-2 text-right">% of Cost</th>
              <th className="w-32 py-2 text-right">Amount (K)</th>
              <th className="w-10 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {inv.lineItems.length === 0 && (
              <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">No line items yet — click <span className="font-medium text-foreground">Add Line</span> to start the invoice.</td></tr>
            )}
            {inv.lineItems.map(li => (
              <tr key={li.id} data-record-id={li.id}
                onDragOver={e => { if (dragId) { e.preventDefault(); moveLine(dragId, li.id); } }}
                onDrop={e => { e.preventDefault(); setDragId(null); }}
                className={`border-b border-border/50 transition-opacity ${dragId === li.id ? 'opacity-40 bg-primary/10' : ''}`}>
                <td className="py-1.5">
                  <div className="flex items-center gap-1">
                  <span draggable onDragStart={e => { setDragId(li.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', li.id); }} onDragEnd={() => setDragId(null)}
                    className="cursor-grab active:cursor-grabbing text-muted-foreground/60 hover:text-foreground shrink-0" title="Drag to reorder" aria-label="Drag to reorder">
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>
                  <div className="flex-1 min-w-0"><EditableCell value={li.description} onChange={v => updateLine(li.id, { description: v })} /></div>
                  </div>
                </td>
                <td className="py-1.5 text-right">
                  <EditableNumber value={li.percentage} onChange={v => updateLine(li.id, { percentage: v })} decimals={2} suffix="%" />
                </td>
                <td className="py-1.5 text-right font-mono font-medium text-foreground">
                  {CURRENCY_FORMAT((li.percentage / 100) * base)}
                </td>
                <td className="py-1.5 text-center">
                  <button onClick={() => removeLine(li.id)} className="text-destructive/70 hover:text-destructive" aria-label="Delete line item">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="flex items-center justify-between">
        <Button size="sm" variant="ghost" className="text-sm h-10 gap-1 border border-primary/30 text-primary hover:bg-primary/10" onClick={addLine} data-tour="invoice-add-line">
          <Plus className="w-3.5 h-3.5" /> Add Line
        </Button>
        <div className="text-right space-y-1">
          <div className="text-xs text-muted-foreground">Total: {totalPercent.toFixed(2)}%{billedExtra > 0 && <> + additional {CURRENCY_FORMAT(billedExtra)}</>}</div>
          <div className="text-xs text-muted-foreground">Subtotal: <span className="font-mono text-foreground">{CURRENCY_FORMAT(subtotal)}</span></div>

          <div className="text-xl font-bold text-primary font-mono">{CURRENCY_FORMAT(totalDue)}</div>
        </div>
      </div>

      {/* Additional / unbilled charges */}
      <div className="bg-muted/40 border border-border/50 border-l-[3px] border-l-primary rounded-xl p-4 md:p-5 space-y-2">
        <h4 className="text-base font-bold text-foreground uppercase tracking-wide">Additional Charges</h4>
        <p className="text-xs text-muted-foreground">Fixed fees outside the percentages. <b>Bill now</b> adds it to this invoice; otherwise it prints as "To be invoiced later" with its trigger and isn't added to the total.</p>
        {extras.map(c => (
          <div key={c.id} className="flex flex-wrap items-center gap-2">
            <Input value={c.description} onChange={e => updateExtra(c.id, { description: e.target.value })} className="h-8 text-xs flex-1 min-w-[160px]" placeholder="Description" />
            <Input value={c.note} onChange={e => updateExtra(c.id, { note: e.target.value })} className="h-8 text-xs w-48" placeholder={c.billNow ? 'Date / detail' : 'Trigger, e.g. upon slab pour'} />
            <Input type="number" value={c.amount || ''} onChange={e => updateExtra(c.id, { amount: parseFloat(e.target.value) || 0 })} className="h-8 text-xs w-24 text-right font-mono" placeholder="K" />
            <label className="flex items-center gap-1 text-xs"><Switch checked={c.billNow} onCheckedChange={v => updateExtra(c.id, { billNow: v })} className="scale-75" />Bill now</label>
            <button onClick={() => setExtras(extras.filter(x => x.id !== c.id))} className="text-destructive/70 hover:text-destructive" aria-label="Delete charge"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="h-9 gap-1 text-xs" onClick={() => addExtra(true)}><Plus className="w-3 h-3" /> Bill on this invoice</Button>
          <Button size="sm" variant="outline" className="h-9 gap-1 text-xs" onClick={() => addExtra(false)}><Plus className="w-3 h-3" /> To be invoiced later</Button>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-border">
          <span className="text-xs text-muted-foreground">Print fee-basis &amp; variation wording</span>
          <Switch checked={inv.showFeeBasis !== false} onCheckedChange={v => setInv({ showFeeBasis: v })} className="scale-90" />
        </div>
      </div>

      {/* Less Payments Received */}
      <div data-tour="invoice-payments" className="bg-muted/40 border border-border/50 border-l-[3px] border-l-primary rounded-xl p-4 md:p-5 space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-base font-bold text-foreground uppercase tracking-wide">Less Payments Received</h4>
          <Switch checked={inv.showPayments || false} onCheckedChange={v => setInv({ showPayments: v })} className="scale-90" />
        </div>
        {inv.showPayments && (
          <div className="space-y-2">
            {(inv.paymentsReceived || []).map(p => (
              <div key={p.id} className="flex items-center gap-2">
                <Input value={p.description} onChange={e => updatePayment(p.id, { description: e.target.value })} className="h-7 text-xs flex-1" placeholder="Description" />
                <Input type="number" value={p.amount || ''} onChange={e => updatePayment(p.id, { amount: parseFloat(e.target.value) || 0 })} className="h-7 text-xs w-28 text-right font-mono" placeholder="Amount" />
                <Input type="date" value={p.date} onChange={e => updatePayment(p.id, { date: e.target.value })} className="h-7 text-xs w-32" />
                <button onClick={() => removePayment(p.id)} className="text-destructive/70 hover:text-destructive shrink-0" aria-label="Delete payment">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <Button size="sm" variant="ghost" className="text-sm h-10 gap-1 border border-primary/30 text-primary hover:bg-primary/10" onClick={addPayment}>
              <Plus className="w-3.5 h-3.5" /> Add Payment
            </Button>
            {(inv.paymentsReceived || []).length > 0 && (
              <div className="flex items-center justify-between border-t border-border pt-2 mt-2">
                <span className="text-xs text-muted-foreground">Total Payments</span>
                <span className="text-xs font-mono text-foreground">− {CURRENCY_FORMAT(totalPayments)}</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Balance Owing</span>
              <span className="text-sm font-bold text-primary font-mono">{CURRENCY_FORMAT(balanceOwing)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Bank / Payment Details */}
      <div data-tour="invoice-bank" className="bg-muted/40 border border-border/50 border-l-[3px] border-l-primary rounded-xl p-4 md:p-5 space-y-2">
        <h4 className="text-base font-bold text-foreground uppercase tracking-wide">Payment Details</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <Label className="text-sm text-muted-foreground">Bank Name</Label>
            <Input value={inv.bankName} onChange={e => setInv({ bankName: e.target.value })} placeholder="e.g. BSP" className="h-11 text-base bg-card" />
          </div>
          <div>
            <Label className="text-sm text-muted-foreground">Branch</Label>
            <Input value={inv.bankBranch} onChange={e => setInv({ bankBranch: e.target.value })} placeholder="e.g. Waigani" className="h-11 text-base bg-card" />
          </div>
          <div>
            <Label className="text-sm text-muted-foreground">Account Name</Label>
            <Input value={inv.accountName} onChange={e => setInv({ accountName: e.target.value })} className="h-11 text-base bg-card" />
          </div>
          <div>
            <Label className="text-sm text-muted-foreground">Account Number</Label>
            <Input value={inv.accountNumber} onChange={e => setInv({ accountNumber: e.target.value })} className="h-11 text-base bg-card" />
          </div>
        </div>
      </div>

      {/* Notes */}
      <div>
        <Label className="text-sm text-muted-foreground">Notes / Payment Terms</Label>
        <Textarea value={inv.notes} onChange={e => setInv({ notes: e.target.value })} className="text-base bg-muted min-h-[60px]" rows={3} />
      </div>

      {/* Signature */}
      <div data-field="invoice.signature" data-tour="invoice-signature" className="bg-muted/40 border border-border/50 border-l-[3px] border-l-primary rounded-xl p-4 md:p-5 space-y-2">
        <div className="flex items-center gap-2.5 mb-3">
          <PenTool className="w-4 h-4 text-[hsl(var(--gold))]" />
          <h4 className="text-base font-bold text-foreground uppercase tracking-wide">Signature</h4>
        </div>
        <div className="flex items-center justify-between mb-3">
          <Label className="text-sm text-muted-foreground">Use Digital Signature</Label>
          <Switch checked={inv.useDigitalSignature} onCheckedChange={(v) => setInv({ useDigitalSignature: v })} />
        </div>
        {inv.useDigitalSignature ? (
          <SignaturePad value={inv.signature} onChange={(sig) => setInv({ signature: sig })} />
        ) : (
          <p className="text-sm text-muted-foreground italic py-3 text-center">Signature will be added manually after printing.</p>
        )}
      </div>
    </div>
  );
}

function MobileCard({ title, onEdit, children, tour }: { title: string; onEdit: () => void; children: React.ReactNode; tour?: string }) {
  return (
    <button type="button" data-tour={tour} className="bg-card rounded-lg border border-border/60 p-3 active:bg-muted/40 transition-colors cursor-pointer w-full text-left" onClick={onEdit}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.1em]">{title}</span>
        <Pencil className="w-3 h-3 text-muted-foreground" aria-hidden="true" />
      </div>
      {children}
    </button>
  );
}
