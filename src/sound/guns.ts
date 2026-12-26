import { clamp, smooth } from '../core/math.ts';
import type { ShellDef, WeaponDef } from '../core/types/weapons.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { VehicleDef } from '../core/types/vehicles.ts';
import type { VehicleState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { SOUND_MS, fall, haze, point, thin, type Point } from './ear.ts';
import type { Engines } from './engines.ts';
import { airTraits } from '../content/traits.ts';
import { groundVoice, gunLoop, type GunLoop } from './profiles.ts';
import { emit, inside, layered, place, vary, type Stage } from './stage.ts';
import { surroundings, type Surroundings } from './surroundings.ts';

type Shot = Extract<SimEvent, { t: 'shot' }>;
interface Size { near: SoundName; lufs: number; }
const size = (mm: number): Size => (mm < 80 ? { near: 'cannon_s', lufs: -12 } : mm < 100 ? { near: 'cannon_m', lufs: -11.3 } : mm < 140 ? { near: 'cannon_l', lufs: -10.8 } : { near: 'cannon_xl', lufs: -10 });

interface Burst {
  id: number; vehicleId: number; weapon: number; own: boolean; at: Point; dirt: number;
  loop: GunLoop | null; shot: SoundName; far: SoundName; heavy: boolean; lufs: number; gap: number;
  born: number; last: number; ends: number; rounds: number; next: number; done: boolean;
}
const LOOP_KEY = -1000;
const LINGER_S = 0.13, OWN_LINGER_S = 0.07;
const linger = (b: Burst) => Math.max(b.own ? OWN_LINGER_S : LINGER_S, 1.6 * b.gap);
const MG_REACH = 1900, AC_REACH = 3000;
const ENDS: Record<Surroundings, { ac: SoundName; mg: SoundName; lufs: number }> = {
  open: { ac: 'end_ac_open', mg: 'end_mg_open', lufs: -8 }, wood: { ac: 'end_ac_wood', mg: 'end_mg_wood', lufs: -7 }, town: { ac: 'end_ac_town', mg: 'end_mg_town', lufs: -5 },
};
const HANG_S = 0.5;

export class Guns {
  private bursts: Burst[] = [];
  private serial = 0;
  private reload = 0;
  private cues: { at: number; name: SoundName; lufs: number }[] = [];
  private clankAt = Infinity;
  private readonly engines: Engines;
  constructor(engines: Engines) { this.engines = engines; }

  shot(s: Stage, e: Shot) {
    const v = s.world.vehicles.get(e.vehicleId);
    if (!v) return;
    const def = getDef(v.defId), w = def.weapons[e.weapon] as WeaponDef | undefined, own = e.vehicleId === s.ownId, at = point(e.pos);
    if (!w) { this.rapid(s, v, def, e, null, own, at); return; }
    switch (w.kind) {
      case 'cannon': if (v.defId === 'toilet') this.honk(s, own, at); else this.cannon(s, e.shell, own, at); break;
      case 'autocannon': case 'mg': this.rapid(s, v, def, e, w, own, at); break;
      case 'rockets':
        if (own) s.voices.play({ name: 'rocket_launch', lufs: -19, bus: 'combat', rate: vary(0.06), echo: -14, pan: Math.random() * 0.4 - 0.2 });
        else emit(s, at, { name: 'rocket_launch', lufs: -17, ref: 20, exp: 0.7, bus: 'combat', echo: -12, reach: 2500 });
        break;
      case 'atgm': case 'aam':
        if (own) { s.voices.play({ name: 'missile_launch', lufs: -17, bus: 'combat', echo: -14, prio: 6 }); if (inside(s)) s.voices.play({ name: 'missile_launch', lufs: -25, bus: 'crew', lp: 500 }); }
        else emit(s, at, { name: 'missile_launch', lufs: -15.5, ref: 20, exp: 0.7, bus: 'combat', echo: -12, reach: 3000 });
        break;
      case 'bombs': case 'nuke':
        if (own) s.voices.play({ name: 'bomb_release', lufs: inside(s) ? -27 : -31, bus: 'crew', rate: vary(0.06) });
        break;
    }
  }

  private honk(s: Stage, own: boolean, at: Point): void {
    const rate = vary(0.07);
    if (own) {
      s.voices.play({ name: 'cannon_m', lufs: -17, bus: 'combat', rate: 1.1, echo: -13, prio: 24 });
      s.voices.play({ name: 'toilet_honk', lufs: -11, bus: 'combat', rate, echo: -14, prio: 32 });
      s.voices.play({ name: 'toilet_flush', lufs: -21, bus: 'combat', at: s.now + 0.42, rate: vary(0.04), prio: 20 });
      s.mix.dip(5, s.now);
      return;
    }
    layered(s, at, { name: 'cannon_m', lufs: -16, ref: 11, exp: 0.6, reach: 5000, bus: 'combat', echo: -14, prio: 6, rate }, 'cannon_far');
    emit(s, at, { name: 'toilet_honk', lufs: -11, ref: 12, exp: 0.6, reach: 2500, bus: 'combat', echo: -12, prio: 10, rate });
    s.travel.send(at, s.now + 0.42, (d, t) => place(s, at, d, t, { name: 'toilet_flush', lufs: -21, ref: 10, exp: 0.7, reach: 500, bus: 'combat' }));
  }

  private cannon(s: Stage, shell: ShellDef, own: boolean, at: Point): void {
    const z = size(shell.caliberMm), rate = vary(0.035);
    if (!own) {
      layered(s, at, { name: z.near, lufs: z.lufs - 0.5, ref: 11, exp: 0.6, reach: 5000 + 25 * shell.caliberMm, bus: 'combat', echo: -14, prio: 8, rate }, 'cannon_far');
      return;
    }
    s.voices.play({ name: z.near, lufs: z.lufs, bus: 'combat', rate, echo: -11, prio: 30 });
    if (inside(s)) s.voices.play({ name: 'cannon_in', lufs: -14.5, bus: 'crew', rate: shell.caliberMm > 140 ? 0.86 : rate, prio: 30 });
    s.mix.dip(8, s.now);
  }

  private rapid(s: Stage, v: VehicleState, def: VehicleDef, e: Shot, w: WeaponDef | null, own: boolean, at: Point) {
    const mm = e.shell.caliberMm, main = !!w && (def.kind === 'air' || w.kind === 'autocannon'), loop = main || (!w && airTraits(v.defId)?.gunnersLoop) ? gunLoop(v.defId) : null, slot = loop ? 0 : e.weapon + 1;
    let b = this.bursts.find((x) => !x.done && x.vehicleId === v.id && x.weapon === slot && s.now - x.last < linger(x));
    if (!b) {
      const heavy = mm >= 20, big = mm >= 12, rpm = w?.rpm ?? (def.kind === 'air' ? def.turrets?.[e.weapon - def.weapons.length]?.rpm : undefined) ?? 600;
      b = {
        id: this.serial++, vehicleId: v.id, weapon: slot, own, at, dirt: 0, loop,
        shot: mm >= 30 ? 'ac_heavy' : heavy ? 'ac_shot' : big ? 'mg_heavy' : 'mg_light', far: heavy ? 'ac_far' : 'mg_far', heavy: loop?.heavy ?? heavy,
        lufs: loop?.lufs ?? (heavy ? -17 : big ? -20 : -23), gap: 60 / rpm, born: s.now, last: s.now, ends: 0, rounds: 0, next: 0, done: false,
      };
      this.bursts.push(b);
      if (loop) this.round(s, b, s.now, loop.lufs - 3);
    }
    b.at = at;
    b.last = s.now;
    b.rounds++;
    if (loop) return;
    const beat = b.next + b.gap, when = b.rounds > 1 && Math.abs(beat - s.now - 0.012) < Math.max(0.02, b.gap * 0.5) ? Math.max(beat, s.now) : s.now + 0.012;
    b.next = when;
    this.round(s, b, when, b.lufs - 10 * Math.log10(Math.max(1, 0.4 / b.gap)));
  }
  private round(s: Stage, b: Burst, when: number, lufs: number) {
    if (b.own) {
      s.voices.play({ name: b.shot, lufs, bus: 'combat', at: when, rate: vary(0.03), prio: 5, pan: 0 });
      if (inside(s)) s.voices.play({ name: b.shot, lufs: lufs - 2, bus: 'crew', at: when, lp: 900, rate: vary(0.03), prio: -4 });
      return;
    }
    const at = b.at, d0 = s.ear.dist(at), reach = b.heavy ? AC_REACH : MG_REACH;
    if (d0 > reach || (d0 > 420 && b.rounds % (b.gap < 0.09 ? 3 : 2) !== 0)) return;
    s.travel.send(at, when, (d, t) => place(s, at, d, t, { name: d > 380 ? b.far : b.shot, lufs: lufs + (d > 420 ? 3 : 0), ref: 10, exp: b.heavy ? 0.68 : 0.74, reach, bus: 'combat', prio: d > 420 ? -6 : 0 }));
  }

  update(s: Stage) {
    let k = 0;
    for (const b of this.bursts) {
      if (!b.ends && s.now - b.last > linger(b)) b.ends = b.last + b.gap;
      const track = b.own ? null : this.engines.track(b.vehicleId), at = track && b.loop && s.world.vehicles.get(b.vehicleId)?.grounded === false ? track.heard : b.at;
      const d = b.own ? 0 : s.ear.dist(at), late = d / SOUND_MS;
      if (b.loop) {
        const on = s.now >= b.born + late && (!b.ends || s.now < b.ends + late), l = b.loop;
        if (on) {
          const shade = track?.hidden ?? 0, lufs = l.lufs - fall(d, 20, 0.68) - thin(d, AC_REACH) - 7 * shade, key = LOOP_KEY - b.id * 2;
          s.loops.want(key, l.name, 'combat', lufs, l.rate * (track?.shift ?? 1), b.own ? 22000 : haze(d) * (1 - 0.7 * shade), b.own ? 0 : s.ear.pan(at));
          if (b.own && inside(s)) s.loops.want(key - 1, l.name, 'crew', lufs - 6, l.rate, 560);
        }
      }
      if (b.ends && s.now >= b.ends + late) {
        this.echo(s, b, at, d, late, track?.hidden ?? 0);
        b.done = true;
      }
      if (!b.done) this.bursts[k++] = b;
    }
    this.bursts.length = k;
    this.loader(s);
  }

  private echo(s: Stage, b: Burst, at: Point, d: number, late: number, shade: number) {
    const { map } = s.ear, e = ENDS[surroundings(map, at.x, at.z)], high = map ? at.y - map.height(at.x, at.z) : 0;
    const lufs = b.lufs + e.lufs + Math.min(0, 10 * Math.log10((b.rounds * b.gap) / HANG_S)) - 20 * smooth(25, 220, high) - fall(d, 10, b.heavy ? 0.6 : 0.66) - thin(d, b.heavy ? AC_REACH : MG_REACH) - 5 * shade;
    const from = Math.max(0, s.now - late - Math.max(b.last, b.next));
    s.voices.play({ name: b.heavy ? e.ac : e.mg, lufs, bus: 'combat', pos: b.own ? undefined : at, lp: haze(d) * (1 - 0.6 * shade), rate: vary(0.04), from, rise: 0.04, prio: b.own ? 4 : -2 });
  }

  private loader(s: Stage) {
    const v = s.own, i = v?.activeWeapon ?? 0, st = v?.weapons[i], w = v ? getDef(v.defId).weapons[i] : undefined;
    if (!v || !st || !w || w.mount !== 'gun' || w.kind !== 'cannon') { this.reload = 0; this.cues.length = 0; this.clankAt = Infinity; return; }
    const hull = inside(s), lift = hull ? 0 : -8, left = st.reload, total = st.reloadTotal;
    if (left > this.reload + 0.3 && total > 2) {
      const auto = groundVoice(v.defId)?.autoloader, c = this.cues;
      c.length = 0;
      this.clankAt = s.now + 0.72;
      if (auto) c.push({ at: Math.min(total - 0.9, 2.9), name: 'autoloader', lufs: -28 });
      else {
        for (let k = Math.ceil(total / 9); k > 1; k--) c.push({ at: total * (k / Math.ceil(total / 9)) - 1.6, name: k % 2 ? 'load_ram' : 'load_grab', lufs: -32 });
        c.push({ at: Math.min(total - 1.1, 2.5), name: 'load_grab', lufs: -31 });
      }
      c.push({ at: 0.62, name: 'load_ram', lufs: -28 });
    }
    for (const c of this.cues) if (this.reload > c.at && left <= c.at) s.voices.play({ name: c.name, lufs: c.lufs + lift, bus: 'crew', rate: vary(0.05), pan: 0.12, prio: 10 });
    if (s.now >= this.clankAt) {
      this.clankAt = Infinity;
      s.voices.play({ name: 'case_clank', lufs: -30 + lift, bus: 'crew', rate: clamp(1.25 - (w.ammo[0]?.shell.caliberMm ?? 80) / 400, 0.85, 1.1) * vary(0.05), pan: -0.15, prio: 8 });
    }
    this.reload = left;
  }
  reloaded(s: Stage, weapon: number) {
    const v = s.own, w = v && getDef(v.defId).weapons[weapon];
    if (!v || !w) return;
    const hull = inside(s), cannon = w.kind === 'cannon';
    if (w.mount === 'gun' || w.kind === 'autocannon') s.voices.play({ name: 'breech_close', lufs: (hull ? -26 : -32) - (cannon ? 0 : 3), bus: 'crew', rate: cannon ? 1 : 1.15, prio: 14 });
    if (cannon) s.voices.play({ name: 'ui_ready', lufs: -37, bus: 'ui', at: s.now + 0.05, prio: 10 });
  }
  delay(sec: number) {
    for (const b of this.bursts) { b.born += sec; b.last += sec; b.next += sec; if (b.ends) b.ends += sec; }
    if (this.clankAt < Infinity) this.clankAt += sec;
  }
  reset() {
    this.bursts.length = 0;
    this.cues.length = 0;
    this.reload = 0;
    this.clankAt = Infinity;
  }
}
