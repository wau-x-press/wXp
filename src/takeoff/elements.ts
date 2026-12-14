/** v6.4: the "By element" view. Same nine groups the SketchUp extension shows as layers (how you build). */
export const ELEMENTS: { id: string; label: string }[] = [
  { id: 'footings', label: 'Footings and stumps' }, { id: 'floor', label: 'Floor' }, { id: 'walls', label: 'Walls' },
  { id: 'openings', label: 'Doors and windows' }, { id: 'ceiling', label: 'Ceiling' }, { id: 'roof', label: 'Roof' },
  { id: 'verandah', label: 'Verandah and stairs' }, { id: 'fittings', label: 'Kitchen and furniture' },
  { id: 'site', label: 'Site and loose parts' },
];
const label = (id: string) => ELEMENTS.find(e => e.id === id)!.label;

/** Line id prefix → element (first match wins). Used for take-off files that carry no element of their own. */
const BY_LINE: [string, string][] = [
  ['floor.pads', 'footings'], ['floor.stumps', 'footings'], ['stair.footing', 'footings'], ['post.base', 'footings'],
  ['floor.stirrups', 'footings'], ['floor.holddown_bolts', 'footings'], ['post.stirrups', 'footings'], ['post.holddown_bolts', 'footings'],
  ['floor.ngl', 'site'], ['floor.', 'floor'], ['wall.', 'walls'], ['opening.', 'openings'], ['ceiling.', 'ceiling'],
  ['roof.', 'roof'], ['truss.', 'roof'], ['stair.', 'verandah'], ['bal.', 'verandah'], ['post.', 'verandah'],
  ['house.verandah', 'verandah'], ['house.gable', 'walls'],
  ['kitchen.', 'fittings'], ['cab.', 'fittings'], ['fixed.furniture', 'fittings'],
  ['fixed.windows', 'openings'], ['fixed.doors', 'openings'], ['fixed.walls', 'walls'],
  ['fixed.roofing', 'roof'], ['fixed.concrete', 'footings'],
];
export const elementForLine = (line: string): string => label(BY_LINE.find(([p]) => line.startsWith(p))?.[1] ?? 'site');

/** The app's own take-off elements, by kind. Kinds not listed (manual, painting, services…) show under their trade name. */
const BY_KIND: Record<string, string> = {
  slab: 'footings', edgeBeam: 'footings', padFootings: 'footings', stumps: 'footings', excavation: 'footings',
  floorFrame: 'floor', rooms: 'floor', blockwork: 'walls', walls: 'walls', openings: 'openings',
  ceiling: 'ceiling', ceilings: 'ceiling', roof: 'roof', stair: 'verandah', stairs: 'verandah', deck: 'verandah',
  cabinets: 'fittings', site: 'site', fence: 'site', path: 'site', cleanup: 'site', prelims: 'site',
};
export const elementForKind = (kind: string): string | undefined => (BY_KIND[kind] ? label(BY_KIND[kind]) : undefined);

/** Sort order for the "By element" view: the nine groups first, anything else after, by name. */
export const elementOrder = (name: string): number => { const i = ELEMENTS.findIndex(e => e.label === name); return i < 0 ? ELEMENTS.length : i; };
