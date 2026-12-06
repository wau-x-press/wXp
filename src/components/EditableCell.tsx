import { useState, useRef, useCallback, useEffect } from 'react';
import { searchDescriptions, saveDescription, LibraryEntry } from '../descriptionLibrary';
import { BookOpen } from 'lucide-react';
import { evaluate, isPlainNumber } from '../lib/qtyFormula';

export function EditableCell({ value, onChange, className = '', disabled, enableLibrary }: { value: string; onChange: (v: string) => void; className?: string; disabled?: boolean; enableLibrary?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [temp, setTemp] = useState(value);
  const [suggestions, setSuggestions] = useState<LibraryEntry[]>([]);
  const [selectedSugIdx, setSelectedSugIdx] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Word-level undo: debounced snapshots
  const undoStack = useRef<string[]>([]);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startEdit = useCallback(() => {
    setTemp(value);
    undoStack.current = [value]; // snapshot initial value
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    setSuggestions([]);
    setSelectedSugIdx(-1);
    setEditing(true);
  }, [value]);

  const handleChange = useCallback((text: string) => {
    // Debounce: snapshot after 500ms pause in typing
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      const stack = undoStack.current;
      if (stack.length === 0 || stack[stack.length - 1] !== text) {
        stack.push(text);
        if (stack.length > 40) stack.shift();
      }
    }, 500);
    setTemp(text);
    // Search library for autocomplete
    if (enableLibrary && text.trim().length >= 2) {
      const results = searchDescriptions(text, 6);
      // Don't show if only result matches exactly
      if (results.length === 1 && results[0].text.toLowerCase() === text.toLowerCase()) {
        setSuggestions([]);
      } else {
        setSuggestions(results);
      }
      setSelectedSugIdx(-1);
    } else {
      setSuggestions([]);
    }
  }, [enableLibrary]);

  const commit = useCallback((text: string) => {
    onChange(text);
    setEditing(false);
    setSuggestions([]);
    // Auto-save to library when library mode is on
    if (enableLibrary && text.trim() && text.trim() !== value.trim()) {
      saveDescription(text.trim());
    }
  }, [onChange, enableLibrary, value]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    // Navigate suggestions
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedSugIdx(i => Math.min(i + 1, suggestions.length - 1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedSugIdx(i => Math.max(i - 1, -1)); return; }
      if (e.key === 'Enter' && selectedSugIdx >= 0) { e.preventDefault(); commit(suggestions[selectedSugIdx].text); return; }
    }

    // Intercept Ctrl+Z for word-level undo
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      const stack = undoStack.current;
      while (stack.length > 0 && stack[stack.length - 1] === temp) {
        stack.pop();
      }
      if (stack.length > 0) {
        const prev = stack.pop()!;
        setTemp(prev);
      }
      return;
    }
    if (e.key === 'Enter') { commit(temp); }
    if (e.key === 'Escape') { setTemp(value); setEditing(false); setSuggestions([]); }
  }, [onChange, temp, value, suggestions, selectedSugIdx, commit]);

  if (disabled) {
    return <span title={value} className={`block truncate text-muted-foreground ${className}`}>{value}</span>;
  }

  if (editing) {
    return (
      <div ref={wrapperRef} className="relative">
        <div className="flex items-center gap-1">
          {enableLibrary && <BookOpen className="w-3 h-3 text-primary/40 shrink-0" />}
          <input
            value={temp}
            onChange={e => handleChange(e.target.value)}
            onBlur={() => { setTimeout(() => { commit(temp); }, 150); }}
            onKeyDown={handleKeyDown}
            className="w-full bg-transparent border-b border-primary text-xs outline-none px-0 py-0 text-foreground"
            autoFocus
          />
        </div>
        {suggestions.length > 0 && (
          <div className="absolute left-0 top-full mt-1 z-50 bg-card border border-border rounded-lg shadow-lg w-64 max-h-40 overflow-auto">
            {suggestions.map((s, i) => (
              <button
                key={s.id}
                onMouseDown={e => { e.preventDefault(); commit(s.text); }}
                className={`w-full text-left text-xs px-2.5 py-1.5 flex items-center justify-between hover:bg-accent transition-colors ${i === selectedSugIdx ? 'bg-accent text-accent-foreground' : 'text-foreground'}`}
              >
                <span className="truncate">{s.text}</span>
                <span className="text-[9px] text-muted-foreground shrink-0 ml-2">{s.useCount}×</span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <span role="button" tabIndex={0} title={value} className={`block truncate cursor-pointer hover:text-primary transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm ${className}`} onClick={startEdit} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startEdit(); } }}>
      {value}
    </span>
  );
}

export function EditableNumber({ value, onChange, decimals = 0, suffix, disabled }: { value: number; onChange: (v: number) => void; decimals?: number; suffix?: string; disabled?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [temp, setTemp] = useState(String(value));
  const wrapRef = useRef<HTMLSpanElement>(null);
  const doneRef = useRef(false);

  const display = decimals > 0 ? value.toFixed(decimals) : String(value);

  if (disabled) {
    return <span className="font-mono text-muted-foreground">{display}{suffix || ''}</span>;
  }

  const start = (initial?: string) => { doneRef.current = false; setTemp(initial ?? display); setEditing(true); };
  const commit = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    const n = evalNumber(temp);
    if (n !== null && n !== value) onChange(n);
    setEditing(false);
  };
  const move = (dir: 'down' | 'up' | 'next' | 'prev') => {
    const me = wrapRef.current;
    if (!me) return;
    const col = (me.closest('td') as HTMLTableCellElement | null)?.cellIndex;
    let cells = Array.from(document.querySelectorAll<HTMLElement>('[data-numcell]'));
    if (dir === 'down' || dir === 'up') cells = cells.filter(c => c === me || (c.closest('td') as HTMLTableCellElement | null)?.cellIndex === col);
    const i = cells.indexOf(me);
    const target = cells[dir === 'down' || dir === 'next' ? i + 1 : i - 1];
    if (target) requestAnimationFrame(() => (target.querySelector('[role="button"]') as HTMLElement | null)?.click());
  };

  return (
    <span ref={wrapRef} data-numcell="">
      {editing ? (
        <input
          value={temp}
          inputMode="decimal"
          onChange={e => setTemp(e.target.value)}
          onFocus={e => { if (e.target.value === display) e.target.select(); else e.target.setSelectionRange(e.target.value.length, e.target.value.length); }}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); move(e.shiftKey ? 'up' : 'down'); }
            else if (e.key === 'Tab') { e.preventDefault(); commit(); move(e.shiftKey ? 'prev' : 'next'); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); commit(); move('down'); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); commit(); move('up'); }
            else if (e.key === 'Escape') { doneRef.current = true; setEditing(false); }
          }}
          className="w-full bg-transparent border-b border-primary text-xs outline-none text-right font-mono px-0 py-0 text-foreground"
          autoFocus
        />
      ) : (
        <span
          role="button"
          tabIndex={0}
          title="Click or Enter to edit · Enter/↓ next row · Tab next cell · maths like 2*3.6 works"
          className="cursor-pointer hover:text-primary font-mono transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm"
          onClick={() => start()}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'F2') { e.preventDefault(); start(); }
            else if (/^[0-9.]$/.test(e.key) && !e.ctrlKey && !e.metaKey) { e.preventDefault(); start(e.key); }
          }}
        >
          {display}{suffix || ''}
        </span>
      )}
    </span>
  );
}

/** Parses a number or a maths expression (e.g. "2*3.6+1", "ROUNDUP(7/2)") via the safe qty formula engine. */
function evalNumber(text: string): number | null {
  const plain = isPlainNumber(text);
  if (plain !== null) return plain;
  const r = evaluate(text, () => undefined);
  return r.ok ? r.value : null;
}
