import { kv } from '@/platform/kv';
import { useEffect, useRef, useState } from 'react';
import { motion, useDragControls, useMotionValue } from 'framer-motion';

const POS_KEY = 'wxp-calc-pos';
const loadPos = (): { x: number; y: number } => { try { const p = JSON.parse(kv.getItem(POS_KEY) || ''); if (typeof p?.x === 'number' && typeof p?.y === 'number') return p; } catch { /* ignore */ } return { x: 0, y: 0 }; };
import { Calculator, X, Trash2, Copy, GripHorizontal, Minus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { getCalcData, saveCalcData, CALC_CHANGED_EVENT, type CalcHist as Hist } from '../lib/calcStore';

// Safe recursive-descent evaluator (no eval). Supports + - * x × / ^ % ( ), sqrt sin cos tan (degrees), abs round, pi, ans, mr
function evaluate(src: string, vars: Record<string, number>): number {
  const s = src.replace(/[x×]/gi, (m, i) => (/[a-z]/i.test(src[i - 1] || '') || /[a-z]/i.test(src[i + 1] || '') ? m : '*')).replace(/÷/g, '/').replace(/,/g, '');
  let i = 0;
  const peek = () => { while (s[i] === ' ') i++; return s[i]; };
  const expr = (): number => { let v = term(); for (;;) { const c = peek(); if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v; } };
  const term = (): number => { let v = power(); for (;;) { const c = peek(); if (c === '*') { i++; v *= power(); } else if (c === '/') { i++; v /= power(); } else return v; } };
  const power = (): number => { const b = unary(); if (peek() === '^') { i++; return Math.pow(b, power()); } return b; };
  const unary = (): number => { const c = peek(); if (c === '-') { i++; return -unary(); } if (c === '+') { i++; return unary(); } return postfix(); };
  const postfix = (): number => { let v = atom(); while (peek() === '%') { i++; v /= 100; } return v; };
  const atom = (): number => {
    const c = peek();
    if (c === '(') { i++; const v = expr(); if (peek() !== ')') throw new Error('Missing )'); i++; return v; }
    const num = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) { i += num[0].length; return parseFloat(num[0]); }
    const id = /^[a-z]+/i.exec(s.slice(i));
    if (id) {
      i += id[0].length; const n = id[0].toLowerCase();
      if (n in vars) return vars[n];
      const fns: Record<string, (x: number) => number> = {
        sqrt: Math.sqrt, abs: Math.abs, round: Math.round,
        sin: x => Math.sin(x * Math.PI / 180), cos: x => Math.cos(x * Math.PI / 180), tan: x => Math.tan(x * Math.PI / 180),
      };
      if (fns[n] && peek() === '(') return fns[n](atom());
      throw new Error(`Unknown "${n}"`);
    }
    throw new Error('Invalid expression');
  };
  const v = expr();
  if (i < s.length && peek() !== undefined) throw new Error('Invalid expression');
  if (!isFinite(v)) throw new Error('Not a number');
  return v;
}

const fmt = (n: number) => Number(n.toPrecision(12)).toLocaleString(undefined, { maximumFractionDigits: 10 });

const KEYS = ['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '%', '+', '(', ')', '^', 'sqrt('];

export default function QuickCalculator({ open, onClose, onMinimise }: { open: boolean; onClose: () => void; onMinimise?: () => void }) {
  const [expr, setExpr] = useState('');
  const [error, setError] = useState('');
  const [history, setHistory] = useState<Hist[]>(() => getCalcData().history);
  const [memory, setMemory] = useState<number>(() => getCalcData().memory);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragControls = useDragControls();
  const x = useMotionValue(loadPos().x);
  const y = useMotionValue(loadPos().y);
  const [moved, setMoved] = useState(() => { const p = loadPos(); return p.x !== 0 || p.y !== 0; });
  const savePos = () => {
    // keep at least part of the panel on screen
    const maxX = 24, minX = -(window.innerWidth - 120), maxY = 24, minY = -(window.innerHeight - 60);
    const nx = Math.min(maxX, Math.max(minX, x.get())), ny = Math.min(maxY, Math.max(minY, y.get()));
    x.set(nx); y.set(ny);
    kv.setItem(POS_KEY, JSON.stringify({ x: nx, y: ny }));
    setMoved(nx !== 0 || ny !== 0);
  };
  const ans = history[0]?.result ?? 0;

  useEffect(() => { saveCalcData({ memory, history }); }, [memory, history]);
  useEffect(() => {
    const reload = () => { const d = getCalcData(); setHistory(d.history); setMemory(d.memory); };
    window.addEventListener(CALC_CHANGED_EVENT, reload);
    return () => window.removeEventListener(CALC_CHANGED_EVENT, reload);
  }, []);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 30); }, [open]);

  let preview: number | null = null;
  try { preview = expr.trim() ? evaluate(expr, { pi: Math.PI, ans, mr: memory }) : null; } catch { preview = null; }

  const current = () => preview ?? ans;
  const run = () => {
    if (!expr.trim()) return;
    try {
      const r = evaluate(expr, { pi: Math.PI, ans, mr: memory });
      setHistory(h => [{ expr, result: r, at: Date.now() }, ...h].slice(0, 50));
      setExpr(String(Number(r.toPrecision(12)))); setError('');
    } catch (e) { setError((e as Error).message); }
  };
  const insert = (t: string) => { setExpr(e => e + t); setError(''); inputRef.current?.focus(); };
  const copy = (n: number) => { navigator.clipboard.writeText(String(Number(n.toPrecision(12)))); toast('Copied ' + fmt(n)); };

  if (!open) return null;
  return (
    <motion.div drag dragControls={dragControls} dragMomentum={false} dragListener={false} style={{ x, y }} onDragEnd={savePos} id="wxp-quick-calc"
      initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
      className="fixed bottom-6 right-6 z-[100] w-[min(340px,calc(100vw-2rem))] rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <motion.div className="flex cursor-move items-center gap-2 border-b border-border px-3 py-2"
        onPointerDown={e => dragControls.start(e)}>
        <Calculator className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold">Quick Calc</span>
        <GripHorizontal className="mx-auto h-4 w-4 text-muted-foreground" />
        {moved && <button onClick={() => { x.set(0); y.set(0); kv.removeItem(POS_KEY); setMoved(false); }} onPointerDown={e => e.stopPropagation()} className="text-[10px] text-muted-foreground hover:text-foreground" title="Move back to the corner">Reset</button>}
        {memory !== 0 && <span className="rounded bg-primary/10 px-1.5 text-[10px] font-medium text-primary">M {fmt(memory)}</span>}
        {onMinimise && <button onClick={onMinimise} onPointerDown={e => e.stopPropagation()} data-tour="calc-min" className="rounded p-1 text-muted-foreground hover:bg-muted" title="Minimise to the dock bar" aria-label="Minimise Calc"><Minus className="h-4 w-4" /></button>}
        <button onClick={onClose} onPointerDown={e => e.stopPropagation()} className="rounded p-1 text-muted-foreground hover:bg-muted" title="Close (Esc)"><X className="h-4 w-4" /></button>
      </motion.div>
      <div className="space-y-2 p-3">
        <div className="rounded-lg bg-muted/60 p-2">
          <input ref={inputRef} value={expr} placeholder="e.g. 2.4*3.6+15%"
            onChange={e => { setExpr(e.target.value); setError(''); }}
            onKeyDown={e => { if (e.key === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); run(); } }}
            className="w-full bg-transparent text-right font-mono text-2xl font-semibold outline-none placeholder:text-base placeholder:font-normal placeholder:text-muted-foreground" />
          <div className={cn('h-4 text-right font-mono text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>
            {error || (preview !== null ? '= ' + fmt(preview) : '')}
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1">
          {[['MC', () => setMemory(0)], ['MR', () => insert('mr')], ['MS', () => setMemory(current())], ['M+', () => setMemory(m => m + current())], ['M−', () => setMemory(m => m - current())]].map(([l, f]) => (
            <Button key={l as string} size="sm" variant="ghost" className="h-6 px-0 text-[11px] font-semibold text-muted-foreground" onClick={f as () => void}>{l as string}</Button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {KEYS.map(k => {
            const op = /^[/*\-+%^]$|sqrt\(/.test(k);
            return <Button key={k} size="sm" variant="secondary" className={cn('h-9 font-mono text-sm', op && 'bg-primary/10 text-primary hover:bg-primary/20')} onClick={() => insert(k)}>{k === 'sqrt(' ? '√' : k === '*' ? '×' : k === '/' ? '÷' : k}</Button>;
          })}
          <Button size="sm" variant="outline" className="h-9" onClick={() => insert('ans')}>Ans</Button>
          <Button size="sm" variant="outline" className="h-9" onClick={() => insert('pi')}>π</Button>
          <Button size="sm" variant="outline" className="h-9 text-destructive hover:text-destructive" onClick={() => { setExpr(''); setError(''); }}>C</Button>
          <Button size="sm" className="h-9 text-base font-semibold" onClick={run}>=</Button>
        </div>
        <div className="flex items-center justify-between border-t border-border pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          <span>History</span>
          {history.length > 0 && <button className="flex items-center gap-1 hover:text-destructive" onClick={() => setHistory([])}><Trash2 className="h-3 w-3" />Clear</button>}
        </div>
        <div className="max-h-36 space-y-0.5 overflow-auto">
          {history.length === 0 && <div className="py-2 text-center text-xs text-muted-foreground">No calculations yet</div>}
          {history.map(h => (
            <div key={h.at} className="group flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted">
              <button className="flex-1 truncate text-left font-mono" title="Reuse" onClick={() => { setExpr(h.expr); inputRef.current?.focus(); }}>{h.expr}</button>
              <button className="font-mono font-semibold" title="Insert result" onClick={() => insert(String(Number(h.result.toPrecision(12))))}>= {fmt(h.result)}</button>
              <button className="opacity-0 group-hover:opacity-100" title="Copy" onClick={() => copy(h.result)}><Copy className="h-3 w-3" /></button>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
