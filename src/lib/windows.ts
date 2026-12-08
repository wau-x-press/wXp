// FL Studio-style windows (v5.8): the computer layout's panels are windows with a title bar —
// minimise (to the dock bar at the bottom), maximise (fills the app), restore, close / reopen.
// The layout is remembered on THIS device only, separately for desktop and laptop sizes
// (kv wxp_windows_v1). It never travels in a save file, like the fold panels and viewMode.
import { useEffect, useState } from 'react';
import { kv } from '../platform/kv';
import { readPanelPref } from './useViewport';

export type WinId = 'overview' | 'work' | 'prices' | 'notes' | 'calc';
export type WinMode = 'open' | 'min' | 'closed';
export type WinSize = 'desktop' | 'laptop';
export interface WinLayout { mode: Record<WinId, WinMode>; max: WinId | null }

const KEY = 'wxp_windows_v1';
const EVT = 'wxp:windows';
/** Ask App to open / close the floating Notes and Calc windows (detail: { id, open }). */
export const FLOAT_WINDOW_EVENT = 'wxp:float-window';
export const MAXIMISABLE: WinId[] = ['overview', 'work', 'prices'];

export const WIN_LABEL: Record<WinId, string> = {
  overview: 'Project Overview', work: 'Work', prices: 'Price Database', notes: 'Notes', calc: 'Calc',
};

function defaults(size: WinSize): WinLayout {
  // First run after v5.8: carry over the old open/collapsed sidebar choices
  const leftCollapsed = readPanelPref('left', size, size === 'laptop');
  const prices = readPanelPref('prices', size, false);
  return {
    mode: { overview: leftCollapsed ? 'min' : 'open', work: 'open', prices: prices ? 'open' : 'closed', notes: 'closed', calc: 'closed' },
    max: null,
  };
}
export function defaultLayout(size: WinSize): WinLayout {
  return { mode: { overview: size === 'laptop' ? 'min' : 'open', work: 'open', prices: 'closed', notes: 'closed', calc: 'closed' }, max: null };
}

function readAll(): Partial<Record<WinSize, WinLayout>> {
  try { const v = JSON.parse(kv.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

export function readLayout(size: WinSize): WinLayout {
  const saved = readAll()[size];
  const base = defaults(size);
  if (!saved || typeof saved !== 'object') return base;
  const mode = { ...base.mode, ...(saved.mode || {}) } as Record<WinId, WinMode>;
  // Notes and Calc float over the page and are not reopened at start-up (only kept minimised)
  (['notes', 'calc'] as WinId[]).forEach(id => { if (mode[id] === 'open') mode[id] = 'closed'; });
  const max = saved.max && MAXIMISABLE.includes(saved.max) && mode[saved.max] === 'open' ? saved.max : null;
  return { mode, max };
}

export function writeLayout(size: WinSize, l: WinLayout) {
  const all = readAll();
  all[size] = l;
  try { kv.setItem(KEY, JSON.stringify(all)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent(EVT, { detail: size }));
}

export interface WindowsApi {
  layout: WinLayout;
  open: (id: WinId) => void;
  minimise: (id: WinId) => void;
  close: (id: WinId) => void;
  toggleMax: (id: WinId) => void;
  /** Dock-bar click: open/restore a hidden window, minimise an open one. */
  dockClick: (id: WinId) => void;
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
  const set = (id: WinId, m: WinMode) => {
    const cur = readLayout(size);
    const mode = { ...cur.mode, [id]: m };
    // A maximised window that is hidden gives the space back to the others
    const max = cur.max === id && m !== 'open' ? null : cur.max;
    writeLayout(size, { mode, max });
  };
  return {
    layout,
    open: id => {
      const cur = readLayout(size);
      // Opening a docked window while another is maximised: restore the layout so both show
      writeLayout(size, { mode: { ...cur.mode, [id]: 'open' }, max: cur.max && cur.max !== id ? null : cur.max });
    },
    minimise: id => set(id, 'min'),
    close: id => set(id, 'closed'),
    toggleMax: id => {
      const cur = readLayout(size);
      writeLayout(size, { mode: { ...cur.mode, [id]: 'open' }, max: cur.max === id ? null : id });
    },
    dockClick: id => {
      const cur = readLayout(size);
      const shown = cur.mode[id] === 'open' && (!cur.max || cur.max === id);
      if (shown) set(id, 'min');
      else writeLayout(size, { mode: { ...cur.mode, [id]: 'open' }, max: cur.max && cur.max !== id ? null : cur.max });
    },
    reset: () => writeLayout(size, defaultLayout(size)),
  };
}
