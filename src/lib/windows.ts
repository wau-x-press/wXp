// Free floating windows (v6.0; v5.8 had fixed FL Studio-style panels). On the computer every
// window — Project Overview, up to three page windows (BOQ, Take-Off, Drawings, 3D Draft…) and the
// Price Database — floats on the desk: drag it by its title bar, resize it from any edge or corner,
// and drop it on a screen edge to snap it (left / right half, a corner = a quarter, the top =
// maximise). Windows that sit side by side share their border, so dragging it resizes both.
// Minimised and closed windows wait in the dock bar. Notes and Calc float on their own.
// The layout is remembered on THIS device only, separately for desktop and laptop sizes
// (kv wxp_windows_v2). It never travels in a save file, like the fold panels and viewMode.
import { useEffect, useState } from 'react';
import { kv } from '../platform/kv';

export type WinId = 'overview' | 'work' | 'work2' | 'work3' | 'prices' | 'notes' | 'calc';
export type FrameId = 'overview' | 'work' | 'work2' | 'work3' | 'prices';
export type PageWin = 'work' | 'work2' | 'work3';
export type WinMode = 'open' | 'min' | 'closed';
export type WinSize = 'desktop' | 'laptop';
/** Position and size as fractions (0–1) of the desk, so a layout fits any window size. */
export interface Rect { x: number; y: number; w: number; h: number }
export interface WinLayout {
  mode: Record<WinId, WinMode>;
  /** The window that fills the desk (the others wait behind it), or null. */
  max: FrameId | null;
  rect: Record<FrameId, Rect>;
  /** Stacking order, last = on top. */
  z: FrameId[];
  /** The page each page window shows. The active one follows the app's page (activeCategoryId). */
  pages: Record<PageWin, string>;
  /** The page window you last worked in: tabs, search and the dock change its page. */
  active: PageWin;
}

const KEY = 'wxp_windows_v2';
const OLD_KEY = 'wxp_windows_v1';
const EVT = 'wxp:windows';
/** Ask App to open / close the floating Notes and Calc windows (detail: { id, open }). */
export const FLOAT_WINDOW_EVENT = 'wxp:float-window';
export const FRAMES: FrameId[] = ['overview', 'work', 'work2', 'work3', 'prices'];
export const PAGE_WINS: PageWin[] = ['work', 'work2', 'work3'];
export const MAXIMISABLE: WinId[] = FRAMES;
export const isPageWin = (id: string): id is PageWin => (PAGE_WINS as string[]).includes(id);

export const WIN_LABEL: Record<WinId, string> = {
  overview: 'Project Overview', work: 'Work', work2: 'Work 2', work3: 'Work 3', prices: 'Price Database', notes: 'Notes', calc: 'Calc',
};

const r = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
/** Where each window starts (and where Reset view puts it back). */
export function defaultRects(size: WinSize): Record<FrameId, Rect> {
  return size === 'laptop'
    ? { overview: r(0, 0, 0.27, 1), work: r(0, 0, 1, 1), work2: r(0.5, 0, 0.5, 1), work3: r(0.2, 0.08, 0.6, 0.84), prices: r(0.6, 0, 0.4, 1) }
    : { overview: r(0, 0, 0.19, 1), work: r(0.19, 0, 0.81, 1), work2: r(0.595, 0, 0.405, 1), work3: r(0.25, 0.08, 0.5, 0.84), prices: r(0.64, 0, 0.36, 1) };
}

export function defaultLayout(size: WinSize): WinLayout {
  return {
    mode: { overview: size === 'laptop' ? 'min' : 'open', work: 'open', work2: 'closed', work3: 'closed', prices: 'closed', notes: 'closed', calc: 'closed' },
    max: null,
    rect: defaultRects(size),
    z: ['overview', 'prices', 'work3', 'work2', 'work'],
    pages: { work: '', work2: 'takeoff', work3: 'drawings' },
    active: 'work',
  };
}

function readAll(): Partial<Record<WinSize, Partial<WinLayout>>> {
  try { const v = JSON.parse(kv.getItem(KEY) || 'null'); if (v && typeof v === 'object') return v; } catch { /* fall through */ }
  // First run after v5.8: carry over which windows were open / minimised
  try {
    const old = JSON.parse(kv.getItem(OLD_KEY) || '{}');
    const out: Partial<Record<WinSize, Partial<WinLayout>>> = {};
    (['desktop', 'laptop'] as WinSize[]).forEach(s => { if (old?.[s]?.mode) out[s] = { mode: old[s].mode }; });
    return out;
  } catch { return {}; }
}

const okRect = (v: unknown): v is Rect => !!v && typeof v === 'object' && ['x', 'y', 'w', 'h'].every(k => typeof (v as Record<string, unknown>)[k] === 'number' && isFinite((v as Record<string, number>)[k]));

export function clampRect(q: Rect, minW = 0.12, minH = 0.15): Rect {
  const w = Math.min(1, Math.max(minW, q.w));
  const h = Math.min(1, Math.max(minH, q.h));
  return { x: Math.min(1 - w, Math.max(0, q.x)), y: Math.min(1 - h, Math.max(0, q.y)), w, h };
}

export function readLayout(size: WinSize): WinLayout {
  const saved = readAll()[size];
  const base = defaultLayout(size);
  if (!saved || typeof saved !== 'object') return base;
  const mode = { ...base.mode, ...(saved.mode || {}) } as Record<WinId, WinMode>;
  // Notes and Calc float over the page and are not reopened at start-up (only kept minimised)
  (['notes', 'calc'] as WinId[]).forEach(id => { if (mode[id] === 'open') mode[id] = 'closed'; });
  const rect = { ...base.rect };
  FRAMES.forEach(id => { const q = saved.rect?.[id]; if (okRect(q)) rect[id] = clampRect(q); });
  const z = Array.isArray(saved.z) ? [...saved.z.filter(id => FRAMES.includes(id)), ...FRAMES.filter(id => !saved.z!.includes(id))] : base.z;
  const pages = { ...base.pages, ...(saved.pages || {}) };
  const active = saved.active && isPageWin(saved.active) ? saved.active : 'work';
  const max = saved.max && FRAMES.includes(saved.max) && mode[saved.max] === 'open' ? saved.max : null;
  // There is always at least the main page window to come back to
  if (PAGE_WINS.every(id => mode[id] === 'closed')) mode.work = 'min';
  return { mode, max, rect, z, pages, active: mode[active] === 'closed' ? 'work' : active };
}

export function writeLayout(size: WinSize, l: WinLayout) {
  const all = readAll();
  all[size] = l;
  try { kv.setItem(KEY, JSON.stringify(all)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(EVT, { detail: size }));
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.006;
const overlapV = (a: Rect, b: Rect) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.05;
const overlapArea = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * A window docked to the left or right edge pushes the open windows it covers aside (if they stay
 * wide enough), so opening Prices or the Overview never hides the page you are working on.
 */
export function makeRoom(l: WinLayout, id: FrameId): WinLayout {
  const me = l.rect[id];
  const rect = { ...l.rect };
  const atLeft = near(me.x, 0) && me.w < 0.75;
  const atRight = near(me.x + me.w, 1) && me.w < 0.75;
  if (!atLeft && !atRight) return l;
  FRAMES.forEach(o => {
    if (o === id || l.mode[o] !== 'open') return;
    const q = rect[o];
    if (!overlapV(q, me)) return;
    if (atLeft && q.x < me.x + me.w - 0.006 && q.x + q.w > me.x + me.w + 0.2) {
      const right = q.x + q.w; rect[o] = { ...q, x: me.x + me.w, w: right - (me.x + me.w) };
    } else if (atRight && q.x + q.w > me.x + 0.006 && q.x < me.x - 0.2) {
      rect[o] = { ...q, w: me.x - q.x };
    }
  });
  return { ...l, rect };
}

/** A window that goes away hands its space to the neighbour that shares its border. */
export function giveBack(l: WinLayout, id: FrameId): WinLayout {
  const me = l.rect[id];
  const rect = { ...l.rect };
  const sameRow = (q: Rect) => near(q.y, me.y) && near(q.h, me.h);
  const open = FRAMES.filter(o => o !== id && l.mode[o] === 'open');
  const right = open.find(o => near(rect[o].x, me.x + me.w) && sameRow(rect[o]));
  if (right) { const q = rect[right]; rect[right] = { ...q, x: me.x, w: q.w + me.w }; return { ...l, rect }; }
  const left = open.find(o => near(rect[o].x + rect[o].w, me.x) && sameRow(rect[o]));
  if (left) { const q = rect[left]; rect[left] = { ...q, w: q.w + me.w }; }
  return { ...l, rect };
}

export type SnapZone = 'left' | 'right' | 'top' | 'tl' | 'tr' | 'bl' | 'br' | 'full';
export function zoneRect(z: SnapZone): Rect {
  switch (z) {
    case 'left': return r(0, 0, 0.5, 1);
    case 'right': return r(0.5, 0, 0.5, 1);
    case 'tl': return r(0, 0, 0.5, 0.5);
    case 'tr': return r(0.5, 0, 0.5, 0.5);
    case 'bl': return r(0, 0.5, 0.5, 0.5);
    case 'br': return r(0.5, 0.5, 0.5, 0.5);
    default: return r(0, 0, 1, 1);
  }
}

/**
 * Snap a window into a zone. Snapping to a half also moves the window that was covering that half
 * to the other half, so two windows end up side by side in one move (like Windows snap).
 */
export function snapLayout(l: WinLayout, id: FrameId, z: SnapZone): WinLayout {
  if (z === 'top' || z === 'full') return { ...l, max: id, mode: { ...l.mode, [id]: 'open' }, z: [...l.z.filter(o => o !== id), id] };
  const target = zoneRect(z);
  const rect = { ...l.rect, [id]: target };
  if (z === 'left' || z === 'right') {
    const other = zoneRect(z === 'left' ? 'right' : 'left');
    // The biggest other open window that sits over this half goes to the other half
    const cand = FRAMES.filter(o => o !== id && l.mode[o] === 'open')
      .map(o => ({ o, a: overlapArea(l.rect[o], target) }))
      .filter(c => c.a > 0.12)
      .sort((a, b) => b.a - a.a)[0];
    if (cand) rect[cand.o] = other;
  }
  return { ...l, rect, max: l.max === id ? null : l.max, mode: { ...l.mode, [id]: 'open' }, z: [...l.z.filter(o => o !== id), id] };
}

export interface WindowsApi {
  layout: WinLayout;
  open: (id: WinId) => void;
  minimise: (id: WinId) => void;
  close: (id: WinId) => void;
  toggleMax: (id: WinId) => void;
  /** Dock-bar click: open/restore a hidden window, minimise an open one on top, else bring it forward. */
  dockClick: (id: WinId) => void;
  focus: (id: FrameId) => void;
  setRect: (id: FrameId, q: Rect) => void;
  /** Move several windows at once (a shared border). */
  setRects: (rects: Partial<Record<FrameId, Rect>>) => void;
  snap: (id: FrameId, z: SnapZone) => void;
  setPage: (id: PageWin, page: string) => void;
  setActive: (id: PageWin) => void;
  /** Two pages side by side: left page in the active window, right page in a second one. */
  pair: (leftPage: string, rightPage: string, currentPage: string) => PageWin;
  /** Open a page in a free page window beside the one you are in. Returns the window used. */
  openBeside: (page: string, fromId: PageWin, currentPage: string) => PageWin | null;
  reset: () => void;
}

export function useWindows(size: WinSize): WindowsApi {
  const [layout, setLayout] = useState<WinLayout>(() => readLayout(size));
  useEffect(() => { setLayout(readLayout(size)); }, [size]);
  useEffect(() => {
    const h = (e: Event) => { if ((e as CustomEvent).detail === size) setLayout(readLayout(size)); };
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, [size]);
  const cur = () => readLayout(size);
  const save = (l: WinLayout) => writeLayout(size, l);
  const toTop = (z: FrameId[], id: FrameId) => [...z.filter(o => o !== id), id];
  const isFrame = (id: WinId): id is FrameId => (FRAMES as string[]).includes(id);
  const set = (id: WinId, m: WinMode) => {
    let l = cur();
    const wasOpen = l.mode[id] === 'open';
    // A maximised window that is hidden gives the space back to the others
    const max = l.max === id && m !== 'open' ? null : l.max;
    if (wasOpen && m !== 'open' && isFrame(id) && l.max !== id) l = giveBack(l, id);
    let active = l.active;
    if (isPageWin(id) && m !== 'open' && active === id) {
      const other = PAGE_WINS.find(o => o !== id && l.mode[o] === 'open');
      if (other) active = other;
    }
    save({ ...l, mode: { ...l.mode, [id]: m }, max, active });
  };
  const open = (id: WinId) => {
    let l = cur();
    const wasOpen = l.mode[id] === 'open';
    // Opening a docked window while another is maximised: restore the layout so both show
    l = { ...l, mode: { ...l.mode, [id]: 'open' }, max: l.max && l.max !== id ? null : l.max };
    if (isFrame(id)) { l = { ...l, z: toTop(l.z, id) }; if (!wasOpen) l = makeRoom(l, id); }
    save(l);
  };
  return {
    layout,
    open,
    minimise: id => set(id, 'min'),
    close: id => {
      // The last page window is never closed, only minimised
      if (isPageWin(id) && PAGE_WINS.filter(o => o !== id).every(o => cur().mode[o] === 'closed')) { set(id, 'min'); return; }
      set(id, 'closed');
    },
    toggleMax: id => {
      const l = cur();
      if (!isFrame(id)) return;
      save({ ...l, mode: { ...l.mode, [id]: 'open' }, max: l.max === id ? null : id, z: toTop(l.z, id) });
    },
    dockClick: id => {
      const l = cur();
      const shown = l.mode[id] === 'open' && (!l.max || l.max === id);
      const onTop = !isFrame(id) || l.z[l.z.length - 1] === id || l.max === id;
      if (shown && onTop) set(id, 'min');
      else open(id);
    },
    focus: id => {
      const l = cur();
      if (l.z[l.z.length - 1] === id && (!isPageWin(id) || l.active === id)) return;
      save({ ...l, z: toTop(l.z, id), active: isPageWin(id) ? id : l.active });
    },
    setRect: (id, q) => { const l = cur(); save({ ...l, rect: { ...l.rect, [id]: clampRect(q) }, max: l.max === id ? null : l.max }); },
    setRects: rects => {
      const l = cur();
      const rect = { ...l.rect };
      (Object.keys(rects) as FrameId[]).forEach(id => { rect[id] = clampRect(rects[id]!); });
      save({ ...l, rect });
    },
    snap: (id, z) => save(snapLayout(cur(), id, z)),
    setPage: (id, page) => { const l = cur(); save({ ...l, pages: { ...l.pages, [id]: page } }); },
    setActive: id => { const l = cur(); save({ ...l, active: id, z: toTop(l.z, id) }); },
    pair: (leftPage, rightPage, currentPage) => {
      let l = cur();
      const main = l.active;
      const second = PAGE_WINS.find(o => o !== main && l.mode[o] !== 'open') || PAGE_WINS.find(o => o !== main)!;
      const pages = { ...l.pages, [main]: leftPage || currentPage, [second]: rightPage };
      const mode = { ...l.mode, [main]: 'open' as WinMode, [second]: 'open' as WinMode };
      // Everything else steps aside to the dock so the two pages get the whole desk
      FRAMES.forEach(o => { if (o !== main && o !== second && mode[o] === 'open') mode[o] = 'min'; });
      l = { ...l, mode, pages, max: null, rect: { ...l.rect, [main]: zoneRect('left'), [second]: zoneRect('right') }, z: toTop(toTop(l.z, second), main), active: main };
      save(l);
      return main;
    },
    openBeside: (page, fromId, currentPage) => {
      const l = cur();
      const free = PAGE_WINS.find(o => o !== fromId && l.mode[o] !== 'open');
      if (!free) return null;
      let next: WinLayout = { ...l, pages: { ...l.pages, [fromId]: currentPage, [free]: page }, mode: { ...l.mode, [free]: 'open' }, max: null };
      // Put the two side by side: the one you are in on the left, the new one on the right
      next = snapLayout(next, fromId, 'left');
      next = { ...next, rect: { ...next.rect, [free]: zoneRect('right') }, z: toTop(next.z, free) };
      save(next);
      return free;
    },
    reset: () => save(defaultLayout(size)),
  };
}

/** Switch the active page window: the page you leave is kept in that window. */
export function activateLayout(l: WinLayout, id: PageWin, currentPage: string): WinLayout {
  const z = [...l.z.filter(o => o !== id), id];
  if (l.active === id) return { ...l, z };
  return { ...l, pages: { ...l.pages, [l.active]: currentPage }, active: id, z, mode: { ...l.mode, [id]: 'open' } };
}
