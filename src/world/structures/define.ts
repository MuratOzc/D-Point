import type { V3 } from '../../core/types/ids.ts';
import { clamp } from '../../core/math.ts';
import { Draft, type Rect, type Grain } from './draft.ts';
import { FITTED_SOLIDS } from './fitted.ts';
import { WALLS } from './materials.ts';
import type { BuildingShape, BuildingSpec, Style, WingSpec } from './types.ts';
import { cutOpenings, raiseWall, partitions, balconies } from './walls.ts';
import { layFloor } from './floors.ts';
import { Roofer } from './roofs.ts';
import { addBlock } from './blocks.ts';
import { ruin } from './ruin.ts';

export { isHole } from './materials.ts';

const TAU = Math.PI * 2;
type Ground = BuildingShape['grounds'][number];

function addWing(d: Draft, grain: Grain, grounds: Ground[], w: WingSpec, wing: number) {
  const first = d.cells.length, base = w.base ?? 0, n = Math.max(1, Math.round(w.storeys ?? 1)), h = w.storey ?? 2.7, levels = [base];
  for (let i = 0; i < n; i++) levels.push(levels[i] + (i === 0 ? w.ground ?? h : h));
  const [cx, cz] = w.at ?? [0, 0], [W, D] = w.size, look = w.wall ?? 'plaster', upper = w.upper ?? look, thick = w.thick ?? WALLS[look].thick, eave = levels[n];
  const roof = typeof w.roof === 'object' ? w.roof : { type: w.roof ?? 'gable' }, walls: (number | null)[] = [], round = w.round ? Math.max(6, w.round) : 0;
  if (base < 0.05) grounds.push({ x: cx, z: cz, w: W, d: D, round, look, inner: w.floors === 'concrete' ? 'concrete' : 'timber' });
  const sides = round || 4, R = W / 2, lean = round ? (R * (1 - (w.taper ?? 1)) * Math.cos(Math.PI / sides)) / (eave - base) : 0;
  for (let k = 0; k < sides; k++) {
    const a = (k / sides) * TAU, nx = Math.sin(a), nz = Math.cos(a), length = round ? 2 * R * Math.sin(Math.PI / sides) : k % 2 ? D : W, r = round ? R * Math.cos(Math.PI / sides) : (k % 2 ? W : D) / 2;
    const own = round ? w.front : [w.front, w.left, w.back, w.right][k];
    if (own === false) { walls.push(null); continue; }
    const facade = own ?? w.facade ?? {}, ux = nz + 0, uz = -nx + 0;
    const i = d.addWall({ o: [cx + nx * r - (ux * length) / 2, cz + nz * r - (uz * length) / 2], u: [Math.round(ux * 1e6) / 1e6 + 0, Math.round(uz * 1e6) / 1e6 + 0], length, thick, levels, openings: [], look, upper, trim: round ? thick * Math.tan(Math.PI / sides) * 0.5 : k % 2 ? thick : 0, inner: false, lean, bend: round ? TAU / sides : 0, wing });
    cutOpenings(d, i, facade, !round || k === 0, round ? k : 0);
    walls.push(i);
  }
  const outer: Rect = { x0: cx - W / 2, x1: cx + W / 2, z0: cz - D / 2, z1: cz + D / 2 }, legs = base > 0.05 ? d.cells.flatMap((c, i) => (c.part === 'frame' && !c.sup.length && Math.abs(c.c[0] - cx) < W / 2 + 1 && Math.abs(c.c[2] - cz) < D / 2 + 1 ? [i] : [])) : [];
  if (base > 0.05 && [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => (a || b) && !d.carriers([cx + a * (W / 2 - 0.2), base, cz + b * (D / 2 - 0.2)], [0.2, 0.1, 0.2], 0, base).length))) layFloor(d, grain, wing, outer, base, w.floors === 'timber' || !w.floors ? 'timber' : 'concrete', null, round, { name: 'foot', hung: true });
  for (const i of walls) if (i !== null) raiseWall(d, grain, i);
  const inner: Rect = { x0: cx - W / 2 + thick, x1: cx + W / 2 - thick, z0: cz - D / 2 + thick, z1: cz + D / 2 - thick }, floors = w.floors ?? (n > 1 || (roof.type !== 'flat' && roof.type !== 'none' && !round) ? 'timber' : false);
  if (!round && floors && (w.rooms ?? Math.min(W, D) > 5)) partitions(d, grain, wing, inner, levels);
  if (floors) for (let i = 1; i < n; i++) layFloor(d, grain, wing, inner, levels[i], floors, null, round);
  if (floors && roof.type !== 'flat' && roof.type !== 'none') layFloor(d, grain, wing, inner, eave, floors, null, round);
  new Roofer(d, grain, wing).build(w, roof, walls, outer, inner, eave, round);
  balconies(d, walls);
  addTopples(d, walls, levels, outer, first);
  if (legs.length > 2) d.topples.push({ base: legs, load: d.cells.flatMap((c, i) => (i >= first || (c.part === 'frame' && c.sup.some(([j]) => legs.includes(j))) ? [i] : [])), above: 0, need: 0.7 });
}
function addTopples(d: Draft, walls: readonly (number | null)[], levels: readonly number[], r: Rect, first: number) {
  const slim = Math.min(r.x1 - r.x0, r.z1 - r.z0) < 6.5 && levels[levels.length - 1] - levels[0] > 7;
  for (let k = 0; k < levels.length - 1; k++) {
    const y = levels[k], above = levels[k + 1], base = walls.flatMap((i) => (i === null ? [] : d.patches[i].filter((p) => p.y0 < y + 0.05 && p.y1 > y + 1.2).map((p) => p.i)));
    if (base.length < 4) continue;
    const load = d.cells.flatMap((c, i) => (i >= first && c.c[1] > above - 0.05 && c.c[0] > r.x0 - 0.6 && c.c[0] < r.x1 + 0.6 && c.c[2] > r.z0 - 0.6 && c.c[2] < r.z1 + 0.6 ? [i] : []));
    if (load.length) d.topples.push({ base, load, above, need: slim ? 0.55 : 0.4 });
  }
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) % 100003; };
const DEFAULT_STYLE = { wall: 0xffffff, roof: 0xffffff, trim: 0xe6ddca, paint: 0x5d7a5c };

/** Turns a description into the cells the simulation breaks and the shapes the renderer draws. Pure: same spec, same result. */
export function defineBuilding(spec: BuildingSpec): BuildingShape {
  const seed = spec.seed ?? hash(spec.name), look = spec.wall ?? 'plaster', masonry = !['sheet', 'sheet_rust', 'planks', 'log', 'adobe', 'concrete'].includes(look);
  const style: Style = { ...DEFAULT_STYLE, quoins: false, cornice: masonry, plinth: look === 'adobe' || look === 'sheet' || look === 'sheet_rust' ? 0 : 0.35, gutters: masonry, snow: 0, lit: 0, lived: false, ...spec.style };
  const d = new Draft(seed), grounds: Ground[] = [], coarse = spec.grain === 'coarse' || spec.grain === 'bulk', grain: Grain = { coarse, bulk: spec.grain === 'bulk', step: spec.grain === 'bulk' ? 9 : 5, wide: spec.grain === 'bulk' ? 9.5 : coarse ? 5.6 : 2.7 };
  for (const b of spec.blocks ?? []) if (b.at[1] < 0.3) addBlock(d, b, spec.name);
  [spec, ...(spec.wings ?? [])].forEach((w, i) => addWing(d, grain, grounds, w, i));
  for (const b of spec.blocks ?? []) if (b.at[1] >= 0.3) addBlock(d, b, spec.name);
  const all = [...d.cells], half: V3 = [
    Math.max(...grounds.map((g) => Math.abs(g.x) + g.w / 2), ...all.filter((c) => c.c[1] - c.h[1] < 1).map((c) => Math.abs(c.c[0]) + Math.abs(Math.cos(c.yaw)) * c.h[0] + Math.abs(Math.sin(c.yaw)) * c.h[2])),
    Math.max(...all.map((c) => c.c[1] + c.h[1] + Math.abs(c.slope) * c.h[2])) / 2,
    Math.max(...grounds.map((g) => Math.abs(g.z) + g.d / 2), ...all.filter((c) => c.c[1] - c.h[1] < 1).map((c) => Math.abs(c.c[2]) + Math.abs(Math.sin(c.yaw)) * c.h[0] + Math.abs(Math.cos(c.yaw)) * c.h[2])),
  ];
  const lost = spec.ruin ? ruin(d, clamp(spec.ruin, 0, 1)) : [];
  for (const b of FITTED_SOLIDS[spec.name] ?? []) addBlock(d, b, spec.name);
  return { name: spec.name, kind: spec.kind ?? 'house', seed, half, cells: d.cells, topples: d.topples, walls: d.walls, planes: d.planes, style, grounds, lost, open: spec.open ?? false };
}
