// Excel-style cell flow for the desktop BOQ table.
// Each editable <td> carries data-cell="desc|size|qty|unit|rate"; rows carry data-item-id.

export const CELL_ORDER = ['desc', 'size', 'qty', 'unit', 'rate'] as const;
export type CellKey = typeof CELL_ORDER[number];

/** Focuses (and for click-to-edit cells, opens) a cell in a row. */
export function focusCell(row: HTMLElement | null, col: CellKey) {
  if (!row) return;
  const td = row.querySelector<HTMLElement>(`[data-cell="${col}"]`);
  if (!td) return;
  requestAnimationFrame(() => {
    const input = td.querySelector<HTMLInputElement>('input:not([type="checkbox"])');
    if (input) { input.focus(); input.select?.(); return; }
    // Click-to-edit number cells start editing on click; dropdown triggers just get focus (Enter/Space opens).
    const editable = td.querySelector<HTMLElement>('[data-numcell] [role="button"]');
    if (editable) { editable.click(); return; }
    const btn = td.querySelector<HTMLElement>('[data-cell-trigger]') || td.querySelector<HTMLElement>('button, [role="button"]');
    btn?.focus();
  });
}

export function focusRowCell(itemId: string, col: CellKey) {
  focusCell(document.querySelector<HTMLElement>(`tr[data-item-id="${CSS.escape(itemId)}"]`), col);
}

/** Moves to the next/previous cell in the same row. Returns false when already at the edge. */
export function moveCell(from: HTMLElement, dir: 1 | -1): boolean {
  const td = from.closest<HTMLElement>('[data-cell]');
  const row = from.closest<HTMLElement>('tr[data-item-id]');
  if (!td || !row) return false;
  const i = CELL_ORDER.indexOf(td.dataset.cell as CellKey);
  const next = CELL_ORDER[i + dir];
  if (!next) return false;
  focusCell(row, next);
  return true;
}

export const ADD_ITEM_EVENT = 'wxp:add-item';

/** Build columns: Tab flows Qty → Rate → next row's Qty within the same build (cells carry data-bcell + data-ver). */
export function moveBuildCell(from: HTMLElement, dir: 1 | -1): boolean {
  const td = from.closest<HTMLElement>('[data-bcell]');
  const row = from.closest<HTMLElement>('tr');
  if (!td || !row) return false;
  const ver = td.dataset.ver!;
  const kind = td.dataset.bcell;
  const cellIn = (tr: Element | null, k: string) => tr?.querySelector<HTMLElement>(`[data-bcell="${k}"][data-ver="${CSS.escape(ver)}"]`) || null;
  const sibling = (k: string) => {
    let tr: Element | null = dir === 1 ? row.nextElementSibling : row.previousElementSibling;
    while (tr && !cellIn(tr, k)) tr = dir === 1 ? tr.nextElementSibling : tr.previousElementSibling;
    return cellIn(tr, k);
  };
  const target = kind === 'qty' ? (dir === 1 ? cellIn(row, 'rate') : sibling('rate')) : (dir === -1 ? cellIn(row, 'qty') : sibling('qty'));
  if (!target) return false;
  requestAnimationFrame(() => {
    const rateBtn = target.querySelector<HTMLElement>('[data-build-rate]');
    if (rateBtn) { rateBtn.focus(); return; }
    target.querySelector<HTMLElement>('[role="button"]')?.click();
  });
  return true;
}
