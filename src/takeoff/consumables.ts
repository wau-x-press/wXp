/**
 * v6.1 Consumables (test note 18): nails, screws, adhesive, sealant, tape, tie wire, blades…
 * Every element gets them from its own measured lines, so they grow with the job. They are on by
 * default, can be switched off per element (its Consumables switch) or per trade (Settings), and each
 * rate (how much one pack covers) can be changed in Settings. They show as their own Summary lines.
 */
import { TOElement, TOLine, TOSettings, TradeId } from './model';
import { dim, line, num, r3 } from './lib';

export interface ConsRule {
  id: string;
  trade: TradeId;
  desc: string;
  size: string;
  /** What the rate is measured in (m², m, no …). */
  unit: string;
  /** Default: how much one pack covers (in `unit`). */
  per: number;
  orderUnit: string;
  kinds: string[];
  basis: (lines: TOLine[], p: Record<string, any>) => { q: number; note: string };
}

const sum = (lines: TOLine[], re: RegExp, unit?: string) => r3(lines.filter(l => re.test(l.key) && !l.info && !l.cons && (!unit || l.unit === unit)).reduce((s, l) => s + l.net, 0));
const rowsN = (p: Record<string, any>) => (p.rows || []).reduce((s: number, r: any) => s + Math.max(0, num(r.n, 1)), 0);
const sheetArea = (lines: TOLine[]) => r3(sum(lines, /^lin\.(?!coverstrip|skirting)/, 'm²') + sum(lines, /^ceil\.(?!batten|cornice)/, 'm²'));
const cladArea = (lines: TOLine[], p: Record<string, any>) => r3(lines.filter(l => l.key.startsWith('clad.')).reduce((s, l) => s + (l.unit === 'm' ? l.net * num(p.cladCover, 0.15) : l.net), 0));
const lengths = (lines: TOLine[]) => r3(lines.filter(l => l.trade === 'carpentry' && l.unit === 'm' && l.orderUnit === 'lengths' && !l.cons).reduce((s, l) => s + l.net, 0));
const CONC = ['slab', 'edgeBeam', 'padFootings', 'member', 'stumps', 'stairs', 'blockwork', 'path', 'septic'];

export const CONS_RULES: ConsRule[] = [
  /* concrete */
  { id: 'tiewire', trade: 'concrete', desc: 'Tie wire 1.25 mm', size: '1 kg roll', unit: 'm', per: 100, orderUnit: 'rolls', kinds: CONC,
    basis: l => { const bars = sum(l, /^reo\.(n|r)\d/), mesh = sum(l, /^reo\.mesh/); return { q: r3(bars + mesh), note: `${bars} m of bar + ${mesh} m² of mesh` }; } },
  { id: 'formoil', trade: 'concrete', desc: 'Form release oil', size: '4 L can', unit: 'm²', per: 40, orderUnit: 'cans', kinds: CONC,
    basis: l => { const a = sum(l, /^form\./); return { q: a, note: `${a} m² of formwork` }; } },
  { id: 'formnail', trade: 'concrete', desc: 'Formwork nails 75 mm', size: '1 kg pack', unit: 'm²', per: 15, orderUnit: 'packs', kinds: CONC,
    basis: l => { const a = sum(l, /^form\./); return { q: a, note: `${a} m² of formwork` }; } },
  /* masonry */
  { id: 'cutdisc', trade: 'masonry', desc: 'Cutting discs (masonry & steel)', size: 'pack of 5', unit: 'no', per: 300, orderUnit: 'packs', kinds: ['blockwork', 'septic'],
    basis: l => { const b = sum(l, /^mas\.blocks/); return { q: b, note: `${b} blocks` }; } },
  /* carpentry */
  { id: 'blades', trade: 'carpentry', desc: 'Saw blades & drill bits (allowance)', size: 'set', unit: 'm', per: 300, orderUnit: 'sets', kinds: ['walls', 'floorFrame', 'roof', 'deck', 'stairs'],
    basis: l => { const m = lengths(l); return { q: m, note: `${m} m of framing timber` }; } },
  { id: 'deckscrew', trade: 'carpentry', desc: 'Decking screws / nails (galvanised)', size: 'box of 500', unit: 'm²', per: 15, orderUnit: 'boxes', kinds: ['deck', 'stairs'],
    basis: (l, p) => { const a = r3(sum(l, /^deck\.board/) * num(p.boardCover, 0.105)); return { q: a, note: `${a} m² of decking` }; } },
  /* roofing */
  { id: 'roofsealant', trade: 'roofing', desc: 'Roof sealant (neutral cure silicone)', size: 'cartridge', unit: 'm²', per: 40, orderUnit: 'cartridges', kinds: ['roof'],
    basis: l => { const a = r3(l.filter(x => x.key.startsWith('roof.area.')).reduce((s, x) => s + x.net, 0)); return { q: a, note: `${a} m² of roof` }; } },
  { id: 'rivets', trade: 'roofing', desc: 'Pop rivets (gutters & flashings)', size: 'box of 100', unit: 'm', per: 15, orderUnit: 'boxes', kinds: ['roof'],
    basis: l => { const m = sum(l, /^roof\.(gutter$|downpipe|apron|valley|bargemould|ridgecap|bargeflash)/); return { q: m, note: `${m} m of gutter, downpipe and flashings` }; } },
  /* doors & windows */
  { id: 'jsealant', trade: 'joinery', desc: 'Gap filler / sealant around frames', size: 'cartridge', unit: 'no', per: 3, orderUnit: 'cartridges', kinds: ['openings'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} doors & windows` }; } },
  { id: 'jscrews', trade: 'joinery', desc: 'Frame screws, wedges & packers', size: 'box of 100', unit: 'no', per: 4, orderUnit: 'boxes', kinds: ['openings'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} doors & windows` }; } },
  /* joinery (cabinets) */
  { id: 'cabscrews', trade: 'cabinets', desc: 'Cabinet screws (chipboard / confirmat)', size: 'box of 200', unit: 'no', per: 4, orderUnit: 'boxes', kinds: ['cabinets'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} units` }; } },
  { id: 'pva', trade: 'cabinets', desc: 'PVA wood glue', size: '1 L', unit: 'no', per: 8, orderUnit: 'bottles', kinds: ['cabinets'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} units` }; } },
  /* linings & ceilings */
  { id: 'liningnail', trade: 'linings', desc: 'Lining nails / screws 30 mm', size: '500 g pack', unit: 'm²', per: 25, orderUnit: 'packs', kinds: ['walls', 'roof', 'rooms'],
    basis: l => { const a = sheetArea(l); return { q: a, note: `${a} m² of lining & ceiling sheets` }; } },
  { id: 'adhesive', trade: 'linings', desc: 'Construction adhesive', size: '300 mL cartridge', unit: 'm²', per: 10, orderUnit: 'cartridges', kinds: ['walls', 'roof', 'rooms'],
    basis: l => { const a = sheetArea(l); return { q: a, note: `${a} m² of lining & ceiling sheets` }; } },
  { id: 'cladnail', trade: 'linings', desc: 'Galvanised cladding nails 50 mm', size: '1 kg pack', unit: 'm²', per: 10, orderUnit: 'packs', kinds: ['walls'],
    basis: (l, p) => { const a = cladArea(l, p); return { q: a, note: `${a} m² of cladding` }; } },
  /* finishes */
  { id: 'silicone', trade: 'floorfin', desc: 'Silicone sealant (wet areas, tile joints)', size: 'cartridge', unit: 'm²', per: 10, orderUnit: 'cartridges', kinds: ['rooms'],
    basis: l => { const a = sum(l, /^fin\.tiles/); return { q: a, note: `${a} m² of tiles` }; } },
  /* plumbing & drainage */
  { id: 'tape', trade: 'plumbing', desc: 'Thread seal tape', size: 'roll', unit: 'no', per: 3, orderUnit: 'rolls', kinds: ['plumbing'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} fixtures` }; } },
  { id: 'plbsilicone', trade: 'plumbing', desc: 'Silicone sealant (fixtures)', size: 'cartridge', unit: 'no', per: 4, orderUnit: 'cartridges', kinds: ['plumbing'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} fixtures` }; } },
  { id: 'drainglue', trade: 'drainage', desc: 'PVC solvent cement & primer', size: '500 mL', unit: 'm', per: 30, orderUnit: 'cans', kinds: ['septic'],
    basis: l => { const m = sum(l, /^drn\.(pipe|slotted|vent)/); return { q: m, note: `${m} m of drain pipe` }; } },
  /* electrical */
  { id: 'cableties', trade: 'electrical', desc: 'Cable clips & ties', size: 'pack of 100', unit: 'm', per: 40, orderUnit: 'packs', kinds: ['electrical'],
    basis: l => { const m = sum(l, /^ele\.cable/); return { q: m, note: `${m} m of cable` }; } },
  { id: 'etape', trade: 'electrical', desc: 'Insulation tape', size: 'roll', unit: 'no', per: 15, orderUnit: 'rolls', kinds: ['electrical'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} points` }; } },
  { id: 'connectors', trade: 'electrical', desc: 'Cable connectors / terminal strips', size: 'pack of 50', unit: 'no', per: 25, orderUnit: 'packs', kinds: ['electrical'],
    basis: (_l, p) => { const n = rowsN(p); return { q: n, note: `${n} points` }; } },
  /* painting */
  { id: 'masking', trade: 'painting', desc: 'Masking tape 24 mm', size: 'roll', unit: 'm²', per: 40, orderUnit: 'rolls', kinds: ['painting'],
    basis: l => { const a = sum(l, /^pnt\.sealer/); return { q: a, note: `${a} m² painted` }; } },
  { id: 'sandpaper', trade: 'painting', desc: 'Sandpaper (assorted grits)', size: 'pack of 10', unit: 'm²', per: 50, orderUnit: 'packs', kinds: ['painting'],
    basis: l => { const a = sum(l, /^pnt\.sealer/); return { q: a, note: `${a} m² painted` }; } },
  { id: 'filler', trade: 'painting', desc: 'Filler / putty', size: '1 kg tub', unit: 'm²', per: 60, orderUnit: 'tubs', kinds: ['painting'],
    basis: l => { const a = sum(l, /^pnt\.sealer/); return { q: a, note: `${a} m² painted` }; } },
];

export const consRulesFor = (kind: string) => CONS_RULES.filter(r => r.kinds.includes(kind));

/** Consumable lines for one element, worked out from its own lines. */
export function consumableLines(el: TOElement, lines: TOLine[], s: TOSettings): TOLine[] {
  if (el.params?.consumables === false) return [];
  const out: TOLine[] = [];
  for (const r of consRulesFor(el.kind)) {
    if (s.consOff?.[r.trade]) continue;
    const b = r.basis(lines, el.params || {});
    if (!(b.q > 0)) continue;
    const per = num(s.consRates?.[r.id], r.per) > 0 ? num(s.consRates?.[r.id], r.per) : r.per;
    out.push(line(`cons.${r.id}`, r.trade, r.desc, r.unit, [dim(1, [b.q], `${el.name}: ${b.note}, 1 ${r.orderUnit.replace(/s$/, '')} per ${per} ${r.unit}`)],
      { size: r.size, per, orderUnit: r.orderUnit, noWaste: true, cons: true }));
  }
  return out;
}
