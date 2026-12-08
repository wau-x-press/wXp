/**
 * v6.1 service kinds: Electrical per fitting (note 30), Plumbing per fixture with measured cold, hot and
 * waste runs and vents (note 31), and Septic / wastewater (note 32).
 * Keys of items that already existed stay the same, so BOQ rows linked before v6.1 keep their link.
 */
import { TOLine } from './model';
import { Ctx, Kind, ceilN, concrete, dim, each, line, num, r3, rebar, slug, MIX_FIELD } from './lib';

/* ================================================================ electrical */
type Circ = 'L' | 'P' | 'D' | 'X' | 'S';
/** Fitting types: [label, key, description, circuit]. L lighting, S switch, P power, D dedicated circuit, X data / TV. */
const ELEC: [string, string, string, Circ][] = [
  ['Downlight LED', 'ele.light.downlight', 'Downlight LED', 'L'],
  ['Batten / oyster LED', 'ele.light', 'Light fitting (LED)', 'L'],
  ['Pendant light', 'ele.light.pendant', 'Pendant light', 'L'],
  ['Fluorescent / LED tube', 'ele.light.tube', 'Fluorescent / LED tube fitting', 'L'],
  ['Wall light', 'ele.light.wall', 'Wall light', 'L'],
  ['Spot light', 'ele.light.spot', 'Spot light', 'L'],
  ['Flood light', 'ele.flood', 'Flood light (outside)', 'L'],
  ['Flood light + sensor', 'ele.flood.sensor', 'Flood light with motion sensor (outside)', 'L'],
  ['External light', 'ele.ext', 'External light', 'L'],
  ['Ceiling fan', 'ele.fan', 'Ceiling fan', 'L'],
  ['Exhaust fan', 'ele.exhaust', 'Exhaust fan', 'L'],
  ['Smoke alarm', 'ele.smoke', 'Smoke alarm', 'L'],
  ['Light switch 1-gang', 'ele.switch', 'Light switch', 'S'],
  ['Light switch 2-gang', 'ele.switch2', 'Light switch 2-gang', 'S'],
  ['Light switch 3-gang', 'ele.switch3', 'Light switch 3-gang', 'S'],
  ['Double power point', 'ele.gpo2', 'Double power point', 'P'],
  ['Single power point', 'ele.gpo1', 'Single power point', 'P'],
  ['Weatherproof power point', 'ele.gpowp', 'Weatherproof power point (outside)', 'P'],
  ['Stove / oven circuit', 'ele.stove', 'Stove / oven outlet & isolator', 'D'],
  ['Hot water circuit', 'ele.hwsc', 'Hot water unit isolator', 'D'],
  ['Air-con point', 'ele.ac', 'Air-conditioner isolator', 'D'],
  ['TV / data point', 'ele.data', 'TV / data outlet', 'X'],
];
const NO_SWITCH = ['ele.smoke', 'ele.ext', 'ele.flood.sensor'];
const elecType = (t: string) => ELEC.find(e => e[0] === t) || ELEC[1];

export const electrical: Kind = {
  id: 'electrical', trade: 'electrical', label: 'Electrical', blurb: 'Every fitting by room and type (downlights, pendants, battens, wall, spot and flood lights, fans, switches, power points), cable runs, conduit and switchboard',
  fields: [
    { k: 'rows', l: 'Fittings', t: 'rows', hint: 'One row per fitting type in a room. Run = measured cable to that point; 0 uses the allowance per point from Settings.', cols: [
      { k: 'room', l: 'Room / area', t: 'text', def: '' },
      { k: 'type', l: 'Fitting', t: 'sel', def: 'Downlight LED', opts: ELEC.map(e => e[0]) },
      { k: 'n', l: 'No.', def: 1 },
      { k: 'run', l: 'Cable run each (m)', def: 0, more: true, hint: '0 = allowance per point (Settings)' },
    ], def: [
      { room: 'Living', type: 'Downlight LED', n: 4, run: 0 }, { room: 'Bedrooms', type: 'Batten / oyster LED', n: 3, run: 0 },
      { room: 'All rooms', type: 'Double power point', n: 6, run: 0 }, { room: 'Outside', type: 'Flood light + sensor', n: 1, run: 0 }, { room: 'Hall', type: 'Smoke alarm', n: 1, run: 0 },
    ] },
    { k: 'autoSwitch', l: 'Add switches automatically (1 per 2 lights) when none are listed', t: 'bool', def: true },
    { k: 'mains', l: 'Mains cable to meter', u: 'm', def: 15 }, { k: 'solar', l: 'Solar system', t: 'bool', def: false },
  ],
  upgrade: (p) => {
    if (Array.isArray(p.rows)) return p;
    // Before v6.1: one number per kind of point.
    const map: [string, string][] = [['lights', 'Batten / oyster LED'], ['ptsD', 'Double power point'], ['ptsS', 'Single power point'], ['fans', 'Ceiling fan'], ['ext', 'External light'], ['smoke', 'Smoke alarm'], ['switches', 'Light switch 1-gang']];
    const rows = map.filter(([k]) => num(p[k]) > 0).map(([k, type]) => ({ room: '', type, n: num(p[k]), run: 0 }));
    const { lights, ptsD, ptsS, fans, ext, smoke, switches, ...rest } = p; // eslint-disable-line @typescript-eslint/no-unused-vars
    return { ...rest, rows, autoSwitch: true };
  },
  compute: (p, ctx) => {
    const c = ctx.c, out: TOLine[] = [];
    const rows = ((p.rows || []) as any[]).map(r => ({ ...r, n: Math.max(0, Math.round(num(r.n))), run: num(r.run), t: elecType(r.type) })).filter(r => r.n > 0);
    const byKey = new Map<string, typeof rows>();
    for (const r of rows) byKey.set(r.t[1], [...(byKey.get(r.t[1]) || []), r]);
    const lightN = rows.filter(r => r.t[3] === 'L').reduce((s, r) => s + r.n, 0);
    const swN = rows.filter(r => r.t[3] === 'S').reduce((s, r) => s + r.n, 0);
    // Auto switches: 1 per 2 switched fittings (smoke alarms, outside lights and sensor lights have none)
    const switched = rows.filter(r => r.t[3] === 'L' && !NO_SWITCH.includes(r.t[1])).reduce((s, r) => s + r.n, 0);
    const autoSw = !swN && p.autoSwitch !== false ? Math.ceil(switched / 2) : 0;
    for (const [key, rs] of byKey) {
      out.push(line(key, 'electrical', rs[0].t[2], 'no', rs.map(r => dim(r.n, [1], r.room || rs[0].t[0])), { noWaste: true }));
    }
    if (autoSw) out.push(each('ele.switch', 'electrical', 'Light switch', autoSw, `${switched} switched lights & fans ÷ 2`));
    // Cable: measured run per point, else the allowance per point
    const cable = (circ: Circ[], extra = 0) => {
      const d = rows.filter(r => circ.includes(r.t[3])).map(r => dim(r.n, [r.run > 0 ? r.run : c.cablePerPoint], `${r.room ? `${r.room}: ` : ''}${r.t[0]}${r.run > 0 ? ' (measured)' : ' (allowance)'}`));
      if (extra) d.push(dim(extra, [c.cablePerPoint], 'switches added automatically (allowance)'));
      return d;
    };
    const lc = cable(['L', 'S'], autoSw), pc = cable(['P']), dc = cable(['D']), xc = cable(['X']);
    if (lc.length) out.push(line('ele.cable15', 'electrical', 'TPS cable 1.5 mm² (lighting)', 'm', lc, { size: `${c.cableRollM} m roll`, per: c.cableRollM, orderUnit: 'rolls' }));
    if (pc.length) out.push(line('ele.cable25', 'electrical', 'TPS cable 2.5 mm² (power)', 'm', pc, { size: `${c.cableRollM} m roll`, per: c.cableRollM, orderUnit: 'rolls' }));
    if (dc.length) out.push(line('ele.cable6', 'electrical', 'TPS cable 6 mm² (stove, hot water, air-con)', 'm', dc, { per: 1, orderUnit: 'm' }));
    if (xc.length) out.push(line('ele.cabledata', 'electrical', 'TV / data cable', 'm', xc, { per: 1, orderUnit: 'm' }));
    const L = lightN + swN + autoSw, P = rows.filter(r => r.t[3] === 'P').reduce((s, r) => s + r.n, 0), D = rows.filter(r => r.t[3] === 'D').reduce((s, r) => s + r.n, 0), X = rows.filter(r => r.t[3] === 'X').reduce((s, r) => s + r.n, 0);
    if (L + P + D + X) {
      out.push(line('ele.conduit', 'electrical', 'Conduit 20 mm', 'm', [dim(L + P + D + X, [c.conduitPerPoint], 'all points')], { size: `20 mm × ${c.conduitLen} m`, per: c.conduitLen, orderUnit: 'lengths' }));
      const boxes = P + swN + autoSw + D + X;
      if (boxes) out.push(each('ele.box', 'electrical', 'Flush boxes / mounting blocks', boxes, 'power, switches, isolators, data'));
      const lcN = Math.ceil(L / 10), pcN = Math.ceil(P / 8);
      out.push(each('ele.db', 'electrical', 'Switchboard with main switch & RCD', 1, 'one board'));
      out.push(each('ele.mcb', 'electrical', 'Circuit breakers', lcN + pcN + D, `${lcN} lighting + ${pcN} power + ${D} dedicated circuits`));
      out.push(each('ele.earth', 'electrical', 'Earth stake & earth cable', 1, 'one'));
    }
    if (num(p.mains) > 0) out.push(line('ele.mains', 'electrical', 'Mains cable 16 mm²', 'm', [dim(1, [num(p.mains)], 'to meter')], { per: 1, orderUnit: 'm' }));
    if (p.solar) out.push(each('ele.solar', 'electrical', 'Solar system (panels, inverter, batteries)', 1, 'one system', undefined, 'item'));
    return out;
  },
};

/* ================================================================= plumbing */
/** Fixture types: [label, unit key, description, default waste mm, has hot water, outlets]. */
const FIX: [string, string, string, number, boolean][] = [
  ['WC suite', 'plb.wc', 'WC suite (pan, cistern, seat)', 100, false],
  ['Hand basin', 'plb.basin', 'Hand basin', 40, true],
  ['Kitchen sink', 'plb.sink', 'Kitchen sink', 50, true],
  ['Laundry tub', 'plb.laundry', 'Laundry tub', 50, true],
  ['Shower', 'plb.shower', 'Shower set (rose & mixer)', 50, true],
  ['Bath', 'plb.bath', 'Bath', 50, true],
  ['Washing machine point', 'plb.wm', 'Washing machine taps & standpipe', 50, true],
  ['Dishwasher point', 'plb.dw', 'Dishwasher valve & waste connection', 40, false],
  ['Garden tap', 'plb.tap.garden', 'Garden tap (hose cock)', 0, false],
  ['Floor waste', 'plb.floorwaste', 'Floor waste & grate', 50, false],
  ['Hot water unit', 'plb.hws', 'Hot water unit', 0, false],
  ['Other fixture (unit only)', 'plb.other', 'Other fixture', 0, false],
];
const fixType = (t: string) => FIX.find(f => f[0] === t) || FIX[FIX.length - 1];
const TAPPED = ['Hand basin', 'Kitchen sink', 'Laundry tub', 'Bath'];

export const plumbing: Kind = {
  id: 'plumbing', trade: 'plumbing', label: 'Plumbing (water, waste & vents)', blurb: 'Every fixture its own row (bowls, taps, mounting, trap, waste size), measured cold, hot and waste runs down to the main drain, vents, fittings, clips and tanks',
  fields: [
    { k: 'rows', l: 'Fixtures', t: 'rows', hint: 'One row per fixture type in a room. Runs are per fixture; 0 uses the allowance from Settings. Hot runs come from the hot water unit; its own cold run is the "HWS in" pipe.', cols: [
      { k: 'room', l: 'Room', t: 'text', def: '' },
      { k: 'type', l: 'Fixture', t: 'sel', def: 'Hand basin', opts: FIX.map(f => f[0]) },
      { k: 'n', l: 'No.', def: 1 },
      { k: 'name', l: 'Describe it', t: 'text', def: '', when: r => r.type === 'Other fixture (unit only)' },
      { k: 'bowls', l: 'Bowls', t: 'sel', def: '1', opts: ['1', '2'], more: true, when: r => r.type === 'Kitchen sink' || r.type === 'Laundry tub' },
      { k: 'taps', l: 'Taps', t: 'sel', def: 'Mixer', opts: ['Mixer', 'Separate hot & cold', 'Cold only'], more: true, when: r => TAPPED.includes(r.type) },
      { k: 'mount', l: 'Tap mounting', t: 'sel', def: 'Deck', opts: ['Deck', 'Wall'], more: true, when: r => TAPPED.includes(r.type) },
      { k: 'trap', l: 'Trap', t: 'sel', def: 'P-trap', opts: ['P-trap', 'S-trap', 'Bottle trap'], more: true, when: r => fixType(r.type)[3] > 0 && r.type !== 'WC suite' },
      { k: 'waste', l: 'Waste size', t: 'sel', def: 'Auto', opts: ['Auto', '40 mm', '50 mm', '100 mm'], more: true, when: r => fixType(r.type)[3] > 0 },
      { k: 'hot', l: 'Hot water', t: 'sel', def: 'Auto', opts: ['Auto', 'Yes', 'No'], more: true, when: r => fixType(r.type)[4] },
      { k: 'coldM', l: 'Cold run each (m)', def: 0, more: true, when: r => r.type !== 'Floor waste' && r.type !== 'Other fixture (unit only)' },
      { k: 'hotM', l: 'Hot run each (m)', def: 0, more: true, when: r => fixType(r.type)[4] },
      { k: 'wasteM', l: 'Waste run each to main drain (m)', def: 0, more: true, when: r => fixType(r.type)[3] > 0 },
    ], def: [
      { room: 'Bathroom', type: 'WC suite', n: 1 }, { room: 'Bathroom', type: 'Hand basin', n: 1 }, { room: 'Bathroom', type: 'Shower', n: 1 },
      { room: 'Kitchen', type: 'Kitchen sink', n: 1 }, { room: 'Outside', type: 'Garden tap', n: 1 },
    ] },
    { k: 'hwsHot', l: 'Hot water to fixtures', t: 'bool', def: true, hint: 'Off = cold water only (no hot pipes), even where a fixture says Auto' },
    { k: 'mainLm', l: 'Water main (tank / meter to the house)', u: 'm', def: 10 },
    { k: 'drainMain', l: 'Main drain run (house to septic / sewer)', u: 'm', def: 10 },
    { k: 'vents', l: 'Vent stacks', def: 1 },
    { k: 'tank', l: 'Water tanks', def: 1 }, { k: 'tankL', l: 'Tank size', u: 'L', def: 9000 }, { k: 'tankStand', l: 'Tank stand / base', t: 'bool', def: true },
    { k: 'pump', l: 'Pressure pump', t: 'bool', def: false },
    { k: 'waterPipe', l: 'Cold water pipe', t: 'text', def: '20 mm PVC pressure' }, { k: 'hotPipe', l: 'Hot water pipe', t: 'text', def: '15 mm PEX / copper' },
    { k: 'septic', l: 'Septic tanks (simple count; or add a Septic element)', def: 0 },
  ],
  upgrade: (p) => {
    if (Array.isArray(p.rows)) return p;
    const map: [string, string][] = [['wc', 'WC suite'], ['basin', 'Hand basin'], ['sink', 'Kitchen sink'], ['shower', 'Shower'], ['laundry', 'Laundry tub'], ['gardenTap', 'Garden tap'], ['hws', 'Hot water unit']];
    const rows = map.filter(([k]) => num(p[k]) > 0).map(([k, type]) => ({ room: '', type, n: num(p[k]) }));
    const measured = num(p.waterLm) > 0;
    const { wc, basin, sink, shower, laundry, gardenTap, hws, waterLm, ...rest } = p; // eslint-disable-line @typescript-eslint/no-unused-vars
    // Old plumbing had no hot pipes, vents or water main: keep the old quantities unless changed.
    return { ...rest, rows, hwsHot: false, vents: 0, mainLm: measured ? num(waterLm) : 0, measuredMain: measured, tankStand: false };
  },
  compute: (p, ctx) => {
    const c = ctx.c, out: TOLine[] = [];
    const rows = ((p.rows || []) as any[]).map(r => ({ ...r, n: Math.max(0, Math.round(num(r.n))), f: fixType(r.type) })).filter(r => r.n > 0);
    // Old plumbing elements with a measured water run: the measured run replaces the per-fixture allowance.
    const allowCold = !p.measuredMain;
    const nm = (r: any) => `${r.room ? `${r.room}: ` : ''}${r.type === 'Other fixture (unit only)' && r.name ? r.name : r.type}`;
    const hotOn = (r: any) => p.hwsHot !== false && r.f[4] && (r.hot === 'Yes' || (r.hot !== 'No' && (!r.taps || r.taps !== 'Cold only')));
    const wasteMm = (r: any) => r.waste && r.waste !== 'Auto' ? parseInt(r.waste) : r.f[3];
    // Fixtures
    for (const r of rows) {
      let key = r.f[1], desc = r.f[2];
      if ((r.type === 'Kitchen sink' || r.type === 'Laundry tub') && r.bowls === '2') { key += '.2bowl'; desc += ' (double bowl)'; }
      if (r.type === 'Other fixture (unit only)') { key = `plb.other.${slug(r.name || 'fixture')}`; desc = r.name || 'Other fixture'; }
      out.push(line(key, 'plumbing', desc, 'no', [dim(r.n, [1], nm(r))], { noWaste: true }));
    }
    // Taps per fixture, as chosen
    const tapLines = new Map<string, { desc: string; dims: ReturnType<typeof dim>[] }>();
    const addTap = (key: string, desc: string, q: number, note: string) => { const t = tapLines.get(key) || { desc, dims: [] }; t.dims.push(dim(q, [1], note)); tapLines.set(key, t); };
    for (const r of rows.filter(r => TAPPED.includes(r.type))) {
      const mount = (r.mount || 'Deck').toLowerCase(), taps = r.taps || 'Mixer';
      if (taps === 'Mixer') addTap(`plb.tap.mixer.${mount}`, `Mixer tap (${mount} mounted)`, r.n, nm(r));
      else if (taps === 'Separate hot & cold') addTap(`plb.tap.pillar.${mount}`, `Tap, hot or cold (${mount} mounted)`, r.n * 2, `${nm(r)}: hot + cold`);
      else addTap(`plb.tap.cold.${mount}`, `Cold tap (${mount} mounted)`, r.n, nm(r));
    }
    for (const [key, t] of tapLines) out.push(line(key, 'plumbing', t.desc, 'no', t.dims, { noWaste: true }));
    // Wastes: outlet + trap per bowl / fixture
    const wasteRows = rows.filter(r => wasteMm(r) > 0 && r.type !== 'WC suite');
    for (const r of wasteRows) {
      const bowls = r.bowls === '2' ? 2 : 1, trap = r.type === 'Shower' || r.type === 'Floor waste' || r.type === 'Bath' ? 'P-trap' : (r.trap || 'P-trap');
      out.push(line(`plb.trap.${slug(trap)}.${wasteMm(r)}`, 'plumbing', `${trap} ${wasteMm(r)} mm`, 'no', [dim(r.n * bowls, [1], nm(r))], { noWaste: true }));
      if (r.type !== 'Washing machine point' && r.type !== 'Dishwasher point') out.push(line('plb.wasteoutlet', 'plumbing', 'Waste outlet / plug & chain', 'no', [dim(r.n * bowls, [1], nm(r))], { noWaste: true }));
    }
    const wcs = rows.filter(r => r.type === 'WC suite').reduce((s, r) => s + r.n, 0);
    if (wcs) out.push(each('plb.wcconn', 'plumbing', 'WC pan connector & flexible hose', wcs, 'per WC'));
    // Connections: one cold (and one hot) outlet per fixture → isolating valve + flexible hose
    const coldRows = rows.filter(r => r.type !== 'Floor waste' && r.type !== 'Other fixture (unit only)');
    const coldOut = coldRows.reduce((s, r) => s + r.n, 0), hotOut = rows.filter(hotOn).reduce((s, r) => s + r.n, 0);
    if (coldOut + hotOut) out.push(each('plb.isovalve', 'plumbing', 'Isolating valve (mini stop)', coldOut + hotOut, `${coldOut} cold + ${hotOut} hot connections`));
    // Cold water: measured runs per fixture, else the allowance; the water main on top
    const coldD = coldRows.map(r => dim(r.n, [num(r.coldM) > 0 ? num(r.coldM) : allowCold ? c.waterPipePerFixture : 0], `${nm(r)}${num(r.coldM) > 0 ? '' : ' (allowance)'}${r.type === 'Hot water unit' ? ' — HWS in' : ''}`)).filter(d => d.q > 0);
    if (num(p.mainLm) > 0) coldD.push(dim(1, [num(p.mainLm)], p.measuredMain ? 'measured run' : 'water main'));
    const pipeLines = (key: string, desc: string, size: string, d: ReturnType<typeof dim>[], conns: number, fitKey: string, fitSize: string) => {
      if (!d.length) return;
      const pl = line(key, 'plumbing', desc, 'm', d, { size: `${size} × ${c.waterPipeLen} m`, per: c.waterPipeLen, orderUnit: 'lengths' });
      out.push(pl);
      // Fittings counted from the runs: 2 elbows + 1 tee per connection, a joiner per stock length, clips along the run
      out.push(each(`plb.fit.elbow.${fitKey}`, 'plumbing', `Elbow ${fitSize}`, conns * 2, `${conns} connections × 2`));
      out.push(each(`plb.fit.tee.${fitKey}`, 'plumbing', `Tee ${fitSize}`, conns, `${conns} connections`));
      const joiners = Math.max(0, ceilN(pl.net / c.waterPipeLen) - 1);
      if (joiners) out.push(each(`plb.fit.coupling.${fitKey}`, 'plumbing', `Coupling / joiner ${fitSize}`, joiners, `${r3(pl.net)} m in ${c.waterPipeLen} m lengths`));
      out.push(each(`plb.clip.${fitKey}`, 'plumbing', `Pipe clips / saddles ${fitSize}`, ceilN(pl.net / c.clipSpacing), `${r3(pl.net)} m @ ${c.clipSpacing} m`));
    };
    pipeLines('plb.waterpipe', 'Water supply pipe (cold)', p.waterPipe || '20 mm PVC pressure', coldD, coldOut, 'cold', '20 mm');
    const hotD = rows.filter(hotOn).map(r => dim(r.n, [num(r.hotM) > 0 ? num(r.hotM) : c.hotPipePerFixture], `${nm(r)}${num(r.hotM) > 0 ? '' : ' (allowance)'} — from HWS`));
    pipeLines('plb.hotpipe', 'Hot water pipe (insulated)', p.hotPipe || '15 mm PEX / copper', hotD, hotOut, 'hot', '15 mm');
    if (hotD.length) out.push(line('plb.lagging', 'plumbing', 'Pipe insulation (lagging) for hot pipes', 'm', hotD.map(d => ({ ...d })), { size: '2 m length', per: 2, orderUnit: 'lengths' }));
    // Waste (DWV): each fixture's waste run down to the main drain, sized per fixture
    for (const size of [40, 50, 100]) {
      const rs = rows.filter(r => wasteMm(r) === size);
      const d = rs.map(r => dim(r.n, [num(r.wasteM) > 0 ? num(r.wasteM) : c.drainPipePerFixture], `${nm(r)}${num(r.wasteM) > 0 ? '' : ' (allowance)'}`));
      if (size === 100 && num(p.drainMain) > 0) d.push(dim(1, [num(p.drainMain)], 'main drain run'));
      if (!d.length) continue;
      const key = size === 100 ? 'plb.dwv100' : size === 50 ? 'plb.dwv50' : 'plb.dwv40';
      out.push(line(key, 'plumbing', `DWV ${size === 100 ? 'drain' : 'waste'} pipe ${size} mm`, 'm', d, { size: `${size} mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
      const fx = rs.reduce((s, r) => s + r.n * (r.bowls === '2' ? 2 : 1), 0);
      if (fx) {
        out.push(each(`plb.dwvbend.${size}`, 'plumbing', `DWV bend ${size} mm`, fx * 2, `${fx} fixtures × 2`));
        out.push(each(`plb.dwvjunction.${size}`, 'plumbing', `DWV junction ${size} mm`, fx, `${fx} fixtures, one junction into the drain each`));
      }
    }
    const allWaste = rows.filter(r => wasteMm(r) > 0).reduce((s, r) => s + r.n, 0);
    if (allWaste || num(p.drainMain) > 0) out.push(each('plb.io', 'plumbing', 'Inspection openings / cleanouts', 2 + ceilN(num(p.drainMain) / 9), `2 + 1 per 9 m of main drain`));
    // Vents
    if (num(p.vents) > 0) {
      out.push(line('plb.vent', 'plumbing', 'Vent pipe 50 mm', 'm', [dim(num(p.vents), [c.ventHeight], `${num(p.vents)} vent stack(s)`)], { size: `50 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
      out.push(each('plb.ventcowl', 'plumbing', 'Vent cowl & roof flashing (dektite)', num(p.vents), 'per vent'));
    }
    // Tanks
    if (num(p.tank) > 0) {
      out.push(each('plb.tank', 'plumbing', 'Water tank', num(p.tank), 'tanks', `${num(p.tankL)} L`));
      if (p.tankStand) out.push(each('plb.tankstand', 'plumbing', 'Tank stand / base', num(p.tank), 'per tank'));
    }
    if (p.pump) out.push(each('plb.pump', 'plumbing', 'Pressure pump & controller', 1, 'one'));
    if (num(p.septic) > 0) out.push(each('plb.septic', 'plumbing', 'Septic tank', num(p.septic), 'simple count'));
    if (coldOut + allWaste) out.push(each('plb.glue', 'plumbing', 'PVC solvent cement & primer', Math.max(1, ceilN((coldOut + allWaste) * 9 / 40)), '≈ 40 joints per can', '500 mL'));
    return out;
  },
};

/* ==================================================================== septic */
export const septic: Kind = {
  id: 'septic', trade: 'drainage', label: 'Septic / wastewater', blurb: 'Septic tank (plastic, precast, cast-in-place concrete or blockwork) with pipes, covers, excavation and an absorption trench or soakaway',
  fields: [
    { k: 'tankType', l: 'Tank', t: 'sel', def: 'Poly (plastic) septic tank', opts: ['Poly (plastic) septic tank', 'Precast concrete tank', 'Concrete tank (cast on site)', 'Blockwork tank'] },
    { k: 'n', l: 'Number of tanks', def: 1 }, { k: 'cap', l: 'Capacity', u: 'L', def: 3000 },
    { k: 'tL', l: 'Tank length (inside / hole)', u: 'm', def: 2.4 }, { k: 'tW', l: 'Tank width (inside / hole)', u: 'm', def: 1.2 }, { k: 'tD', l: 'Tank depth', u: 'm', def: 1.5 },
    { k: 'wall', l: 'Wall thickness', u: 'm', def: 0.15, when: p => /cast|Block/.test(p.tankType) },
    { k: 'bed', l: 'Sand bed under tank', u: 'm', def: 0.1, when: p => !/cast|Block/.test(p.tankType) },
    { k: 'baffle', l: 'Baffle wall (two chambers)', t: 'bool', def: true, when: p => /cast|Block/.test(p.tankType) },
    { k: 'covers', l: 'Access covers / lids', def: 2 },
    { k: 'inletLm', l: 'Inlet pipe (house to tank)', u: 'm', def: 6 }, { k: 'outletLm', l: 'Outlet pipe (tank to disposal)', u: 'm', def: 4 },
    { k: 'disposal', l: 'Disposal', t: 'sel', def: 'Absorption trench', opts: ['Absorption trench', 'Soakaway pit', 'None'] },
    { k: 'trL', l: 'Trench length', u: 'm', def: 12, when: p => p.disposal === 'Absorption trench' }, { k: 'trW', l: 'Trench width', u: 'm', def: 0.6, when: p => p.disposal === 'Absorption trench' }, { k: 'trD', l: 'Trench depth', u: 'm', def: 0.6, when: p => p.disposal === 'Absorption trench' },
    { k: 'pitDia', l: 'Soakaway diameter', u: 'm', def: 1.2, when: p => p.disposal === 'Soakaway pit' }, { k: 'pitD', l: 'Soakaway depth', u: 'm', def: 2, when: p => p.disposal === 'Soakaway pit' },
    { k: 'vent', l: 'Vent pipe', t: 'bool', def: true },
    MIX_FIELD('member'),
  ],
  compute: (p, ctx, el) => septicLines(p, ctx, el.name),
};

/** A hole for a tank: dig with working space all round, backfill the gap, cart away what the tank displaces. */
function pit(ctx: Ctx, n: number, L: number, W: number, D: number, label: string): TOLine[] {
  const ws = ctx.c.workingSpace, dig = dim(n, [r3(L + 2 * ws), r3(W + 2 * ws), D], `${label} + ${ws} m working space all round`), solid = n * L * W * D;
  return [
    line('exc.dig', 'excav', 'Excavate footings by hand / machine', 'm³', [dig]),
    line('exc.backfill', 'excav', 'Backfill and compact', 'm³', [dim(1, [r3(Math.max(0, dig.q - solid))], `${label}: dug ${dig.q} − tank ${r3(solid)}`)]),
    line('exc.cartaway', 'excav', 'Cart away surplus spoil', 'm³', [dim(1, [r3(solid), ctx.c.bulking], `${label} (bulked)`)]),
  ];
}

function septicLines(p: Record<string, any>, ctx: Ctx, name: string): TOLine[] {
  const c = ctx.c, out: TOLine[] = [], n = Math.max(0, Math.round(num(p.n, 1)));
  if (!n) return out;
  const type = String(p.tankType || ''), L = num(p.tL), W = num(p.tW), D = num(p.tD), built = /cast|Block/.test(type);
  const w = built ? num(p.wall, 0.15) : 0;
  const oL = L + 2 * w, oW = W + 2 * w, base = 0.15, lid = 0.1;
  const fp = { size: '17 mm formply', per: c.formplyM2, orderUnit: 'sheets' };
  if (!built) {
    const precast = type.startsWith('Precast');
    out.push(each(precast ? 'sep.tank.precast' : 'sep.tank.poly', 'drainage', precast ? 'Precast concrete septic tank' : 'Poly (plastic) septic tank', n, `${name}`, `${num(p.cap)} L`));
    const bed = num(p.bed, 0.1);
    out.push(...pit(ctx, n, L, W, D + bed, `${name} tank hole`));
    if (bed > 0) out.push(line('conc.sandbed', 'concrete', 'Sand bed under slab', 'm³', [dim(n, [L, W, bed], `${name}: under tank`)], { per: 0.5, bulk: true }));
  } else {
    const conc = (vol: number, label: string) => concrete(ctx, 'member', vol, `${name}: ${label}`, p.mix);
    out.push(...pit(ctx, n, oL, oW, D + base, `${name} tank hole`));
    // Base slab and lid (mesh + concrete; lid less the access openings)
    out.push(line('reo.mesh', 'concrete', 'Reinforcing mesh F62', 'm²', [dim(n * 2, [oL, oW], `${name}: base + lid`)], { size: 'sheet', per: c.meshSheetM2, orderUnit: 'sheets' }));
    out.push(line('form.septic', 'concrete', 'Formwork to septic tank', 'm²', [dim(n, [L, W], `${name}: lid soffit`), dim(n, [r3(2 * (oL + oW)), lid], `${name}: lid edges`), ...(type.startsWith('Concrete') ? [dim(n, [r3(2 * (L + W)), D], `${name}: inside wall faces`), dim(n, [r3(2 * (oL + oW)), D], `${name}: outside wall faces`)] : [])], fp));
    let vol = n * oL * oW * base + n * (oL * oW - num(p.covers, 2) * 0.36) * lid;
    let label = `base ${r3(oL)} × ${r3(oW)} × ${base} + lid × ${lid}`;
    const perim = 2 * (L + W) + 4 * w; // centre line of the walls
    if (type.startsWith('Concrete')) {
      vol += n * perim * D * w;
      label += ` + walls ${r3(perim)} × ${D} × ${w}`;
      if (p.baffle) { vol += n * W * D * w; label += ' + baffle'; }
      out.push(...rebar(ctx, n, D + 0.3, ceilN(perim / 0.3), 12, `${name}: vertical bars @ 300`));
      out.push(...rebar(ctx, n * ceilN(D / 0.3), perim, 1, 12, `${name}: horizontal bars @ 300`));
    } else {
      // Blockwork walls (and baffle) on the base slab, rendered inside
      const wallA = n * (perim * D + (p.baffle ? W * D : 0));
      out.push(line('mas.blocks', 'masonry', 'Concrete blocks', 'no', [dim(1, [r3(wallA), c.blocksPerM2], `${name}: walls${p.baffle ? ' + baffle' : ''}`)], { size: '200 series (390 × 190 × 190)', orderUnit: 'blocks' }));
      out.push(line('conc.cement', 'concrete', 'Cement', 'kg', [dim(1, [r3(wallA), c.mortarBagsPerM2, c.bagKg], `${name}: block mortar`)], { size: `${c.bagKg} kg bag`, per: c.bagKg, orderUnit: 'bags' }));
      out.push(line('conc.sand', 'concrete', 'Sand', 'm³', [dim(1, [r3(wallA), c.mortarSandM3PerM2], `${name}: block mortar`)], { per: 0.5, bulk: true }));
      out.push(...rebar(ctx, n * (ceilN(perim / 0.8) + 4), D, 1, 12, `${name}: core bars @ 800 + corners`));
      const renderA = n * (2 * (L + W) * D + L * W), rv = renderA * 0.015;
      out.push(line('sep.render', 'drainage', 'Cement render inside tank (waterproof, 15 mm)', 'm²', [dim(n, [r3(2 * (L + W)), D], `${name}: walls`), dim(n, [L, W], `${name}: floor`)], { noWaste: true }));
      out.push(line('conc.cement', 'concrete', 'Cement', 'kg', [dim(1, [r3(rv), 1.3, 0.2, c.cementDensity], `${name}: render 1:4, 15 mm`)], { size: `${c.bagKg} kg bag`, per: c.bagKg, orderUnit: 'bags' }));
      out.push(line('conc.sand', 'concrete', 'Sand', 'm³', [dim(1, [r3(rv), 1.3, 0.8], `${name}: render 1:4, 15 mm`)], { per: 0.5, bulk: true }));
    }
    out.push(...conc(vol, label));
    out.push(each('drn.tee100', 'drainage', 'PVC tee / baffle 100 mm (inlet & outlet)', n * 2, `${name}: in + out`));
  }
  if (num(p.covers) > 0) out.push(each('drn.cover', 'drainage', 'Access cover & frame (septic lid)', n * num(p.covers), `${name}`, '600 × 600'));
  const pipe = num(p.inletLm) + num(p.outletLm);
  if (pipe > 0) out.push(line('drn.pipe100', 'drainage', 'Drain pipe 100 mm (to and from the tank)', 'm', [dim(n, [num(p.inletLm)], `${name}: inlet`), dim(n, [num(p.outletLm)], `${name}: outlet`)].filter(d => d.q > 0), { size: `100 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
  if (pipe > 0) out.push(line('exc.dig', 'excav', 'Excavate footings by hand / machine', 'm³', [dim(n, [r3(pipe), 0.3, 0.5], `${name}: pipe trench`)]));
  out.push(each('drn.io', 'drainage', 'Inspection opening 100 mm', n, `${name}: before the tank`));
  if (p.vent) out.push(line('drn.vent', 'drainage', 'Vent pipe 50 mm with cowl', 'm', [dim(n, [c.ventHeight], `${name}`)], { size: `50 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
  if (p.disposal === 'Absorption trench') {
    const tl = num(p.trL), tw = num(p.trW, 0.6), td = num(p.trD, 0.6), cover = 0.3;
    if (tl > 0) {
      out.push(line('exc.dig', 'excav', 'Excavate footings by hand / machine', 'm³', [dim(n, [tl, tw, td], `${name}: absorption trench`)]));
      out.push(line('drn.agg', 'drainage', 'Drainage aggregate 20–40 mm', 'm³', [dim(n, [tl, tw, r3(Math.max(0, td - cover))], `${name}: trench fill`)], { per: 0.5, bulk: true }));
      out.push(line('drn.slotted', 'drainage', 'Slotted drain pipe 100 mm', 'm', [dim(n, [tl], `${name}: trench`)], { size: `100 mm × ${c.pipeLen} m`, per: c.pipeLen, orderUnit: 'lengths' }));
      out.push(line('drn.geotex', 'drainage', 'Geotextile fabric over aggregate', 'm²', [dim(n, [tl, r3(tw + 0.3)], `${name}: trench`)], { size: '50 m² roll', per: 50, orderUnit: 'rolls' }));
      out.push(line('exc.backfill', 'excav', 'Backfill and compact', 'm³', [dim(n, [tl, tw, cover], `${name}: topsoil over trench`)]));
      out.push(each('drn.cap', 'drainage', 'End cap 100 mm', n, `${name}: trench end`));
    }
  } else if (p.disposal === 'Soakaway pit') {
    const r = num(p.pitDia, 1.2) / 2, d = num(p.pitD, 2), v = Math.PI * r * r * d;
    out.push(line('exc.dig', 'excav', 'Excavate footings by hand / machine', 'm³', [dim(n, [r3(Math.PI * r * r), d], `${name}: soakaway π × ${r}² × ${d}`)]));
    out.push(line('drn.agg', 'drainage', 'Drainage aggregate 20–40 mm', 'm³', [dim(n, [r3(v * 0.85)], `${name}: soakaway fill (85 %)`)], { per: 0.5, bulk: true }));
    out.push(line('drn.geotex', 'drainage', 'Geotextile fabric over aggregate', 'm²', [dim(n, [r3(2 * Math.PI * r * d + Math.PI * r * r)], `${name}: soakaway lining`)], { size: '50 m² roll', per: 50, orderUnit: 'rolls' }));
    out.push(each('drn.cover', 'drainage', 'Access cover & frame (septic lid)', n, `${name}: soakaway`, '600 × 600'));
  }
  return out;
}
