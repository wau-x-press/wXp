import { inkBlack } from './inkBlack';
import { z } from 'zod';
import { renderHtmlToPdf } from './renderHtml';

const lineItemSchema = z.object({
  id: z.string(),
  description: z.string(),
  comments: z.string(),
  fee: z.number(),
  total: z.number(),
});

const inputSchema = z.object({
  billFromName: z.string(),
  billFromAddress: z.string(),
  billFromContact: z.string(),
  billFromEmail: z.string(),
  billFromWhatsApp: z.string(),
  billToName: z.string(),
  billToAddress: z.string(),
  invoiceNo: z.string(),
  invoiceDate: z.string(),
  dueDate: z.string(),
  reference: z.string(),
  lineItems: z.array(lineItemSchema),
  payeeName: z.string(),
  accountNumber: z.string(),
  bankName: z.string(),
  amountDue: z.number(),
  notes: z.string(),
  footerTagline: z.string(),
  signature: z.string(),
  useDigitalSignature: z.boolean(),
  exportFileName: z.string(),
});

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeNum = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
};

function fmtK(n: number) {
  return `K ${safeNum(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(dateStr: string) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d.getTime())) return esc(dateStr);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function computeFileName(data: z.infer<typeof inputSchema>): string {
  const fmtDate = (dateStr: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
  };
  const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim();
  if (data.exportFileName && data.exportFileName.trim()) return clean(data.exportFileName);
  return [clean(data.billFromName || 'Landlord'), `Rental Invoice ${clean(data.invoiceNo || 'DRAFT')}`, clean(data.billToName || 'Tenant'), fmtDate(data.invoiceDate)].filter(Boolean).join(' - ');
}

const phoneSvg = (color: string) =>
  `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;

const whatsappSvg = (color: string) =>
  `<svg width="10" height="10" viewBox="0 0 24 24" fill="${color}"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>`;

const emailSvg = (color: string) =>
  `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>`;


export async function generateRentInvoicePdf(input: any): Promise<any> {
    const ri = input;
    const grandTotal = ri.lineItems.reduce((s, li) => s + safeNum(li.fee), 0);
    const sameNumber = !!(ri.billFromContact && ri.billFromWhatsApp && ri.billFromContact.replace(/\s/g, '') === ri.billFromWhatsApp.replace(/\s/g, ''));
    const fileName = computeFileName(ri);

    let headerContactHtml = '';
    if (sameNumber) {
      headerContactHtml = `<span style="display:inline-flex;align-items:center;gap:3px">${phoneSvg('#fff')} ${whatsappSvg('#fff')} ${esc(ri.billFromContact)} <span style="opacity:0.7">(Phone &amp; WhatsApp)</span></span>`;
    } else {
      if (ri.billFromContact) headerContactHtml += `<span style="display:inline-flex;align-items:center;gap:3px">${phoneSvg('#fff')} ${esc(ri.billFromContact)}</span>`;
      if (ri.billFromWhatsApp) headerContactHtml += `<span style="display:inline-flex;align-items:center;gap:3px">${whatsappSvg('#fff')} ${esc(ri.billFromWhatsApp)}</span>`;
    }
    if (ri.billFromEmail) headerContactHtml += `<span style="display:inline-flex;align-items:center;gap:3px">${emailSvg('#fff')} ${esc(ri.billFromEmail)}</span>`;

    let fromContactHtml = '';
    if (sameNumber) {
      fromContactHtml = `<p style="margin:0;color:#000000;display:flex;align-items:center;gap:4px">${phoneSvg('#0f2b46')} ${whatsappSvg('#0f2b46')} ${esc(ri.billFromContact)} <span style="color:#000000;font-size:9px">(Phone &amp; WhatsApp)</span></p>`;
    } else {
      if (ri.billFromContact) fromContactHtml += `<p style="margin:0;color:#000000;display:flex;align-items:center;gap:4px">${phoneSvg('#0f2b46')} ${esc(ri.billFromContact)}</p>`;
      if (ri.billFromWhatsApp) fromContactHtml += `<p style="margin:0;color:#000000;display:flex;align-items:center;gap:4px">${whatsappSvg('#0f2b46')} ${esc(ri.billFromWhatsApp)}</p>`;
    }
    if (ri.billFromEmail) fromContactHtml += `<p style="margin:0;color:#000000;display:flex;align-items:center;gap:4px">${emailSvg('#0f2b46')} ${esc(ri.billFromEmail)}</p>`;

    const fromAddressHtml = ri.billFromAddress ? ri.billFromAddress.split('\n').map(line => `<p style="margin:0;color:#000000">${esc(line)}</p>`).join('') : '';
    const toAddressHtml = ri.billToAddress ? ri.billToAddress.split('\n').map(line => `<p style="margin:0;color:#000000">${esc(line)}</p>`).join('') : '';

    const rowsHtml = ri.lineItems.map((li, i) => {
      const bg = i % 2 === 0 ? '#fff' : '#f7f5f2';
      return `<tr style="background:${bg};border-bottom:1px solid #ebe8e3;border-left:3px solid #c9a84c">
        <td style="padding:10px 6px;text-align:center;color:#000000;font-size:10px;font-weight:600">${String(i + 1).padStart(2, '0')}</td>
        <td style="padding:10px 10px;font-weight:600">${esc(li.description)}</td>
        <td style="padding:10px 10px;text-align:center;color:#000000;font-style:${li.comments ? 'normal' : 'italic'};font-size:10.5px">${esc(li.comments || '—')}</td>
        <td style="padding:10px 10px;text-align:right;font-family:'Outfit','Helvetica Neue',sans-serif;font-variant-numeric:tabular-nums;font-size:11px;color:#000000">${fmtK(safeNum(li.fee))}</td>
        <td style="padding:10px 12px;text-align:right;font-family:'Outfit','Helvetica Neue',sans-serif;font-variant-numeric:tabular-nums;font-size:11px;font-weight:700">${fmtK(safeNum(li.fee))}</td>
      </tr>`;
    }).join('');

    let paymentHtml = '';
    if (ri.payeeName) paymentHtml += `<p style="margin:0">Payee: <strong style="color:#000000">${esc(ri.payeeName)}</strong></p>`;
    if (ri.accountNumber) paymentHtml += `<p style="margin:0">Account Number: <strong style="color:#000000">${esc(ri.accountNumber)}</strong></p>`;
    if (ri.bankName) paymentHtml += `<p style="margin:0">Bank: <strong style="color:#000000">${esc(ri.bankName)}</strong></p>`;

    const notesHtml = ri.notes ? `
      <div style="margin-bottom:12px;padding:10px 14px;background:#faf9f7;border-radius:5px;border-left:4px solid #c9a84c">
        <h4 style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;font-size:9px;color:#0f2b46;margin-bottom:3px;text-transform:uppercase;letter-spacing:1.6px">Notes</h4>
        <p style="font-size:9.5px;color:#000000;white-space:pre-line;line-height:1.6;margin:0">${esc(ri.notes)}</p>
      </div>` : '';

    const signatureHtml = ri.useDigitalSignature && ri.signature
      ? `<div style="margin-bottom:4px;display:flex;justify-content:center"><img src="${esc(ri.signature)}" style="height:auto;max-height:40px;max-width:120px;object-fit:contain" /></div>`
      : '<div style="height:32px"></div>';

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;700&family=Montserrat:wght@400;600;700&family=Outfit:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; font-family: 'Montserrat', 'Helvetica Neue', sans-serif; color: #000000; font-size: 11px; line-height: 1.45; }
    .page { width: 210mm; height: 297mm; margin: 0; padding: 0; background: #fff; display: flex; flex-direction: column; overflow: hidden; }
    .section-title { font-family: 'Cormorant Garamond', Georgia, serif; font-weight: 700; font-size: 9px; color: #0f2b46; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 1.6px; }
  </style>
</head>
<body>
  <div class="page">
    <div style="position:relative;overflow:hidden;background:#0f2b46;padding:20px 32px 40px;color:#fff;flex-shrink:0">
      <svg viewBox="0 0 1200 80" preserveAspectRatio="none" style="position:absolute;bottom:-1px;left:0;width:100%;height:36px"><path d="M0,40 C200,80 400,0 600,40 C800,80 1000,0 1200,40 L1200,80 L0,80 Z" fill="#fff" /></svg>
      <div style="position:absolute;bottom:34px;left:0;width:100%;height:2px;background:linear-gradient(90deg, transparent 5%, #c9a84c 30%, #c9a84c 70%, transparent 95%);opacity:0.4"></div>
      <div style="position:absolute;top:0;right:0;width:100px;height:100px;overflow:hidden"><div style="position:absolute;top:-35px;right:-35px;width:100px;height:100px;background:#c9a84c;border-radius:50%;opacity:0.15"></div><div style="position:absolute;top:-18px;right:-18px;width:50px;height:50px;background:#c9a84c;border-radius:50%;opacity:0.25"></div></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;position:relative;z-index:1">
        <div>
          <p style="margin:0;font-size:18px;font-weight:700;letter-spacing:0.5px">${esc(ri.billFromName || 'Property Management')}</p>
          <div style="display:flex;gap:12px;margin-top:4px;font-size:9px;opacity:0.75;flex-wrap:wrap">${headerContactHtml}</div>
        </div>
        <div style="text-align:right">
          <h1 style="font-family:'Cormorant Garamond',Georgia,serif;font-size:28px;font-weight:700;margin:0;letter-spacing:3px;text-transform:uppercase">RENTAL INVOICE</h1>
          <div style="width:60px;height:2.5px;background:#c9a84c;margin-left:auto;margin-top:5px;border-radius:2px"></div>
          <p style="margin:6px 0 0;font-size:10px;opacity:0.8;font-family:'Outfit','Helvetica Neue',sans-serif;font-variant-numeric:tabular-nums">#${esc(ri.invoiceNo || '—')}</p>
        </div>
      </div>
    </div>
    <div style="flex:1;padding:18px 32px 12px;display:flex;flex-direction:column">
      <div style="display:flex;justify-content:space-between;margin-bottom:18px;gap:16px">
        <div style="flex:1"><h4 class="section-title">From</h4><div style="padding:10px 12px;background:#faf9f7;border-radius:5px;border-left:3px solid #c9a84c;font-size:10px;line-height:1.7"><p style="margin:0;font-weight:700;font-size:11px;color:#0f2b46">${esc(ri.billFromName)}</p>${fromAddressHtml}${fromContactHtml}</div></div>
        <div style="flex:1"><h4 class="section-title">Bill To</h4><div style="padding:10px 12px;background:#faf9f7;border-radius:5px;border-left:3px solid #163d5e;font-size:10px;line-height:1.7"><p style="margin:0;font-weight:700;font-size:11px;color:#0f2b46">${esc(ri.billToName)}</p>${toAddressHtml}</div></div>
        <div style="min-width:140px"><h4 class="section-title">Invoice Details</h4><div style="font-size:10px;line-height:2"><p style="margin:0"><span style="color:#000000">Invoice No:</span> <strong style="color:#0f2b46">${esc(ri.invoiceNo)}</strong></p><p style="margin:0"><span style="color:#000000">Date:</span> <strong>${formatDate(ri.invoiceDate)}</strong></p><p style="margin:0"><span style="color:#000000">Due:</span> <strong>${formatDate(ri.dueDate)}</strong></p><p style="margin:0"><span style="color:#000000">Ref:</span> <strong>${esc(ri.reference || '—')}</strong></p></div></div>
      </div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:2px;font-size:11.5px"><thead><tr style="background:#0f2b46;color:#fff"><th style="text-align:center;padding:10px 6px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px;width:32px">#</th><th style="text-align:left;padding:10px 10px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px">Description</th><th style="text-align:center;padding:10px 10px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px">Comments</th><th style="text-align:right;padding:10px 10px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px;width:90px">Fee (K)</th><th style="text-align:right;padding:10px 12px;font-weight:600;font-size:9px;text-transform:uppercase;letter-spacing:1px;width:100px">Total (K)</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <div style="display:flex;justify-content:flex-end;margin-bottom:18px"><div style="width:260px"><div style="display:flex;justify-content:space-between;padding:8px 12px;border-bottom:1px solid #e8e5e0;font-size:10px"><span style="color:#000000">Subtotal</span><span style="font-family:'Outfit','Helvetica Neue',sans-serif;font-variant-numeric:tabular-nums;font-weight:600">${fmtK(grandTotal)}</span></div><div style="display:flex;justify-content:space-between;padding:10px 12px;background:#0f2b46;color:#fff;border-radius:0 0 5px 5px;font-size:13px"><span style="font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;text-transform:uppercase;letter-spacing:1px">Total Due</span><span style="font-family:'Outfit','Helvetica Neue',sans-serif;font-variant-numeric:tabular-nums;font-weight:700;color:#d4b86a">${fmtK(safeNum(ri.amountDue) || grandTotal)}</span></div></div></div>
      <div style="margin-bottom:16px;padding:12px 14px;background:#f7f5f2;border-radius:5px;border-left:4px solid #c9a84c"><h4 class="section-title">Payment Advice</h4><div style="font-size:10px;color:#000000;line-height:2">${paymentHtml}</div></div>
      ${notesHtml}
      <div style="display:flex;justify-content:flex-end;margin-top:auto;margin-bottom:4px"><div style="text-align:center;width:260px;display:flex;flex-direction:column;align-items:center">${signatureHtml}<div style="border-bottom:0.5px solid #0f2b46;margin-bottom:5px;width:145px"></div><p style="margin:0;font-size:8.5px;font-weight:700;color:#0f2b46;text-transform:uppercase;letter-spacing:1.2px">Authorized Signature</p><p style="margin:2px 0 0;font-size:9.5px;font-weight:600;color:#0f2b46">${esc(ri.billFromName || 'Landlord')}</p></div></div>
    </div>
    <div style="background:#0f2b46;padding:12px 32px 6px;color:#fff;position:relative;overflow:hidden;flex-shrink:0;margin-top:auto">
      <svg viewBox="0 0 1200 40" preserveAspectRatio="none" style="position:absolute;top:-1px;left:0;width:100%;height:16px"><path d="M0,40 C300,0 600,40 900,0 C1050,20 1150,40 1200,40 L1200,0 L0,0 Z" fill="#fff" /></svg>
      <div style="position:absolute;top:14px;left:0;width:100%;height:2px;background:linear-gradient(90deg, transparent 5%, #c9a84c 30%, #c9a84c 70%, transparent 95%);opacity:0.4"></div>
      <div style="display:flex;justify-content:center;align-items:center;position:relative;z-index:1;padding-top:10px"><div style="text-align:center"><p style="margin:0;font-size:12px;font-family:'Cormorant Garamond',Georgia,serif;font-weight:700;color:#d4b86a">${esc(ri.footerTagline || 'Thank you for your business!')}</p>${ri.billFromContact ? `<p style="margin:2px 0 0;font-size:8px;opacity:0.6">${esc(ri.billFromContact)}</p>` : ''}</div></div>
    </div>
  </div>
</body>
</html>`;

    const { url } = await renderHtmlToPdf(inkBlack(html), `${fileName}.pdf`);
    return { url, fileName: `${fileName}.pdf` };
}
