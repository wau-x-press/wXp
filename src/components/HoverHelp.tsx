/**
 * Hover help (v6.0.2): rest the pointer on any heading, label or button for about half a second
 * and a small themed card says what it is. The text comes from the part's own `data-help` (or its
 * existing `title`), so there is one short text per part and no extra data to load. The delay is set
 * in Preferences (0 = off). Phones have no hover, so nothing is shown there.
 */
import { useEffect, useRef, useState } from 'react';
import { readPrefs } from '@/lib/prefs';

export default function HoverHelp() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const timer = useRef<number>();
  const held = useRef<{ el: Element } | null>(null);

  useEffect(() => {
    if (!window.matchMedia('(hover: hover)').matches) return;
    const release = () => {
      window.clearTimeout(timer.current);
      held.current = null;
      setTip(null);
    };
    // The browser's own tip (title="…") must never show next to ours, and a parent's title would still
    // show while the pointer is on a child. So every title from the pointer up to the page is turned into
    // data-help the first time the pointer passes over it (React re-sets a changed title, we convert again).
    const adopt = (from: Element | null) => {
      for (let n = from; n; n = n.parentElement) {
        const t = n.getAttribute('title');
        if (t == null) continue;
        if (t.trim() && !n.hasAttribute('data-help')) n.setAttribute('data-help', t.trim());
        n.removeAttribute('title');
      }
    };
    const over = (e: MouseEvent) => {
      const ms = readPrefs().hoverHelpMs;
      const t = e.target as Element | null;
      if (!t?.closest || ms <= 0) return; // help off: leave the browser's own tips alone
      adopt(t);
      const el = t.closest('[data-help]');
      if (!el || el.closest('[data-no-help]')) return;
      if (held.current?.el === el) return;
      release();
      const text = (el.getAttribute('data-help') || '').trim();
      if (!text) return;
      held.current = { el };
      timer.current = window.setTimeout(() => {
        if (held.current?.el !== el) return;
        const r = el.getBoundingClientRect();
        setTip({ text, x: Math.min(Math.max(r.left + r.width / 2, 130), window.innerWidth - 130), y: r.bottom + 8 > window.innerHeight - 60 ? r.top - 8 : r.bottom + 8 });
      }, ms);
    };
    const out = (e: MouseEvent) => {
      const h = held.current;
      if (h && !h.el.contains(e.relatedTarget as Node | null)) release();
    };
    document.addEventListener('mouseover', over);
    document.addEventListener('mouseout', out);
    document.addEventListener('mousedown', release, true);
    document.addEventListener('scroll', release, true);
    return () => { release(); document.removeEventListener('mouseover', over); document.removeEventListener('mouseout', out); document.removeEventListener('mousedown', release, true); document.removeEventListener('scroll', release, true); };
  }, []);

  if (!tip) return null;
  const above = tip.y < (held.current?.el.getBoundingClientRect().top ?? 0);
  return (
    <div role="tooltip" data-no-help className="fixed z-[10050] pointer-events-none max-w-[260px] rounded-lg border border-border bg-card text-card-foreground shadow-xl px-2.5 py-1.5 text-xs leading-snug animate-in fade-in duration-150"
      style={{ left: tip.x, top: tip.y, transform: `translate(-50%, ${above ? '-100%' : '0'})` }}>
      {tip.text}
    </div>
  );
}
