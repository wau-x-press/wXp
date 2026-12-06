import { kv } from '@/platform/kv';
/** Quick Calculator memory + history — saved locally and carried in JSON exports / Drive backups. */
export type CalcHist = { expr: string; result: number; at: number };
export interface CalcData { memory: number; history: CalcHist[] }

const HIST_KEY = 'wxp-calc-history';
const MEM_KEY = 'wxp-calc-memory';
export const CALC_CHANGED_EVENT = 'wxp:calc-changed';

const cleanHist = (v: unknown): CalcHist[] =>
  Array.isArray(v) ? v.filter(h => h && typeof h.expr === 'string' && typeof h.result === 'number' && typeof h.at === 'number').slice(0, 50) : [];

export function getCalcData(): CalcData {
  let history: CalcHist[] = []; let memory = 0;
  try { history = cleanHist(JSON.parse(kv.getItem(HIST_KEY) || '[]')); } catch { /* ignore */ }
  try { const m = JSON.parse(kv.getItem(MEM_KEY) || '0'); if (typeof m === 'number' && isFinite(m)) memory = m; } catch { /* ignore */ }
  return { memory, history };
}

export function saveCalcData(d: CalcData) {
  kv.setItem(HIST_KEY, JSON.stringify(d.history.slice(0, 50)));
  kv.setItem(MEM_KEY, JSON.stringify(d.memory));
}

/** Restore from a backup. Older backups without it leave the current calculator alone. */
export function importCalcData(p: unknown) {
  if (!p || typeof p !== 'object') return;
  const v = p as Partial<CalcData>;
  saveCalcData({ memory: typeof v.memory === 'number' && isFinite(v.memory) ? v.memory : 0, history: cleanHist(v.history) });
  window.dispatchEvent(new Event(CALC_CHANGED_EVENT));
}
