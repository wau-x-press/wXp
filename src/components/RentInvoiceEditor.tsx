import { useState, useId } from 'react';
import { Plus, Trash2, Building2, User, FileText, CreditCard, StickyNote, RefreshCw, PenTool, FileOutput, Sparkles, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { AppState, RentInvoiceData, RentInvoiceLineItem, CURRENCY_FORMAT } from '../types';
import SignaturePad from './SignaturePad';
import MobileEditDialog from './MobileEditDialog';

interface Props {
  state: AppState;
  onChange: (p: Partial<AppState>) => void;
}

export default function RentInvoiceEditor({ state, onChange }: Props) {
  const ri = state.rentInvoice;
  const isMobile = state.viewMode === 'mobile';
  const [editSection, setEditSection] = useState<string | null>(null);

  const setRi = (p: Partial<RentInvoiceData>) => onChange({ rentInvoice: { ...ri, ...p } });

  const updateLine = (id: string, u: Partial<RentInvoiceLineItem>) => {
    const lineItems = ri.lineItems.map(li => {
      if (li.id !== id) return li;
      const updated = { ...li, ...u };
      updated.total = updated.fee;
      return updated;
    });
    setRi({ lineItems });
  };

  const addLine = () => {
    setRi({
      lineItems: [...ri.lineItems, { id: `ri_${Date.now()}`, description: '', comments: '', fee: 0, total: 0 }],
    });
  };

  const removeLine = (id: string) => setRi({ lineItems: ri.lineItems.filter(li => li.id !== id) });

  const grandTotal = ri.lineItems.reduce((s, li) => s + li.fee, 0);

  const syncAmountDue = () => setRi({ amountDue: grandTotal });

  if (isMobile) {
    return (
      <TooltipProvider>
        <div className="flex-1 overflow-auto p-3 space-y-2">
          {/* Grand total */}
          <div className="bg-primary/10 rounded-xl p-4 text-center">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">Amount Due</div>
            <div className="text-2xl font-bold text-primary font-mono">{CURRENCY_FORMAT(ri.amountDue || grandTotal)}</div>
          </div>

          <RiMobileCard tour="rent-bill-from" title="Bill From" onEdit={() => setEditSection('billFrom')}>
            <div className="text-xs text-foreground">{ri.billFromName || '—'}</div>
            <div className="text-[10px] text-muted-foreground">{ri.billFromContact || ''} · {ri.billFromEmail || ''}</div>
          </RiMobileCard>

          <RiMobileCard tour="rent-bill-to" title="Bill To" onEdit={() => setEditSection('billTo')}>
            <div className="text-xs text-foreground">{ri.billToName || '—'}</div>
            <div className="text-[10px] text-muted-foreground">{ri.billToAddress || '—'}</div>
          </RiMobileCard>

          <RiMobileCard title="Invoice Details" onEdit={() => setEditSection('details')}>
            <div className="flex gap-3 text-[10px]">
              <span>No: <span className="text-foreground font-mono">{ri.invoiceNo || '—'}</span></span>
              <span>Date: <span className="text-foreground">{ri.invoiceDate || '—'}</span></span>
              <span>Due: <span className="text-foreground">{ri.dueDate || '—'}</span></span>
            </div>
          </RiMobileCard>

          <RiMobileCard tour="rent-lines" title={`Line Items (${ri.lineItems.length})`} onEdit={() => setEditSection('lines')}>
            {ri.lineItems.slice(0, 4).map(li => (
              <div key={li.id} className="flex items-center justify-between text-[10px] py-0.5">
                <span className="truncate flex-1 min-w-0">{li.description || '—'}</span>
                <span className="font-mono text-primary ml-2">{CURRENCY_FORMAT(li.fee)}</span>
              </div>
            ))}
            {ri.lineItems.length > 4 && <div className="text-[10px] text-muted-foreground">+{ri.lineItems.length - 4} more</div>}
            <div className="text-xs font-bold text-right mt-1">Total: <span className="text-primary font-mono">{CURRENCY_FORMAT(grandTotal)}</span></div>
          </RiMobileCard>

          <RiMobileCard tour="rent-payment" title="Payment Details" onEdit={() => setEditSection('payment')}>
            <div className="text-[10px] text-muted-foreground">{ri.bankName || '—'} · {ri.payeeName || '—'} · {ri.accountNumber || '—'}</div>
          </RiMobileCard>

          <RiMobileCard tour="rent-signature" title="Signature" onEdit={() => setEditSection('signature')}>
            <div className="text-[10px] text-muted-foreground">{ri.useDigitalSignature ? (ri.signature ? '✓ Signed' : 'Not signed') : 'Manual'}</div>
          </RiMobileCard>

          {/* Edit dialogs */}
          <MobileEditDialog open={editSection === 'billFrom'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Bill From">
            <div className="space-y-3">
              {[{ k: 'billFromName', l: 'Name' }, { k: 'billFromContact', l: 'Contact' }, { k: 'billFromEmail', l: 'Email' }, { k: 'billFromWhatsApp', l: 'WhatsApp' }].map(f => (
                <div key={f.k}><Label className="text-xs text-muted-foreground">{f.l}</Label><Input value={(ri as any)[f.k]} onChange={e => setRi({ [f.k]: e.target.value } as any)} className="h-10 text-sm bg-muted mt-1" /></div>
              ))}
              <div><Label className="text-xs text-muted-foreground">Address</Label><Textarea value={ri.billFromAddress} onChange={e => setRi({ billFromAddress: e.target.value })} className="text-sm bg-muted mt-1" rows={2} /></div>
            </div>
          </MobileEditDialog>

          <MobileEditDialog open={editSection === 'billTo'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Bill To">
            <div className="space-y-3">
              <div><Label className="text-xs text-muted-foreground">Name</Label><Input value={ri.billToName} onChange={e => setRi({ billToName: e.target.value })} className="h-10 text-sm bg-muted mt-1" /></div>
              <div><Label className="text-xs text-muted-foreground">Address</Label><Textarea value={ri.billToAddress} onChange={e => setRi({ billToAddress: e.target.value })} className="text-sm bg-muted mt-1" rows={2} /></div>
            </div>
          </MobileEditDialog>

          <MobileEditDialog open={editSection === 'details'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Invoice Details">
            <div className="space-y-3">
              {[{ k: 'invoiceNo', l: 'Invoice No' }, { k: 'reference', l: 'Reference' }].map(f => (
                <div key={f.k}><Label className="text-xs text-muted-foreground">{f.l}</Label><Input value={(ri as any)[f.k]} onChange={e => setRi({ [f.k]: e.target.value } as any)} className="h-10 text-sm bg-muted mt-1" /></div>
              ))}
              <div><Label className="text-xs text-muted-foreground">Invoice Date</Label><Input type="date" value={ri.invoiceDate} onChange={e => setRi({ invoiceDate: e.target.value })} className="h-10 text-sm bg-muted mt-1" /></div>
              <div><Label className="text-xs text-muted-foreground">Due Date</Label><Input type="date" value={ri.dueDate} onChange={e => setRi({ dueDate: e.target.value })} className="h-10 text-sm bg-muted mt-1" /></div>
            </div>
          </MobileEditDialog>

          <MobileEditDialog open={editSection === 'lines'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Line Items">
            <div className="space-y-2">
              {ri.lineItems.map(li => (
                <div key={li.id} className="bg-muted/30 rounded-lg p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <Input value={li.description} onChange={e => updateLine(li.id, { description: e.target.value })} className="flex-1 h-9 text-sm bg-muted" placeholder="Description" />
                    <button onClick={() => removeLine(li.id)} className="text-destructive" aria-label="Delete line item"><Trash2 className="w-4 h-4" /></button>
                  </div>
                  <Input value={li.comments} onChange={e => updateLine(li.id, { comments: e.target.value })} className="w-full h-9 text-xs bg-muted" placeholder="Comments" />
                  <div className="flex items-center gap-2">
                    <Label className="text-xs text-muted-foreground">Fee (K)</Label>
                    <Input type="number" value={li.fee} onChange={e => updateLine(li.id, { fee: parseFloat(e.target.value) || 0 })} className="flex-1 h-9 text-sm bg-muted font-mono text-right" />
                  </div>
                </div>
              ))}
              <Button size="sm" variant="outline" className="text-xs h-9 gap-1 w-full" onClick={addLine}><Plus className="w-3 h-3" /> Add Line</Button>
            </div>
          </MobileEditDialog>

          <MobileEditDialog open={editSection === 'payment'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Payment Details">
            <div className="space-y-3">
              {[{ k: 'payeeName', l: 'Payee Name' }, { k: 'bankName', l: 'Bank Name' }, { k: 'accountNumber', l: 'Account Number' }].map(f => (
                <div key={f.k}><Label className="text-xs text-muted-foreground">{f.l}</Label><Input value={(ri as any)[f.k]} onChange={e => setRi({ [f.k]: e.target.value } as any)} className="h-10 text-sm bg-muted mt-1" /></div>
              ))}
              <div><Label className="text-xs text-muted-foreground">Amount Due (K)</Label><Input type="number" value={ri.amountDue} onChange={e => setRi({ amountDue: parseFloat(e.target.value) || 0 })} className="h-10 text-sm bg-muted mt-1 font-mono" /></div>
              <Button size="sm" variant="ghost" className="text-xs gap-1" onClick={syncAmountDue}><RefreshCw className="w-3 h-3" /> Sync from line items</Button>
              <div><Label className="text-xs text-muted-foreground">Notes</Label><Textarea value={ri.notes} onChange={e => setRi({ notes: e.target.value })} className="text-sm bg-muted mt-1" rows={2} /></div>
            </div>
          </MobileEditDialog>

          <MobileEditDialog open={editSection === 'signature'} onOpenChange={v => { if (!v) setEditSection(null); }} title="Signature">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground">Use Digital Signature</Label>
                <Switch checked={ri.useDigitalSignature} onCheckedChange={v => setRi({ useDigitalSignature: v })} />
              </div>
              {ri.useDigitalSignature ? (
                <SignaturePad value={ri.signature} onChange={sig => setRi({ signature: sig })} />
              ) : (
                <p className="text-sm text-muted-foreground italic py-3 text-center">Manual signature after printing.</p>
              )}
            </div>
          </MobileEditDialog>
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex-1 overflow-auto p-3 md:p-4 space-y-5">
        {/* Bill From */}
        <Section tour="rent-bill-from" icon={<Building2 className="w-4 h-4" />} title="Bill From">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Name">
              <Input value={ri.billFromName} onChange={e => setRi({ billFromName: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" />
            </Field>
            <Field label="Contact">
              <Input value={ri.billFromContact} onChange={e => setRi({ billFromContact: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" placeholder="Phone number" />
            </Field>
            <Field label="Email">
              <Input type="email" value={ri.billFromEmail} onChange={e => setRi({ billFromEmail: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" placeholder="email@example.com" />
            </Field>
            <Field label="WhatsApp">
              <Input value={ri.billFromWhatsApp} onChange={e => setRi({ billFromWhatsApp: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" placeholder="WhatsApp number" />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Address">
                <Textarea value={ri.billFromAddress} onChange={e => setRi({ billFromAddress: e.target.value })} className="text-sm bg-secondary/50 border-border/50 gold-focus min-h-[60px]" rows={2} />
              </Field>
            </div>
          </div>
        </Section>

        {/* Bill To */}
        <Section tour="rent-bill-to" icon={<User className="w-4 h-4" />} title="Bill To">
          <div className="grid grid-cols-1 gap-3">
            <Field label="Tenant / Company Name">
              <Input value={ri.billToName} onChange={e => setRi({ billToName: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" />
            </Field>
            <Field label="Address">
              <Textarea value={ri.billToAddress} onChange={e => setRi({ billToAddress: e.target.value })} className="text-sm bg-secondary/50 border-border/50 gold-focus min-h-[60px]" rows={2} />
            </Field>
          </div>
        </Section>

        {/* Invoice Info */}
        <Section icon={<FileText className="w-4 h-4" />} title="Invoice Details">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Invoice No">
              <Input value={ri.invoiceNo} onChange={e => setRi({ invoiceNo: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus tabular-nums" />
            </Field>
            <Field label="Invoice Date">
              <Input type="date" value={ri.invoiceDate} onChange={e => setRi({ invoiceDate: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" />
            </Field>
            <Field label="Due Date">
              <Input type="date" value={ri.dueDate} onChange={e => setRi({ dueDate: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" />
            </Field>
            <Field label="Reference">
              <Input value={ri.reference} onChange={e => setRi({ reference: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" />
            </Field>
          </div>
        </Section>

        {/* Line Items */}
        <Section tour="rent-lines" icon={<FileText className="w-4 h-4" />} title="Line Items">
          {/* Desktop table */}
          <div className="hidden sm:block">
            <div className="rounded-lg border border-border/50 overflow-hidden shadow-xs">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-secondary/50">
                    <th className="py-2.5 text-left font-semibold text-xs text-muted-foreground uppercase tracking-wider pl-3">Description</th>
                    <th className="w-[160px] py-2.5 text-left font-semibold text-xs text-muted-foreground uppercase tracking-wider">Comments</th>
                    <th className="w-[100px] py-2.5 text-right font-semibold text-xs text-muted-foreground uppercase tracking-wider">Fee (K)</th>
                    <th className="w-[120px] py-2.5 text-right font-semibold text-xs text-muted-foreground uppercase tracking-wider pr-3">Total (K)</th>
                    <th className="w-11 py-2.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {ri.lineItems.map(li => (
                    <tr key={li.id} className="group hover:bg-secondary/20 transition-colors border-l-[3px] border-l-primary">
                      <td className="py-1.5 pl-3">
                        <Input value={li.description} onChange={e => updateLine(li.id, { description: e.target.value })} className="h-9 text-sm bg-transparent border-transparent hover:border-border/40 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary px-2 transition-colors" placeholder="e.g. Rent for June" />
                      </td>
                      <td className="py-1.5">
                        <Input value={li.comments} onChange={e => updateLine(li.id, { comments: e.target.value })} className="h-9 text-sm bg-transparent border-transparent hover:border-border/40 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary px-2 transition-colors" placeholder="e.g. Overdue" />
                      </td>
                      <td className="py-1.5">
                        <Input type="number" value={li.fee || ''} onChange={e => updateLine(li.id, { fee: parseFloat(e.target.value) || 0 })} className="h-9 text-sm text-right tabular-nums bg-transparent border-transparent hover:border-border/40 focus-visible:border-primary/50 focus-visible:ring-1 focus-visible:ring-primary px-2 transition-colors" />
                      </td>
                      <td className="py-1.5 text-right tabular-nums font-semibold text-primary pr-3 text-sm">
                        {CURRENCY_FORMAT(li.fee)}
                      </td>
                      <td className="py-1.5 text-center">
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity" onClick={() => removeLine(li.id)} aria-label={`Remove ${li.description || 'line item'}`}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile card layout */}
          <div className="sm:hidden space-y-3">
            {ri.lineItems.map((li, idx) => (
              <div key={li.id} className="bg-secondary/30 border border-border/40 border-l-[3px] border-l-primary rounded-lg p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Item {idx + 1}</span>
                  <Button size="sm" variant="ghost" className="h-7 px-2 gap-1.5 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10" onClick={() => removeLine(li.id)}>
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </Button>
                </div>
                <Field label="Description">
                  <Input value={li.description} onChange={e => updateLine(li.id, { description: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" placeholder="e.g. Rent for June" />
                </Field>
                <Field label="Comments">
                  <Input value={li.comments} onChange={e => updateLine(li.id, { comments: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" placeholder="e.g. Overdue" />
                </Field>
                <div className="flex items-end gap-3">
                  <div className="flex-1">
                    <Field label="Fee (K)">
                      <Input type="number" value={li.fee || ''} onChange={e => updateLine(li.id, { fee: parseFloat(e.target.value) || 0 })} className="h-10 text-sm tabular-nums bg-secondary/50 border-border/50 gold-focus" />
                    </Field>
                  </div>
                  <div className="pb-0.5 text-right">
                    <div className="text-xs text-muted-foreground">Total</div>
                    <div className="text-sm font-bold tabular-nums text-primary">{CURRENCY_FORMAT(li.fee)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Add line button */}
          <Button
            variant="outline"
            className="w-full mt-4 h-10 text-sm font-medium gap-2 border-dashed border-border/50 hover:border-primary/50 text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors"
            onClick={addLine} data-tour="rent-add-line"
          >
            <Plus className="w-4 h-4" /> Add Line Item
          </Button>

          {/* Grand total */}
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-border/50">
            <span className="text-[13px] font-semibold text-muted-foreground">Grand Total</span>
            <span className="text-lg font-bold text-primary tabular-nums tracking-tight">{CURRENCY_FORMAT(grandTotal)}</span>
          </div>
        </Section>

        {/* Payment Advice */}
        <Section tour="rent-payment" icon={<CreditCard className="w-4 h-4" />} title="Payment Advice">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Payee Name">
              <Input value={ri.payeeName} onChange={e => setRi({ payeeName: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" />
            </Field>
            <Field label="Account Number">
              <Input value={ri.accountNumber} onChange={e => setRi({ accountNumber: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus tabular-nums" />
            </Field>
            <Field label="Bank">
              <Input value={ri.bankName} onChange={e => setRi({ bankName: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" />
            </Field>
            <Field label="Amount Due (K)">
              <div className="flex items-center gap-2">
                <Input type="number" value={ri.amountDue || ''} onChange={e => setRi({ amountDue: parseFloat(e.target.value) || 0 })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus tabular-nums flex-1" />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button size="icon" variant="outline" className="h-10 w-10 shrink-0 border-border/50 hover:border-primary/50 hover:text-primary hover:bg-primary/5 transition-colors" onClick={syncAmountDue} aria-label="Sync amount due with grand total" data-tour="rent-sync">
                      <RefreshCw className="w-4 h-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Sync with grand total</TooltipContent>
                </Tooltip>
              </div>
            </Field>
          </div>
        </Section>

        {/* Signature */}
        <Section tour="rent-signature" icon={<PenTool className="w-4 h-4" />} title="Signature">
          <SwitchField label="Use Digital Signature" checked={ri.useDigitalSignature} onCheckedChange={(checked) => setRi({ useDigitalSignature: checked })} />
          {ri.useDigitalSignature ? (
            <SignaturePad value={ri.signature} onChange={(sig) => setRi({ signature: sig })} />
          ) : (
            <p className="text-sm text-muted-foreground italic py-3 text-center">Signature will be added manually after printing.</p>
          )}
        </Section>

        {/* Notes */}
        <Section icon={<StickyNote className="w-4 h-4" />} title="Notes">
          <Textarea value={ri.notes} onChange={e => setRi({ notes: e.target.value })} className="text-sm bg-secondary/50 border-border/50 gold-focus min-h-[80px]" rows={3} placeholder="Payment terms, additional notes..." />
          <div className="mt-3">
            <Field label="Footer Tagline">
              <Input value={ri.footerTagline} onChange={e => setRi({ footerTagline: e.target.value })} className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus" placeholder="Thank you for your business!" />
            </Field>
          </div>
        </Section>

        {/* Export File Name */}
        <Section icon={<FileOutput className="w-4 h-4" />} title="Export File Name">
          <ExportFileNameField data={ri} onChange={setRi} />
        </Section>

        <div className="h-4" />
      </div>
    </TooltipProvider>
  );
}

function Section({ icon, title, children, tour }: { icon: React.ReactNode; title: string; children: React.ReactNode; tour?: string }) {
  return (
    <div data-tour={tour} className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm">
      <div className="flex items-center gap-2.5 px-4 md:px-5 pt-4 md:pt-5 pb-3">
        <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/15 flex items-center justify-center text-primary">{icon}</div>
        <h4 className="text-[13px] font-bold text-foreground tracking-wide uppercase">{title}</h4>
      </div>
      <div className="px-4 md:px-5 pb-5 md:pb-6">
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

function buildSuggestedFileName(ri: RentInvoiceData) {
  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
  };
  const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim();
  return [
    clean(ri.billFromName || 'Company'),
    `Rental Invoice ${clean(ri.invoiceNo || 'DRAFT')}`,
    clean(ri.billToName || 'Tenant'),
    formatDate(ri.invoiceDate),
  ].filter(Boolean).join(' - ');
}

function ExportFileNameField({ data, onChange }: { data: RentInvoiceData; onChange: (p: Partial<RentInvoiceData>) => void }) {
  const suggested = buildSuggestedFileName(data);
  return (
    <div className="space-y-3">
      <Field label="File name used when printing / saving as PDF">
        <Input
          value={data.exportFileName}
          onChange={e => onChange({ exportFileName: e.target.value })}
          className="h-10 text-sm bg-secondary/50 border-border/50 gold-focus"
          placeholder="e.g. CompanyName - Invoice 0021 - TenantName - 19-Aug-2026"
        />
      </Field>
      <div className="flex items-start gap-2 flex-wrap">
        <p className="text-xs text-muted-foreground flex-1 min-w-0 break-all leading-relaxed">
          <span className="font-medium">Suggested:</span> {suggested}
        </p>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs gap-1.5 shrink-0 border-border/50 hover:border-primary/50 hover:text-primary hover:bg-primary/5"
          onClick={() => onChange({ exportFileName: suggested })}
        >
          <Sparkles className="w-3 h-3" /> Use suggested
        </Button>
      </div>
      {!data.exportFileName && (
        <p className="text-[11px] text-muted-foreground italic">Leave blank to use the suggested name automatically.</p>
      )}
    </div>
  );
}

function SwitchField({ label, checked, onCheckedChange }: { label: string; checked: boolean; onCheckedChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between mb-4">
      <Label htmlFor={id} className="text-sm text-muted-foreground">{label}</Label>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

function RiMobileCard({ title, onEdit, children, tour }: { title: string; onEdit: () => void; children: React.ReactNode; tour?: string }) {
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
