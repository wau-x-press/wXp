// Page Help tours (v5.7). Every tour step points at a stable `data-tour="<mark>"` attribute in the
// app, never at button text. A step can first "reveal" what it needs (open a fold panel, switch a
// Take-Off step, show the phone's Overview tab…) so the part is on screen before it is highlighted.
//
// Reveal actions (strings):
//   fold:<panel id>      open a FoldPanel / usePanelFold panel (folded back again when the tour ends)
//   page:<page id>       go to a page ('boq' = first BOQ category, 'takeoff', 'timber', 'cover'…)
//   mode:edit|view       phone View / Edit switch (ignored on a computer)
//   anything else        sent as a 'wxp:tour-reveal' event; components listen with useTourReveal()
//                        e.g. 'takeoff:tab:rough', 'takeoff:list', 'takeoff:element', 'show:overview'
import { useEffect, useRef } from 'react';
import { isFolded, setFolded } from './panelFold';
import { setPhoneMode } from './phoneMode';

export const TOUR_REVEAL_EVENT = 'wxp:tour-reveal';
export const GOTO_PAGE_EVENT = 'wxp:goto-page';

export const tourSelector = (mark: string) => `[data-tour="${mark}"]`;

/** Panels the running tour opened, so they can be folded away again afterwards. */
const openedByTour = new Set<string>();

export function runReveal(actions: string[] | undefined, phone = false) {
  for (const a of actions || []) {
    if (a.startsWith('fold:')) {
      const id = a.slice(5);
      if (isFolded(id, foldDefault(id))) { openedByTour.add(id); setFolded(id, false); }
    } else if (a.startsWith('page:')) {
      window.dispatchEvent(new CustomEvent(GOTO_PAGE_EVENT, { detail: a.slice(5) }));
    } else if (a === 'mode:edit' || a === 'mode:view') {
      if (phone) setPhoneMode(a === 'mode:edit' ? 'edit' : 'view');
    } else {
      window.dispatchEvent(new CustomEvent(TOUR_REVEAL_EVENT, { detail: a }));
    }
  }
}

/** Constants groups in Take-Off Settings start folded; everything else starts open. */
const foldDefault = (id: string) => id.startsWith('takeoff.settings.c.');

/** Put back every panel the tour opened. */
export function restoreAfterTour() {
  for (const id of openedByTour) setFolded(id, true);
  openedByTour.clear();
}

/** Listen for tour reveal actions in a component. */
export function useTourReveal(handler: (action: string) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const h = (e: Event) => { const a = (e as CustomEvent<string>).detail; if (typeof a === 'string') ref.current(a); };
    window.addEventListener(TOUR_REVEAL_EVENT, h);
    return () => window.removeEventListener(TOUR_REVEAL_EVENT, h);
  }, []);
}

export type TargetState = 'ok' | 'missing' | 'hidden' | 'offscreen';
export interface Found { el: HTMLElement | null; state: TargetState; rect: DOMRect | null; visible: { x: number; y: number; w: number; h: number } | null }

function isShown(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const cs = getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
  if (el.offsetParent === null && cs.position !== 'fixed') return false;
  const r = el.getBoundingClientRect();
  return r.width > 1 && r.height > 1;
}

/** The part of the element that can actually be seen: cut by the window and by every scrolling/clipping parent. */
export function visiblePart(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  let x1 = r.left, y1 = r.top, x2 = r.right, y2 = r.bottom;
  x1 = Math.max(x1, 0); y1 = Math.max(y1, 0); x2 = Math.min(x2, window.innerWidth); y2 = Math.min(y2, window.innerHeight);
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll|hidden|clip)/.test(cs.overflow + cs.overflowX + cs.overflowY)) {
      const pr = p.getBoundingClientRect();
      x1 = Math.max(x1, pr.left); y1 = Math.max(y1, pr.top); x2 = Math.min(x2, pr.right); y2 = Math.min(y2, pr.bottom);
    }
  }
  return { x: x1, y: y1, w: Math.max(0, x2 - x1), h: Math.max(0, y2 - y1), full: r };
}

/** Find the first shown element for a list of marks and say whether it can be seen. */
export function findTourTarget(marks: string[] | undefined): Found {
  if (!marks?.length) return { el: null, state: 'missing', rect: null, visible: null };
  let firstHidden: HTMLElement | null = null;
  for (const m of marks) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(tourSelector(m)))) {
      if (el.closest('[data-tour-ui]')) continue; // never the tour's own card
      if (!isShown(el)) { firstHidden ||= el; continue; }
      const v = visiblePart(el);
      const area = v.full.width * v.full.height, seen = v.w * v.h;
      const vpArea = window.innerWidth * window.innerHeight;
      const ok = seen >= area * 0.5 || seen >= vpArea * 0.2;
      return { el, state: ok ? 'ok' : 'offscreen', rect: v.full, visible: { x: v.x, y: v.y, w: v.w, h: v.h } };
    }
  }
  return firstHidden ? { el: firstHidden, state: 'hidden', rect: null, visible: null } : { el: null, state: 'missing', rect: null, visible: null };
}

export const asMarks = (t: string | string[] | undefined): string[] => (t === undefined ? [] : Array.isArray(t) ? t : [t]);
