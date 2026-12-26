import type { GroundDef } from '../../core/types/vehicles.ts';
import type { MapProp } from '../../world/types.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { edgesOf, railsOf, type Edges } from '../../world/props/shape.ts';
import { steersRound } from '../match/structures.ts';
import { flatDist, yawOf, type Ctx } from './context.ts';

export const MARGIN = 0.4;
const PUSH_T = 4.4;
const props: MapProp[] = [];

interface Block { e: Edges; x: number; z: number; r: number; from: number; soft: boolean; }
interface Disc { x: number; z: number; vx: number; vz: number; r: number; from: number; }
interface Spot { x: number; z: number; yaw: number; }

export class SledHazards {
  half = 1;
  margin = MARGIN;
  bumps = 0;
  private readonly blocks: Block[] = [];
  private readonly discs: Disc[] = [];
  private readonly snags: { x: number; z: number; until: number }[] = [];

  look(c: Ctx<GroundDef>, reach: number) {
    const { me, map, def } = c, s = Math.sin(yawOf(me)), k = Math.cos(yawOf(me));
    this.half = def.dims[0] / 2;
    this.blocks.length = this.discs.length = 0;
    const cx = me.pos.x + s * reach * 0.35, cz = me.pos.z + k * reach * 0.35, round = reach * 0.75 + 5;
    for (const p of map.queryProps(cx, cz, round, props)) {
      if (c.world.destroyed.has(p.id)) continue;
      if (p.deck && Math.abs(p.y + 2 * p.half[1] - me.pos.y) < 3) { for (const { e, x, z, r } of railsOf(p)) if (Math.hypot(x - cx, z - cz) < round + r) this.blocks.push({ e, x, z, r: r + 0.5, from: 0, soft: false }); continue; }
      if (!steersRound(p, me, def) || p.y + 2 * p.half[1] < map.height(p.x, p.z, me.pos.y + 1.5) + 0.3) continue;
      const soft = !p.part && p.crushT <= PUSH_T;
      for (const e of edgesOf(p, p.deck ? map.height(p.x, p.z, -Infinity) : p.y)) this.blocks.push({ e, x: p.x, z: p.z, r: Math.hypot(p.half[0], p.half[2]) + 0.5, from: 0, soft });
    }
    const add = (v: VehicleState) => {
      if (v === me || flatDist(v.pos, me.pos) > reach + 14) return;
      const d = getDef(v.defId), yaw = yawOf(v), arm = d.dims[2] / 2 - d.dims[0] / 2;
      for (const q of [-1, 0, 1]) this.discs.push({ x: v.pos.x + Math.sin(yaw) * arm * q, z: v.pos.z + Math.cos(yaw) * arm * q, vx: v.alive ? v.vel.x : 0, vz: v.alive ? v.vel.z : 0, r: d.dims[0] / 2 + 0.2, from: 0 });
    };
    for (const v of c.board.ground.blue) add(v);
    for (const v of c.board.ground.red) add(v);
    for (const v of c.board.wrecks) add(v);
    for (const q of this.snags) if (q.until > c.now) this.discs.push({ x: q.x, z: q.z, vx: 0, vz: 0, r: 0.8, from: 0 });
  }
  gapTo(r: Spot, half: number, t: number, first: boolean) {
    let worst = 9;
    const s = Math.sin(r.yaw), k = Math.cos(r.yaw);
    for (const b of this.blocks) {
      if (!first && (r.x - b.x) ** 2 + (r.z - b.z) ** 2 > (b.r + half + 2) ** 2) continue;
      let gap = 99;
      for (let q = -1; q <= 1; q++) {
        const x = r.x + s * half * q, z = r.z + k * half * q;
        let out = -99;
        for (let i = 0; i < b.e.length; i += 3) out = Math.max(out, b.e[i] * x + b.e[i + 1] * z - b.e[i + 2]);
        gap = Math.min(gap, out);
      }
      if (first) b.from = gap; else if (gap < Math.min(this.half + this.margin, b.from - 0.04)) { if (b.soft) this.bumps++; else worst = Math.min(worst, 0); }
    }
    for (const d of this.discs) {
      const x = d.x + d.vx * Math.min(t, 1.5), z = d.z + d.vz * Math.min(t, 1.5), gap = Math.min(Math.hypot(r.x + s * half - x, r.z + k * half - z), Math.hypot(r.x - x, r.z - z), Math.hypot(r.x - s * half - x, r.z - k * half - z)) - d.r;
      if (first) d.from = gap; else if (gap < Math.min(this.half + this.margin, d.from - 0.04)) worst = Math.min(worst, 0);
    }
    return worst;
  }
  snag({ me, def, now }: Ctx<GroundDef>, dir: number) {
    const yaw = yawOf(me), arm = dir * (def.dims[2] / 2 + 0.6);
    this.snags.push({ x: me.pos.x + Math.sin(yaw) * arm, z: me.pos.z + Math.cos(yaw) * arm, until: now + 40 });
    if (this.snags.length > 6) this.snags.shift();
  }
  forget() { this.snags.length = 0; }
}
