/**
 * Rough Estimate: a handful of client answers build a full take-off model, priced from the price
 * database. When the client approves, the same elements become the detailed take-off.
 */
import { AppState } from '../types';
import { priceTakeoffItems } from './match';
import { withLabourFreight } from '../engine';
import { computeTakeoff } from './engine';
import { TOElement, TakeoffState, normalizeTakeoff, SumRow } from './model';
import { KINDS } from './kinds';

export interface RoughInputs {
  L: number; W: number; H: number;
  floor: 'Concrete slab' | 'Raised on stumps';
  stumpH: number;
  roof: 'Gable' | 'Hip' | 'Dutch gable' | 'Skillion';
  pitch: number; eaves: number;
  intWalls: number;
  extDoors: number; intDoors: number; windows: number;
  wc: number; basin: number; sink: number; shower: number;
  lights: number; power: number;
  verandahL: number; verandahW: number;
  fence: number;
}

export const ROUGH_DEFAULTS: RoughInputs = {
  L: 10, W: 6, H: 2.4, floor: 'Raised on stumps', stumpH: 1.2, roof: 'Gable', pitch: 22.5, eaves: 0.6,
  intWalls: 10, extDoors: 2, intDoors: 3, windows: 6, wc: 1, basin: 1, sink: 1, shower: 1, lights: 8, power: 6,
  verandahL: 0, verandahW: 0, fence: 0,
};

export const ROUGH_FIELDS: { k: keyof RoughInputs; l: string; u?: string; opts?: string[]; group: string }[] = [
  { k: 'L', l: 'Building length', u: 'm', group: 'Building' }, { k: 'W', l: 'Building width', u: 'm', group: 'Building' }, { k: 'H', l: 'Wall height', u: 'm', group: 'Building' },
  { k: 'floor', l: 'Floor', opts: ['Raised on stumps', 'Concrete slab'], group: 'Building' }, { k: 'stumpH', l: 'Floor height above ground', u: 'm', group: 'Building' },
  { k: 'intWalls', l: 'Inside walls (total length)', u: 'm', group: 'Building' },
  { k: 'roof', l: 'Roof', opts: ['Gable', 'Hip', 'Dutch gable', 'Skillion'], group: 'Roof' }, { k: 'pitch', l: 'Pitch', u: '°', group: 'Roof' }, { k: 'eaves', l: 'Eaves overhang', u: 'm', group: 'Roof' },
  { k: 'extDoors', l: 'Outside doors', group: 'Doors & windows' }, { k: 'intDoors', l: 'Inside doors', group: 'Doors & windows' }, { k: 'windows', l: 'Windows (1.2 × 0.9 louvre)', group: 'Doors & windows' },
  { k: 'wc', l: 'Toilets', group: 'Services' }, { k: 'basin', l: 'Hand basins', group: 'Services' }, { k: 'sink', l: 'Kitchen sinks', group: 'Services' }, { k: 'shower', l: 'Showers', group: 'Services' },
  { k: 'lights', l: 'Light points', group: 'Services' }, { k: 'power', l: 'Double power points', group: 'Services' },
  { k: 'verandahL', l: 'Verandah length (0 = none)', u: 'm', group: 'Extras' }, { k: 'verandahW', l: 'Verandah width', u: 'm', group: 'Extras' }, { k: 'fence', l: 'Fence length (0 = none)', u: 'm', group: 'Extras' },
];

const defaults = (kind: string) => {
  const k = KINDS.find(x => x.id === kind)!;
  return Object.fromEntries(k.fields.map(f => [f.k, JSON.parse(JSON.stringify(f.def))]));
};
let seq = 0;
const el = (kind: string, name: string, params: Record<string, any>): TOElement => ({ id: `te_${Date.now().toString(36)}_${(seq++).toString(36)}`, kind, name, on: true, params: { ...defaults(kind), ...params } });

/** Build a whole take-off model from the rough answers. */
export function buildRoughModel(i: RoughInputs): TOElement[] {
  const L = +i.L, W = +i.W, perim = 2 * (L + W), raised = i.floor === 'Raised on stumps';
  const out: TOElement[] = [
    el('prelims', 'Preliminaries', {}),
    el('site', 'Site clearing & set-out', { L, W }),
  ];
  if (raised) {
    out.push(el('stumps', 'Stumps on pads', { groups: [{ ...defaults('stumps').groups[0], name: 'Main floor', layout: 'Grid', L, W, H: Math.round((+i.stumpH + 0.6) * 1000) / 1000 }] }));
    out.push(el('floorFrame', 'Raised floor', { L, W }));
    out.push(el('stairs', 'Entry stairs', { rise: +i.stumpH, n: 1 }));
  } else {
    out.push(el('slab', 'Floor slab', { L, W }));
    out.push(el('edgeBeam', 'Edge beam', { L: perim, slab: out[out.length - 1].id }));
  }
  out.push(el('walls', 'Walls', { H: +i.H, rows: [{ name: 'External walls', type: 'external', length: perim }, { name: 'Internal walls', type: 'internal', length: +i.intWalls }] }));
  out.push(el('openings', 'Doors & windows', { rows: [
    { type: 'door', label: 'D1', w: 0.82, h: 2.04, n: +i.extDoors, loc: 'external', style: 'Solid core' },
    { type: 'door', label: 'D2', w: 0.82, h: 2.04, n: +i.intDoors, loc: 'internal', style: 'Hollow core' },
    { type: 'window', label: 'W1', w: 1.2, h: 0.9, n: +i.windows, loc: 'external', style: 'Louvre' },
  ].filter(r => r.n > 0) }));
  const roofType = i.roof === 'Skillion' ? 'Skillion' : i.roof;
  out.push(el('roof', 'Main roof', { type: roofType, L, W, pitch: i.roof === 'Skillion' ? 5 : +i.pitch, eaves: +i.eaves }));
  if (+i.verandahL > 0 && +i.verandahW > 0) {
    out.push(el('deck', 'Verandah floor', { L: +i.verandahL, W: +i.verandahW, posts: Math.ceil(+i.verandahL / 3) + 1 }));
    out.push(el('roof', 'Verandah roof', { type: 'Verandah', L: +i.verandahL, W: +i.verandahW, pitch: 5, attached: true, eaves: 0.3, ceiling: 'None (rooms set their own)' }));
  }
  out.push(el('plumbing', 'Plumbing', { rows: ([['WC suite', +i.wc], ['Hand basin', +i.basin], ['Kitchen sink', +i.sink], ['Shower', +i.shower]] as [string, number][]).filter(([, n]) => n > 0).map(([type, n]) => ({ room: '', type, n })) }));
  out.push(el('electrical', 'Electrical', { rows: ([['Batten / oyster LED', +i.lights], ['Double power point', +i.power]] as [string, number][]).filter(([, n]) => n > 0).map(([type, n]) => ({ room: '', type, n, run: 0 })) }));
  out.push(el('painting', 'Painting', {}));
  if (+i.fence > 0) out.push(el('fence', 'Fence', { L: +i.fence }));
  out.push(el('cleanup', 'Clean-up & handover', {}));
  return out;
}

export interface RoughPrice { rows: (SumRow & { rate: number; total: number })[]; materials: number; grand: number; priced: number; unpriced: number; labour: number; labourOn: boolean }

/** Price a take-off model from the price database (rates matched by name, like BOQ rows).
 *  v6.2: opts.labour switches labour on/off for this price only (at the Cost Toggles labour rate). */
export function priceTakeoff(state: AppState, t: TakeoffState, opts: { labour?: boolean } = {}): RoughPrice {
  const summary = computeTakeoff(normalizeTakeoff(t)).summary.filter(r => !r.info);
  const cat = { id: 'rough', label: 'Rough', items: summary.map((r, i) => ({ id: `r${i}`, categoryId: 'rough', enabled: true, itemNo: `1.${i + 1}`, displayNo: '', description: r.desc, size: r.size || '-', qty: r.order, unit: r.orderUnit, rate: 0, total: 0, overrides: {}, takeoffKey: r.key })) };
  const priced = priceTakeoffItems([cat], state.materials || [], state.priceDatabase || [])[0].items;
  const rows = summary.map((r, i) => { const rate = priced[i]?.rate || 0; return { ...r, rate, total: Math.round(rate * r.order * 100) / 100 }; });
  const materials = Math.round(rows.reduce((s, r) => s + r.total, 0) * 100) / 100;
  const labourOn = opts.labour ?? !!state.costToggles?.labour;
  const st = state.costToggles ? { ...state, costToggles: { ...state.costToggles, labour: labourOn } } : state;
  const labour = labourOn ? Math.round(materials * ((state.costToggles?.labourRate ?? 0) / 100) * 100) / 100 : 0;
  return { rows, materials, grand: withLabourFreight(st, materials), priced: rows.filter(r => r.rate > 0).length, unpriced: rows.filter(r => !(r.rate > 0)).length, labour, labourOn };
}

/** v6.2: where the rough price comes from. 'model' = the measured take-off (e.g. imported from SketchUp). */
export const roughSource = (t: TakeoffState): 'answers' | 'model' =>
  t.roughOpts?.source ?? (t.elements.some(e => e.kind === 'sketchup') ? 'model' : 'answers');

/** v6.2: the rough estimate as the Take-Off step 1 shows it (source + labour switch). null = not started. */
export function roughPrice(state: AppState, t: TakeoffState): RoughPrice | null {
  const src = roughSource(t);
  const labour = t.roughOpts?.labour ?? true;
  if (src === 'model') return t.elements.length ? priceTakeoff(state, t, { labour }) : null;
  if (!t.rough && !t.roughApproved) return null;
  return priceTakeoff(state, { ...t, elements: buildRoughModel({ ...ROUGH_DEFAULTS, ...(t.rough || {}) }) }, { labour });
}
