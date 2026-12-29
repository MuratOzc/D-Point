import { DEG, wrapPi } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ModuleType } from '../../core/types/armour.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { stallNow } from '../../battle/air/index.ts';
import { flapNext, indicated } from '../../battle/air/flaps.ts';
import { airSpec, health } from '../../battle/air/spec.ts';
import { cap } from './hint.ts';
import { phrase } from '../../words/index.ts';

export const PATH = Math.tan(4 * DEG);
const AWAY_M = 2500, FINAL_M = 5200, ROOM_M = 2600, TURN_BACK_M = 4400, BRAKE = 8;
const VITAL = new Set<ModuleType>(['wing_l', 'wing_r', 'tail', 'controls', 'engine']);

export const kmh10 = (ms: number): number => Math.round((ms * 3.6) / 10) * 10;
export type Need = 'fuel' | 'damage' | 'ammo' | 'stores';
export type Leg = 'home' | 'final' | 'flare' | 'roll' | 'stray' | 'serve' | 'ready';
export type Tone = 'good' | 'act' | 'bad';
export interface Cue { text: string; tone: Tone; }
export interface Guidance {
  leg: Leg;
  need: Need | null;
  x: number; y: number; z: number;
  dirX: number; dirZ: number;
  ahead: number;
  dist: number;
  across: number;
  high: number;
  slack: { high: number; across: number };
  wheels: number;
  sink: number;
  sinkMax: number;
  speed: number;
  want: number;
  gear: 'up' | 'down' | 'gone';
  flaps: number | null;
  ias: number;
  cue: Cue;
}

export function needOf(v: VehicleState, def: AirDef): Need | null {
  if ((v.fuel ?? 1) < 0.2) return 'fuel';
  if (def.modules.some((m, i) => health(v, i) < (VITAL.has(m.type) ? 0.45 : 0.01))) return 'damage';
  const left = (mount: 'fixed' | 'pylon') => def.weapons.reduce((n, w, i) => (w.mount === mount && w.ammo.some((a) => a.count > 0) ? Math.max(0, n) + v.weapons[i].ammo.reduce((t, a) => t + a, 0) : n), -1);
  const guns = left('fixed'), racks = left('pylon');
  if (guns === 0 && racks <= 0) return 'ammo';
  return racks === 0 ? 'stores' : null;
}

const slackHigh = (ahead: number) => 14 + Math.max(0, ahead) * 0.02;
function openSide(map: BattleMap, f: BattleMap['spawns']['blue']['airfield']) {
  const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), y = map.height(f.x, f.z), free = (s: number) => {
    for (let a = 600; a <= FINAL_M; a += 100) { const d = s * (f.length * 0.4 + a); if (map.height(f.x + fx * d, f.z + fz * d) > y + a * PATH - slackHigh(a)) return false; }
    return true;
  };
  return Number(free(1)) - Number(free(-1));
}

export class Approach {
  id = -1;
  private away = false;
  private served = false;
  private side = 0;
  private open = 0;
  private wasFinal = false;
  private outbound = false;
  private lane = 0;
  private flaring = false;
  private turning = false;

  next(v: VehicleState, def: AirDef, map: BattleMap): Guidance | null {
    const f = map.spawns[v.team].airfield, fx = Math.sin(f.yaw), fz = Math.cos(f.yaw), rx = v.pos.x - f.x, rz = v.pos.z - f.z, along = rx * fx + rz * fz, centre = Math.hypot(rx, rz);
    const agl = v.pos.y - map.height(v.pos.x, v.pos.z), speed = v.vel.length();
    if (v.id !== this.id) { this.id = v.id; this.away = !v.grounded; this.served = this.wasFinal = this.outbound = false; this.side = 0; this.open = openSide(map, f); }
    if (!v.grounded && (agl > 150 || centre > AWAY_M)) { this.away = true; this.served = false; }
    if (this.open) this.side = this.open;
    else if (!this.side || (Math.abs(along) > f.length / 2 && !this.wasFinal)) this.side = along < 0 ? -1 : 1;

    const spec = airSpec(def), stallMs = def.flaps?.auto ? spec.stallMs : stallNow(v, def), fast = spec.stallMs > 52, touch = fast ? 0.42 : 0.34, s = this.side, dirX = -fx * s, dirZ = -fz * s, x = f.x + fx * s * f.length * touch, z = f.z + fz * s * f.length * touch, y = map.height(x, z);
    const tx = v.pos.x - x, tz = v.pos.z - z, ahead = -(tx * dirX + tz * dirZ), across = tz * dirX - tx * dirZ;
    const broken = spec.parts.gear.some((i) => health(v, i) <= 0);
    const g: Guidance = {
      leg: 'home', need: needOf(v, def), x, y, z, dirX, dirZ, ahead, dist: Math.hypot(tx, tz), across, high: v.pos.y - (y + def.gearHeight + Math.max(0, ahead) * PATH), slack: { high: slackHigh(ahead), across: 14 + Math.max(0, ahead) * 0.03 },
      wheels: agl - def.gearHeight, sink: Math.max(0, -v.vel.y), sinkMax: broken || !v.gearDown ? 3.4 : spec.sink, speed, want: stallMs * (ahead < (fast ? 3000 : 1500) ? (fast ? 1.25 : 1.35) : ahead < (fast ? 6000 : 5000) ? 1.5 : 2), gear: broken ? 'gone' : v.gearDown ? 'down' : 'up', flaps: flapNext(v, def)?.ms ?? null, ias: indicated(v), cue: { text: '', tone: 'good' },
    };
    if (v.grounded) return this.standing(v, map, g);

    const track = Math.atan2(v.vel.x, v.vel.z), run = Math.atan2(dirX, dirZ), off = Math.abs(wrapPi(track - run)), toward = Math.abs(wrapPi(track - Math.atan2(-tx, -tz)));
    const slow = speed < spec.stallMs * 2.4, wanted = g.need !== null || v.gearDown || (slow && v.vel.y < 4 && agl < 700 && centre < 6000 && toward < 0.6);
    if (!this.away || !wanted) { this.wasFinal = false; return null; }
    const lined = ahead > -f.length * 0.8 && ahead < FINAL_M && Math.abs(across) < 220 + Math.max(0, ahead) * 0.3 && off < 0.8 && g.high < 320 + Math.max(0, ahead) * 0.08;
    this.wasFinal = lined && (v.gearDown || slow || ahead < 3500);
    if (this.wasFinal) this.outbound = false;
    else if (ahead < ROOM_M && !this.outbound) { this.outbound = true; this.lane = (Math.sign(across) || 1) * 700; }
    else if (ahead > TURN_BACK_M) this.outbound = false;
    if (!this.wasFinal) { this.flaring = false; g.cue = this.homeCue(g, track, run, stallMs, v.flapsSet === 3 && !def.flaps?.auto); return g; }
    this.flaring = (this.flaring && g.wheels < 60 && v.vel.y < 2) || (g.wheels < Math.max(20, g.sink * 3.8) && ahead < 1200);
    g.leg = this.flaring ? 'flare' : 'final';
    g.cue = g.leg === 'flare' ? flareCue(g, stallMs, f.length * (0.5 + touch)) : this.finalCue(g, stallMs, 1 - 2 * (v.quat.x ** 2 + v.quat.z ** 2));
    return g;
  }

  private homeCue(g: Guidance, track: number, run: number, stall: number, flapsOut: boolean): Cue {
    const out = this.outbound, turn = wrapPi(track - run - Math.atan2(g.across - (out ? this.lane : 0), out ? -1500 : Math.max(700, Math.abs(g.across) * 0.9, g.ahead - 3400)));
    this.turning = Math.abs(turn) > (this.turning ? 0.12 : out ? 0.6 : 0.3);
    if (g.speed < stall * 1.2) return { text: phrase`Too slow. Add power with ${cap('powerUp')}`, tone: 'bad' };
    if (out && g.gear === 'down' && g.ahead < 1500) return { text: phrase`${cap('landingGear')} raises the landing gear. Then come round again`, tone: 'act' };
    if (out && flapsOut && g.ahead < 1500) return { text: phrase`${cap('flaps')} raises the flaps`, tone: 'act' };
    if (this.turning) return { text: out ? (turn > 0 ? phrase`Turn right and fly away from the runway to make room` : phrase`Turn left and fly away from the runway to make room`) : turn > 0 ? phrase`Turn right for the airfield` : phrase`Turn left for the airfield`, tone: 'act' };
    if (out) return { text: phrase`Fly on for ${(Math.ceil((TURN_BACK_M - g.ahead) / 500) / 2).toFixed(1)} km, then turn back to the runway`, tone: 'act' };
    if (g.ahead < 8000 && g.speed > stall * 2.2) return { text: phrase`Hold ${cap('powerDown')} and slow down to ${kmh10(g.want)} km/h`, tone: 'act' };
    return { text: phrase`On course for the airfield`, tone: 'good' };
  }
  private finalCue(g: Guidance, stall: number, level: number): Cue {
    const far = Math.max(0, g.ahead), slack = g.slack.high, off = Math.abs(g.across), line = g.slack.across, steer: Cue = { text: g.across > 0 ? phrase`Steer left to the centre line` : phrase`Steer right to the centre line`, tone: 'act' };
    this.turning = off > (this.turning ? line * 0.4 : line);
    if (g.speed < stall * 1.14) return { text: phrase`Too slow. Add power with ${cap('powerUp')}`, tone: 'bad' };
    if ((g.ahead < 700 && (g.speed > stall * 2 || g.high > 90)) || (g.ahead < 1500 && off > 60 + far * 0.35)) return { text: phrase`This will not fit. Go around with ${cap('powerUp')}`, tone: 'bad' };
    if (g.sink > g.sinkMax * 1.6 && g.wheels < g.sink * 7) return { text: phrase`Sinking too fast. Raise the nose`, tone: 'bad' };
    if (g.high < -slack * 1.6) return { text: phrase`Too low. Climb back to the frames`, tone: 'bad' };
    if (off > line * 3) return steer;
    if (g.gear === 'up' && g.ahead < 4200) return { text: phrase`${cap('landingGear')} lowers the landing gear`, tone: 'act' };
    if (g.flaps && g.ahead < 3800 && g.ias < g.flaps * 0.97) return { text: phrase`${cap('flaps')} lowers the flaps`, tone: 'act' };
    if (g.speed > g.want * (g.ahead < 1500 ? 1.12 : 1.22)) return { text: phrase`Hold ${cap('powerDown')} and slow down to ${kmh10(g.want)} km/h`, tone: 'act' };
    if (g.high > slack) return { text: phrase`Too high. Less power, nose down a little`, tone: 'act' };
    if (g.high < -slack) return { text: phrase`A little low. Raise the ring`, tone: 'act' };
    if (this.turning) return steer;
    if (level < 0.88 && g.wheels < 150) return { text: phrase`Level the wings`, tone: 'act' };
    return { text: g.gear === 'gone' ? phrase`The gear is gone. Come in flat on the belly` : phrase`Good. Hold it like this`, tone: 'good' };
  }
  private standing(v: VehicleState, map: BattleMap, g: Guidance) {
    const s = v.service, f = map.spawns[v.team].airfield, dx = v.pos.x - f.x, dz = v.pos.z - f.z, sin = Math.sin(f.yaw), cos = Math.cos(f.yaw);
    this.wasFinal = this.flaring = false;
    if (s) {
      if (s.left > 0) { this.served = true; g.leg = 'serve'; g.cue = { text: phrase`The ground crew is at work`, tone: 'good' }; return g; }
      if (!this.served) return null;
      this.away = false;
      g.leg = 'ready';
      g.cue = { text: phrase`Ready. Hold ${cap('powerUp')} to take off`, tone: 'good' };
      return g;
    }
    if (!this.away) return null;
    const inside = Math.abs(dx * sin + dz * cos) <= f.length / 2 + 80 && Math.abs(dx * cos - dz * sin) <= 120;
    g.dist = Math.hypot(dx, dz);
    g.leg = inside ? 'roll' : 'stray';
    if (inside && v.fire > 0 && g.speed < 1.5) { g.cue = { text: phrase`The ground crew waits until the fire is out`, tone: 'bad' }; return g; }
    g.cue = inside ? (v.throttle > 0.03 ? { text: phrase`Cut the power with ${cap('powerDown')}`, tone: 'act' } : { text: phrase`Down. Keep ${cap('powerDown')} held until you stop`, tone: 'good' }) : { text: phrase`Roll back to the airfield. The ground crew waits there`, tone: 'act' };
    return g;
  }
}

function flareCue(g: Guidance, stall: number, room: number): Cue {
  if (g.wheels > 4 && room + g.ahead < g.speed ** 2 / BRAKE) return { text: phrase`Runway is ending. Go around with ${cap('powerUp')}`, tone: 'bad' };
  if (Math.abs(g.across) > 90) return { text: phrase`Beside the runway. Go around with ${cap('powerUp')}`, tone: 'bad' };
  if (g.speed > stall * 2.1) return { text: phrase`Too fast to touch down. Hold ${cap('powerDown')}`, tone: 'bad' };
  if (g.gear === 'up') return { text: phrase`${cap('landingGear')} lowers the landing gear, or go around with ${cap('powerUp')}`, tone: 'bad' };
  if (g.sink > g.sinkMax * 0.8 && g.wheels < g.sink * 3) return g.sink > g.sinkMax ? { text: phrase`Sinking too fast. Raise the nose`, tone: 'bad' } : { text: phrase`Raise the nose a little`, tone: 'act' };
  return g.wheels > 9 ? { text: phrase`Hold ${cap('powerDown')} and raise the nose gently`, tone: 'act' } : { text: phrase`Hold ${cap('powerDown')} and let it settle`, tone: 'good' };
}
