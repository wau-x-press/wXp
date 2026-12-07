// FL Studio-style panels (v5.6): each panel can be folded away (minimised) or opened again.
// Which panels are folded is remembered on THIS device only (kv wxp_panel_fold_v1) — it never
// travels in a save file, like the phone/desktop layout.
import { useEffect, useState } from 'react';
import { kv } from '../platform/kv';

const KEY = 'wxp_panel_fold_v1';
const EVT = 'wxp:panel-fold';

function readAll(): Record<string, boolean> {
  try { const v = JSON.parse(kv.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** true = folded (minimised). */
export function isFolded(id: string, foldedByDefault = false): boolean {
  const all = readAll();
  return id in all ? !!all[id] : foldedByDefault;
}

export function setFolded(id: string, folded: boolean) {
  const all = readAll();
  all[id] = folded;
  kv.setItem(KEY, JSON.stringify(all));
  window.dispatchEvent(new CustomEvent(EVT, { detail: id }));
}

export function usePanelFold(id: string, foldedByDefault = false): [boolean, (f: boolean) => void] {
  const [f, setF] = useState<boolean>(() => isFolded(id, foldedByDefault));
  useEffect(() => {
    const h = (e: Event) => { if ((e as CustomEvent).detail === id) setF(isFolded(id, foldedByDefault)); };
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, [id, foldedByDefault]);
  return [f, (v: boolean) => setFolded(id, v)];
}
