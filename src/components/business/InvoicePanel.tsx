/**
 * One invoice: lines, dates, GST, payments received (each gets a receipt number), and a printable
 * invoice / receipt (white paper sheet over the app; Print uses the browser / Windows print dialog,
 * where "Save as PDF" makes the PDF).
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Printer, Trash2, X, Wallet } from 'lucide-react';
import { BusinessData, Invoice, Payment, balanceOf, invoiceStatus, invoiceTotals, nowIso, paidOn, takeDocNo, today, uid, upsert, remove } from '@/business/model';
import { Btn, Card, Chip, DeleteBtn, Field, K, Num, Text, inputCls } from './ui';

interface Props {
  inv: Invoice;
  b: BusinessData;
  update: (next: BusinessData | ((b: BusinessData) => BusinessData)) => void;
  onDeleted: () => void;
  onOpenJob: (id: string) => void;
}

export default function InvoicePanel({ inv, b, update, onDeleted, onOpenJob }: Props) {
  const [print, setPrint] = useState<null | { kind: 'invoice' } | { kind: 'receipt'; paymentId: string }>(null);
  const setInv = (p: Partial<Invoice>) => update(cur => upsert(cur, 'invoices', { ...(cur.invoices.find(i => i.id === inv.id) || inv), ...p }));
  const t = invoiceTotals(inv, b.settings);
  const paid = paidOn(b, inv.id);
  const balance = balanceOf(b, inv);
  const status = invoiceStatus(b, inv);
  const job = b.jobs.find(j => j.id === inv.jobId);
  const payments = b.payments.filter(p => p.invoiceId === inv.id);

  const addPayment = () => update(cur => {
    const r = takeDocNo(cur, 'receipt', inv.jobId, inv.no);
    const p: Payment = { id: uid('pay'), invoiceId: inv.id, date: today(), amount: Math.max(0, balanceOf(cur, inv)), method: 'Bank transfer', receiptNo: r.no, createdAt: nowIso(), updatedAt: nowIso() };
    return upsert(r.data, 'payments', p);
  });
  const setPay = (p: Payment, patch: Partial<Payment>) => update(cur => upsert(cur, 'payments', { ...p, ...patch }));

  return (
    <div className="flex flex-col gap-3 min-w-0">
      <Card tour="biz-inv-head" title={<span className="normal-case text-sm text-foreground font-mono">{inv.no}</span>} right={<>
        <Chip kind={status} />
        <Btn tour="biz-inv-print" onClick={() => setPrint({ kind: 'invoice' })}><Printer /> Print / PDF</Btn>
      </>}>
        <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
          <Field label="Client">
            <select value={inv.clientId} onChange={e => setInv({ clientId: e.target.value })} className={inputCls} aria-label="Invoice client">
              <option value="">—</option>{b.clients.map(c => <option key={c.id} value={c.id}>{c.name || '(no name)'}</option>)}
            </select>
          </Field>
          <Field label="Job">
            <div className="flex gap-1">
              <select value={inv.jobId} onChange={e => setInv({ jobId: e.target.value })} className={inputCls} aria-label="Invoice job">
                <option value="">—</option>{b.jobs.map(j => <option key={j.id} value={j.id}>{j.projectName || '(no project name)'}</option>)}
              </select>
              {job && <Btn title="Open the job" onClick={() => onOpenJob(job.id)}>Open</Btn>}
            </div>
          </Field>
          <Field label="Date"><Text type="date" value={inv.date} onChange={v => setInv({ date: v })} aria-label="Invoice date" /></Field>
          <Field label="Due"><Text type="date" value={inv.dueDate} onChange={v => setInv({ dueDate: v })} aria-label="Due date" /></Field>
        </div>
      </Card>

      <Card title="Lines" tour="biz-inv-lines" right={<Btn onClick={() => setInv({ lines: [...inv.lines, { id: uid('ln'), description: '', amount: 0 }] })}><Plus /> Line</Btn>}>
        <div className="flex flex-col gap-1.5">
          {inv.lines.map(l => (
            <div key={l.id} className="flex items-center gap-1.5">
              <Text value={l.description} onChange={v => setInv({ lines: inv.lines.map(x => (x.id === l.id ? { ...x, description: v } : x)) })} placeholder="Description" className="flex-1" aria-label="Line description" />
              <div className="w-32 shrink-0"><Num value={l.amount} onChange={v => setInv({ lines: inv.lines.map(x => (x.id === l.id ? { ...x, amount: v } : x)) })} aria-label="Line amount" /></div>
              <button type="button" aria-label="Remove line" onClick={() => setInv({ lines: inv.lines.filter(x => x.id !== l.id) })} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-col items-end gap-0.5 text-sm tabular-nums">
          <div>Subtotal <b>{K(t.subtotal)}</b></div>
          <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={inv.gst} onChange={e => setInv({ gst: e.target.checked })} /> GST {b.settings.gstRate}% {inv.gst && <b className="text-sm">{K(t.gst)}</b>}</label>
          <div className="text-base">Total <b>{K(t.total)}</b></div>
        </div>
        <Field label="Notes on the invoice" className="mt-2"><Text multiline value={inv.notes} onChange={v => setInv({ notes: v })} aria-label="Invoice notes" /></Field>
      </Card>

      <Card title="Payments received" tour="biz-payments" right={<>
        <span className="text-xs tabular-nums">Paid {K(paid)} · Balance <b className={balance > 0 ? 'text-amber-400' : 'text-emerald-400'}>{K(balance)}</b></span>
        <Btn tone="primary" tour="biz-add-payment" disabled={inv.void} onClick={addPayment}><Wallet /> Record payment</Btn>
      </>}>
        {!payments.length ? <p className="text-xs text-muted-foreground">No payments yet. Each payment gets its own receipt number.</p> : payments.map(p => (
          <div key={p.id} className="flex flex-wrap items-center gap-1.5 py-1 border-b border-border/30">
            <span className="text-xs font-mono w-[120px]">{p.receiptNo}</span>
            <div className="w-[130px]"><Text type="date" value={p.date} onChange={v => setPay(p, { date: v })} aria-label="Payment date" /></div>
            <div className="w-28"><Num value={p.amount} onChange={v => setPay(p, { amount: v })} aria-label="Payment amount" /></div>
            <div className="w-[140px]"><Text value={p.method} onChange={v => setPay(p, { method: v })} aria-label="Payment method" /></div>
            <Btn onClick={() => setPrint({ kind: 'receipt', paymentId: p.id })}><Printer /> Receipt</Btn>
            <button type="button" aria-label="Remove payment" onClick={() => update(cur => remove(cur, 'payments', p.id))} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        ))}
      </Card>

      <div className="flex flex-wrap gap-2 justify-between">
        <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={inv.void} onChange={e => setInv({ void: e.target.checked })} /> Void (cancelled; keeps its number)</label>
        <DeleteBtn label="Delete invoice" onConfirm={() => { update(cur => remove(cur, 'invoices', inv.id)); onDeleted(); }} />
      </div>

      {print && <DocSheet b={b} inv={inv} payment={print.kind === 'receipt' ? payments.find(p => p.id === print.paymentId) : undefined} onClose={() => setPrint(null)} />}
    </div>
  );
}

/** The printable invoice / receipt. Rendered over the app; while it is open, printing shows only the sheet. */
export function DocSheet({ b, inv, payment, onClose }: { b: BusinessData; inv: Invoice; payment?: Payment; onClose: () => void }) {
  useEffect(() => {
    document.body.classList.add('wxp-bizprinting');
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => { document.body.classList.remove('wxp-bizprinting'); window.removeEventListener('keydown', k); };
  }, [onClose]);
  const s = b.settings;
  const t = invoiceTotals(inv, s);
  const client = b.clients.find(c => c.id === inv.clientId);
  const job = b.jobs.find(j => j.id === inv.jobId);
  const paidBefore = payment ? b.payments.filter(p => p.invoiceId === inv.id && p.id !== payment.id && (p.date < payment.date || (p.date === payment.date && p.createdAt < payment.createdAt))).reduce((a, p) => a + p.amount, 0) : 0;
  const title = payment ? 'RECEIPT' : (s.gstOn || inv.gst ? 'TAX INVOICE' : 'INVOICE');
  return createPortal(
    <div className="wxp-bizprint fixed inset-0 z-[200] bg-black/60 overflow-auto" data-tour="biz-sheet">
      <div className="no-print sticky top-0 flex justify-end gap-2 p-2 bg-card/90 border-b border-border">
        <Btn tone="primary" onClick={() => window.print()}><Printer /> Print / Save as PDF</Btn>
        <Btn onClick={onClose}><X /> Close</Btn>
      </div>
      <div className="wxp-bizpaper mx-auto my-4 bg-white text-black w-full max-w-[794px] p-8 text-[13px] leading-snug shadow-xl">
        <div className="flex justify-between gap-6">
          <div className="min-w-0">
            <div className="text-xl font-bold">{s.companyName || 'Your company name (Business ▸ Settings)'}</div>
            <div className="whitespace-pre-line text-[12px] text-neutral-700">{[s.companyAddress, s.companyPhone, s.companyEmail].filter(Boolean).join('\n')}</div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-2xl font-bold tracking-wide">{title}</div>
            <div className="font-mono">{payment ? payment.receiptNo : inv.no}</div>
            <div>Date: {payment ? payment.date : inv.date}</div>
            {!payment && inv.dueDate && <div>Due: {inv.dueDate}</div>}
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-6">
          <div><div className="text-[11px] uppercase text-neutral-500 font-semibold">Bill to</div>
            <div className="font-semibold">{client?.name || '—'}</div>
            <div className="whitespace-pre-line text-[12px]">{[client?.company, client?.address, client?.phone, client?.email].filter(Boolean).join('\n')}</div></div>
          <div><div className="text-[11px] uppercase text-neutral-500 font-semibold">Project</div><div>{job?.projectName || '—'}</div>
            {job?.quoteNo && <div className="text-[12px]">Quote {job.quoteNo}</div>}</div>
        </div>
        {payment ? (
          <table className="w-full mt-6 border-collapse">
            <tbody>
              <tr className="border-b"><td className="py-1.5">Received with thanks against invoice {inv.no}</td><td className="py-1.5 text-right font-semibold">{K(payment.amount)}</td></tr>
              <tr className="border-b"><td className="py-1.5">Payment method</td><td className="py-1.5 text-right">{payment.method}</td></tr>
              <tr className="border-b"><td className="py-1.5">Invoice total</td><td className="py-1.5 text-right">{K(t.total)}</td></tr>
              <tr className="border-b"><td className="py-1.5">Paid before this payment</td><td className="py-1.5 text-right">{K(paidBefore)}</td></tr>
              <tr><td className="py-1.5 font-bold">Balance after this payment</td><td className="py-1.5 text-right font-bold">{K(Math.max(0, t.total - paidBefore - payment.amount))}</td></tr>
            </tbody>
          </table>
        ) : (
          <table className="w-full mt-6 border-collapse">
            <thead><tr className="border-b-2 border-black"><th className="text-left py-1.5">Description</th><th className="text-right py-1.5 w-40">Amount</th></tr></thead>
            <tbody>
              {inv.lines.map(l => <tr key={l.id} className="border-b"><td className="py-1.5">{l.description}</td><td className="py-1.5 text-right tabular-nums">{K(l.amount)}</td></tr>)}
              <tr><td className="py-1 text-right">Subtotal</td><td className="py-1 text-right tabular-nums">{K(t.subtotal)}</td></tr>
              {inv.gst && <tr><td className="py-1 text-right">GST {s.gstRate}%</td><td className="py-1 text-right tabular-nums">{K(t.gst)}</td></tr>}
              <tr className="border-t-2 border-black"><td className="py-1.5 text-right font-bold">Total</td><td className="py-1.5 text-right font-bold tabular-nums">{K(t.total)}</td></tr>
              {paidOn(b, inv.id) > 0 && <><tr><td className="py-1 text-right">Paid</td><td className="py-1 text-right tabular-nums">{K(paidOn(b, inv.id))}</td></tr>
                <tr><td className="py-1 text-right font-bold">Balance due</td><td className="py-1 text-right font-bold tabular-nums">{K(balanceOf(b, inv))}</td></tr></>}
            </tbody>
          </table>
        )}
        {!payment && inv.notes && <div className="mt-4 whitespace-pre-line text-[12px]">{inv.notes}</div>}
        {!payment && s.bankLines && <div className="mt-6"><div className="text-[11px] uppercase text-neutral-500 font-semibold">Payment details</div><div className="whitespace-pre-line text-[12px]">{s.bankLines}</div></div>}
        {s.invoiceFooter && <div className="mt-8 text-center text-[12px] text-neutral-600">{s.invoiceFooter}</div>}
      </div>
    </div>,
    document.body,
  );
}
