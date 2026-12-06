import type { AppState, ChangeLogEntry } from '../types';

/** The change log lives inside the project state, so it travels with every export, Drive backup and saved project. */
const MAX_ENTRIES = 100;
/** Only the newest steps keep a restore point (keeps files and browser storage small). */
const MAX_SNAPSHOTS = 6;
/** Repeated edits of the same thing within this window merge into one step (e.g. typing a number). */
const MERGE_MS = 45_000;

/** Keys restored when jumping to a step. Large libraries (price database, drawings, sketches) are left as they are now. */
const SNAPSHOT_KEYS: (keyof AppState)[] = [
  'project', 'dimensions', 'openings', 'costToggles', 'cladding', 'categories', 'buildVersions', 'activeVersionId',
  'invoice', 'rentInvoice', 'timberCutOverrides', 'quoteReferences', 'materials', 'coverPage', 'poster', 'photoId',
  'titleBlock', 'transmittal', 'paperSize', 'drawingSettings', 'draftSettings', 'customMaterialGroups', 'categoryMappingRules',
];

export function snapshotOf(s: AppState): Partial<AppState> {
  const out: Partial<AppState> = {};
  for (const k of SNAPSHOT_KEYS) (out as any)[k] = s[k];
  return out;
}

/** Add (or merge) a step to the log carried in the state. */
export function appendChange(log: ChangeLogEntry[] | undefined, label: string, state: AppState, by?: string): ChangeLogEntry[] {
  const list = [...(log || [])];
  const now = Date.now();
  const last = list[list.length - 1];
  const entry: ChangeLogEntry = { id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, label, at: now, by, snapshot: snapshotOf(state) };
  const sameThing = last && last.by === by && now - last.at < MERGE_MS && mergeKey(last.label) === mergeKey(label);
  if (sameThing) list[list.length - 1] = { ...entry, id: last.id, label: mergeLabel(last.label, label) };
  else list.push(entry);
  const trimmed = list.slice(-MAX_ENTRIES);
  const cut = trimmed.length - MAX_SNAPSHOTS;
  return trimmed.map((e, i) => (i < cut && e.snapshot ? { ...e, snapshot: undefined } : e));
}

// "Changed qty on 1.2 Formply: 5 → 6" and "…: 6 → 7" are the same edit — keep the first "from" and the last "to".
const mergeKey = (l: string) => l.replace(/:.*$/, '');
function mergeLabel(first: string, latest: string) {
  const a = first.match(/^(.*?: )(.*?) → (.*)$/), b = latest.match(/^(.*?: )(.*?) → (.*)$/);
  return a && b ? `${a[1]}${a[2]} → ${b[3]}` : latest;
}

/** Keep both histories when a backup is restored over work done here: union by id, oldest first. */
export function mergeChangeLogs(a: ChangeLogEntry[] | undefined, b: ChangeLogEntry[] | undefined): ChangeLogEntry[] {
  const map = new Map<string, ChangeLogEntry>();
  for (const e of [...(a || []), ...(b || [])]) if (e && e.id && typeof e.at === 'number') map.set(e.id, { ...map.get(e.id), ...e });
  const list = [...map.values()].sort((x, y) => x.at - y.at).slice(-MAX_ENTRIES);
  const cut = list.length - MAX_SNAPSHOTS;
  return list.map((e, i) => (i < cut && e.snapshot ? { ...e, snapshot: undefined } : e));
}

/** Cap a log to MAX_ENTRIES and keep restore points only on the newest MAX_SNAPSHOTS steps. */
export function capChangeLog(log: ChangeLogEntry[]): ChangeLogEntry[] {
  const trimmed = log.slice(-MAX_ENTRIES);
  const cut = trimmed.length - MAX_SNAPSHOTS;
  return trimmed.map((e, i) => (i < cut && e.snapshot ? { ...e, snapshot: undefined } : e));
}
