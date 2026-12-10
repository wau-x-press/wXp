/** Small building blocks shared by the Business page parts (inputs, cards, chips, a two-tap delete). */
import { ReactNode, useEffect, useState } from 'react';
import { CURRENCY_FORMAT } from '@/types';

export const K = (n: number) => CURRENCY_FORMAT(Number(n) || 0);
export const inputCls = 'h-8 w-full min-w-0 rounded-md border border-input bg-background/40 px-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring';

export function Card({ title, right, children, tour, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; tour?: string; className?: string }) {
  return (
    <section data-tour={tour} className={`rounded-xl border border-border/60 bg-card/60 p-3 min-w-0 ${className}`}>
      {(title || right) && <div className="flex items-center gap-2 mb-2 flex-wrap"><h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground flex-1 min-w-0">{title}</h3>{right}</div>}
      {children}
    </section>
  );
}

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`flex flex-col gap-0.5 min-w-0 ${className}`}><span className="text-[11px] text-muted-foreground">{label}</span>{children}</label>;
}

/** Text input that saves on blur / Enter, so typing does not write the store on every key. */
export function Text({ value, onChange, placeholder, type = 'text', className = '', multiline, ...rest }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string; className?: string; multiline?: boolean; 'aria-label'?: string; list?: string }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  const commit = () => { if (v !== (value ?? '')) onChange(v); };
  if (multiline) return <textarea value={v} onChange={e => setV(e.target.value)} onBlur={commit} placeholder={placeholder} aria-label={rest['aria-label']} className={`${inputCls} h-auto min-h-[64px] py-1.5 ${className}`} />;
  return <input type={type} value={v} onChange={e => { setV(e.target.value); if (type === 'date') onChange(e.target.value); }} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} placeholder={placeholder} className={`${inputCls} ${className}`} {...rest} />;
}

export function Num({ value, onChange, className = '', ...rest }: { value: number; onChange: (v: number) => void; className?: string; 'aria-label'?: string }) {
  const [v, setV] = useState(String(value ?? 0));
  useEffect(() => setV(String(value ?? 0)), [value]);
  const commit = () => { const n = Number(String(v).replace(/[^0-9.\-]/g, '')) || 0; if (n !== value) onChange(n); else setV(String(value)); };
  return <input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} onFocus={e => e.target.select()} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} className={`${inputCls} text-right tabular-nums ${className}`} {...rest} />;
}

export function Btn({ children, onClick, tone = 'ghost', tour, title, disabled, className = '' }: { children: ReactNode; onClick?: () => void; tone?: 'primary' | 'ghost' | 'danger'; tour?: string; title?: string; disabled?: boolean; className?: string }) {
  const t = tone === 'primary' ? 'bg-primary text-primary-foreground hover:bg-primary/90' : tone === 'danger' ? 'text-destructive hover:bg-destructive/10' : 'text-foreground/90 hover:bg-muted/60 border border-border/60';
  return <button type="button" data-tour={tour} title={title} disabled={disabled} onClick={onClick} className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-semibold whitespace-nowrap disabled:opacity-40 [&>svg]:w-3.5 [&>svg]:h-3.5 ${t} ${className}`}>{children}</button>;
}

/** Delete that asks on the first tap ("Sure?") and acts on the second. No browser pop-ups. */
export function DeleteBtn({ onConfirm, label = 'Delete' }: { onConfirm: () => void; label?: string }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => { if (!ask) return; const t = setTimeout(() => setAsk(false), 3000); return () => clearTimeout(t); }, [ask]);
  return <Btn tone="danger" onClick={() => (ask ? onConfirm() : setAsk(true))}>{ask ? 'Tap again to delete' : label}</Btn>;
}

const CHIP: Record<string, string> = {
  paid: 'bg-emerald-500/15 text-emerald-400', part: 'bg-amber-500/15 text-amber-400', due: 'bg-sky-500/15 text-sky-400',
  overdue: 'bg-red-500/15 text-red-400', void: 'bg-muted text-muted-foreground', signed: 'bg-emerald-500/15 text-emerald-400',
  sent: 'bg-sky-500/15 text-sky-400', draft: 'bg-muted text-muted-foreground', declined: 'bg-red-500/15 text-red-400',
};
export function Chip({ kind, children }: { kind: string; children?: ReactNode }) {
  return <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${CHIP[kind] || 'bg-primary/15 text-primary'}`}>{children ?? kind}</span>;
}

export function Stat({ label, value, sub, tone, onClick }: { label: string; value: string; sub?: string; tone?: 'warn' | 'good'; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={!onClick} className="text-left rounded-xl border border-border/60 bg-card/60 p-3 min-w-0 enabled:hover:border-primary/50 transition-colors">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={`text-lg font-bold tabular-nums truncate ${tone === 'warn' ? 'text-amber-400' : tone === 'good' ? 'text-emerald-400' : ''}`}>{value}</div>
      {sub && <div className="text-[11px] text-muted-foreground truncate">{sub}</div>}
    </button>
  );
}

export function downloadText(text: string, filename: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
