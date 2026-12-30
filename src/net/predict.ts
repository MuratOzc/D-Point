import { Rng, clamp } from '../core/math.ts';
import type { BattleMap } from '../world/types.ts';
import type { ControlInput } from '../core/types/input.ts';
import type { ShellState, VehicleState, WorldState } from '../core/types/state.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { VehicleDef } from '../core/types/vehicles.ts';
import { getDef } from '../content/index.ts';
import { Ruins } from '../battle/match/structures.ts';
import { fitness } from '../battle/damage/index.ts';
import { TICK } from '../battle/match/index.ts';
import type { Core, VehRt } from '../battle/match/core.ts';
import { selectAmmo, selectSalvo, stepWeapons } from '../battle/match/fire.ts';
import { allowed, moveVehicle } from '../battle/match/movement.ts';
import { usualStakes } from '../battle/match/size.ts';
import { Neighbours, type Heard } from './neighbours.ts';
import { newPose, copyPose, type Pose } from './protocol/pose.ts';

/** Predicted objects use ids the server can never hand out, so both can live in the same maps. */
const LOCAL_IDS = 2 ** 40;
let nextLocal = LOCAL_IDS;
export interface PredictedShot { weapon: number; at: number; localId: number; shell: string; auto: boolean; }
export interface TickResult { events: SimEvent[]; shells: ShellState[]; crushed: number[]; fate: 'crash' | 'breakup' | 'drowned' | null; fired: Pose | null; }

const twin = (v: VehicleState): VehicleState => ({ ...v, pos: v.pos.clone(), quat: v.quat.clone(), vel: v.vel.clone(), angVel: v.angVel.clone(), stick: v.stick.clone() });

export class Predictor {
  readonly body: VehicleState;
  readonly prev: Pose = newPose();
  private readonly aimed: Pose = newPose();
  readonly def: VehicleDef;
  private readonly core: Core;
  private readonly rt: VehRt;
  private readonly real: WorldState;
  readonly beside: Neighbours;

  constructor(v: VehicleState, world: WorldState, map: BattleMap, heard: (id: number) => Heard | undefined) {
    this.real = world;
    this.beside = new Neighbours(world, map, heard);
    this.def = getDef(v.defId);
    this.body = twin(v);
    copyPose(this.prev, this.body);
    const me = world.players.get(v.playerId);
    const shadow: WorldState = { ...world, shells: new Map(), vehicles: new Map([[v.id, this.body]]), players: new Map(me ? [[me.id, { ...me }]] : []), craters: [], smokes: [] };
    const def = this.def;
    this.rt = {
      v: this.body, def, fit: fitness(this.body, def), radius: Math.hypot(...def.dims) / 2, dead: false, nuke: false,
      trigger: def.weapons.map(() => false), cool: def.weapons.map(() => 0), burst: def.weapons.map(() => null), ammoCap: v.weapons.map((w) => [...w.ammo]), owed: [], smokeSupply: 0, fpeSupply: 0,
      ranging: 0, damage: new Map(), lastHitBy: null, fireBy: null, rewardAt: new Map(), scout: null, markAgainAt: 0, outS: 0, lockLos: false, lockCheck: 0, flaredAt: -99, turrets: [],
      history: null, poseAt: 0, poseOf: 0, poseBudget: 0, hitGround: false,
    } as VehRt;
    this.core = {
      world: shadow, map, rng: new Rng(v.id), inputs: new Map(), vehs: new Map([[v.id, this.rt]]), shells: new Map(), players: new Map(), wear: new Map(), ruins: new Ruins(v.id), stakes: usualStakes(map.id), reportAt: { blue: 0, red: 0 },
      flares: [], barrages: [], events: [], nextId: 0, tick: 0, external: false, history: false,
    } as Core;
  }

  tick(input: ControlInput, now: number, news: number): TickResult {
    const { body, def, core, rt, real, beside } = this, ground = def.kind === 'ground';
    copyPose(this.prev, body);
    rt.fit = fitness(body, def);
    if (ground) beside.gather(body, now, news);
    const m = moveVehicle(body, def, allowed(real, def, input), core.map, real.destroyed, beside.bodies(), TICK, rt.fit);
    if (ground) beside.step(body, now);
    const w = core.world;
    w.time = real.time;
    w.phase = real.phase;
    w.clock = real.clock;
    w.endReason = real.endReason;
    core.nextId = nextLocal;
    copyPose(this.aimed, body);
    const wDef = def.weapons[body.activeWeapon], blockMain = !this.barrelOk() && wDef?.mount === 'gun' && !wDef.byHandS;
    stepWeapons(core, rt, blockMain ? { ...input, fire: false } : input, TICK);
    nextLocal = core.nextId;
    const shells = [...core.shells.values()].map((s) => {
      if (s.firstDt > 0) {
        s.s.pos.addScaledVector(s.s.vel, s.firstDt);
        s.s.age += s.firstDt;
        s.s.dist += s.s.vel.length() * s.firstDt;
      }
      return s.s;
    });
    core.shells.clear();
    w.shells.clear();
    const events = core.events.filter((e) => e.t === 'shot' || e.t === 'reloaded');
    core.events = [];
    return { events, shells, crushed: m.crushed, fate: m.fate === 'crash' || m.fate === 'breakup' || m.fate === 'drowned' ? m.fate : null,
      fired: def.kind === 'ground' && events.some((e) => e.t === 'shot' && !this.isAuto(e.weapon)) ? this.aimed : null };
  }
  /** Firing through a wrecked barrel damages the crew; only the server may decide that. */
  private barrelOk() { return this.def.modules.every((m, i) => m.type !== 'barrel' || this.body.modules[i].hp > 0); }

  selectAmmo(weapon: number, ammo: number) { return selectAmmo(this.rt, weapon, ammo); }
  isAuto(weapon: number) { const w = this.def.weapons[weapon]; return !!w && (w.rpm !== undefined || (!w.byHandS && (w.magazine ?? 1) > 1) || (w.salvo ?? 1) > 1 || !!w.salvos); }
  selectSalvo(weapon: number, count: number) { return selectSalvo(this.rt, weapon, count); }
  pose(f: number, out: Pose) {
    const a = this.prev, b = this.body, k = clamp(f, 0, 1);
    copyPose(out, b);
    out.pos.lerpVectors(a.pos, b.pos, k);
    out.quat.copy(a.quat).slerp(b.quat, k);
    const turn = b.turretYaw - a.turretYaw;
    if (Math.abs(turn) < 1) out.turretYaw = a.turretYaw + turn * k;
    out.gunPitch = a.gunPitch + (b.gunPitch - a.gunPitch) * k;
  }
}
