import { Quaternion, Vector3, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import type { AudioEngine } from '../../sound/index.ts';
import { clamp, smooth, v3 } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';
import type { DeathCause, ShellState, VehicleLook, VehicleState, WorldState } from '../../core/types/state.ts';
import type { DeathFilm, HitReport, Stance } from '../../core/types/hits.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import type { FxSystem } from '../../view/fx/index.ts';
import type { HitCam } from '../../view/scenes/hitcam.ts';
import { createRig } from '../../view/vehicles/index.ts';
import type { VehicleRig } from '../../view/vehicles/kit.ts';
import { stillState } from '../../view/xray/subject.ts';
import { lossesOf, type Loss } from '../hud/losses.ts';
import { KillCam, type Place } from './killCam.ts';
import { phrase, told } from '../../words/index.ts';

export const WRECK_S = 3;
export const AGAIN_S = 0.3;
const FADE_S = 0.35, CLOUD_M = 24, TIGHT_M = 9;
const SHOWN_MS = 75, STREAM_MS = 300, STREAM = 5, BURST_S = 1.2;
const LOST: Record<DeathCause, string> = {
  ammo: 'Your ammunition blew up', crew: 'Your crew was knocked out', fire: 'Your vehicle burned out', overpressure: 'Crushed by a blast', crash: 'You crashed', breakup: 'Your aircraft broke up in the air',
  nuke: '', bailout: 'You left the vehicle', drowned: 'Your vehicle drowned', fuel: 'Your fuel exploded',
};

export interface FilmWords {
  bars: number; dark: number;
  name: string; team: Team | null; sub: string; why: string; losses: Loss[];
  named: number; told: number;
  skip: number;
}
export interface FilmStage { scene: Scene; fx: FxSystem; map: BattleMap; rigs: ReadonlyMap<number, VehicleRig>; world: WorldState; adopt(o: Object3D): void; crisp: boolean; pixels: number; }
export interface Death { film: DeathFilm; shell: ShellDef | null; report: HitReport | null; victim: VehicleId; look?: VehicleLook; team: Team; wreckId: number; }
interface Ghost { state: VehicleState; rig: VehicleRig; def: VehicleDef; }

const at: Place = { pos: new Vector3(), quat: new Quaternion() }, way = new Vector3(), spot = new Vector3(), back = new Quaternion();
const metres = (m: number) => (m < 5 ? '' : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m < 100 ? Math.round(m) : Math.round(m / 10) * 10} m`);

export class Film {
  on = false;
  t = 0;
  words: FilmWords | null = null;
  private readonly xray: HitCam;
  private readonly audio: AudioEngine;
  private death: Death | null = null;
  private stage: FilmStage | null = null;
  private cam: KillCam | null = null;
  private shooter: Ghost | null = null;
  private victim: Ghost | null = null;
  private readonly rigs = new Map<number, VehicleRig>();
  private readonly shells = new Map<number, ShellState>();
  private readonly vehicles = new Map<number, VehicleState>();
  private readonly hidden = new Set<VehicleRig>();
  private readonly eye: PerspectiveCamera;
  private steps: (() => boolean)[] = [];
  private toldS = 0;
  private ran = 0;
  private readonly from = { shooter: 0, victim: 0 };
  private fired = 0;
  private hit = false;

  constructor(xray: HitCam, audio: AudioEngine, eye: PerspectiveCamera) { this.xray = xray; this.audio = audio; this.eye = eye; }

  get rolling(): boolean { return this.on && this.t >= 0; }
  get hitIn(): number { return this.cam!.hitAt - this.t; }
  get over(): boolean { return this.on && this.t >= this.cam!.end; }
  get pace(): number { return this.rolling ? this.cam!.pace(this.t) : 1; }

  start(d: Death, stage: FilmStage, wreck: number) {
    this.stop();
    const cam = this.cam = new KillCam(d.film, d.victim, stage.map, stage.world.destroyed), { film } = d;
    this.on = true;
    this.death = d;
    this.stage = stage;
    this.t = -wreck;
    this.ran = this.fired = 0;
    this.hit = false;
    const { by, shooter } = film, def = getDef(by.def), self = by.team === d.team && by.id === this.ownerId(d);
    this.words = {
      bars: 0, dark: 0, named: 0, told: 0, skip: 0,
      name: self ? phrase`Your own fault` : by.name, team: self ? null : by.team,
      sub: film.why === 'ram' ? rammedBy(def.name, getDef(d.victim).kind === 'air') : [by.weapon === 'Artillery' ? phrase`Called in artillery` : def.short, shooter && !self ? metres(spot.set(...shooter.pos).distanceTo(way.set(...film.victim.pos))) : ''].filter(Boolean).join(', '),
      why: '', losses: [],
    };
    this.steps = [
      () => {
        const { words } = this, vd = getDef(d.victim), story = d.report && this.xray.load(d.report, stage.pixels);
        this.toldS = story ? story.finale?.t ?? story.verdict : 0.5;
        if (story?.finale?.kind === 'ammo' && vd.kind === 'ground' && !vd.turret.yawLimit) cam.makeRoom(story.finale.t, vd.dims[1] * 0.3);
        words!.why = d.report ? (film.cause === 'crew' ? phrase`Crew knocked out` : phrase`Destroyed`) : film.why === 'ram' && film.cause === 'crash' ? phrase`Collision in the air` : told(LOST[film.cause]);
        words!.losses = d.report ? lossesOf(vd, { ...d.report, deathCause: film.cause }) : [];
        return true;
      },
      () => { this.victim = this.ghost(-101, d.victim, film.victim, d.look, d.report); return true; },
      () => { if (shooter && !self) this.shooter = this.ghost(-102, by.def, shooter, shooter.look, null); return true; },
      () => cam.survey(),
    ];
  }
  private ownerId(d: Death) { return this.stage!.world.vehicles.get(d.wreckId)?.playerId ?? ''; }
  stop() {
    if (!this.on) return;
    this.on = false;
    this.audio.setFilm(false);
    this.xray.stop();
    for (const r of this.hidden) r.root.visible = true;
    this.hidden.clear();
    for (const g of [this.shooter, this.victim]) if (g) { g.rig.root.removeFromParent(); g.rig.dispose(); }
    this.stage!.fx.setGaps([]);
    this.shooter = this.victim = this.words = this.stage = this.cam = this.death = null;
    this.rigs.clear();
    this.shells.clear();
    this.vehicles.clear();
  }

  private ghost(id: number, defId: VehicleId, s: Stance, look: VehicleLook | undefined, r: HitReport | null): Ghost {
    const def = getDef(defId), { stage } = this, state: VehicleState = { ...stillState(def), id, turretYaw: s.turretYaw, gunPitch: s.gunPitch, grounded: def.kind === 'ground', throttle: 0.9, rpm: 0.6, bornAt: -99, team: id === -101 ? this.death!.team : this.death!.film.by.team, ...(look && { look }) };
    state.vel.set(...s.vel);
    if (r) for (const p of r.parts) { const x = p.kind === 'crew' ? state.crew[p.index] : state.modules[p.index]; if (x) x.hp = Math.min(x.max, p.before); }
    const rig = createRig(defId, look);
    rig.enlist(stage!.crisp);
    stage!.adopt(rig.root);
    rig.root.visible = false;
    stage!.scene.add(rig.root);
    this.rigs.set(id, rig);
    return { state, rig, def };
  }

  update(dt: number) {
    const { cam, stage, death, words } = this;
    if (!this.on || !cam || !stage || !death || !words) return;
    const was = this.t;
    this.t += dt;
    const { t } = this, flow = dt * this.pace;
    this.ran += flow;
    if (this.steps.length && (this.steps[0]())) this.steps.shift();
    if (t >= 0) while (this.steps.length) if (this.steps[0]()) this.steps.shift();
    if (was < 0 && t >= 0) { this.audio.setFilm(true); if (death.report) this.xray.show(); }
    words.bars = smooth(-FADE_S, 0, t);
    words.dark = Math.max(smooth(-FADE_S, -0.05, t) * (1 - smooth(0.05, FADE_S, t)), smooth(cam.end - FADE_S, cam.end - 0.05, t));
    words.named = smooth(0.6, 1, t);
    words.told = smooth(cam.hitAt + this.toldS, cam.hitAt + this.toldS + 0.4, t);
    if (t < 0) return;
    this.stepAside();
    for (const [g, place] of [[this.shooter, 'shooter'], [this.victim, 'victim']] as const) if (g) {
      cam[place](t, at);
      g.state.pos.copy(at.pos);
      g.state.quat.copy(at.quat);
      g.rig.root.visible = true;
      g.rig.update(g.state, flow, g.def.kind === 'ground' ? (x, z) => stage.map.height(x, z, at.pos.y) : undefined);
    }
    const { victim, shooter } = death.film;
    if (t < this.opening) this.from.shooter = this.ran;
    if (!this.hit) this.from.victim = this.ran;
    const clear = [this.clearing(victim, death.victim, this.from.victim), ...(shooter ? [this.clearing(shooter, death.film.by.def, this.from.shooter)] : [])];
    stage.fx.setGaps(clear);
    if (was < 0) stage.fx.sweep(clear);
    this.shoot();
    this.fly();
    if (!this.hit && t >= cam.hitAt) { this.hit = true; this.strike(); }
  }
  private stepAside() {
    const { stage, death, hidden } = this, { film } = death!;
    for (const r of hidden) r.root.visible = true;
    hidden.clear();
    this.vehicles.clear();
    for (const v of stage!.world.vehicles.values()) {
      const near = [film.victim, film.shooter].some((s) => s && Math.hypot(v.pos.x - s.pos[0], v.pos.y - s.pos[1], v.pos.z - s.pos[2]) < TIGHT_M);
      if (!v.alive && v.id !== death!.wreckId && !near) { this.vehicles.set(v.id, v); continue; }
      const r = stage!.rigs.get(v.id);
      if (r) { r.root.visible = false; hidden.add(r); }
    }
    for (const g of [this.shooter, this.victim]) if (g) this.vehicles.set(g.state.id, g.state);
  }
  private clearing(s: Stance, id: VehicleId, from: number) {
    return { x: s.pos[0], z: s.pos[2], r: CLOUD_M + (getDef(id).kind === 'air' ? Math.hypot(...s.vel) * (WRECK_S + 0.3) : 0), age: this.ran - from };
  }
  private get weapon(): WeaponDef | null { const { film } = this.death!; return film.shooter ? getDef(film.by.def).weapons[film.shooter.weapon] ?? null : null; }
  private get beat(): number { const { weapon } = this, shell = this.death!.shell; return shell && shell.caliberMm < 57 && !shell.motor && shell.velocity > 200 ? clamp(60 / (weapon?.rpm ?? 600), 0.05, 0.4) : 0; }
  private get opening(): number { const cam = this.cam!, beat = this.beat / cam.pace(cam.fireAt); return beat ? cam.fireAt - Math.min(3, Math.floor(BURST_S / beat)) * beat : cam.fireAt; }
  private shoot() {
    const cam = this.cam!, { film, shell } = this.death!, { t } = this, beat = this.beat / cam.pace(cam.fireAt);
    if (!film.shooter || !shell || cam.kind === 'ram' || film.path.length < 2) return;
    const first = this.opening, rounds = beat ? Math.floor((Math.min(t, cam.fireAt + BURST_S / 2) - first) / beat) + 1 : t >= first ? 1 : 0;
    if (this.fired >= rounds) return;
    this.fired = rounds;
    way.set(...(film.path[1].slice(1) as [number, number, number])).sub(spot.set(...(film.path[0].slice(1) as [number, number, number])));
    if (this.shooter) { cam.shooter(t, at); spot.add(at.pos).sub(way.clone().set(...film.shooter.pos)); }
    this.play({ t: 'shot', vehicleId: this.shooter?.state.id ?? -101, weapon: film.shooter.weapon, shell, pos: v3(spot), dir: v3(way.normalize()) });
    this.shooter?.rig.recoil(film.shooter.weapon);
  }
  private fly() {
    const cam = this.cam!, { film, shell } = this.death!, { t, beat } = this;
    this.shells.clear();
    if (!shell || cam.kind === 'ram' || cam.kind === 'near') return;
    const lit: ShellDef = { ...shell, tracer: true }, put = (id: number, dist: number) => { this.shells.set(id, { id, def: id === -200 ? shell : lit, ownerId: -102, team: film.by.team, pos: spot.clone(), vel: way.clone().multiplyScalar(SHOWN_MS), age: 0.2 + dist / Math.max(shell.velocity, 60), dist, targetId: null }); };
    if (cam.round(t, spot, way)) put(-200, cam.flown(t));
    if (beat) for (let k = 1; k <= STREAM; k++) {
      const s = (Math.min(0, t - cam.fireAt) * cam.pace(cam.fireAt) + k * beat) * STREAM_MS + cam.flown(t);
      if (s > 0 && cam.along(s, spot, way)) put(-200 - k, s);
    }
    this.stage!.fx.close = this.shells.get(-200) ?? null;
  }
  private strike() {
    const cam = this.cam!, { film, shell, report } = this.death!, end = film.path.at(-1), pos = end ? ([end[1], end[2], end[3]] as const) : film.victim.pos;
    if (cam.kind === 'ram') {
      const { victim, shooter } = film, mid = spot.set(...victim.pos).add(way.set(...shooter!.pos)).multiplyScalar(0.5), dir = way.sub(mid).normalize().negate();
      if (this.victim!.def.kind === 'air') this.play({ t: 'explosion', pos: v3(mid), tntKg: 4, surface: 'air' });
      else this.play({ t: 'armorHit', pos: [mid.x, mid.y + 1, mid.z], normal: v3(dir.clone().negate()), outcome: 'nopen', shell: this.victim!.def.weapons[0].ammo[0].shell, victimId: -101, dir: v3(dir) });
      return;
    }
    if (!shell || !report) return;
    cam.along(1e9, spot, way);
    if (report.outcome !== 'splash') this.play({ t: 'armorHit', pos: [...pos], normal: v3(way.clone().negate()), outcome: report.outcome, shell, victimId: -101, dir: v3(way), hull: report.entry });
    if (shell.tntKg >= 0.03) this.play({ t: 'explosion', pos: [...pos], tntKg: shell.tntKg, surface: report.outcome === 'splash' ? 'dirt' : 'metal' });
  }
  private play(e: Extract<SimEvent, { t: 'shot' | 'armorHit' | 'explosion' }>) {
    const world = this.world(this.stage!.world);
    this.stage!.fx.onEvent(e, world, this.rigs);
    this.audio.film(e, world);
  }
  world(w: WorldState) {
    if (!this.rolling) return w;
    return Object.assign(Object.create(w) as WorldState, { vehicles: this.vehicles, shells: this.shells });
  }

  place(cam: PerspectiveCamera, t = this.t) { return this.cam!.place(cam, t); }
  draw(cam: PerspectiveCamera) {
    const c = this.cam, d = this.death;
    if (!this.rolling || !c || !d?.report || this.t < c.hitAt - 0.12) return;
    const { eye } = this, { victim } = d.film;
    back.fromArray(victim.quat).invert();
    eye.position.copy(cam.position).sub(spot.set(...victim.pos)).applyQuaternion(back);
    eye.quaternion.copy(back).multiply(cam.quaternion);
    eye.fov = cam.fov;
    eye.aspect = cam.aspect;
    this.xray.follow(this.t - c.hitAt, eye, smooth(c.hitAt - 0.12, c.hitAt + 0.3, this.t));
  }
}
const rammedBy = (name: string, air: boolean) => { const an = /^[AEIOU]/.test(name); return air ? (an ? phrase`Collided with you in an ${name}` : phrase`Collided with you in a ${name}`) : an ? phrase`Rammed you with an ${name}` : phrase`Rammed you with a ${name}`; };
export const lostWords = (cause: DeathCause, leftArea: boolean): string => (leftArea ? phrase`You left the battle area` : told(LOST[cause]));
export const NO_WORDS: FilmWords = { bars: 0, dark: 0, name: '', team: null, sub: '', why: '', losses: [], named: 0, told: 0, skip: 0 };
