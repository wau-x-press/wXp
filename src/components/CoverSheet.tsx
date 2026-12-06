import type { KeyboardEvent } from 'react';
import { useEffect, useRef, CSSProperties, ReactNode } from 'react';
import { AppState, CoverArea, CoverSettings, PaperSize, coverPageDims, resolveCoverSettings } from '../types';
import { mergedDrawings } from '../lib/sketchDrawings';

/**
 * The one cover page used everywhere: the Cover editor, Print Preview, Split View and the PDF.
 * Inline styles only, so the printed page and PDF match the preview exactly.
 */
interface Props {
  state: AppState;
  paperSize: PaperSize;
  /** Editor-only: outline this area */
  highlight?: CoverArea | null;
  /** Editor-only: clicking an area of the page */
  onAreaClick?: (a: CoverArea) => void;
  /** Editor-only: drag / zoom the render */
  onRenderChange?: (r: CoverSettings['render']) => void;
}

const serif = "'Cormorant Garamond', Georgia, serif";
const sans = "'Montserrat', 'Helvetica Neue', sans-serif";
const numFont = "'Outfit', 'Helvetica Neue', sans-serif";
const navy = '#0f2b46', navyMid = '#163d5e', gold = '#c9a84c', goldLight = '#d4b86a', cream = '#f7f5f2';

interface Theme { fg: string; muted: string; label: string; accent: string; strong: string; panel: string; rule: string; dark: boolean }
const THEMES: Record<CoverSettings['layout'], Theme> = {
  classic: { fg: '#ececec', muted: '#e8e8e8', label: goldLight, accent: gold, strong: goldLight, panel: `${navyMid}88`, rule: navyMid, dark: true },
  fullbleed: { fg: '#f5f5f5', muted: '#ebebeb', label: goldLight, accent: gold, strong: '#fff', panel: 'rgba(10,25,40,0.55)', rule: 'rgba(255,255,255,0.15)', dark: true },
  minimal: { fg: '#333', muted: '#888', label: '#111', accent: '#111', strong: '#111', panel: '#f4f4f4', rule: '#e2e2e2', dark: false },
};

export default function CoverSheet({ state, paperSize, highlight, onAreaClick, onRenderChange }: Props) {
  const cp = state.coverPage;
  const cs = resolveCoverSettings(cp);
  const { show } = cs;
  const t = THEMES[cs.layout];
  const dims = coverPageDims(paperSize, cs.orientation);
  const portrait = cs.orientation === 'portrait';
  const s = (paperSize === 'A3' ? 1 : 0.8) * (portrait ? 0.9 : 1);
  const px = (v: number) => `${Math.round(v * s)}px`;
  const bindLeft = '15mm', bindRight = '8mm';
  const padX = `0 calc(${bindRight} + ${px(10)}) 0 calc(${bindLeft} + ${px(10)})`;
  const drawings = show.drawings ? mergedDrawings(state) : [];
  const maxRows = portrait ? (paperSize === 'A3' ? 10 : 8) : paperSize === 'A3' ? 8 : 6;
  const hasImage = show.render && !!cp.renderImageUrl;
  const hasContact = show.contact && !!(cp.contactPhone || cp.contactEmail || cp.contactAddress);
  const hasDescription = show.description && !!cp.projectDescription;
  const company = cp.companyName || 'wXp';
  const interactive = !!onAreaClick;

  const Area = ({ area, style, children }: { area: CoverArea; style?: CSSProperties; children: ReactNode }) => (
    <div data-cover-area={area}
      onClick={interactive ? e => { e.stopPropagation(); onAreaClick!(area); } : undefined}
      {...(interactive ? { role: 'button', tabIndex: 0, 'aria-label': `Edit ${area}`, onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); onAreaClick!(area); } } } : {})}
      style={{ ...style, ...(interactive ? { cursor: 'pointer' } : {}), ...(highlight === area ? { outline: `2px dashed ${t.dark ? gold : '#2563eb'}`, outlineOffset: '3px', borderRadius: '2px' } : {}) }}>
      {children}
    </div>
  );

  const H = ({ children }: { children: ReactNode }) => (
    <h4 style={{ fontFamily: serif, fontWeight: 700, fontSize: px(12), color: t.label, margin: 0, textTransform: 'uppercase', letterSpacing: '1.6px' }}>{children}</h4>
  );

  const Branding = ({ light }: { light: boolean }) => (
    <Area area="branding">
      {show.logo && (cp.logoUrl ? (
        <img src={cp.logoUrl} alt="Logo" style={{ height: px(50), objectFit: 'contain', display: 'block', ...(light ? { filter: 'drop-shadow(0 2px 10px rgba(0,0,0,0.6))' } : {}) }} />
      ) : (
        <span style={{ fontSize: px(34), fontWeight: 800, letterSpacing: '-0.5px', color: light ? '#fff' : '#111' }}>
          <span style={{ opacity: 0.6 }}>w</span><span>X</span><span style={{ opacity: 0.6 }}>p</span>
        </span>
      ))}
      {!(show.logo && (company || '').replace(/\s/g, '').toLowerCase() === 'wxp') && <p style={{ margin: `${px(4)} 0 0`, fontSize: px(14), fontWeight: 600, color: light ? '#fff' : '#111', opacity: 0.92, ...(light ? { textShadow: '0 1px 6px rgba(0,0,0,0.7)' } : {}) }}>{company}</p>}
      <p style={{ margin: `${px(2)} 0 0`, fontSize: px(10), color: light ? '#fff' : '#666', opacity: light ? 0.55 : 1, letterSpacing: '0.5px' }}>Drafting / QS / Estimating / PM</p>
    </Area>
  );

  const Title = ({ light, size = 42 }: { light: boolean; size?: number }) => (
    <div>
      <h1 style={{ fontFamily: serif, fontSize: px(size), fontWeight: 900, lineHeight: 1.05, margin: 0, letterSpacing: '2.5px', textTransform: 'uppercase', color: light ? '#fff' : '#111', ...(light ? { textShadow: '0 2px 14px rgba(0,0,0,0.7)' } : {}) }}>
        {state.project.name || 'Project Cover'}
      </h1>
      {state.project.location && (
        <p style={{ margin: `${px(4)} 0 0`, fontSize: px(14), color: light ? goldLight : '#555', fontFamily: serif, fontStyle: 'italic', letterSpacing: '1.2px' }}>{state.project.location}</p>
      )}
      <div style={{ width: px(80), height: px(3), background: t.accent, marginTop: px(8), borderRadius: '2px' }} />
    </div>
  );

  const Ref = () => state.project.referenceNo ? (
    <div style={{ padding: `${px(5)} ${px(12)}`, background: t.dark ? `${navy}aa` : 'transparent', borderRadius: px(4), border: `1px solid ${t.dark ? `${gold}44` : '#ccc'}` }}>
      <p style={{ margin: 0, fontSize: px(11), color: t.dark ? goldLight : '#333', fontFamily: numFont, fontWeight: 600, letterSpacing: '0.5px' }}>Ref: {state.project.referenceNo}</p>
    </div>
  ) : null;

  const Detail = ({ label, value }: { label: string; value: string }) => (
    <p style={{ margin: 0, lineHeight: 1.7 }}>
      <span style={{ color: t.muted, opacity: 1, fontWeight: 500 }}>{label}:</span> <strong style={{ color: t.strong }}>{value || '\u2014'}</strong>
    </p>
  );

  const Details = () => (
    <div style={{ flex: '1 1 0', minWidth: px(200), display: 'flex', flexDirection: 'column', gap: px(6) }}>
      <H>Project Details</H>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: `${px(3)} ${px(14)}`, fontSize: px(11) }}>
        <Detail label="Project" value={state.project.name} />
        <Detail label="Client" value={state.project.client} />
        <Detail label="Contractor" value={state.project.contractor} />
        <Detail label="Date" value={state.project.date} />
        <Detail label="Floor Area" value={`${(state.dimensions.length * state.dimensions.width).toFixed(2)} m\u00b2`} />
        <Detail label="Dimensions" value={`${state.dimensions.length}m \u00d7 ${state.dimensions.width}m \u00d7 ${state.dimensions.height}m`} />
      </div>
      {hasDescription && (
        <Area area="description">
          <p style={{ margin: 0, padding: `${px(5)} ${px(8)}`, background: t.panel, borderRadius: px(3), borderLeft: `2px solid ${t.accent}`, fontSize: px(11), lineHeight: 1.5, color: t.fg, whiteSpace: 'pre-wrap', overflow: 'hidden', maxHeight: px(portrait ? 90 : 56) }}>
            {cp.projectDescription}
          </p>
        </Area>
      )}
    </div>
  );

  const Drawings = () => drawings.length === 0 ? null : (
    <Area area="drawings" style={{ flex: '1 1 0', minWidth: px(200), display: 'flex', flexDirection: 'column', gap: px(6) }}>
      <H>Attached Drawings</H>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: px(11) }}>
        <thead>
          <tr style={{ background: t.accent, color: t.dark ? navy : '#fff' }}>
            {['No.', 'Title', 'Rev', 'Status'].map(h => (
              <th key={h} style={{ textAlign: h === 'Rev' ? 'center' : 'left', padding: `${px(4)} ${px(5)}`, fontWeight: 700, fontSize: px(10), textTransform: 'uppercase' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {drawings.slice(0, maxRows).map(d => {
            const sc = t.dark
              ? d.status === 'For Construction' ? '#4ade80' : d.status === 'For Approval' ? '#fbbf24' : d.status === 'Final' ? '#60a5fa' : '#9ca3af'
              : d.status === 'For Construction' ? '#15803d' : d.status === 'For Approval' ? '#b45309' : d.status === 'Final' ? '#1d4ed8' : '#6b7280';
            return (
              <tr key={d.id} style={{ borderBottom: `1px solid ${t.rule}` }}>
                <td style={{ padding: `${px(3)} ${px(5)}`, fontFamily: numFont, fontWeight: 600, color: t.strong }}>{d.number}</td>
                <td style={{ padding: `${px(3)} ${px(5)}`, color: t.fg, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: px(150) }}>{d.title || '\u2014'}</td>
                <td style={{ padding: `${px(3)} ${px(3)}`, textAlign: 'center', fontFamily: numFont, color: t.fg }}>{d.revision}</td>
                <td style={{ padding: `${px(3)} ${px(5)}` }}><span style={{ fontSize: px(10), fontWeight: 600, color: sc }}>{d.status}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {drawings.length > maxRows && <p style={{ margin: 0, fontSize: px(10), color: t.muted, fontStyle: 'italic' }}>+ {drawings.length - maxRows} more drawings</p>}
    </Area>
  );

  const Contact = () => !hasContact ? null : (
    <Area area="contact" style={{ flex: '0 0 auto', minWidth: px(130), display: 'flex', flexDirection: 'column', gap: px(6) }}>
      <H>Contact</H>
      <div style={{ fontSize: px(11), color: t.fg, lineHeight: 1.9 }}>
        {cp.contactPhone && <p style={{ margin: 0 }}>{'\u260e'} <strong style={{ color: t.strong }}>{cp.contactPhone}</strong></p>}
        {cp.contactEmail && <p style={{ margin: 0 }}>{'\u2709'} <strong style={{ color: t.strong }}>{cp.contactEmail}</strong></p>}
        {cp.contactAddress && <p style={{ margin: 0 }}>{'\ud83d\udccd'} <strong style={{ color: t.strong }}>{cp.contactAddress}</strong></p>}
      </div>
    </Area>
  );

  const Signature = ({ bg, ink, sub, border }: { bg: string; ink: string; sub: string; border: string }) => !show.signature ? null : (
    <Area area="signature" style={{ flexShrink: 0, borderTop: border, background: bg, display: 'flex', alignItems: 'stretch', padding: padX, gap: px(40), marginTop: 'auto', minHeight: px(70), position: 'relative' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: `${px(8)} 0` }}>
        {cp.useDigitalSignature && cp.signature
          ? <img src={cp.signature} alt="Signature" style={{ maxHeight: px(30), maxWidth: px(140), objectFit: 'contain', marginBottom: px(3) }} />
          : <div style={{ height: px(26) }} />}
        <div style={{ borderBottom: `1px solid ${ink}`, marginBottom: px(4), width: px(180) }} />
        <p style={{ margin: 0, fontSize: px(11), fontWeight: 700, color: ink, textTransform: 'uppercase', letterSpacing: '1.3px' }}>Prepared By</p>
        <p style={{ margin: `${px(2)} 0 0`, fontSize: px(10), color: sub }}>{company}</p>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end', padding: `${px(8)} 0` }}>
        <div style={{ height: px(26) }} />
        <div style={{ borderBottom: `1px solid ${ink}`, marginBottom: px(4), width: px(180) }} />
        <p style={{ margin: 0, fontSize: px(11), fontWeight: 700, color: ink, textTransform: 'uppercase', letterSpacing: '1.3px' }}>Reviewed / Approved By</p>
        <p style={{ margin: `${px(2)} 0 0`, fontSize: px(10), color: sub }}>Date: _______________</p>
      </div>
    </Area>
  );

  const render = (style: CSSProperties, fallback: string) => (
    <RenderBox url={hasImage ? cp.renderImageUrl : ''} pos={cs.render} fallback={fallback} style={style}
      onChange={onRenderChange} onClick={interactive ? () => onAreaClick!('render') : undefined}
      outline={highlight === 'render' ? `2px dashed ${t.dark ? gold : '#2563eb'}` : undefined} />
  );

  const page: CSSProperties = { fontFamily: sans, fontSize: px(12), lineHeight: 1.4, width: `${dims.w}mm`, height: `${dims.h}mm`, margin: '0 auto', padding: 0, position: 'relative', boxSizing: 'border-box', overflow: 'hidden', display: 'flex', flexDirection: 'column' };
  const infoRow: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: px(18), minHeight: 0, overflow: 'hidden' };

  // ── Minimal ──
  if (cs.layout === 'minimal') {
    return (
      <div style={{ ...page, background: '#fff', color: '#000000' }}>
        <div style={{ padding: `${px(26)} calc(${bindRight} + ${px(10)}) ${px(10)} calc(${bindLeft} + ${px(10)})`, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e2e2' }}>
          <Branding light={false} />
          <Ref />
        </div>
        <div style={{ padding: `${px(14)} calc(${bindRight} + ${px(10)}) ${px(10)} calc(${bindLeft} + ${px(10)})`, flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: px(14), minHeight: 0 }}>
          <Title light={false} size={36} />
          <div style={{ flex: '1 1 auto', display: 'flex', flexDirection: portrait ? 'column' : 'row', gap: px(18), minHeight: 0 }}>
            {show.render && render({ flex: portrait ? '0 0 42%' : '1.3 1 0', borderRadius: px(6), border: '1px solid #e2e2e2' }, '#f1f1f1')}
            <div style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', gap: px(14), minHeight: 0, overflow: 'hidden' }}>
              <Details />
              <div style={infoRow}><Drawings /><Contact /></div>
            </div>
          </div>
        </div>
        <Signature bg="#fff" ink="#111" sub="#777" border="1px solid #e2e2e2" />
      </div>
    );
  }

  // ── Full-bleed render ──
  if (cs.layout === 'fullbleed') {
    return (
      <div style={{ ...page, background: navy, color: '#fff' }}>
        {render({ position: 'absolute', inset: 0 }, `linear-gradient(135deg, ${navyMid} 0%, #1a4a6e 50%, ${navy} 100%)`)}
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, ${navy}66 0%, transparent 25%, transparent 40%, ${navy}cc 72%, ${navy}f2 100%)`, pointerEvents: 'none' }} />
        <div style={{ position: 'relative', zIndex: 2, padding: `${px(24)} calc(${bindRight} + ${px(10)}) 0 calc(${bindLeft} + ${px(10)})`, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', pointerEvents: 'none' }}>
          <div style={{ pointerEvents: 'auto' }}><Branding light /></div>
          <Ref />
        </div>
        <div style={{ position: 'relative', zIndex: 2, marginTop: 'auto', padding: `0 calc(${bindRight} + ${px(10)}) ${px(12)} calc(${bindLeft} + ${px(10)})`, display: 'flex', flexDirection: 'column', gap: px(12) }}>
          <div style={{ maxWidth: '75%' }}><Title light size={46} /></div>
          <div style={{ ...infoRow, background: t.panel, borderRadius: px(6), padding: `${px(10)} ${px(12)}`, border: `1px solid ${t.rule}` }}>
            <Details /><Drawings /><Contact />
          </div>
        </div>
        <div style={{ position: 'relative', zIndex: 2 }}>
          <Signature bg="rgba(247,245,242,0.94)" ink={navy} sub="#666" border={`${px(3)} solid ${gold}`} />
        </div>
      </div>
    );
  }

  // ── Classic (navy & gold) ──
  let weight = 1;
  if (drawings.length > 0) weight += 1;
  if (drawings.length > 4) weight += 0.5;
  if (hasDescription) weight += 0.5;
  if (hasContact) weight += 0.5;
  const imagePercent = Math.round(80 - weight * 6) - (portrait ? 8 : 0);

  return (
    <div style={{ ...page, background: navy, color: '#000000' }}>
      <div style={{ position: 'relative', flex: `0 0 ${imagePercent}%`, overflow: 'hidden' }}>
        {render({ position: 'absolute', inset: 0 }, `linear-gradient(135deg, ${navyMid} 0%, #1a4a6e 50%, ${navy} 100%)`)}
        <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '45%', background: `linear-gradient(180deg, transparent 0%, ${navy}30 25%, ${navy}aa 55%, ${navy} 100%)`, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '28%', background: `linear-gradient(180deg, ${navy}55 0%, transparent 100%)`, pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', top: px(24), left: `calc(${bindLeft} + ${px(10)})`, zIndex: 2 }}><Branding light /></div>
        <div style={{ position: 'absolute', bottom: px(16), left: `calc(${bindLeft} + ${px(10)})`, zIndex: 2, maxWidth: '70%', pointerEvents: 'none' }}><Title light /></div>
        <div style={{ position: 'absolute', top: px(24), right: `calc(${bindRight} + ${px(10)})`, zIndex: 2 }}><Ref /></div>
      </div>
      <div style={{ flex: '1 1 auto', background: navy, color: '#fff', padding: `${px(10)} calc(${bindRight} + ${px(10)}) ${px(4)} calc(${bindLeft} + ${px(10)})`, ...infoRow }}>
        <Details /><Drawings /><Contact />
      </div>
      <Signature bg={cream} ink={navy} sub="#777" border={`${px(3)} solid ${gold}`} />
    </div>
  );
}

/** The render image box: shows the image at its saved position/zoom; in the editor it can be dragged, wheel-zoomed and pinched. */
function RenderBox({ url, pos, fallback, style, onChange, onClick, outline }: {
  url: string; pos: CoverSettings['render']; fallback: string; style: CSSProperties;
  onChange?: (r: CoverSettings['render']) => void; onClick?: () => void; outline?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ pos: CoverSettings['render']; x: number; y: number; dist: number; moved: boolean } | null>(null);
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const editable = !!onChange && !!url;

  const dist = () => {
    const p = [...pointers.current.values()];
    return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  };

  const onDown = (e: React.PointerEvent) => {
    if (!editable) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start.current = { pos, x: e.clientX, y: e.clientY, dist: dist(), moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!editable || !start.current || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = ref.current!.getBoundingClientRect();
    const st = start.current;
    if (pointers.current.size >= 2 && st.dist > 0) {
      st.moved = true;
      onChange!({ ...st.pos, zoom: clamp(st.pos.zoom * (dist() / st.dist), 1, 4) });
      return;
    }
    const dx = e.clientX - st.x, dy = e.clientY - st.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) st.moved = true;
    if (!st.moved) return;
    onChange!({ ...st.pos, x: clamp(st.pos.x + (dx / rect.width) * 100, -100, 100), y: clamp(st.pos.y + (dy / rect.height) * 100, -100, 100) });
  };
  const onUp = (e: React.PointerEvent) => {
    const wasClick = start.current && !start.current.moved;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) start.current = null;
    else { const p = [...pointers.current.values()][0]; start.current = { pos, x: p.x, y: p.y, dist: 0, moved: true }; }
    if (wasClick) onClick?.();
  };
  const latest = useRef({ pos, onChange });
  latest.current = { pos, onChange };
  useEffect(() => {
    const el = ref.current;
    if (!el || !editable) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return; // Ctrl + wheel zooms the whole preview instead
      e.preventDefault();
      const { pos: p, onChange: cb } = latest.current;
      const next = { ...p, zoom: clamp(p.zoom * (1 - e.deltaY * 0.0015), 1, 4) };
      // Keep the latest value locally so fast wheel bursts compound instead of reusing a stale zoom
      latest.current = { ...latest.current, pos: next };
      cb?.(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [editable]);

  return (
    <div ref={ref} data-cover-area="render" {...(editable ? { 'data-no-pan': '' } : {})}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      onClick={!editable && onClick ? e => { e.stopPropagation(); onClick(); } : e => e.stopPropagation()}
      style={{ position: 'relative', overflow: 'hidden', background: fallback, touchAction: editable ? 'none' : undefined, cursor: editable ? 'grab' : onClick ? 'pointer' : undefined, ...(outline ? { outline, outlineOffset: '-3px' } : {}), ...style }}>
      {url && (
        <img src={url} alt="3D Render" draggable={false}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: `translate(${pos.x}%, ${pos.y}%) scale(${pos.zoom})`, transformOrigin: 'center', userSelect: 'none', pointerEvents: 'none' }} />
      )}
    </div>
  );
}
