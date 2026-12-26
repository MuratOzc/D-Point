import { local, smooth, type Pt } from '../terrain/grid.ts';
import type { Terrain } from '../terrain/relief.ts';
import type { Scatter } from './scatter.ts';

export interface Plot extends Pt { yaw: number; hx: number; hz: number; }

const WORN = 0.35, TRACK = [1.8, 4.2] as const;
function tread(t: Terrain, p: Pt, r: number, how: (dx: number, dz: number) => number) {
  const { n, cell, half } = t.g;
  for (let j = Math.max(0, Math.ceil((p.z - r + half) / cell)); j < n && j * cell - half < p.z + r; j++) for (let i = Math.max(0, Math.ceil((p.x - r + half) / cell)); i < n && i * cell - half < p.x + r; i++) {
    const o = j * n + i, v = how(i * cell - half - p.x, j * cell - half - p.z);
    if (v > (t.trod.get(o) ?? 0)) t.trod.set(o, v);
  }
}

export function levelPlot(t: Terrain, { x, z, yaw, hx, hz }: Plot, soft = 10): void {
  let sum = 0, n = 0;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const p = local(x, z, yaw, (i / 2) * hx, (j / 2) * hz); sum += t.at(p.x, p.z); n++; }
  t.pad(x, z, yaw, hx + 1.5, hz + 1.5, soft, sum / n);
  tread(t, { x, z }, Math.hypot(hx, hz) + 1, (dx, dz) => (Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < hx + 1 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < hz + 1 ? WORN : 0));
}

const STEP = 2.5, FAR = 240;
export function trackFrom(s: Scatter, { x, z, yaw, hz }: Plot): boolean {
  const gate = local(x, z, yaw, 0, hz + 0.5), from = local(x, z, yaw, 0, hz + 5), out = local(x, z, yaw, 0, hz + 12), ends: { p: Pt; d: number }[] = [];
  for (const r of s.plan.roads) {
    if (r.kind === 'rail') continue;
    for (const p of r.pts) { const d = Math.hypot(p.x - out.x, p.z - out.z); if (d < FAR) ends.push({ p, d }); }
  }
  ends.sort((a, b) => a.d - b.d);
  for (const steep of [0.3, 0.55]) for (let k = 0; k < ends.length; k += 1 + (k >> 3)) {
    const { p, d } = ends[k], n = Math.ceil((d + 7) / STEP), line = [gate, local(x, z, yaw, 0, hz + 2.7)];
    let open = true;
    for (let i = 0; i <= n && open; i++) {
      const t = i / n, a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t, q = { x: a * from.x + b * out.x + c * p.x, z: a * from.z + b * out.z + c * p.z };
      if (s.t.edge(q.x, q.z) < 0.4) break;
      open = s.dry(q.x, q.z, 4) && !s.taken(q.x, q.z) && (i * STEP < 9 || s.t.slope(q.x, q.z) < steep);
      line.push(q);
    }
    if (!open) continue;
    for (const q of line) {
      s.mark(q.x, q.z, 0, 1.2, 1.2);
      tread(s.t, q, TRACK[1], (dx, dz) => 1 - smooth(TRACK[0], TRACK[1], Math.hypot(dx, dz)));
    }
    return true;
  }
  return false;
}
