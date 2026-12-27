import { Rng } from '../core/math.ts';
import type { ControlInput, PlayerAction, SpawnOptions } from '../core/types/input.ts';
import type { Era, MapId, Team, VehicleId } from '../core/types/ids.ts';
import type { GameSession } from './session.ts';
import type { WeatherPlan } from '../core/types/weather.ts';
import type { WorldState } from '../core/types/state.ts';
import type { Ballot } from '../core/types/lobby.ts';
import { MAPS } from '../world/maps/list.ts';
import { blocsFor } from '../content/blocs.ts';
import type { GameMap } from '../world/map.ts';
import { nextWeather } from '../world/weather.ts';
import { BOT_NAMES, BotBrain, runHand, type Difficulty, type Hand } from './bots/index.ts';
import { MatchSim, TICK, neutralInput } from './match/index.ts';
import { sideShut } from './match/seats.ts';
import { stakesFor } from './match/size.ts';
import { Smoother } from './match/smoother.ts';

export interface SoloOptions { map: GameMap; era: Era; weather: WeatherPlan; callsign: string; own: number; foes: number; difficulty: Difficulty; seed: number; sleds?: boolean; countries?: boolean; groundOnly?: boolean; durationS?: number; sidesS?: number; choose?: boolean; }

const BALLOT = 3;
const MAX_CATCH_UP_S = 0.12;
const TICK_BUDGET_MS = 34;

export class SoloSession implements GameSession {
  readonly mode = 'solo';
  readonly localPlayerId = 'local';
  readonly map: GameMap;
  readonly world: WorldState;
  readonly sim: MatchSim;
  onBallot: ((b: Ballot) => void) | null = null;
  onNext: ((map: MapId, side: Team) => void) | null = null;
  private ballot: Ballot | null = null;
  private readonly o: SoloOptions;
  private readonly bots: Hand[] = [];
  private readonly rng: Rng;
  /** A stream of its own, so paint and branches never change how a seeded battle plays out. */
  private readonly taste: Rng;
  private readonly smoother = new Smoother();
  private readonly input: ControlInput = neutralInput();
  private seen = true;
  private acc = 0;
  private tick = 0;

  constructor(o: SoloOptions) {
    this.o = o;
    this.map = o.map;
    this.rng = new Rng(o.seed ^ 0x5bd1e995);
    this.taste = new Rng(o.seed ^ 0x2f6b1d37);
    this.sim = new MatchSim({ era: o.era, map: o.map, weather: o.weather, seed: o.seed, stakes: stakesFor(o.map.id, o.own, o.foes), sleds: o.sleds, groundOnly: o.groundOnly, durationS: o.durationS, sidesS: o.sidesS, blocs: o.countries && !o.sleds && o.foes ? blocsFor(o.era, new Rng(o.seed ^ 0x3c6ef372).chance(0.5) ? 'blue' : 'red') : undefined });
    this.world = this.sim.world;
    const me = this.sim.addPlayer('local', o.callsign, false), { team } = me, foe = team === 'blue' ? 'red' : 'blue';
    if (!o.foes) for (const z of this.world.zones) { z.owner = team; z.control = team === 'blue' ? 1 : -1; }
    me.choosing = !!o.choose && o.foes > 0;
    this.sim.setInput('local', this.input);
    const names = BOT_NAMES.filter((n) => n.toLowerCase() !== o.callsign.trim().toLowerCase());
    for (let i = 0; i < o.own - 1 + o.foes; i++) {
      const id = `bot${i}`, name = names[i % names.length];
      this.sim.addPlayer(id, i < names.length ? name : `${name} ${1 + Math.floor(i / names.length)}`, true, i < o.foes ? foe : team);
      this.bots.push({ brain: new BotBrain(id, o.difficulty, o.seed + i), spawnAt: this.rng.range(0.3, 6) });
    }
    this.sim.onOver = () => this.nextBattle();
  }
  private get me() { return this.world.players.get('local')!; }
  /** Nothing moves before the side is chosen, so the teams can still trade places as a whole. */
  chooseSide(side: Team): string | null {
    const { me, world: w } = this, first = !!me.choosing, why = sideShut(w, me, side);
    if (why || (!first && me.team === side)) return why;
    if (first) {
      me.choosing = false;
      if (me.team !== side) for (const p of w.players.values()) p.team = p.team === 'blue' ? 'red' : 'blue';
      return null;
    }
    if (w.phase === 'ended') { me.team = side; return null; }
    const from = me.team, no = this.sim.changeSide('local', side);
    if (!no) this.trade(side, from);
    return no;
  }
  private trade(from: Team, to: Team) {
    const { players } = this.world, b = this.bots.find((x) => players.get(x.brain.playerId)?.team === from);
    if (!b) return;
    const id = b.brain.playerId, { name } = players.get(id)!;
    b.brain.retire(this.sim);
    this.sim.withdraw(id);
    this.sim.addPlayer(id, name, true, to);
    Object.assign(b, { brain: new BotBrain(id, this.o.difficulty, this.rng.int(2 ** 31)), spawnAt: this.world.time + this.rng.range(0.3, 6) });
  }
  vote(map: MapId) {
    const b = this.ballot;
    if (!b?.maps.includes(map)) return;
    this.ballot = { ...b, mine: map, votes: b.maps.map((m) => (m === map ? 1 : 0)) };
    this.onBallot?.(this.ballot);
  }
  private callVote() {
    const maps = MAPS.map((m) => m.id).filter((id) => id !== this.map.id);
    while (maps.length > BALLOT) maps.splice(this.rng.int(maps.length), 1);
    this.ballot = { maps, votes: maps.map(() => 0), mine: null };
    this.onBallot?.(this.ballot);
  }
  private nextBattle() {
    if (this.onNext && this.ballot) { this.onNext(this.ballot.mine ?? this.rng.pick(this.ballot.maps), this.me.team); return; }
    const w = this.world;
    this.sim.restart({ weather: nextWeather(w.weatherPlan, this.rng.int(2 ** 31)), keepSides: true });
    this.sim.setInput('local', this.input);
    for (const b of this.bots) b.spawnAt = w.time + this.rng.range(0.3, 6);
  }

  update(dt: number) {
    if (this.me.choosing) return;
    this.smoother.restore();
    this.acc = Math.min(this.acc + dt, MAX_CATCH_UP_S);
    const started = performance.now();
    while (this.acc >= TICK) {
      this.acc -= TICK;
      this.smoother.before(this.world);
      this.runBots();
      this.sim.step(TICK);
      if (this.world.phase === 'ended' && this.onNext && !this.ballot) this.callVote();
      this.seen = true;
      if (performance.now() - started > TICK_BUDGET_MS) this.acc %= TICK;
    }
    this.smoother.blend(this.world, this.acc / TICK);
  }
  private runBots() {
    this.tick++;
    this.bots.forEach((b, i) => runHand(this.sim, b, this.tick + i, this.rng, this.taste));
  }
  drainEvents() { return this.sim.drainEvents(); }
  /** A trigger pull shorter than one tick must be held until the simulation has seen it. */
  setInput(input: ControlInput) {
    const { input: i, seen } = this, fire = input.fire || (i.fire && !seen), second = input.fireSecondary || (i.fireSecondary && !seen);
    i.aim.copy(input.aim);
    Object.assign(i, { ...input, aim: i.aim, fire, fireSecondary: second });
    this.seen = false;
  }
  act(action: PlayerAction) { this.sim.act('local', action); }
  spawn(defId: VehicleId, opts: SpawnOptions) { this.me.choosing = false; return this.sim.spawn('local', defId, opts); }
  dispose() {}
}
