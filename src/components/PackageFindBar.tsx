import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useDebounce } from 'use-debounce';
import { Search, ChevronUp, ChevronDown, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

type HL = { new (...r: Range[]): unknown };
const css = (globalThis as any).CSS as { highlights?: Map<string, unknown> } | undefined;
const Highlight = (globalThis as any).Highlight as HL | undefined;

/** Acrobat-style find: type, Enter / ↓ for next, Shift+Enter / ↑ for previous. Ctrl/⌘+F focuses it. */
export default function PackageFindBar({ rootRef }: { rootRef: RefObject<HTMLElement> }) {
  const [q, setQ] = useState('');
  const [dq] = useDebounce(q, 200);
  const [matches, setMatches] = useState<Range[]>([]);
  const [idx, setIdx] = useState(0);
  const [rescan, setRescan] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); input.current?.focus(); input.current?.select(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Find every match in the visible sheets (skip the hidden measuring copies).
  useEffect(() => {
    const root = rootRef.current; const term = dq.trim().toLowerCase();
    if (!root || !term) { setMatches([]); return; }
    const out: Range[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentElement?.closest('[data-measure]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.nodeValue || '').toLowerCase();
      for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + term.length)) {
        const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + term.length); out.push(r);
      }
    }
    setMatches(out); setIdx(0);
  }, [dq, rootRef, rescan]);

  // Paint highlights and bring the current match into view.
  useEffect(() => {
    if (css?.highlights && Highlight) {
      css.highlights.set('pkg-find', new Highlight(...matches));
      css.highlights.set('pkg-find-current', new Highlight(...(matches[idx] ? [matches[idx]] : [])));
    }
    const el = matches[idx]?.startContainer.parentElement;
    el?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }, [matches, idx]);

  useEffect(() => () => { css?.highlights?.delete('pkg-find'); css?.highlights?.delete('pkg-find-current'); }, []);

  const step = useCallback((d: number) => {
    if (!matches.length) return;
    // Sheets re-render after edits/repagination; re-scan if the found text is gone.
    if (!matches[0].startContainer.isConnected) { setRescan(r => r + 1); return; }
    setIdx(i => (i + d + matches.length) % matches.length);
  }, [matches]);

  return (
    <div className="flex items-center gap-1 shrink-0" data-no-pan>
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Find in package (Ctrl+F)"
          className="h-7 w-48 pl-7 pr-2 text-xs" aria-label="Find in package"
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
            if (e.key === 'Escape') setQ('');
          }} />
      </div>
      {dq.trim() && (
        <span className="text-xs text-muted-foreground tabular-nums w-16 text-center">
          {matches.length ? `${idx + 1} of ${matches.length}` : 'No results'}
        </span>
      )}
      <Button size="icon" variant="ghost" className="h-7 w-7" disabled={!matches.length} onClick={() => step(-1)} aria-label="Previous match"><ChevronUp className="w-4 h-4" /></Button>
      <Button size="icon" variant="ghost" className="h-7 w-7" disabled={!matches.length} onClick={() => step(1)} aria-label="Next match"><ChevronDown className="w-4 h-4" /></Button>
      {q && <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setQ('')} aria-label="Clear search"><X className="w-3.5 h-3.5" /></Button>}
    </div>
  );
}
