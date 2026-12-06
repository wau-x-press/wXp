// v3.77 — 3D Draft sketches inserted into the Drawing Register as ONE combined title-block sheet
// (spilling onto more sheets when there are many images). Sheets are never stored as DrawingEntry
// copies: they're derived from the sketches' "Insert into Drawings" switch plus the shared
// `draftSettings.drawingSheet` title-block settings, and register edits are written back there.
import { AppState, DraftSketch, DrawingEntry, SketchAsDrawing, SketchSheetSettings, defaultDraftSettings } from '../types';

export const SKETCH_DWG_PREFIX = 'sk:';
const SET_PREFIX = 'sk:set:';
const today = () => new Date().toISOString().slice(0, 10);
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Next unused drawing number following the register's A01, A02… pattern. */
export function nextFreeDrawingNumber(state: AppState): string {
  const used = new Set(mergedDrawings(state).map(d => d.number.trim().toUpperCase()));
  for (let n = 1; n < 1000; n++) {
    const num = n < 10 ? `A0${n}` : `A${n}`;
    if (!used.has(num)) return num;
  }
  return `A${Date.now() % 1000}`;
}

/** Only `enabled` matters now; the other fields are kept for older backups. */
export function defaultAsDrawing(_state: AppState, s: DraftSketch): SketchAsDrawing {
  return {
    enabled: true, number: '', title: s.title || '', revision: 'A', date: today(), status: 'For Approval', scale: 'NTS',
    position: { x: 0, y: 0, zoom: 1 }, rotation: 0,
  };
}

export const includedSketches = (state: AppState) =>
  [...(state.draftSketches || [])].filter(s => s.asDrawing?.enabled).sort((a, b) => a.order - b.order);

/** Shared title-block settings; older projects inherit them from the first inserted sketch. */
export function sketchSheetSettings(state: AppState): SketchSheetSettings {
  const saved = state.draftSettings?.drawingSheet;
  if (saved) return saved;
  const first = includedSketches(state)[0]?.asDrawing;
  const used = new Set((state.drawingRegister || []).map(d => d.number.trim().toUpperCase()));
  let num = first?.number || '';
  if (!num) for (let n = 1; n < 1000; n++) { const c = n < 10 ? `A0${n}` : `A${n}`; if (!used.has(c)) { num = c; break; } }
  return {
    number: num, title: '3D Views', revision: first?.revision || 'A', date: first?.date || today(),
    status: first?.status || 'For Approval', scale: first?.scale || 'NTS',
    paperSize: first?.paperSize, orientation: first?.orientation, perPage: 0,
  };
}

/** Images per sheet: the user's max, or automatic by paper (A4: 6, A3: 9). */
export function perSheet(s: SketchSheetSettings, paper: string | undefined) {
  return s.perPage > 0 ? s.perPage : paper === 'A3' ? 9 : 6;
}

/** The combined sheet(s): images are spread evenly, e.g. 8 images on A4 → 4 + 4. */
export function sketchSetDrawings(state: AppState): DrawingEntry[] {
  const sk = includedSketches(state);
  if (!sk.length) return [];
  const s = sketchSheetSettings(state);
  const max = perSheet(s, s.paperSize || state.paperSize);
  const pages = Math.ceil(sk.length / max);
  const size = Math.ceil(sk.length / pages);
  const pos = s.position || { x: 0, y: 0, zoom: 1 };
  return Array.from({ length: pages }, (_, i) => {
    const chunk = sk.slice(i * size, (i + 1) * size);
    const first = chunk.find(c => c.imageUrl || c.thumbnailUrl);
    return {
      id: SET_PREFIX + i, sourceSketchId: chunk[0].id,
      number: pages > 1 ? `${s.number}-${i + 1}` : s.number,
      title: s.title, revision: s.revision, date: s.date, status: s.status, scale: s.scale,
      paperSize: s.paperSize, orientation: s.orientation,
      fileType: 'image' as const, fileUrl: first?.imageUrl || first?.thumbnailUrl,
      thumbnailUrl: first?.thumbnailUrl || first?.imageUrl,
      previewPosition: { x: pos.x, y: pos.y, scale: pos.zoom, rotation: 0 },
      sketchImages: chunk.map((c, j) => ({ id: c.id, url: c.imageUrl || c.thumbnailUrl, title: c.title || 'Untitled view', n: i * size + j + 1 })),
    };
  });
}

/** Real drawings plus the combined 3D sheet(s), placed before the first drawing numbered after them. */
export function mergedDrawings(state: AppState): DrawingEntry[] {
  const out = (state.drawingRegister || []).filter(d => !d.sourceSketchId);
  for (const row of sketchSetDrawings(state)) {
    const i = out.findIndex(d => !d.sourceSketchId && natural(d.number, row.number) > 0);
    if (i < 0) out.push(row); else out.splice(i, 0, row);
  }
  return out;
}

export const withSketchDrawings = (state: AppState): AppState => ({ ...state, drawingRegister: mergedDrawings(state) });

/** Splits a register list back into real drawings and the shared 3D sheet settings. Removing every 3D sheet switches the sketches off. */
export function applyDrawingsChange(state: AppState, list: DrawingEntry[]): Partial<AppState> {
  const drawingRegister = list.filter(d => !d.sourceSketchId);
  const before = sketchSetDrawings(state);
  if (!before.length) return { drawingRegister };
  const rows = list.filter(d => d.sourceSketchId);
  if (rows.length < before.length) {
    return { drawingRegister, draftSketches: (state.draftSketches || []).map(s => s.asDrawing?.enabled ? { ...s, asDrawing: { ...s.asDrawing, enabled: false } } : s) };
  }
  const key = (d: DrawingEntry) => JSON.stringify([d.number, d.title, d.revision, d.date, d.status, d.scale, d.paperSize, d.orientation, d.previewPosition]);
  const edited = rows.find(r => { const b = before.find(x => x.id === r.id); return !b || key(b) !== key(r); });
  // Only write back when a 3D sheet actually changed, so late async drawing updates can't overwrite newer edits.
  if (!edited) return { drawingRegister };
  const s = sketchSheetSettings(state);
  const idx = Number(edited.id.slice(SET_PREFIX.length)) || 0;
  const suffix = `-${idx + 1}`;
  const number = before.length > 1 && edited.number.endsWith(suffix) ? edited.number.slice(0, -suffix.length) : edited.number;
  const p = edited.previewPosition;
  const drawingSheet: SketchSheetSettings = {
    ...s, number, title: edited.title, revision: edited.revision, date: edited.date, status: edited.status, scale: edited.scale || '',
    paperSize: edited.paperSize, orientation: edited.orientation,
    position: p ? { x: p.x, y: p.y, zoom: p.scale } : s.position,
  };
  return { drawingRegister, draftSettings: { ...(state.draftSettings || defaultDraftSettings()), drawingSheet } };
}

/** 3D sheets with no number, or a number used by another sheet. */
export function sketchDrawingProblems(state: AppState) {
  const all = mergedDrawings(state);
  const count = new Map<string, number>();
  all.forEach(d => { const k = d.number.trim().toUpperCase(); if (k) count.set(k, (count.get(k) || 0) + 1); });
  return all.filter(d => d.sourceSketchId).flatMap(d => {
    const k = d.number.trim().toUpperCase();
    if (!k) return [{ sketchId: d.sourceSketchId!, title: d.title, problem: 'no drawing number' as const }];
    if ((count.get(k) || 0) > 1) return [{ sketchId: d.sourceSketchId!, title: d.title, problem: `duplicate number ${d.number}` }];
    return [];
  });
}
