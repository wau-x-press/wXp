import { AppState, BuildVersion, Category, DDTSummary, EstimateItem } from './types';
import { applyQtyFormulas } from './lib/qtyFormula';
import { pushNotification } from './notificationStore';

const DRY_VOL_MULT = 1.54;
const BAG_VOL = 0.035;

export function computeDDT(state: AppState): DDTSummary {
  const { dimensions, openings } = state;
  const perim = dimensions.mode === 'simple'
    ? 2 * (dimensions.length + dimensions.width)
    : dimensions.walls.reduce((s, w) => s + w.length, 0);
  const h = dimensions.height;
  const grossExt = perim * h;
  const intPerim = perim + dimensions.partitionLM * 2;
  const grossInt = intPerim * h;

  const doorDDT = openings.filter(o => o.type === 'door').reduce((s, o) => s + o.width * o.height * o.qty, 0);
  const winDDT = openings.filter(o => o.type === 'window').reduce((s, o) => s + o.width * o.height * o.qty, 0);
  const totalDDT = doorDDT + winDDT;
  const framingDDT = openings.reduce((s, o) => s + (o.width + o.height * 2) * o.qty, 0) * 0.075;

  return {
    grossWallArea: grossExt,
    doorDeductions: doorDDT,
    windowDeductions: winDDT,
    framingDeductions: framingDDT,
    netWallArea: grossExt - totalDDT,
    extCladdingArea: grossExt - totalDDT,
    intLiningArea: grossInt - totalDDT * 2,
  };
}

export function recalculate(state: AppState): AppState {
  const d = state.dimensions;
  const perim = d.mode === 'simple'
    ? 2 * (d.length + d.width)
    : d.walls.reduce((s, w) => s + w.length, 0);
  const FA = d.length * d.width;
  const h = d.height;
  const ddt = computeDDT(state);
  const intPerim = perim + d.partitionLM * 2;

  const doors = state.openings.filter(o => o.type === 'door');
  const windows = state.openings.filter(o => o.type === 'window');
  const totalDoors = doors.reduce((s, o) => s + o.qty, 0);
  const totalWindows = windows.reduce((s, o) => s + o.qty, 0);
  const extDoors = Math.max(1, Math.ceil(totalDoors * 0.3));
  const intDoors = totalDoors - extDoors;

  const trenchVol = perim * 0.5 * 0.4;
  const slabVol = FA * 0.1;
  const totalFoundVol = trenchVol + slabVol;

  const OH = 0.9;
  const roofL = d.length + OH * 2;
  const roofW = d.width + OH * 2;
  const roofArea = roofL * roofW;
  const slope = Math.sqrt(Math.pow(roofW / 2, 2) + Math.pow(1.2, 2));
  const coverWidth = 0.762;
  const roofPerim = (roofL + roofW) * 2;
  const rafterCount = Math.ceil(roofL / 0.9) + 1;
  const wallArea = ddt.intLiningArea + ddt.extCladdingArea;

  const calcQty = (catId: string, itemNo: string): number => {
    const key = `${catId}:${itemNo}`;
    switch (key) {
      // A. Formwork
      case 'formwork:A.1': return Math.ceil(perim * 0.4 / 3);
      case 'formwork:A.2': return Math.ceil(perim * h * 2 / 2.88);
      case 'formwork:A.3': return Math.ceil(perim / 1.2);
      case 'formwork:A.4': return 2;

      // B. Foundation Works
      case 'foundation:B.1': return Math.ceil(perim / 0.2) * 2;
      case 'foundation:B.2': return Math.ceil(FA / 12.76);
      case 'foundation:B.3': return Math.ceil(totalFoundVol * DRY_VOL_MULT / 7 / BAG_VOL);
      case 'foundation:B.4': return 1;
      case 'foundation:B.5': return r2(totalFoundVol * DRY_VOL_MULT * 6 / 7);
      case 'foundation:B.6': return Math.ceil(FA / 72);

      // C. Walling Works
      case 'walling:C.1': return Math.ceil(perim / 0.6 * (h / 2.4)) + totalDoors * 2 + totalWindows * 2;
      case 'walling:C.2': return Math.ceil(perim / 3) * 2;
      case 'walling:C.3': return Math.ceil(perim * 2 / 3);
      case 'walling:C.4': return Math.ceil(ddt.intLiningArea / 2.88);
      case 'walling:C.5': return Math.ceil(intPerim / 3);
      case 'walling:C.6': return Math.ceil(intPerim / 3);
      case 'walling:C.7': return Math.ceil(ddt.extCladdingArea / 1.8);
      case 'walling:C.9': return Math.ceil(ddt.extCladdingArea / 2.88);

      // D. Roofing Works
      case 'roofing:D.1': return Math.ceil(roofL / coverWidth) * 2;
      case 'roofing:D.3': return Math.ceil(slope * 4 / 6);
      case 'roofing:D.4': return Math.ceil(roofL / 0.9);
      case 'roofing:D.5': return rafterCount;
      case 'roofing:D.6': return Math.ceil(slope / 0.9 * rafterCount * 2 / 3);
      case 'roofing:D.7': return Math.ceil(roofPerim / 6);
      case 'roofing:D.8': return Math.ceil(slope * 4 / 6);
      case 'roofing:D.12': return 1;
      case 'roofing:D.13': return Math.ceil(roofArea / 60);
      case 'roofing:D.14': return Math.ceil(roofArea / 72);
      case 'roofing:D.15': return Math.ceil(roofL * 2 / 6);
      case 'roofing:D.16': return Math.ceil(roofL * 2 / 6);
      case 'roofing:D.17': return 2;
      case 'roofing:D.18': return 2;
      case 'roofing:D.19': return 2;
      case 'roofing:D.20': return 4;
      case 'roofing:D.21': return 4;

      // E. Door & Window Works
      case 'doors:E.1': return extDoors * 2;
      case 'doors:E.2': return intDoors * 2;
      case 'doors:E.3': return extDoors;
      case 'doors:E.4': return intDoors;
      case 'doors:E.5': return totalDoors;
      case 'doors:E.6': return extDoors;
      case 'doors:E.7': return intDoors;
      case 'doors:E.8': return extDoors;
      case 'doors:E.9': return totalWindows;
      case 'doors:E.10': return totalWindows * 2;
      case 'doors:E.11': return totalWindows;
      case 'doors:E.13': return totalWindows * 8;
      case 'doors:E.16': return totalWindows;

      // F. Paint & Finishing Works
      case 'finishing:F.1': return Math.ceil(FA / 1);
      case 'finishing:F.2': return Math.ceil(FA / 5);
      case 'finishing:F.3': return Math.ceil(FA / 15);
      case 'finishing:F.4': return Math.ceil(FA / 10);
      case 'finishing:F.5': return Math.ceil(wallArea / 60);
      case 'finishing:F.6': return Math.ceil(wallArea * 2 / 60);
      case 'finishing:F.8': return Math.ceil(FA / 16);

      default: return 0;
    }
  };

  // Linked rates always follow the current Price Database (unless manually overridden)
  const dbRate = new Map((state.priceDatabase || []).filter(p => p.rate > 0).map(p => [p.id, p.rate]));

  // Step 1: Compute values with overrides
  const computed = state.categories.map(cat => ({
    ...cat,
    items: cat.items.map(it => {
      const qty = it.overrides.qty ?? calcQty(cat.id, it.itemNo);
      const src = it.overrides.rateSource ?? it.rateSource;
      const linked = !it.overrides.rateOverridden && src ? dbRate.get(src.priceEntryId) : undefined;
      const rate = linked ?? it.overrides.rate ?? it.rate;
      const enabled = it.overrides.enabled ?? it.enabled;
      return {
        ...it, qty, rate, enabled, autoQty: calcQty(cat.id, it.itemNo),
        description: it.overrides.description ?? it.description,
        size: it.overrides.size ?? it.size,
        unit: it.overrides.unit ?? it.unit,
        timberLength: it.overrides.timberLength ?? it.timberLength,
        total: enabled ? qty * rate : 0,
      };
    }),
  }));

  // Step 2: Assign dynamic displayNo
  const finalCategories = computed.map((cat, catIdx) => {
    const prefix = catIdx + 1;
    let seq = 0;
    return {
      ...cat,
      items: cat.items.map(it => ({
        ...it,
        displayNo: it.enabled ? `${prefix}.${++seq}` : '',
      })),
    };
  });

  // Step 3 (v3.26): Excel-style qty formulas — re-evaluate links, freeze links to rows that no longer exist
  const f = applyQtyFormulas(finalCategories, state.buildVersions || []);
  if (f.frozen.length) {
    pushNotification('warning', `${f.frozen.length} qty formula${f.frozen.length > 1 ? 's' : ''} linked to a deleted row — kept their last values`, { category: 'project', details: f.frozen.join('\n') });
  }
  return { ...state, categories: f.categories, buildVersions: f.versions };
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getCategorySubtotal(cat: { items: EstimateItem[] }): number {
  return cat.items.filter(i => i.enabled).reduce((s, i) => s + i.total, 0);
}

export function getMaterialsTotal(state: AppState): number {
  return state.categories.reduce((s, c) => s + getCategorySubtotal(c), 0);
}

/** Labour and freight are each a % of materials (not compounded), so the
 *  grand total always equals the Materials + Labour + Freight lines shown. */
export function withLabourFreight(state: AppState, mat: number): number {
  // Round each printed line to cents first so the total always equals the sum of the lines shown.
  const c = (v: number) => Math.round(v * 100) / 100;
  let total = c(mat);
  if (state.costToggles.labour) total += c(mat * (state.costToggles.labourRate / 100));
  if (state.costToggles.freight) total += c(mat * (state.costToggles.freightRate / 100));
  total += c(getContingencyAmount(state, mat));
  return c(total);
}

export function getContingencyAmount(state: AppState, mat: number): number {
  return state.costToggles.contingency ? mat * ((state.costToggles.contingencyRate ?? 7) / 100) : 0;
}

export function getGrandTotal(state: AppState): number {
  return withLabourFreight(state, getMaterialsTotal(state));
}

export function getInvoiceBase(state: AppState): number {
  return state.invoice.percentageBase === 'materials'
    ? getMaterialsTotal(state)
    : getGrandTotal(state);
}

/* ---- Build Version Helpers ---- */

/** Build qty for a base item. A missing key means "same as base" so builds always start from the base. */
export function getVersionItemQty(version: BuildVersion, item: { id: string; qty: number }): number {
  return version.itemQuantities[item.id] ?? item.qty;
}

/** True when the build has no stored qty for this item (it follows the base). */
export function isQtyMissingInVersion(version: BuildVersion, itemId: string): boolean {
  return !(itemId in version.itemQuantities);
}

export function getVersionItemRate(version: BuildVersion, item: { id: string; rate: number }): number {
  return version.itemRates?.[item.id] ?? item.rate;
}

export function isRemovedInVersion(version: BuildVersion, itemId: string): boolean {
  return !!version.removedItemIds?.includes(itemId);
}

/** This build's total for one base item (0 if removed or turned off). */
export function getVersionItemTotal(version: BuildVersion, item: { id: string; rate: number; qty: number; enabled: boolean }): number {
  if (!item.enabled || isRemovedInVersion(version, item.id)) return 0;
  return getVersionItemQty(version, item) * getVersionItemRate(version, item);
}

export function getVersionCategorySubtotal(cat: Category, version: BuildVersion): number {
  const base = cat.items.reduce((s, i) => s + getVersionItemTotal(version, i), 0);
  const extras = (version.extraItems || []).filter(x => x.categoryId === cat.id).reduce((s, x) => s + x.qty * x.rate, 0);
  return base + extras;
}

export function getVersionMaterialsTotal(state: AppState, version: BuildVersion): number {
  return state.categories.reduce((s, c) => s + getVersionCategorySubtotal(c, version), 0);
}

export function getVersionGrandTotal(state: AppState, version: BuildVersion): number {
  return withLabourFreight(state, getVersionMaterialsTotal(state, version));
}
