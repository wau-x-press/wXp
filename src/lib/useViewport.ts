import { kv } from '@/platform/kv';
import { useEffect, useState } from 'react';

export type Viewport = 'mobile' | 'laptop' | 'desktop';

export function getViewport(w: number = typeof window !== 'undefined' ? window.innerWidth : 1600): Viewport {
  // Laptop view is the desktop layout scaled down (html.wxp-laptop), so it uses desktop layout rules
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('wxp-laptop')) return 'desktop';
  if (w < 1024) return 'mobile';
  if (w < 1536) return 'laptop';
  return 'desktop';
}

/** Width bucket: mobile < 1024 ≤ laptop < 1536 ≤ desktop. */
export function useViewport(): Viewport {
  const [vp, setVp] = useState<Viewport>(() => getViewport());
  useEffect(() => {
    const onResize = () => setVp(getViewport());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return vp;
}

/* ── Whole-app zoom (per view mode, persisted) ── */
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 1.3;
export const ZOOM_STEP = 0.05;
let zoomMode = 'desktop';
const zoomListeners = new Set<() => void>();
export function defaultZoom(mode: string) { return mode === 'laptop' ? 0.75 : 1; }
export function readZoom(mode: string = zoomMode): number {
  try {
    const v = parseFloat(kv.getItem(`wxp_zoom_${mode}`) || '');
    return isFinite(v) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v)) : defaultZoom(mode);
  } catch { return defaultZoom(mode); }
}
export function applyZoom() {
  if (typeof document === 'undefined') return;
  const z = readZoom();
  const root = document.documentElement;
  root.style.setProperty('--wxp-zoom', String(z));
  root.style.zoom = z === 1 ? '' : String(z);
}
export function setZoomMode(mode: string) {
  if (mode === zoomMode) return;
  zoomMode = mode;
  applyZoom();
  zoomListeners.forEach(l => l());
}
export function setZoom(z: number) {
  const v = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
  try { kv.setItem(`wxp_zoom_${zoomMode}`, String(v)); } catch { /* ignore */ }
  applyZoom();
  zoomListeners.forEach(l => l());
  window.dispatchEvent(new Event('resize'));
}
export const zoomIn = () => setZoom(readZoom() + ZOOM_STEP);
export const zoomOut = () => setZoom(readZoom() - ZOOM_STEP);
export const zoomReset = () => setZoom(defaultZoom(zoomMode));
export function useAppZoom(): number {
  const [z, setZ] = useState(() => readZoom());
  useEffect(() => {
    const l = () => setZ(readZoom());
    zoomListeners.add(l);
    l();
    return () => { zoomListeners.delete(l); };
  }, []);
  return z;
}

/** Read/write a per-device boolean panel preference. */
export function readPanelPref(key: string, vp: Viewport, fallback: boolean): boolean {
  try {
    const v = kv.getItem(`wxp_panel_${key}_${vp}`);
    return v === null ? fallback : v === '1';
  } catch { return fallback; }
}
export function writePanelPref(key: string, vp: Viewport, value: boolean) {
  try { kv.setItem(`wxp_panel_${key}_${vp}`, value ? '1' : '0'); } catch { /* ignore */ }
}
