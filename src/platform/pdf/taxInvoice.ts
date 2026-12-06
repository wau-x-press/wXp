import { inkBlack } from './inkBlack';
import { z } from 'zod';
import { renderHtmlToPdf } from './renderHtml';

const inputSchema = z.object({
  plain: z.boolean().optional(),
  invoice: z.object({
    companyName: z.string(),
    companyAddress: z.string(),
    companyPhone: z.string(),
    companyEmail: z.string(),
    invoiceNo: z.string(),
    invoiceDate: z.string(),
    lineItems: z.array(z.object({ id: z.string(), description: z.string(), percentage: z.number(), amount: z.number() })),
    notes: z.string(),
    useDefaultBranding: z.boolean(),
    customLogoUrl: z.string(),
    accountName: z.string(),
    accountNumber: z.string(),
    bankName: z.string(),
    bankBranch: z.string(),
    gstEnabled: z.boolean(),
    percentageBase: z.enum(['project', 'materials']),
    showPayments: z.boolean(),
    paymentsReceived: z.array(z.object({ id: z.string(), description: z.string(), amount: z.number(), date: z.string() })),
    signature: z.string(),
    useDigitalSignature: z.boolean(),
    extraCharges: z.array(z.object({ id: z.string(), description: z.string(), amount: z.number(), billNow: z.boolean(), note: z.string().optional() })).optional(),
    showFeeBasis: z.boolean().optional(),
  }),
  project: z.object({
    name: z.string(),
    client: z.string(),
    contractor: z.string(),
    location: z.string(),
    referenceNo: z.string(),
  }),
  base: z.number(),
});

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safeNum = (n: unknown) => { const v = Number(n); return Number.isFinite(v) ? v : 0; };
function fmtK(n: number) { return `K ${safeNum(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function formatDate(dateStr: string) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d.getTime())) return esc(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}


export async function generateTaxInvoicePdf(input: any): Promise<any> {
    const { invoice: inv, project, base } = input;
    const plain = !!input.plain; // inside the Final Package: no navy bands, the package adds its own header/footer
    const subtotal = inv.lineItems.reduce((s, li) => s + Math.round((safeNum(li.percentage) / 100) * safeNum(base) * 100) / 100, 0);
    const totalPercent = inv.lineItems.reduce((s, li) => s + safeNum(li.percentage), 0);
    const extras = (inv.extraCharges || []).filter(e => e.description.trim() || e.amount);
    const billNow = extras.filter(e => e.billNow);
    const later = extras.filter(e => !e.billNow);
    const extrasNow = billNow.reduce((s, e) => s + safeNum(e.amount), 0);
    const pctSubtotal = subtotal;
    const gst = 0; // not GST-registered
    const totalDue = pctSubtotal + extrasNow + gst;
    const totalPayments = (inv.paymentsReceived || []).reduce((s, p) => s + Math.abs(safeNum(p.amount)), 0);
    const balanceOwing = totalDue - totalPayments;
    const hasPayments = inv.showPayments && (inv.paymentsReceived || []).length > 0;
    const baseLabel = inv.percentageBase === 'materials' ? 'Materials Cost' : 'Total Project Cost';

    const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim();
    const fileName = [clean(inv.companyName || 'wXp'), `Invoice ${clean(inv.invoiceNo || 'DRAFT')}`, clean(project.client || 'Client')].filter(Boolean).join(' - ');

    const rowsHtml = inv.lineItems.map((li, i) => {
      const bg = i % 2 === 0 ? '#fff' : '#f7f5f2';
      const amt = Math.round((safeNum(li.percentage) / 100) * safeNum(base) * 100) / 100;
      return `<tr style="background:${bg};border-bottom:1px solid #ebe8e3;border-left:3px solid ${i === 0 ? '#c9a84c' : 'transparent'}">
        <td style="padding:11px 8px;text-align:center;color:#000000;font-size:10px;font-weight:600">${String(i + 1).padStart(2, '0')}</td>
        <td style="padding:11px 12px;font-weight:500">${esc(li.description)}</td>
        <td style="padding:11px 12px;text-align:right;font-family:'Montserrat','Helvetica Neue',sans-serif;font-size:10.5px;color:#000000">${safeNum(li.percentage).toFixed(2)}% of ${fmtK(safeNum(base))}</td>
        <td style="padding:11px 14px;text-align:right;font-family:'Montserrat','Helvetica Neue',sans-serif;font-size:11px;font-weight:600">${fmtK(amt)}</td>
      </tr>`;
    }).join('') + billNow.map((e, j) => {
      const i = inv.lineItems.length + j;
      return `<tr style="background:${i % 2 === 0 ? '#fff' : '#f7f5f2'};border-bottom:1px solid #ebe8e3">
        <td style="padding:11px 8px;text-align:center;font-size:10px;font-weight:600">${String(i + 1).padStart(2, '0')}</td>
        <td style="padding:11px 12px;font-weight:500">${esc(e.description)}${e.note ? `<div style="font-size:9.5px;font-weight:400">${esc(e.note)}</div>` : ''}</td>
        <td style="padding:11px 12px;text-align:right;font-size:10.5px">Fixed fee</td>
        <td style="padding:11px 14px;text-align:right;font-size:11px;font-weight:600">${fmtK(safeNum(e.amount))}</td>
      </tr>`;
    }).join('');

    const laterHtml = later.length ? `<div style="margin-bottom:20px;padding:12px 16px;border:1px dashed #0f2b46;border-radius:6px">
      <h4 style="font-weight:700;font-size:10px;color:#0f2b46;margin:0 0 8px;text-transform:uppercase;letter-spacing:1.5px">Provisional — To Be Invoiced Later (not included above)</h4>
      ${later.map(e => `<div style="display:flex;justify-content:space-between;gap:12px;font-size:10.5px;padding:3px 0"><span><strong>${esc(e.description)}</strong>${e.note ? ` — ${esc(e.note)}` : ''}</span><span style="font-weight:600;white-space:nowrap">${safeNum(e.amount) > 0 ? fmtK(safeNum(e.amount)) : 'TBA'}</span></div>`).join('')}
    </div>` : '';
    const feeBasisHtml = inv.showFeeBasis === false ? '' : `<p style="margin:0 0 18px;font-size:9.5px;line-height:1.6">Percentage fees are calculated on the ${esc(baseLabel)} of ${fmtK(safeNum(base))}.${totalPayments > 0 ? ' Payments already received are credited against this scope.' : ''} Additional work or revisions outside this scope are billed separately.</p>`;

    let bankHtml = '';
    if (inv.bankName) bankHtml += `<p style="margin:0">Bank: <strong style="color:#000000">${esc(inv.bankName)}</strong></p>`;
    if (inv.bankBranch) bankHtml += `<p style="margin:0">Branch: <strong style="color:#000000">${esc(inv.bankBranch)}</strong></p>`;
    if (inv.accountName) bankHtml += `<p style="margin:0">A/C Name: <strong style="color:#000000">${esc(inv.accountName)}</strong></p>`;
    if (inv.accountNumber) bankHtml += `<p style="margin:0">A/C Number: <strong style="color:#000000">${esc(inv.accountNumber)}</strong></p>`;

    const signatureHtml = inv.useDigitalSignature && inv.signature
      ? `<div style="margin-bottom:4px;display:flex;justify-content:center"><img src="${esc(inv.signature)}" style="height:auto;max-height:40px;max-width:120px;object-fit:contain" /></div>`
      : '<div style="height:40px"></div>';

    let paymentsHtml = '';
    if (hasPayments) {
      const payRows = (inv.paymentsReceived || []).map((p, i) =>
        `<tr style="border-bottom:1px solid #e0ddd8;background:${i % 2 === 0 ? '#fff' : 'transparent'}"><td style="padding:8px">${esc(p.description)}</td><td style="padding:8px;text-align:center;color:#000000">${formatDate(p.date)}</td><td style="padding:8px;text-align:right;font-family:'Montserrat','Helvetica Neue',sans-serif;font-weight:500;color:#c0392b">− ${fmtK(Math.abs(safeNum(p.amount)))}</td></tr>`
      ).join('');
      paymentsHtml = `<div style="margin-bottom:20px;padding:14px 16px;background:#f7f5f2;border-radius:6px;border:1px solid #e8e5e0">
        <h4 style="font-family:serif;font-weight:700;font-size:10px;color:#0f2b46;margin-bottom:10px;text-transform:uppercase;letter-spacing:1.8px">Less Payments Received</h4>
        <table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr style="border-bottom:2px solid #0f2b46"><th style="text-align:left;padding:6px 8px;font-size:9px;text-transform:uppercase;color:#000000">Description</th><th style="text-align:center;padding:6px 8px;font-size:9px;text-transform:uppercase;color:#000000;width:100px">Date</th><th style="text-align:right;padding:6px 8px;font-size:9px;text-transform:uppercase;color:#000000;width:120px">Amount (K)</th></tr></thead><tbody>${payRows}</tbody><tfoot><tr style="border-top:2px solid #ccc"><td colspan="2" style="padding:10px 8px;text-align:right;font-weight:700;font-size:12px;color:#0f2b46">Total Payments</td><td style="padding:10px 8px;text-align:right;font-family:'Montserrat','Helvetica Neue',sans-serif;font-weight:700;font-size:12px;color:#c0392b">− ${fmtK(totalPayments)}</td></tr></tfoot></table>
        <div style="display:flex;justify-content:flex-end;margin-top:8px"><div style="padding:10px 16px;background:#0f2b46;color:#fff;border-radius:6px;display:flex;gap:24px;align-items:center"><span style="font-family:serif;font-weight:700;font-size:13px;text-transform:uppercase;letter-spacing:1px">Balance Owing</span><span style="font-family:'Montserrat','Helvetica Neue',sans-serif;font-weight:700;font-size:14px;color:#d4b86a">${fmtK(balanceOwing)}</span></div></div>
      </div>`;
    }

    const html = `<!doctype html>
<html><head><meta charset="utf-8" />
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;700&family=Montserrat:wght@400;600;700&family=Outfit:wght@400;600;700&display=swap" rel="stylesheet" />
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { margin:0; padding:0; font-family:'Montserrat','Helvetica Neue',sans-serif; color:#000000; font-size:11.5px; line-height:1.5; }
  @font-face { font-family: num; src: local('Outfit'), local('Helvetica Neue'); }
  @font-face { font-family: serif; src: local('Cormorant Garamond'), local('Georgia'); }
  .page { width:210mm; height:297mm; margin:0; padding:0; background:#fff; display:flex; flex-direction:column; overflow:hidden; }
</style></head><body><div class="page">
  <div style="position:relative;overflow:hidden;${plain ? 'background:#fff;padding:32px 36px 16px;color:#0f2b46;border-bottom:2px solid #0f2b46;margin:0 36px 24px;padding-left:0;padding-right:0' : 'background:#0f2b46;padding:32px 36px 48px;color:#fff'};flex-shrink:0">
    ${plain ? '' : `<svg viewBox="0 0 1200 80" preserveAspectRatio="none" style="position:absolute;bottom:-1px;left:0;width:100%;height:40px"><path d="M0,40 C200,80 400,0 600,40 C800,80 1000,0 1200,40 L1200,80 L0,80 Z" fill="#fff" /></svg>`}
    <div style="position:absolute;top:0;right:0;width:120px;height:120px;overflow:hidden"><div style="position:absolute;top:-40px;right:-40px;width:120px;height:120px;background:#c9a84c;border-radius:50%;opacity:0.15"></div><div style="position:absolute;top:-20px;right:-20px;width:60px;height:60px;background:#c9a84c;border-radius:50%;opacity:0.25"></div></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;position:relative;z-index:1">
      <div>
        <div style="margin-bottom:4px"><span style="font-size:26px;font-weight:800;letter-spacing:-0.5px"><span style="opacity:0.6">w</span>X<span style="opacity:0.6">p</span></span></div>
        <p style="margin:0;font-size:12px;font-weight:600;opacity:0.95">${esc(inv.companyName || 'wXp')}</p>
        <p style="margin:2px 0 0;font-size:10px;opacity:0.7">Drafting / QS / Estimating / PM</p>
      </div>
      <div style="text-align:right">
        <h1 style="font-family:'Cormorant Garamond',Georgia,serif;font-size:32px;font-weight:700;margin:0;letter-spacing:3px;text-transform:uppercase">INVOICE</h1>
        <div style="width:70px;height:3px;background:#c9a84c;margin-left:auto;margin-top:6px;border-radius:2px"></div>
        <p style="margin:8px 0 0;font-size:11px;opacity:0.8;font-family:'Outfit','Helvetica Neue',sans-serif">#${esc(inv.invoiceNo)}</p>
      </div>
    </div>
  </div>
  <div style="flex:1;padding:24px 36px 20px;display:flex;flex-direction:column">
    <div style="display:flex;justify-content:space-between;margin-bottom:24px;gap:24px">
      <div style="flex:1"><h4 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;font-size:10px;color:#0f2b46;margin-bottom:8px;text-transform:uppercase;letter-spacing:1.8px">From</h4><div style="padding:12px 14px;background:#faf9f7;border-radius:6px;border-left:3px solid #c9a84c;font-size:11px;line-height:1.8"><p style="margin:0;font-weight:700;font-size:12px;color:#0f2b46">${esc(inv.companyName || 'wXp')}</p>${inv.companyAddress ? `<p style="margin:0;color:#000000">${esc(inv.companyAddress)}</p>` : ''}${inv.companyPhone ? `<p style="margin:0;color:#000000">📞 ${esc(inv.companyPhone)}</p>` : ''}${inv.companyEmail ? `<p style="margin:0;color:#000000">✉ ${esc(inv.companyEmail)}</p>` : ''}</div></div>
      <div style="flex:1"><h4 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;font-size:10px;color:#0f2b46;margin-bottom:8px;text-transform:uppercase;letter-spacing:1.8px">Billing To</h4><div style="padding:12px 14px;background:#faf9f7;border-radius:6px;border-left:3px solid #163d5e;font-size:11px;line-height:1.8"><p style="margin:0;font-weight:700;font-size:12px;color:#0f2b46">${esc(project.client || '—')}</p>${project.location ? `<p style="margin:0;color:#000000">📍 ${esc(project.location)}</p>` : ''}${project.name ? `<p style="margin:0;color:#000000">Project: ${esc(project.name)}</p>` : ''}</div></div>
      <div style="min-width:150px"><h4 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;font-size:10px;color:#0f2b46;margin-bottom:8px;text-transform:uppercase;letter-spacing:1.8px">Invoice Details</h4><div style="font-size:11px;line-height:2.2"><p style="margin:0"><span style="color:#000000">Invoice No:</span> <strong style="color:#0f2b46">${esc(inv.invoiceNo)}</strong></p><p style="margin:0"><span style="color:#000000">Date:</span> <strong>${formatDate(inv.invoiceDate)}</strong></p><p style="margin:0"><span style="color:#000000">Ref:</span> <strong>${esc(project.referenceNo || '—')}</strong></p></div></div>
    </div>
    <div style="margin-bottom:20px;padding:10px 16px;background:linear-gradient(135deg, #faf9f7 0%, #f0ede8 100%);border-radius:6px;font-size:11px;border-left:4px solid #c9a84c;display:flex;justify-content:space-between;align-items:center"><span style="color:#000000;font-weight:500">${esc(baseLabel)} (Reference)</span><span style="font-weight:700;font-family:'Outfit','Helvetica Neue',sans-serif;font-size:13px;color:#0f2b46">${fmtK(safeNum(base))}</span></div>
    <table style="width:100%;border-collapse:collapse;margin-bottom:4px;font-size:11px"><thead><tr style="background:#0f2b46;color:#fff"><th style="text-align:center;padding:11px 8px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px;width:36px">#</th><th style="text-align:left;padding:11px 12px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px">Description</th><th style="text-align:right;padding:11px 12px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px;width:150px">Basis</th><th style="text-align:right;padding:11px 14px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px;width:120px">Amount (K)</th></tr></thead><tbody>${rowsHtml}</tbody></table>
    <div style="display:flex;justify-content:flex-end;margin-bottom:20px"><div style="width:280px">
      <div style="display:flex;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #e8e5e0;font-size:11px"><span style="color:#000000">Total Percentages</span><span style="font-family:'Outfit',sans-serif;font-weight:600">${totalPercent.toFixed(2)}%</span></div>
      <div style="display:flex;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #e8e5e0;font-size:11px"><span style="color:#000000">Subtotal</span><span style="font-family:'Outfit',sans-serif;font-weight:600">${fmtK(pctSubtotal + extrasNow)}</span></div>
            <div style="display:flex;justify-content:space-between;padding:13px 14px;background:#0f2b46;color:#fff;border-radius:0 0 6px 6px;font-size:14px"><span style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;text-transform:uppercase;letter-spacing:1px">Total Due</span><span style="font-family:'Outfit',sans-serif;font-weight:700;color:#d4b86a">${fmtK(totalDue)}</span></div>
      <div style="padding:6px 2px 0;font-size:9.5px;color:#000000;text-align:right">Not registered for GST. No GST has been charged.</div>
    </div></div>
    ${feeBasisHtml}
    ${paymentsHtml}
    ${laterHtml}
    ${bankHtml ? `<div style="display:flex;gap:20px;margin-bottom:24px"><div style="flex:1;padding:14px 16px;background:#f7f5f2;border-radius:6px;border-left:4px solid #c9a84c"><h4 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;font-size:10px;color:#0f2b46;margin-bottom:8px;text-transform:uppercase;letter-spacing:1.8px">Payment Details</h4><div style="font-size:11px;color:#000000;line-height:2.2">${bankHtml}</div></div>${inv.notes ? `<div style="flex:1;padding:14px 16px;background:#f7f5f2;border-radius:6px;border-left:4px solid #163d5e"><h4 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;font-size:10px;color:#0f2b46;margin-bottom:8px;text-transform:uppercase;letter-spacing:1.8px">Terms &amp; Conditions</h4><p style="font-size:10.5px;color:#000000;white-space:pre-line;line-height:1.7;margin:0">${esc(inv.notes)}</p></div>` : ''}</div>` : ''}
    <div style="display:flex;justify-content:flex-end;margin-top:auto;margin-bottom:20px"><div style="text-align:center;width:260px;display:flex;flex-direction:column;align-items:center">${signatureHtml}<div style="border-bottom:0.5px solid #0f2b46;margin-bottom:5px;width:145px"></div><p style="margin:0;font-size:10px;font-weight:700;color:#0f2b46;text-transform:uppercase;letter-spacing:1.5px">Authorized Signature</p><p style="margin:2px 0 0;font-size:9px;color:#000000">${esc(inv.companyName || 'wXp')}</p></div></div>
  </div>
  ${plain ? '' : `  <div style="background:#0f2b46;padding:18px 36px;color:#fff;position:relative;overflow:hidden;flex-shrink:0;margin-top:auto">
    <svg viewBox="0 0 1200 40" preserveAspectRatio="none" style="position:absolute;top:-1px;left:0;width:100%;height:20px"><path d="M0,40 C300,0 600,40 900,0 C1050,20 1150,40 1200,40 L1200,0 L0,0 Z" fill="#fff" /></svg>
    <div style="display:flex;justify-content:space-between;align-items:center;position:relative;z-index:1;padding-top:8px">
      <div><p style="margin:0;font-size:13px;font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;color:#d4b86a">Thank you for your business!</p><p style="margin:3px 0 0;font-size:9px;opacity:0.6">${inv.companyEmail ? esc(inv.companyEmail) : ''}${inv.companyEmail && inv.companyPhone ? ' • ' : ''}${inv.companyPhone ? esc(inv.companyPhone) : ''}</p></div>
      <div style="text-align:right"><p style="margin:0;font-size:9px;opacity:0.5">${inv.useDefaultBranding ? 'wXp' : esc(inv.companyName)}</p></div>
    </div>
  </div>
`}
</div></body></html>`;

    const { url } = await renderHtmlToPdf(inkBlack(html), `${fileName}.pdf`);
    return { url, fileName: `${fileName}.pdf` };
}
