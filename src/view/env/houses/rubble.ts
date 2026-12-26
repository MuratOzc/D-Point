import * as THREE from 'three';
import { clamp } from '../../../core/math.ts';
import { toLocal, toWorld } from '../../../world/structures/place.ts';
import type { Building } from '../../../world/structures/types.ts';
import { Beds, reach, rimOf } from './beds.ts';
import { Chunks, type Ground, type Hull, type Stuff } from './chunks.ts';
import { DROP, SLOPE, mound, surface, type Mound, type Spill } from './mound.ts';
import type { Form } from './forms.ts';
import { Lots } from './lots.ts';
import { masonry, piece, type Masonry } from './masonry.ts';
import { COVER_LOOK, WALL_LOOK, surf } from './surfaces.ts';

const RANGE = 150, MOVE = 6, MOST = 210, AT_ONCE = 700;
interface Pile { x: number; z: number; r: number; heap: Mound | null; bare: boolean; of: Masonry | null; beams: boolean; house: number; b: Building | null; rim: number[] | null; young: boolean; bed: number; }
const SETTLES_S = 1.4, LEVEL_M = 1;
const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _e = new THREE.Euler(), _n = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const TIMBER: Stuff = { out: surf('timber', { k: 1.1 }), core: surf('timber', { k: 1.7 }), surface: 'wood' }, ZERO = [0, 0, 0] as const;

const dice = (h: number) => () => { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9; h ^= h >>> 13; return ((h >>> 0) % 65536) / 65536; };

export class Rubble {
  readonly group = new THREE.Group();
  private readonly chunks: Chunks;
  private readonly beds: Beds;
  private readonly piles: Pile[] = [];
  private readonly lots: Lots<Pile>;
  private readonly ground: Ground;
  private readonly rich: number;
  private readonly from = new THREE.Vector3(0, -1e6, 0);
  private wait = -1;
  constructor(cap: number, chunks: Chunks, bed: THREE.Material, ground: Ground, rich: number) {
    this.chunks = chunks;
    this.beds = new Beds(Math.ceil(cap / 30), bed);
    this.lots = new Lots<Pile>(chunks, MOST, (p) => { p.bed = this.lay(p); }, (p) => { this.beds.free(p.bed); });
    this.group.add(chunks.group, this.beds.mesh);
    this.ground = ground;
    this.rich = rich;
  }
  add(x: number, z: number, r: number, of: Masonry | null, beams: boolean, house: number, b: Building | null) { this.pile({ x, z, r, heap: null, bare: true, of, beams, house, b, rim: null, young: true, bed: -1 }); }
  spill(at: Spill, id: number, house: number, b: Building, old: boolean) { const [x, z] = toWorld(b, at.x, at.z); this.pile({ x, z, r: at.r, heap: at.stone ? mound(at, id) : null, bare: false, of: null, beams: true, house, b, rim: null, young: !old, bed: -1 }); }
  private pile(p: Pile) { this.touch(p.x, p.z, p.r); this.piles.push(p); if (!p.young) this.from.y = -1e6; else if (this.wait < 0) this.wait = SETTLES_S; }
  private touch(x: number, z: number, r: number) { return this.lots.touch((p) => Math.hypot(p.x - x, p.z - z) < p.r + r); }
  shake(x: number, z: number, r: number) { if (this.touch(x, z, r) && this.wait < 0) this.wait = 0; }
  update(eye: THREE.Vector3, dt: number) {
    if (this.wait >= 0 && (this.wait -= dt) < 0) { for (const p of this.piles) p.young = false; this.from.y = -1e6; }
    if (!this.piles.length || this.from.distanceToSquared(eye) < MOVE * MOVE) return;
    const near = this.piles.filter((p) => !p.young).map((p) => ({ p, d: Math.hypot(p.x - eye.x, p.z - eye.z) - p.r })).filter(({ d }) => d < RANGE).sort((a, c) => a.d - c.d);
    if (this.lots.update(near.map(({ p }) => p), AT_ONCE)) this.from.copy(eye);
    this.beds.done();
  }
  get size(): number { return this.chunks.size; }
  crush(h: Hull) { this.chunks.crush(h); }
  private lay(p: Pile) {
    const { x, z, r, heap, bare, house, b } = p;
    const seed = Math.imul(Math.round(x * 10) ^ 0x5bd1e995, 16777619) ^ Math.round(z * 10), rnd = dice(seed), edge = dice(~seed);
    const wall = p.of ? null : WALL_LOOK[b?.shape.walls[0]?.look ?? 'concrete'], cover = b && !p.of ? COVER_LOOK[b.shape.planes[0]?.cover ?? 'concrete'] : null, of = p.of ?? masonry(wall!.out, wall!.core, 'concrete');
    const tile: Stuff | null = cover && { out: cover.top, core: cover.edge, surface: of ? 'brick' : 'metal' }, y = b ? b.y + LEVEL_M : -1e9;
    const level = (px: number, pz: number) => { const g = this.ground.height(px, pz, y); if (!b) return g; const [lx, lz] = toLocal(b, px, pz); return Math.max(g, b.y + (heap ? surface(heap, lx, lz) : b.shape.grounds.some((q) => Math.abs(lx - q.x) < q.w / 2 && Math.abs(lz - q.z) < q.d / 2) ? 0 : -Infinity)); };
    p.rim ??= rimOf((c, s) => {
      let e = r * (0.95 + 0.4 * edge());
      if (heap) return e + Math.min(DROP, Math.max(0, y - LEVEL_M - this.ground.height(x + c * r * 1.5, z + s * r * 1.5, y))) / SLOPE;
      if (bare) while (e > 0.6 && this.ground.indoors(x + c * e, z + s * e, p.of ? -1 : house)) e -= 0.3;
      return e;
    });
    const { rim } = p;
    const bed = of ? this.beds.add({ x, z, rim, stone: of.stone, level }) : -1;
    const put = (form: Form, hx: number, hy: number, hz: number, lean: number, sink: number, s: Stuff, flat = false) => {
      const a = rnd() * 6.283, q = rnd() ** (flat ? 1 : 0.68), out = reach(rim, a) * q, px = x + Math.cos(a) * out, pz = z + Math.sin(a) * out, foot = level(px, pz), dx = (rnd() - 0.5) * lean, dz = (rnd() - 0.5) * lean;
      _q.setFromEuler(_e.set(dx + (flat ? (rnd() < 0.65 ? -1.571 : 1.571) : 0), rnd() * 6.283, dz, 'YXZ'));
      const wide = Math.max(hx, hy, hz) > 0.3, e = wide ? 0.5 : 0.2;
      if (heap || wide) _q.premultiply(_t.setFromUnitVectors(UP, _n.set(clamp(level(px - e, pz) - level(px + e, pz), -e, e), 2 * e, clamp(level(px, pz - e) - level(px, pz + e), -e, e)).normalize()));
      this.chunks.add(form, px, foot + (flat ? 0.3 * hz + 0.55 * (Math.abs(dx) * hy + Math.abs(dz) * hx) : hy * sink) + (of ? 0.09 + 0.38 * rnd() * (1 - q) ** 1.5 : 0), pz, hx, hy, hz, _q, ZERO, 0, s, house, true, rnd());
    };
    for (let i = Math.round(Math.min(MOST, bare ? 10 * r * r : 26 * r) * this.rich); i > 0; i--) {
      const k = rnd();
      if (k < 0.07 && p.beams) put('block', 0.05 + 0.03 * rnd(), 0.05 + 0.04 * rnd(), 0.4 + 0.8 * rnd(), 0.6, 1.2, TIMBER);
      else if (k < 0.18 && tile) put('block', 0.16 + 0.22 * rnd(), of ? 0.022 : 0.012, 0.14 + 0.24 * rnd(), 0.6, 3, tile);
      else if (of) { const { form, half: [hx, hy, hz], stuff } = piece(of, rnd, 1, 0.16); put(form, hx, hy, hz, form === 'slab' ? 0.7 : 0.9, 0.55, stuff, form === 'slab'); }
      else put('block', 0.08 + 0.08 * rnd(), 0.018, 0.4 + 0.8 * rnd(), 0.4, 3, { out: wall!.out, core: wall!.core, surface: 'wood' });
    }
    return bed;
  }
  dispose() { this.chunks.dispose(); this.beds.dispose(); }
}
