import { Rng } from '../core/math.ts';
import type { ControlInput, PlayerAction, SpawnOptions } from '../core/types/input.ts';
import type { Era, VehicleId } from '../core/types/ids.ts';
import type { GameSession } from './session.ts';
import type { WeatherPlan } from '../core/types/weather.ts';
import type { WorldState } from '../core/types/state.ts';
import { blocsFor } from '../content/blocs.ts';
import type { GameMap } from '../world/map.ts';
import { nextWeather } from '../world/weather.ts';
import { BOT_NAMES, BotBrain, runHand, type Difficulty, type Hand } from './bots/index.ts';
import { MatchSim, TICK, neutralInput } from './match/index.ts';
import { stakesFor } from './match/size.ts';
import { Smoother } from './match/smoother.ts';

export interface SoloOptions { map: GameMap; era: Era; weather: WeatherPlan; callsign: string; own: number; foes: number; difficulty: Difficulty; seed: number; sleds?: boolean; countries?: boolean; }

const MAX_CATCH_UP_S = 0.12;
const TICK_BUDGET_MS = 34;

export class SoloSession implements GameSession {
  readonly mode = 'solo';
  readonly localPlayerId = 'local';
  readonly map: GameMap;
  readonly world: WorldState;
  readonly sim: MatchSim;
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
    this.map = o.map;
    this.rng = new Rng(o.seed ^ 0x5bd1e995);
    this.taste = new Rng(o.seed ^ 0x2f6b1d37);
    this.sim = new MatchSim({ era: o.era, map: o.map, weather: o.weather, seed: o.seed, stakes: stakesFor(o.map.id, o.own, o.foes), sleds: o.sleds, blocs: o.countries && !o.sleds && o.foes ? blocsFor(o.era, new Rng(o.seed ^ 0x3c6ef372).chance(0.5) ? 'blue' : 'red') : undefined });
    this.world = this.sim.world;
    const { team } = this.sim.addPlayer('local', o.callsign, false), foe = team === 'blue' ? 'red' : 'blue';
    if (!o.foes) for (const z of this.world.zones) { z.owner = team; z.control = team === 'blue' ? 1 : -1; }
    this.sim.setInput('local', this.input);
    const names = BOT_NAMES.filter((n) => n.toLowerCase() !== o.callsign.trim().toLowerCase());
    for (let i = 0; i < o.own - 1 + o.foes; i++) {
      const id = `bot${i}`, name = names[i % names.length];
      this.sim.addPlayer(id, i < names.length ? name : `${name} ${1 + Math.floor(i / names.length)}`, true, i < o.foes ? foe : team);
      this.bots.push({ brain: new BotBrain(id, o.difficulty, o.seed + i), spawnAt: this.rng.range(0.3, 6) });
    }
    this.sim.onOver = () => this.nextBattle();
  }
  private nextBattle() {
    const w = this.world;
    this.sim.restart({ weather: nextWeather(w.weatherPlan, this.rng.int(2 ** 31)), keepSides: true });
    this.sim.setInput('local', this.input);
    for (const b of this.bots) b.spawnAt = w.time + this.rng.range(0.3, 6);
  }

  update(dt: number) {
    this.smoother.restore();
    this.acc = Math.min(this.acc + dt, MAX_CATCH_UP_S);
    const started = performance.now();
    while (this.acc >= TICK) {
      this.acc -= TICK;
      this.smoother.before(this.world);
      this.runBots();
      this.sim.step(TICK);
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
  spawn(defId: VehicleId, opts: SpawnOptions) { return this.sim.spawn('local', defId, opts); }
  dispose() {}
}
