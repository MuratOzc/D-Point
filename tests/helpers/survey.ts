import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Rng } from '../../src/core/math.ts';
import type { MapId, Team } from '../../src/core/types/ids.ts';
import type { MapProp } from '../../src/world/types.ts';
import { createMap, type GameMap } from './maps.ts';

export interface Pt { x: number; z: number; }
export const TEAMS: readonly Team[] = ['blue', 'red'], NONE: ReadonlySet<number> = new Set<number>();

export function mapsOf(id: MapId): (seed: number) => Promise<GameMap> {
  const maps = new Map<number, Promise<GameMap>>();
  return (s) => {
    let m = maps.get(s);
    if (!m) maps.set(s, (m = createMap(id, s)));
    return m;
  };
}
const digest = (a: ArrayLike<number>) => { let h = 2166136261; for (let i = 0; i < a.length; i += 7) h = Math.imul(h ^ Math.round(a[i] * 1000), 16777619); return h >>> 0; };
export function repeats(a: GameMap, b: GameMap, other?: GameMap): void {
  const placed = (m: GameMap) => m.props.map((p) => [p.kind, p.x, p.y, p.z, p.yaw]);
  for (const k of ['core', 'coarse'] as const) assert.equal(digest(a[k].data), digest(b[k].data), k);
  assert.equal(digest(a.roadMap), digest(b.roadMap));
  assert.deepEqual(placed(a), placed(b));
  if (other) assert.notEqual(digest(a.core.data), digest(other.core.data));
}

export const long = (path: readonly Pt[]): number => path.reduce((l, q, i) => (i ? l + Math.hypot(q.x - path[i - 1].x, q.z - path[i - 1].z) : 0), 0);
export function roadAt(m: GameMap, x: number, z: number): { kind: number; edge: number } {
  const { n, cell, half } = m.core, o = (Math.round((z + half) / cell) * n + Math.round((x + half) / cell)) * 4;
  return { kind: m.roadMap[o + 2], edge: m.roadMap[o + 1] };
}
type Road = ReturnType<typeof roadAt>;
const metresPerS = (r: Road) => (r.kind && r.edge < 80 ? 11 : 7);
function drive(m: GameMap, from: Pt, path: readonly Pt[], pace: (r: Road) => number) {
  let t = 0, p = from;
  for (const q of path) {
    const l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.round(l / 4));
    for (let k = 0; k < n; k++) t += l / n / pace(roadAt(m, p.x + ((q.x - p.x) * (k + 0.5)) / n, p.z + ((q.z - p.z) * (k + 0.5)) / n));
    p = q;
  }
  return t;
}
export function fairWays(m: GameMap, tag: string, [lo, hi]: readonly [number, number], o: { pace?: (r: Road) => number; of?: (times: number[]) => number; check?: (from: Pt, path: readonly Pt[]) => void } = {}): void {
  for (const z of m.zones) {
    const [blue, red] = TEAMS.map((t) => (o.of ?? ((s) => Math.min(...s)))(m.spawns[t].ground.map((p) => {
      const path = m.findPath(p.x, p.z, z.x, z.z), end = path.at(-1)!;
      assert.ok(Math.hypot(end.x - z.x, end.z - z.z) < 25, `${tag}: ${t} cannot reach ${z.id}`);
      o.check?.(p, path);
      return drive(m, p, path, o.pace ?? metresPerS);
    }))), r = blue / red;
    console.log(`${tag} ${z.id}: blue ${blue.toFixed(0)} s, red ${red.toFixed(0)} s`);
    assert.ok(r > lo && r < hi, `${tag} site ${z.id}: ratio ${r.toFixed(3)}`);
  }
}

export function goodStarts(m: GameMap, tag: string, dry = m.waterLevel + 1.5, half = 20): void {
  const n = new Vector3(), out: MapProp[] = [];
  for (const t of TEAMS) {
    for (const p of m.spawns[t].ground) {
      for (let dx = -40; dx <= 40; dx += 8) for (let dz = -20; dz <= 20; dz += 8) {
        assert.ok(m.height(p.x + dx, p.z + dz) > dry, `${tag} ${t} wet at ${p.x + dx},${p.z + dz}`);
        assert.ok(m.normal(p.x + dx, p.z + dz, n).y > 0.98, `${tag} ${t} slope at ${p.x + dx},${p.z + dz}: ${n.y}`);
      }
      assert.equal(m.queryProps(p.x, p.z, 34, out).length, 0);
    }
    const f = m.spawns[t].airfield, y0 = m.height(f.x, f.z);
    for (let d = -f.length / 2; d <= f.length / 2; d += 20) for (const w of [-half, 0, half]) assert.ok(Math.abs(m.height(f.x + w, f.z + d) - y0) < 0.25, `${tag}: runway bump ${m.height(f.x + w, f.z + d) - y0}`);
  }
}
export function hiddenStarts(m: GameMap, tag: string): void {
  const at = (x: number, z: number, h: number) => new Vector3(x, m.height(x, z) + h, z), open: string[] = [];
  TEAMS.forEach((t, i) => { for (const p of m.spawns[t].ground) for (const q of [...m.zones, ...m.spawns[TEAMS[1 - i]].ground]) for (const [dx, dz] of [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]]) if (m.visible(at(q.x + dx, q.z + dz, 2.5), at(p.x, p.z, 2.2), NONE)) open.push(`${t} ${p.x},${p.z} from ${q.x + dx},${q.z + dz}`); });
  assert.deepEqual(open, [], tag);
}

export function bareGround(m: GameMap, x: number, z: number): number {
  if (Math.abs(x) >= 2176 || Math.abs(z) >= 2176) return m.height(x, z);
  const { n, data } = m.core, fx = (x + 2176) / 2, fz = (z + 2176) / 2, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * n + i;
  return (data[o] * (1 - u) + data[o + 1] * u) * (1 - v) + (data[o + n] * (1 - u) + data[o + n + 1] * u) * v;
}
export function exactRays(m: GameMap, tries: number, least: number): void {
  const rng = new Rng(3), from = new Vector3(), dir = new Vector3(), max = 2500;
  let hits = 0;
  for (let k = 0; k < tries; k++) {
    const x = rng.range(-2600, 2600), z = rng.range(-2600, 2600), a = rng.range(0, 6.283);
    from.set(x, m.height(x, z) + rng.range(1.5, 60), z);
    dir.set(Math.cos(a), rng.range(-0.12, 0.05), Math.sin(a)).normalize();
    const t = m.raycastTerrain(from, dir, max), over = (d: number) => from.y + dir.y * d - bareGround(m, from.x + dir.x * d, from.z + dir.z * d);
    let ref = -1;
    for (let d = 0; d <= (t < 0 ? max : t + 1); d += 0.5) if (over(d) < -0.02) { ref = d; break; }
    if (t < 0) assert.equal(ref, -1, `missed a hit at ${ref}`);
    else { hits++; assert.ok(Math.abs(over(t)) < 0.06 && (ref < 0 || ref > t - 0.6), `hit at ${t}, ground pierced at ${ref}, gap ${over(t)}`); }
  }
  assert.ok(hits > least);
}
export function alongRoads(m: GameMap, covers: (p: MapProp) => boolean): { n: number; bare: number; covered: number } {
  const out: MapProp[] = [];
  let n = 0, bare = 0, covered = 0;
  for (const r of m.roads) {
    let run = 100;
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i];
      run += Math.hypot(b.x - a.x, b.z - a.z);
      if (run < 100) continue;
      run = 0;
      n++;
      const near = m.queryProps(b.x, b.z, 50, out);
      if (new Set(near.map((p) => p.kind)).size < 3) bare++;
      if (near.some(covers)) covered++;
    }
  }
  assert.ok(bare / n < 0.05 && covered / n > 0.9, `${bare} bare, ${covered} covered of ${n}`);
  return { n, bare, covered };
}
