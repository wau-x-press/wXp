/**
 * Take-Off data model (v5.5). Everything is plain JSON so it saves with the project.
 *
 * A project's take-off is a list of ELEMENTS (a slab, a set of walls, a roof section, the
 * plumbing fixtures, ...). Each element has a KIND (see kinds.ts) that turns its inputs into
 * dimension-paper LINES. Lines with the same KEY are added together in the SUMMARY, waste is
 * applied per trade, and the total is rounded up to stock lengths / sheets / bags. BOQ rows link
 * to a summary key, so changing one wall updates every stud, sheet and bag automatically.
 */

export type TradeId =
  | 'prelims' | 'site' | 'excav' | 'concrete' | 'masonry' | 'steel' | 'carpentry' | 'roofing'
  | 'joinery' | 'cabinets' | 'linings' | 'ceilings' | 'floorfin' | 'plumbing' | 'drainage' | 'electrical' | 'painting'
  | 'external' | 'cleanup';

/**
 * Trades in build order, with the wXp BOQ category they normally land in.
 * v6.1: headings follow the ASMM / ANZSMM trade sections (Preliminaries, Excavation, Concrete, Masonry,
 * Metalwork, Carpentry, Roofing, Doors & windows / hardware, Joinery, Linings, Tiling, Plumbing, Drainage,
 * Electrical, Painting, External works), keeping PNG practice (stumps, louvres) where it differs.
 * Joinery (cabinets) and Drainage (septic, trenches) are now trades of their own.
 */
export const TRADES: { id: TradeId; label: string; cat: string }[] = [
  { id: 'prelims', label: 'Preliminaries', cat: 'preliminaries' },
  { id: 'site', label: 'Site preparation', cat: 'foundation' },
  { id: 'excav', label: 'Excavation & earthworks', cat: 'foundation' },
  { id: 'concrete', label: 'Concrete, formwork & reinforcement', cat: 'foundation' },
  { id: 'masonry', label: 'Masonry (blockwork)', cat: 'walling' },
  { id: 'steel', label: 'Stumps, posts & metalwork', cat: 'foundation' },
  { id: 'carpentry', label: 'Carpentry & framing', cat: 'walling' },
  { id: 'roofing', label: 'Roofing & rainwater goods', cat: 'roofing' },
  { id: 'joinery', label: 'Doors, windows & hardware', cat: 'doors' },
  { id: 'cabinets', label: 'Joinery (cabinets & wardrobes)', cat: 'joinery' },
  { id: 'linings', label: 'Wall linings & cladding', cat: 'walling' },
  { id: 'ceilings', label: 'Ceilings', cat: 'walling' },
  { id: 'floorfin', label: 'Floor & wall finishes (tiling)', cat: 'finishing' },
  { id: 'plumbing', label: 'Plumbing (water & fixtures)', cat: 'plumbing' },
  { id: 'drainage', label: 'Drainage & septic', cat: 'plumbing' },
  { id: 'electrical', label: 'Electrical', cat: 'electrical' },
  { id: 'painting', label: 'Painting', cat: 'finishing' },
  { id: 'external', label: 'External works', cat: 'external' },
  { id: 'cleanup', label: 'Clean-up & handover', cat: 'preliminaries' },
];
export const tradeLabel = (t: TradeId) => TRADES.find(x => x.id === t)?.label ?? t;
export const tradeIndex = (t: TradeId) => TRADES.findIndex(x => x.id === t);

export type MixName = '1:1.5:3' | '1:2:4' | '1:3:6' | '1:4:8' | '1:10:12';
export const MIXES: MixName[] = ['1:1.5:3', '1:2:4', '1:3:6', '1:4:8', '1:10:12'];
/** What each element's concrete is used for — decides the preset mix. */
export type MixUse = 'slab' | 'footing' | 'pad' | 'member' | 'blinding' | 'path' | 'post';
export const MIX_USES: { id: MixUse; label: string }[] = [
  { id: 'slab', label: 'Floor slabs' }, { id: 'footing', label: 'Strip footings & edge beams' },
  { id: 'pad', label: 'Pad footings (stumps)' }, { id: 'member', label: 'Columns, beams & stairs' },
  { id: 'blinding', label: 'Blinding' }, { id: 'path', label: 'Paths & aprons' }, { id: 'post', label: 'Fence & gate posts' },
];
/** Budget = the owner's own researched ratios (v26f take-off sheet); Standard = normal structural nominal mixes. Both editable. */
export const MIX_PRESETS: Record<'budget' | 'standard', Record<MixUse, MixName>> = {
  budget: { slab: '1:4:8', footing: '1:4:8', pad: '1:10:12', member: '1:3:6', blinding: '1:4:8', path: '1:4:8', post: '1:3:6' },
  standard: { slab: '1:2:4', footing: '1:2:4', pad: '1:2:4', member: '1:2:4', blinding: '1:3:6', path: '1:3:6', post: '1:2:4' },
};

export interface TOElement {
  id: string;
  kind: string;
  name: string;
  on: boolean;
  /** Field values; table fields hold arrays of row objects. */
  params: Record<string, any>;
}

export interface TOSettings {
  /** Waste % added per trade before rounding up (shown on every summary row). */
  waste: Partial<Record<TradeId, number>>;
  /** Which concrete mixes to use: budget (lowest cost) or standard (up to code). */
  mixPreset: 'budget' | 'standard';
  /** Per-use mix overrides on top of the preset. */
  mixOverride: Partial<Record<MixUse, MixName>>;
  /** Mix on site (cement/sand/aggregate) or ready-mixed delivered (m³). */
  concreteSupply: 'site' | 'delivered';
  /** Add 2 trimmer studs per opening (+2 jack studs per door). Off = the v26f take-off sheet method. */
  jackStuds: boolean;
  /** Add a lintel over every door and window. */
  lintels: boolean;
  /** Constants (numbers) — all editable in Settings. */
  c: Record<string, number>;
  /** v6.1: consumables switched off for a whole trade (missing = on). */
  consOff: Partial<Record<TradeId, boolean>>;
  /** v6.1: consumable rates changed from the default (how much one pack covers). */
  consRates: Record<string, number>;
}

/** v6.1 Project Check: suggestions pasted back from a review, ticked off one by one. */
export interface ReviewNote { id: string; text: string; done: boolean; at: string }

export interface TakeoffState {
  elements: TOElement[];
  settings: TOSettings;
  /** Rough estimate inputs (client budget price before the full take-off). */
  rough?: Record<string, any>;
  /** Rough estimate approved by the client → full take-off in use. */
  roughApproved?: boolean;
  /** v6.2: rough estimate options: price from the quick answers or the measured take-off (SketchUp), labour on/off. */
  roughOpts?: { source?: 'answers' | 'model'; labour?: boolean };
  /** v6.2: the last SketchUp take-off file brought in (Update from SketchUp). */
  sketchup?: {
    fileName: string; exportedAt: string; importedAt: string; lastModified?: number; checks?: string[];
    views?: { id: string; file: string }[]; cad?: { id: string; file: string }[]; levels?: { ngl?: number; floor?: number };
    /** v6.4: the SketchUp model the last file came from (warns before a different model is brought in). */
    model?: string;
  };
  /** v6.1: review notes (Project Check → Paste review notes). */
  reviewNotes?: ReviewNote[];
}

export const DEFAULT_CONSTANTS: Record<string, number> = {
  dryVolume: 1.54,        // wet → dry volume of concrete materials
  cementDensity: 1440,    // kg per m³ of cement
  bagKg: 40,              // cement bag
  workingSpace: 0.15,     // extra excavation each side of footings (m)
  bulking: 1.25,          // spoil bulking factor for cart-away
  studSpacing: 0.6,
  nogRows: 2,
  timberLen: 3.0,         // studs, plates, noggins stock length
  longLen: 6.0,           // rafters, bearers, joists stock length
  sheetM2: 2.88,          // 2400 × 1200 sheet
  meshSheetM2: 14.4,      // F62 6.0 × 2.4
  membraneRollM2: 200,    // Visqueen 2 m × 100 m
  chairM2: 0.56,          // one bar chair per 0.56 m²
  chairsPerBag: 100,
  barLen: 6.0,
  formplyM2: 2.88,
  purlinSpacing: 0.9,
  trussSpacing: 0.9,
  battenSpacing: 0.45,
  sisalationRollM2: 75,
  chickenWireRollM2: 27,
  strapRollM: 30,
  ridgeCapLen: 2.3,       // effective cover of a 2.4 m piece
  mouldLen: 2.3,
  gutterLen: 5.8,
  pipeLen: 5.8,
  waterPipeLen: 6.0,
  webFactor: 0.3,         // truss webs as a share of chord length
  roofScrewsM2: 6,
  screwsPerBox: 100,
  nailsLmPerPack: 50,     // one 400 g pack of framing nails per 50 lm of framing
  paintCoverage: 12,      // m² per litre per coat
  paintCanL: 4,
  tileCartonM2: 1.53,
  adhesiveBagM2: 4,
  cablePerPoint: 8,       // m of cable per light / power point
  cableRollM: 100,
  conduitPerPoint: 3,
  conduitLen: 4,
  blocksPerM2: 12.5,
  mortarBagsPerM2: 0.2,
  mortarSandM3PerM2: 0.02,
  waterPipePerFixture: 6,
  drainPipePerFixture: 4,
  // v6.1
  hotPipePerFixture: 5,   // m of hot pipe per hot outlet when no run is measured
  clipSpacing: 1.0,       // pipe clips every … m
  ventHeight: 3.0,        // vent stack height (m)
  cabSheetM2: 2.88,       // cabinet board sheet 2400 × 1200
  edgingRollM: 50,        // iron-on edging roll (m)
  benchLen: 3.6,          // benchtop stock length (m)
};

export const DEFAULT_WASTE: Partial<Record<TradeId, number>> = {
  site: 0, excav: 0, concrete: 5, masonry: 5, steel: 0, carpentry: 10, roofing: 5, joinery: 0,
  linings: 5, ceilings: 5, floorfin: 10, plumbing: 5, electrical: 5, painting: 5, external: 5,
  cabinets: 15, drainage: 5,
};

export function defaultTakeoff(): TakeoffState {
  return {
    elements: [],
    settings: { waste: { ...DEFAULT_WASTE }, mixPreset: 'budget', mixOverride: {}, concreteSupply: 'site', jackStuds: true, lintels: true, c: { ...DEFAULT_CONSTANTS }, consOff: {}, consRates: {} },
  };
}

/** Fill any missing settings (older saves, new constants added later). */
export function normalizeTakeoff(t: TakeoffState | undefined): TakeoffState {
  const d = defaultTakeoff();
  if (!t) return d;
  const s = t.settings || d.settings;
  return {
    ...t,
    elements: Array.isArray(t.elements) ? t.elements : [],
    settings: {
      ...d.settings, ...s,
      waste: { ...d.settings.waste, ...(s.waste || {}) },
      mixOverride: { ...(s.mixOverride || {}) },
      c: { ...DEFAULT_CONSTANTS, ...(s.c || {}) },
      consOff: { ...(s.consOff || {}) },
      consRates: { ...(s.consRates || {}) },
    },
  };
}

/** One line of dimension paper: times × dimensions = quantity (ddt lines subtract). */
export interface DimRow { t: number; d: number[]; q: number; note?: string; ddt?: boolean }

export interface TOLine {
  key: string;
  trade: TradeId;
  desc: string;
  size?: string;
  /** Unit of the measured (net) quantity: m, m², m³, kg, no, item, week, trip, L */
  unit: string;
  net: number;
  dims: DimRow[];
  /** Stock unit to order in (lengths, sheets, bags, rolls, ...). Missing = order the net unit. */
  orderUnit?: string;
  /** How much one stock unit covers (3 m length, 2.88 m² sheet, 40 kg bag). */
  per?: number;
  /** Bulk material (sand, aggregate): round up to `per` but keep the net unit. */
  bulk?: boolean;
  /** v6.0: each piece is cut from its own stock length and never joined (stumps, studs, posts,
   *  rafters, stringers, lintels). Orders at least one length per piece (or per 2 pieces when two
   *  fit), not just total metres ÷ stock length. */
  whole?: boolean;
  /** Waste is not added (counts like doors, lump sums). */
  noWaste?: boolean;
  /** Information only (roof area, concrete volume when mixed on site, truss count): not added by "Add all to BOQ". */
  info?: boolean;
  /** v6.1: a consumable (nails, screws, sealant…) added by the element's consumables switch. */
  cons?: boolean;
  elementId?: string;
  elementName?: string;
  /** v6.4: the "By element" group (Floor, Walls, Roof…). */
  element?: string;
  /** v6.4: extra facts shown under the row (ceiling thickness, sheets, batten grid, not in model). */
  detail?: LineDetail;
}

export interface LineDetail { thickness?: string; sheets?: number; grid?: string; missing?: boolean }

export interface SumRow {
  key: string;
  trade: TradeId;
  desc: string;
  size: string;
  unit: string;
  net: number;
  wastePct: number;
  gross: number;
  orderUnit: string;
  per: number;
  bulk: boolean;
  /** Quantity to buy (stock units), after waste and rounding up. */
  order: number;
  /** v6.0: stock lengths needed when every piece is cut whole (see TOLine.whole). */
  pieceLengths?: number;
  info: boolean;
  cons?: boolean;
  sources: { elementId: string; name: string; net: number }[];
  /** v6.4: measured quantity per "By element" group. */
  groups?: { name: string; net: number }[];
  detail?: { thickness: string[]; sheets: number; grid: string[]; missing: boolean };
}
