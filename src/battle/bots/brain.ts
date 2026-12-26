import { Rng } from '../../core/math.ts';
import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import type { ControlInput, SpawnOptions } from '../../core/types/input.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { towedBy } from '../ground/tow.ts';
import { neutralInput, type MatchSim } from '../match/index.ts';
import { AirPilot } from './air.ts';
import { boardOf } from './board.ts';
import type { CrewTask, Ctx } from './context.ts';
import { GroundPilot } from './ground.ts';
import { HeliPilot } from './heli.ts';
import { natureOf, type Nature } from './nature.ts';
import { levelOf, nearestStep, skillAt, type Difficulty, type Skill } from './skill.ts';
import { pickSpawn, type SpawnMemory } from './spawn.ts';

export class BotBrain {
  readonly playerId: string;
  readonly difficulty: Difficulty;
  private readonly skill: Skill;
  private readonly nature: Nature;
  private readonly rng: Rng;
  private readonly input: ControlInput = neutralInput();
  private readonly memory: SpawnMemory;
  private ctx: Ctx | null = null;
  private pilot: GroundPilot | AirPilot | HeliPilot | null = null;
  private vehicleId = -1;

  constructor(playerId: string, level: Difficulty | number, seed: number) {
    const n = typeof level === 'number' ? level : levelOf(level);
    this.playerId = playerId;
    this.difficulty = nearestStep(n);
    this.skill = skillAt(n);
    this.nature = natureOf(seed);
    this.rng = new Rng(Math.imul(seed + 1, 0x9e3779b1));
    this.memory = { lastId: null, airLosses: 0, favourite: this.rng.int(64), saves: null };
  }
  get debug(): { stuckFor: number } & Record<string, unknown> {
    return { ...this.pilot?.debug, stuckFor: this.pilot instanceof GroundPilot ? this.pilot.stuckFor : 0 };
  }
  get task(): CrewTask { return this.pilot && this.ctx ? this.pilot.task(this.ctx) : { task: 'patrol' }; }

  chooseSpawn(sim: MatchSim): { defId: VehicleId; opts: SpawnOptions } {
    this.retire(sim);
    const pick = pickSpawn(sim, boardOf(sim), this.playerId, this.difficulty, this.rng, this.memory);
    this.memory.lastId = pick.defId;
    return pick;
  }

  think(sim: MatchSim, dt: number) {
    const p = sim.world.players.get(this.playerId), me = p?.vehicleId == null ? undefined : sim.world.vehicles.get(p.vehicleId);
    const board = boardOf(sim);
    if (!me?.alive) { this.retire(sim); return { input: neutralInput(), actions: [] }; }
    if (me.id !== this.vehicleId || !this.pilot || !this.ctx) {
      this.retire(sim);
      const def = getDef(me.defId);
      this.ctx = {
        sim, world: sim.world, map: sim.map, board, me, def, skill: this.skill, nature: this.nature, difficulty: this.difficulty, rng: this.rng,
        playerId: this.playerId, now: sim.world.time, dt, input: this.input, actions: [],
      };
      this.vehicleId = me.id;
      this.input.aim.set(0, 0, 1).applyQuaternion(me.quat);
      this.pilot = def.kind === 'ground' ? new GroundPilot(this.ctx as Ctx<GroundDef>) : def.rotor ? new HeliPilot(this.ctx as Ctx<AirDef>) : new AirPilot(this.ctx as Ctx<AirDef>);
    }
    const c = this.ctx;
    c.now = sim.world.time;
    c.dt = dt;
    c.actions = [];
    if (this.pilot instanceof GroundPilot) {
      this.pilot.think(c as Ctx<GroundDef>);
      if (me.tow) c.actions.push({ type: 'tow' });
      else if (towedBy(sim.world, me)) { this.input.throttle = this.input.steer = 0; this.input.brake = false; }
    }
    else this.pilot.think(c as Ctx<AirDef>);
    return { input: this.input, actions: c.actions };
  }

  retire(sim: MatchSim) {
    if (!this.pilot || !this.ctx) return;
    this.pilot.release(this.ctx);
    if (!(this.pilot instanceof GroundPilot) && !sim.world.vehicles.get(this.vehicleId)?.alive) this.memory.airLosses++;
    this.pilot = null;
    this.ctx = null;
    this.vehicleId = -1;
  }
}
