import { Matrix4, Quaternion, Vector3 } from 'three';
import type { MapProp, PropKind } from '../types.ts';
import type { V3 } from '../../core/types/ids.ts';
import { ARID } from './arid.ts';
import { CLUTTER } from './clutter.ts';
import { HIGHLAND, RAILTUNNEL } from './highland.ts';
import { HOME } from './lived.ts';
import { SEASIDE } from './seaside.ts';
import { inRow } from './stand.ts';
import { URBAN } from './urban.ts';

type Half = readonly [number, number, number];
export interface Model {
  variants: number;
  size?: readonly Half[];
  looks?: readonly number[];
  turn?: true;
  row?: true;
}
export const MODELS: Partial<Record<PropKind, Model>> = {
  wall: { variants: 18, looks: [0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3], size: [[2.25, 0.8, 0.24], [2.25, 0.8, 0.24], [2.25, 0.8, 0.24], [2.3, 0.62, 0.3], [2.3, 0.62, 0.3], [2.3, 0.62, 0.3], [2.25, 0.8, 0.26], [2.25, 0.8, 0.26], [2.3, 1.25, 0.3], [2.25, 0.8, 0.24], [2.25, 0.8, 0.24], [2.25, 1, 0.22], [2.25, 1, 0.22], [1.6, 0.75, 0.2], [2.25, 0.8, 0.24], [2.25, 0.8, 0.24], [2.25, 1, 0.22], [2.25, 1, 0.22]], turn: true, row: true },
  shard: { variants: 12, looks: [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5] },
  stubwall: { variants: 10, looks: [0, 1, 2, 3, 4, 0, 1, 2, 3, 4] },
  fence: { variants: 9, looks: [0, 0, 0, 1, 1, 1, 2, 2, 2], row: true },
  gate: { variants: 2, looks: [0, 0], row: true },
  avfence: { variants: 4, looks: [0, 0, 1, 1], row: true },
  barricade: { variants: 2, row: true },
  mudwall: { variants: 11, looks: [0, 0, 0, 0, 1, 1, 2, 2, 2, 3, 3], size: [[2, 1.1, 0.24], [2, 1.1, 0.24], [2, 1.1, 0.24], [1.5, 0.96, 0.24], [2, 1.1, 0.24], [2, 1.1, 0.24], [2, 1.1, 0.24], [2, 1.1, 0.24], [2, 1.1, 0.24], [2, 1.2, 0.24], [2, 1.2, 0.24]], turn: true, row: true },
  terrace: { variants: 8, looks: [0, 0, 1, 1, 2, 2, 3, 3], size: [[5.05, 1.44, 0.4], [5.05, 1.44, 0.4], [5.05, 1.44, 0.4], [5.05, 1.44, 0.4], [5.05, 1.88, 0.34], [5.05, 1.88, 0.34], [5.05, 1.88, 0.34], [5.05, 1.88, 0.34]] },
  rebar: { variants: 5, looks: [0, 0, 1, 2, 2] },
  bridge: { variants: 5, looks: [0, 1, 0, 0, 1], size: [[26.14, 0.55, 3.7], [26.46, 0.55, 3.7], [19, 0.55, 6.5], [19, 0.55, 5.5], [19, 0.55, 5.75]] },
  stonearch: { variants: 2, size: [[10, 1.3, 4], [9, 0.75, 6]] },
  stonepier: { variants: 7, size: [[1.7, 5.3, 3.7], [1.7, 13.5, 3.7], [1.7, 16.5, 3.7], [1.7, 19, 3.7], [2.5, 16.5, 4.3], [1.75, 4.5, 5.7], [1.75, 6, 5.7]] },
  railtunnel: { variants: 17, size: RAILTUNNEL.map((p) => p.half) },
  tunnel: { variants: 4, looks: [0, 1, 2, 3], size: [[7, 3.8, 13], [7, 8.2, 0.6], [5.4, 9, 0.9], [5.4, 9, 0.9]] },
  barrel: { variants: 4 },
  haystack: { variants: 1 },
  hay: { variants: 2 },
  pumpjack: { variants: 2, looks: [0, 0] },
  watertank: { variants: 2, size: [[2.1, 5.4, 2.1], [2.52, 2.7, 2.52]] },
  derrick: { variants: 1 },
  column: { variants: 2 },
  flare: { variants: 1 },
  barge: { variants: 2 },
  conveyor: { variants: 1 },
  shovel: { variants: 1 },
  pipe: { variants: 3 },
  valves: { variants: 2 },
  piperack: { variants: 1 },
  vessel: { variants: 2 },
  fieldgun: { variants: 2 },
  container: { variants: 7 },
  quayside: { variants: 3 },
  tetrapod: { variants: 3 },
  bollard: { variants: 1 },
  buoy: { variants: 2 },
  trawler: { variants: 4 },
  lander: { variants: 3 },
  hulk: { variants: 3 },
  car: { variants: 6 },
  rock: { variants: 10, size: [[1.15, 0.78, 1]] },
  snowbank: { variants: 5, size: [[3, 0.7, 1]] },
  iceblock: { variants: 2 },
  icesheet: { variants: 4, size: [[7, 0.15, 7]] },
  lorry: { variants: 4 },
  tram: { variants: 4 },
  logstack: { variants: 3 },
  boards: { variants: 3 },
  bones: { variants: 2, size: [[1.1, 0.35, 0.5]] },
  tractor: { variants: 2 },
  cart: { variants: 3 },
  wagon: { variants: 3 },
  loco: { variants: 1 },
  orecart: { variants: 3 },
  sledge: { variants: 3 },
  trestle: { variants: 1 },
  signal: { variants: 2, looks: [0, 0] },
  bufferstop: { variants: 1 },
  mast: { variants: 2 },
  crag: { variants: 4, size: [[6, 3.6, 2.4]] },
  ship: { variants: 6, size: [[54, 5, 8], [49, 4.4, 7.2], [46, 4.6, 7.4], [8, 5.2, 6.6], [7, 5, 6], [7, 5, 6]] },
  quaycrane: { variants: 2, looks: [0, 0] },
  steamer: { variants: 2 },
  sandbags: { variants: 3 },
  hedgehog: { variants: 2, size: [[0.85, 0.7, 0.85]] },
  teeth: { variants: 1 },
  tent: { variants: 2 },
  ammo: { variants: 2 },
  fuel: { variants: 2 },
  kitchen: { variants: 1 },
  radio: { variants: 1 },
  mgnest: { variants: 1 },
  wire: { variants: 1 },
  trench: { variants: 2 },
  camonet: { variants: 1 },
  clods: { variants: 2 },
  fieldsign: { variants: 1 },
  woodpile: { variants: 2, size: [[1.7, 0.75, 0.55]] },
  stump: { variants: 3, size: [[0.45, 0.4, 0.45]] },
  log: { variants: 3, size: [[3.2, 0.36, 0.42]] },
  planewreck: { variants: 3, size: [[7.6, 1.7, 1.7], [6.84, 0.85, 1.7], [4.56, 2.55, 1.7]] },
  stall: { variants: 3 },
  crate: { variants: 4, size: [[1, 1, 1]] },
  cabin: { variants: 4 },
  parasol: { variants: 4 },
  boat: { variants: 2 },
  spoil: { variants: 3 },
  implement: { variants: 4 },
  pole: { variants: 5 },
  pylon: { variants: 1 },
  snowpole: { variants: 2 },
  jars: { variants: 3 },
  wares: { variants: 4 },
  rug: { variants: 5 },
  blacktent: { variants: 2 },
  palmfence: { variants: 3, row: true },
  bench: { variants: 1 },
  lamp: { variants: 2 },
  sign: { variants: 8 },
  bicycle: { variants: 2 },
  dustbin: { variants: 2 },
  well: { variants: 1 },
  trough: { variants: 1 },
  handpump: { variants: 2 },
  churns: { variants: 2 },
  grave: { variants: 7 },
  shrine: { variants: 2 },
  statue: { variants: 1 },
  adpillar: { variants: 3 },
  laundry: { variants: 2 },
  ladder: { variants: 2 },
  doghouse: { variants: 2 },
  cafe: { variants: 2 },
  flowerbox: { variants: 2 },
  newsstand: { variants: 2 },
};

export const USUAL: Partial<Record<PropKind, { half: Half }>> = { ...CLUTTER, ...HIGHLAND, ...URBAN, ...ARID, ...SEASIDE, ...HOME };
export function choose(p: MapProp, m: Model = MODELS[p.kind]!): { v: number; half: Half; about: boolean } {
  const { size, looks, variants } = m;
  if (!looks && !(size && size.length > 1)) return { v: p.variant % variants, half: size?.[0] ?? USUAL[p.kind]?.half ?? p.half, about: !!m.turn && (Math.floor(p.id / variants) & 1) === 1 };
  let list = [...Array(variants).keys()];
  if (looks) { const look = p.variant % (Math.max(...looks) + 1); list = list.filter((v) => looks[v] === look); }
  if (size && size.length > 1) {
    const pull = list.map((v) => Math.max(...size[v].map((h, i) => Math.abs(Math.log(p.half[i] / h))))), most = Math.min(...pull) + 0.03;
    list = list.filter((_, i) => pull[i] <= most);
  }
  const v = list[(looks ? p.id : p.variant) % list.length];
  return { v, half: (size && (size[v] ?? size[0])) ?? USUAL[p.kind]?.half ?? p.half, about: !!m.turn && (Math.floor(p.id / list.length) & 1) === 1 };
}

const UP = new Vector3(0, 1, 0), _n = new Vector3(), _q = new Quaternion(), _l = new Matrix4();
export function standMatrix(p: MapProp, scale: V3, dy: number, turn: Quaternion | null, out: Matrix4): Matrix4 {
  _q.setFromAxisAngle(UP, p.yaw);
  if (turn) _q.premultiply(turn);
  out.makeRotationFromQuaternion(_q);
  if (p.lean) {
    const [x, z] = p.lean;
    if (inRow(p.kind)) _l.set(1, 0, 0, 0, x, 1, z, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    else _l.makeRotationFromQuaternion(_q.setFromUnitVectors(UP, _n.set(-x, 1, -z).normalize()));
    out.multiply(_l);
  }
  let x = 0, y = 0, z = 0;
  if (p.tip) {
    const [hx, hy, hz] = p.half, long = hz >= hx, wide = long ? hx : hz, a = (p.tip * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a), up = Math.abs(c) * hy + Math.abs(s) * wide - c * hy;
    out.multiply(long ? _l.set(c, -s, 0, s * hy, s, c, 0, up, 0, 0, 1, 0, 0, 0, 0, 1) : _l.set(1, 0, 0, 0, 0, c, -s, up, 0, s, c, -s * hy, 0, 0, 0, 1));
    [x, y, z] = [out.elements[12], out.elements[13], out.elements[14]];
  }
  return out.scale(_n.set(scale[0], scale[1], scale[2])).setPosition(p.x + x, p.y + dy + y, p.z + z);
}
export const aboutFace = (p: MapProp): MapProp => ({ ...p, yaw: p.yaw + Math.PI, ...(p.lean ? { lean: [-p.lean[0], -p.lean[1]] as const } : {}), ...(p.tip ? { tip: -p.tip } : {}) });

const REACH = 0.15;
interface End { p: MapProp; side: 1 | -1; x: number; y: number; z: number; mate: End | null; far: number; }

export function fitRows(props: readonly MapProp[]): Map<number, Matrix4> {
  const cells = new Map<string, End[]>(), pairs: [MapProp, End, End][] = [], out = new Map<number, Matrix4>();
  for (const p of props) {
    if (!MODELS[p.kind]?.row) continue;
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), rise = p.lean?.[0] ?? 0, [hx] = p.half;
    const end = (side: 1 | -1): End => ({ p, side, x: p.x + side * hx * c, y: p.y + side * hx * rise, z: p.z - side * hx * s, mate: null, far: Infinity });
    const two = [end(-1), end(1)] as const;
    pairs.push([p, ...two]);
    for (const e of two) { const key = `${Math.floor(e.x / 2)},${Math.floor(e.z / 2)}`; cells.set(key, [...(cells.get(key) ?? []), e]); }
  }
  const bend = (a: End, b: End): [number, number] => { const t = b.p.yaw - a.p.yaw, k = -a.side * b.side; return [Math.sin(t) * k, Math.cos(t) * k]; };
  for (const [, ...ends] of pairs) for (const e of ends) {
    const i = Math.floor(e.x / 2), j = Math.floor(e.z / 2);
    for (let u = i - 1; u <= i + 1; u++) for (let v = j - 1; v <= j + 1; v++) for (const o of cells.get(`${u},${v}`) ?? []) {
      const d = Math.hypot(o.x - e.x, o.z - e.z);
      if (o.p !== e.p && d < e.far && d / 2 < REACH * Math.min(e.p.half[0], o.p.half[0]) && Math.abs(o.y - e.y) < 0.8 && bend(e, o)[1] > 0.5) { e.mate = o; e.far = d; }
    }
  }
  const X = new Vector3(), Y = new Vector3(0, 1, 0), Z = new Vector3();
  const meet = (e: End): [number, number, number] => {
    const o = e.mate;
    if (!o || o.mate !== e) return [e.x, e.y, e.z];
    const [s, c] = bend(e, o), more = Math.min(0.2, e.p.half[2] * Math.abs(s / (1 + c))) * e.side;
    return [(e.x + o.x) / 2 + more * Math.cos(e.p.yaw), (e.y + o.y) / 2, (e.z + o.z) / 2 - more * Math.sin(e.p.yaw)];
  };
  for (const [p, l, r] of pairs) {
    const a = meet(l), b = meet(r), x = b[0] - a[0], z = b[2] - a[2], flat = Math.hypot(x, z), k = 1 / (2 * p.half[0]);
    X.set(x * k, (b[1] - a[1]) * k, z * k);
    Z.set(-z / flat, p.lean?.[1] ?? 0, x / flat);
    out.set(p.id, new Matrix4().makeBasis(X, Y, Z).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
  }
  return out;
}
