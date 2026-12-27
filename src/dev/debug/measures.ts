import { DEG } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { TICK } from '../../battle/match/index.ts';
import { buildRoster } from '../../view/prepare/ahead.ts';
import { measure } from '../cost.ts';
import { short } from '../scenes.ts';
import { type Opts, type Orders, n1, xyz, num, yawOf } from './args.ts';
import type { Held } from './held.ts';

const EVENTS = ['shot', 'impact', 'hit', 'kill', 'explosion', 'reloaded', 'crater', 'prop', 'smoke', 'flare', 'lightning', 'track', 'reward'];

export class Measures {
  private readonly held: Held;
  private wholeFor: string | null = null;

  constructor(held: Held) { this.held = held; }

  /** The game has built every vehicle before a battle starts; pictures do without, measured frames may not. */
  private async whole() {
    if (this.wholeFor === this.held.solo.world.era) return;
    (window as { wholeRoster?: boolean }).wholeRoster = true;
    await buildRoster(this.held.solo.world.era, this.held.game.picture.quality, this.held.map.climate, () => {});
    await this.held.prepared();
    this.wholeFor = this.held.solo.world.era;
  }
  private async cost(o: Opts) {
    const list = o.without === undefined ? [] : [this.held.expression(o.without)(this.held.me)].flat() as (object | null | undefined)[], running = o.s !== undefined;
    if (list.some((x) => typeof x !== 'object' || !x)) throw new Error('without= is an object of the scene, a pass, or a list of them');
    if (!running) await this.held.picture(); else await this.whole();
    try {
      return await measure({
        renderer: this.held.game.picture.renderer, frames: running ? Math.round(num(o.s, 1) / TICK) : num(o.n, 48), hidden: list as object[], wall: this.held.clock.wall, simMs: () => this.held.simMs,
        warm: () => { this.held.still = true; this.held.step(0); },
        frame: () => { this.held.awake = !running; this.held.still = !running; try { this.held.step(); } finally { this.held.awake = false; this.held.still = true; } },
      });
    } finally { this.held.solo['smoother']?.restore(); }
  }
  private async live(secs: number): Promise<object> {
    await this.whole();
    const seen: { at: number; ms: number; js: number; built: number }[] = [], { clock } = this.held, turn = clock['turn'].bind(clock), { info } = this.held.game.picture.renderer, t0 = clock.wall();
    let last = NaN, built = info.programs?.length ?? 0;
    clock['turn'] = (t) => {
      const a = clock.wall();
      turn(t);
      const now = info.programs?.length ?? 0;
      if (last) seen.push({ at: a - t0, ms: a - last, js: clock.wall() - a, built: now - built });
      last = a;
      built = now;
    };
    this.held.still = false;
    clock.go();
    await new Promise((r) => { setTimeout(r, secs * 1000); });
    this.held.stop();
    clock['turn'] = turn;
    const gaps = seen.map((x) => x.ms).sort((a, b) => a - b), at = (p: number): number => n1(gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * p))] ?? 0);
    return { frames: gaps.length, msP50: at(0.5), msP95: at(0.95), msP99: at(0.99), msMax: at(1), jsP50: n1(seen.map((x) => x.js).sort((a, b) => a - b)[seen.length >> 1] ?? 0), worst: [...seen].sort((a, b) => b.ms - a.ms).slice(0, 5).map((x) => `${n1(x.ms)} ms at ${n1(x.at / 1000)} s, js ${n1(x.js)}${x.built > 0 ? `, ${x.built} shaders built` : ''}`) };
  }
  /** A word for something that happens from now on, or an expression. */
  private until(text: string): (v: VehicleState | null) => unknown {
    const { log } = this.held, from = log.at(-1), now = this.held.solo.world.time, came = (t: string) => log.slice(from ? log.lastIndexOf(from) + 1 : 0).some((x) => x.e.t === t), aloft = this.held.me && !this.held.me.grounded;
    if (EVENTS.includes(text)) return () => came(text) || (/^(hit|impact)$/.test(text) && came('armorHit'));
    if (text === 'captured') return () => log.some((x) => x.at >= now && x.e.t === 'zone' && x.e.state === 'captured');
    if (text === 'battle') return () => this.held.solo.world.phase === 'battle';
    if (text === 'dead') return (v) => !v?.alive;
    if (text === 'landed') { if (!aloft) throw new Error('until landed: your vehicle is on the ground already'); return (v) => v?.alive && v.grounded; }
    if (/^[a-z]+$/.test(text) && !['true', 'false', 'v', 'w', 's', 'g', 'd'].includes(text)) throw new Error(`until knows no "${text}", only ${[...EVENTS, 'captured', 'battle', 'dead', 'landed'].join(' ')} or an expression like v.fire>0`);
    return this.held.expression(text);
  }
  state(): object {
    const s = this.held.solo, w = s.world, v = this.held.me, { game } = this.held;
    return {
      time: Math.round(w.time * 1000) / 1000, phase: w.phase, view: game.station.view, weather: w.weather.kind, hour: n1(w.weather.hour), alive: [...w.vehicles.values()].filter((x) => x.alive).length, destroyed: w.destroyed.size, craters: w.craters.length,
      ...(v && { me: { id: v.id, def: v.defId, pos: xyz(v.pos), deg: Math.round(yawOf(v) / DEG), kmh: n1(v.vel.length() * 3.6), turretDeg: Math.round(v.turretYaw / DEG), fire: n1(v.fire), weapon: v.activeWeapon, ammo: v.weapons.map((x) => x.ammo.join('/')).join(' | '), reload: n1(v.weapons[v.activeWeapon]?.reload ?? 0) } }),
    };
  }
  hash() {
    const { time, tickets, zones, players, vehicles, shells, craters, destroyed } = this.held.solo.world, text = JSON.stringify([time, tickets, zones, [...players], [...vehicles], [...shells], craters, [...destroyed]]);
    let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) + (b >>> 13); }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }

  readonly orders: Orders = {
    run: { opts: '', run: async ([given = '1'], _, rest) => {
      const secs = given === 'until' ? '60' : given;
      const [, until] = /(?:^|\s)until\s+(.+)$/s.exec(rest) ?? [], out = await this.held.run(num(secs, 1), until ? this.until(until) : null);
      const { me } = this.held;
      if (until && !out.met) throw new Error(`"${until}" did not come within ${secs} s of battle; your vehicle: ${!me ? 'none' : me.alive ? `${me.grounded ? 'on the ground' : 'in the air'}, ${n1(me.vel.length() * 3.6)} km/h` : `destroyed (${me.deathCause})`}`);
      return out;
    } },
    live: { opts: '', run: ([secs = '1']) => this.live(num(secs, 1)) },
    cost: { opts: 'n s without', run: (_, o) => this.cost(o) },
    events: { opts: 'full', run: (types, o) => { const l = this.held.log.slice(this.held.told).filter((x) => !types.length || types.includes(x.e.t)); this.held.told = this.held.log.length; return l.slice(-60).map(({ at, e }) => ({ at: Math.round(at * 100) / 100, ...(o.full ? e : short(e)) })); } },
    state: { opts: '', run: (_, __, rest) => (rest ? this.held.expression(rest)(this.held.me) : this.state()) },
    hash: { opts: '', run: () => ({ time: this.held.solo.world.time, hash: this.hash() }) },
  };
}
