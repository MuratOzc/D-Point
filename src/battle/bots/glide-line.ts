import { G, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { underSkis, type Snowcraft } from '../ground/airscrew.ts';
import { groundSpec, surfaceOf, type GroundSpec, type Surface } from '../ground/spec.ts';
import type { Ctx } from './context.ts';

export const GAP = 2, RADIUS = 8.5;
const BEND = 4;
interface Pt { x: number; z: number; }

export class SledLine {
  xs: number[] = [];
  zs: number[] = [];
  vs: number[] = [];

  lay(c: Ctx<GroundDef>, path: Pt[], through: boolean) {
    const xs = [path[0].x], zs = [path[0].z];
    let need = GAP;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z);
      let d = need;
      for (; d <= l; d += GAP) { xs.push(a.x + ((b.x - a.x) * d) / l); zs.push(a.z + ((b.z - a.z) * d) / l); }
      need = d - l;
    }
    const n = xs.length;
    for (let pass = 0; pass < 3; pass++) for (let i = 1, px = xs[0], pz = zs[0]; i < n - 1; i++) {
      const x = xs[i], z = zs[i];
      xs[i] = (px + 2 * x + xs[i + 1]) / 4;
      zs[i] = (pz + 2 * z + zs[i + 1]) / 4;
      px = x; pz = z;
    }
    const vs = new Array<number>(n), top = c.def.topKmh / 3.6, spec = groundSpec(c.def);
    let y = c.me.pos.y, on = under(c, xs[0], zs[0], y);
    const stops = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      y = c.map.height(xs[i], zs[i], y + 1.5);
      if (i % 3 === 0) on = under(c, xs[i], zs[i], y);
      const a = Math.max(0, i - BEND), b = Math.min(n - 1, i + BEND);
      const bend = i > 0 && i < n - 1 ? Math.abs(wrapPi(Math.atan2(xs[b] - xs[i], zs[b] - zs[i]) - Math.atan2(xs[i] - xs[a], zs[i] - zs[a]))) / (BEND * GAP) : 0;
      vs[i] = Math.min(top, Math.sqrt(holdOf(c.def, spec, on) / Math.max(1e-4, Math.min(bend, 1 / RADIUS))));
      stops[i] = stopOf(c.def, spec, on);
    }
    vs[n - 1] = Math.min(vs[n - 1], through ? top : 1.5);
    for (let i = n - 2; i >= 0; i--) vs[i] = Math.min(vs[i], Math.sqrt(vs[i + 1] ** 2 + 2 * stops[i] * GAP));
    this.xs = xs; this.zs = zs; this.vs = vs;
  }
  near(x: number, z: number, from: number, span: number) {
    let best = from, dist = 1e9;
    for (let i = from, end = Math.min(this.xs.length, from + span); i < end; i++) {
      const d = (this.xs[i] - x) ** 2 + (this.zs[i] - z) ** 2;
      if (d < dist) { dist = d; best = i; }
    }
    return best;
  }
}
export function under(c: Ctx<GroundDef>, x: number, z: number, y: number) { const k = c.map.surface(x, z, y); return c.def.skis ? underSkis(k) : surfaceOf(k); }
export const holdOf = (def: GroundDef, spec: GroundSpec, on: Surface) => (def.skis ? (on as Snowcraft).edge * 1.15 : Math.min((spec.lateral * on.grip) / 0.78, on.grip * G) * 0.85);
export const stopOf = (_: GroundDef, spec: GroundSpec, on: Surface) => Math.min(on.grip * G, spec.brake + on.roll * G) * 0.75;
