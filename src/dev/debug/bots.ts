import { Rng } from '../../core/math.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import { isSled, roster } from '../../content/index.ts';
import { BotBrain, type Difficulty } from '../../battle/bots/index.ts';
import { TICK, neutralInput } from '../../battle/match/index.ts';
import { think, type Mind } from '../scenes.ts';
import { type Opts, type Orders, n1, xyz, need, num } from './args.ts';
import type { Held } from './held.ts';
import type { Places } from './places.ts';
import type { Units } from './units.ts';
import type { Blows } from './blows.ts';

const LEVELS: readonly Difficulty[] = ['cook', 'recruit', 'regular', 'veteran'];

export class Bots {
  readonly minds = new Map<string, Mind>();
  director: (() => void) | null = null;
  ticks = 0;
  private readonly held: Held;
  private readonly places: Places;
  private readonly units: Units;
  private readonly blows: Blows;

  constructor(held: Held, places: Places, units: Units, blows: Blows) { this.held = held; this.places = places; this.units = units; this.blows = blows; }

  private bot(args: string[], o: Opts): object | void {
    const s = this.held.solo, { game } = this.held, named = args[0] !== undefined && (args[0] === 'me' || this.places.names.has(args[0]) || args[0].startsWith('#')), who = named ? args[0] : 'me', level = (named ? args[1] : args[0]) ?? 'regular';
    const p = who === 'me' ? s.localPlayerId : need(this.places.vehicle(who), `no vehicle "${who}"`).playerId;
    if (level === 'off') { if (who === 'me') this.held.helm = null; else { this.minds.delete(p); s.sim.setInput(p, neutralInput()); } return; }
    if (!LEVELS.includes(level as Difficulty)) throw new Error(`"${level}" is neither a vehicle here nor one of ${LEVELS.join(' ')}`);
    const target = o.target === undefined ? null : need(this.places.vehicle(o.target), `no vehicle "${o.target}"`), own = s.world.players.get(p)!, mind: Mind = { brain: new BotBrain(p, level as Difficulty, num(o.seed, 5)), target: target?.id ?? null };
    if (target?.team === own.team) throw new Error(`${o.target} is on the side of ${who}`);
    if (target) target.invulnerableUntil = 0;
    if (who !== 'me') { this.minds.set(p, mind); return { flies: who, target: o.target ?? 'its own choice' }; }
    let acc = 1, last: ReturnType<BotBrain['think']> | null = null;
    this.held.helm = (_, c, dt) => {
      acc += dt;
      if (!last || acc > 0.05) { last = think(s.sim, mind, acc); acc = 0; for (const a of last.actions) s.act(a); }
      const { aim } = c, i = last.input;
      Object.assign(c, i, { aim: aim.copy(i.aim) });
      game.commands.throttle = i.throttle;
      game.station.lookDir.lerp(i.aim, 0.12).normalize();
      game.station.aimDir.copy(i.aim);
    };
  }
  crews() {
    const { sim } = this.held.solo;
    this.director?.();
    let i = ++this.ticks;
    for (const [id, m] of this.minds) if (++i % 3 === 0) {
      const { input, actions } = think(sim, m, 3 * TICK);
      sim.setInput(id, input);
      for (const a of actions) sim.act(id, a);
    }
  }
  private heavy(args: string[], o: Opts): object {
    if (args[0] === 'off') { this.director = null; this.minds.clear(); return { heavy: false }; }
    const s = this.held.solo, { map } = this.held, mid = o.at ? this.places.spot(o.at) : this.held.mine.pos.clone(), n = num(o.n, 32), rng = new Rng(this.held.seed ^ 0x51ed270b), list = roster(s.world.era).filter((d) => !isSled(d)), tanks = list.filter((d) => d.kind === 'ground'), planes = list.filter((d) => d.kind === 'air');
    if (this.places.names.has('H0')) throw new Error('it is heavy already');
    const site = (i: number) => {
      for (let k = 0; ; k++) {
        const a = i * 2.4 + k * 0.37, r = 45 + 170 * Math.sqrt((i + 0.5) / n), x = mid.x + Math.sin(a) * r, z = mid.z + Math.cos(a) * r;
        if (k < 40 && (map.height(x, z) < map.waterLevel + 0.3 || map.queryProps(x, z, 6, []).some((p) => p.half[1] > 0.8))) continue;
        return `${n1(x)},${n1(z)}@${n1(mid.x)},${n1(mid.z)}`;
      }
    };
    const unit = (i: number): { def: VehicleId; at: Opts } => (i % 4 === 3 ? { def: planes[(i >> 2) % planes.length].id, at: { at: `${n1(mid.x + Math.sin(i * 2.4) * 700)},+${300 + i * 12},${n1(mid.z + Math.cos(i * 2.4) * 700)}@${n1(mid.x)},${n1(mid.z)}` } } : { def: tanks[(i - (i >> 2)) % tanks.length].id, at: { at: site(i) } });
    const enter = (i: number) => {
      const { def, at } = unit(i), name = `H${i}`, old = s.world.players.get(name);
      if (old) { s.sim.removePlayer(name); this.places.names.delete(name); }
      this.units.join(def, i % 2 ? 'foe' : 'friend', { ...at, as: name });
      this.minds.set(name, { brain: new BotBrain(name, 'regular', this.held.seed + i), target: null });
    };
    for (let i = 0; i < n; i++) enter(i);
    const gone = new Map<number, number>(), t0 = s.world.time, due = { blast: t0, guns: t0 + 1, smoke: t0 + 0.5 };
    let shots = 0;
    this.director = () => {
      const { time, vehicles, players } = s.world, me = this.held.me;
      if (me) me.invulnerableUntil = time + 1;
      for (let i = 0; i < n; i++) {
        const v = vehicles.get(players.get(`H${i}`)?.vehicleId ?? -1);
        if (v?.alive) { gone.delete(i); continue; }
        if (!gone.has(i)) gone.set(i, time);
        else if (time - gone.get(i)! > 4) { gone.delete(i); enter(i); }
      }
      if (time >= due.blast) {
        due.blast += 0.3;
        const a = rng.range(0, 6.283), r = rng.range(35, 220), x = mid.x + Math.sin(a) * r, z = mid.z + Math.cos(a) * r, house = shots++ % 4 ? undefined : map.queryProps(x, z, 60, []).find((p) => p.half[1] > 1.5 && !s.world.destroyed.has(p.id)), at = house ?? { x, z };
        this.blows.blast(`${at.x},+1,${at.z}`, { kg: String(house ? 60 : rng.range(2, 12)) });
      }
      if (time >= due.smoke) { due.smoke += 0.6; const i = rng.int(n); if (players.has(`H${i}`)) s.sim.act(`H${i}`, { type: 'smoke' }); }
      if (time >= due.guns) { due.guns += 5; const a = rng.range(0, 6.283); s.sim.act(`H${shots % 2 ? 1 : 0}`, { type: 'artillery', x: mid.x + Math.sin(a) * 120, z: mid.z + Math.cos(a) * 120 }); }
    };
    return { vehicles: n, around: xyz(mid) };
  }

  readonly orders: Orders = {
    bot: { opts: 'target seed', run: (args, o) => this.bot(args, o) },
    heavy: { opts: 'n at', run: (args, o) => this.heavy(args, o) },
  };
}
