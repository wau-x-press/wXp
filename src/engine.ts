import { AppState, BuildVersion, Category, DDTSummary, EstimateItem } from './types';
import { applyQtyFormulas } from './lib/qtyFormula';
import { pushNotification } from './notificationStore';
import { takeoffQtyMap } from './takeoff/engine';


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
  // v5.5: quantities come from the Take-Off (linked rows). The old rough guesser is gone; rows that used it keep their last quantity.
  const toMap = takeoffQtyMap(state.takeoff);

  // Linked rates always follow the current Price Database (unless manually overridden)
  const dbRate = new Map((state.priceDatabase || []).filter(p => p.rate > 0).map(p => [p.id, p.rate]));

  // Step 1: Compute values with overrides
  const computed = state.categories.map(cat => ({
    ...cat,
    items: cat.items.map(it => {
      // Linked to the Take-Off → its order quantity; otherwise the row keeps the quantity it already has.
      const toRow = it.takeoffKey ? toMap.get(it.takeoffKey) : undefined;
      const autoQty = toRow ? toRow.order : 0;
      const qty = it.overrides.qty ?? (toRow ? autoQty : (it.takeoffKey ? 0 : (it.qty ?? 0)));
      const src = it.overrides.rateSource ?? it.rateSource;
      const linked = !it.overrides.rateOverridden && src ? dbRate.get(src.priceEntryId) : undefined;
      const rate = linked ?? it.overrides.rate ?? it.rate;
      const enabled = it.overrides.enabled ?? it.enabled;
      return {
        ...it, qty, rate, enabled, autoQty,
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
