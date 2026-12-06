import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, AtSign, Link2 } from 'lucide-react';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { EstimateItem } from '../types';
import { moveBuildCell } from '../lib/cellNav';
import { type RowRef, refKey, parseQtyInput, refIds, toDisplay, toEditable, working } from '../lib/qtyFormula';

export interface QtyFormulaCtx {
  rows: RowRef[];
  byId: Map<string, RowRef>;
  deps: Map<string, number>;
  formulaOf: (id: string) => string | undefined;
  goTo: (id: string) => void;
}
export const QtyFormulaContext = createContext<QtyFormulaCtx | null>(null);
const EMPTY: QtyFormulaCtx = { rows: [], byId: new Map(), deps: new Map(), formulaOf: () => undefined, goTo: () => {} };
export const useQtyFormula = () => useContext(QtyFormulaContext) || EMPTY;

/** The Qty input that's currently open — lets a click on another row's Qty insert a link (Excel point-and-click) */
let activeEditor: { key: string; accepts: () => boolean; insert: (no: string) => void } | null = null;

type QtyUpdate = Partial<Pick<EstimateItem, 'qty' | 'qtyFormula' | 'qtyFormulaError' | 'qtyFormulaBroken'>>;

interface Props {
  /** Item id this cell belongs to (used for links & cycle checks) */
  itemId: string;
  /** Unique key per cell, e.g. `ver:<verId>:<itemId>` for build-version cells */
  cellKey?: string;
  qty: number;
  formula?: string;
  error?: string;
  broken?: string;
  onCommit: (u: QtyUpdate) => void;
  disabled?: boolean;
  variant?: 'table' | 'mobile';
  /** Optional hover text shown on the number (e.g. "was 14 (base)") */
  hint?: string;
  /** Hand-entered qty — shown bold in amber with a dot so it stands out */
  manual?: boolean;
}

export default function QtyFormulaCell({ itemId, cellKey = itemId, qty, formula, error, broken, onCommit, disabled, variant = 'table', hint, manual }: Props) {
  const ctx = useQtyFormula();
  const [editing, setEditing] = useState(false);
  const [temp, setTemp] = useState('');
  const [picker, setPicker] = useState(false);
  const tempRef = useRef('');
  tempRef.current = temp;
  const pickerRef = useRef(false);
  const doneRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const display = String(qty);
  const isMobile = variant === 'mobile';

  const start = (initial?: string) => {
    if (disabled) return;
    doneRef.current = false;
    setTemp(initial ?? (formula ? toEditable(formula, ctx.byId) : display));
    setEditing(true);
  };

  const commit = (text: string) => {
    if (doneRef.current) return;
    doneRef.current = true;
    pickerRef.current = false;
    setPicker(false);
    setEditing(false);
    const res = parseQtyInput(text, ctx.rows, cellKey, ctx.formulaOf);
    if (res.kind === 'plain') {
      if (res.qty !== qty || formula || error || broken) onCommit({ qty: res.qty, qtyFormula: undefined, qtyFormulaError: undefined, qtyFormulaBroken: undefined });
    } else if (res.kind === 'formula') {
      if (res.stored !== formula || res.qty !== qty || error || broken) onCommit({ qty: res.qty, qtyFormula: res.stored, qtyFormulaError: undefined, qtyFormulaBroken: undefined });
    } else {
      onCommit({ qtyFormula: res.stored, qtyFormulaError: res.error });
    }
  };

  const insertRef = (no: string) => {
    const el = inputRef.current;
    const cur = tempRef.current;
    const ref = `[${no}]`;
    let next: string; let caret: number;
    if (!cur.trim() || /^-?[\d.,\s]+$/.test(cur)) { next = `=${ref}`; caret = next.length; }
    else {
      const pos = el?.selectionStart ?? cur.length;
      const end = el?.selectionEnd ?? pos;
      next = cur.slice(0, pos) + ref + cur.slice(end);
      caret = pos + ref.length;
    }
    setTemp(next);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(caret, caret); });
  };

  useEffect(() => {
    if (!editing) return;
    const me = { key: cellKey, accepts: () => tempRef.current.trim().startsWith('='), insert: insertRef };
    activeEditor = me;
    return () => { if (activeEditor === me) activeEditor = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, cellKey]);

  const openPicker = () => { pickerRef.current = true; setPicker(true); };
  const closePicker = () => { pickerRef.current = false; setPicker(false); requestAnimationFrame(() => inputRef.current?.focus()); };

  const move = (dir: 'down' | 'up' | 'next' | 'prev') => {
    const me = wrapRef.current;
    if (!me || isMobile) return;
    if ((dir === 'next' || dir === 'prev') && moveBuildCell(me, dir === 'next' ? 1 : -1)) return;
    const col = (me.closest('td') as HTMLTableCellElement | null)?.cellIndex;
    let cells = Array.from(document.querySelectorAll<HTMLElement>('[data-numcell]'));
    if (dir === 'down' || dir === 'up') cells = cells.filter(c => c === me || (c.closest('td') as HTMLTableCellElement | null)?.cellIndex === col);
    const i = cells.indexOf(me);
    const target = cells[dir === 'down' || dir === 'next' ? i + 1 : i - 1];
    if (target) requestAnimationFrame(() => (target.querySelector('[role="button"]') as HTMLElement | null)?.click());
  };

  const preview = useMemo(() => {
    if (!editing || !isMobile) return null;
    const r = parseQtyInput(temp, ctx.rows, cellKey, ctx.formulaOf);
    if (r.kind === 'plain') return null;
    if (r.kind === 'error') return { error: r.error };
    const qtyOf = new Map(ctx.rows.map(x => [x.id, x.qty]));
    return { text: working(r.stored, id => qtyOf.get(id)) };
  }, [editing, isMobile, temp, ctx, cellKey]);

  const deps = ctx.deps.get(itemId) || 0;
  const hasLinks = refIds(formula).length > 0;
  const hasInfo = !!(formula || broken || deps > 0);

  if (disabled) {
    return (
      <span className={`inline-flex items-center gap-1 justify-end font-mono ${manual ? 'text-warning font-bold' : 'text-muted-foreground'}`}>
        {manual && <span className="w-1.5 h-1.5 rounded-full bg-warning inline-block" />}
        {formula && <span className="text-primary/50 italic text-[10px]">ƒ</span>}{display}
      </span>
    );
  }

  const markers = (formula || broken) && (
    <span className="inline-flex items-center gap-0.5 shrink-0" aria-label="Formula info">
      {error ? <span className="w-2 h-2 rounded-full bg-destructive inline-block" title={`Formula error: ${error}`} />
        : broken ? <AlertTriangle className="w-3 h-3 text-warning" />
        : <span className="text-primary/60 italic font-serif text-[11px] leading-none">ƒ</span>}
      {hasLinks && !error && <Link2 className="w-2.5 h-2.5 text-primary/60" />}
    </span>
  );

  const card = <FormulaCard itemId={itemId} formula={formula} error={error} broken={broken} />;

  return (
    <span ref={wrapRef} data-numcell="" className={`relative ${isMobile ? 'block w-full' : 'inline-block w-full'}`}>
      {editing ? (
        <>
          <input
            ref={inputRef}
            value={temp}
            inputMode={isMobile ? 'text' : 'decimal'}
            autoFocus
            aria-label="Quantity or formula"
            placeholder="e.g. =[3.1]*4+7"
            onChange={e => setTemp(e.target.value)}
            onFocus={e => { if (e.target.value === display) e.target.select(); }}
            onBlur={() => { if (!pickerRef.current) commit(tempRef.current); }}
            onKeyDown={e => {
              if (e.key === '@') { e.preventDefault(); openPicker(); }
              else if (e.key === 'Enter') { e.preventDefault(); commit(temp); move(e.shiftKey ? 'up' : 'down'); }
              else if (e.key === 'Tab' && !isMobile) { e.preventDefault(); commit(temp); move(e.shiftKey ? 'prev' : 'next'); }
              else if (e.key === 'Escape') { e.stopPropagation(); doneRef.current = true; setEditing(false); }
            }}
            className={isMobile
              ? 'w-full bg-transparent border-b border-primary outline-none font-mono px-0 py-0 text-foreground text-base text-left'
              : 'wxp-cell-input block w-full h-7 rounded-sm bg-background ring-1 ring-primary/40 outline-none font-mono tabular-nums text-xs text-right text-foreground px-1.5'}
          />
          {picker && (
            <RowPicker anchor={inputRef.current} inline={isMobile} excludeId={itemId}
              onPick={no => { pickerRef.current = false; setPicker(false); insertRef(no); }}
              onClose={closePicker}
              onBlurOut={() => { if (document.activeElement !== inputRef.current) commit(tempRef.current); }} />
          )}
          {preview && (
            <div className={`mt-1 text-[11px] font-mono ${preview.error ? 'text-destructive' : 'text-muted-foreground'}`}>{preview.error || preview.text}</div>
          )}
        </>
      ) : (
        <span className={`group relative flex items-center ${isMobile ? 'gap-1' : 'w-full'}`}>
          {deps > 0 && <span className={`pointer-events-none absolute z-10 hidden group-hover:block whitespace-nowrap rounded bg-popover px-1 text-[9px] font-normal text-muted-foreground shadow-sm border border-border ${isMobile ? 'left-0 -top-4' : 'right-0 -top-3.5'}`}>used by {deps}</span>}
          <span className={`shrink-0 inline-flex items-center ${isMobile ? '' : 'w-7 justify-start'}`}>
            {manual && !formula && !broken && (
              <span className="w-1.5 h-1.5 rounded-full bg-warning inline-block" title="Manually entered quantity" aria-label="Manually entered" />
            )}
            {hasInfo && markers && (isMobile ? (
              <Popover>
                <PopoverTrigger asChild><button type="button" aria-label="Show qty formula details" className="p-1 -m-1">{markers}</button></PopoverTrigger>
                <PopoverContent className="w-72 p-0" align="start">{card}</PopoverContent>
              </Popover>
            ) : (
              <HoverCard openDelay={150} closeDelay={100}>
                <HoverCardTrigger asChild><span className="cursor-help">{markers}</span></HoverCardTrigger>
                <HoverCardContent className="w-80 p-0" align="end">{card}</HoverCardContent>
              </HoverCard>
            ))}
          </span>
          <span className={isMobile ? '' : 'flex-1 text-right'}>
            <QtyNumber display={display} hint={hint ?? (manual ? 'Manually entered quantity · click to edit' : undefined)} manual={!!manual && !error} error={!!error} deps={deps} card={!formula && !broken && deps > 0 && !isMobile ? card : null}
              onMouseDown={e => {
                if (activeEditor && activeEditor.key !== cellKey && activeEditor.accepts()) {
                  e.preventDefault();
                  const r = ctx.byId.get(itemId);
                  if (r) activeEditor.insert(refKey(r));
                  (e.currentTarget as HTMLElement).dataset.skipClick = '1';
                }
              }}
              onClick={e => {
                const el = e.currentTarget as HTMLElement;
                if (el.dataset.skipClick) { delete el.dataset.skipClick; return; }
                start();
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'F2') { e.preventDefault(); start(); }
                else if (/^[0-9.=@]$/.test(e.key) && !e.ctrlKey && !e.metaKey) {
                  e.preventDefault();
                  if (e.key === '@') { start('='); openPicker(); } else start(e.key);
                }
              }}
              mobile={isMobile} />
          </span>
        </span>
      )}
      {isMobile && !editing && (
        <span className="flex items-center gap-2 mt-1">
          <button type="button" onClick={() => { start(formula ? toEditable(formula, ctx.byId) : '='); openPicker(); }}
            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary bg-primary/10 rounded px-1.5 py-0.5">
            <AtSign className="w-3 h-3" /> Link row
          </button>
        </span>
      )}
      {isMobile && !editing && (formula || broken) && (
        <MobileWorking formula={formula} error={error} broken={broken} />
      )}
    </span>
  );
}

function QtyNumber({ display, hint, error, manual, deps, card, mobile, ...handlers }: {
  display: string; hint?: string; error: boolean; manual: boolean; deps: number; card: React.ReactNode; mobile: boolean;
  onMouseDown: React.MouseEventHandler; onClick: React.MouseEventHandler; onKeyDown: React.KeyboardEventHandler;
}) {
  const btn = (
    <span role="button" tabIndex={0} data-manual={manual ? '' : undefined}
      title={card ? undefined : hint ?? 'Click to edit · = starts a formula · @ links a row · maths like 2*3.6 works'}
      className={`cursor-pointer hover:text-primary font-mono transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-sm ${error ? 'text-destructive' : manual ? '!text-warning !font-bold' : ''} ${deps > 0 ? 'underline decoration-dotted decoration-primary/40 underline-offset-2' : ''} ${mobile ? 'text-base' : ''}`}
      {...handlers}>
      {display}
    </span>
  );
  if (!card) return btn;
  return (
    <HoverCard openDelay={300} closeDelay={100}>
      <HoverCardTrigger asChild>{btn}</HoverCardTrigger>
      <HoverCardContent className="w-80 p-0" align="end">{card}</HoverCardContent>
    </HoverCard>
  );
}

function MobileWorking({ formula, error, broken }: { formula?: string; error?: string; broken?: string }) {
  const ctx = useQtyFormula();
  const qtyOf = new Map(ctx.rows.map(r => [r.id, r.qty]));
  return (
    <div className="mt-1 text-[11px] font-mono leading-snug">
      {formula && <div className="text-muted-foreground truncate">{toDisplay(formula, ctx.byId)}</div>}
      {formula && !error && <div className="text-foreground/80">{working(formula, id => qtyOf.get(id))}</div>}
      {error && <div className="text-destructive">⚠ {error}</div>}
      {broken && <div className="text-warning">Linked row deleted — kept last value (was {broken})</div>}
    </div>
  );
}

/** Hover / tap card: formula as typed, working, linked rows, used-by rows */
function FormulaCard({ itemId, formula, error, broken }: { itemId: string; formula?: string; error?: string; broken?: string }) {
  const ctx = useQtyFormula();
  const qtyOf = new Map(ctx.rows.map(r => [r.id, r.qty]));
  const linked = Array.from(new Set(refIds(formula))).map(id => ctx.byId.get(id)).filter(Boolean) as RowRef[];
  const usedBy = ctx.rows.filter(r => refIds(ctx.formulaOf(r.id)).includes(itemId));
  const RowBtn = ({ r }: { r: RowRef }) => (
    <button type="button" onClick={() => ctx.goTo(r.id)}
      className="w-full grid grid-cols-[2.5rem_1fr_auto] gap-2 items-center text-left text-[11px] px-3 py-1.5 hover:bg-accent transition-colors">
      <span className="font-mono text-muted-foreground">{r.no}</span>
      <span className="truncate">{r.description || <i className="text-muted-foreground">Untitled</i>}<span className="block text-[9px] text-muted-foreground truncate">{r.category}</span></span>
      <span className="font-mono font-bold">{r.qty}</span>
    </button>
  );
  return (
    <div className="text-xs">
      <div className="px-3 py-1.5 border-b border-border bg-muted/40 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">Qty formula</div>
      <div className="px-3 py-2 space-y-1">
        {formula && <div className="font-mono text-foreground break-words">{toDisplay(formula, ctx.byId)}</div>}
        {formula && !error && <div className="font-mono text-muted-foreground">{working(formula, id => qtyOf.get(id))}</div>}
        {error && <div className="text-destructive">⚠ {error} — qty left unchanged</div>}
        {broken && <div className="text-warning">A linked row was deleted. Qty kept its last value. Was: <span className="font-mono">{broken}</span></div>}
        {!formula && !broken && <div className="text-muted-foreground">Plain quantity</div>}
      </div>
      {linked.length > 0 && (
        <div className="border-t border-border">
          <div className="px-3 pt-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">Linked rows</div>
          {linked.map(r => <RowBtn key={r.id} r={r} />)}
        </div>
      )}
      {usedBy.length > 0 && (
        <div className="border-t border-border">
          <div className="px-3 pt-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">Used by {usedBy.length}</div>
          {usedBy.map(r => <RowBtn key={r.id} r={r} />)}
        </div>
      )}
    </div>
  );
}

/** "@" picker — search every category, ↑/↓, Enter inserts [itemNo], Esc closes and keeps typed text */
export function RowPicker({ anchor, inline, excludeId, onPick, onClose, onBlurOut }: {
  anchor: HTMLElement | null; inline?: boolean; excludeId: string;
  onPick: (no: string) => void; onClose: () => void; onBlurOut?: () => void;
}) {
  const { rows } = useQtyFormula();
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter(r => r.id !== excludeId && (!s || r.no.toLowerCase().startsWith(s) || r.description.toLowerCase().includes(s) || r.category.toLowerCase().includes(s))).slice(0, 60);
  }, [rows, q, excludeId]);
  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector<HTMLElement>(`[data-idx="${hi}"]`)?.scrollIntoView({ block: 'nearest' }); }, [hi]);

  const rect = anchor?.getBoundingClientRect();
  const style: React.CSSProperties = inline || !rect ? {} : {
    position: 'fixed', top: Math.min(rect.bottom + 4, window.innerHeight - 300), left: Math.max(8, Math.min(rect.right - 288, window.innerWidth - 296)),
  };
  const box = (
    <div style={style} className={`${inline ? 'absolute left-0 top-full mt-1' : ''} z-[100] w-72 bg-card border border-border rounded-lg shadow-xl overflow-hidden text-left`}>
      <div className="px-2.5 py-1 bg-primary/10 text-primary text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1"><Link2 className="w-3 h-3" /> Link qty</div>
      <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search row no., description or category…"
        onBlur={() => setTimeout(() => { if (!listRef.current?.parentElement?.contains(document.activeElement)) { onClose(); onBlurOut?.(); } }, 120)}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi(i => Math.min(i + 1, list.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(i => Math.max(i - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (list[hi]) onPick(refKey(list[hi])); }
          else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
          else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); }
        }}
        className="w-full px-2.5 py-1.5 text-xs bg-transparent border-b border-border outline-none" />
      <div ref={listRef} className="max-h-56 overflow-auto">
        {list.map((r, i) => (
          <button key={r.id} type="button" data-idx={i} onMouseDown={e => { e.preventDefault(); onPick(refKey(r)); }} onMouseEnter={() => setHi(i)}
            className={`w-full grid grid-cols-[2.5rem_1fr_auto] gap-2 items-center px-2.5 py-1.5 text-[11px] ${i === hi ? 'bg-accent text-accent-foreground' : ''}`}>
            <span className="font-mono text-muted-foreground">{r.no}</span>
            <span className="truncate">{r.description || <i className="text-muted-foreground">Untitled</i>}<span className="block text-[9px] text-muted-foreground truncate">{r.category}</span></span>
            <span className="font-mono font-bold">{r.qty}</span>
          </button>
        ))}
        {list.length === 0 && <div className="px-2.5 py-3 text-[11px] text-muted-foreground text-center">No matching rows</div>}
      </div>
    </div>
  );
  return inline ? box : createPortal(box, document.body);
}
