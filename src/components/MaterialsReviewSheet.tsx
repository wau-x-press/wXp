import { AppState, CURRENCY_FORMAT } from '../types';

/** Read-only, print-ready review copy of the Materials List with handwritten comments space. */
const NAVY = '#1e3a5f';
const INK = '#111111';
const FONT = 'Arial, Helvetica, sans-serif';
const LINE = '#c9ced6';
const ITEM_RULE = '1px solid #6b7280';
const divider = `0.5px solid ${LINE}`;
const th: React.CSSProperties = { padding: '5px', textAlign: 'left', fontWeight: 700, color: '#1f2937', borderBottom: `1px solid ${NAVY}`, fontSize: '10px', whiteSpace: 'nowrap' };
const td: React.CSSProperties = { padding: '5px', borderBottom: ITEM_RULE, verticalAlign: 'top', fontSize: '11px', fontWeight: 500, color: INK, lineHeight: 1.35 };
const nowrap: React.CSSProperties = { ...td, whiteSpace: 'nowrap' };
// Two even writing lines inside a 14mm row
const writeLines = `linear-gradient(${LINE}, ${LINE}) 0 5mm / 100% 0.5px no-repeat, linear-gradient(${LINE}, ${LINE}) 0 10mm / 100% 0.5px no-repeat`;

const PRINT_CSS = `
@page { @bottom-center { content: "Page " counter(page) " of " counter(pages); font-family: Arial, Helvetica, sans-serif; font-size: 9px; color: #374151; } }
@media print { .review-table thead { display: table-header-group; } .review-table tr, .review-keep { page-break-inside: avoid; break-inside: avoid; } }`;

export default function MaterialsReviewSheet({ state, showPrices }: { state: AppState; showPrices: boolean }) {
  const cats = state.categories
    .map(cat => ({ cat, items: cat.items.filter(i => i.enabled && i.qty > 0) }))
    .filter(c => c.items.length > 0);
  const grand = cats.reduce((s, c) => s + c.items.reduce((a, i) => a + (i.total || 0), 0), 0);
  const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const p = state.project;
  const meta = [p.name || 'Untitled Project', p.client && `Client: ${p.client}`, p.date && `Date: ${p.date}`, p.referenceNo && `Ref: ${p.referenceNo}`].filter(Boolean).join('  ·  ');
  // Widths (%): #, desc, size, qty, unit, [rate, amount], comments
  const widths = showPrices ? [6, 25, 11, 6, 8, 8, 10, 26] : [6, 32, 13, 6, 8, 35];

  return (
    <div style={{ color: INK, fontFamily: FONT }}>
      <style>{PRINT_CSS}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, borderBottom: `1px solid ${NAVY}`, paddingBottom: 3, marginBottom: 6, fontSize: 10 }}>
        <div style={{ fontWeight: 600 }}>{meta}</div>
        <div style={{ whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 700, color: NAVY }}>Materials List — Review Copy</span>
          <span style={{ marginLeft: 8 }}>Issued {today}</span>
        </div>
      </div>

      {cats.map(({ cat, items }) => {
        const sub = items.reduce((a, i) => a + (i.total || 0), 0);
        return (
          <div key={cat.id} style={{ marginTop: 10 }}>
            <table className="review-table" style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
              <colgroup>{widths.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
              <thead>
                <tr><th colSpan={widths.length} style={{ background: NAVY, color: '#fff', textAlign: 'left', padding: '5px 8px', fontSize: 12, fontWeight: 700 }}>{cat.label}</th></tr>
                <tr>
                  <th style={th}>#</th>
                  <th style={th}>Description</th>
                  <th style={th}>Size / Spec</th>
                  <th style={{ ...th, textAlign: 'right' }}>Qty</th>
                  <th style={{ ...th, textAlign: 'center' }}>Unit</th>
                  {showPrices && <th style={{ ...th, textAlign: 'right' }}>Rate</th>}
                  {showPrices && <th style={{ ...th, textAlign: 'right' }}>Amount</th>}
                  <th style={{ ...th, borderLeft: divider }}>Comments / Changes</th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => (
                  <tr key={item.id} style={{ height: '14mm' }}>
                    <td style={{ ...nowrap, color: '#374151' }}>{item.displayNo}</td>
                    <td style={{ ...td, fontWeight: 600 }}>{item.description}</td>
                    <td style={td}>{item.size}</td>
                    <td style={{ ...nowrap, textAlign: 'right', fontWeight: 700 }}>{item.qty}</td>
                    <td style={{ ...nowrap, textAlign: 'center' }}>{item.unit}</td>
                    {showPrices && <td style={{ ...nowrap, textAlign: 'right' }}>{item.rate > 0 ? item.rate.toFixed(2) : '—'}</td>}
                    {showPrices && <td style={{ ...nowrap, textAlign: 'right', fontWeight: 600 }}>{CURRENCY_FORMAT(item.total || 0)}</td>}
                    <td style={{ ...td, padding: 0, borderLeft: divider, background: writeLines }} />
                  </tr>
                ))}
                {showPrices && (
                  <tr>
                    <td colSpan={6} style={{ ...td, textAlign: 'right', fontWeight: 700 }}>Subtotal</td>
                    <td style={{ ...nowrap, textAlign: 'right', fontWeight: 700 }}>{CURRENCY_FORMAT(sub)}</td>
                    <td style={{ ...td, borderLeft: divider }} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        );
      })}

      {showPrices && cats.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
          <div style={{ background: NAVY, color: '#fff', padding: '6px 14px', fontWeight: 700, fontSize: 12 }}>
            Materials Total: {CURRENCY_FORMAT(grand)}
          </div>
        </div>
      )}
      {cats.length === 0 && <p style={{ fontSize: 11 }}>No materials with quantities to review.</p>}

      <div className="review-keep" style={{ marginTop: 14, border: divider }}>
        <div style={{ background: NAVY, color: '#fff', padding: '5px 8px', fontSize: 12, fontWeight: 700 }}>Additional items / notes</div>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} style={{ height: '8mm', borderBottom: i < 7 ? divider : 'none' }} />
        ))}
      </div>

      <div className="review-keep" style={{ display: 'flex', gap: 24, marginTop: 18 }}>
        {['Reviewer Name', 'Signature', 'Date'].map(label => (
          <div key={label} style={{ flex: label === 'Date' ? 0.6 : 1 }}>
            <div style={{ height: '12mm', borderBottom: `0.5px solid #374151` }} />
            <div style={{ fontSize: 10, fontWeight: 700, color: '#1f2937', marginTop: 3 }}>{label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
