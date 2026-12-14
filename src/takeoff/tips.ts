/**
 * Hover help for every Take-Off field (v6.1.2, note 42). One short sentence per field, looked up by
 * "kind.field" first and then by the plain field key. applyTips() runs once when kinds load and fills
 * `tip` on every field and row column; a test fails if any field is left without one.
 */
import type { AnyField, Field, Kind } from './lib';

const G: Record<string, string> = {
  item: 'What this line is, in your own words.', unit: 'The unit the quantity is counted in (e.g. item, m, m², sum).', qty: 'How many units.',
  rows: 'One line per item. Use Add row for another; the last row is copied.',
  desc: 'What this is, in your own words.', name: 'A name for this one, so you can find it in the lists.', room: 'Which room or area this belongs to.',
  n: 'How many of these there are.', type: 'Which type this is. The choice decides the materials counted.',
  size: 'The timber, pipe or block size, written as you would order it (e.g. 90x45).',
  dia: 'Bar diameter in mm (e.g. 12 for N12).', bars: 'How many reinforcing bars run along it.',
  ligDia: 'Diameter in mm of the ligatures (stirrups) around the bars.', ligSp: 'Gap in metres between ligatures along the length.',
  excavate: 'Tick to also count the digging for it.', formwork: 'Tick to count formwork on both sides.',
  anchors: 'Tick to count a framing anchor at each joist-to-bearer joint.',
  mesh: 'Tick to count reinforcing mesh over the area.', lintels: 'Tick to count a lintel over each door and window opening.',
  brace: 'Tick to count bracing.', balusters: 'Tick to count balusters between the rails.',
  bearerSp: 'Centre-to-centre gap in metres between bearers.', joistSp: 'Centre-to-centre gap in metres between joists.',
  bearer: 'Bearer timber size.', joist: 'Joist timber size.', sp: 'Centre-to-centre gap in metres.',
  thick: 'Thickness in metres (0.1 = 100 mm).', barSp: 'Gap in metres between bars.',
  closer: 'Tick to count a door closer.', peep: 'Tick to count a door viewer.', soft: 'Tick to count soft-close hinges and runners.',
  paint: 'Tick to paint this room.', wet: 'Tick for a wet area (waterproofing, tiling).',
  disposal: 'How the treated water leaves the tank.',
};

const K: Record<string, string> = {
  'sketchup.rows': 'Every item measured in your SketchUp model. Rows you add yourself are never removed by an update.',
  'sketchup.trade': 'Which trade heading this item goes under in the summary and BOQ.', 'sketchup.material': 'Material, profile or finish from the model (e.g. Weatherboard). Different materials stay on separate rows.',
  'sketchup.part': 'The SketchUp part this came from (wall, roof, floor…).', 'sketchup.line': 'The extension\'s line id (e.g. wall.studs). Items with the same line and size add up into one row.',
  'sketchup.fileQty': 'The quantity SketchUp gave last time. When yours differs, your figure is kept on the next update.',
  'sketchup.source': 'The take-off file brought in last, with its export date.',
  'sketchup.element': 'Which part of the building this belongs to in the By element view (Floor, Walls, Roof…).',
  'sketchup.thickness': 'Ceiling lining thickness in millimetres, as set in the model.', 'sketchup.sheets': 'Number of ceiling sheets the model counted for this room.', 'sketchup.grid': 'Ceiling batten grid from the model, e.g. 600x600.',
  'sketchup.desc': 'What this item is. It becomes the BOQ description and is used to find its price.',
  'ceilings.L': 'Room length in metres.', 'ceilings.W': 'Room width in metres (measured across the battens).', 'ceilings.name': 'Which room this ceiling is in.',
  'site.L': 'Overall building length in metres; the cleared area is this plus the margin each side.', 'site.W': 'Overall building width in metres.',
  'site.margin': 'Extra width cleared round the building, in metres.', 'site.topsoil': 'Depth of topsoil stripped, in metres (0.15 = 150 mm).',
  'site.profileSize': 'Timber size used for the set-out profiles (batter boards).',
  'excavation.n': 'How many holes or trenches of this size.', 'excavation.L': 'Length of each, in metres.', 'excavation.W': 'Width of each, in metres.', 'excavation.D': 'Depth of each, in metres.',
  'excavation.cartAway': 'Tick to carry all the dug soil off site. Untick to keep it for backfill.', 'excavation.fill': 'Imported fill brought in, in cubic metres.',
  'slab.L': 'Slab length in metres.', 'slab.W': 'Slab width in metres.', 'slab.fill': 'Depth of hardcore under the slab, in metres.', 'slab.sand': 'Depth of sand blinding on top of the hardcore, in metres.',
  'slab.membrane': 'Tick to count a plastic damp-proof membrane under the slab.', 'slab.chairs': 'Tick to count bar chairs that hold the mesh up.', 'slab.termite': 'Tick to count termite treatment under the slab.',
  'edgeBeam.extra': 'Length in metres of extra internal thickenings, on top of the slab perimeter.', 'edgeBeam.W': 'Beam width in metres.', 'edgeBeam.D': 'Beam depth in metres, below the slab.',
  'padFootings.n': 'How many pad footings.', 'padFootings.L': 'Pad length in metres.', 'padFootings.W': 'Pad width in metres.', 'padFootings.D': 'Pad depth in metres.', 'padFootings.bars': 'Number of bars each way in each pad.',
  'member.n': 'How many of these members.', 'member.L': 'Length (beam) or height (column) in metres.', 'member.W': 'Section width in metres.', 'member.H': 'Section depth in metres.',
  'stumps.name': 'A name for this group of stumps.', 'stumps.layout': 'Grid works the count out from the floor size and spacings. Count lets you type the number.',
  'stumps.L': 'Floor length in metres (Grid layout).', 'stumps.W': 'Floor width in metres (Grid layout).', 'stumps.n': 'Number of stumps (Count layout).',
  'stumps.rowSp': 'Gap in metres between rows of stumps.', 'stumps.sp': 'Gap in metres between stumps along a row.', 'stumps.material': 'What the stumps are made of.', 'stumps.size': 'Stump section size.',
  'stumps.len': 'Stock length ordered in metres. 0 picks the shortest stock that fits.', 'stumps.padL': 'Footing pad length in metres. 0 means no pad.', 'stumps.padW': 'Footing pad width in metres.', 'stumps.padD': 'Footing pad depth in metres.',
  'stumps.bolts': 'Bolts counted per stump.', 'stumps.antcaps': 'Tick to count an ant cap on each stump.', 'stumps.brace': 'Tick to count bracing between tall stumps.',
  'blockwork.L': 'Wall length in metres.', 'blockwork.H': 'Wall height in metres.', 'blockwork.block': 'Block size, e.g. 390x190x190.', 'blockwork.barSp': 'Gap in metres between vertical bars in the cores.',
  'floorFrame.L': 'Floor length in metres.', 'floorFrame.W': 'Floor width in metres.', 'floorFrame.floor': 'Floor sheeting or boards laid on the joists.', 'floorFrame.edgeJoist': 'Tick to count extra boundary joists along both sides.',
  'walls.name': 'Wall name (for example the room or side it forms).', 'walls.type': 'External walls get cladding; internal walls do not.', 'walls.length': 'Wall length in metres.', 'walls.H': 'Wall height in metres. 0 uses the default height.',
  'walls.lining': 'Sheet used to line the wall. Default follows the Wall lining setting.', 'walls.cladding': 'Outside cladding for this wall. Default follows the cladding setting.',
  'walls.rakedLm': 'Extra stud length in metres for raked or gable-end walls.', 'walls.studSize': 'Stud and plate timber size.', 'walls.nogRows': 'Rows of noggins between studs.', 'walls.topPlates': 'Number of top plates (1 or 2).',
  'walls.lineExtInside': 'Tick to line the inside face of external walls.', 'walls.lineIntBoth': 'Tick to line both faces of internal walls.', 'walls.coverStrips': 'Tick to count cover strips over the sheet joints.',
  'walls.cladCover': 'Cover width in metres of one board once overlapped.', 'walls.gableClad': 'Extra cladding area in m², such as gable ends.', 'walls.skirting': 'Tick to count skirting round the rooms.', 'walls.cornice': 'Tick to count cornice or quad round the ceilings.',
  'openings.type': 'Door or window.', 'openings.label': 'Mark from the plan (D1, W2…) so you can tie it back to the drawings.', 'openings.w': 'Opening width in metres.', 'openings.h': 'Opening height in metres.', 'openings.n': 'How many of this size.',
  'openings.loc': 'External openings are in an outside wall; internal ones are between rooms.', 'openings.style': 'Door style or window type.', 'openings.frame': 'What the frame is made of.', 'openings.fly': 'Flyscreen for this one. Default follows the Flyscreen option.',
  'openings.glass': 'Glass type.', 'openings.frameSize': 'Frame timber size.', 'openings.archSize': 'Architrave size.', 'openings.hinges': 'Pairs of hinges per door.', 'openings.flyscreen': 'Tick to count a flyscreen on windows.',
  'openings.bars': 'Tick to count security bars on windows.', 'openings.barSp': 'Gap in metres between security bars.', 'openings.stops': 'Tick to count door stops.', 'openings.sill': 'Tick to count sill and head flashing on outside windows.',
  'roof.type': 'Roof shape. It decides the rafters, ridge and flashings counted.', 'roof.L': 'Length along the ridge in metres.', 'roof.W': 'Span from wall to wall in metres.', 'roof.pitch': 'Roof slope in degrees.', 'roof.eaves': 'Overhang past the wall in metres.',
  'roof.gableOH': 'Overhang at the gable ends in metres.', 'roof.gablet': 'Depth of the small gable at the top of a Dutch gable, in metres.', 'roof.framing': 'Trusses, rafters, or beams and rafters.', 'roof.spacing': 'Centre-to-centre gap in metres between trusses or rafters.',
  'roof.rafter': 'Rafter or truss chord size.', 'roof.web': 'Truss web timber size.', 'roof.purlinSp': 'Gap in metres between purlins.', 'roof.purlin': 'Purlin size.', 'roof.sheet': 'Roof sheeting profile.', 'roof.cover': 'Covering width in metres of one sheet.',
  'roof.fascia': 'Fascia and barge board size.', 'roof.gutter': 'Tick to count gutters along the eaves.', 'roof.dp': 'Number of downpipes.', 'roof.dpLen': 'Length of each downpipe in metres.', 'roof.sisal': 'Tick to count sisalation under the sheets.',
  'roof.chicken': 'Tick to count chicken wire under the sisalation.', 'roof.strap': 'Tick to count strap bracing.', 'roof.attached': 'Tick if the high side meets a wall, so apron flashing is counted.', 'roof.valley': 'Extra valley length in metres that you type in.',
  'roof.gutterParts': 'Tick to count stop ends, corners, joiners and outlets.', 'roof.dpParts': 'Tick to count downpipe bends and clips.', 'roof.ceiling': 'Ceiling type under this roof.', 'roof.ceilSheet': 'Ceiling lining sheet.', 'roof.batten': 'Ceiling batten size.', 'roof.soffit': 'Tick to line the underside of the eaves.',
  'stairs.rise': 'Total height in metres from ground to floor.', 'stairs.W': 'Stair width in metres.', 'stairs.landL': 'Landing length in metres, in the walking direction.', 'stairs.landW': 'Landing width in metres. 0 uses the stair width.',
  'stairs.maxRiser': 'Tallest riser allowed in metres; the number of steps is worked out from it.', 'stairs.going': 'Tread depth in metres.', 'stairs.closed': 'Tick for closed risers (no gaps between treads).', 'stairs.rails': 'Handrail sides: 0, 1 or 2.',
  'stairs.stringer': 'Stringer timber size.', 'stairs.tread': 'Tread timber size.', 'stairs.rail': 'Handrail size.', 'stairs.treadFinish': 'Finish on concrete treads.',
  'deck.L': 'Deck length in metres.', 'deck.W': 'Deck width in metres.', 'deck.board': 'Decking board size.', 'deck.boardCover': 'Width in metres one board covers, including the gap.', 'deck.posts': 'Number of roof posts.', 'deck.postH': 'Post height in metres.',
  'deck.postSize': 'Post size.', 'deck.balLen': 'Length of balustrade in metres.', 'deck.balType': 'Balustrade type.',
  'rooms.name': 'Room name.', 'rooms.L': 'Room length in metres.', 'rooms.W': 'Room width in metres.', 'rooms.H': 'Ceiling height in metres.', 'rooms.floor': 'Floor finish.', 'rooms.tileH': 'Height in metres that wall tiles go up.', 'rooms.ceiling': 'Ceiling lining. From roof takes it from the roof section.',
  'cabinets.L': 'Length of one run in metres.', 'cabinets.n': 'How many runs of this size.', 'cabinets.H': 'Height in metres. 0 uses the normal height for the unit.', 'cabinets.D': 'Depth in metres. 0 uses the normal depth.',
  'cabinets.doors': 'Doors per run. 0 works it out from the length.', 'cabinets.drawers': 'Drawers per run.', 'cabinets.shelves': 'Shelves per run. 0 works it out.', 'cabinets.board': 'Board used for the carcass.', 'cabinets.doorFin': 'Finish of the doors and drawer fronts.',
  'cabinets.bench': 'Benchtop material.', 'cabinets.sinkCut': 'Number of sink or basin cut-outs.', 'cabinets.tapHoles': 'Number of tap holes.', 'cabinets.handles': 'Handles, knobs, or none.', 'cabinets.back': 'Tick to count a hardboard back panel.',
  'cabinets.kick': 'Tick to count a kickboard.', 'cabinets.rail': 'Tick to count a hanging rail.', 'cabinets.mirror': 'Tick to count a mirror over the vanity.', 'cabinets.sheetL': 'Board sheet length in metres, for working out how many sheets.', 'cabinets.sheetW': 'Board sheet width in metres.', 'cabinets.hingesPerDoor': 'Hinges per door.',
  'plumbing.type': 'Which fixture this is.', 'plumbing.n': 'How many of this fixture.', 'plumbing.bowls': 'Number of bowls.', 'plumbing.taps': 'Tap arrangement.', 'plumbing.mount': 'Taps on the deck or on the wall.', 'plumbing.trap': 'Trap type.',
  'plumbing.waste': 'Waste pipe size. Auto picks by fixture.', 'plumbing.hot': 'Hot water supply to it. Auto picks by fixture.', 'plumbing.coldM': 'Cold-water pipe run to each, in metres.', 'plumbing.hotM': 'Hot-water pipe run to each, in metres.', 'plumbing.wasteM': 'Waste pipe run from each to the main drain, in metres.',
  'plumbing.mainLm': 'Water main from tank or meter to the house, in metres.', 'plumbing.drainMain': 'Main drain from the house to the septic tank or sewer, in metres.', 'plumbing.vents': 'Number of vent stacks.', 'plumbing.tank': 'Number of water tanks.', 'plumbing.tankL': 'Size of each tank in litres.',
  'plumbing.tankStand': 'Tick to count a tank stand or base.', 'plumbing.pump': 'Tick to count a pressure pump.', 'plumbing.waterPipe': 'Cold water pipe size.', 'plumbing.hotPipe': 'Hot water pipe size.', 'plumbing.septic': 'Simple count of septic tanks. For detail add a Septic element.',
  'septic.tankType': 'What the tank is made of.', 'septic.n': 'Number of tanks.', 'septic.cap': 'Tank capacity in litres.', 'septic.tL': 'Tank length in metres, inside (also sets the hole).', 'septic.tW': 'Tank width in metres.', 'septic.tD': 'Tank depth in metres.',
  'septic.wall': 'Wall thickness in metres (cast or block tanks).', 'septic.bed': 'Depth of sand bed under the tank in metres.', 'septic.baffle': 'Tick for a baffle wall making two chambers.', 'septic.covers': 'Number of access covers.',
  'septic.inletLm': 'Pipe from the house to the tank, in metres.', 'septic.outletLm': 'Pipe from the tank to the disposal, in metres.', 'septic.trL': 'Trench length in metres.', 'septic.trW': 'Trench width in metres.', 'septic.trD': 'Trench depth in metres.',
  'septic.pitDia': 'Soakaway pit diameter in metres.', 'septic.pitD': 'Soakaway pit depth in metres.', 'septic.vent': 'Tick to count a vent pipe.',
  'electrical.type': 'Which fitting this is.', 'electrical.autoSwitch': 'Tick to add one switch per two lights when you have not listed any.', 'electrical.mains': 'Mains cable from the meter in metres.', 'electrical.solar': 'Tick to count a solar system.',
  'painting.int': 'Tick to paint the inside walls.', 'painting.ceil': 'Tick to paint the ceilings.', 'painting.ext': 'Tick to paint the outside walls.', 'painting.trim': 'Tick to paint trims, frames and doors in gloss.', 'painting.coats': 'Number of finish coats.',
  'painting.extraInt': 'Extra inside area in m² not measured elsewhere.', 'painting.extraExt': 'Extra outside area in m² not measured elsewhere.',
  'fence.L': 'Fence length in metres.', 'fence.H': 'Fence height in metres.', 'fence.sp': 'Gap in metres between posts.', 'fence.post': 'Post size.', 'fence.roll': 'Length of one roll of mesh, in metres.', 'fence.gates': 'Number of gates.',
  'path.L': 'Path length in metres.', 'path.W': 'Path width in metres.', 'path.mesh': 'Tick to count reinforcing mesh.',
  'manual.size': 'Size or specification, if it matters.', 'manual.trade': 'Which trade heading this line goes under.', 'manual.t': 'Times: how many of the same measurement.', 'manual.d1': 'First dimension (e.g. length).',
  'manual.d2': 'Second dimension (e.g. width). Leave 0 if not used.', 'manual.d3': 'Third dimension (e.g. depth). Leave 0 if not used.', 'manual.ddt': 'Tick to deduct this line instead of adding it.', 'manual.per': 'How much one stock unit covers; the order is rounded up to whole units.', 'manual.orderUnit': 'What you order it in (e.g. sheet, length, box).',
};

export const tipFor = (kindId: string, f: { k: string; hint?: string }): string | undefined => K[`${kindId}.${f.k}`] || G[f.k] || f.hint;

/** Fill `tip` on every field and row column (never replaces a tip that is already set). */
export function applyTips(kinds: Kind[]) {
  const one = (id: string, f: AnyField) => { if (!(f as Field).tip) (f as Field).tip = tipFor(id, f); };
  for (const k of kinds) for (const f of k.fields) {
    one(k.id, f);
    if (f.t === 'rows') for (const c of f.cols) one(k.id, c);
  }
}
