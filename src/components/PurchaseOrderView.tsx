import { useMemo, useState, useRef } from 'react';
import { ShoppingCart, Download, Loader2, FileText, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import { AppState, CURRENCY_FORMAT, PriceEntry, EstimateItem, SupplierQuote } from '../types';
import { generateGenericPdf } from '@/platform/api';

interface Props {
  state: AppState;
}

interface POLine {
  description: string;
  size: string;
  unit: string;
  qty: number;
  rate: number;
  total: number;
  boqItemNo: string;
  categoryLabel: string;
}

export default function PurchaseOrderView({ state }: Props) {
  const [selectedSupplier, setSelectedSupplier] = useState<string>('');
  const [poNumber, setPoNumber] = useState(() => `PO-${String(Date.now()).slice(-6)}`);
  const [poDate, setPoDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [deliveryAddress, setDeliveryAddress] = useState(state.project.location || '');
  const [isGenerating, setIsGenerating] = useState(false);

  // Get unique suppliers from price database
  const suppliers = useMemo(() => {
    const set = new Set<string>();
    for (const p of state.priceDatabase) {
      if (p.supplierName) set.add(p.supplierName);
    }
    return [...set].sort();
  }, [state.priceDatabase]);

  // Build PO lines: items in BOQ that have a rate sourced from selected supplier
  const poLines = useMemo((): POLine[] => {
    if (!selectedSupplier) return [];
    const lines: POLine[] = [];

    // Get supplier's price entries
    const supplierPrices = state.priceDatabase.filter(p => p.supplierName === selectedSupplier);
    const supplierPriceIds = new Set(supplierPrices.map(p => p.id));

    for (const cat of state.categories) {
      for (const item of cat.items) {
        if (!item.enabled) continue;
        // Check if item's rate comes from this supplier
        const rs = item.overrides.rateSource || item.rateSource;
        if (rs && supplierPriceIds.has(rs.priceEntryId)) {
          lines.push({
            description: item.overrides.description || item.description,
            size: item.overrides.size || item.size,
            unit: item.overrides.unit || item.unit,
            qty: item.overrides.qty ?? item.qty,
            rate: item.overrides.rate ?? item.rate,
            total: (item.overrides.qty ?? item.qty) * (item.overrides.rate ?? item.rate),
            boqItemNo: item.displayNo,
            categoryLabel: cat.label,
          });
        }
      }
    }
    return lines;
  }, [selectedSupplier, state.categories, state.priceDatabase]);

  const poTotal = poLines.reduce((s, l) => s + l.total, 0);
  const gstAmount = state.invoice.gstEnabled ? poTotal * 0.1 : 0;
  const poGrandTotal = poTotal + gstAmount;

  // Get supplier quote info
  const supplierQuote = useMemo(() => {
    return state.supplierQuotes.find(q => q.supplierName === selectedSupplier);
  }, [selectedSupplier, state.supplierQuotes]);

  const generatePdf = async () => {
    if (poLines.length === 0) {
      toast.error('No items to include in the PO');
      return;
    }
    setIsGenerating(true);
    try {
      const html = buildPOHtml({
        poNumber, poDate, deliveryAddress, lines: poLines,
        project: state.project,
        supplier: selectedSupplier,
        supplierQuote,
        poTotal, gstAmount, poGrandTotal,
        gstEnabled: state.invoice.gstEnabled,
        companyName: state.invoice.companyName || 'wXp',
        companyAddress: state.invoice.companyAddress,
        companyPhone: state.invoice.companyPhone,
        companyEmail: state.invoice.companyEmail,
      });
      const result = await generateGenericPdf({ html, fileName: `PO_${poNumber}_${selectedSupplier.replace(/\s+/g, '_')}` });
      window.open(result.url, '_blank');
      toast.success('Purchase Order PDF generated');
    } catch (err) {
      toast.error('Failed to generate PDF');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="p-4 space-y-4 max-w-5xl mx-auto">
      {/* PO Setup */}
      <div className="bg-card rounded-lg border border-border/60 p-4 space-y-4">
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-4 h-4 text-primary" />
          <p className="text-sm font-semibold text-foreground">Generate Purchase Order</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Supplier</label>
            <Select value={selectedSupplier} onValueChange={setSelectedSupplier}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue placeholder="Select supplier..." />
              </SelectTrigger>
              <SelectContent>
                {suppliers.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">PO Number</label>
            <Input value={poNumber} onChange={e => setPoNumber(e.target.value)} className="h-9 text-xs" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Date</label>
            <Input type="date" value={poDate} onChange={e => setPoDate(e.target.value)} className="h-9 text-xs" />
          </div>
          <div>
            <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Delivery To</label>
            <Input value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)} placeholder="Site address..." className="h-9 text-xs" />
          </div>
        </div>
      </div>

      {/* PO Lines */}
      {!selectedSupplier ? (
        <div className="bg-card rounded-lg border border-border/60 p-8 text-center">
          <ShoppingCart className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">Select a supplier to see matching BOQ items.</p>
          <p className="text-[10px] text-muted-foreground mt-1">Only items with rates sourced from the selected supplier will appear.</p>
        </div>
      ) : poLines.length === 0 ? (
        <div className="bg-card rounded-lg border border-border/60 p-8 text-center">
          <FileText className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">No BOQ items are linked to <strong>{selectedSupplier}</strong>.</p>
          <p className="text-[10px] text-muted-foreground mt-1">Use the Price Database to import quotes and link items first.</p>
        </div>
      ) : (
        <>
          <div className="bg-card rounded-lg border border-border/60 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/40 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-[0.15em]">Purchase Order Items</p>
                <Badge variant="secondary" className="text-[9px]">{poLines.length} items</Badge>
              </div>
              {supplierQuote && (
                <span className="text-[10px] text-muted-foreground">Quote: {supplierQuote.quoteRef}</span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border/40 bg-muted/30">
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground w-8">#</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Description</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Size</th>
                    <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Qty</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Unit</th>
                    <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Rate (K)</th>
                    <th className="text-right px-3 py-2 font-semibold text-muted-foreground">Total (K)</th>
                  </tr>
                </thead>
                <tbody>
                  {poLines.map((line, i) => (
                    <tr key={i} className="border-b border-border/20 hover:bg-muted/20 transition-colors">
                      <td className="px-3 py-2 text-muted-foreground font-mono">{i + 1}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium text-foreground">{line.description}</span>
                        <span className="text-[9px] text-muted-foreground ml-1.5">({line.categoryLabel})</span>
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">{line.size || '—'}</td>
                      <td className="text-right px-3 py-2 font-mono text-foreground">{line.qty}</td>
                      <td className="px-3 py-2 text-muted-foreground">{line.unit}</td>
                      <td className="text-right px-3 py-2 font-mono text-foreground">{line.rate.toFixed(2)}</td>
                      <td className="text-right px-3 py-2 font-mono text-foreground font-medium">{CURRENCY_FORMAT(line.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals */}
            <div className="border-t border-border/60 px-4 py-3 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-mono font-medium text-foreground">{CURRENCY_FORMAT(poTotal)}</span>
              </div>
              {state.invoice.gstEnabled && (
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">GST (10%)</span>
                  <span className="font-mono text-foreground">{CURRENCY_FORMAT(gstAmount)}</span>
                </div>
              )}
              <Separator />
              <div className="flex justify-between text-sm font-bold">
                <span className="text-foreground">Grand Total</span>
                <span className="font-mono text-primary">{CURRENCY_FORMAT(poGrandTotal)}</span>
              </div>
            </div>
          </div>

          {/* Generate button */}
          <div className="flex justify-end gap-2">
            <Button onClick={generatePdf} disabled={isGenerating} className="gap-2">
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {isGenerating ? 'Generating...' : 'Download PO as PDF'}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

/* ═══════ PO HTML builder for PDF ═══════ */
function buildPOHtml(opts: {
  poNumber: string; poDate: string; deliveryAddress: string;
  lines: POLine[]; project: AppState['project']; supplier: string;
  supplierQuote?: SupplierQuote; poTotal: number; gstAmount: number;
  poGrandTotal: number; gstEnabled: boolean;
  companyName: string; companyAddress: string; companyPhone: string; companyEmail: string;
}): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fmt = (n: number) => `K ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const dateStr = (() => {
    try { return new Date(opts.poDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch { return opts.poDate; }
  })();

  const rows = opts.lines.map((l, i) => `
    <tr>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:center;color:#666;font-size:11px;">${i + 1}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px;">${esc(l.description)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px;">${esc(l.size || '—')}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:11px;">${l.qty}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:11px;">${esc(l.unit)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:11px;">${fmt(l.rate)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;font-size:11px;">${fmt(l.total)}</td>
    </tr>
  `).join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  @page { size: A4; margin: 20mm 15mm; }
  body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1a1a2e; margin: 0; padding: 0; font-size: 12px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; border-bottom: 3px solid #1a1a2e; padding-bottom: 16px; }
  .company { font-size: 18px; font-weight: 800; color: #1a1a2e; }
  .po-title { font-size: 22px; font-weight: 800; color: #c9a84c; text-align: right; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
  .box { background: #f8f9fa; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px; }
  .box-title { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: #4b5563; margin-bottom: 6px; }
  .box p { margin: 2px 0; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th { background: #1a1a2e; color: #fff; font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; padding: 8px; text-align: left; }
  th:nth-child(1) { text-align: center; }
  th:nth-child(4), th:nth-child(6), th:nth-child(7) { text-align: right; }
  .totals { margin-left: auto; width: 260px; }
  .totals tr td { padding: 6px 8px; font-size: 12px; }
  .totals .grand { font-size: 14px; font-weight: 800; border-top: 2px solid #1a1a2e; }
  .footer { margin-top: 40px; border-top: 1px solid #e5e7eb; padding-top: 12px; font-size: 9px; color: #4b5563; text-align: center; }
</style></head><body>
  <div class="header">
    <div>
      <div class="company">${esc(opts.companyName)}</div>
      ${opts.companyAddress ? `<p style="font-size:11px;margin:2px 0;color:#555;">${esc(opts.companyAddress)}</p>` : ''}
      ${opts.companyPhone ? `<p style="font-size:11px;margin:2px 0;color:#555;">${esc(opts.companyPhone)}</p>` : ''}
      ${opts.companyEmail ? `<p style="font-size:11px;margin:2px 0;color:#555;">${esc(opts.companyEmail)}</p>` : ''}
    </div>
    <div style="text-align:right;">
      <div class="po-title">PURCHASE ORDER</div>
      <p style="font-size:12px;margin:4px 0;"><strong>${esc(opts.poNumber)}</strong></p>
      <p style="font-size:11px;margin:2px 0;color:#555;">${esc(dateStr)}</p>
    </div>
  </div>

  <div class="grid">
    <div class="box">
      <div class="box-title">Supplier</div>
      <p style="font-weight:700;">${esc(opts.supplier)}</p>
      ${opts.supplierQuote?.supplierAddress ? `<p>${esc(opts.supplierQuote.supplierAddress)}</p>` : ''}
      ${opts.supplierQuote?.supplierPhone ? `<p>${esc(opts.supplierQuote.supplierPhone)}</p>` : ''}
      ${opts.supplierQuote?.supplierEmail ? `<p>${esc(opts.supplierQuote.supplierEmail)}</p>` : ''}
      ${opts.supplierQuote?.quoteRef ? `<p style="color:#4b5563;">Quote Ref: ${esc(opts.supplierQuote.quoteRef)}</p>` : ''}
    </div>
    <div class="box">
      <div class="box-title">Deliver To</div>
      <p style="font-weight:700;">${esc(opts.project.name || 'Project')}</p>
      <p>${esc(opts.deliveryAddress || opts.project.location || '—')}</p>
      <p>Client: ${esc(opts.project.client || '—')}</p>
      <p>Ref: ${esc(opts.project.referenceNo || '—')}</p>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:30px;">#</th>
        <th>Description</th>
        <th>Size</th>
        <th style="text-align:right;">Qty</th>
        <th>Unit</th>
        <th style="text-align:right;">Rate</th>
        <th style="text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <table class="totals">
    <tr>
      <td style="color:#666;">Subtotal</td>
      <td style="text-align:right;font-weight:600;">${fmt(opts.poTotal)}</td>
    </tr>
    ${opts.gstEnabled ? `<tr><td style="color:#666;">GST (10%)</td><td style="text-align:right;">${fmt(opts.gstAmount)}</td></tr>` : ''}
    <tr class="grand">
      <td>Grand Total</td>
      <td style="text-align:right;color:#c9a84c;">${fmt(opts.poGrandTotal)}</td>
    </tr>
  </table>

  <div style="margin-top:30px;">
    <p style="font-size:10px;color:#4b5563;margin-bottom:16px;">Authorised by: ___________________________&nbsp;&nbsp;&nbsp;&nbsp;Date: _______________</p>
  </div>

  <div class="footer">
    Generated by wXp · ${esc(opts.project.name || 'Project')} · ${esc(dateStr)}
  </div>
</body></html>`;
}
