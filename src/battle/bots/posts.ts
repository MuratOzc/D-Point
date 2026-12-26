import type { GroundDef } from '../../core/types/vehicles.ts';
import type { Spot } from './board.ts';
import { flatDist, type Ctx } from './context.ts';
import type { Gunner } from './gunner.ts';
import type { Senses } from './senses.ts';

interface Pt { x: number; z: number; }

export class Posts {
  private slot: Pt | null = null;
  private slotSite = -1;
  private spot: Spot | null = null;
  private spotAt = 0;
  private spotShots = 0;
  private readonly senses: Senses;
  private readonly gunner: Gunner;
  private readonly arc: number;
  private readonly nerve: number;
  constructor(senses: Senses, gunner: Gunner, arc: number, nerve: number) {
    this.senses = senses;
    this.gunner = gunner;
    this.arc = arc;
    this.nerve = nerve;
  }
  leave(c: Ctx) {
    this.releaseSpot(c);
    this.slot = null;
  }
  releaseSpot(c: Ctx): void {
    if (this.spot?.takenBy === c.me.id) this.spot.takenBy = 0;
    this.spot = null;
  }
  siteSlot(c: Ctx<GroundDef>, site: number) {
    const z = c.world.zones[site];
    if (this.slot && this.slotSite === site) return this.slot;
    let best: Pt = z, bestScore = -1e9;
    for (let i = 0; i < 10; i++) {
      const a = c.rng.next() * Math.PI * 2, r = z.radius * Math.sqrt(c.rng.range(0.03, 0.55)), p = { x: z.x + Math.sin(a) * r, z: z.z + Math.cos(a) * r };
      let s = c.rng.next() * 6 + (this.arc ? homeward(c, z, p) * 0.4 : 0);
      if (c.map.queryProps(p.x, p.z, c.def.dims[2] * 0.6, []).some((b) => (b.part || b.crushT > c.def.massT) && !b.deck && !c.world.destroyed.has(b.id))) s -= 40;
      if (c.map.height(p.x, p.z) < c.map.waterLevel + 0.2) s -= 40;
      for (const v of c.board.ground[c.me.team]) if (v !== c.me) s -= Math.max(0, 22 - flatDist(v.pos, p));
      for (const w of c.board.wrecks) s -= Math.max(0, 12 - flatDist(w.pos, p)) * 2;
      if (s > bestScore) { bestScore = s; best = p; }
    }
    this.slot = best;
    this.slotSite = site;
    return best;
  }
  overwatch(c: Ctx<GroundDef>, site: number): Pt | null {
    const { me, now, world } = c;
    if (this.spot && (now - this.spotAt > 75 || this.gunner.shots - this.spotShots > 4 || (now - this.senses.hitAt < 2 && now - this.spotAt > 8))) {
      if (flatDist(this.spot, me.pos) < 25) this.releaseSpot(c);
    }
    if (this.spot) return this.spot;
    const list = c.board.overwatch[me.team][site] ?? [];
    let best: Spot | null = null, bestScore = -1e9;
    for (const s of list) {
      if (s.takenBy && s.takenBy !== me.id && world.vehicles.get(s.takenBy)?.alive) continue;
      const score = s.score - flatDist(s, me.pos) / 700 + c.rng.next() * 0.8 - (flatDist(s, me.pos) < 30 ? 1.5 : 0);
      if (score > bestScore) { bestScore = score; best = s; }
    }
    if (!best) return null;
    best.takenBy = me.id;
    this.spot = best;
    this.spotAt = now;
    this.spotShots = this.gunner.shots;
    return best;
  }
  flakPost(c: Ctx<GroundDef>, site: number) {
    if (this.slot && this.slotSite === site) return this.slot;
    const z = c.world.zones[site], home = c.map.spawns[c.me.team].ground[1] ?? c.map.spawns[c.me.team].ground[0];
    const dx = home.x - z.x, dz = home.z - z.z, l = Math.hypot(dx, dz) || 1, back = 260 + this.nerve * 160;
    let best: Pt = z, bestScore = -1e9;
    for (let i = 0; i < 8; i++) {
      const p = { x: z.x + (dx / l) * back + c.rng.range(-110, 110), z: z.z + (dz / l) * back + c.rng.range(-70, 70) };
      const h = c.map.height(p.x, p.z), s = (h < c.map.waterLevel + 0.5 ? -99 : 0) + h * 0.05 - c.map.queryProps(p.x, p.z, 12, []).length * 0.6 + c.rng.next();
      if (s > bestScore) { bestScore = s; best = p; }
    }
    this.slot = best;
    this.slotSite = site;
    return best;
  }
}
function homeward(c: Ctx, z: Pt, p: Pt) {
  const home = c.map.spawns[c.me.team].ground[1] ?? c.map.spawns[c.me.team].ground[0], l = flatDist(home, z) || 1;
  return ((p.x - z.x) * (home.x - z.x) + (p.z - z.z) * (home.z - z.z)) / l;
}
