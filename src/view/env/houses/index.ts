import * as THREE from 'three';
import { DEG, clamp } from '../../../core/math.ts';
import type { Crater, VehicleState } from '../../../core/types/state.ts';
import type { MapId, V3 } from '../../../core/types/ids.ts';
import type { MapProp } from '../../../world/types.ts';
import { getDef } from '../../../content/index.ts';
import { toLocal } from '../../../world/structures/place.ts';
import type { Building, BuildingShape, Cell } from '../../../world/structures/types.ts';
import { AssetPack, picture } from '../../gpu/assets.ts';
import { Crowd } from '../../gpu/crowd.ts';
import { occlusion, type OccluderBox, type OccluderWall } from '../../gpu/occlusion.ts';
import type { Quality } from '../../gpu/quality.ts';
import { letGo } from '../../gpu/send.ts';
import { squeeze, squeezed, type Fill } from '../../gpu/squeeze.ts';
import { Chunks, type Ground, type Hull } from './chunks.ts';
import { drawShape } from './draw.ts';
import { spill } from './mound.ts';
import type { Detail } from './site.ts';
import { Falls, type Landed } from './falls.ts';
import { fittingsOf } from './fit.ts';
import type { Form } from './forms.ts';
import { HOLES, HOLE_W } from './holes.ts';
import { makeBedMaterial, makeChunkDepthMaterial, makeChunkMaterial } from './loose.ts';
import { houseUniforms, makeHouseDepthMaterial, makeHouseMaterial, type HouseUniforms } from './material.ts';
import { HOUSE_TEXELS, POSE_W, STATE_W } from './state.ts';
import { masonry, masonryOf, piece } from './masonry.ts';
import { Posters } from './posters.ts';
import { Rims, brokenStuff, facing, flat, hollow, outward, stacked } from './rims.ts';
import { Rubble } from './rubble.ts';
import { HOLLOW, Scraps } from './scraps.ts';
import { LOST, distantClean, layered, type Packed } from './shell.ts';
import { LAYER_NAMES, SKINS, layerOf, linear } from './surfaces.ts';
import type { TearDone, TearJob } from './tear.worker.ts';

const GONE = 0, STANDS = 1, POSES = 1024;
const REACH = { low: [18, 60], medium: [35, 140], high: [60, 320], ultra: [90, 450] } as const;
const FADE_S = 0.8, HOLD = 0.03, TWINS = 96;
const AHEAD = 170;
const CAST_M = { low: 0, medium: 25, high: 45, ultra: 60 } as const;
const FALLS_M = 700;
const DECK_M = 1.35;
const BESIDE_M = 4;
const HULLS_M = 200;
const STRAY_M = 14;
const LOOSE = { low: 160, medium: 900, high: 2400, ultra: 3600 } as const, RIMS = { low: 120, medium: 550, high: 1400, ultra: 2200 } as const, RUBBLE = { low: 400, medium: 2800, high: 8000, ultra: 12000 } as const, RICH = { low: 0.25, medium: 0.55, high: 1, ultra: 1.25 } as const;

interface House { b: Building; base: number; hurt: number; row: number; lod: Detail; twin: number; other: Detail; fade: number; r: number; matrix: THREE.Matrix4; nearCast: boolean; dressedHurt: number; distant: boolean; }
interface Shapes { all: number; clean: number; distant: number; shade: number; }
interface Torn { mesh: THREE.InstancedMesh; ids: number[]; which: THREE.InstancedBufferAttribute; }

function geometryOf(p: Packed, keep: boolean) {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 4], ['uv', 2], ['aDat', 4], ['aTint', 4], ['aCell', 4]] as const) { const a = new THREE.BufferAttribute(p[name], size, name === 'normal'); if (!keep) letGo(a); g.setAttribute(name, a); }
  const i = new THREE.BufferAttribute(p.index, 1);
  if (!keep) letGo(i);
  g.setIndex(i);
  return g;
}

const SPECK: Packed = { position: new Float32Array(9), normal: new Int8Array(12), uv: new Float32Array(6), aDat: new Uint8Array(12), aTint: new Uint8Array(12), aCell: new Uint16Array(12), index: new Uint32Array([0, 1, 2]) };
const OPEN_HOLES = new Set(['open', 'openarch', 'passage', 'archway', 'hangar']);
const _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const floats = (w: number, h: number) => { const t = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };

export class Houses {
  readonly group = new THREE.Group();
  ready: Promise<void> = Promise.resolve();
  readonly stats = { houses: 0, torn: 0, falling: 0, loose: 0, houseVerts: 0, houseMs: 0 };
  private readonly houses: House[] = [];
  private readonly batch: Crowd;
  private readonly ids = new Map<BuildingShape, { whole: Shapes; far: Shapes }>();
  private readonly casts: Int32Array;
  private readonly castM: number;
  private readonly useDistant: boolean;
  private readonly torn = new Map<BuildingShape, Torn>();
  private readonly asked = new Set<BuildingShape>();
  private readonly shapes: BuildingShape[];
  private worker: Worker | null = null;
  private waiting = 0;
  private readonly state: Uint16Array;
  private readonly u: HouseUniforms;
  private readonly batchMat: THREE.MeshStandardMaterial;
  private readonly tornMat: THREE.MeshStandardMaterial;
  private readonly depth: THREE.MeshDepthMaterial;
  private readonly chunkMat: THREE.MeshStandardMaterial;
  private readonly bedMat: THREE.MeshStandardMaterial;
  private readonly chunkDepth = makeChunkDepthMaterial();
  private readonly chunks: Chunks;
  private readonly pieces: Chunks[] = [];
  private readonly falls: Falls;
  private readonly rubble: Rubble;
  private readonly rims: Rims;
  private readonly rich: number;
  private readonly pierced: Uint16Array;
  private holes = 0;
  private readonly scraps: Scraps;
  private readonly posters: Posters | null;
  private readonly storeys = new Map<BuildingShape, number[]>();
  private readonly eye = new THREE.Vector3(0, 1e6, 0);
  private readonly fwd = new THREE.Vector3();
  private readonly hulls: Hull[] = [];
  private readonly pack = new AssetPack();
  private maps: { color: THREE.CompressedArrayTexture; normal: THREE.CompressedArrayTexture; at: number[] } | null = null;
  private fills: Fill[] = [];
  private readonly levels: readonly (readonly [Detail, number])[];
  private readonly count = new Map<BuildingShape, number>();
  private readonly spare: number[] = [];
  private readonly matrixOf = new Map<number, THREE.Matrix4>();
  private readonly occludersByHouse: OccluderBox[][] = [];
  private readonly wallOccByCell = new Map<number, OccluderWall[]>();
  constructor(buildings: readonly Building[], q: Quality, height: (x: number, z: number, y?: number) => number, posters: MapId | null = null) {
    const cells = buildings.reduce((a, b) => a + b.count, 0), rows = Math.max(1, Math.ceil(cells / STATE_W)), look = floats(HOUSE_TEXELS, buildings.length + TWINS), at = look.image.data as unknown as Float32Array, t0 = performance.now();
    this.state = new Uint16Array(rows * STATE_W).fill(STANDS);
    this.pierced = new Uint16Array(rows * STATE_W);
    const [st, holed] = [this.state, this.pierced].map((data) => { const t = new THREE.DataTexture(data, STATE_W, rows, THREE.RedIntegerFormat, THREE.UnsignedShortType); t.internalFormat = 'R16UI'; t.needsUpdate = true; return t; }) as [THREE.DataTexture, THREE.DataTexture];
    this.u = houseUniforms(look, st, floats(POSE_W, (POSES * 2) / POSE_W), holed, floats(HOLE_W, (HOLES * 2) / HOLE_W));
    this.batchMat = makeHouseMaterial(this.u);
    this.tornMat = makeHouseMaterial(this.u);
    this.depth = makeHouseDepthMaterial(this.u);
    const [broken, whole] = REACH[q.tier];
    this.castM = CAST_M[q.tier];
    this.useDistant = q.tier === 'low' || q.tier === 'medium';
    this.levels = [['broken', broken], ['whole', whole], ['far', Infinity]];
    let base = 0;
    for (const b of buildings) {
      const s = b.shape.style, k = this.houses.length * HOUSE_TEXELS * 4, wear = (0.2 + 0.8 * ((b.index * 0.7548777) % 1)) * (s.lit > 0.3 ? 0.6 : 1);
      at.set([base, (b.index * 0.6180339 + b.shape.seed * 0.137) % 97, 1, s.lit], k);
      [b.skin?.wall ?? s.wall, b.skin?.roof ?? s.roof, b.skin?.trim ?? s.trim, b.skin?.paint ?? s.paint].forEach((hex, i) => at.set([...linear(hex), i ? 1 : wear], k + 4 + i * 4));
      this.houses.push({ b, base, hurt: 0, row: this.houses.length, lod: 'far', twin: -1, other: 'far', fade: 1, r: Math.hypot(b.shape.half[0], b.shape.half[2]), matrix: new THREE.Matrix4().makeRotationY(b.yaw).setPosition(b.x, b.y, b.z), nearCast: false, dressedHurt: 0, distant: false });
      base += b.count;
      this.count.set(b.shape, (this.count.get(b.shape) ?? 0) + 1);
    }
    this.shapes = [...this.count.keys()];
    const worn = new Set<number>(), noted = (p: Packed) => { for (let i = 0; i < p.aDat.length; i += 4) worn.add(p.aDat[i]).add(p.aDat[i + 3]); return p; };
    const low = q.tier === 'low';
    const drawn = this.shapes.map((shape) => ({
      shape,
      geo: (low ? (['far'] as const) : (['whole', 'far'] as const)).map((d) => {
        const p = noted(drawShape(shape, d, low, false).pack()), part = layered(p);
        const c = noted(drawShape(shape, d, low, true).pack()), distCount = distantClean(c);
        return { g: geometryOf(p, true), cg: geometryOf(c, true), part, distCount };
      }),
    }));
    const sum = (f: (g: THREE.BufferGeometry) => number) => Math.max(3, drawn.reduce((a, d) => a + d.geo.reduce((c, { g, cg }) => c + f(g) + f(cg), 0), 0));
    const verts = sum((g) => g.getAttribute('position').count);
    this.batch = new Crowd(buildings.length + TWINS, verts, sum((g) => g.index!.count), this.batchMat);
    for (const { shape, geo } of drawn) {
      const built = geo.map(({ g, cg, part, distCount }): Shapes => {
        const all = this.batch.addGeometry(g), clean = this.batch.addGeometry(cg);
        g.dispose(); cg.dispose();
        return { all, clean, distant: this.batch.addPart(clean, distCount), shade: this.batch.addPart(all, this.castM ? part.bulk : part.veil) };
      });
      this.ids.set(shape, { whole: built[0]!, far: built.at(-1)! });
    }
    this.casts = this.batch.casts = new Int32Array(buildings.length + TWINS).fill(-1);
    for (const h of this.houses) { this.batch.setMatrixAt(this.batch.addInstance(0), h.matrix); this.show(h, h.row, 'far', true); }
    for (let i = 0; i < TWINS && buildings.length; i++) { const id = this.batch.addInstance(0); this.batch.setVisibleAt(id, false); this.spare.push(id); }
    Object.assign(this.batch, { castShadow: true, receiveShadow: true, customDepthMaterial: this.depth });
    this.batch.visible = buildings.length > 0;
    this.chunkMat = makeChunkMaterial(this.u);
    this.bedMat = makeBedMaterial(this.u);
    const ground: Ground = { height: (x, z, y) => height(x, z, y - DECK_M), floor: (house, x, y, z) => this.storey(house, x, y, z), indoors: (x, z, but) => this.houses.some(({ b, r }, i) => { if (i === but || Math.hypot(b.x - x, b.z - z) > r + 1) return false; const [lx, lz] = toLocal(b, x, z); return b.shape.grounds.some((g) => Math.abs(lx - g.x) < g.w / 2 && Math.abs(lz - g.z) < g.d / 2); }) }, pose = this.u.tPose.value, rich = RICH[q.levels.debris], loose = (n: number, share?: Partial<Record<Form, number>>) => { const c = new Chunks(n, this.chunkMat, this.chunkDepth, ground, share); this.pieces.push(c); return c; };
    this.chunks = loose(LOOSE[q.levels.debris]);
    this.rubble = new Rubble(RUBBLE[q.levels.debris], loose(RUBBLE[q.levels.debris]), this.bedMat, ground, rich);
    this.scraps = new Scraps(this.chunks, rich);
    this.rich = rich;
    this.rims = new Rims(loose(RIMS[q.levels.debris], { block: 0.75, tongue: 0.25 }), (house, cell) => this.state[this.houses[house].base + cell] === STANDS);
    this.chunks.hulls = this.hulls;
    this.falls = new Falls(this.chunks, {
      data: pose.image.data as unknown as Float32Array, free: Array.from({ length: POSES }, (_, i) => i),
      set: (house, cell, v) => { this.state[this.houses[house].base + cell] = v; this.u.tState.value.needsUpdate = true; }, changed: () => { pose.needsUpdate = true; },
    }, ground, rich);
    // Drawn once, unseen: the driver finishes a program at its first draw, which would else be the moment the first wall falls.
    const idle = new THREE.InstancedMesh(geometryOf(SPECK, false), this.tornMat, 1);
    idle.geometry.setAttribute('aHouse', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
    idle.geometry.boundingSphere = new THREE.Sphere();
    Object.assign(idle, { frustumCulled: false, castShadow: this.castM > 0, receiveShadow: true, customDepthMaterial: this.depth, onAfterRender: () => { idle.visible = false; } });
    this.posters = posters && buildings.length && !low ? new Posters(posters, buildings, height, this.pack) : null;
    this.group.add(this.batch, this.chunks.group, this.rubble.group, this.rims.group, idle, ...(this.posters ? [this.posters.mesh] : []));
    this.houses.forEach(({ b }, i) => b.shape.lost.forEach((q) => this.spilt(i, q, true)));
    const allOcc: OccluderBox[] = [], allWalls: OccluderWall[] = [];
    for (let i = 0; i < this.houses.length; i++) {
      const { b, base: hBase } = this.houses[i], sh = b.shape, list: OccluderBox[] = [];
      this.occludersByHouse.push(list);
      let boxed = false;
      if (!sh.open && sh.lost.length === 0) {
        let hasOpen = false, minEaves = Infinity;
        for (const w of sh.walls) {
          if (w.inner) continue;
          const top = w.levels[w.levels.length - 1] ?? 0;
          if (top > 0 && top < minEaves) minEaves = top;
          for (const op of w.openings) if (OPEN_HOLES.has(op.kind)) { hasOpen = true; break; }
          if (hasOpen) break;
        }
        if (!hasOpen && Number.isFinite(minEaves) && minEaves >= 4.5) {
          for (const g of sh.grounds) {
            if (g.round > 0) continue;
            const hw = g.w * 0.5 - 0.65, hd = g.d * 0.5 - 0.65;
            if (hw < 1.5 || hd < 1.5) continue;
            const cx = b.x + g.x * b.c + g.z * b.s, cz = b.z - g.x * b.s + g.z * b.c;
            const box: OccluderBox = {
              cx, cz, y0: b.y - 2.0, y1: b.y + minEaves - 0.8,
              ax: b.c * hw, az: -b.s * hw,
              bx: b.s * hd, bz: b.c * hd,
              r: Math.hypot(hw, hd), alive: true,
            };
            list.push(box);
            allOcc.push(box);
            boxed = true;
          }
        }
      }
      if (boxed) continue;
      interface Span { s0: number; s1: number; y0: number; y1: number; cells: number[]; }
      const byWall = new Map<number, Span[]>();
      for (let ci = 0; ci < sh.cells.length; ci++) {
        const f = sh.cells[ci].form;
        if (f.t !== 'panel') continue;
        const w = sh.walls[f.wall];
        if (!w || w.bend !== 0 || w.lean !== 0) continue;
        const q = f.quad, s0 = Math.max(w.trim, q[0], q[6]), s1 = Math.min(w.length - w.trim, q[2], q[4]), y0 = Math.max(q[1], q[3]), y1 = Math.min(q[5], q[7]);
        if (s1 - s0 < 0.4 || y1 - y0 < 0.4) continue;
        const ops = w.openings.filter((op) => op.s1 + 0.3 > s0 && op.s0 - 0.3 < s1 && op.y1 + 0.3 > y0 && op.y0 - 0.3 < y1);
        let arr = byWall.get(f.wall);
        if (!arr) byWall.set(f.wall, arr = []);
        if (!ops.length) {
          arr.push({ s0, s1, y0, y1, cells: [ci] });
        } else {
          const xs = [...new Set([s0, s1, ...ops.flatMap((op) => [clamp(op.s0 - 0.3, s0, s1), clamp(op.s1 + 0.3, s0, s1)])])].sort((a, b2) => a - b2);
          for (let xi = 0; xi < xs.length - 1; xi++) {
            const xa = xs[xi]!, xb = xs[xi + 1]!, xm = (xa + xb) * 0.5;
            if (xb - xa < 0.4) continue;
            const cut = ops.filter((op) => xm > op.s0 - 0.3 && xm < op.s1 + 0.3).sort((a, b2) => a.y0 - b2.y0);
            let cy = y0;
            for (const op of cut) {
              const top = Math.min(op.y0 - 0.3, y1);
              if (top - cy >= 0.4) arr.push({ s0: xa, s1: xb, y0: cy, y1: top, cells: [ci] });
              cy = Math.max(cy, op.y1 + 0.3);
            }
            if (y1 - cy >= 0.4) arr.push({ s0: xa, s1: xb, y0: cy, y1, cells: [ci] });
          }
        }
      }
      for (const [wi, spans] of byWall) {
        const w = sh.walls[wi];
        spans.sort((a, b2) => (Math.abs(a.y0 - b2.y0) > 0.02 ? a.y0 - b2.y0 : a.s0 - b2.s0));
        const horiz: Span[] = [];
        for (const sp of spans) {
          const last = horiz[horiz.length - 1];
          if (last && Math.abs(last.y0 - sp.y0) < 0.02 && Math.abs(last.y1 - sp.y1) < 0.02 && Math.abs(last.s1 - sp.s0) < 0.05) {
            last.s1 = sp.s1;
            last.cells.push(...sp.cells);
          } else horiz.push(sp);
        }
        horiz.sort((a, b2) => (Math.abs(a.s0 - b2.s0) > 0.02 ? a.s0 - b2.s0 : a.y0 - b2.y0));
        const merged: Span[] = [];
        for (const sp of horiz) {
          const last = merged[merged.length - 1];
          if (last && Math.abs(last.s0 - sp.s0) < 0.02 && Math.abs(last.s1 - sp.s1) < 0.02 && Math.abs(last.y1 - sp.y0) < 0.05) {
            last.y1 = sp.y1;
            last.cells.push(...sp.cells);
          } else merged.push(sp);
        }
        const d = w.thick * 0.5;
        for (const sp of merged) {
          const ms0 = sp.s0 + 0.45, ms1 = sp.s1 - 0.45, my0 = sp.y0 <= 0.1 ? sp.y0 - 0.5 : sp.y0 + 0.25, my1 = sp.y1 - 0.45;
          if (ms1 - ms0 < 1.6 || my1 - my0 < 1.8) continue;
          const laX = w.o[0] + w.u[0] * ms0 - w.n[0] * d, laZ = w.o[1] + w.u[1] * ms0 - w.n[1] * d;
          const lbX = w.o[0] + w.u[0] * ms1 - w.n[0] * d, lbZ = w.o[1] + w.u[1] * ms1 - w.n[1] * d;
          const ax = b.x + laX * b.c + laZ * b.s, az = b.z - laX * b.s + laZ * b.c;
          const bx = b.x + lbX * b.c + lbZ * b.s, bz = b.z - lbX * b.s + lbZ * b.c;
          const wall: OccluderWall = {
            ax, az, bx, bz, cx: (ax + bx) * 0.5, cz: (az + bz) * 0.5,
            y0: b.y + my0, y1: b.y + my1, r: (ms1 - ms0) * 0.5, alive: true,
          };
          allWalls.push(wall);
          for (const ci of sp.cells) {
            const key = hBase + ci;
            let wl = this.wallOccByCell.get(key);
            if (!wl) this.wallOccByCell.set(key, wl = []);
            wl.push(wall);
          }
        }
      }
    }
    occlusion.setBoxes(allOcc);
    occlusion.setWalls(allWalls);
    this.stats.houseVerts = verts;
    this.stats.houseMs = Math.round(performance.now() - t0);
    if (buildings.length) this.ready = this.load(q.levels.textures === 'low' || q.levels.textures === 'medium' ? 512 : 1024, worn);
  }
  private load(size: number, worn: ReadonlySet<number>) {
    const used = LAYER_NAMES.filter((n, i) => !SKINS.has(n) || worn.has(i)), color = squeezed(size, used.length, true), normal = squeezed(size / 2, used.length, false);
    this.maps = { color, normal, at: LAYER_NAMES.map((l) => Math.max(0, used.indexOf(l))) };
    return Promise.all(used.flatMap((n, layer) => [
      picture(`houses/${n}.webp`, size, true).then((p) => ({ picture: p, to: color, layer })),
      picture(`houses/${n}_n.webp`, size / 2, true).then((p) => ({ picture: p, to: normal, layer })),
    ])).then((f) => { this.fills = f; }, (e: unknown) => { console.warn('house textures unavailable', e); });
  }
  upload(r: THREE.WebGLRenderer) {
    if (!this.fills.length || !this.maps) return;
    squeeze(r, this.fills);
    this.fills = [];
    for (const t of [this.u.tSur, this.u.tSurN]) t.value.dispose();
    this.u.tSur.value = this.maps.color;
    this.u.tSurN.value = this.maps.normal;
    this.u.uAt.value = this.maps.at;
  }
  private ask(shape: BuildingShape) {
    if (this.asked.has(shape)) return;
    this.asked.add(shape);
    if (!this.worker) {
      this.worker = new Worker(new URL('./tear.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }: MessageEvent<TearDone>) => { this.waiting--; this.tear(this.shapes[data.key], data.packed); };
    }
    this.waiting++;
    this.worker.postMessage({ key: this.shapes.indexOf(shape), shape, fittings: fittingsOf(shape) } satisfies TearJob);
  }
  private tear(shape: BuildingShape, packed: Packed) {
    const n = Math.min(this.count.get(shape)! * 2, this.count.get(shape)! + TWINS), g = geometryOf(packed, false), which = new THREE.InstancedBufferAttribute(new Float32Array(n), 1), mesh = new THREE.InstancedMesh(g, this.tornMat, n), [x, y, z] = shape.half;
    g.setAttribute('aHouse', which);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, y, 0), Math.hypot(x, y, z) + STRAY_M);
    Object.assign(mesh, { count: 0, visible: false, castShadow: this.castM > 0, receiveShadow: true, customDepthMaterial: this.depth });
    this.group.add(mesh);
    this.torn.set(shape, { mesh, ids: [], which });
    this.stats.houseVerts += packed.position.length / 3;
  }
  private show(h: House, row: number, lod: Detail, on: boolean) {
    this.casts[row] = -1;
    if (lod === 'broken') {
      this.swap(this.torn.get(h.b.shape)!, row, on, h.matrix);
      if (on && !this.castM) { this.batch.setMatrixAt(row, h.matrix); this.casts[row] = this.ids.get(h.b.shape)!.far.shade; }
      return;
    }
    this.batch.setVisibleAt(row, on);
    if (on) { this.batch.setMatrixAt(row, h.matrix); this.dress(h, row, lod, false); }
  }
  private dress(h: House, row: number, lod: 'whole' | 'far', near: boolean) {
    const ids = this.ids.get(h.b.shape)!, intact = h.hurt === 0;
    this.batch.setGeometryIdAt(row, intact ? (lod === 'far' && h.distant ? ids[lod].distant : ids[lod].clean) : ids[lod].all);
    this.casts[row] = !near ? ids.far.shade : intact ? ids[lod].clean : ids[lod].all;
  }
  private fade(row: number, f: number) { const t = this.u.tHouse.value; (t.image.data as unknown as Float32Array)[row * HOUSE_TEXELS * 4 + 2] = f; t.needsUpdate = true; }
  private pair(h: House, lod: Detail | null) {
    if (h.twin >= 0) this.show(h, h.twin, h.other, false);
    if (!lod) { if (h.twin >= 0) this.spare.push(h.twin); h.twin = -1; return; }
    if (h.twin < 0) {
      h.twin = this.spare.pop() ?? -1;
      if (h.twin < 0) return;
      const look = this.u.tHouse.value.image.data as unknown as Float32Array, w = HOUSE_TEXELS * 4;
      look.copyWithin(h.twin * w, h.row * w, (h.row + 1) * w);
    }
    h.other = lod;
    this.fade(h.twin, 2 + h.fade);
    this.show(h, h.twin, lod, true);
  }
  private swap(t: Torn, i: number, on: boolean, matrix: THREE.Matrix4) {
    const at = t.ids.indexOf(i);
    if (on) this.matrixOf.set(i, matrix);
    if (on === at >= 0) return;
    if (on) t.ids.push(i); else t.ids.splice(at, 1);
    t.ids.forEach((id, k) => { t.mesh.setMatrixAt(k, this.matrixOf.get(id)!); t.which.setX(k, id); });
    t.mesh.instanceMatrix.needsUpdate = t.which.needsUpdate = true;
    t.mesh.count = t.ids.length;
    t.mesh.visible = t.ids.length > 0;
    t.mesh.computeBoundingSphere();
  }
  get shells(): THREE.Object3D[] { return [this.batch, ...[...this.torn.values()].map((t) => t.mesh)]; }
  destroy(p: MapProp, dir: V3 | null) {
    const { of, cell } = p.part!, h = this.houses[of], k = h.base + cell;
    if (this.state[k] !== STANDS) return;
    h.hurt++;
    const occs = this.occludersByHouse[of];
    if (occs?.length) { for (const o of occs) o.alive = false; occlusion.dirty(); }
    const wOccs = this.wallOccByCell.get(k);
    if (wOccs?.length) { for (const o of wOccs) o.alive = false; this.wallOccByCell.delete(k); occlusion.dirty(); }
    this.rims.fell(of);
    this.posters?.drop(of, cell);
    if (dir && Math.hypot(p.x - this.eye.x, p.y - this.eye.y, p.z - this.eye.z) < FALLS_M) this.falls.start(h.b, of, p, cell, dir);
    else { this.state[k] = GONE; this.u.tState.value.needsUpdate = true; }
    const q = h.b.shape.cells[cell], { part } = q;
    this.spilt(of, q, !dir);
    if (part === 'floor' || part === 'deck') this.chunks.drop(k);
  }
  private spilt(house: number, q: Cell, old: boolean) { const { b } = this.houses[house], at = spill(b.shape, q); if (at) { const id = b.shape.cells.indexOf(q); this.rubble.spill(at, id < 0 ? LOST : id, house, b, old); } }
  pierce(c: Crater, p: MapProp, holesIn: (id: number) => readonly { x: number; y: number; z: number }[], old: boolean) {
    const { of, cell } = p.part!, h = this.houses[of], { b } = h, { y } = c.wall!, [lx, lz] = toLocal(b, c.x, c.z), ly = y - b.y, q = b.shape.cells[cell], stuff = brokenStuff(b, q), solid = !flat(q), through = solid ? b.shape.cells.flatMap((o, k) => (k === cell || stacked(q, o, ly, c.radius) ? [k] : [])) : b.shape.cells.flatMap((_, k) => (holesIn(b.first + k).some((o) => o.x === c.x && o.y === y && o.z === c.z) ? [k] : [])), kind = !solid || (q.form.t === 'block' && q.form.look === 'lattice') ? 0 : hollow(q) ? 1 : 2, data = this.u.tHoles.value.image.data as unknown as Float32Array;
    h.hurt++;
    const occs = this.occludersByHouse[of];
    if (occs?.length) { for (const o of occs) o.alive = false; occlusion.dirty(); }
    for (const ci of through) {
      const wOccs = this.wallOccByCell.get(h.base + ci);
      if (wOccs?.length) { for (const o of wOccs) o.alive = false; this.wallOccByCell.delete(h.base + ci); occlusion.dirty(); }
    }
    for (const k of through) {
      let i = this.pierced[h.base + k];
      while (i && !(data[i * 8] === Math.fround(lx) && data[i * 8 + 1] === Math.fround(ly) && data[i * 8 + 2] === Math.fround(lz))) i = data[i * 8 + 4];
      if (!i) {
        if (this.holes >= HOLES - 1) break;
        i = ++this.holes;
        data.set([lx, ly, lz, 0, this.pierced[h.base + k], kind, layerOf(stuff.core.layer)], i * 8);
        this.pierced[h.base + k] = i;
      }
      data[i * 8 + 3] = c.radius;
    }
    this.u.tHoles.value.needsUpdate = this.u.tPierced.value.needsUpdate = true;
    this.rims.set({ house: of, b, x: lx, y: ly, z: lz, r: c.radius, through });
    const { eye } = this;
    if (old || Math.hypot(c.x - eye.x, y - eye.y, c.z - eye.z) > FALLS_M) return;
    const stones = masonry(stuff.out, stuff.core, stuff.surface), n = Math.round(clamp(20 * c.radius, 6, 34) * this.rich), thin = stuff.surface === 'metal' ? 0.012 : stuff.surface === 'wood' ? 0.025 : 0.05;
    if (solid) _q.setFromUnitVectors(_a.set(0, 0, 1), outward(q, lx, ly, lz, _b).applyAxisAngle(UP, b.yaw)); else facing(q, b.yaw, _q);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, e = c.radius * Math.sqrt(Math.random()) * 0.9, side = solid || i % 3 ? 1 : -1, v = side * (0.8 + 3.2 * Math.random()), s = 0.04 + 0.15 * c.radius * Math.random() ** 2;
      _a.set(Math.cos(a) * e, Math.sin(a) * e, solid ? 0.06 : side * Math.min(...q.h)).applyQuaternion(_q);
      _b.set(Math.cos(a) * (0.3 + Math.random()), Math.sin(a) * (0.3 + Math.random()) + 0.8 * Math.random(), v).applyQuaternion(_q);
      const bit = stones && piece({ ...stones, wall: null }, Math.random, 0.6 + 0.4 * c.radius), [hx, hy, hz] = bit ? bit.half : [s * (1 + Math.random()), s * 2.2, thin];
      this.chunks.add(bit?.form ?? 'block', c.x + _a.x, y + _a.y, c.z + _a.z, hx, hy, hz, _q, [_b.x, _b.y, _b.z], 3, bit?.stuff ?? stuff, of);
    }
  }
  burst(p: MapProp, dir: V3) { if (Math.hypot(p.x - this.eye.x, p.y - this.eye.y, p.z - this.eye.z) < FALLS_M) this.scraps.burst(p, dir); }
  shake(x: number, z: number, r: number) { this.chunks.shake(x, z, r); this.rubble.shake(x, z, r); }
  set onLanded(f: Landed) { this.falls.landed = f; }
  heap(c: Crater, p: MapProp | null) {
    const r = c.radius, i = this.houses.findIndex(({ b }) => { const [x, z] = toLocal(b, c.x, c.z); return Math.abs(x) < b.shape.half[0] + BESIDE_M && Math.abs(z) < b.shape.half[2] + BESIDE_M; });
    const of = p && masonryOf(p);
    if (i >= 0 || of) this.rubble.add(c.x, c.z, r, of, !p || HOLLOW.has(p.kind), i, this.houses[i]?.b ?? null);
    this.chunks.relay(c.x, c.z, r);
  }
  private readonly found = { y: 0, cell: 0 };
  private storey(house: number, x: number, y: number, z: number) {
    if (house < 0) return null;
    const h = this.houses[house], { shape } = h.b, [lx, lz] = toLocal(h.b, x, z), ly = y - h.b.y;
    let list = this.storeys.get(shape);
    if (!list) this.storeys.set(shape, (list = shape.cells.flatMap((q, i) => (q.part === 'floor' || q.part === 'deck' ? [i] : []))));
    for (const i of list) {
      const { c, h: half } = shape.cells[i], top = c[1] + half[1];
      if (this.state[h.base + i] !== STANDS || ly < top - 0.35 || ly > top + 1.5 || Math.abs(lx - c[0]) > half[0] || Math.abs(lz - c[2]) > half[2]) continue;
      this.found.y = h.b.y + top;
      this.found.cell = h.base + i;
      return this.found;
    }
    return null;
  }
  update(cam: THREE.PerspectiveCamera, dt: number, vehicles: Iterable<VehicleState> = []) {
    this.eye.copy(cam.position);
    this.u.uEye.value.copy(cam.position);
    this.hulls.length = 0;
    if (this.chunks.size || this.rubble.size || this.falls.count) for (const v of vehicles) {
      const def = getDef(v.defId);
      if (def.kind !== 'ground' || v.pos.distanceToSquared(this.eye) > HULLS_M * HULLS_M) continue;
      const f = this.fwd.set(0, 0, 1).applyQuaternion(v.quat).setY(0).normalize(), hull: Hull = { x: v.pos.x, z: v.pos.z, fx: f.x, fz: f.z, hw: def.dims[0] / 2, hl: def.dims[2] / 2, top: v.pos.y + def.dims[1] * 0.72 };
      this.hulls.push(hull);
      if (v.vel.lengthSq() > 0.2) for (const l of [this.chunks, this.rubble]) l.crush(hull);
    }
    this.falls.update(dt);
    this.rubble.update(cam.position, dt);
    this.rims.update(cam.position);
    for (const c of this.pieces) c.done();
    const kz = Math.tan((cam.fov * DEG) / 2) / Math.tan(31 * DEG), { x, y, z } = cam.position, [lim0, lim1] = [this.levels[0][1], this.levels[1][1]];
    let shown = 0, torn = 0, next: BuildingShape | null = null, best = AHEAD;
    for (const h of this.houses) {
      const { b } = h, d = Math.hypot(b.x - x, b.y - y, b.z - z) - h.r, seen = d * kz, hurt = (h.hurt > 0 || b.shape.lost.length > 0) && seen < AHEAD, near = hurt && this.torn.has(b.shape);
      if (hurt) { torn++; this.ask(b.shape); }
      if (d < best && !this.asked.has(b.shape)) { best = d; next = b.shape; }
      const was = h.lod === 'broken' ? 0 : h.lod === 'whole' ? 1 : 2;
      const due = seen < lim0 && near ? 0 : seen < lim1 ? 1 : 2;
      const lim = was < due ? (was === 0 ? lim0 : lim1) : (due === 0 ? lim0 : lim1);
      const off = Math.abs(seen / lim - 1);
      const lod: Detail = off < HOLD && (was !== 0 || near) ? h.lod : due === 0 ? 'broken' : due === 1 ? 'whole' : 'far';
      if (lod !== 'far') shown++;
      if (lod !== h.lod) {
        const from = h.lod;
        this.show(h, h.row, from, false); this.show(h, h.row, lod, true);
        h.lod = lod;
        h.nearCast = false;
        h.dressedHurt = h.hurt;
        h.fade = 0;
        this.pair(h, off < 0.1 ? from : null);
        if (h.twin < 0) h.fade = 1;
        this.fade(h.row, h.fade);
      } else if (h.fade < 1) {
        h.fade = Math.min(1, h.fade + dt / FADE_S);
        this.fade(h.row, h.fade);
        if (h.fade < 1) this.fade(h.twin, 2 + h.fade); else this.pair(h, null);
      }
      const nearCast = seen < this.castM;
      const distant = this.useDistant && seen > 160;
      if (h.lod !== 'broken' && (nearCast !== h.nearCast || h.hurt !== h.dressedHurt || distant !== h.distant)) {
        h.nearCast = nearCast;
        h.dressedHurt = h.hurt;
        h.distant = distant;
        this.dress(h, h.row, h.lod, nearCast);
      }
      if (h.twin >= 0 && h.other !== 'broken' && h.hurt !== h.dressedHurt) this.dress(h, h.twin, h.other, false);
    }
    if (next && !this.waiting) this.ask(next);
    this.stats.houses = shown;
    this.stats.torn = torn;
    this.stats.falling = this.falls.count;
    this.stats.loose = this.chunks.size;
  }
  dispose() {
    occlusion.setBoxes([]);
    occlusion.setWalls([]);
    this.batch.dispose();
    this.worker?.terminate();
    for (const t of this.torn.values()) { t.mesh.geometry.dispose(); t.mesh.dispose(); }
    for (const t of [this.u.tHouse, this.u.tState, this.u.tPierced, this.u.tHoles, this.u.tPose, this.u.tSur, this.u.tSurN]) t.value.dispose();
    this.maps?.color.dispose(); this.maps?.normal.dispose();
    for (const f of this.fills) f.picture.close();
    for (const m of [this.batchMat, this.tornMat, this.depth, this.chunkMat, this.bedMat, this.chunkDepth]) m.dispose();
    this.chunks.dispose(); this.rubble.dispose(); this.rims.dispose(); this.posters?.dispose();
    this.pack.dispose();
  }
}
