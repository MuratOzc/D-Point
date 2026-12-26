import type { MapProp } from '../../src/world/types.ts';
import { KINDS } from '../../src/world/props/kinds.ts';
import type { GameMap } from '../../src/world/map.ts';

export interface Slot { kind: string; x: number; z: number; deep: number; }
export interface Stance { prop: MapProp; air: number; sunk: number; }

const WALLS = new Set(['wall', 'terrace', 'mudwall', 'stubwall', 'shard', 'drystone', 'fence', 'quayside', 'abutment']);
const STEP = 0.25, REACH = 4.5, WIDE = 4;

function ditch(y: readonly number[], skip: (i: number) => boolean) {
  const w = Math.round(WIDE / STEP);
  let deep = 0;
  for (let i = 1; i < y.length - 1; i++) {
    if (skip(i)) continue;
    for (let l = 2; l <= w - 2; l += 2) {
      let a = -Infinity, b = -Infinity;
      for (let k = Math.max(0, i - l); k < i; k++) a = Math.max(a, y[k]);
      for (let k = i + 1; k <= Math.min(y.length - 1, i + w - l); k++) b = Math.max(b, y[k]);
      deep = Math.max(deep, Math.min(a, b) - y[i]);
    }
  }
  return deep;
}

export function slots(m: GameMap, min = 0.4): { found: Slot[]; samples: number } {
  const found: Slot[] = [], n = Math.round(REACH / STEP);
  let samples = 0, run: Slot[] = [];
  const side = (kind: string, x: number, z: number, nx: number, nz: number, inside: number, floor: number | null) => {
    const top = m.height(x, z, -Infinity) + 6, y: number[] = [];
    if (top - 6 < m.waterLevel) return;
    samples++;
    for (let i = -n; i <= n; i++) { const d = i * STEP; y.push(floor !== null && d < 0 ? floor : m.height(x + nx * d, z + nz * d, top)); }
    const deep = ditch(y, (i) => (floor !== null ? i < n : Math.abs(i - n) * STEP < inside));
    if (deep <= min) { run = []; return; }
    if (run.length && Math.hypot(run.at(-1)!.x - x, run.at(-1)!.z - z) > 1.6) run = [];
    run.push({ kind, x, z, deep });
    if (run.length === 3) found.push(...run); else if (run.length > 3) found.push(run.at(-1)!);
  };
  for (const p of m.props) {
    if (!WALLS.has(p.kind) || p.part || Math.max(Math.abs(p.x), Math.abs(p.z)) > m.groundHalf) continue;
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    for (let u = -p.half[0] + 0.5; u <= p.half[0] - 0.4; u += 1.5) side(p.kind, p.x + c * u, p.z - s * u, s, c, p.half[2] + 0.05, null);
  }
  for (const b of m.buildings ?? []) for (const g of b.shape.grounds) for (const [ax, az, half, out] of [[0, 1, g.w / 2, g.d / 2], [0, -1, g.w / 2, g.d / 2], [1, 0, g.d / 2, g.w / 2], [-1, 0, g.d / 2, g.w / 2]] as const) {
    for (let e = -half + 0.5; e <= half - 0.4; e += 1.5) {
      const lx = g.x + ax * out + (az ? e : 0), lz = g.z + az * out + (ax ? e : 0);
      side('house', b.x + b.c * lx + b.s * lz, b.z - b.s * lx + b.c * lz, b.c * ax + b.s * az, b.c * az - b.s * ax, 0, b.y);
    }
  }
  return { found, samples };
}

const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] as const;
export function stances(m: GameMap): Stance[] {
  const out: Stance[] = [], near: MapProp[] = [];
  for (const p of m.props) {
    if (p.part || p.deck || p.kind === 'rug' || Math.max(Math.abs(p.x), Math.abs(p.z)) > m.groundHalf) continue;
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), slim = KINDS[p.kind].leafy ? 0.2 : p.kind === 'rock' || p.kind === 'tetrapod' ? 0.6 : 1, hx = Math.max(0, p.half[0] - 0.1) * slim, hz = Math.max(0, p.half[2] - 0.1) * slim;
    let air = 0;
    for (const [a, b] of CORNERS) {
      const u = a * hx, v = b * hz, y = p.y + (p.lean ? p.lean[0] * u + p.lean[1] * v : 0);
      air = Math.max(air, y - Math.max(m.waterLevel, m.height(p.x + c * u + s * v, p.z - s * u + c * v, y + 1)));
    }
    if (air > 0.05) for (const q of m.queryProps(p.x, p.z, Math.max(hx, hz), near)) {
      const top = q.y + 2 * q.half[1], dx = p.x - q.x, dz = p.z - q.z, qc = Math.cos(q.yaw), qs = Math.sin(q.yaw);
      if (q !== p && q.y < p.y && top > p.y - 0.3 && Math.abs(dx * qc - dz * qs) < q.half[0] + 0.3 && Math.abs(dx * qs + dz * qc) < q.half[2] + 0.3) air = Math.max(0, p.y - top);
    }
    out.push({ prop: p, air, sunk: Math.max(0, m.height(p.x, p.z, p.y + 1) - p.y) });
  }
  return out;
}

export interface Footing { name: string; x: number; z: number; air: number; poke: number; }
export function footings(m: GameMap): Footing[] {
  const out: Footing[] = [];
  for (const b of m.buildings ?? []) for (const g of b.shape.grounds) {
    if (b.rubble) continue;
    const f: Footing = { name: b.shape.name, x: b.x + b.c * g.x + b.s * g.z, z: b.z - b.s * g.x + b.c * g.z, air: 0, poke: 0 }, nx = Math.ceil(g.w), nz = Math.ceil(g.d);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const u = (i / nx - 0.5) * (g.w - 0.1), v = (j / nz - 0.5) * (g.d - 0.1);
      if (g.round && Math.hypot(u, v) > Math.min(g.w, g.d) / 2) continue;
      const at = (k: number, y: number) => { const lx = g.x + u * k, lz = g.z + v * k; return m.height(b.x + b.c * lx + b.s * lz, b.z - b.s * lx + b.c * lz, y) - b.y; };
      if (i === 0 || j === 0 || i === nx || j === nz) f.air = Math.max(f.air, -at(1 + 0.5 / Math.min(g.w, g.d), b.y));
      f.poke = Math.max(f.poke, at(1, -Infinity));
    }
    out.push(f);
  }
  return out;
}
