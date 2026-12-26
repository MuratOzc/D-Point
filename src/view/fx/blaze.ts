import type { MapProp } from '../../world/types.ts';
import { sparks } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { frame, some, type FxStage } from './stage.ts';

const FAR_M = 1600, FLAMES_M = 700, KINDLES_S = 7, DIES_S = 4;
const FLAMES = 95, SMOKE = 30;

interface Fire { p: MapProp; since: number; d: number; k: number; }

export class Blazes {
  private readonly since = new Map<number, number>();
  private readonly near: Fire[] = [];
  update(s: FxStage, dt: number, burning: ReadonlyMap<number, number>, gone: ReadonlySet<number>, now: number) {
    if (!burning.size) { this.since.clear(); return; }
    const { near } = this;
    near.length = 0;
    let flames = 0, smoke = 0, sizeAll = 0;
    for (const [id, until] of burning) {
      const p = s.map.props[id];
      if (!p || now >= until || gone.has(id)) continue;
      let since = this.since.get(id);
      if (since === undefined) this.since.set(id, (since = now));
      const d = Math.hypot(p.x - s.cam.x, p.y - s.cam.y, p.z - s.cam.z), k = Math.min(1, (now - since + 0.8) / KINDLES_S, Math.max(0.1, (until - now) / DIES_S));
      if (d > FAR_M) continue;
      near.push({ p, since, d, k });
      sizeAll++;
      if (d < FLAMES_M) flames += k;
      smoke += k;
    }
    for (const id of this.since.keys()) if (!burning.has(id)) this.since.delete(id);
    if (!sizeAll) return;
    const perFlame = Math.min(6, (FLAMES * s.density) / Math.max(flames, 1)), perSmoke = Math.min(1.5, (SMOKE * Math.max(0.4, s.density)) / Math.max(smoke, 1)), crowd = Math.min(2, 1 + sizeAll / 40);
    for (const f of near) {
      if (f.d < FLAMES_M) for (let n = some(perFlame * f.k * dt * (f.d > 250 ? 0.5 : 1)); n > 0; n--) this.flame(s, f);
      for (let n = some(perSmoke * f.k * dt); n > 0; n--) this.smoke(s, f, crowd);
    }
    near.sort((a, b) => a.d - b.d);
    for (const { p, d, k } of near.slice(0, 2)) if (d < 220) {
      const y = p.y + 2 * p.half[1] * 0.7, w = p.id * 1.7;
      s.li.flash(p.x, y + 0.6, p.z, 70 * k * (1 + 0.3 * Math.sin(s.time * 11 + w) + 0.22 * Math.sin(s.time * 27 + w * 3)), 20, 5, s.cam, 1, 0.42, 0.12, -1 - p.id);
      if (d < 120) s.ds.haze(p.x, y + 0.8, p.z, 0, 1, 0, 2.4, 1.6, 1.2 * k);
    }
  }
  private spot(p: MapProp, up: number): [number, number, number] {
    const a = srand() * p.half[0], b = srand() * p.half[2], c = Math.cos(p.yaw), e = Math.sin(p.yaw);
    return [p.x + a * c + b * e, p.y + 2 * p.half[1] * up + (p.slope ?? 0) * b, p.z - a * e + b * c];
  }
  private flame(s: FxStage, { p, k }: Fire) {
    const [x, y, z] = this.spot(p, Math.random() ** 1.5 * 0.9), w = rand(0.55, 1.25) * (0.5 + 0.6 * k), tx = srand() * 0.12 + s.sp.wind.x * 0.05, tz = srand() * 0.12 + s.sp.wind.z * 0.05;
    s.sp.add(LIT, x + tx * w * 0.9, y + w * 0.8, z + tz * w * 0.9, rand(0.8, 1.7), 2).size(w * 0.8, w * 1.1, 1).move(0).rgb(0.05, 0.04, 0.035).fade(1, 0.22, 0.6).fire(rand(0.9, 1.25), 0.12, 0.35).tile(Math.random() < 0.5 ? 'flame' : 'flame2', rand(20, 28), rand(0, 20)).along(tx, 1, tz, rand(0.95, 1.4)).soft(0.35);
    if (Math.random() < 0.12) { frame(0, 1, 0); sparks(s, x, y + 0.5, z, 1.5 / s.density, 3.5, 0.6, 2, 0.01); }
  }
  private smoke(s: FxStage, { p, d, k }: Fire, crowd: number) {
    const [x, y, z] = this.spot(p, rand(0.7, 1)), sm = rand(0.7, 1.4), w = rand(0.9, 1.5) * (0.6 + 0.4 * k) * crowd * Math.max(1, Math.sqrt(0.6 / s.density)) * (d > 600 ? 1.4 : 1), life = rand(12, 24);
    s.sp.add(LIT, x, y + 0.5, z, life, 2).vel(srand() * 0.3, rand(2.2, 3.8), srand() * 0.3).size(w * 0.7, w * rand(5, 8), 1.3).move(0.3, 1.3, 0.95, 0.6).rgb(0.075 * sm, 0.064 * sm, 0.053 * sm).rgbEnd(0.2 * sm, 0.185 * sm, 0.165 * sm).fade(0.95 * (0.5 + 0.5 * k), 0.04, 0.3).fire(rand(0.25, 0.55) * k, 2.6).tile(Math.random() < 0.5 ? 'billow' : 'billow2').spin(srand() * 0.16);
  }
}
