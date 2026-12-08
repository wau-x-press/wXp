// Preferences (v6.0.2): how the app behaves on THIS device. Kept in kv (wxp_prefs_v1), never in a save file.
// Look (theme, accent, text, spacing, wallpaper) stays in src/lib/look.ts and sits in the same dialog.
// Every new setting from now on goes here: add it to Prefs + DEFAULT_PREFS and a row in LookSettings.tsx.
import { useEffect, useState } from 'react';
import { kv } from '../platform/kv';

export interface Prefs {
  /** Hover help: milliseconds to wait before the little help card shows; 0 = off */
  hoverHelpMs: number;
  /** Dragging a window to a screen edge snaps it (computer only) */
  edgeSnap: boolean;
}
export const DEFAULT_PREFS: Prefs = { hoverHelpMs: 500, edgeSnap: true };
const KEY = 'wxp_prefs_v1';
const EVT = 'wxp:prefs';

export function readPrefs(): Prefs {
  let raw: Partial<Prefs> = {};
  try { raw = JSON.parse(kv.getItem(KEY) || '{}') || {}; } catch { /* default */ }
  const ms = typeof raw.hoverHelpMs === 'number' && isFinite(raw.hoverHelpMs) ? Math.min(3000, Math.max(0, raw.hoverHelpMs)) : DEFAULT_PREFS.hoverHelpMs;
  return { hoverHelpMs: ms, edgeSnap: typeof raw.edgeSnap === 'boolean' ? raw.edgeSnap : DEFAULT_PREFS.edgeSnap };
}
export function writePrefs(patch: Partial<Prefs>) {
  try { kv.setItem(KEY, JSON.stringify({ ...readPrefs(), ...patch })); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
}
export function resetPrefs() {
  try { kv.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
}
export function usePrefs(): Prefs {
  const [p, setP] = useState<Prefs>(readPrefs);
  useEffect(() => {
    const h = () => setP(readPrefs());
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, []);
  return p;
}
