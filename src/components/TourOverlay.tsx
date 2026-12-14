/**
 * Spotlight tour (v5.7): dims the page, cuts a hole round the part being explained, pulses a ring
 * round it and points an animated arrow at it from the step card. Each step first opens what it
 * needs (fold panels, Take-Off steps, phone tabs — see src/lib/tour.ts), then scrolls the part into
 * view. Steps marked `needs` are skipped when that thing does not exist yet (e.g. no BOQ rows).
 *
 * The root carries data-* attributes (state, step title, skipped steps) that e2e/tours.cjs reads.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, X, Info } from 'lucide-react';
import type { TourStep } from '../pageHelp';
import { asMarks, findTourTarget, restoreAfterTour, runReveal, type Found } from '@/lib/tour';

type Box = { x: number; y: number; w: number; h: number };
type Side = 'below' | 'above' | 'right' | 'left' | 'over' | 'center';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const frame = () => new Promise(r => requestAnimationFrame(() => r(null)));
const PAD = 6, GAP = 44, EDGE = 8;
/** The app's zoom (View ▸ zoom sets CSS zoom on <html>): measured boxes are in screen pixels, styles in page pixels. */
const zoomOf = () => parseFloat(getComputedStyle(document.documentElement).zoom || '1') || 1;
const toPage = (b: Box, z: number): Box => ({ x: b.x / z, y: b.y / z, w: b.w / z, h: b.h / z });

/** Wait until a smooth scroll has finished (the part stops moving), at most 1.5 s. */
async function settle(el: HTMLElement, cancelled: () => boolean) {
  let last = '', same = 0;
  for (const t0 = Date.now(); !cancelled() && same < 4 && Date.now() - t0 < 1500;) {
    await frame();
    const r = el.getBoundingClientRect(), k = `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
    same = k === last ? same + 1 : 0; last = k;
  }
}

export default function TourOverlay({ steps, startIndex = 0, phone, onClose }: {
  steps: TourStep[]; startIndex?: number; phone: boolean; onClose: () => void;
}) {
  // Optional parts that need nothing opened and are not in the page at all (e.g. no rows yet) are left out
  // from the start, so the step counter is right; the rest are checked when their turn comes.
  const [skipped, setSkipped] = useState<number[]>(() => steps.flatMap((st, n) =>
    st.needs && !st.reveal?.length && n !== startIndex && findTourTarget(asMarks(st.target)).state === 'missing' ? [n] : []));
  const [i, setI] = useState(Math.min(Math.max(0, startIndex), steps.length - 1));
  const dir = useRef<1 | -1>(1);
  // v6.4: once one optional part behind a reveal is absent (no job yet…), its neighbours are given a short wait
  const absent = useRef(new Set<string>());
  const [found, setFound] = useState<Found | null>(null);
  const [phase, setPhase] = useState<'pending' | 'ready'>('pending');
  const step = steps[i];
  const marks = asMarks(step?.target);

  const close = () => { restoreAfterTour(); onClose(); };
  const go = (to: number) => {
    dir.current = to >= i ? 1 : -1;
    while (to >= 0 && to < steps.length && skipped.includes(to)) to += dir.current;
    if (to >= steps.length) return close();
    if (to < 0) return;
    setPhase('pending');
    setI(Math.max(0, to));
  };

  // Find the part for this step: reveal it, wait for it to appear, scroll it into view, wait until it stops moving.
  useEffect(() => {
    let cancelled = false;
    setPhase('pending');
    (async () => {
      runReveal(step.reveal, phone);
      if (!marks.length) { setFound(null); setPhase('ready'); return; }
      await frame(); await frame();
      let f = findTourTarget(marks);
      const gate = step.needs && step.reveal?.length ? `${step.needs}|${asMarks(step.reveal as any).join()}` : '';
      const wait = gate && absent.current.has(gate) ? 300 : 1800;
      for (const t0 = Date.now(); !cancelled && f.state !== 'ok' && f.state !== 'offscreen' && Date.now() - t0 < wait;) { await sleep(100); f = findTourTarget(marks); }
      if (cancelled) return;
      if (f.el && (f.state === 'ok' || f.state === 'offscreen')) {
        f.el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
        await settle(f.el, () => cancelled);
        f = findTourTarget(marks);
        // No room for the card above or below a centred part: scroll it near the top so the card fits underneath.
        const z = zoomOf(), pw = window.innerWidth / z, ph = window.innerHeight / z, small = phone || pw < 640;
        const cw = small ? pw - EDGE * 2 : 360;
        const ch = cardRef.current?.offsetHeight || 220;
        const vb = f.visible && toPage(f.visible, z);
        if (vb && f.el && placeCard(vb, cw, ch, pw, ph, small).side === 'over' && vb.h + ch + GAP + PAD * 2 + EDGE * 3 < ph) {
          const el = f.el, old = el.style.scrollMarginTop;
          el.style.scrollMarginTop = `${EDGE * 2 + PAD}px`;
          el.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'smooth' });
          el.style.scrollMarginTop = old;
          await settle(el, () => cancelled);
          f = findTourTarget(marks);
        }
      }
      if (cancelled) return;
      if (f.state !== 'ok' && f.state !== 'offscreen' && step.needs) {
        // Optional part that isn't there (e.g. no rows yet): skip it in the direction we were going.
        if (gate) absent.current.add(gate);
        setSkipped(s => (s.includes(i) ? s : [...s, i]));
        const next = i + dir.current;
        if (next >= 0 && next < steps.length) { setI(next); return; }
        if (dir.current === -1 && i + 1 < steps.length) { dir.current = 1; setI(i + 1); return; }
      }
      if (!f.el || f.state === 'missing' || f.state === 'hidden') {
        if (import.meta.env.DEV) console.warn(`[Tour] "${step.title}" — target ${marks.join(' | ')} is ${f.state}. Update src/pageHelp.ts or the data-tour mark.`);
      }
      setFound(f); setPhase('ready');
    })();
    return () => { cancelled = true; };
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the spotlight on the part while the page scrolls or the window changes size.
  useEffect(() => {
    if (phase !== 'ready' || !marks.length) return;
    let raf = 0;
    const track = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => setFound(findTourTarget(marks))); };
    window.addEventListener('resize', track);
    window.addEventListener('scroll', track, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', track); window.removeEventListener('scroll', track, true); };
  }, [phase, i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(i + 1); }
      if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); go(i - 1); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Lay out the card next to the part, then the arrow between the two.
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(200);
  useLayoutEffect(() => { if (cardRef.current) setCardH(cardRef.current.offsetHeight); });

  const z = zoomOf();
  const target: Box | null = phase === 'ready' && found?.visible && (found.state === 'ok' || found.state === 'offscreen') && found.visible.w > 0 && found.visible.h > 0 ? toPage(found.visible, z) : null;
  const vw = window.innerWidth / z, vh = window.innerHeight / z;
  const cardW = phone || vw < 640 ? vw - EDGE * 2 : 360;
  const place = placeCard(target, cardW, cardH, vw, vh, phone || vw < 640);

  const visibleSteps = steps.map((_, n) => n).filter(n => !skipped.includes(n));
  const pos = visibleSteps.indexOf(i) + 1;
  const isLast = i === steps.length - 1;
  const lost = phase === 'ready' && marks.length > 0 && !target;
  const state = phase === 'pending' ? 'pending' : !marks.length ? 'none' : found?.state ?? 'missing';

  return (
    <div className="fixed inset-0 z-[150]" role="dialog" aria-modal="true" aria-label="Page tour" data-tour-ui=""
      data-testid="tour" data-step={i} data-step-title={step.title} data-state={state} data-required={step.needs ? '0' : '1'}
      data-targets={marks.join('|')} data-total={visibleSteps.length} data-skipped={JSON.stringify(skipped.map(n => steps[n].title))}>
      {target ? (
        <>
          <div data-testid="tour-spot" className="absolute rounded-lg pointer-events-none ring-2 ring-primary transition-all duration-300 ease-out"
            style={{ top: target.y - PAD, left: target.x - PAD, width: target.w + PAD * 2, height: target.h + PAD * 2, boxShadow: '0 0 0 9999px hsl(var(--background) / 0.78)' }} />
          <div className="absolute rounded-lg pointer-events-none wxp-tour-pulse"
            style={{ top: target.y - PAD, left: target.x - PAD, width: target.w + PAD * 2, height: target.h + PAD * 2 }} />
        </>
      ) : <div className="absolute inset-0 bg-background/80 transition-opacity" />}

      {target && place.arrow && <TourArrow a={place.arrow} />}

      <div ref={cardRef} key={i} data-testid="tour-card"
        className="absolute rounded-xl border border-primary/40 bg-card shadow-2xl p-4 animate-in fade-in-0 zoom-in-95 [animation-duration:200ms]"
        style={{ width: cardW, top: place.top, left: place.left, visibility: phase === 'pending' ? 'hidden' : 'visible' }}>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[10px] uppercase tracking-wider text-primary font-bold">Step {pos} of {visibleSteps.length}</span>
          <Button variant="ghost" size="icon" className="h-7 w-7 -mr-1" onClick={close} aria-label="Close tour" data-testid="tour-close"><X className="w-4 h-4" /></Button>
        </div>
        <h4 className="font-semibold text-[15px] leading-snug mb-1">{step.title}</h4>
        <p className="text-sm text-muted-foreground leading-relaxed">{step.body}</p>
        {lost && (
          <p className="mt-2 flex gap-1.5 text-xs text-warning"><Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            {step.needs ? `This shows once there is ${step.needs}.` : 'This part is not on the screen right now.'}</p>
        )}
        <div className="h-1 rounded-full bg-muted mt-4 overflow-hidden"><div className="h-full bg-primary transition-all duration-300" style={{ width: `${(pos / Math.max(1, visibleSteps.length)) * 100}%` }} /></div>
        <div className="flex items-center justify-between mt-3">
          <span className="text-[11px] text-muted-foreground hidden sm:inline">← → keys · Esc to close</span>
          <div className="flex gap-1.5 ml-auto">
            {pos > 1 && <Button size="sm" variant="outline" onClick={() => go(i - 1)} aria-label="Previous step" data-testid="tour-back"><ChevronLeft className="w-4 h-4" />Back</Button>}
            <Button size="sm" onClick={() => go(i + 1)} aria-label={isLast ? 'Finish tour' : 'Next step'} data-testid="tour-next" autoFocus>
              {isLast ? 'Done' : <>Next <ChevronRight className="w-4 h-4 ml-0.5" /></>}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

type Arrow = { x: number; y: number; dir: 'up' | 'down' | 'left' | 'right' };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Where the card goes (below / above / beside the part, or over a big part) and where the arrow sits. */
function placeCard(t: Box | null, w: number, h: number, vw: number, vh: number, phone: boolean): { top: number; left: number; side: Side; arrow?: Arrow } {
  if (!t) return { top: Math.max(EDGE, (vh - h) / 2), left: (vw - w) / 2, side: 'center' };
  const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
  const below = vh - (t.y + t.h + PAD), above = t.y - PAD;
  const fitsBelow = below >= h + GAP + EDGE, fitsAbove = above >= h + GAP + EDGE;
  const ax = (left: number) => clamp(cx, left + 24, left + w - 24);
  if (phone) {
    const left = EDGE;
    if (fitsBelow && (cy < vh / 2 || !fitsAbove)) { const top = t.y + t.h + PAD + GAP; return { top, left, side: 'below', arrow: { x: ax(left), y: top - GAP / 2, dir: 'up' } }; }
    if (fitsAbove) { const top = t.y - PAD - GAP - h; return { top, left, side: 'above', arrow: { x: ax(left), y: top + h + GAP / 2, dir: 'down' } }; }
    // Big part: card on the half of the screen with more room, arrow still points toward the part's middle.
    const top = cy < vh / 2 ? vh - h - EDGE : EDGE;
    return { top, left, side: 'over' };
  }
  const leftC = clamp(cx - w / 2, EDGE, vw - w - EDGE);
  if (fitsBelow) { const top = t.y + t.h + PAD + GAP; return { top, left: leftC, side: 'below', arrow: { x: ax(leftC), y: top - GAP / 2, dir: 'up' } }; }
  if (fitsAbove) { const top = t.y - PAD - GAP - h; return { top, left: leftC, side: 'above', arrow: { x: ax(leftC), y: top + h + GAP / 2, dir: 'down' } }; }
  const topC = clamp(cy - h / 2, EDGE, vh - h - EDGE);
  const ay = (top: number) => clamp(cy, top + 24, top + h - 24);
  if (vw - (t.x + t.w + PAD) >= w + GAP + EDGE) { const left = t.x + t.w + PAD + GAP; return { top: topC, left, side: 'right', arrow: { x: left - GAP / 2, y: ay(topC), dir: 'left' } }; }
  if (t.x - PAD >= w + GAP + EDGE) { const left = t.x - PAD - GAP - w; return { top: topC, left, side: 'left', arrow: { x: left + w + GAP / 2, y: ay(topC), dir: 'right' } }; }
  return { top: vh - h - 16, left: vw - w - 16, side: 'over' };
}

function TourArrow({ a }: { a: Arrow }) {
  const rot = { up: 0, right: 90, down: 180, left: 270 }[a.dir];
  const anim = a.dir === 'up' || a.dir === 'down' ? 'wxp-tour-nudge-y' : 'wxp-tour-nudge-x';
  return (
    <div data-testid="tour-arrow" className={`absolute pointer-events-none ${anim}`} style={{ left: a.x - 16, top: a.y - 16, width: 32, height: 32, ['--wxp-nudge' as string]: a.dir === 'up' || a.dir === 'left' ? '-6px' : '6px' }}>
      <svg viewBox="0 0 32 32" width="32" height="32" style={{ transform: `rotate(${rot}deg)`, filter: 'drop-shadow(0 2px 4px rgb(0 0 0 / 0.5))' }} aria-hidden>
        <path d="M16 2 L28 16 H20 V30 H12 V16 H4 Z" fill="hsl(var(--primary))" stroke="hsl(var(--background))" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
