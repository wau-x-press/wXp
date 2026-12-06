/**
 * Data schema version + migrations for backup files and the stored workspace.
 *
 * `version: 'v3a'` is the format name wXp has always written. `schemaVersion` is the new integer that
 * lets old backups keep opening forever: every change to the saved shape adds ONE migration below and
 * bumps CURRENT_SCHEMA. Files with no schemaVersion are treated as schema 1 (everything exported by
 * the Zite version of wXp). Migrations only ever receive/return plain JSON, never touch the DOM.
 *
 * The session itself is additionally passed through `migrateState()` in store.ts (the long-standing
 * per-field upgrade that fills defaults for fields added in v2…v3.84); that stays the single place
 * for "add a field with a default". Use a numbered migration here for structural changes.
 */
import { toSaveFile } from './saveFile';

export const CURRENT_SCHEMA = 2;
export const FORMAT_NAME = 'v3a';

export type BackupData = Record<string, any> & { version?: string; schemaVersion?: number };
type Migration = { to: number; label: string; run: (d: BackupData) => BackupData };

/** Example for the future: { to: 2, label: 'Move invoices into their own table', run: d => ({ ...d, … }) } */
export const MIGRATIONS: Migration[] = [
  // 2 (wXp 5.2): the file is a "save file" - database stored once, app history left out, deletion marks included.
  { to: 2, label: 'Slim save file: database stored once, app history left out', run: d => toSaveFile(d) },
];

export class UnsupportedBackupError extends Error {}

/** True if `d` looks like a wXp workspace backup (Zite-era or standalone). */
export function looksLikeBackup(d: any): d is BackupData {
  return !!d && typeof d === 'object' && !Array.isArray(d) && typeof d.session === 'object' && d.session !== null && ('version' in d || 'schemaVersion' in d);
}

/** Bring any backup up to CURRENT_SCHEMA. Throws UnsupportedBackupError for files from a NEWER app. */
export function upgradeBackup(input: BackupData): { data: BackupData; from: number; to: number; applied: string[] } {
  if (!looksLikeBackup(input)) throw new UnsupportedBackupError('This file is not a wXp backup.');
  const from = typeof input.schemaVersion === 'number' ? input.schemaVersion : 1;
  if (from > CURRENT_SCHEMA) throw new UnsupportedBackupError(`This backup was made by a newer wXp (data schema ${from}; this app understands up to ${CURRENT_SCHEMA}). Update the app first.`);
  let data = input; const applied: string[] = [];
  for (const m of MIGRATIONS.filter(m => m.to > from).sort((a, b) => a.to - b.to)) { data = m.run(data); applied.push(m.label); }
  return { data: { ...data, version: data.version ?? FORMAT_NAME, schemaVersion: CURRENT_SCHEMA }, from, to: CURRENT_SCHEMA, applied };
}

/** Stamp on every export / backup. */
export const stampSchema = <T extends object>(d: T): T & { schemaVersion: number } => ({ ...d, schemaVersion: CURRENT_SCHEMA });
