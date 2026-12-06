import type { AppState, Category, EstimateItem } from '../types';
import { isTimberItem } from '../types';
import { getVersionItemQty, getVersionItemRate, isRemovedInVersion, getInvoiceBase } from '../engine';
import { computeFinalList, overviewSourceLabel } from './finalList';
import { rowStatus } from './boqGrouping';
import type { PackageDocKey } from '../components/PrintView';
import { mergedDrawings, includedSketches, sketchSheetSettings } from './sketchDrawings';

/** v3.68 Final Package — every client document delivered as one PDF. */
export const OPEN_FINAL_PACKAGE_EVENT = 'wxp:open-final-package';
export const openFinalPackage = () => window.dispatchEvent(new Event(OPEN_FINAL_PACKAGE_EVENT));

/** v3.71 — jump from the Final Package to the page that edits a document, with split view showing it. */
export const EDIT_PACKAGE_DOC_EVENT = 'wxp:edit-package-doc';
export const editPackageDoc = (doc: PackageDocKey) => window.dispatchEvent(new CustomEvent(EDIT_PACKAGE_DOC_EVENT, { detail: { doc } }));
/** Tab to open (null = the first BOQ category) and the print sheet split view shows for each document. */
export const DOC_EDIT_TARGET: Record<PackageDocKey, { tab: string | null; sheet: import('../types').PrintSheet }> = {
  cover: { tab: 'cover', sheet: 'cover' }, transmittal: { tab: 'drawings', sheet: 'transmittal' }, summary: { tab: 'dashboard', sheet: 'summary' },
  full: { tab: null, sheet: 'full' }, timber: { tab: 'timber', sheet: 'timber' }, materials: { tab: null, sheet: 'materials' },
  invoice: { tab: 'invoice', sheet: 'invoice' }, drawings: { tab: 'drawings', sheet: 'drawingsPreview' }, '3dDraft': { tab: '3dDraft', sheet: '3dDraft' },
};

export interface FinalPackageSettings {
  order: PackageDocKey[];
  included: Record<string, boolean>;
  /** 'final' | 'base' | build id */
  source: string;
  lastSaved?: { at: number; link?: string; pages: number; rev?: number; hash?: string; bytes?: number; fileName?: string };
  rev?: number;
  keepTwo?: boolean;
  /** Optional custom section titles (e.g. rename "3D Visualisations"); blank = default. */
  docTitles?: Partial<Record<string, string>>;
  /** v3.70 — add a small Base vs builds table to the Summary (off by default). */
  compareBuilds?: boolean;
  /** Stamp today's date on every document in the package (off = keep each document's own date). */
  overrideDates?: boolean;
  /** BOQ quote references the user switched off (everything used prints by default). */
  excludedQuoteRefs?: string[];
  /** Hand edits to how a quote reference prints. */
  quoteRefEdits?: Record<string, { supplier?: string; ref?: string; date?: string }>;
  /** v3.79 — pre-flight check ids the user marked "Skip" (still listed, never blocking). */
  skippedChecks?: string[];
}

/** One row of the transmittal "Documents in this package" table. */
export interface PackageDocRow { n: number; label: string; paper: string; sheets: number; pages: string; rev?: string }

export const DOC_LABELS: Record<PackageDocKey, string> = {
  cover: 'Cover Page', transmittal: 'Transmittal', summary: 'Cost Summary', full: 'Bill of Quantities',
  timber: 'Timber Schedule', materials: 'Materials List', invoice: 'Invoice', drawings: 'Drawings', '3dDraft': '3D Visualisations',
};
export const DEFAULT_ORDER: PackageDocKey[] = ['cover', 'transmittal', 'summary', 'full', 'timber', 'materials', 'invoice', 'drawings', '3dDraft'];

export function getPackageSettings(state: AppState): FinalPackageSettings {
  const s = state.finalPackage;
  const order = s?.order?.length ? [...s.order.filter(k => DEFAULT_ORDER.includes(k)), ...DEFAULT_ORDER.filter(k => !s.order.includes(k))] : DEFAULT_ORDER;
  const validSource = s?.source && (s.source === 'base' || s.source === 'final' || state.buildVersions.some(v => v.id === s.source));
  return {
    order,
    included: s?.included || Object.fromEntries(DEFAULT_ORDER.map(k => [k, true])),
    source: validSource ? s!.source : (computeFinalList(state).rows.length ? 'final' : 'base'),
    lastSaved: s?.lastSaved,
    rev: s?.rev,
    keepTwo: s?.keepTwo,
    docTitles: s?.docTitles,
    compareBuilds: s?.compareBuilds,
    overrideDates: s?.overrideDates,
    excludedQuoteRefs: s?.excludedQuoteRefs,
    quoteRefEdits: s?.quoteRefEdits,
    skippedChecks: s?.skippedChecks,
  };
}

export const sourceLabel = (state: AppState, source: string) => overviewSourceLabel(state, source);

const setItem = (it: EstimateItem, qty: number, rate: number, enabled = it.enabled): EstimateItem =>
  ({ ...it, qty, rate, total: qty * rate, enabled, overrides: { ...it.overrides, qty, rate, enabled } });

/** A copy of the state whose BOQ shows the chosen estimate, so Summary, BOQ and Invoice all agree. */
export function applyEstimateSource(state: AppState, source: string): AppState {
  let categories: Category[] = state.categories;
  if (source === 'final') {
    const rows = new Map(computeFinalList(state).rows.map(r => [r.item.id, r]));
    categories = state.categories.map(c => ({
      ...c,
      items: c.items.map(it => { const r = rows.get(it.id); return r ? setItem(it, r.qty, r.rate, true) : { ...it, enabled: false }; }),
    }));
  } else if (source !== 'base') {
    const v = state.buildVersions.find(b => b.id === source);
    if (v) categories = state.categories.map(c => ({
      ...c,
      items: [
        ...c.items.map(it => isRemovedInVersion(v, it.id) ? { ...it, enabled: false } : setItem(it, getVersionItemQty(v, it), getVersionItemRate(v, it))),
        ...(v.extraItems || []).filter(x => x.categoryId === c.id).map(x => ({
          id: x.id, description: x.description, size: x.size, unit: x.unit, qty: x.qty, rate: x.rate, total: x.qty * x.rate,
          enabled: true, locked: true, overrides: {},
        } as unknown as EstimateItem)),
      ],
    }));
  }
  return { ...state, categories, activeVersionId: null };
}

export type DocStatus = 'ready' | 'missing' | 'empty';
export interface DocInfo { status: DocStatus; note: string }

export function docStatus(state: AppState, doc: PackageDocKey): DocInfo {
  const items = state.categories.flatMap(c => c.items).filter(i => i.enabled);
  switch (doc) {
    case 'cover': return state.project.name ? { status: 'ready', note: state.project.name } : { status: 'missing', note: 'No project name' };
    case 'transmittal': return state.transmittal.to ? { status: 'ready', note: `To ${state.transmittal.to}` } : { status: 'missing', note: 'No recipient ("To")' };
    case 'summary': case 'full': case 'materials':
      if (!items.length) return { status: 'empty', note: 'No rows in this estimate' };
      return items.some(i => !(i.rate > 0)) ? { status: 'missing', note: `${items.filter(i => !(i.rate > 0)).length} rows without a rate` } : { status: 'ready', note: `${items.length} rows` };
    case 'timber': { const t = items.filter(isTimberItem); return t.length ? { status: 'ready', note: `${t.length} timber rows` } : { status: 'empty', note: 'No timber rows' }; }
    case 'invoice':
      if (!state.invoice.lineItems.length) return { status: 'empty', note: 'No invoice lines' };
      if (!state.invoice.invoiceNo.trim()) return { status: 'missing', note: 'No invoice number' };
      if (state.invoice.useDigitalSignature && !state.invoice.signature) return { status: 'missing', note: 'Not signed' };
      return { status: 'ready', note: `No. ${state.invoice.invoiceNo}` };
    case 'drawings': {
      const d = mergedDrawings(state);
      if (!d.some(x => x.driveFileId || x.fileUrl)) return { status: 'empty', note: 'No drawing files' };
      const off = d.filter(x => !x.driveFileId).length;
      return off ? { status: 'missing', note: `${off} not in the wXp folder` } : { status: 'ready', note: `${d.length} drawings` };
    }
    case '3dDraft': { const s = (state.draftSketches || []).filter(x => x.imageUrl || x.thumbnailUrl); return s.length ? { status: 'ready', note: `${s.length} sketches` } : { status: 'empty', note: 'No sketches' }; }
  }
}

/** v3.79 smart pre-flight: each issue can carry a hint, a place to jump to, and a ready-made fix prompt. */
export interface Check {
  id: string; level: 'block' | 'warn' | 'info'; text: string;
  hint?: string;
  go?: { doc?: PackageDocKey; kind?: import('./focusRecord').FocusKind; id?: string; field?: string; label?: string };
  prompt?: string;
  /** Ready-made request to improve the app itself (paste into the Zite chat). */
  appPrompt?: string;
}

/** The first row using the least-common spelling of a unit. */
function oddUnitRow(rows: EstimateItem[], set: Set<string>): Check['go'] {
  const count = (u: string) => rows.filter(i => i.unit.trim() === u).length;
  const odd = [...set].sort((a, b) => count(a) - count(b))[0];
  const row = rows.find(i => i.unit.trim() === odd);
  return row ? { kind: 'boq', id: row.id, label: `Go to "${odd}"` } : undefined;
}

const norm = (s?: string) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const digits = (s?: string) => (s || '').replace(/\D/g, '').slice(-8);
const LENGTH_SIZE = /(@|x|×)\s*\d+(\.\d+)?\s*m\b/i;

/** Deep consistency scan across the whole package. */
function smartChecks(original: AppState, priced: AppState, has: (k: PackageDocKey) => boolean): Check[] {
  const out: Check[] = [];
  const p = original.project;
  // Project basics
  const missingKeys = ([['name', 'project name'], ['client', 'client'], ['location', 'location'], ['referenceNo', 'reference no.']] as const).filter(([k]) => !(p[k] || '').trim());
  const missing = missingKeys.map(m => m[1]);
  if (missing.length) out.push({ id: 'project-missing', level: 'warn', text: `Project details missing: ${missing.join(', ')}`, hint: 'These print on the cover, transmittal, BOQ and invoice headers.', go: { field: `project.${missingKeys[0][0]}`, label: 'Fill in' } });

  // BOQ row checks (per row, so each can be jumped to / skipped)
  if (has('full') || has('materials') || has('summary')) {
    const rows = priced.categories.flatMap(c => c.items).filter(i => i.enabled);
    const seen = new Map<string, EstimateItem>();
    for (const i of rows) {
      const no = i.displayNo || i.itemNo;
      const u = norm(i.unit);
      const go = { kind: 'boq' as const, id: i.id, label: `Go to ${no}` };
      if (/\/\s*m\)?/i.test(`${i.description} ${i.size}`) && u !== 'm' && u !== 'lm' && u !== 'mtr' && u !== 'meter') {
        out.push({ id: `unit-perm:${i.id}`, level: 'warn', text: `${no} ${i.description}: priced per metre but unit is "${i.unit}"`, hint: 'The description says the rate is per metre — change the unit to m (and qty to metres), or fix the rate to a per-roll price.', go });
      } else if (LENGTH_SIZE.test(i.size || i.description) && (u === 'lm' || u === 'ea') && isTimberOrBar(i)) {
        out.push({ id: `unit-len:${i.id}`, level: 'warn', text: `${no} ${i.description}: sold in set lengths but unit is "${i.unit}"`, hint: 'Items bought by fixed length (e.g. "X 3M", "x 6M") usually read better as "lengths".', go });
      }
      const key = norm(`${i.description}|${i.size}`);
      const dup = seen.get(key);
      if (dup) out.push({ id: `dup:${i.id}`, level: 'warn', text: `${no} duplicates ${dup.displayNo || dup.itemNo} (${i.description} ${i.size})`, hint: 'Same item twice — merge the quantities or make the descriptions different.', go });
      else seen.set(key, i);
      if (i.qtyFormulaError || i.qtyFormulaBroken) out.push({ id: `formula:${i.id}`, level: 'block', text: `${no} qty formula has a problem`, hint: i.qtyFormulaError || i.qtyFormulaBroken, go });
      if (!i.description.trim()) out.push({ id: `desc-blank:${i.id}`, level: 'block', text: `${no} has no description`, hint: 'A priced row with no description can\'t be checked by the client.', go });
      if (!u) out.push({ id: `unit-blank:${i.id}`, level: 'warn', text: `${no} ${i.description} has no unit`, hint: 'Every BOQ line needs a unit of measure (m, m², m³, no., lengths, sheets…).', go });
      const looksTimber = /\d+\s*(?:mm)?\s*[x×]\s*\d+\s*(?:mm)?/i.test(i.size || '') && (LENGTH_SIZE.test(i.size || '') || /length/.test(u))
        && !/\b(steel|metal|galv|gi|pvc|upvc|alum|ms|rhs|shs|pipe|rod|bar|sheet|ply|mdf)\b/i.test(`${i.description} ${i.size}`);
      if (has('timber') && looksTimber && !isTimberItem(i)) out.push({ id: `timber-miss:${i.id}`, level: 'warn', text: `${no} ${i.description} (${i.size}) looks like timber but isn't on the Timber list`, hint: 'It has a timber section and length but its name isn\'t recognised as timber, so it is missing from the Timber Schedule and Cut List. Rename it with a timber word (e.g. joist, post, rail) or tell Zite the new name to add.', go });
      if (has('timber') && isTimberItem(i) && !/\d+\s*(?:mm)?\s*[x×]\s*\d+/i.test(i.size || '')) out.push({ id: `timber-nosize:${i.id}`, level: 'warn', text: `${no} ${i.description} is timber but has no section size`, hint: 'The Cut List groups pieces by size (e.g. 100x50mm) — add one so it can be cut/ordered.', go });
      if (!(i.qty > 0)) out.push({ id: `qty0:${i.id}`, level: 'warn', text: `${no} ${i.description} has qty 0`, hint: 'It prints with a zero total — turn the row off or enter a quantity.', go });
    }
  }

  // Same item priced differently on different rows
  if (has('full') || has('summary')) {
    const rates = new Map<string, EstimateItem[]>();
    for (const i of priced.categories.flatMap(c => c.items).filter(i => i.enabled && i.rate > 0)) {
      const k = norm(`${i.description}|${i.size}|${i.unit}`); rates.set(k, [...(rates.get(k) || []), i]);
    }
    for (const list of rates.values()) {
      const rs = [...new Set(list.map(i => i.rate))];
      if (rs.length > 1) {
        const a = list[0];
        out.push({ id: `rate-diff:${a.id}`, level: 'warn', text: `${a.description} ${a.size} has ${rs.length} different rates (${list.map(i => i.displayNo || i.itemNo).join(', ')})`, hint: 'The same material should carry one rate across the BOQ unless the supply differs.', go: { kind: 'boq', id: list[1].id, label: 'Go to row' } });
      }
    }
    // Unit spelling consistency (e.g. "No", "no.", "nr", "ea")
    const UNIT_FAMILY: Record<string, string> = { no: 'count', 'no.': 'count', nr: 'count', ea: 'count', each: 'count', pcs: 'count', pc: 'count', m2: 'area', 'm²': 'area', sqm: 'area', m3: 'vol', 'm³': 'vol', cum: 'vol' };
    const fam = new Map<string, Set<string>>();
    for (const i of priced.categories.flatMap(c => c.items).filter(i => i.enabled)) {
      const f = UNIT_FAMILY[norm(i.unit)]; if (f) fam.set(f, (fam.get(f) || new Set()).add(i.unit.trim()));
    }
    for (const [f, set] of fam) if (set.size > 1)
      out.push({ id: `unit-style:${f}`, level: 'info', text: `Units written ${set.size} ways: ${[...set].join(', ')}`, hint: 'Pick one spelling per unit (industry BOQs use "no.", "m²", "m³") so the document reads consistently.', go: oddUnitRow(priced.categories.flatMap(c => c.items).filter(i => i.enabled), set) });
  }

  // Contact & company consistency
  const cv = original.coverPage, inv = original.invoice;
  if ((has('cover') || has('3dDraft')) && has('invoice')) {
    if (cv.contactEmail && inv.companyEmail && norm(cv.contactEmail) !== norm(inv.companyEmail))
      out.push({ id: 'email-mismatch', level: 'warn', text: `Email differs: cover "${cv.contactEmail}" vs invoice "${inv.companyEmail}"`, hint: 'Use one email everywhere so the client contacts the right inbox.', go: { doc: 'cover', field: 'cover.contactEmail', label: 'Fix on Cover' } });
    if (cv.contactPhone && inv.companyPhone && !digits(inv.companyPhone).includes(digits(cv.contactPhone)) && !inv.companyPhone.replace(/\D/g, '').includes(digits(cv.contactPhone)))
      out.push({ id: 'phone-mismatch', level: 'info', text: `Phone differs: cover "${cv.contactPhone}" vs invoice "${inv.companyPhone}"`, hint: 'Check both numbers are current and written the same way (e.g. +675 7950 8766).', go: { doc: 'invoice', field: 'invoice.companyPhone', label: 'Open Invoice' } });
  }
  const names = [
    has('transmittal') && original.transmittal.from && { where: 'Transmittal "From"', v: original.transmittal.from, doc: 'transmittal' as PackageDocKey },
    has('invoice') && inv.companyName && { where: 'Invoice company', v: inv.companyName, doc: 'invoice' as PackageDocKey },
    p.contractor && { where: 'Project contractor', v: p.contractor, doc: 'cover' as PackageDocKey },
  ].filter(Boolean) as { where: string; v: string; doc: PackageDocKey }[];
  if (new Set(names.map(n => norm(n.v))).size > 1)
    out.push({ id: 'company-mismatch', level: 'warn', text: `Company name differs: ${names.map(n => `${n.where} "${n.v}"`).join(' · ')}`, hint: 'Pick one trading name for all documents.', go: names[0].doc === 'cover' ? { field: 'project.contractor', label: 'Open' } : { doc: names[0].doc, field: names[0].doc === 'transmittal' ? 'transmittal.from' : 'invoice.companyName', label: 'Open' } });
  if (has('transmittal') && original.transmittal.to && p.client && norm(original.transmittal.to) !== norm(p.client))
    out.push({ id: 'client-mismatch', level: 'info', text: `Transmittal "To" (${original.transmittal.to}) differs from client (${p.client})`, go: { doc: 'transmittal', field: 'transmittal.to', label: 'Open Transmittal' } });

  // Drawings
  if (has('drawings')) {
    const dws = mergedDrawings(original);
    const byNo = new Map<string, number>();
    dws.forEach(d => byNo.set(norm(d.number), (byNo.get(norm(d.number)) || 0) + 1));
    for (const d of dws) {
      const go = { kind: 'drawing' as const, id: d.id, label: `Go to ${d.number || 'drawing'}` };
      if (!d.number.trim() || !d.title.trim()) out.push({ id: `dwg-blank:${d.id}`, level: 'block', text: `A drawing is missing its ${!d.number.trim() ? 'number' : 'title'}`, go });
      else if ((byNo.get(norm(d.number)) || 0) > 1) out.push({ id: `dwg-dup:${d.id}`, level: 'block', text: `Drawing number ${d.number} is used more than once`, go });
      if (/&\s*ref$|\bwih\b/i.test(d.title)) out.push({ id: `dwg-title:${d.id}`, level: 'info', text: `${d.number} title looks shortened or misspelt: "${d.title}"`, hint: 'Make the register title match the title printed on the sheet itself.', go });
    }
    const issue = original.titleBlock?.issue?.trim();
    const revs = new Set(dws.map(d => d.revision?.trim()).filter(Boolean));
    if (issue && revs.size && [...revs].some(r => r !== issue))
      out.push({ id: 'rev-vs-issue', level: 'info', text: `Drawing revisions (${[...revs].join(', ')}) differ from the title block issue (${issue})`, hint: 'The transmittal and stamps now print the title block issue — update each drawing revision to match so the register agrees.', go: { kind: 'drawing', id: dws.find(d => d.revision?.trim() && d.revision.trim() !== issue)!.id, label: 'Go to first' } });
  }
  out.push(...deepChecks(original, priced, has));
  out.push(...proofChecks(original, priced, has));
  return out;
}

/** Common construction-document misspellings → correct word. */
const MISSPELT: Record<string, string> = {
  surgury: 'surgery', conccrete: 'concrete', concret: 'concrete', ammendments: 'amendments', ammendment: 'amendment',
  wih: 'with', plywwod: 'plywood', plywod: 'plywood', recieve: 'receive', recieved: 'received', seperate: 'separate',
  guage: 'gauge', accomodation: 'accommodation', elevaton: 'elevation', foundaton: 'foundation', specificaton: 'specification',
  galvanised: '', guttering: '', flusing: 'flashing', reinforcment: 'reinforcement', reinforcemnt: 'reinforcement',
  architrive: 'architrave', skirtng: 'skirting', moulding: '', aluminum: '', ceilling: 'ceiling', celing: 'ceiling',
  verandah: '', toliet: 'toilet', tiolet: 'toilet', storeage: 'storage', consultaion: 'consultation', examinaton: 'examination',
  calender: 'calendar', truss: '', purlin: '', rafter: '', bearer: '', nogging: '',
};

/** v3.79 — proof-reading: spelling, near-duplicates, naming style, units, sizes. */
function proofChecks(original: AppState, priced: AppState, has: (k: PackageDocKey) => boolean): Check[] {
  const out: Check[] = [];
  const rows = priced.categories.flatMap(c => c.items).filter(i => i.enabled);
  const boq = has('full') || has('materials') || has('summary');

  // 1. Spelling across everything that prints
  const texts: { where: string; text: string; go?: Check['go'] }[] = [];
  if (boq) rows.forEach(i => texts.push({ where: `${i.displayNo || i.itemNo}`, text: `${i.description} ${i.size || ''}`, go: { kind: 'boq', id: i.id, label: `Go to ${i.displayNo || i.itemNo}` } }));
  if (has('drawings')) mergedDrawings(original).forEach(d => texts.push({ where: `Drawing ${d.number}`, text: d.title, go: { kind: 'drawing', id: d.id, label: `Go to ${d.number}` } }));
  if (has('cover')) texts.push({ where: 'Cover', text: `${original.project.name} ${original.coverPage.projectDescription || ''}`, go: { doc: 'cover', field: 'cover.projectDescription', label: 'Open Cover' } });
  if (has('invoice')) (original.invoice.lineItems || []).forEach(li => texts.push({ where: 'Invoice line', text: (li as { description?: string }).description || '', go: { kind: 'invoice', id: li.id, label: 'Go to line' } }));
  const typoSeen = new Set<string>();
  for (const t of texts) for (const w of t.text.toLowerCase().match(/[a-z]+/g) || []) {
    const fix = MISSPELT[w];
    if (fix && !typoSeen.has(w)) {
      typoSeen.add(w);
      out.push({ id: `typo:${w}`, level: 'warn', text: `Spelling: "${w}" should be "${fix}" (${t.where})`, hint: 'Typos on a client document undermine confidence — fix it at the source.', go: t.go });
    }
  }
  // Same word spelt two ways (Louvre / Louver, Colour / Color)
  const VARIANTS: [string, string][] = [['louvre', 'louver'], ['colour', 'color'], ['galvanised', 'galvanized'], ['metre', 'meter'], ['aluminium', 'aluminum'], ['grey', 'gray']];
  const all = texts.map(t => t.text.toLowerCase()).join(' ');
  for (const [a, b] of VARIANTS) if (new RegExp(`\\b${a}`).test(all) && new RegExp(`\\b${b}`).test(all))
    out.push({ id: `variant:${a}`, level: 'info', text: `"${a}" and "${b}" are both used`, hint: 'Pick one spelling (PNG documents usually follow UK/Australian: louvre, colour, galvanised, metre).' });

  if (boq) {
    // 2. Near-duplicates: same item name + same main size, worded slightly differently
    const groups = new Map<string, EstimateItem[]>();
    for (const i of rows) {
      const base = norm(i.description.replace(/\(.*?\)/g, '').replace(/\d+(\.\d+)?\s*(mm|m|l|kg)?/gi, ''));
      const num = (`${i.size} ${i.description}`.match(/\d+(\.\d+)?/) || [''])[0];
      if (!base) continue;
      const k = `${base}|${num}`; groups.set(k, [...(groups.get(k) || []), i]);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const distinct = new Set(list.map(i => norm(`${i.description}|${i.size}`)));
      if (distinct.size < 2) continue; // exact dupes are caught elsewhere
      const nos = list.map(i => `${i.displayNo || i.itemNo} (${i.size || '-'}${i.rate ? ` @ K${i.rate.toFixed(2)}` : ''})`).join(', ');
      out.push({ id: `near-dup:${list[0].id}`, level: 'warn', text: `Possible double-up: ${list[0].description} — ${nos}`, hint: 'Same item listed twice with slightly different wording or prices. Merge them, or make the difference clear in the description.', go: { kind: 'boq', id: list[1].id, label: 'Go to row' } });
    }

    // 3. Same size on items that are normally different (e.g. internal vs external doors)
    const doors = rows.filter(i => /\bdoor\b/i.test(i.description) && !/frame|hinge|stop|handle|lock|knob/i.test(i.description));
    const ext = doors.find(i => /ext|solid/i.test(i.description)), int = doors.find(i => /int|hollow/i.test(i.description));
    const sz = (i: EstimateItem) => (`${i.description} ${i.size}`.match(/(\d{3,4})\s*[x×]\s*(\d{3,4})/i) || []).slice(1, 3).join('×');
    if (ext && int && sz(ext) && sz(ext) === sz(int))
      out.push({ id: `door-size:${int.id}`, level: 'warn', text: `Internal and external doors are both ${sz(int)}`, hint: 'Internal doors are often narrower (e.g. 760mm). Check the door schedule on the drawings matches the BOQ.', go: { kind: 'boq', id: int.id, label: `Go to ${int.displayNo || int.itemNo}` } });

    // 4. SHOUTING descriptions among normal ones
    const caps = rows.filter(i => /[A-Z]{4,}/.test(i.description) && i.description === i.description.toUpperCase() && /[A-Z]/.test(i.description));
    if (caps.length && caps.length < rows.length / 2)
      out.push({ id: 'caps', level: 'info', text: `${caps.length} description${caps.length > 1 ? 's are' : ' is'} in ALL CAPS (${caps.slice(0, 3).map(i => i.displayNo || i.itemNo).join(', ')}${caps.length > 3 ? '…' : ''})`, hint: 'Use Title Case like the other rows for a consistent, premium look.', go: { kind: 'boq', id: caps[0].id, label: 'Go to first' } });

    // 5. Size repeated inside the description
    for (const i of rows) {
      const m = i.description.match(/\(([^)]*\d[^)]*)\)/);
      if (m && i.size && norm(i.size).replace(/[^0-9]/g, '').includes(norm(m[1]).replace(/[^0-9]/g, '')) && norm(m[1]).replace(/[^0-9]/g, '').length >= 2)
        out.push({ id: `size-repeat:${i.id}`, level: 'info', text: `${i.displayNo || i.itemNo} ${i.description}: size is repeated in the description`, hint: `Size column already says "${i.size}" — drop "(${m[1]})" from the description.`, go: { kind: 'boq', id: i.id, label: 'Go to row' } });
    }

    // 6. Materials List rows with no size/spec
    if (has('materials')) {
      const noSize = rows.filter(i => !i.size || /^[-–—\s]*$/.test(i.size));
      if (noSize.length) out.push({ id: 'no-size', level: 'info', text: `${noSize.length} row${noSize.length > 1 ? 's have' : ' has'} no size/spec (${noSize.slice(0, 3).map(i => i.description).join(', ')})`, hint: 'The hardware needs a size or spec to quote — add one (e.g. "Rubber, 50mm").', go: { kind: 'boq', id: noSize[0].id, label: 'Go to first' } });
    }

    // 7. Unit spelling & case
    const FAM: Record<string, string> = { length: 'len', lengths: 'len', lgth: 'len', m: 'lin', mtr: 'lin', meter: 'lin', metre: 'lin', lm: 'lin', 'mtr/lmt': 'lin', item: 'item', items: 'item', bag: 'bag', bags: 'bag', can: 'can', cans: 'can', tin: 'tin', tins: 'tin', sheet: 'sheet', sheets: 'sheet', pkt: 'pkt', pkg: 'pkt', packet: 'pkt' };
    const fam = new Map<string, Set<string>>();
    for (const i of rows) { const f = FAM[i.unit.trim().toLowerCase()]; if (f) fam.set(f, (fam.get(f) || new Set()).add(i.unit.trim())); }
    for (const [f, set] of fam) if (set.size > 1)
      out.push({ id: `unit-style2:${f}`, level: 'info', text: `Unit written ${set.size} ways: ${[...set].join(', ')}`, hint: 'Use one spelling and case throughout (e.g. "lengths", "m", "sheets").', go: oddUnitRow(rows, set) });
  }

  // 8. Contractor vs branding name on the cover
  const brand = (original.coverPage as { companyName?: string }).companyName;
  if (has('cover') && brand && original.project.contractor && norm(brand) !== norm(original.project.contractor))
    out.push({ id: 'brand-vs-contractor', level: 'warn', text: `Cover brand "${brand}" vs contractor "${original.project.contractor}"`, hint: 'Both print on the cover, transmittal and invoice — use one name, or make sure the difference is intended.', go: { doc: 'cover', field: 'cover.companyName', label: 'Open Cover' } });

  // 9. Drawings: remind to check embedded title blocks match the register
  if (has('drawings')) {
    const dws = mergedDrawings(original).filter(d => !d.sourceSketchId);
    const tb = original.titleBlock;
    if (dws.length && tb?.issue)
      out.push({ id: 'dwg-embedded', level: 'info', text: `Check the title blocks inside your ${dws.length} drawing file${dws.length > 1 ? 's' : ''} match issue ${tb.issue}`, hint: 'The app stamps its own title block, but old job numbers, issue letters or dates drawn into the CAD file still print. Update the CAD files if they differ.', go: { doc: 'drawings', label: 'Open Drawings' } });
  }
  return out;
}

/** v3.78 — number sense: likely typos, invoice arithmetic, dates. */
function deepChecks(original: AppState, priced: AppState, has: (k: PackageDocKey) => boolean): Check[] {
  const out: Check[] = [];
  const rows = priced.categories.flatMap(c => c.items).filter(i => i.enabled);
  if (has('full') || has('summary') || has('materials')) {
    // Rate far above others with the same unit → probable extra zero / wrong unit
    const byUnit = new Map<string, EstimateItem[]>();
    rows.filter(i => i.rate > 0).forEach(i => { const u = norm(i.unit); byUnit.set(u, [...(byUnit.get(u) || []), i]); });
    for (const list of byUnit.values()) {
      if (list.length < 5) continue;
      const sorted = list.map(i => i.rate).sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      for (const i of list) if (med > 0 && i.rate > med * 10)
        out.push({ id: `rate-outlier:${i.id}`, level: 'warn', text: `${i.displayNo || i.itemNo} ${i.description}: rate K${i.rate.toFixed(2)} is ${Math.round(i.rate / med)}× the usual "${i.unit}" rate`, hint: 'Check for an extra zero, a pack price entered as a unit price, or the wrong unit.', go: { kind: 'boq', id: i.id, label: 'Check rate' } });
    }
    // One row dominating the estimate
    const sum = rows.reduce((s, i) => s + (i.qty || 0) * (i.rate || 0), 0);
    if (sum > 0 && rows.length >= 8) for (const i of rows) {
      const share = ((i.qty || 0) * (i.rate || 0)) / sum;
      if (share > 0.35) out.push({ id: `dominant:${i.id}`, level: 'info', text: `${i.displayNo || i.itemNo} ${i.description} is ${Math.round(share * 100)}% of the materials cost`, hint: 'Double-check its quantity and rate — one row carrying this much of the price is worth a second look.', go: { kind: 'boq', id: i.id, label: 'Review row' } });
    }
    // Fractional quantities on count units
    for (const i of rows) if (/^(no\.?|nr|ea|each|pcs?|lengths?|sheets?|bags?|pkt|rolls?)$/i.test(i.unit.trim()) && i.qty > 0 && !Number.isInteger(Math.round(i.qty * 1000) / 1000))
      out.push({ id: `frac-qty:${i.id}`, level: 'info', text: `${i.displayNo || i.itemNo} ${i.description}: ${i.qty} ${i.unit} — fractional count`, hint: 'Items bought whole usually round up (use ROUNDUP in the qty formula).', go: { kind: 'boq', id: i.id, label: 'Go to row' } });
    if (!rows.length) out.push({ id: 'empty-estimate', level: 'block', text: 'The chosen estimate has no rows switched on', hint: 'Pick a different estimate source or turn rows on.' });
  }
  if (has('invoice')) {
    const inv = original.invoice;
    const pct = (inv.lineItems || []).reduce((s, li) => s + (li.percentage || 0), 0);
    if (pct > 100) out.push({ id: 'inv-pct', level: 'block', text: `Invoice lines add up to ${pct.toFixed(2)}% of the base`, hint: 'Percentages above 100% bill more than the project cost.', go: inv.lineItems?.length ? { kind: 'invoice', id: [...inv.lineItems].sort((a, b) => (b.percentage || 0) - (a.percentage || 0))[0].id, label: 'Go to largest line' } : { doc: 'invoice', label: 'Open Invoice' } });
    // v3.80 — invoice base must come from the package's estimate (e.g. Final List best price)
    const baseOrig = getInvoiceBase(original), basePkg = getInvoiceBase(priced);
    if (Math.abs(baseOrig - basePkg) > 0.5) {
      const src = overviewSourceLabel(original, getPackageSettings(original).source);
      out.push({ id: 'inv-base', level: 'info', text: `Invoice ${inv.percentageBase === 'materials' ? 'materials cost' : 'project cost'}: package uses ${src} K${basePkg.toFixed(2)}, Base estimate is K${baseOrig.toFixed(2)}`, hint: `The package invoice is billed on ${src}. The invoice editor, standalone print and PDF use the same estimate. To bill on the Base estimate instead, change the package's estimate source.`, go: { doc: 'invoice', label: 'Open Invoice' } });
    }
    const zero = (inv.lineItems || []).find(li => !(li.percentage > 0));
    if (zero) out.push({ id: 'inv-zero', level: 'warn', text: 'An invoice line has 0%', hint: 'It prints as K0.00 — remove it or set its percentage.', go: { kind: 'invoice', id: zero.id, label: 'Go to line' } });
    const d = inv.invoiceDate ? new Date(inv.invoiceDate + 'T00:00:00') : null;
    if (d && !isNaN(d.getTime())) {
      const days = (Date.now() - d.getTime()) / 864e5;
      if (days < -1) out.push({ id: 'inv-future', level: 'warn', text: `Invoice is dated in the future (${inv.invoiceDate})`, go: { doc: 'invoice', field: 'invoice.invoiceDate', label: 'Fix date' } });
      else if (days > 60 && !getPackageSettings(original).overrideDates) out.push({ id: 'inv-old', level: 'info', text: `Invoice date is ${Math.round(days)} days old`, hint: 'Turn on "Use today\'s date on every document" or update the invoice date.', go: { doc: 'invoice', field: 'invoice.invoiceDate', label: 'Fix date' } });
    }
  }
  return out;
}

function isTimberOrBar(i: EstimateItem) {
  return isTimberItem(i) || /bar|pipe|rod|board|strip|architrave|moulding|skirting|batten/i.test(i.description);
}

/** A request to make the app itself catch or fix this kind of issue — pasted into the Zite chat. */
export function appPromptFor(c: Check): string {
  const kind = c.id.split(':')[0];
  const ask: Record<string, string> = {
    'unit-perm': 'When a BOQ description says the rate is per metre, auto-suggest switching the unit to "m" and offer a one-tap fix in the pre-flight panel.',
    'unit-len': 'For timber/bar items sold in set lengths, offer a one-tap "change unit to lengths" fix in the pre-flight panel.',
    'dup': 'Add a "Merge duplicates" action to the pre-flight that combines quantities of BOQ rows with the same description and size.',
    'formula': 'Show the broken qty formula inline in the pre-flight item and let me edit it there.',
    'qty0': 'Add a one-tap "Turn row off" action to pre-flight items for rows with qty 0.',
    'desc-blank': 'Block adding BOQ rows without a description, and let me type one straight from the pre-flight item.',
    'unit-blank': 'Default the unit from the linked material when a BOQ row has none, and add a one-tap fix in pre-flight.',
    'rate-diff': 'Add a "Use one rate" action in pre-flight that sets every matching BOQ row to the rate I pick.',
    'unit-style': 'Add a "Standardise units" action in pre-flight that rewrites unit spellings to one style (no., m², m³).',
    'email-mismatch': 'Add a "Use the same email everywhere" action in pre-flight that copies the cover email to the invoice.',
    'phone-mismatch': 'Add a "Use the same phone everywhere" action in pre-flight that copies the cover phone to the invoice.',
    'company-mismatch': 'Add a single company profile (name, email, phone) that the cover, invoice and transmittal all read from.',
    'client-mismatch': 'Prefill the transmittal "To" from the project client, with a one-tap fix in pre-flight.',
    'tx': 'Prefill the transmittal recipient from the project client automatically.',
    'invoiceNo': 'Auto-number invoices (e.g. INV-2026-001) when none is set.',
    'rev-vs-issue': 'Add a "Set all drawing revisions to the title block issue" action in pre-flight.',
    'drive': 'Add an "Upload all to the wXp folder" action in pre-flight for drawings not yet in the wXp folder.',
  };
  return `In the wXp app's Final Package pre-flight, the check "${c.text}" came up. ${ask[kind] || 'Make the app catch this earlier and offer a one-tap fix right in the pre-flight panel.'}`;
}

/** Copy-ready prompt that describes every open issue (for pasting to Zite or a teammate). */
export function fixPrompt(checks: Check[], projectName: string): string {
  return `Pre-flight found ${checks.length} issue${checks.length === 1 ? '' : 's'} in the final package for "${projectName}". Please help me fix:\n` +
    checks.map((c, n) => `${n + 1}. [${c.level}] ${c.text}${c.hint ? ` — ${c.hint}` : ''}`).join('\n');
}

/** Pre-flight checks for the documents that are included. `priced` is the state after applyEstimateSource. */
export function preflight(original: AppState, priced: AppState, included: PackageDocKey[]): Check[] {
  const has = (k: PackageDocKey) => included.includes(k);
  const out: Check[] = [];
  const rows = priced.categories.flatMap(c => c.items).filter(i => i.enabled);
  if (has('summary') || has('full') || has('invoice')) {
    const unpricedRows = rows.filter(i => !(i.rate > 0));
    const unpriced = unpricedRows.length;
    if (unpriced) out.push({ id: 'unpriced', level: 'block', text: `${unpriced} row${unpriced > 1 ? 's have' : ' has'} no rate in this estimate`, hint: `First: ${unpricedRows.slice(0, 3).map(i => `${i.displayNo || i.itemNo} ${i.description}`).join(', ')}. Link a rate or turn the row off.`, go: { kind: 'boq', id: unpricedRows[0].id, label: 'Go to first' } });
    const unlockedRows = original.categories.flatMap(c => c.items).filter(i => i.enabled && rowStatus(i) !== 'complete');
    const unlocked = unlockedRows.length;
    if (unlocked) out.push({ id: 'unlocked', level: 'warn', text: `${unlocked} row${unlocked > 1 ? 's are' : ' is'} not locked yet`, hint: 'Lock rows you have checked so they show as complete.', go: { kind: 'boq', id: unlockedRows[0].id, label: 'Go to first' } });
  }
  if (has('invoice') && !original.invoice.invoiceNo.trim()) out.push({ id: 'invoiceNo', level: 'block', text: 'Invoice has no invoice number', go: { doc: 'invoice', field: 'invoice.invoiceNo', label: 'Open Invoice' } });
  if (has('invoice') && original.invoice.useDigitalSignature && !original.invoice.signature) out.push({ id: 'sig', level: 'warn', text: 'Invoice is not signed', go: { doc: 'invoice', field: 'invoice.signature', label: 'Sign invoice' } });
  if (has('cover') && !original.coverPage.signature) out.push({ id: 'coverSig', level: 'warn', text: 'Cover page has no signature', go: { doc: 'cover', field: 'cover.signature', label: 'Open Cover' } });
  if (has('drawings')) {
    const offList = (original.drawingRegister || []).filter(d => !d.driveFileId);
    const off = offList.length;
    const first = offList.find(d => !d.sourceSketchId);
    if (off) out.push({ id: 'drive', level: 'warn', text: `${off} drawing${off > 1 ? 's are' : ' is'} not in the wXp folder yet`, go: first ? { kind: 'drawing', id: first.id, label: 'Go to first' } : { doc: 'drawings', label: 'Open Drawings' } });
  }
  if (has('transmittal') && !original.transmittal.to.trim()) out.push({ id: 'tx', level: 'warn', text: 'Transmittal has no recipient', go: { doc: 'transmittal', field: 'transmittal.to', label: 'Open Transmittal' } });
  out.push(...smartChecks(original, priced, has));
  return out;
}

export interface DocPaper { size: string; orient: 'portrait' | 'landscape'; w: number; h: number }
/** Real paper size of each document (mm) for the preview labels. */
export function docPaper(state: AppState, doc: PackageDocKey, coverDims: { w: number; h: number }): DocPaper {
  const mk = (size: string, orient: 'portrait' | 'landscape'): DocPaper => {
    const [a, b] = size === 'A3' ? [297, 420] : [210, 297];
    return orient === 'portrait' ? { size, orient, w: a, h: b } : { size, orient, w: b, h: a };
  };
  if (doc === 'cover') { const o = coverDims.w > coverDims.h ? 'landscape' : 'portrait'; return { size: Math.max(coverDims.w, coverDims.h) > 300 ? 'A3' : 'A4', orient: o, w: coverDims.w, h: coverDims.h }; }
  if (doc === 'transmittal') return mk(state.paperSize || 'A4', 'landscape');
  if (doc === 'drawings') return mk(state.paperSize || 'A3', 'landscape');
  if (doc === '3dDraft') { const d = state.draftSettings; return mk(d?.paperSize || state.paperSize || 'A4', (d?.orientation as 'portrait' | 'landscape') || 'landscape'); }
  return mk('A4', 'portrait');
}

/** Small stable hash of what goes into the package — unchanged hash = no new upload. */
export function packageHash(priced: AppState, s: FinalPackageSettings): string {
  const src = JSON.stringify([priced.project, priced.categories.map(c => c.items.map(i => [i.id, i.enabled, i.qty, i.rate, i.description, i.size])), priced.invoice, priced.transmittal, priced.coverPage, mergedDrawings(priced).map(d => [d.id, d.number, d.revision, d.driveFileId, d.title, d.previewPosition, d.status]), (priced.draftSketches || []).map(d => [d.id, d.imageUrl, d.title, d.notes, d.position, d.rotation]), s.order, s.included, s.source, !!s.compareBuilds]);
  let h = 5381;
  for (let i = 0; i < src.length; i++) h = ((h << 5) + h + src.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + src.length.toString(36);
}

/** Returns a copy of the state with every document date set to `date` (YYYY-MM-DD). Stored data is untouched. */
export function stampPackageDates(state: AppState, date = new Date().toLocaleDateString('en-CA')): AppState {
  return {
    ...state,
    project: { ...state.project, date },
    transmittal: state.transmittal ? { ...state.transmittal, date } : state.transmittal,
    invoice: state.invoice ? { ...state.invoice, invoiceDate: date } : state.invoice,
    drawingRegister: (state.drawingRegister || []).map(d => ({ ...d, date })),
    draftSettings: state.draftSettings && includedSketches(state).length ? { ...state.draftSettings, drawingSheet: { ...sketchSheetSettings(state), date } } : state.draftSettings,
    titleBlock: state.titleBlock ? { ...state.titleBlock, date } : state.titleBlock,
  };
}
