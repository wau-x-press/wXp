import { useState, useRef, useEffect } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown } from 'lucide-react';

interface Props {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  className?: string;
  placeholder?: string;
  width?: string;
  /** Small title strip shown at the top of the popup (e.g. "Unit") */
  title?: string;
}

export default function SearchableDropdown({ value, options, onChange, className = '', placeholder, width = 'w-[160px]', disabled, editable, title }: Props & { disabled?: boolean; editable?: boolean }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const normalize = (s: string) => s.toLowerCase().replace(/x/g, '×').replace(/\s/g, '');

  const filtered = search
    ? options.filter(o => normalize(o).includes(normalize(search)))
    : options;

  const commitSearch = () => {
    if (editable && search.trim()) {
      onChange(search.trim());
      setOpen(false);
    }
  };

  useEffect(() => {
    if (open) {
      setSearch('');
      setActiveIdx(Math.max(0, options.indexOf(value)));
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  if (disabled) {
    return <span className="text-xs text-muted-foreground">{value || placeholder || 'Select...'}</span>;
  }

  const pick = (opt: string) => { onChange(opt); setOpen(false); };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className={`flex items-center justify-between gap-0.5 h-7 text-xs border border-transparent hover:border-border bg-transparent px-1 rounded cursor-pointer ${className}`}>
          <span className="truncate">{value || placeholder || 'Select...'}</span>
          <ChevronDown className="w-3 h-3 opacity-50 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className={`${width} p-1`} align="start">
        {title && <div className="px-2 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</div>}
        <input
          ref={inputRef}
          value={search}
          onChange={e => { setSearch(e.target.value); setActiveIdx(0); }}
          placeholder={editable ? 'Type or search...' : 'Type to search...'}
          aria-label="Filter options"
          className="w-full text-xs px-2 py-1.5 bg-muted rounded outline-none focus-visible:ring-1 focus-visible:ring-ring mb-1 text-foreground placeholder:text-muted-foreground"
          onKeyDown={e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, filtered.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, 0)); }
            else if (e.key === 'Enter') {
              e.preventDefault();
              if (filtered[activeIdx]) pick(filtered[activeIdx]);
              else commitSearch();
            } else if (e.key === 'Escape' && editable && search.trim()) {
              // Esc keeps what was typed
              e.preventDefault(); commitSearch();
            }
          }}
          onBlur={() => { setTimeout(() => { if (editable && search.trim() && open) commitSearch(); }, 150); }}
        />
        <div ref={listRef} className="max-h-[200px] overflow-y-auto">
          {filtered.map((opt, i) => (
            <button
              key={opt}
              data-active={i === activeIdx || undefined}
              onClick={() => pick(opt)}
              onMouseEnter={() => setActiveIdx(i)}
              className={`w-full text-left text-xs px-2 py-1.5 rounded transition-colors ${i === activeIdx ? 'bg-accent text-accent-foreground' : 'text-foreground'} ${opt === value ? 'font-semibold' : ''}`}
            >
              {opt}
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="text-xs text-muted-foreground px-2 py-2 text-center">No match</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
