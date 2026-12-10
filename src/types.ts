import { kv } from '@/platform/kv';
export interface ProjectDetails {
  name: string;
  location: string;
  client: string;
  contractor: string;
  date: string;
  referenceNo: string;
}

export interface Dimensions {
  mode: 'simple' | 'detailed';
  length: number;
  width: number;
  height: number;
  partitionLM: number;
  walls: WallEntry[];
}

export interface WallEntry {
  id: string;
  label: string;
  length: number;
  height: number;
}

export interface Opening {
  id: string;
  type: 'door' | 'window';
  label: string;
  width: number;
  height: number;
  qty: number;
}

export interface CostToggles {
  labour: boolean;
  labourRate: number;
  freight: boolean;
  freightRate: number;
  /** % of materials for unforeseen costs */
  contingency?: boolean;
  contingencyRate?: number;
  wallLinings: boolean;
  roofing: boolean;
}

export interface CladdingConfig {
  interior: 'GYPS' | 'PLYW' | 'FIBC';
  exterior: 'EIFS' | 'WBRD' | 'MTLC' | 'RNDP';
}

export interface EstimateItem {
  id: string;
  /** v3.57 — sticky note: a quick reminder to come back to this row */
  stickyNote?: { text: string; at: string };
  categoryId: string;
  enabled: boolean;
  itemNo: string;
  displayNo: string;
  description: string;
  size: string;
  qty: number;
  unit: string;
  rate: number;
  total: number;
  formula?: string;
  /** v3.26 Excel-style qty formula as typed (row links stored as {id:itemId}); qty holds the result */
  qtyFormula?: string;
  /** Set when qtyFormula can't be read — qty is left unchanged */
  qtyFormulaError?: string;
  /** Set when a linked row was deleted — the formula was frozen to its last value */
  qtyFormulaBroken?: string;
  /** Qty the Take-Off gives this row (0 = not linked). Set by recalculate. */
  autoQty?: number;
  /** v5.5 Take-Off summary key this row follows (qty = take-off order quantity unless overridden). */
  takeoffKey?: string;
  timberLength?: string;
  locked?: boolean;
  rateSource?: RateSource;
  /** ID of the Material this item is linked to (set when description matches) */
  materialId?: string;
  /** True when cross-referencing couldn't find a matching material for this item */
  unlinked?: boolean;
  overrides: Partial<{
    qty: number;
    rate: number;
    description: string;
    size: string;
    enabled: boolean;
    unit: string;
    timberLength: string;
    rateSource: RateSource;
    materialId: string;
    /** True when the user manually set the rate — prevents auto-update by crossReferenceItems */
    rateOverridden: boolean;
  }>;
}

export interface Category {
  id: string;
  label: string;
  items: EstimateItem[];
}

export interface BuildVersion {
  id: string;
  name: string;
  description: string;
  itemQuantities: Record<string, number>;
  /** v3.26 qty formulas per item for this build version (row links resolve to base quantities) */
  itemQtyFormulas?: Record<string, string>;
  /** v3.42 items whose build qty the user typed by hand */
  itemQtyManual?: Record<string, boolean>;
  /** v3.32 build pricing — this build's own rate per base item (missing = base rate) */
  itemRates?: Record<string, number>;
  /** Where each build rate came from */
  itemRateSources?: Record<string, 'quote' | 'manual'>;
  /** v3.37 per-row link: which price entry / supplier a build row's rate came from */
  itemRateRefs?: Record<string, { priceEntryId?: string; supplierName?: string }>;
  /** Supplier quote this build is priced from */
  supplierQuoteId?: string;
  supplierName?: string;
  /** Base items left out of this build only */
  removedItemIds?: string[];
  /** Items that exist only in this build */
  extraItems?: BuildExtraItem[];
}

export interface BuildExtraItem {
  id: string;
  categoryId: string;
  description: string;
  size: string;
  unit: string;
  qty: number;
  rate: number;
}

export interface DDTSummary {
  grossWallArea: number;
  doorDeductions: number;
  windowDeductions: number;
  framingDeductions: number;
  netWallArea: number;
  extCladdingArea: number;
  intLiningArea: number;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  percentage: number;
  amount: number;
}

export interface PaymentReceived {
  id: string;
  description: string;
  amount: number;
  date: string;
}

export interface InvoiceExtraCharge {
  id: string;
  description: string;
  amount: number;
  billNow: boolean;
  /** Date done (billed now) or the trigger/milestone (later), e.g. "Upon construction stage 2". */
  note: string;
}

export interface InvoiceData {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  invoiceNo: string;
  invoiceDate: string;
  lineItems: InvoiceLineItem[];
  notes: string;
  useDefaultBranding: boolean;
  customLogoUrl: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  bankBranch: string;
  gstEnabled: boolean;
  percentageBase: 'project' | 'materials';
  showPayments: boolean;
  paymentsReceived: PaymentReceived[];
  /** Fixed-fee charges outside the percentage lines. billNow = on this invoice; otherwise listed as "to be invoiced later" (not in totals). */
  extraCharges?: InvoiceExtraCharge[];
  /** Print the fee-basis / variation wording under the totals. */
  showFeeBasis?: boolean;
  signature: string;
  useDigitalSignature: boolean;
}

export interface PriceEntry {
  id: string;
  description: string;
  size: string;
  unit: string;
  rate: number;
  supplierName: string;
  quoteRef: string;
  quoteDate: string;
  keywords: string[];
  aliases: string[];
  isEstimate?: boolean;
  estimatedFrom?: { lowSize: string; lowRate: number; highSize: string; highRate: number };
  /** Supplier stock code from the quotation (e.g. "5-00-0003") */
  stockCode?: string;
  /** Section header this item falls under in the quotation (e.g. "WALLING WORKS") */
  section?: string;
  /** Historical rates for this price entry — older rates pushed here when updated */
  priceHistory?: { rate: number; date: string; supplierName: string }[];
  /** v3.47 Auto-calculated (estimated) material — size, price and supplier were worked out, not quoted */
  autoCalc?: AutoCalcInfo;
  /** v3.50 From a quote marked "Discounted / special price" — not an everyday rate */
  isDiscounted?: boolean;
  /** v6.2 Added by the app for an imported item with no price yet: shown as "Price missing" until a rate is typed. */
  unpriced?: boolean;
}

export interface AutoCalcInfo {
  method: 'size-scale' | 'supplier-ratio' | 'manual' | 'smart-scale';
  /** smart-scale only: how the size was compared (length, area, section, volume, weight, count) */
  scaleMode?: string;
  /** smart-scale only: multiplier applied to the source per-piece price */
  scaleFactor?: number;
  sourceEntryId?: string;
  sourceLabel?: string;
  targetSize: string;
  targetSupplier: string;
  packType: 'piece' | 'carton';
  packQty: number;
  marginPct: number;
  baseRate: number;
  createdAt: string;
  /** Real quote entries the user dismissed as "not a match" */
  dismissedIds?: string[];
}





/** Normalise a size string for comparison: "75×50mm @ 3M" → "75x50@3" */
export function normalizeSize(s: string): string {
  return s
    .replace(/×/g, 'x')
    .replace(/mm/gi, '')
    .replace(/[/@]/g, ' ')
    .replace(/\s+/g, '')
    .replace(/\.0(?=m|$)/gi, '') // "3.0m" → "3m"
    .replace(/m$/i, '')          // strip trailing "m"
    .toLowerCase();
}



/** Parse a numeric length from a size string like "3.0m", "4.2M", "12ft" etc */
export function parseLengthFromSize(sizeStr: string): number | null {
  // Try metres first
  const mMatch = sizeStr.match(/(\d+\.?\d*)\s*m(?:tr?s?)?/i);
  if (mMatch) return parseFloat(mMatch[1]);
  // Try feet
  const ftMatch = sizeStr.match(/(\d+\.?\d*)\s*(?:ft|foot|feet|')/i);
  if (ftMatch) return parseFloat(ftMatch[1]) * 0.3048;
  return null;
}

/** Interpolate a price for a missing length from two known lengths */
export function interpolatePrice(
  targetLength: number,
  entries: { length: number; rate: number; size: string }[],
): { rate: number; lowSize: string; lowRate: number; highSize: string; highRate: number } | null {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => a.length - b.length);
  // Find bracket
  let low = sorted[0];
  let high = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (sorted[i].length <= targetLength && sorted[i + 1].length >= targetLength) {
      low = sorted[i];
      high = sorted[i + 1];
      break;
    }
  }
  if (low.length === high.length) return null;
  const ratio = (targetLength - low.length) / (high.length - low.length);
  const rate = Math.round((low.rate + ratio * (high.rate - low.rate)) * 100) / 100;
  return { rate, lowSize: low.size, lowRate: low.rate, highSize: high.size, highRate: high.rate };
}

export interface SupplierQuote {
  id: string;
  supplierName: string;
  quoteRef: string;
  date: string;
  items: PriceEntry[];
  /** Actual quotation number from the document */
  quotationNumber?: string;
  /** Salesperson name from the quotation */
  salesperson?: string;
  /** Supplier TIN number */
  tinNumber?: string;
  /** Supplier physical/postal address */
  supplierAddress?: string;
  /** Supplier phone number(s) */
  supplierPhone?: string;
  /** Supplier email */
  supplierEmail?: string;
  /** Section headers from the quotation with item index ranges */
  sectionHeaders?: { name: string; startIndex: number; endIndex: number }[];
  /** Every printed line exactly as imported (including duplicates), in printed order */
  rawLines?: QuoteRawLine[];
}

/** Fill blank supplier contact details (address/phone/email/TIN) from the most
 *  recent existing quote by the same supplier. Never overwrites values already set. */
export function fillSupplierDetails(quote: SupplierQuote, existing: SupplierQuote[]): SupplierQuote {
  const name = quote.supplierName.trim().toLowerCase();
  const prior = existing
    .filter(q => q.supplierName.trim().toLowerCase() === name)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (prior.length === 0) return quote;
  const pick = (k: 'supplierAddress' | 'supplierPhone' | 'supplierEmail' | 'tinNumber') =>
    quote[k]?.trim() || prior.find(q => q[k]?.trim())?.[k] || undefined;
  return {
    ...quote,
    supplierAddress: pick('supplierAddress'),
    supplierPhone: pick('supplierPhone'),
    supplierEmail: pick('supplierEmail'),
    tinNumber: pick('tinNumber'),
  };
}

/** One quote line exactly as printed on the supplier document. */
export interface QuoteRawLine {
  lineNo: string;
  stockCode?: string;
  description: string;
  size: string;
  qty?: number;
  unit: string;
  rate: number;
  amount?: number;
  /** The single shared price database entry this line matched or created */
  priceEntryId: string;
}

const QUOTE_UNIT_MAP: Record<string, string> = {
  pce: 'ea', pcs: 'ea', pc: 'ea', ea: 'ea', each: 'ea',
  mtr: 'm', mtrs: 'm', m: 'm', lm: 'lm',
  bg: 'bag', bag: 'bag', bags: 'bag',
  pr: 'pair', pair: 'pair', pairs: 'pair',
  rol: 'roll', roll: 'roll', rolls: 'roll',
  ctn: 'box', pkt: 'pkt', sht: 'sheet', set: 'sets', sets: 'sets',
  len: 'length', lgth: 'length',
};

/** Price entry ids a quote references that NO other quote references (safe to remove with it). */
export function quoteOnlyEntryIds(quote: SupplierQuote, allQuotes: SupplierQuote[]): Set<string> {
  const idsOf = (q: SupplierQuote) => [...q.items.map(i => i.id), ...(q.rawLines || []).map(r => r.priceEntryId)];
  const usedElsewhere = new Set(allQuotes.filter(q => q.id !== quote.id).flatMap(idsOf));
  return new Set(idsOf(quote).filter(id => !usedElsewhere.has(id)));
}

/** Matching only: treats supplier unit codes (PCE, MTR, BG…) as app units. Never store the result. */
export function normaliseQuoteUnit(raw: string): string {
  const u = raw.trim().toLowerCase().replace(/\.$/, '');
  return QUOTE_UNIT_MAP[u] ?? (u || 'ea');
}

export interface RateSource {
  priceEntryId: string;
  supplierName: string;
  quoteRef: string;
}

export interface QuoteReference {
  id: string;
  text: string;
  categoryId?: string;
}

export function generateKeywords(description: string, size: string, aliases?: string[]): string[] {
  const raw = `${description} ${size} ${(aliases || []).join(' ')}`.toLowerCase();
  const tokens = raw.split(/[\s,./()×x\-@#&]+/).filter(t => t.length >= 2);
  return [...new Set(tokens)];
}

export function fuzzyMatchScore(itemDesc: string, itemSize: string, entry: PriceEntry): number {
  const itemKw = generateKeywords(itemDesc, itemSize);
  if (itemKw.length === 0) return 0;
  let score = 0;
  for (const kw of itemKw) {
    if (entry.keywords.some(ek => ek.includes(kw) || kw.includes(ek))) score++;
  }
  return score;
}

/** A tagged alias (description or size) for a material */
export interface MaterialAlias {
  id: string;
  label: string;
  /** How many times this alias has been used in BOQ lines (for "most used" sorting) */
  useCount: number;
}

/** Default material group categories */
export const DEFAULT_MATERIAL_GROUPS = [
  'Timbers',
  'PVC Pipes',
  'Paints',
  'Roofing',
  'Concrete & Cement',
  'Plywood & Boards',
  'Tiles & Finishing',
  'Doors & Hardware',
  'Windows & Glazing',
  'Plumbing Fittings',
  'Electrical',
  'Fixings & Fasteners',
  'Other',
];

/** @deprecated Use DEFAULT_MATERIAL_GROUPS + customMaterialGroups */
export const MATERIAL_GROUPS = DEFAULT_MATERIAL_GROUPS;

export type MaterialGroupName = string;

/** Get the full list of material groups (defaults + custom) */
export function getAllMaterialGroups(customGroups?: string[]): string[] {
  if (!customGroups || customGroups.length === 0) return DEFAULT_MATERIAL_GROUPS;
  const combined = [...DEFAULT_MATERIAL_GROUPS];
  for (const g of customGroups) {
    if (!combined.includes(g)) combined.push(g);
  }
  return combined;
}

/**
 * Top-level Material concept. Groups price entries under a named material
 * (e.g. "Common Plywood", "Dressed Timber 75×50mm").
 * Each material has one unit, one weight, multiple description aliases,
 * multiple size aliases, and linked price entry IDs.
 */
export interface Material {
  id: string;
  /** Human-readable name, e.g. "Common Plywood" */
  name: string;
  /** Material group category, e.g. "Timbers", "PVC Pipes", or custom */
  group: string;
  /** Default unit for this material, e.g. "sheet", "lengths", "bag" */
  unit: string;
  /** Weight per unit (kg). 0 = not set */
  weight: number;
  /** Description aliases — different names suppliers/users call this material */
  descriptionAliases: MaterialAlias[];
  /** Size aliases — available sizes/dimensions for this material */
  sizeAliases: MaterialAlias[];
  /** IDs of PriceEntry items that belong to this material */
  priceEntryIds: string[];
  /** Default size to auto-fill when this material is selected */
  defaultSize: string;
  /** Default rate to auto-fill (best/most-recent price) */
  defaultRate: number;
  /** True when this material was auto-created from imported quotations (not manually created by user) */
  autoCreated?: boolean;
  /** ID of the parent material (when this material has been merged under a parent) */
  parentMaterialId?: string;
  /** IDs of child materials that have been merged under this parent */
  childMaterialIds?: string[];
  /** Manually entered rate (when no quotation price is linked) */
  manualRate?: number;
  /** v3.58 Set when the material moved to another group; cleared when the user confirms the move */
  movedAt?: string;
  /** Sub-category within the group, e.g. "Studs" under "Timbers" */
  subCategory?: string;
  /** True when the material hasn't completed all workflow steps */
  incomplete?: boolean;
  /** Tracks which workflow steps have been completed */
  completedSteps?: { description: boolean; size: boolean; unit: boolean; rate: boolean };
  /** v3.48 Created from an auto-estimate — shown with an AUTO badge until a real quote replaces it */
  isEstimate?: boolean;
}

/** Position/scale of a drawing within the page layout — persists across sessions */
export interface PreviewPosition {
  /** Horizontal offset in mm from default centered position (positive = right) */
  x: number;
  /** Vertical offset in mm from default centered position (positive = up) */
  y: number;
  /** Zoom multiplier on the fit-to-area scale (1.0 = fit, 2.0 = 2x larger) */
  scale: number;
  /** Rotation in degrees clockwise (0, 90, 180, 270) */
  rotation: number;
  /** Crop window as fractions (0–1) of the displayed source image — hides old CAD borders/title blocks */
  crop?: { l: number; t: number; r: number; b: number };
  /** Placement locked — editor drag/zoom then moves the whole page view instead */
  locked?: boolean;
  /** "FOR CONSTRUCTION" stamp centre in mm from the viewport's top-left; absent = hidden */
  stamp?: { x: number; y: number };
}

export interface DrawingEntry {
  id: string;
  number: string;
  title: string;
  revision: string;
  date: string;
  status: 'For Construction' | 'For Approval' | 'Preliminary' | 'As Built' | 'Draft' | 'Final';
  /** Uploaded drawing file URL — temporary during upload, stripped from backups */
  fileUrl?: string;
  /** File type for the uploaded drawing */
  fileType?: 'image' | 'pdf';
  /** Google Drive file ID — primary storage reference */
  driveFileId?: string;
  /** Medium-res image thumbnail (~1000px) for register & positioning preview */
  thumbnailUrl?: string;
  /** Cached preview data URL — loaded on demand, not backed up */
  previewDataUrl?: string;
  /** Position/scale of the drawing within the page layout */
  previewPosition?: PreviewPosition;
  /** Drawing scale e.g. "1:100" */
  scale?: string;
  /** Per-drawing paper size — defaults to project paperSize if not set */
  paperSize?: PaperSize;
  /** Per-drawing orientation (used when drawingSettings.uniformLayout is off) */
  orientation?: 'landscape' | 'portrait';
  /** v3.74 — set on derived rows that come from a 3D Draft sketch (never stored) */
  sourceSketchId?: string;
  /** v3.77 — combined 3D sheet: several sketch images laid out in a grid under one title block (never stored) */
  sketchImages?: { id: string; url?: string; title: string; n: number }[];
}

/** v3.77 — one shared title block for the combined 3D Draft drawing sheet(s) */
export interface SketchSheetSettings {
  number: string;
  title: string;
  revision: string;
  date: string;
  status: DrawingEntry['status'];
  scale: string;
  paperSize?: PaperSize;
  orientation?: 'landscape' | 'portrait';
  /** Max images per sheet; 0 = auto (A4: 6, A3: 9) */
  perPage: number;
  position?: { x: number; y: number; zoom: number };
}

/** Drawing package settings (Drawing Register) */
export interface DrawingSettings {
  /** Same paper size + orientation for every sheet */
  uniformLayout: boolean;
  orientation: 'landscape' | 'portrait';
  /** Print the drawing register sheet before the drawings in Print Preview */
  includeRegisterSheet: boolean;
}

export function defaultDrawingSettings(): DrawingSettings {
  return { uniformLayout: false, orientation: 'landscape', includeRegisterSheet: true };
}

export interface CoverPageData {
  companyName: string;
  logoUrl: string;
  projectDescription: string;
  renderImageUrl: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  signature: string;
  useDigitalSignature: boolean;
  /** Cover layout, page and placement settings (v3.23) */
  coverSettings?: CoverSettings;
}

export type CoverLayout = 'classic' | 'fullbleed' | 'minimal';
export type CoverArea = 'branding' | 'description' | 'render' | 'contact' | 'signature' | 'drawings';
export interface CoverSettings {
  layout: CoverLayout;
  orientation: 'landscape' | 'portrait';
  show: { logo: boolean; description: boolean; render: boolean; contact: boolean; signature: boolean; drawings: boolean };
  /** Render placement: x/y offset in % of the image box, zoom ≥ 1 */
  render: { x: number; y: number; zoom: number };
}

export function defaultCoverSettings(): CoverSettings {
  return {
    layout: 'classic',
    orientation: 'landscape',
    show: { logo: true, description: true, render: true, contact: true, signature: true, drawings: true },
    render: { x: 0, y: 0, zoom: 1 },
  };
}

export function resolveCoverSettings(cp: CoverPageData): CoverSettings {
  const d = defaultCoverSettings();
  const s = cp.coverSettings;
  if (!s) return d;
  return { ...d, ...s, show: { ...d.show, ...s.show }, render: { ...d.render, ...s.render } };
}

/** Cover page size in mm for paper + orientation */
export function coverPageDims(paper: PaperSize, orientation: 'landscape' | 'portrait') {
  const [l, s] = paper === 'A3' ? [420, 297] : [297, 210];
  return orientation === 'landscape' ? { w: l, h: s } : { w: s, h: l };
}

export interface PosterData {
  companyName: string;
  tagline: string;
  /** Big bold headline e.g. "3 BEDROOM LOW SET HOME DESIGN" */
  headline: string;
  /** Short subtitle e.g. "Stylish. Functional. Built for Modern Living." */
  subtitle: string;
  /** Callout badge text e.g. "COMPACT. COMFORTABLE. BUILT TO LAST." */
  highlightCallout: string;
  /** Bottom banner badges e.g. ["LOW MAINTENANCE","ENERGY EFFICIENT"] */
  featureBadges: string[];
  /** Optional floor plan image URL */
  floorPlanUrl: string;
  services: { id: string; title: string; description: string }[];
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  contactWhatsapp: string;
  logoUrl: string;
  /** 3D render gallery image URLs (1–4 images) */
  galleryImages: string[];
}

export interface PhotoIdData {
  /** Uploaded photo URLs */
  photos: string[];
  /** 9 slots (0-8), each null or an index into the photos array */
  slots: (number | null)[];
  /** Currently selected photo index for placement */
  selectedPhotoIndex: number | null;
}

export interface TitleBlockData {
  designedBy: string;
  drawnBy: string;
  checkedBy: string;
  projectName: string;
  drawingTitle: string;
  jobNo: string;
  sheetNo: string;
  issue: string;
  client: string;
  date: string;
  scale: string;
  companyName: string;
  companyLogoUrl: string;
}

export type PaperSize = 'A4' | 'A3';

export interface TransmittalData {
  to: string;
  from: string;
  purpose: 'For Approval' | 'For Construction' | 'For Information' | 'For Review' | 'As Requested';
  date: string;
  notes: string;
  projectRef: string;
}

export interface RentInvoiceLineItem {
  id: string;
  description: string;
  comments: string;
  fee: number;
  total: number;
}

export interface RentInvoiceData {
  billFromName: string;
  billFromAddress: string;
  billFromContact: string;
  billFromEmail: string;
  billFromWhatsApp: string;
  billToName: string;
  billToAddress: string;
  invoiceNo: string;
  invoiceDate: string;
  dueDate: string;
  reference: string;
  lineItems: RentInvoiceLineItem[];
  payeeName: string;
  accountNumber: string;
  bankName: string;
  amountDue: number;
  notes: string;
  footerTagline: string;
  signature: string;
  useDigitalSignature: boolean;
  exportFileName: string;
}

/** 3D Draft sketch entry — a SketchUp screenshot page */
export interface DraftSketch {
  id: string;
  title: string;
  notes: string;
  /** Google Drive file ID for the uploaded image */
  driveFileId?: string;
  /** Medium-res thumbnail for the editor grid */
  thumbnailUrl?: string;
  /** Full-res image URL from CDN upload */
  imageUrl?: string;
  /** Image position within the A4 landscape frame */
  position: { x: number; y: number; zoom: number };
  /** Image rotation in degrees (±15°) */
  rotation: number;
  /** Page order (0-indexed) */
  order: number;
  /** Per-page project name (used when draftSettings.uniformProjectName is off) */
  projectName?: string;
  /** Per-page paper size (used when draftSettings.uniformLayout is off) */
  paperSize?: 'A4' | 'A3';
  /** Per-page orientation (used when draftSettings.uniformLayout is off) */
  orientation?: 'landscape' | 'portrait';
  /** v3.74 — also print this sketch as a title-block drawing sheet (own layout, separate from the 3D review page) */
  asDrawing?: SketchAsDrawing;
}

export interface SketchAsDrawing {
  enabled: boolean;
  number: string;
  title: string;
  revision: string;
  date: string;
  status: DrawingEntry['status'];
  scale: string;
  paperSize?: PaperSize;
  orientation?: 'landscape' | 'portrait';
  /** Position on the drawing sheet (zoom = PreviewPosition.scale) */
  position: { x: number; y: number; zoom: number };
  rotation: number;
}

export type DraftOrientation = 'landscape' | 'portrait';

/** Global print package settings for the 3D Draft tab */
export interface DraftSettings {
  uniformProjectName: boolean;
  projectName: string;
  uniformLayout: boolean;
  paperSize: 'A4' | 'A3';
  orientation: DraftOrientation;
  includeNotesPage: boolean;
  /** Combine several sketches onto one page in a grid */
  fitToPage?: boolean;
  /** Max sketches per combined page (1–8). 0/undefined = automatic */
  imagesPerPage?: number;
  /** wXp watermark: on every image, once at the top, or hidden */
  logoMode?: DraftLogoMode;
  /** Show the white notes/title panel beside or under the image */
  showInfoPanel?: boolean;
  /** General / summary notes printed under the numbered notes */
  generalNotes?: DraftGeneralNotes;
  /** Reviewer notes page layout (falls back to the main layout) */
  notesPagePaperSize?: 'A4' | 'A3';
  notesPageOrientation?: DraftOrientation;
  /** Contact block printed in the side panel of every page */
  contact?: DraftContact;
  /** v3.77 — shared title block for the combined 3D drawing sheet(s) in the Drawing Register */
  drawingSheet?: SketchSheetSettings;
}

export type DraftLogoMode = 'each' | 'top' | 'off';
export interface DraftGeneralNotes {
  enabled: boolean;
  title: string;
  mode: 'general' | 'summary';
  text: string;
  /** Show on every image page, or only the last (or the reviewer page) */
  placement?: 'every' | 'last';
}

export interface DraftContact {
  enabled: boolean;
  email: string; showEmail: boolean;
  phone: string; showPhone: boolean;
  whatsapp: string; showWhatsapp: boolean;
}
const CONTACT_KEY = 'wxp-draft-contact';
/** Last-used contact details, so new packages fill in automatically */
export function savedDraftContact(): DraftContact {
  const base: DraftContact = { enabled: true, email: '', showEmail: true, phone: '', showPhone: true, whatsapp: '', showWhatsapp: true };
  try { return { ...base, ...JSON.parse(kv.getItem(CONTACT_KEY) || '{}') }; } catch { return base; }
}
export function saveDraftContact(c: DraftContact) {
  try { kv.setItem(CONTACT_KEY, JSON.stringify(c)); } catch { /* ignore */ }
}
export type DraftContactLine = { kind: 'email' | 'phone' | 'whatsapp'; value: string; href: string };
const stripLabel = (v: string) => v.trim().replace(/^(whats\s*app|wa|phone|ph|tel|mobile|mob|email|e-mail)\s*[:\-.]?\s*/i, '').trim();
/** "83963036" → "8396 3036", keeps a +675 prefix */
function fmtPhone(v: string) {
  const d = v.replace(/[^\d+]/g, '');
  const m = d.match(/^(\+?675)?(\d{8})$/);
  if (!m) return v;
  const local = `${m[2].slice(0, 4)} ${m[2].slice(4)}`;
  return m[1] ? `${m[1].startsWith('+') ? m[1] : '+' + m[1]} ${local}` : local;
}
/** Split notes text into bullet / text / gap lines, with double spaces collapsed */
export function draftNoteLines(body: string): { kind: 'bullet' | 'text' | 'gap'; text: string }[] {
  return body.split('\n').map(raw => {
    const t = raw.replace(/\s{2,}/g, ' ').trim();
    if (!t) return { kind: 'gap' as const, text: '' };
    const b = t.match(/^[-•*]\s+(.*)$/);
    return b ? { kind: 'bullet' as const, text: b[1] } : { kind: 'text' as const, text: t };
  }).filter((l, i, a) => l.kind !== 'gap' || (i > 0 && a[i - 1].kind !== 'gap'));
}
/** Visible contact lines, or [] when the block is off */
export function draftContactLines(s: DraftSettings): DraftContactLine[] {
  const c = s.contact || savedDraftContact();
  if (!c.enabled) return [];
  const out: DraftContactLine[] = [];
  const email = stripLabel(c.email), phone = stripLabel(c.phone), wa = stripLabel(c.whatsapp);
  if (c.showEmail && email) out.push({ kind: 'email', value: email, href: `mailto:${email}` });
  if (c.showPhone && phone) out.push({ kind: 'phone', value: fmtPhone(phone), href: `tel:${phone.replace(/[^\d+]/g, '')}` });
  if (c.showWhatsapp && wa) {
    const digits = wa.replace(/\D/g, '');
    out.push({ kind: 'whatsapp', value: fmtPhone(wa), href: `https://wa.me/${digits.length === 8 ? '675' + digits : digits}` });
  }
  return out;
}

const defaultGeneralNotes = (): DraftGeneralNotes => ({ enabled: true, title: 'General Notes', mode: 'general', text: '', placement: 'last' });

/** Fill in newer settings for projects saved before they existed */
export function draftExtras(s: DraftSettings) {
  return {
    logoMode: (s.logoMode || 'each') as DraftLogoMode,
    showInfoPanel: s.showInfoPanel !== false,
    generalNotes: { ...defaultGeneralNotes(), ...(s.generalNotes || {}) } as Required<DraftGeneralNotes>,
    notesPagePaperSize: s.notesPagePaperSize || s.paperSize,
    notesPageOrientation: (s.notesPageOrientation || s.orientation) as DraftOrientation,
  };
}

/** General/summary notes block, or null when off or empty */
export function draftGeneralNotesBlock(s: DraftSettings, sketches: { title: string }[]) {
  const g = draftExtras(s).generalNotes;
  if (!g.enabled) return null;
  const summary = g.mode === 'summary' ? sketches.map((sk, i) => `${i + 1}. ${sk.title || `Sketch ${i + 1}`}`).join('\n') : '';
  const body = [summary, g.text.trim()].filter(Boolean).join('\n\n');
  if (!body) return null;
  return { title: g.title.trim() || 'General Notes', body };
}

export const DRAFT_MAX_PER_PAGE = 8;

/** Sketches per combined page: manual override, else as many as exist up to 8 */
export function draftPerPage(settings: DraftSettings, count: number) {
  const o = settings.imagesPerPage || 0;
  return o >= 1 ? Math.min(DRAFT_MAX_PER_PAGE, o) : Math.max(1, Math.min(DRAFT_MAX_PER_PAGE, count));
}

/**
 * Grid for a combined page (all sizes in mm). Tries the info panel on the right (20% width)
 * and along the bottom (20% height), picks the grid that gives the biggest 4:3 images, and
 * keeps the right-side panel only while each cell stays at least 60mm wide.
 */
export function draftCombinedLayout(count: number, pageW: number, pageH: number) {
  const best = (areaW: number, areaH: number) => {
    let pick = { cols: 1, rows: count, cellW: areaW, cellH: areaH / count, fit: 0 };
    for (let cols = 1; cols <= count; cols++) {
      const rows = Math.ceil(count / cols);
      const cellW = areaW / cols, cellH = areaH / rows;
      const fitW = Math.min(cellW, cellH * (4 / 3));
      if (fitW > pick.fit) pick = { cols, rows, cellW, cellH, fit: fitW };
    }
    return pick;
  };
  const right = { ...best(pageW * 0.8, pageH), panel: 'right' as const, areaW: pageW * 0.8, areaH: pageH };
  const bottom = { ...best(pageW, pageH * 0.8), panel: 'bottom' as const, areaW: pageW, areaH: pageH * 0.8 };
  return right.cellW >= 60 && right.fit >= bottom.fit * 0.9 ? right : bottom;
}

export const defaultDraftSettings = (): DraftSettings => ({
  uniformProjectName: true,
  projectName: '',
  uniformLayout: true,
  paperSize: 'A4',
  orientation: 'landscape',
  includeNotesPage: false,
  logoMode: 'each',
  showInfoPanel: true,
  generalNotes: defaultGeneralNotes(),
});

/** Resolve the effective project name / paper size / orientation for one sketch page */
export function resolveDraftPage(sketch: DraftSketch, settings: DraftSettings | undefined, fallbackProjectName: string) {
  const s = settings || defaultDraftSettings();
  const globalName = s.projectName.trim() || fallbackProjectName;
  return {
    projectName: s.uniformProjectName ? globalName : (sketch.projectName?.trim() || globalName),
    paperSize: s.uniformLayout ? s.paperSize : (sketch.paperSize || s.paperSize),
    orientation: s.uniformLayout ? s.orientation : (sketch.orientation || s.orientation),
  };
}

/** Page dimensions in mm */
export function draftPageDims(paperSize: 'A4' | 'A3', orientation: DraftOrientation) {
  const [short, long] = paperSize === 'A3' ? [297, 420] : [210, 297];
  return orientation === 'landscape' ? { w: long, h: short } : { w: short, h: long };
}

export type PrintSheet = 'summary' | 'full' | 'materials' | 'timber' | 'invoice' | 'rentInvoice' | 'cover' | 'drawings' | 'drawingsPreview' | '3dDraft' | 'poster' | 'photoId' | 'transmittal';

export interface VersionEntry {
  id: string;
  version: string;
  timestamp: string;
  title: string;
  description: string;
  conversationLog: string;
  continuationPrompt: string;
}

export interface AutoSaveSnapshot {
  id: string;
  name: string;
  timestamp: string;
  projectName: string;
  state: AppState;
}

export interface BOQTemplate {
  id: string;
  name: string;
  builtIn?: boolean;
  timestamp: string;
  categories: Category[];
}

export interface AppState {
  project: ProjectDetails;
  dimensions: Dimensions;
  openings: Opening[];
  costToggles: CostToggles;
  cladding: CladdingConfig;
  categories: Category[];
  buildVersions: BuildVersion[];
  activeVersionId: string | null;
  invoice: InvoiceData;
  rentInvoice: RentInvoiceData;
  viewMode: 'desktop' | 'laptop' | 'mobile';
  mobileTab: 'overview' | 'setup' | 'boq' | 'takeoff' | 'formulas' | 'timber' | 'invoice' | 'rentInvoice' | 'prices' | 'cover' | 'drawings' | 'poster' | 'photoId' | '3dDraft' | 'compare' | 'dashboard';
  activeCategoryId: string;
  showQuoteReferences: boolean;
  quoteReferences: QuoteReference[];
  timberCutOverrides: Record<string, number>;
  priceDatabase: PriceEntry[];
  recycleBin: PriceEntry[];
  materialRecycleBin: Material[];
  supplierQuotes: SupplierQuote[];
  materials: Material[];
  /** User-added material group names beyond the defaults */
  customMaterialGroups: string[];
  /** User-defined keyword → material group mapping rules */
  categoryMappingRules: CategoryMappingRule[];
  drawingRegister: DrawingEntry[];
  drawingSettings?: DrawingSettings;
  draftSketches: DraftSketch[];
  draftSettings?: DraftSettings;
  coverPage: CoverPageData;
  poster: PosterData;
  photoId: PhotoIdData;
  titleBlock: TitleBlockData;
  paperSize: PaperSize;
  transmittal: TransmittalData;
  versionHistory: VersionEntry[];
  /** v3.46 continuous change history — carried in exports, Drive backups and saved projects */
  changeLog?: ChangeLogEntry[];
  /** v3.61 Final List / Best Price selection (qty source + per-row hardware overrides) */
  finalList?: { qtySource: string; overrides: Record<string, string> };
  /** v3.61 Which estimate the Overview shows: 'base' | 'final' | build id (unset = Final List when it has rows) */
  overviewSource?: string;
  /** v3.68 Final Package: document order, ticks, chosen estimate, last save */
  /** v5.5 Take-Off: elements, settings and the rough estimate. */
  takeoff?: import('./takeoff/model').TakeoffState;
  /** v6.2 Quote stages: indicative estimate (client pack), formal quote, variations. */
  quoteDocs?: import('./takeoff/quote').QuoteDocs;
  finalPackage?: { order: import('./components/PrintView').PackageDocKey[]; included: Record<string, boolean>; source: string; lastSaved?: { at: number; link?: string; pages: number; rev?: number; hash?: string; bytes?: number; fileName?: string }; rev?: number; keepTwo?: boolean; docTitles?: Partial<Record<string, string>>; compareBuilds?: boolean; overrideDates?: boolean; excludedQuoteRefs?: string[]; quoteRefEdits?: Record<string, { supplier?: string; ref?: string; date?: string }>; skippedChecks?: string[] };
}

export interface ChangeLogEntry {
  id: string;
  label: string;
  at: number;
  /** Who made the change (name or email of the signed-in person) */
  by?: string;
  /** Restore point — only the newest steps keep one */
  snapshot?: Partial<AppState>;
}

export interface SavedProject {
  id: string;
  projectName: string;
  projectNumber: number;
  version: number;
  savedAt: string;
  savedByName?: string;
  savedByEmail?: string;
  state: AppState;
}

export interface HistoryEntry {
  state: AppState;
  changedTab: string;
  changedItemId?: string;
  /** v3.28 plain-English label for the undo history list */
  label?: string;
  /** v3.28 when the change happened (ms) */
  at?: number;
}

export const UNIT_OPTIONS = [
  'ea', 'sheet', 'sheets', 'roll', 'rolls', 'pkt', 'pkg', 'm', 'm²', 'm³',
  'lengths', 'bags', 'lot', 'cans', 'sets', 'pairs', 'pcs', 'item', 'lm',
  'bucket', 'tin', 'box', 'each', 'meter',
];

export const TIMBER_SIZES = [
  '25×25mm', '25×50mm', '50×50mm', '75×50mm', '75×75mm',
  '100×50mm', '100×75mm', '100×100mm', '125×50mm', '125×75mm',
  '150×25mm', '150×50mm', '150×75mm', '150×100mm', '150×150mm',
  '200×50mm', '200×75mm', '200×100mm', '200×200mm',
];

export const TIMBER_LENGTHS = [
  '2.4m', '2.7m', '3.0m', '3.3m', '3.6m', '3.9m', '4.2m',
  '4.5m', '4.8m', '5.1m', '5.4m', '5.7m', '6.0m', '6.3m',
  '6.6m', '6.9m', '7.2m',
];

export const IMPERIAL_SIZE_MAP: Record<string, string> = {
  '25×25mm': '1×1', '25×50mm': '1×2', '50×50mm': '2×2',
  '75×50mm': '3×2', '75×75mm': '3×3', '75×19mm': '3×¾',
  '100×50mm': '4×2', '100×75mm': '4×3', '100×100mm': '4×4', '100×25mm': '4×1',
  '125×50mm': '5×2', '125×75mm': '5×3',
  '150×25mm': '6×1', '150×50mm': '6×2', '150×75mm': '6×3', '150×100mm': '6×4', '150×150mm': '6×6',
  '200×25mm': '8×1', '200×38mm': '8×1½', '200×50mm': '8×2', '200×75mm': '8×3', '200×100mm': '8×4', '200×200mm': '8×8',
  '32×19mm': '1¼×¾',
};

export const CURRENCY_FORMAT = (val: number): string =>
  `K ${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Extract a normalised cross-section from a size string.
 * "75×50mm / 3.0m" → "75x50"
 * "3.0m" → null (no cross-section)
 * "100×50mm" → "100x50"
 */
export function extractCrossSection(size: string): string | null {
  const m = size.replace(/×/g, 'x').match(/(\d+)\s*x\s*(\d+)/i);
  return m ? `${m[1]}x${m[2]}` : null;
}

/** Format a normalised cross-section key "75x50" → "75×50mm" */
export function formatCrossSection(key: string): string {
  return key.replace('x', '×') + 'mm';
}

/**
 * Auto-build materials from the price database.
 * Groups entries by normalised description → material name.
 * Merges with existing materials to preserve user edits.
 */
export function rebuildMaterials(
  priceDatabase: PriceEntry[],
  existing: Material[],
): Material[] {
  // Deduplicate price database first — remap any stale IDs in existing materials
  const { deduped, idMap } = deduplicatePriceDatabase(priceDatabase);
  // Mutate the input array so callers see the deduped version
  priceDatabase.length = 0;
  priceDatabase.push(...deduped);

  // Remap material priceEntryIds to surviving IDs and remove dead refs
  const dedupedIds = new Set(deduped.map(p => p.id));
  existing = existing.map(m => ({
    ...m,
    priceEntryIds: [...new Set(
      m.priceEntryIds
        .map(id => idMap.get(id) ?? id)
        .filter(id => dedupedIds.has(id))
    )],
  }));

  // Also index existing by name (lowercase) for matching

  // Collect all entry IDs already claimed by existing materials
  const claimedIds = new Set<string>();
  for (const m of existing) {
    for (const eid of m.priceEntryIds) claimedIds.add(eid);
  }

  // Find unclaimed entries and try to group them
  const unclaimed: PriceEntry[] = [];
  for (const entry of priceDatabase) {
    if (!claimedIds.has(entry.id)) unclaimed.push(entry);
  }

  // Group unclaimed by description
  const groups = new Map<string, PriceEntry[]>();
  for (const entry of unclaimed) {
    const key = entry.description.toLowerCase().trim();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
  }

  // Update existing materials — add any new entries that match their aliases
  const result: Material[] = existing.map(m => {
    const updated = { ...m, priceEntryIds: [...m.priceEntryIds] };
    // Check unclaimed entries against this material's aliases
    const aliasLabels = new Set(m.descriptionAliases.map(a => a.label.toLowerCase()));
    aliasLabels.add(m.name.toLowerCase());

    for (const [key, entries] of groups) {
      if (aliasLabels.has(key)) {
        for (const e of entries) {
          if (!updated.priceEntryIds.includes(e.id)) {
            updated.priceEntryIds.push(e.id);
          }
        }
        groups.delete(key);
      }
    }

    // Update default rate to most recent / best price
    const linkedEntries = updated.priceEntryIds
      .map(id => priceDatabase.find(p => p.id === id))
      .filter(Boolean) as PriceEntry[];
    if (linkedEntries.length > 0) {
      updated.defaultRate = linkedEntries[linkedEntries.length - 1].rate;
      // Auto-collect sizes from entries
      const existingSizes = new Set(updated.sizeAliases.map(s => s.label.toLowerCase()));
      for (const e of linkedEntries) {
        if (e.size && !existingSizes.has(e.size.toLowerCase())) {
          existingSizes.add(e.size.toLowerCase());
          updated.sizeAliases = [...updated.sizeAliases, {
            id: `sa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            label: e.size,
            useCount: 0,
          }];
        }
      }
    }

    // Remove price entry IDs that no longer exist in the database
    const dbIds = new Set(priceDatabase.map(p => p.id));
    updated.priceEntryIds = updated.priceEntryIds.filter(id => dbIds.has(id));

    return updated;
  });

  // Create new materials from remaining unclaimed groups
  for (const [, entries] of groups) {
    if (entries.length === 0) continue;
    const name = entries[0].description;

    // Collect unique descriptions and sizes
    const descs = new Set<string>();
    const sizes = new Set<string>();
    descs.add(name);
    for (const e of entries) {
      descs.add(e.description);
      for (const a of e.aliases || []) descs.add(a);
      if (e.size) sizes.add(e.size);
    }

    const unit = entries[0].unit || 'ea';
    const defaultRate = entries[entries.length - 1].rate;
    const defaultSize = entries[0].size || '';

    result.push({
      id: `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      group: sectionToMaterialGroup(entries[0].section) || inferMaterialGroup(name),
      unit,
      weight: 0,
      descriptionAliases: Array.from(descs).map((d, i) => ({
        id: `da_${Date.now()}_${i}`,
        label: d,
        useCount: 0,
      })),
      sizeAliases: Array.from(sizes).map((s, i) => ({
        id: `sa_${Date.now()}_${i}`,
        label: s,
        useCount: 0,
      })),
      priceEntryIds: entries.map(e => e.id),
      defaultSize,
      defaultRate,
      autoCreated: true,
    });
  }

  // Sort: user-created first, then auto-created, alphabetically within each group
  result.sort((a, b) => {
    const aAuto = a.autoCreated ? 1 : 0;
    const bAuto = b.autoCreated ? 1 : 0;
    if (aAuto !== bAuto) return aAuto - bAuto;
    return a.name.localeCompare(b.name);
  });

  return result;
}

/**
 * Normalise a name for similarity comparison — lowercase, strip common suffixes/prefixes.
 */
function normWords(name: string): string[] {
  return name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length >= 3);
}

/**
 * Find groups of materials with similar names (fuzzy match on word overlap).
 * Returns groups of 2+ materials that share significant word overlap.
 */
export function findSimilarMaterials(materials: Material[]): Material[][] {
  // Only look at top-level materials (not children)
  const topLevel = materials.filter(m => !m.parentMaterialId);
  const groups: Material[][] = [];
  const used = new Set<string>();

  for (let i = 0; i < topLevel.length; i++) {
    if (used.has(topLevel[i].id)) continue;
    const aWords = normWords(topLevel[i].name);
    if (aWords.length === 0) continue;
    const similar: Material[] = [topLevel[i]];

    for (let j = i + 1; j < topLevel.length; j++) {
      if (used.has(topLevel[j].id)) continue;
      const bWords = normWords(topLevel[j].name);
      if (bWords.length === 0) continue;

      // Count shared words
      const shared = aWords.filter(w => bWords.some(bw => bw.includes(w) || w.includes(bw))).length;
      const maxLen = Math.max(aWords.length, bWords.length);
      const similarity = shared / maxLen;

      if (similarity >= 0.5 && shared >= 1) {
        similar.push(topLevel[j]);
      }
    }

    if (similar.length >= 2) {
      for (const m of similar) used.add(m.id);
      groups.push(similar);
    }
  }

  return groups;
}

/** Category mapping rule: "if description contains keyword → assign to group" */
export interface CategoryMappingRule {
  id: string;
  keyword: string;
  group: string;
}

/** Sensible default mapping rules for common construction materials */
export const DEFAULT_MAPPING_RULES: CategoryMappingRule[] = [
  { id: 'rule_1', keyword: 'hanger', group: 'Fixings & Fasteners' },
  { id: 'rule_2', keyword: 'bracket', group: 'Fixings & Fasteners' },
  { id: 'rule_3', keyword: 'strap', group: 'Fixings & Fasteners' },
  { id: 'rule_4', keyword: 'anchor', group: 'Fixings & Fasteners' },
  { id: 'rule_5', keyword: 'stirrup', group: 'Fixings & Fasteners' },
  { id: 'rule_6', keyword: 'connector', group: 'Fixings & Fasteners' },
  { id: 'rule_7', keyword: 'dynabolt', group: 'Fixings & Fasteners' },
  { id: 'rule_8', keyword: 'coach screw', group: 'Fixings & Fasteners' },
  { id: 'rule_9', keyword: 'tek screw', group: 'Fixings & Fasteners' },
  { id: 'rule_10', keyword: 'valve', group: 'Plumbing Fittings' },
  { id: 'rule_11', keyword: 'cistern', group: 'Plumbing Fittings' },
  { id: 'rule_12', keyword: 'toilet', group: 'Plumbing Fittings' },
  { id: 'rule_13', keyword: 'shower', group: 'Plumbing Fittings' },
  { id: 'rule_14', keyword: 'reducer', group: 'Plumbing Fittings' },
  { id: 'rule_15', keyword: 'adaptor', group: 'Plumbing Fittings' },
  { id: 'rule_16', keyword: 'flashing', group: 'Roofing' },
  { id: 'rule_17', keyword: 'skylight', group: 'Roofing' },
  { id: 'rule_18', keyword: 'hardboard', group: 'Plywood & Boards' },
  { id: 'rule_19', keyword: 'mdf', group: 'Plywood & Boards' },
  { id: 'rule_20', keyword: 'fibre cement', group: 'Plywood & Boards' },
  { id: 'rule_21', keyword: 'villaboard', group: 'Plywood & Boards' },
  { id: 'rule_22', keyword: 'switch', group: 'Electrical' },
  { id: 'rule_23', keyword: 'socket', group: 'Electrical' },
  { id: 'rule_24', keyword: 'conduit', group: 'Electrical' },
  { id: 'rule_25', keyword: 'cable', group: 'Electrical' },
  { id: 'rule_26', keyword: 'wire', group: 'Electrical' },
  { id: 'rule_27', keyword: 'lock', group: 'Doors & Hardware' },
  { id: 'rule_28', keyword: 'latch', group: 'Doors & Hardware' },
  { id: 'rule_29', keyword: 'closer', group: 'Doors & Hardware' },
  { id: 'rule_30', keyword: 'stump', group: 'Concrete & Cement' },
  { id: 'rule_31', keyword: 'sand', group: 'Concrete & Cement' },
  { id: 'rule_32', keyword: 'aggregate', group: 'Concrete & Cement' },
  { id: 'rule_33', keyword: 'primer', group: 'Paints' },
  { id: 'rule_34', keyword: 'varnish', group: 'Paints' },
  { id: 'rule_35', keyword: 'stain', group: 'Paints' },
  { id: 'rule_36', keyword: 'louvre', group: 'Windows & Glazing' },
  { id: 'rule_37', keyword: 'aluminium frame', group: 'Windows & Glazing' },
];

/** Infer the material group from a material name / description, checking user rules first */
/** Map quotation section headers to material groups */
export function sectionToMaterialGroup(section?: string): string | null {
  if (!section) return null;
  const s = section.toUpperCase().trim();
  if (s.includes('FOUNDATION')) return 'Concrete & Cement';
  if (s.includes('WALLING')) return 'Timbers';
  if (s.includes('ROOFING')) return 'Roofing';
  if (s.includes('DOOR') || s.includes('WINDOW')) return 'Doors & Hardware';
  if (s.includes('PAINT') || s.includes('FINISHING')) return 'Paints';
  if (s.includes('PLUMBING')) return 'Plumbing Fittings';
  if (s.includes('ELECTRIC')) return 'Electrical';
  return null;
}

export function inferMaterialGroup(name: string, customRules?: CategoryMappingRule[]): string {
  const n = name.toLowerCase();
  // Check user-defined rules first (higher priority)
  if (customRules && customRules.length > 0) {
    for (const rule of customRules) {
      if (rule.keyword && n.includes(rule.keyword.toLowerCase())) return rule.group;
    }
  }
  if (/\b(timber|stud|plate|nogging|rafter|purlin|batten|fascia|barge|bearer|joist|chord|strut|brace|lintel|skirting|quad|shelter post|truss|webs|ridge beam|mould)\b/i.test(n)) return 'Timbers';
  if (/\b(dwv|pvc|gutter|downpipe|pipe|coupling|elbow|junction|bend|clip|end cap|gutter drop|poly)\b/i.test(n)) return 'PVC Pipes';
  if (/\b(paint|undercoat|acrylic|sealer|enamel|brush|roller|masking tape|sugar soap|putty|spakfiller)\b/i.test(n)) return 'Paints';
  if (/\b(corrugated|roofing|ridge cap|strap brace|chicken wire|sissalation|v-crimp)\b/i.test(n)) return 'Roofing';
  if (/\b(cement|concrete|lok-crete|gravel|mix|deform|mesh|v-squeen|stump|threaded rod)\b/i.test(n)) return 'Concrete & Cement';
  if (/\b(ply|plywood|formply)\b/i.test(n)) return 'Plywood & Boards';
  if (/\b(tile|grout|adhesive|spacer|gap filler|no more crack|sikaflex|silicone|rivet)\b/i.test(n)) return 'Tiles & Finishing';
  if (/\b(window|louvre|louver|blade|glass|glazing|fly wire|g4 mesh|window sill|window board|security bar)\b/i.test(n)) return 'Windows & Glazing';
  if (/\b(door|hinge|handle|knob|deadlock|cover strip|door frame|door board)\b/i.test(n)) return 'Doors & Hardware';
  if (/\b(basin|tap|valve|tank|sanitary|trap|fitting|glue)\b/i.test(n)) return 'Plumbing Fittings';
  if (/\b(electric)\b/i.test(n)) return 'Electrical';
  if (/\b(nail|screw|bolt|nut|washer|fixing)\b/i.test(n)) return 'Fixings & Fasteners';
  return 'Other';
}

/** Find the material that matches a description string */
/** Exact (case-insensitive) name or alias match only — no partial matching */
export function findExactMaterialByDescription(desc: string, materials: Material[]): Material | null {
  const lower = desc.toLowerCase().trim();
  if (!lower) return null;
  return materials.find(m => m.name.toLowerCase().trim() === lower || m.descriptionAliases.some(a => a.label.toLowerCase().trim() === lower)) || null;
}

export function findMaterialByDescription(desc: string, materials: Material[]): Material | null {
  const lower = desc.toLowerCase().trim();
  if (!lower) return null;

  // Exact name match
  for (const m of materials) {
    if (m.name.toLowerCase() === lower) return m;
  }

  // Exact alias match
  for (const m of materials) {
    for (const a of m.descriptionAliases) {
      if (a.label.toLowerCase() === lower) return m;
    }
  }


  // Partial match — description contains material name or alias
  for (const m of materials) {
    if (lower.includes(m.name.toLowerCase()) || m.name.toLowerCase().includes(lower)) return m;
    for (const a of m.descriptionAliases) {
      if (lower.includes(a.label.toLowerCase()) || a.label.toLowerCase().includes(lower)) return m;
    }
  }

  return null;
}

/** Get the best (most-used) description for a material */
export function getMaterialDefaultDescription(material: Material): string {
  if (material.descriptionAliases.length === 0) return material.name;
  const sorted = [...material.descriptionAliases].sort((a, b) => b.useCount - a.useCount);
  return sorted[0].useCount > 0 ? sorted[0].label : material.name;
}

/** Increment the use count of a description alias on a material */
export function incrementDescriptionUse(material: Material, descLabel: string): Material {
  return {
    ...material,
    descriptionAliases: material.descriptionAliases.map(a =>
      a.label.toLowerCase() === descLabel.toLowerCase()
        ? { ...a, useCount: a.useCount + 1 }
        : a
    ),
  };
}

/** Check if a price entry is assigned to any material */
export function isPriceEntryAssigned(entryId: string, materials: Material[]): boolean {
  return materials.some(m => m.priceEntryIds.includes(entryId));
}

/**
 * Normalisation key for deduplication: description + size + unit + supplier.
 * Two entries with the same key are considered the "same item from the same supplier".
 */
function dedupKey(desc: string, size: string, unit: string, supplier: string): string {
  return `${desc.toLowerCase().trim()}|${normalizeSize(size)}|${unit.toLowerCase().trim()}|${supplier.toLowerCase().trim()}`;
}

/**
 * Deduplicate a price database in-place.
 * For each unique (description + size + unit + supplier) combo, keeps only one entry
 * — the one with the latest quoteDate (or last in array if dates match).
 * If rates differ, the most recent rate wins.
 * Returns { deduped, idMap } where idMap maps removed IDs → surviving ID.
 */
export function deduplicatePriceDatabase(
  entries: PriceEntry[],
): { deduped: PriceEntry[]; idMap: Map<string, string> } {
  const groups = new Map<string, PriceEntry[]>();

  for (const entry of entries) {
    const key = entry.autoCalc
      ? `auto|${entry.id}`
      : dedupKey(entry.description, entry.size, entry.unit, entry.supplierName);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(entry);
  }

  const deduped: PriceEntry[] = [];
  const idMap = new Map<string, string>(); // removedId → survivorId

  for (const group of groups.values()) {
    if (group.length === 1) {
      deduped.push(group[0]);
      continue;
    }

    // Pick the best entry: most recent quoteDate, or last in array
    const sorted = [...group].sort((a, b) => {
      const da = a.quoteDate || '';
      const db = b.quoteDate || '';
      if (da !== db) return da.localeCompare(db); // ascending — last = most recent
      return 0; // preserve array order
    });
    const winner = sorted[sorted.length - 1];

    // Track price history: if any entries have different rates, record them
    const history = winner.priceHistory ? [...winner.priceHistory] : [];
    for (const entry of group) {
      if (entry.id !== winner.id && entry.rate !== winner.rate) {
        history.push({ rate: entry.rate, date: entry.quoteDate || '', supplierName: entry.supplierName });
      }
      // Also carry over any existing history from merged entries
      if (entry.priceHistory) {
        for (const h of entry.priceHistory) {
          if (!history.some(x => x.rate === h.rate && x.date === h.date)) history.push(h);
        }
      }
    }
    if (history.length > 0) {
      winner.priceHistory = history.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    }
    deduped.push(winner);

    // Map all other IDs to the winner
    for (const entry of group) {
      if (entry.id !== winner.id) {
        idMap.set(entry.id, winner.id);
      }
    }
  }

  return { deduped, idMap };
}

export function isTimberItem(item: EstimateItem): boolean {
  const d = item.description.toLowerCase();
  // Electrical / metal items that only share a word with timber ("metal stud bracket", "LED batten fitting")
  if (/\b(led|fitting|bracket|metal|steel|cable|switch|light|galvani[sz]ed)\b/.test(d)) return false;
  if (d.includes('timber')) return true;
  const keywords = [
    'stud', 'plate', 'nogging', 'rafter', 'batten', 'purlin',
    'fascia board', 'barge board', 'chord', 'strut', 'webs',
    'skirting', 'quad mould', 'cover strip', 'door frame', 'window sill',
    'window board', 'shelter post', 'beam', 'architrave', 'stake', 'joist', 'bearer',
    'stringer', 'tread', 'riser', 'decking', 'handrail', 'hand rail', 'baluster', 'balustrade',
    'landing', 'stair', 'post', 'rail', 'lintel', 'trimmer', 'blocking', 'ledger', 'plank',
  ];
  if (keywords.some(k => d.includes(k))) return true;
  // Size names a timber species/grade ("HWD 100x50mm X 3M", "KD Pine 75x50")
  return /\b(hwd|hardwood|kd|kiln|treated|h[2-5]|pine|cypress|kwila|taun|rosewood|sawn)\b/i.test(item.size || '');
}

/**
 * Find the cheapest price entry for a material from the price database.
 * Returns null if the material has no valid linked price entries.
 */
export function getBestPrice(
  material: Material,
  priceDatabase: PriceEntry[],
): { rate: number; supplierName: string; entryId: string; quoteRef: string } | null {
  const dbIds = new Set(priceDatabase.map(p => p.id));
  const entries = material.priceEntryIds
    .filter(id => dbIds.has(id))
    .map(id => priceDatabase.find(p => p.id === id)!)
    .filter(Boolean);
  if (entries.length === 0) return null;
  let best = entries[0];
  for (const e of entries) {
    if (e.rate < best.rate) best = e;
  }
  return { rate: best.rate, supplierName: best.supplierName, entryId: best.id, quoteRef: best.quoteRef };
}

/**
 * Cross-reference all BOQ items against the current price database and materials.
 * - If an item's description matches a material, set its materialId and update the rate
 *   to the latest database price.
 * - If no material match is found, flag the item as `unlinked: true`.
 * - Keeps the old project's description text as-is (doesn't rename).
 *
 * Returns updated categories with cross-referenced items + count stats.
 */
export function crossReferenceItems(
  categories: Category[],
  materials: Material[],
  priceDatabase: PriceEntry[],
): { categories: Category[]; linked: number; unlinked: number } {
  let linkedCount = 0;
  let unlinkedCount = 0;

  const updatedCats = categories.map(cat => ({
    ...cat,
    items: cat.items.map(item => {
      // Skip items with no description or empty/placeholder descriptions
      const desc = (item.overrides?.description || item.description || '').trim();
      if (!desc || desc === 'Custom Item' || desc === '-') {
        return { ...item, unlinked: false };
      }

      // Try to find a matching material
      const mat = findMaterialByDescription(desc, materials);

      if (mat) {
        linkedCount++;
        const updated: Partial<EstimateItem> = {
          materialId: mat.id,
          unlinked: false,
        };

        // If the user manually overrode the rate, keep it — don't auto-update
        if (item.overrides?.rateOverridden) {
          const newOverrides = { ...item.overrides, materialId: mat.id };
          return { ...item, ...updated, overrides: newOverrides };
        }

        // Find the best (cheapest) price entry for this item from the material
        const bestPrice = getBestPrice(mat, priceDatabase);

        if (bestPrice) {
          // Also try size-specific match for more precise pricing
          const entries = mat.priceEntryIds
            .map(id => priceDatabase.find(p => p.id === id))
            .filter(Boolean) as PriceEntry[];

          const itemSize = (item.overrides?.size || item.size || '').trim();
          const itemSizeNorm = normalizeSize(itemSize);
          const itemCS = extractCrossSection(itemSize);

          // Try exact size match first
          let bestEntry = entries.find(e => normalizeSize(e.size) === itemSizeNorm && itemSizeNorm.length > 0);

          // If no exact match, try cross-section match (smarter timber matching)
          if (!bestEntry && itemCS) {
            const csMatches = entries.filter(e => extractCrossSection(e.size) === itemCS);
            if (csMatches.length > 0) {
              // Among cross-section matches, pick cheapest
              bestEntry = csMatches.reduce((a, b) => a.rate < b.rate ? a : b);
            }
          }

          // If still no size match, use the overall cheapest
          if (!bestEntry) {
            bestEntry = priceDatabase.find(p => p.id === bestPrice.entryId)!;
          }

          // Update rate to best database price
          const newOverrides = { ...item.overrides };
          newOverrides.rate = bestEntry.rate;
          newOverrides.materialId = mat.id;
          newOverrides.rateSource = {
            priceEntryId: bestEntry.id,
            supplierName: bestEntry.supplierName,
            quoteRef: bestEntry.quoteRef,
          };
          return {
            ...item,
            ...updated,
            rate: bestEntry.rate,
            rateSource: newOverrides.rateSource,
            overrides: newOverrides,
          };
        }

        // Material found but no price entries — still link it
        const newOverrides = { ...item.overrides, materialId: mat.id };
        return { ...item, ...updated, overrides: newOverrides };
      }

      // No material match found — flag as unlinked
      unlinkedCount++;
      return { ...item, unlinked: true };
    }),
  }));

  return { categories: updatedCats, linked: linkedCount, unlinked: unlinkedCount };
}

