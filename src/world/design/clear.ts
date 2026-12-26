import type { MapProp, PropKind } from '../types.ts';
import { isPlant, PLANTS } from '../props/plants.ts';
import type { Span } from './plan.ts';
import type { Terrain } from '../terrain/relief.ts';
import { foot } from '../props/stand.ts';
import type { Placed } from '../structures/types.ts';

const kinds = (list: string): ReadonlySet<PropKind> => new Set(list.split(' ') as PropKind[]);
const WET = kinds('buoy barge trawler lander tetrapod boat quayside pillar stonepier pier rock crag ship steamer icesheet iceblock quaycrane terrace bollard');
const CARRY = kinds('pillar stonepier pier trestle tunnel railtunnel crag terrace quayside');
const COVERS = kinds('camonet parasol blacktent rug');
const MASS = kinds('wall fence hedge mudwall palmfence vine avfence gate sandbags pipe barricade wire trench terrace stubwall shard rock crag spoil clods rebar snowbank tetrapod');
const HEAPS = kinds('spoil clods snowbank');
const BLOCKS = kinds('barricade teeth hedgehog gate wagon tram loco steamer orecart bufferstop signal');
const SMALL = kinds('jars wares barrel crate bench bicycle dustbin ladder flowerbox churns laundry bush scrub agave sign bones');
const HOME = kinds('bench woodpile jars wares trough well churns laundry flowerbox bicycle');
const POSTS = kinds('snowpole pole sign fieldsign');
const CROWN: Partial<Record<PropKind, number>> = { pine: 3.7, spruce: 2.7, oak: 5.2, birch: 2.4, poplar: 1.8, willow: 4, linden: 3.8, apple: 2.2, baretree: 4, deadtree: 2.3, palm: 2.8, acacia: 3.5, olive: 2.5, cypress: 1.2, stonepine: 4.4 };
const CELL = 16, ROAD_SHARE = 0.06;

interface Plate { x: number; z: number; c: number; s: number; hx: number; hz: number; y0: number; y1: number; kind: PropKind | null; }
function plate(x: number, z: number, yaw: number, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, kind: PropKind | null): Plate {
  const c = Math.cos(yaw), s = Math.sin(yaw), u = (x0 + x1) / 2, v = (z0 + z1) / 2;
  return { x: x + u * c + v * s, z: z - u * s + v * c, c, s, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, y0, y1, kind };
}
function depth(a: Plate, b: Plate) {
  const dx = b.x - a.x, dz = b.z - a.z, cc = Math.abs(a.c * b.c + a.s * b.s), ss = Math.abs(a.c * b.s - a.s * b.c);
  return Math.min(
    a.hx + b.hx * cc + b.hz * ss - Math.abs(dx * a.c - dz * a.s), a.hz + b.hx * ss + b.hz * cc - Math.abs(dx * a.s + dz * a.c),
    b.hx + a.hx * cc + a.hz * ss - Math.abs(dx * b.c - dz * b.s), b.hz + a.hx * ss + a.hz * cc - Math.abs(dx * b.s + dz * b.c),
  );
}
class Plates {
  private readonly cells = new Map<number, Plate[]>();
  private around(p: Plate, f: (key: number) => boolean) {
    const ex = p.hx * Math.abs(p.c) + p.hz * Math.abs(p.s), ez = p.hx * Math.abs(p.s) + p.hz * Math.abs(p.c);
    for (let i = Math.floor((p.x - ex) / CELL); i <= Math.floor((p.x + ex) / CELL); i++) for (let j = Math.floor((p.z - ez) / CELL); j <= Math.floor((p.z + ez) / CELL); j++) if (f((i + 512) * 1024 + j + 512)) return true;
    return false;
  }
  add(p: Plate) { this.around(p, (k) => { const list = this.cells.get(k); if (list) list.push(p); else this.cells.set(k, [p]); return false; }); }
  some(p: Plate, f: (q: Plate) => boolean) { return this.around(p, (k) => this.cells.get(k)?.some(f) ?? false); }
}
const leafy = (k: PropKind) => isPlant(k) && PLANTS[k].shape === 'mass' && k !== 'stump' && k !== 'log';
const agree = (a: PropKind, b: PropKind) => (MASS.has(a) && MASS.has(b)) || (leafy(a) && leafy(b)) || COVERS.has(a) !== COVERS.has(b) || (POSTS.has(a) && HEAPS.has(b)) || (HEAPS.has(a) && POSTS.has(b));

const near = (t: Terrain, p: Plate) => { const r = Math.hypot(p.hx, p.hz) + 2 * t.g.cell; return r > 11 || t.edge(p.x, p.z) < r; };

export interface Yard {
  t: Terrain;
  placed: readonly Placed[];
  spans: readonly Span[];
  own: (p: MapProp) => boolean;
  bold: (p: MapProp) => boolean;
}
export function crowded(props: readonly MapProp[], { t, placed, spans, own, bold }: Yard): Set<MapProp> {
  const out = new Set<MapProp>(), walls = new Plates(), taken = new Plates(), decks = new Plates();
  for (const s of spans) decks.add(plate(s.x, s.z, s.yaw, -s.length / 2, s.length / 2, -s.width / 2, s.width / 2, s.deckY - (s.thick ?? 1.1), s.deckY, null));
  for (const b of placed) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    for (const { c: [x, y, z], h, yaw } of b.shape.cells) if (y - h[1] < 2.2) walls.add(plate(b.x + x * c + z * s, b.z - x * s + z * c, b.yaw + yaw, -h[0], h[0], -h[2], h[2], b.y + y - h[1], b.y + y + h[1], null));
  }
  for (const small of [false, true]) for (const p of props) {
    if (SMALL.has(p.kind) !== small) continue;
    const tree = isPlant(p.kind) && PLANTS[p.kind].shape === 'tree', r = p.half[0] * 1.6, f = tree ? [-r, r, -r, r] as const : foot(p), top = p.y + 2 * p.half[1], me = plate(p.x, p.z, p.yaw, ...f, p.y, top, p.kind);
    if (!own(p)) {
      const reach = tree ? CROWN[p.kind]! * p.scale * 0.6 : p.kind === 'lamp' ? 1.3 : 0, wide = reach ? plate(p.x, p.z, p.yaw, -reach, reach, -reach, reach, p.y, top, p.kind) : me;
      const least = Math.min(me.hx, me.hz), meets = (q: Plate, most = 0.25) => q.y0 + 0.1 < me.y1 && me.y0 + 0.1 < q.y1 && depth(me, q) > Math.min(most, 0.5 * least, 0.5 * Math.min(q.hx, q.hz));
      if (!CARRY.has(p.kind) && decks.some(wide, (d) => depth(wide, d) > 0.2 && top > (p.kind === 'rock' ? d.y1 : d.y0) && p.y < d.y1 + 0.5)) { out.add(p); continue; }
      if (!WET.has(p.kind) && [0, 1, -1].some((e) => t.height(me.x + e * me.hx * me.c, me.z - e * me.hx * me.s) < t.water - 0.1)) { out.add(p); continue; }
      if ((!bold(p) || HOME.has(p.kind)) && !CARRY.has(p.kind) && !BLOCKS.has(p.kind) && near(t, me) && !decks.some(me, (d) => depth(me, d) > 0.2 && p.y <= d.y0 - 3)) {
        let on = 0;
        for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const u = me.hx * (i / 2 - 1), v = me.hz * (j / 2 - 1); if (t.edge(me.x + u * me.c + v * me.s, me.z - u * me.s + v * me.c) < 0) on++; }
        if (on > 25 * ROAD_SHARE) { out.add(p); continue; }
      }
      if (!COVERS.has(p.kind) && !HEAPS.has(p.kind) && !CARRY.has(p.kind) && walls.some(me, (q) => meets(q, 0.2))) { out.add(p); continue; }
      if (taken.some(me, (q) => !agree(p.kind, q.kind!) && meets(q))) { out.add(p); continue; }
    }
    taken.add(me);
  }
  return out;
}
