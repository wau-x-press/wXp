import { useEffect, useRef } from 'react';

/** Kinds of records Ctrl+K search can jump to. */
export type FocusKind = 'boq' | 'material' | 'quote' | 'quoteLine' | 'link' | 'drawing' | 'invoice' | 'price';
/** parentId: the record that contains this one (e.g. the quote of a quote line) */
export interface FocusDetail { kind: FocusKind; id: string; parentId?: string }

export const FOCUS_RECORD_EVENT = 'wxp:focus-record';
let pending: (FocusDetail & { at: number }) | null = null;
let activeClear: ((ev: MouseEvent) => void) | null = null;

/** Scroll to and flash the row marked data-record-id / data-item-id, retrying while the page renders. */
export function flashWhenReady(id: string) {
  flashSelector(`[data-record-id="${CSS.escape(id)}"], [data-item-id="${CSS.escape(id)}"]`);
}

/** Scroll to and ring a form field marked data-field="name" (e.g. cover email). */
export function flashField(name: string) {
  pendingField = { name, at: Date.now() };
  window.dispatchEvent(new CustomEvent<string>(REVEAL_FIELD_EVENT, { detail: name }));
  flashSelector(`[data-field="${CSS.escape(name)}"]`);
}

/** Editors with collapsed sections / tabs open the one holding a field before it is flashed. */
export const REVEAL_FIELD_EVENT = 'wxp:reveal-field';
let pendingField: { name: string; at: number } | null = null;
export function useRevealField(handler: (name: string) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (pendingField && Date.now() - pendingField.at < 4000) { const n = pendingField.name; setTimeout(() => ref.current(n), 0); }
    const h = (e: Event) => ref.current((e as CustomEvent<string>).detail);
    window.addEventListener(REVEAL_FIELD_EVENT, h);
    return () => window.removeEventListener(REVEAL_FIELD_EVENT, h);
  }, []);
}

function flashSelector(sel: string) {
  let tries = 0;
  const tick = () => {
    const el = document.querySelector<HTMLElement>(sel);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      // Re-renders reset className, so the highlight lives in a style rule keyed by id
      let styleEl = document.getElementById('wxp-focus-style') as HTMLStyleElement | null;
      if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'wxp-focus-style'; document.head.appendChild(styleEl); }
      const sheet = styleEl;
      sheet.textContent = `:is(${sel}) { outline: 2px solid hsl(var(--primary)); outline-offset: -2px; border-radius: 4px; background-color: hsl(var(--primary) / 0.14); animation: wxp-focus-flash 0.6s ease-out 3 alternate forwards; }`;
      // Hold until the mouse moves over the row (grace period so the scroll doesn't clear it)
      setTimeout(() => {
        if (activeClear) { document.removeEventListener('mousemove', activeClear); document.removeEventListener('pointerdown', activeClear); }
        const clear = (ev: MouseEvent) => {
          if (!(ev.target as Element)?.closest?.(sel)) return;
          sheet.textContent = '';
          document.removeEventListener('mousemove', clear);
          document.removeEventListener('pointerdown', clear);
          activeClear = null;
        };
        activeClear = clear;
        document.addEventListener('mousemove', clear);
        document.addEventListener('pointerdown', clear);
      }, 800);
      return;
    }
    if (++tries < 60) setTimeout(tick, 100);
  };
  setTimeout(tick, 60);
}

/** Ask the page that owns this record to show it (open tab, expand group), then highlight it. */
export function focusRecord(kind: FocusKind, id: string, parentId?: string) {
  pending = { kind, id, parentId, at: Date.now() };
  window.dispatchEvent(new CustomEvent<FocusDetail>(FOCUS_RECORD_EVENT, { detail: { kind, id, parentId } }));
  flashWhenReady(id);
}

/** Lets a page react to a focus request — also when it mounts just after the request was made. */
export function useFocusRecord(kinds: FocusKind[], handler: (d: FocusDetail) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  const key = kinds.join(',');
  useEffect(() => {
    const ks = key.split(',');
    if (pending && Date.now() - pending.at < 4000 && ks.includes(pending.kind)) {
      const p = pending;
      setTimeout(() => ref.current(p), 0);
    }
    const h = (e: Event) => {
      const d = (e as CustomEvent<FocusDetail>).detail;
      if (d && ks.includes(d.kind)) ref.current(d);
    };
    window.addEventListener(FOCUS_RECORD_EVENT, h);
    return () => window.removeEventListener(FOCUS_RECORD_EVENT, h);
  }, [key]);
}
