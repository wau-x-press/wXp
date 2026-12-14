/** v6.4: pictures exported by SketchUp (Projects/<job>/views/) into the client pack's picture slots. */
import { projectViews } from '@/platform/workspace';
import { saveFile } from '@/platform/files';
import { VIEW_SLOTS } from './quote';

export const slotFile = <F extends { name: string }>(files: F[], slot: (typeof VIEW_SLOTS)[number]): F | undefined =>
  files.find(f => f.name.toLowerCase().startsWith(slot.id)) || files.find(f => slot.match.test(f.name));

export interface Pictures { views: Record<string, string>; viewSource: Record<string, string>; found: number; loaded: number }

/**
 * Fill the slots from the folder. With `onlyChanged` (the automatic load on update) a picture already brought
 * in is left alone, and so is a slot you filled by hand or cleared.
 */
export async function loadProjectPictures(projectName: string, views: Record<string, string>, viewSource: Record<string, string>, onlyChanged: boolean): Promise<Pictures> {
  const files = await projectViews(projectName, !onlyChanged);
  const out: Pictures = { views: { ...views }, viewSource: { ...viewSource }, found: 0, loaded: 0 };
  for (const slot of VIEW_SLOTS) {
    const f = slotFile(files, slot);
    if (!f) continue;
    out.found++;
    const sig = `${f.name}|${f.size}|${f.lastModified}`;
    if (onlyChanged && (viewSource[slot.id] === sig || (views[slot.id] && !viewSource[slot.id]))) continue;
    out.views[slot.id] = (await saveFile(f, f.name)).url;
    out.viewSource[slot.id] = sig;
    out.loaded++;
  }
  return out;
}
