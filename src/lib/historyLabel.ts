import type { AppState, EstimateItem } from '../types';

/** Things the user edits directly. Checked before the BOQ, because changing these recalculates many items at once. */
const KEY_LABELS: Partial<Record<keyof AppState, string>> = {
  project: 'Edited project details', dimensions: 'Changed building dimensions', openings: 'Changed doors & windows',
  costToggles: 'Changed cost settings', cladding: 'Changed cladding', buildVersions: 'Changed build versions',
  activeVersionId: 'Switched build version', invoice: 'Edited invoice', rentInvoice: 'Edited rent invoice',
  priceDatabase: 'Changed price database', supplierQuotes: 'Changed supplier quotes', materials: 'Changed materials',
  recycleBin: 'Changed price recycle bin', drawingRegister: 'Changed drawings', draftSketches: 'Changed 3D sketches',
  coverPage: 'Edited cover page', poster: 'Edited poster', photoId: 'Edited photo ID', titleBlock: 'Edited title block',
  transmittal: 'Edited transmittal', timberCutOverrides: 'Changed timber cut pieces', quoteReferences: 'Changed quote references',
  drawingSettings: 'Changed drawing settings', draftSettings: 'Changed 3D draft settings', paperSize: 'Changed paper size',
  customMaterialGroups: 'Changed material groups', categoryMappingRules: 'Changed material group rules',
  takeoff: 'Changed take-off',
};

/** Item fields the user types — engine-calculated values (qty, rate, total) are ignored unless overridden. */
const ITEM_FIELDS: { key: keyof EstimateItem; label: string }[] = [
  { key: 'description', label: 'description' }, { key: 'size', label: 'size' }, { key: 'unit', label: 'unit' },
  { key: 'enabled', label: 'on/off' }, { key: 'qtyFormula', label: 'qty formula' }, { key: 'timberLength', label: 'length' },
  { key: 'locked', label: 'lock' }, { key: 'materialId', label: 'price link' }, { key: 'takeoffKey', label: 'take-off link' },
];

const fmt = (v: unknown) => (v === undefined || v === null || v === '' ? '—' : typeof v === 'number' ? String(+v.toFixed(2)) : String(v));
const short = (s: string, n = 32) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const name = (i: EstimateItem) => `${i.displayNo} ${short(i.description || 'item')}`.trim();

/** What the user changed on one item, or null when only calculated values moved. */
function itemChange(a: EstimateItem, b: EstimateItem): { field: string; text: string } | null {
  for (const f of ITEM_FIELDS) {
    if (a[f.key] !== b[f.key]) {
      if (f.key === 'enabled') return { field: 'on/off', text: `${b.enabled ? 'Turned on' : 'Turned off'} ${name(b)}` };
      if (f.key === 'locked') return { field: 'lock', text: `${b.locked ? 'Locked' : 'Unlocked'} ${name(b)}` };
      if (f.key === 'description') return { field: 'description', text: `Renamed ${b.displayNo}: “${short(String(a.description || ''), 20)}” → “${short(String(b.description || ''), 20)}”` };
      if (f.key === 'materialId') return { field: 'price link', text: `${b.materialId ? 'Linked price on' : 'Unlinked price on'} ${name(b)}` };
      return { field: f.label, text: `Changed ${f.label} on ${name(b)}: ${fmt(a[f.key])} → ${fmt(b[f.key])}` };
    }
  }
  const ao = a.overrides || {}, bo = b.overrides || {};
  for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)]) as Set<keyof typeof ao>) {
    if (ao[k] !== bo[k]) {
      if (bo[k] === undefined) return { field: String(k), text: `Reset ${String(k)} on ${name(b)} to calculated` };
      return { field: String(k), text: `Changed ${String(k)} on ${name(b)}: ${fmt(ao[k] ?? a[k as keyof EstimateItem])} → ${fmt(bo[k])}` };
    }
  }
  return null;
}

/** Plain-English label for what the user changed between two states, or null when nothing meaningful changed (e.g. switching tabs). */
export function describeChange(prev: AppState | undefined, next: AppState): string | null {
  if (!prev) return 'Start';
  for (const k of Object.keys(KEY_LABELS) as (keyof AppState)[]) {
    if (prev[k] !== next[k] && JSON.stringify(prev[k]) !== JSON.stringify(next[k])) {
      if (k === 'project' && prev.project.name !== next.project.name) return `Renamed project to “${short(next.project.name || 'Untitled', 30)}”`;
      return KEY_LABELS[k]!;
    }
  }
  if (prev.categories === next.categories) return null;

  const catOf = new Map(next.categories.flatMap(c => c.items.map(i => [i.id, c.label] as const)));
  const prevItems = new Map(prev.categories.flatMap(c => c.items.map(i => [i.id, i] as const)));
  const nextItems = next.categories.flatMap(c => c.items);
  const nextIds = new Set(nextItems.map(i => i.id));

  if (next.categories.length !== prev.categories.length) {
    const prevCats = new Set(prev.categories.map(c => c.id));
    const added = next.categories.find(c => !prevCats.has(c.id));
    if (added) return `Added category ${added.label}`;
    const nextCats = new Set(next.categories.map(c => c.id));
    const gone = prev.categories.find(c => !nextCats.has(c.id));
    return gone ? `Deleted category ${gone.label}` : 'Changed categories';
  }
  const renamed = next.categories.find((c, i) => prev.categories[i]?.id === c.id && prev.categories[i].label !== c.label);
  if (renamed) return `Renamed category to ${renamed.label}`;

  const added = nextItems.filter(i => !prevItems.has(i.id));
  if (added.length) return added.length === 1 ? `Added ${name(added[0])} in ${catOf.get(added[0].id)}` : `Added ${added.length} items to ${catOf.get(added[0].id)}`;
  const removed = [...prevItems.values()].filter(i => !nextIds.has(i.id));
  if (removed.length) return removed.length === 1 ? `Deleted ${name(removed[0])}` : `Deleted ${removed.length} items`;

  const changes = nextItems
    .map(b => { const a = prevItems.get(b.id); return a && a !== b ? { b, c: itemChange(a, b) } : null; })
    .filter((x): x is { b: EstimateItem; c: { field: string; text: string } } => !!x?.c);
  if (changes.length === 1) return changes[0].c.text;
  if (changes.length > 1) {
    const fields = new Set(changes.map(x => x.c.field));
    const cats = new Set(changes.map(x => catOf.get(x.b.id)));
    const where = cats.size === 1 ? ` in ${[...cats][0]}` : '';
    if (fields.size === 1) {
      const f = [...fields][0];
      if (f === 'on/off') { const on = changes.filter(x => x.b.enabled).length; return `Turned ${on === changes.length ? 'on' : on === 0 ? 'off' : 'on/off'} ${changes.length} items${where}`; }
      if (f === 'lock') return `${changes[0].b.locked ? 'Locked' : 'Unlocked'} ${changes.length} items${where}`;
      return `Changed ${f} on ${changes.length} items${where}`;
    }
    return `Edited ${changes.length} items${where}`;
  }

  // Same items, same values — check for a reorder
  const order = (s: AppState) => s.categories.map(c => c.items.map(i => i.id).join(',')).join('|');
  if (order(prev) !== order(next)) return 'Reordered items';
  return null; // only recalculated values moved
}

export function timeAgo(ts?: number) {
  if (!ts) return '';
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })
    + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}
