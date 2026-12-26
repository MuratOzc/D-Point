import { Vector3 } from 'three';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { headingTo, type Ctx } from './context.ts';
import type { Driver } from './driver.ts';

const eye = new Vector3(), to = new Vector3();
interface Pt { x: number; z: number; }

export class CoverSearch {
  spot: Pt | null = null;
  at = -99;
  private tried = 0;
  private best: { p: Pt; score: number } | null = null;

  find(c: Ctx<GroundDef>, k: { pos: Vector3 }, driver: Pick<Driver, 'passable'>, arc: number) {
    const { me, now, map } = c;
    if (this.spot && now - this.at < 9) return this.spot;
    if (now - this.at > 9) { this.spot = null; this.best = null; this.tried = 0; this.at = now; }
    if (this.tried >= 14) return this.spot;
    eye.copy(k.pos).setY(k.pos.y + 2.3);
    const away = headingTo(k.pos, me.pos);
    for (let i = 0; i < 2 && this.tried < 14 && c.board.rays > 0; i++) {
      this.tried++;
      const a = away + c.rng.range(-1.9, 1.9) * (arc ? arc / 1.9 : 1), r = c.rng.range(9, 42), x = me.pos.x + Math.sin(a) * r, z = me.pos.z + Math.cos(a) * r, h = map.height(x, z);
      if (h < map.waterLevel + 0.2 || !driver.passable(c, x, z) || map.queryProps(x, z, c.def.dims[2] * 0.55, []).some((p) => (p.part || p.crushT > c.def.massT) && !c.world.destroyed.has(p.id))) continue;
      c.board.rays--;
      to.set(x, h + c.def.dims[1] * 0.9, z);
      const low = !map.visible(eye, to, c.world.destroyed);
      if (!low) continue;
      const s = -r * 0.05 + c.rng.next() * 0.3;
      if (!this.best || s > this.best.score) this.best = { p: { x, z }, score: s };
    }
    if (this.tried >= 14 || (this.best && this.tried >= 6)) { this.spot = this.best?.p ?? null; this.tried = 14; }
    return this.spot;
  }
}
