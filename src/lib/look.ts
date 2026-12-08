// Look settings (v6.0): theme, accent colour, text size, spacing and the desk wallpaper.
// Kept on THIS device only (kv wxp_look_v1; your own wallpaper picture in wxp_look_wallpaper_v1),
// never in a save file — like the window layout. applyLook() sets data-* attributes on <html>
// that src/index.css turns into colours and sizes.
import { useEffect, useState } from 'react';
import { kv } from '../platform/kv';

export type Theme = 'teal' | 'light' | 'contrast' | 'classic';
export type Accent = 'teal' | 'blue' | 'green' | 'amber' | 'purple';
export type TextSize = 's' | 'm' | 'l' | 'xl';
export type Spacing = 'compact' | 'normal' | 'roomy';
export type Wallpaper = 'glow' | 'aurora' | 'blueprint' | 'plain' | 'custom';
export interface Look { theme: Theme; accent: Accent; text: TextSize; spacing: Spacing; wallpaper: Wallpaper; dim: number; blur: number }

export const DEFAULT_LOOK: Look = { theme: 'teal', accent: 'teal', text: 'm', spacing: 'normal', wallpaper: 'glow', dim: 0, blur: 0 };
const KEY = 'wxp_look_v1';
const PIC_KEY = 'wxp_look_wallpaper_v1';
const EVT = 'wxp:look';
export const OPEN_LOOK_EVENT = 'wxp:open-look';

const THEMES: Theme[] = ['teal', 'light', 'contrast', 'classic'];
const ACCENTS: Accent[] = ['teal', 'blue', 'green', 'amber', 'purple'];
const TEXTS: TextSize[] = ['s', 'm', 'l', 'xl'];
const SPACINGS: Spacing[] = ['compact', 'normal', 'roomy'];
const WALLS: Wallpaper[] = ['glow', 'aurora', 'blueprint', 'plain', 'custom'];
const pick = <T,>(v: unknown, list: T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

export function readLook(): Look {
  let raw: Partial<Look> = {};
  try { raw = JSON.parse(kv.getItem(KEY) || '{}') || {}; } catch { /* default */ }
  return {
    theme: pick(raw.theme, THEMES, DEFAULT_LOOK.theme),
    accent: pick(raw.accent, ACCENTS, DEFAULT_LOOK.accent),
    text: pick(raw.text, TEXTS, DEFAULT_LOOK.text),
    spacing: pick(raw.spacing, SPACINGS, DEFAULT_LOOK.spacing),
    wallpaper: pick(raw.wallpaper, WALLS, DEFAULT_LOOK.wallpaper),
    dim: num(raw.dim, DEFAULT_LOOK.dim, 0, 90),
    blur: num(raw.blur, DEFAULT_LOOK.blur, 0, 24),
  };
}

export function applyLook(l: Look = readLook()) {
  const h = document.documentElement;
  h.dataset.theme = l.theme;
  h.dataset.accent = l.accent;
  h.dataset.text = l.text;
  h.dataset.spacing = l.spacing;
  h.classList.toggle('dark', l.theme !== 'light');
  h.style.colorScheme = l.theme === 'light' ? 'light' : 'dark';
}

export function writeLook(patch: Partial<Look>) {
  const next = { ...readLook(), ...patch };
  try { kv.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  applyLook(next);
  window.dispatchEvent(new Event(EVT));
}

export function resetLook() {
  try { kv.removeItem(KEY); } catch { /* ignore */ }
  applyLook(DEFAULT_LOOK);
  window.dispatchEvent(new Event(EVT));
}

export function readWallpaperPicture(): string | null {
  try { return kv.getItem(PIC_KEY); } catch { return null; }
}

/** Keep the wallpaper picture exactly as it is (full quality; scaled only by CSS).
 *  Only a very large file (over 12 MB) is reduced, to 4K at high quality, so storage and phones stay fast. */
export async function setWallpaperPicture(file: File): Promise<void> {
  const readAsUrl = (f: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
  if (file.size <= 12 * 1024 * 1024) {
    kv.setItem(PIC_KEY, await readAsUrl(file));
  } else {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const scale = Math.min(1, 3840 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * scale)); c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      kv.setItem(PIC_KEY, c.toDataURL('image/jpeg', 0.95));
    } finally { URL.revokeObjectURL(url); }
  }
  writeLook({ wallpaper: 'custom' });
}

export function useLook(): Look {
  const [l, setL] = useState<Look>(readLook);
  useEffect(() => {
    const h = () => setL(readLook());
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, []);
  return l;
}

/** CSS background for a wallpaper (built-in ones use the accent colour). */
export function wallpaperCss(w: Wallpaper, pic: string | null): string {
  switch (w) {
    case 'glow': return 'radial-gradient(ellipse 70% 60% at 88% 6%, hsl(var(--primary) / 0.32), transparent 62%), radial-gradient(ellipse 55% 50% at 6% 96%, hsl(var(--primary) / 0.16), transparent 60%), hsl(var(--tier-5))';
    case 'aurora': return 'radial-gradient(ellipse 60% 45% at 20% 10%, hsl(var(--primary) / 0.30), transparent 60%), radial-gradient(ellipse 50% 50% at 80% 30%, hsl(265 70% 60% / 0.18), transparent 60%), radial-gradient(ellipse 70% 40% at 50% 100%, hsl(200 80% 50% / 0.18), transparent 60%), hsl(var(--tier-5))';
    case 'blueprint': return 'linear-gradient(hsl(var(--primary) / 0.10) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, hsl(var(--primary) / 0.10) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(hsl(var(--primary) / 0.05) 1px, transparent 1px) 0 0 / 7px 7px, linear-gradient(90deg, hsl(var(--primary) / 0.05) 1px, transparent 1px) 0 0 / 7px 7px, hsl(var(--tier-5))';
    case 'custom': return pic ? `url("${pic}") center / cover no-repeat, hsl(var(--tier-5))` : 'hsl(var(--tier-5))';
    default: return 'hsl(var(--tier-5))';
  }
}
