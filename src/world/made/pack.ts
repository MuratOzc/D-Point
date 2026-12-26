import { createHash } from 'node:crypto';
import { brotliCompressSync, constants } from 'node:zlib';
import { World, type MapParts } from '../map.ts';
import type { BuildingShape } from '../structures/types.ts';
import { HOUSE, WIDE } from '../design/wide.ts';
import type { IceSpec } from '../terrain/ice.ts';
import { Ledges } from '../terrain/ledges.ts';
import type { MapProp, PropKind } from '../types.ts';
import { COLUMNS, DECK, FLOE, LEANS, SOLID, type Rest } from './read.ts';
import { HEAD_AT, MAGIC, guess, type Cells, type Head, type Sheet } from './sheets.ts';
import { formulasOf } from './ways.ts';

export const STEPS = { core: 4096, coarse: 256 };
const KNOWN = new Set(['id', 'kind', 'x', 'y', 'z', 'yaw', 'scale', 'half', 'crushT', 'hp', 'solid', 'variant', 'slope', 'lean', 'deck', 'floe']);

export const stepped = (h: Float32Array, steps: number): Float32Array<ArrayBuffer> => Float32Array.from(h, (v) => Math.round(v * steps) / steps + 0);
export function settled(parts: MapParts): World {
  const { list, floors } = parts.ledges, ledges = new Ledges(floors);
  for (const l of list) ledges.add(l.prop, l.depth, l.cap, l.foot);
  ledges.close();
  return new World({ ...parts, ledges, cost: new World(parts).cost, core: stepped(parts.core, STEPS.core), coarse: stepped(parts.coarse, STEPS.coarse) });
}

/** JSON that keeps -0, which JSON.stringify writes as 0. */
const exact = (o: unknown) => JSON.stringify(o, (k, v: unknown) => { if (typeof v === 'function') throw new Error(`the file has no place for the function "${k}"`); return Object.is(v, -0) ? '\0-0' : v; }).replaceAll('"\\u0000-0"', '-0');
const small = (b: Uint8Array) => brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).length;
function split(name: string, a: Cells, group: number, row: number, planes = group): [Sheet, Uint8Array[]] {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), n = b.length / group, up: number[] = [];
  const out = Array.from({ length: planes }, (_, p) => {
    const raw = new Uint8Array(n), rest = new Uint8Array(n);
    for (let i = 0, o = p; i < n; i++, o += group) { raw[i] = b[o]; rest[i] = b[o] - (i < row ? 0 : b[o - row * group]); }
    if (small(rest) >= small(raw)) return raw;
    up.push(p);
    return rest;
  });
  return [{ name, cells: a instanceof Uint8Array ? 'u8' : a instanceof Float32Array ? 'f32' : 'f64', length: a.length, group, row, planes, up }, out];
}
function heights(name: keyof typeof STEPS, h: Float32Array, n: number): [Sheet, Uint8Array[]] {
  const steps = STEPS[name], v = Int32Array.from(h, (y) => Math.round(y * steps)), rest = new Uint32Array(h.length);
  let most = 0;
  for (let o = 0; o < v.length; o++) {
    const i = o % n, j = (o - i) / n, d = v[o] - (o ? guess(i ? v[o - 1] : 0, j ? v[o - n] : 0, i && j ? v[o - n - 1] : 0, i, j) : v[0]);
    most = Math.max(most, rest[o] = (d << 1) ^ (d >> 31));
  }
  if (most > 0xffffff) throw new Error(`${name}: a step of ${most / 2 / steps} m between two points does not fit the file`);
  const [sheet, planes] = split(name, new Uint8Array(rest.buffer), 4, n, most > 0xffff ? 3 : 2);
  return [{ ...sheet, cells: 'f32', length: h.length, steps, first: v[0] }, planes];
}
function columns(props: readonly MapProp[], kinds: PropKind[]) {
  const n = props.length, out = new Float64Array(n * COLUMNS);
  props.forEach((p, i) => {
    const odd = Object.keys(p).find((k) => !KNOWN.has(k));
    if (odd || p.id !== i) throw new Error(`the file has no place for "${odd ?? 'id'}" of ${p.kind} ${p.id}`);
    if (!kinds.includes(p.kind)) kinds.push(p.kind);
    [kinds.indexOf(p.kind), (p.solid ? SOLID : 0) | (p.deck ? DECK : 0) | (p.lean ? LEANS : 0) | (p.floe ? FLOE : 0), p.x, p.y, p.z, p.yaw, p.scale, ...p.half, p.crushT, p.hp, p.variant, p.slope ?? 0, ...(p.lean ?? [0, 0])].forEach((v, c) => { out[c * n + i] = v; });
  });
  return out;
}

const iceOf = ({ y, thick, crushT, hp, fields }: IceSpec): Rest['ice'] => ({ y, thick, crushT, hp, fields });

export function packMap(parts: MapParts): Uint8Array {
  const known = formulasOf(parts.id, parts.seed), lost = (['rows', 'shore', 'flow'] as const).find((k) => parts.ways[k] && !known.ways[k]) ?? (parts.ice && !known.ice ? 'ice' : null);
  if (lost) throw new Error(`${parts.id}: src/world/made/ways.ts does not know its ${lost}`);
  const map = settled(parts), { id, seed, size, water, base, zones, spawns, roads, bores, runways, fieldAngle, sceneryKinds } = parts, kinds: PropKind[] = [], shapes = [...new Set(parts.buildings.map((b) => b.shape))], n = map.core.n;
  const rest: Rest = {
    id, seed, size, water, base, zones, spawns, roads, bores, runways, fieldAngle, sceneryKinds, kinds, shapes, splat: { n: parts.splat.n, cell: parts.splat.cell }, floors: parts.ledges.floors,
    placed: parts.buildings.map(({ shape, x, y, z, yaw, skin, rubble }) => ({ shape: shapes.indexOf(shape as BuildingShape), x, y, z, yaw, skin, rubble })),
    decks: parts.decks.map((d) => ({ ...d, prop: d.prop.id })), ledges: parts.ledges.list.map((l) => [l.prop.id, l.depth, l.cap, l.foot]), ice: parts.ice && iceOf(parts.ice.spec),
  };
  const props = columns(parts.props.filter((p) => !p.part), kinds), bytes = (a: ArrayBufferView) => new Uint8Array(a.buffer as ArrayBuffer, a.byteOffset, a.byteLength), copy = (a: Float32Array) => Float32Array.from(a);
  const all = [
    split('rest', new TextEncoder().encode(exact(rest)), 1, 1), split('props', props, 8, 1), split('scenery', copy(parts.scenery), 4, 5), split('wood', copy(parts.wood), 4, Math.sqrt(parts.wood.length)),
    heights('core', map.core.data, n), heights('coarse', map.coarse.data, map.coarse.n), split('roads', bytes(parts.roadMap), 4, n), split('splat', bytes(parts.splat.data), 4, parts.splat.n), split('wide', bytes(parts.wide.data), 4, WIDE.n), split('houses', copy(parts.wide.houses), 4, HOUSE), split('farm', copy(parts.wide.farm), 4, 4), split('cost', bytes(map.cost), 1, n),
  ];
  const sheets = all.map(([s]) => s), body = all.flatMap(([, planes]) => planes), print = body.reduce((h, b) => h.update(b), createHash('sha256').update(JSON.stringify(sheets))).digest('base64url').replaceAll(/[-_]/g, '').slice(0, 12);
  const head = new TextEncoder().encode(JSON.stringify({ print, sheets } satisfies Head)), out = new Uint8Array(HEAD_AT + head.length + body.reduce((sum, b) => sum + b.length, 0)), v = new DataView(out.buffer);
  v.setUint32(0, MAGIC, true);
  v.setUint32(4, head.length, true);
  out.set(head, HEAD_AT);
  let at = HEAD_AT + head.length;
  for (const b of body) { out.set(b, at); at += b.length; }
  return out;
}
