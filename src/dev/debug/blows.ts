import type { VehicleId } from '../../core/types/ids.ts';
import type { DeathCause, VehicleState } from '../../core/types/state.ts';
import type { SimEvent } from '../../core/types/events.ts';
import { getDef } from '../../content/index.ts';
import { store } from '../../play/store.ts';
import { TICK } from '../../battle/match/index.ts';
import { destroyProp, explode } from '../../battle/match/blast.ts';
import { killVehicle } from '../../battle/match/kill.ts';
import { gapTo } from '../../world/props/shape.ts';
import { brief, strike, tale } from '../scenes.ts';
import { type Opts, type Orders, n1, need, num } from './args.ts';
import type { Held } from './held.ts';
import type { Places } from './places.ts';

export class Blows {
  private readonly held: Held;
  private readonly places: Places;

  constructor(held: Held, places: Places) { this.held = held; this.places = places; }

  private wreck(args: string[], o: Opts): object {
    const c = this.held.core, r = num(o.r, 0), text = need(args[0], 'break what?'), one = this.places.prop(text), before = c.world.destroyed.size;
    if (one && !r) destroyProp(c, one.id, [0, -0.3, 0]);
    else { const at = this.places.spot(text); for (const p of this.held.map.queryProps(at.x, at.z, r || 1, [])) if (gapTo(p, at.x, at.y, at.z) <= (r || 1)) destroyProp(c, p.id, [0, -0.3, 0]); }
    return { broke: c.world.destroyed.size - before };
  }
  blast(text: string, o: Opts): object {
    const c = this.held.core, at = this.places.spot(text), before = c.world.destroyed.size, wet = at.y <= this.held.map.waterLevel;
    explode(c, at, { tntKg: num(o.kg, 5), surface: o.air ? 'air' : wet ? 'water' : this.held.map.surface(at.x, at.z, at.y), by: { playerId: '', vehicleId: -1, name: 'Debug', team: 'blue', defId: 't34_85', weapon: 'Charge' }, shell: null, skip: -1, dist: 0 });
    return { broke: c.world.destroyed.size - before };
  }
  /** No round touches the vehicle it came from. */
  private shooter(by: VehicleState, on: VehicleState): VehicleState { return by !== on ? by : { ...by, id: -1, playerId: '', name: 'Debug', team: by.team === 'blue' ? 'red' : 'blue' }; }
  private async hit(who: string, o: Opts): Promise<object> {
    const c = this.held.core, on = need(this.places.vehicle(who), `no vehicle "${who}"`), given = o.by === undefined ? this.held.mine : this.places.names.has(o.by) || o.by === 'me' ? need(this.places.vehicle(o.by), `no vehicle "${o.by}"`) : null, by = this.shooter(given ?? this.held.mine, on), from = this.held.log.length, deg = (t: string | undefined) => (t === undefined ? undefined : num(t, 0));
    if (!on.alive) throw new Error(`${who} is a wreck already`);
    on.invulnerableUntil = 0;
    if (o.kill) for (const p of on.crew) p.hp = Math.min(p.hp, p.max * 0.02);
    const sh = strike(c, { on, by, gun: given ? given.defId : getDef(o.by as VehicleId).id, round: o.round, at: o.at, dir: deg(o.dir), steep: num(o.steep, 0), dist: deg(o.dist) });
    await this.held.run(1, () => !c.shells.has(sh.s.id));
    const rt = c.vehs.get(on.id);
    if (o.kill && rt && on.alive && rt.proof?.shell === sh.s.def) killVehicle(c, rt, 'crew', sh.by);
    await this.held.run(TICK);
    const reports = this.held.log.slice(from).flatMap(({ e }) => (e.t === 'hit' && e.report.victimId === on.id ? [e.report] : []));
    if (!reports.length) throw new Error(`the round did not touch ${who}: is at= outside of it?`);
    return { ...brief(reports.at(-1)!), alive: on.alive };
  }
  private xray(who: string, o: Opts): object | void {
    const { replay } = this.held.game, id = who === 'off' ? null : need(this.places.vehicle(who), `no vehicle "${who}"`).id;
    replay.stop();
    if (id === null) return;
    const last = need(this.held.log.findLast(({ e }) => e.t === 'hit' && e.report.victimId === id)?.e, `${who} has not been hit: hit ${who} first`) as Extract<SimEvent, { t: 'hit' }>;
    replay.play(last.report);
    this.held.pinned = true;
    replay.seek(num(o.t, replay.length * 0.75));
    return { ...brief(last.report), lengthS: n1(replay.length) };
  }
  private async finish(how: string): Promise<object> {
    const w = this.held.solo.world, { team } = w.players.get(this.held.solo.localPlayerId)!, foe = team === 'blue' ? 'red' : 'blue';
    if (w.stake === 0) throw new Error('without foes a battle has no end: map ... foes=1');
    if (!['win', 'lose', 'draw'].includes(how)) throw new Error('end win, lose or draw');
    if (w.phase === 'warmup') w.clock = 0;
    if (how !== 'win') w.tickets[team] = 0;
    if (how !== 'lose') w.tickets[foe] = 0;
    const { ran, met } = await this.held.run(40, () => store.get().screen === 'results');
    if (!met) throw new Error(`no results after ${ran} s, the screen is "${store.get().screen}"`);
    return { ran, results: how };
  }

  readonly orders: Orders = {
    kill: { opts: '', run: ([who = 'me', cause = 'crew']) => { this.held.solo.sim.destroy(need(this.places.vehicle(who), `no vehicle "${who}"`).id, cause as DeathCause); } },
    hit: { opts: 'by round at dir steep dist kill', run: ([who = ''], o) => this.hit(who, o) },
    xray: { opts: 't', run: ([who = ''], o) => this.xray(who, o) },
    say: { opts: 'by veh on onveh with cause help foe sp tone', run: async ([kind = '', ...text], o) => { this.held.core.events.push(tale(this.held.solo.sim, this.held.solo.localPlayerId, kind, text.join(' '), o)); await this.held.run(TICK); } },
    end: { opts: '', run: ([how = 'win']) => this.finish(how) },
    break: { opts: 'r', run: (args, o) => this.wreck(args, o) },
    blast: { opts: 'kg air', run: ([at = ''], o) => this.blast(at, o) },
  };
}
