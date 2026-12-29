import * as THREE from 'three';
import { Rng } from '../../../core/math.ts';
import { alongX, type Pt } from '../../../world/terrain/grid.ts';
import type { GameMap } from '../../../world/map.ts';
import { hash2 } from '../../../world/terrain/noise.ts';
import { ROAD_KERB, type Road } from '../../../world/design/plan.ts';
import type { Deck } from '../../../world/design/scatter.ts';
import { AssetPack } from '../../gpu/assets.ts';
import { patchMaterial } from '../patch.ts';

const TILE = 256, GAUGE = 0.7175, SLEEPER = 0.62;
const STONES = 2.5, BED = 0.105;
interface Strip { pos: number[]; nor: number[]; index: number[]; }
interface Share<T> { of: T; from: number; to: number; }
interface Load { deck: Deck; bars: Share<Strip>[]; ties: Share<THREE.Matrix4[]>[]; track: [Pt, Pt] | null; gone: boolean; ends: THREE.Group | null; }
const STUMP = [2.6, 2.1] as const;
const RAIL = 0.036;
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);
const along = (d: Deck, p: Pt) => (p.x - d.x) * Math.cos(d.yaw) - (p.z - d.z) * Math.sin(d.yaw), across = (d: Deck, p: Pt) => (p.x - d.x) * Math.sin(d.yaw) + (p.z - d.z) * Math.cos(d.yaw);

function bar(s: Strip, rows: readonly (readonly [number, number, number])[][], faces = 3) {
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], o = s.pos.length / 3;
    for (let k = 0; k < faces; k++) {
      const a = r[k], b = r[(k + 1) % 4], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], p = rows[i + 1]?.[k] ?? r[k], q = rows[i + 1] ? r[k] : rows[i - 1][k], wx = p[0] - q[0], wy = p[1] - q[1], wz = p[2] - q[2];
      const nx = wy * uz - wz * uy, ny = wz * ux - wx * uz, nz = wx * uy - wy * ux, l = Math.hypot(nx, ny, nz) || 1;
      s.pos.push(...a, ...b);
      for (let e = 0; e < 2; e++) s.nor.push(nx / l, ny / l, nz / l);
      if (i + 1 < rows.length) s.index.push(o + k * 2, o + (faces + k) * 2, o + k * 2 + 1, o + k * 2 + 1, o + (faces + k) * 2, o + (faces + k) * 2 + 1);
    }
  }
}

const HEAD = [-0.03, 0.028], GROOVE = [0.028, 0.066], LIP = [0.066, 0.084], FLUSH = 0.024;
const patchy = (m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
  patchMaterial(m, 'patchy', (s) => {
    s.fragmentShader = `#define HD_BARE smoothstep( 0.34, 0.60, hdValue( wp.xz * 1.1 ) * 0.45 + hdValue( wp.xz * 0.21 + 5.0 ) * 0.55 - 0.9 * ( 1.0 - gn.y ) )\n${s.fragmentShader}`
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_NORMALMAP\nvec4 bedN = texture2D( normalMap, vNormalMapUv );\ndiffuseColor.rgb *= mix( 0.55, 1.0, bedN.b );\n#endif')
      .replace('#include <normal_fragment_maps>', '#ifdef USE_NORMALMAP\nvec2 bedT = bedN.ag * 2.0 - 1.0;\nnormal = normalize( tbn * vec3( bedT, sqrt( max( 0.0, 1.0 - dot( bedT, bedT ) ) ) ) );\n#endif');
  });
  return m;
};
export const woodMaterial = (): THREE.MeshStandardMaterial => patchy(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.058, 0.044, 0.032), roughness: 0.95 }));
export const ballastMaterial = (): THREE.MeshStandardMaterial => patchy(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.74, 0.64, 0.53), roughness: 0.94 }));
export class RoadTrim {
  readonly group = new THREE.Group();
  private readonly stone = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.205, 0.198, 0.182), roughness: 0.86 });
  private readonly iron = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.17, 0.145, 0.125), roughness: 0.5, metalness: 0.75 });
  private readonly wood = woodMaterial();
  private readonly bed = ballastMaterial();
  private readonly tiles: { mesh: THREE.Object3D; x: number; z: number }[] = [];
  private readonly map: GameMap;
  private readonly pack = new AssetPack();
  private readonly loads: Load[];
  private readonly bars = new Map<Strip, THREE.Mesh>();
  private readonly ties = new Map<THREE.Matrix4[], THREE.InstancedMesh>();
  constructor(map: GameMap) {
    this.map = map;
    this.loads = map.decks.map((deck) => ({ deck, bars: [], ties: [], track: null, gone: false, ends: null }));
    this.group.name = 'roads';
    const kerbs = new Map<string, Strip>(), rails = new Map<string, Strip>(), grooves = new Map<string, Strip>(), beds = new Map<string, Strip>(), sleepers = new Map<string, THREE.Matrix4[]>();
    const get = <T>(m: Map<string, T>, p: Pt, make: () => T) => {
      const key = `${Math.floor(p.x / TILE)},${Math.floor(p.z / TILE)}`;
      let v = m.get(key);
      if (!v) m.set(key, (v = make()));
      return v;
    };
    const strip = (): Strip => ({ pos: [], nor: [], index: [] });
    const lay = (load: Load | null, s: Strip, rows: [number, number, number][][]) => {
      const from = s.index.length;
      bar(s, rows);
      load?.bars.push({ of: s, from, to: s.index.length });
    };
    for (const r of map.roads) {
      if (!r.kerb && !r.rails && r.kind !== 'rail') continue;
      let next = 0, run = 0;
      for (const { pts, load } of this.pieces(r)) {
        if (r.kerb) for (const side of [1, -1] as const) this.line(pts, side * r.width / 2, (p) => this.kerbed(p), (run) => {
          for (let k = 0; k < run.length - 1; k += 24) {
            const part = run.slice(k, k + 25);
            lay(load, get(kerbs, part[0]!, strip), part.map(({ x, z, nx, nz }) => {
              const e = side * 0.18, y = map.height(x + nx * side * 0.9, z + nz * side * 0.9) + 0.015;
              const rim: [number, number, number][] = [[x, y - 0.35, z], [x, y, z], [x + nx * e, y, z + nz * e], [x + nx * e, y - 0.1, z + nz * e]];
              return side > 0 ? rim.reverse() : rim;
            }));
          }
        });
        if (r.rails && r.kind !== 'rail') for (const c of [GAUGE, -GAUGE]) for (const [set, [a, b], drop] of [[rails, HEAD, 0], [grooves, GROOVE, 0.014], [rails, LIP, 0]] as const) this.line(pts, c, () => true, (run) => {
          for (let k = 0; k < run.length - 1; k += 48) {
            const part = run.slice(k, k + 49);
            lay(load, get(set, part[0], strip), part.map(({ x, z, nx, nz }) => {
              const s = -Math.sign(c), y = map.height(x, z) + FLUSH - drop, [l, h] = s > 0 ? [b, a] : [-a, -b];
              return [[x + nx * l, y - 0.1, z + nz * l], [x + nx * l, y, z + nz * l], [x + nx * h, y, z + nz * h], [x + nx * h, y - 0.1, z + nz * h]];
            }));
          }
        }, 1);
        if (r.kind !== 'rail') continue;
        if (load) load.track = [pts[0]!, pts[pts.length - 1]!];
        this.line(pts, 0, () => true, (run) => {
          const last = run.length - 1, tip = (i: number, s: number): typeof run[number] & { low: number } => ({ ...run[i], x: run[i].x + s * run[i].nz * 0.4, z: run[i].z - s * run[i].nx * 0.4, low: 0.24 });
          const all = [tip(0, -1), ...run.map((p) => ({ ...p, low: 0 })), tip(last, 1)];
          for (let k = 0; k < all.length - 1; k += 24) {
            const part = all.slice(k, k + 25);
            lay(load, get(beds, part[0], strip), part.map(({ x, z, nx, nz, low }) => {
              const y = map.height(x, z) + BED - low, [a, b, c, d] = [0, 1, 2, 3].map((e) => 0.45 * hash2(Math.round(x), Math.round(z), 60 + e)) as [number, number, number, number], l = 1.42 + a, r = 1.42 + b;
              return [[x + nx * (r + 0.35 + d), y - 0.24, z + nz * (r + 0.35 + d)], [x + nx * r, y, z + nz * r], [x - nx * l, y, z - nz * l], [x - nx * (l + 0.35 + c), y - 0.24, z - nz * (l + 0.35 + c)]];
            }));
          }
        });
        for (const c of [GAUGE, -GAUGE]) this.line(pts, c, () => true, (run) => {
          for (let k = 0; k < run.length - 1; k += 24) {
            const part = run.slice(k, k + 25);
            lay(load, get(rails, part[0], strip), part.map(({ x, z, nx, nz }) => {
              const y = map.height(x - nx * c, z - nz * c) + 0.3, w = RAIL;
              return [[x + nx * w, y - 0.17, z + nz * w], [x + nx * w, y, z + nz * w], [x - nx * w, y, z - nz * w], [x - nx * w, y - 0.17, z - nz * w]];
            }));
          }
        });
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z);
          for (; next < run + l; next += SLEEPER) {
            const t = (next - run) / l, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, list = get(sleepers, { x, z }, (): THREE.Matrix4[] => []);
            const turn = 0.09 * (hash2(Math.round(x * 9), Math.round(z * 9), 64) - 0.5), drop = 0.03 * hash2(Math.round(x * 9), Math.round(z * 9), 65);
            list.push(new THREE.Matrix4().makeRotationY(alongX(b.x - a.x, b.z - a.z) + turn).setPosition(x, map.height(x, z) + 0.05 - drop, z));
            load?.ties.push({ of: list, from: list.length - 1, to: list.length });
          }
          run += l;
        }
      }
    }
    for (const [set, mat] of [[kerbs, this.stone], [rails, this.iron], [grooves, this.wood], [beds, this.bed]] as const) for (const [key, s] of set) {
      const mesh = this.mesh(s, mat);
      s.pos.length = s.nor.length = 0;
      this.bars.set(s, mesh);
      this.put(key, mesh);
    }
    for (const [key, list] of sleepers) {
      const mesh = this.planks(list);
      this.ties.set(list, mesh);
      this.put(key, mesh);
    }
  }
  private mesh(s: Strip, mat: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
    g.setIndex(s.index);
    if (mat === this.bed) g.setAttribute('uv', new THREE.Float32BufferAttribute(s.pos.flatMap((v, i) => (i % 3 === 0 ? [v / STONES, s.pos[i + 2] / STONES] : [])), 2));
    return new THREE.Mesh(g, mat);
  }
  load() {
    const { bed } = this, o = { repeat: true, flipY: false };
    for (const [slot, name, srgb] of [['map', 'mason_ballast', true], ['normalMap', 'mason_ballast_n', false]] as const)
      this.pack.texture(`props/${name}.webp`, { ...o, srgb }).then((x) => { bed[slot] = x; bed.needsUpdate = true; }, (e: unknown) => { console.warn(`${name} unavailable`, e); });
  }
  private planks(list: readonly THREE.Matrix4[]): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.18, 2.5), this.wood, list.length);
    list.forEach((x, i) => m.setMatrixAt(i, x));
    return m;
  }
  private pieces({ pts, over = [] }: Road): { pts: Pt[]; load: Load | null }[] {
    const loads = this.loads.filter(({ deck: d }) => over.some((s) => s.deckY === d.deckY && Math.hypot(s.x - d.x, s.z - d.z) < s.length / 2));
    const out: { pts: Pt[]; load: Load | null }[] = [{ pts: [pts[0]], load: null }];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], cuts = [0, 1], at = (t: number): Pt => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      for (const { deck: d } of loads) for (const e of [0.5, -0.5]) {
        const t = (e * d.length - along(d, a)) / (along(d, b) - along(d, a));
        if (t > 0 && t < 1 && Math.abs(across(d, at(t))) < d.width / 2) cuts.push(t);
      }
      cuts.sort((p, q) => p - q);
      for (let k = 1; k < cuts.length; k++) {
        if (cuts[k] - cuts[k - 1] < 1e-6) continue;
        const mid = at((cuts[k - 1] + cuts[k]) / 2), load = loads.find(({ deck: d }) => Math.abs(along(d, mid)) < d.length / 2 && Math.abs(across(d, mid)) < d.width / 2) ?? null;
        if (load !== out[out.length - 1]!.load) out.push({ pts: [at(cuts[k - 1]!)], load });
        out[out.length - 1]!.pts.push(at(cuts[k]!));
      }
    }
    return out;
  }
  private turn(l: Load) {
    l.gone = !l.gone;
    for (const { of, from, to } of l.bars) {
      const index = this.bars.get(of)!.geometry.index!;
      for (let i = from; i < to; i++) index.setX(i, l.gone ? 0 : of.index[i]);
      index.needsUpdate = true;
    }
    for (const { of, from, to } of l.ties) {
      const mesh = this.ties.get(of)!;
      for (let i = from; i < to; i++) mesh.setMatrixAt(i, l.gone ? NOWHERE : of[i]);
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (!l.track) return;
    if (!l.ends) this.tiles.push({ mesh: (l.ends = this.bent(l.deck, l.track)), x: l.deck.x, z: l.deck.z });
    if (l.gone) this.group.add(l.ends); else this.group.remove(l.ends);
  }
  private bent(d: Deck, track: [Pt, Pt]) {
    const s: Strip = { pos: [], nor: [], index: [] }, ties: THREE.Matrix4[] = [], rng = new Rng(d.prop.id), group = new THREE.Group(), Y = new THREE.Vector3(0, 1, 0);
    for (const [p, q] of [track, [track[1], track[0]]] as const) {
      const t = new THREE.Vector3(q.x - p.x, 0, q.z - p.z).normalize(), n = new THREE.Vector3(-t.z, 0, t.x), stay = STUMP[along(d, p) < 0 ? 0 : 1], foot = new THREE.Vector3(p.x, d.deckY, p.z);
      for (let u = SLEEPER / 2; u < stay; u += SLEEPER) ties.push(new THREE.Matrix4().makeBasis(t, Y, n).setPosition(foot.clone().addScaledVector(t, u).addScaledVector(Y, 0.05)));
      for (const c of [GAUGE, -GAUGE]) {
        const free = rng.range(1.5, 3.4), fall = rng.range(0.7, 1.35), side = rng.range(-0.35, 0.35), at = foot.clone().addScaledVector(n, c), rows: [number, number, number][][] = [];
        const row = (tip: number) => {
          const up = Y.clone().multiplyScalar(Math.cos(tip)).addScaledVector(t, Math.sin(tip)), f = (e: number, h: number) => at.clone().addScaledVector(n, e).addScaledVector(up, h).toArray();
          rows.push([f(RAIL, 0.13), f(RAIL, 0.3), f(-RAIL, 0.3), f(-RAIL, 0.13)]);
        };
        row(0);
        at.addScaledVector(t, stay);
        row(0);
        for (let i = 1; i <= 8; i++) {
          const tip = fall * (i / 8) ** 1.3, l = free / 8;
          at.addScaledVector(t, Math.cos(tip) * l).addScaledVector(Y, -Math.sin(tip) * l).addScaledVector(n, side * (i / 8) * l);
          row(tip);
          if (i !== 4 || c < 0) continue;
          const turn = new THREE.Matrix4().makeBasis(t.clone().multiplyScalar(Math.cos(tip)).addScaledVector(Y, -Math.sin(tip)), Y.clone().multiplyScalar(Math.cos(tip)).addScaledVector(t, Math.sin(tip)), n).multiply(new THREE.Matrix4().makeRotationX(rng.range(0.25, 0.6)));
          ties.push(turn.setPosition(at.clone().sub(new THREE.Vector3(0, -0.05, c).applyMatrix4(turn))));
        }
        bar(s, rows, 4);
        const o = s.pos.length / 3, out = t.clone().multiplyScalar(Math.cos(fall)).addScaledVector(Y, -Math.sin(fall)).toArray();
        for (const q of rows[rows.length - 1]!) { s.pos.push(...q); s.nor.push(...out); }
        s.index.push(o, o + 2, o + 1, o, o + 3, o + 2);
      }
    }
    for (const m of [this.mesh(s, this.iron), this.planks(ties)]) { m.receiveShadow = m.castShadow = true; group.add(m); }
    return group;
  }
  private put(key: string, mesh: THREE.Mesh) {
    const [i, j] = key.split(',').map(Number) as [number, number];
    mesh.receiveShadow = true;
    this.tiles.push({ mesh, x: (i + 0.5) * TILE, z: (j + 0.5) * TILE });
    this.group.add(mesh);
  }
  private kerbed(p: Pt) {
    const { n, cell, half } = this.map.core, i = Math.round((p.x + half) / cell), j = Math.round((p.z + half) / cell), o = (j * n + i) * 4;
    if (i < 0 || j < 0 || i >= n || j >= n) return false;
    const e = this.map.roadMap[o + 1] / 16 - 4;
    return (this.map.roadMap[o + 2] & ROAD_KERB) !== 0 && e > -0.75 * cell;
  }
  private line(pts: readonly Pt[], off: number, keep: (p: Pt) => boolean, out: (run: { x: number; z: number; nx: number; nz: number }[]) => void, step = 2): void {
    let run: { x: number; z: number; nx: number; nz: number }[] = [];
    const flush = (): void => { if (run.length > 1) out(run); run = []; };
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i], b = pts[i + 1], c = pts[Math.max(0, i - 1)], d = pts[Math.min(n - 1, i + 2)], steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step));
      for (let k = 0; k < steps + (i === n - 2 ? 1 : 0); k++) {
        const t = k / steps, tx = (b.x - c.x) * (1 - t) + (d.x - a.x) * t, tz = (b.z - c.z) * (1 - t) + (d.z - a.z) * t, l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l, p = { x: a.x + (b.x - a.x) * t + nx * off, z: a.z + (b.z - a.z) * t + nz * off, nx, nz };
        if (keep(p)) run.push(p); else flush();
      }
    }
    flush();
  }
  update(camera: THREE.PerspectiveCamera) {
    for (const l of this.loads) if (this.map.fallen(l.deck.prop.id) !== l.gone) this.turn(l);
    const reach = 420 * Math.max(1, 0.6 / Math.tan((camera.fov * Math.PI) / 360));
    for (const t of this.tiles) t.mesh.visible = Math.hypot(t.x - camera.position.x, t.z - camera.position.z) < reach + TILE * 0.7;
  }
  dispose() {
    for (const t of this.tiles) t.mesh.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.pack.dispose();
    for (const m of [this.stone, this.iron, this.wood, this.bed]) m.dispose();
  }
}
