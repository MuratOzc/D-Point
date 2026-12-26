import { clamp, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { floorAt, type Airframe } from './airframe.ts';
import { foe } from './board.ts';
import { flatDist, headingTo, type Ctx } from './context.ts';
import { friendNear, type AirArms } from './arms.ts';
import type { Sway } from './sway.ts';

interface Pt { x: number; z: number; }

export class Bomber {
  private readonly frame: Airframe;
  private readonly arms: AirArms;
  private readonly sway: Sway;
  private readonly cruise: number;
  private site: number;
  private siteAt = 0;
  private released = false;
  private hurt = -1;
  private next = -1;
  private massed = 0;

  constructor(frame: Airframe, arms: AirArms, sway: Sway, cruise: number, site: number) {
    this.frame = frame;
    this.arms = arms;
    this.sway = sway;
    this.cruise = cruise;
    this.site = site;
  }

  fly(c: Ctx<AirDef>, leaving: Pt | null, since: number): Pt | 'back' | null {
    const { me, now, world, map, input } = c, { mark } = this.arms, bombs = this.arms.store(c, 'bombs');
    if (now >= this.siteAt) {
      this.siteAt = now + 12;
      let best = -1e9, pick = this.site;
      world.zones.forEach((z, i) => {
        const enemies = me.team === 'blue' ? z.redIn : z.blueIn, friends = me.team === 'blue' ? z.blueIn : z.redIn;
        if (i !== this.site && flatDist(z, me.pos) < 1500) return;
        const s = enemies * 1.2 - friends * 1.6 + (z.owner === foe(me.team) ? 0.6 : 0.3) + c.rng.next() * 0.5 + (i === this.site ? 0.3 : 0);
        if (s > best) { best = s; pick = i; }
      });
      this.site = pick;
    }
    const z = world.zones[this.site], alt = floorAt(c, z.x, z.z) + this.cruise;
    if (leaving) {
      this.frame.toward(c, leaving.x, alt, leaving.z);
      return flatDist(me.pos, leaving) < 700 || now - since > 60 ? 'back' : null;
    }
    if (!bombs) {
      const home = map.spawns[me.team].air;
      this.frame.toward(c, home.x * 0.45, alt, home.z * 0.45);
      return null;
    }
    const d = flatDist(me.pos, z), off = Math.abs(wrapPi(headingTo(me.pos, z) - Math.atan2(me.vel.x, me.vel.z))), at = this.arms.fall(c, bombs.index), flat = Math.max(30, Math.hypot(me.vel.x, me.vel.z)), falls = at ? flatDist(at, me.pos) / flat : 0;
    if (!at || !this.crowd(c, falls)) mark.set(z.x, 0, z.z);
    mark.y = map.height(mark.x, mark.z);
    const ux = me.vel.x / flat, uz = me.vel.z / flat, dx = mark.x - (at ?? mark).x, dz = mark.z - (at ?? mark).z, ahead = dx * ux + dz * uz, across = dx * uz - dz * ux, wind = c.world.weather.wind;
    this.frame.toward(c, mark.x - wind[0] * falls * 0.4, alt, mark.z - wind[1] * falls * 0.4);
    const m = flatDist(me.pos, mark), aside = Math.abs(wrapPi(headingTo(me.pos, mark) - Math.atan2(me.vel.x, me.vel.z)));
    if (m < 5000 && aside < 0.35) {
      if (m < 2600) { input.aim.y = clamp((alt - me.pos.y) / 1500, -0.12, 0.12); input.aim.normalize(); }
      const slack = c.skill.airErr * 0.5;
      if (at && this.massed > 0 && ahead < flat * 0.06 && ahead > -40 && Math.abs(across + this.sway.x * slack) < 14 + 6 * this.massed && !friendNear(c, mark, 70)) {
        const all = bombs.def.salvos ?? [], usual = bombs.def.salvo ?? 1, count = this.massed > 2 ? all.find((n) => n > usual) ?? usual : usual;
        if (now >= this.arms.storeAt && this.arms.arm(c, bombs.index)) {
          if (count !== (me.weapons[bombs.index].salvo ?? usual)) c.actions.push({ type: 'salvo', weapon: bombs.index, count });
          else { input.fireSecondary = true; this.arms.storeAt = now + 0.5; this.released = true; }
        }
      }
    }
    if ((d < 900 && off > 1.2 && m < 900) || (this.released && ahead < -200)) {
      this.released = false;
      return z;
    }
    return null;
  }
  private crowd(c: Ctx<AirDef>, falls: number) {
    const { me } = c, track = Math.atan2(me.vel.x, me.vel.z), list = reported(c);
    let best = 0;
    this.massed = 0;
    for (const k of list) {
      const reach = Math.min(falls, 25), x = k.pos.x + k.vel.x * reach, z = k.pos.z + k.vel.z * reach, d = flatDist(me.pos, { x, z }), off = Math.abs(wrapPi(headingTo(me.pos, { x, z }) - track));
      if (d > 6000 || off > (d < falls * 95 + 900 ? 0.2 : 0.9)) continue;
      let n = 0, sx = 0, sz = 0;
      for (const o of list) { const ox = o.pos.x + o.vel.x * reach, oz = o.pos.z + o.vel.z * reach; if (Math.hypot(ox - x, oz - z) < 60) { n++; sx += ox; sz += oz; } }
      const s = n + 0.5 / (1 + k.vel.length() * 0.3) - off - d / 6000 + (k.id === this.hurt ? 0.6 : 0);
      if (s <= best) continue;
      best = s;
      this.massed = n;
      this.next = k.id;
      this.arms.mark.set(sx / n, 0, sz / n);
    }
    if (best > 0) this.hurt = this.next;
    return best > 0;
  }
}

export function reported(c: Ctx) {
  const seen = c.board.spotted[c.me.team];
  return c.board.ground[foe(c.me.team)].filter((v) => c.now - (seen.get(v.id) ?? -99) < 4);
}

export function nukeRun(c: Ctx<AirDef>, frame: Airframe, arms: AirArms) {
  const { me } = c, w = arms.store(c, 'nuke');
  frame.toward(c, 0, floorAt(c, 0, 0) + 2600, 0);
  c.input.throttle = 1.1;
  if (w && Math.hypot(me.pos.x, me.pos.z) < c.map.groundHalf * 0.45 && arms.arm(c, w.index) && c.now >= arms.storeAt) { c.input.fireSecondary = true; arms.storeAt = c.now + 0.6; }
}
