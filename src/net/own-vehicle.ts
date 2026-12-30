import { Vector3 } from 'three';
import { clamp } from '../core/math.ts';
import type { ControlInput, PlayerAction } from '../core/types/input.ts';
import type { VehicleState, WorldState } from '../core/types/state.ts';
import type { GroundDef } from '../core/types/vehicles.ts';
import type { MapProp } from '../world/types.ts';
import type { SimEvent } from '../core/types/events.ts';
import { heave } from '../battle/ground/heave.ts';
import { heftOf } from '../world/props/heft.ts';
import { setEraSpent } from '../battle/damage/index.ts';
import { TICK, neutralInput } from '../battle/match/index.ts';
import { repairSeconds } from '../battle/match/actions.ts';
import { isSecondary, isStore } from '../battle/match/fire.ts';
import { shove } from '../battle/match/structures.ts';
import type { GameMap } from '../world/map.ts';
import { indicated, pressFlaps } from '../battle/air/flaps.ts';
import { OwnShots } from './own-shots.ts';
import { Predictor, type PredictedShot } from './predict.ts';
import { CRUSH_MAX, INPUT_HZ, applyPoseArray, applyStat, applyWeapon, copyPose, encodeInput, newPose, type FxRecord, type Pose, type ServerMsg, type StatWire, type VehicleWire } from './protocol.ts';
import type { Track } from './track.ts';
import { STAMP_HZ } from './wire.ts';
import type { Fate } from './protocol/input.ts';
import type { Echo } from './protocol/snapshot.ts';
import type { NetLink } from './link.ts';
import { now, type Timing } from './timing.ts';
import type { Timeline } from './timeline.ts';

const SEND_TICKS = Math.round(1 / TICK / INPUT_HZ), CRUSH_TICKS = 6;
const CONFIRM_S = 1, SILENT_S = 1.5, LATE_NEWS_S = 0.25, DRIFT_S = 0.1;
const SNAP_M = 6, CATCH_UP_S = 0.5;
const rounds = (w: { ammo: number[] }) => w.ammo.reduce((n, x) => n + x, 0);
const _d = new Vector3();

export class OwnVehicle {
  alive = false;
  corrections = 0;
  input: ControlInput = neutralInput();
  private predictor: Predictor | null = null;
  private acc = 0;
  private ticks = 0;
  private fix = 0;
  private fate: Fate = null;
  private readonly offset = new Vector3();
  private readonly shots = new OwnShots();
  private lastShot = -1;
  private loadedAt: number[] = [];
  private holdFire = 0;
  private sawFire = { main: false, second: false };
  private weaponStat: { stat: StatWire; done: boolean[] } | null = null;
  private ranDown: number[] = [];
  private readonly shoved = new Map<number, { left: number; until: number }>();
  private readonly tmp = newPose();
  private readonly world: WorldState;
  private readonly map: GameMap;
  private readonly timing: Timing;
  private readonly timeline: Timeline;
  private readonly tracks: ReadonlyMap<number, Track>;
  private readonly link: NetLink;
  constructor(world: WorldState, map: GameMap, timing: Timing, timeline: Timeline, tracks: ReadonlyMap<number, Track>, link: NetLink) {
    this.world = world;
    this.map = map;
    this.timing = timing;
    this.timeline = timeline;
    this.tracks = tracks;
    this.link = link;
  }

  get id(): number | undefined { return this.predictor?.body.id; }
  start(v: VehicleState, wire: VehicleWire, at: number) {
    this.fix = 0;
    this.fate = null;
    this.offset.set(0, 0, 0);
    this.acc = 0;
    this.shots.reset(v.weapons.length);
    this.loadedAt = [];
    this.weaponStat = null;
    this.predictor = new Predictor(v, this.world, this.map, (id) => this.tracks.get(id)?.last);
    this.alive = true;
    if (wire.wheel) this.overtake(this.predictor, wire.wheel, at);
  }
  stop() { this.predictor = null; this.alive = false; this.weaponStat = null; this.holdFire = 0; }
  forgetProps() {
    this.ranDown = [];
    this.shoved.clear();
  }
  private overtake(own: Predictor, w: NonNullable<VehicleWire['wheel']>, at: number) {
    const mine = this.input;
    this.acc = Math.min(1, (now() - this.timing.framed > 0.1 ? this.timing.clock.server : this.timing.clock.latest()) - at + Math.max(this.timing.rtt, w.lagS));
    this.input = { ...neutralInput(), throttle: w.throttle, steer: w.steer, brake: w.brake, aim: new Vector3(...w.aim) };
    while (this.acc >= TICK && !this.fate) { this.acc -= TICK; this.tick(own); }
    this.input = mine;
  }
  stat(s: StatWire) {
    const own = this.predictor, me = this.world.vehicles.get(s.id);
    if (!own) { if (me) applyStat(me, s, this.world.time); return; }
    applyStat(own.body, s, this.world.time, true);
    if (me) setEraSpent(me, s.era ?? []);
    this.weaponStat = { stat: s, done: own.body.weapons.map(() => false) };
    if (s.alive) return;
    if (me) {
      this.mirror(own, me, 1);
      applyStat(me, s, this.world.time);
      const t = this.tracks.get(s.id);
      t?.clear();
      t?.push(this.timing.clock.render, copyPose(newPose(), me));
      t?.adopt(me.pos);
    }
    this.stop();
  }
  correct(m: Extract<ServerMsg, { t: 'fix' }>) {
    const own = this.predictor;
    this.fix = m.n;
    this.corrections++;
    if (!own) return;
    own.pose(this.acc / TICK, this.tmp);
    this.tmp.pos.add(this.offset);
    applyPoseArray(own.body, m.pose);
    copyPose(own.prev, own.body);
    this.offset.copy(this.tmp.pos).sub(own.body.pos);
    if (m.hard || this.offset.length() > SNAP_M) this.offset.set(0, 0, 0);
    this.fate = null;
  }
  hear(echo: Echo | null, at: number) { if (echo) this.shots.hear(echo.stamp, at); }
  claim(r: Extract<FxRecord, { k: 'shell' | 'shot' }>, at: number): PredictedShot | null {
    const known = this.shots.claim(r, at);
    if (!known || known.auto) return known;
    this.holdFire = 0;
    const st = this.predictor?.body.weapons[known.weapon];
    if (st && this.world.time - known.at > this.timing.rtt + SILENT_S) st.reload = Math.max(st.reload, LATE_NEWS_S);
    return known;
  }
  justFired(weapon: number) { return this.world.time - this.lastShot < this.timing.rtt + 0.4 && this.predictor?.isAuto(weapon); }
  /** The answer to the last own push must not wait for its turn on the timeline: it would undo a push made meanwhile. */
  answer(e: SimEvent): 'old' | 'last' | null {
    const id = e.t === 'crater' ? e.crater.shift?.id : undefined, s = id === undefined ? undefined : this.shoved.get(id);
    if (!s) return null;
    s.left--;
    if (s.left > 0 && this.world.time < s.until) return 'old';
    this.shoved.delete(id!);
    return 'last';
  }
  update(dt: number, went: number, muted: boolean) {
    const own = this.predictor, me = own && this.world.vehicles.get(own.body.id);
    if (!own || !me || !this.alive) return;
    this.takeBack();
    this.syncWeapons(own);
    // No time may be dropped here: what a stutter swallows would throw the vehicle back on every other screen.
    this.acc = clamp(this.acc + went, 0, CATCH_UP_S);
    while (this.acc >= TICK) {
      this.acc -= TICK;
      const fired = this.fate ? null : this.tick(own);
      if (this.input.fire) this.sawFire.main = true;
      if (this.input.fireSecondary) this.sawFire.second = true;
      if ((++this.ticks % SEND_TICKS === 0 || fired) && !muted) this.sendInput(own, fired);
      if (this.ranDown.length && this.ticks % CRUSH_TICKS === 0 && !muted) this.link.send({ t: 'crush', ids: this.ranDown.splice(0, CRUSH_MAX) });
    }
    const b = own.body;
    if (b.fire > 0) b.fire += dt;
    if (b.repair.left > 0) b.repair.left = Math.max(0, b.repair.left - dt);
    this.offset.multiplyScalar(Math.exp(-9 * dt));
    this.mirror(own, me, this.acc / TICK);
    own.beside.show(this.acc / TICK);
  }
  act(a: PlayerAction): string | null {
    const own = this.predictor;
    if (!own) return null;
    if (a.type === 'selectWeapon') this.holdFire = 0;
    const w = a.type === 'selectWeapon' ? own.def.weapons[a.weapon] : undefined;
    if (a.type === 'selectWeapon' && w && (own.def.kind === 'air' ? isStore(w) : !isSecondary(own.def, w))) { own.body.activeWeapon = a.weapon; this.hold(a.weapon); }
    if (a.type === 'selectAmmo' && own.selectAmmo(a.weapon, a.ammo)) this.hold(a.weapon);
    if (a.type === 'salvo' && own.selectSalvo(a.weapon, a.count)) this.hold(a.weapon);
    if (a.type === 'flaps' && own.def.kind === 'air') { return pressFlaps(own.body, own.def, indicated(own.body)); }
    if (a.type === 'gear' && own.def.kind === 'air' && !own.body.grounded) own.body.gearDown = !own.body.gearDown;
    if (a.type === 'repair' && own.def.kind === 'ground') {
      const r = own.body.repair;
      if (r.kind === 'repair') { r.kind = 'none'; r.left = r.total = 0; }
      else if (r.kind !== 'extinguish' && own.body.fire <= 0) {
        const s = repairSeconds({ v: own.body, def: own.def });
        if (s > 0) { r.kind = 'repair'; r.left = r.total = s; }
      }
    }
    return null;
  }

  private get stamp(): number { return (this.timing.pace - this.acc) * STAMP_HZ; }
  private takeBack() {
    for (const s of this.shots.refused(this.timing.heard)) {
      if (s.auto) continue;
      this.world.shells.delete(s.localId);
      this.loadedAt[s.weapon] = 0;
    }
  }
  private syncWeapons(own: Predictor) {
    const ws = this.weaponStat, news = this.timing.heard, there = this.timing.clock.server + this.timing.rtt;
    if (!ws?.stat.own) return;
    ws.stat.own.weapons.forEach((sw, i) => {
      const st = own.body.weapons[i];
      if (!st || !this.shots.settled(i, news)) return;
      // A server that hung is behind: its clock says so, its date for the loaded gun stays the same.
      if (ws.done[i]) { const left = this.left(i, sw.ready - there); if (sw.ready && !own.isAuto(i) && Math.abs(left - st.reload) > DRIFT_S) st.reload = left; return; }
      if (rounds(sw) > rounds(st) && this.shots.spent(i, news)) return;
      ws.done[i] = true;
      applyWeapon(st, sw, there);
      if (sw.ready && !own.isAuto(i)) st.reload = this.left(i, sw.ready - there);
    });
    if (own.body.weapons.every((_, i) => this.shots.settled(i, news))) own.body.activeWeapon = ws.stat.aw;
  }
  /** The trip time is only guessed; a wrong guess must not load the gun faster than its crew can. */
  private left(i: number, said: number) { return Math.max(0, said, (this.loadedAt[i] ?? 0) - this.timing.pace - DRIFT_S); }
  private hold(i: number) {
    // The last input that was sent bears the present stamp and knows nothing of this yet.
    this.shots.change(i, this.stamp + 1);
    this.recheck(i);
  }
  private recheck(i: number) { if (this.weaponStat) this.weaponStat.done[i] = false; }
  private shove(own: Predictor, p: MapProp) {
    const w = this.world, h = heave(own.body, own.def as GroundDef, this.map, w.destroyed, p, () => true);
    if (!this.ranDown.includes(p.id)) {
      this.ranDown.push(p.id);
      this.shoved.set(p.id, { left: (this.shoved.get(p.id)?.left ?? 0) + 1, until: w.time + this.timing.rtt + 1.5 });
    }
    for (const crater of h?.moves ?? []) this.timeline.apply({ t: 'crater', crater });
    for (const id of h?.broken ?? []) if (!w.destroyed.has(id)) this.timeline.apply({ t: 'prop', propId: id, dir: [0, 0, 0] });
  }
  private tick(own: Predictor) {
    const w = this.world, r = own.tick(this.trigger(own), this.timing.own - this.acc, this.timing.heard);
    for (const id of r.crushed) {
      if (w.destroyed.has(id)) continue;
      const p = this.map.props[id];
      if (p && heftOf(p)) { this.shove(own, p); continue; }
      this.ranDown.push(id);
      _d.copy(own.body.vel).normalize();
      this.timeline.apply({ t: 'prop', propId: id, dir: this.map.props[id]?.part ? shove(own.body) : [_d.x, _d.y, _d.z] });
    }
    const loud = r.events.filter((e) => e.t === 'shot');
    this.timeline.events.push(...r.events);
    for (const s of r.shells) {
      w.shells.set(s.id, s);
      const e = loud.shift(), weapon = e?.weapon ?? own.def.weapons.findIndex((d) => d.ammo.some((a) => a.shell.id === s.def.id));
      if (weapon < 0) continue;
      const auto = own.isAuto(weapon);
      this.shots.add({ weapon, at: w.time, localId: s.id, shell: s.def.id, auto }, this.stamp);
      this.lastShot = w.time;
      if (!auto) this.loadedAt[weapon] = this.timing.pace - this.acc + own.body.weapons[weapon].reload;
      this.recheck(weapon);
      if (!auto && own.def.kind === 'ground') this.holdFire = w.time + Math.min(this.timing.rtt + CONFIRM_S, own.def.weapons[weapon].reloadS * 0.6);
    }
    this.fate = r.fate;
    return r.fired;
  }
  /** While the server is silent, or silent about the last round of a gun, nobody knows whether it is loaded. */
  private trigger(own: Predictor): ControlInput {
    const t = this.world.time, silent = own.def.kind === 'ground' && (t - this.timing.heard > SILENT_S || this.shots.waiting(own.body.activeWeapon, t - this.timing.rtt - SILENT_S));
    return silent ? { ...this.input, fire: false } : this.input;
  }
  private mirror(own: Predictor, me: VehicleState, f: number) {
    const b = own.body;
    own.pose(f, me);
    me.pos.add(this.offset);
    me.activeWeapon = b.activeWeapon;
    me.weapons = b.weapons; me.crew = b.crew; me.modules = b.modules; me.repair = b.repair; me.lock = b.lock;
    me.tow = b.tow; me.fire = b.fire; me.fpe = b.fpe; me.smoke = b.smoke; me.flares = b.flares; me.rangeM = b.rangeM;
    me.spottedUntil = b.spottedUntil; me.invulnerableUntil = b.invulnerableUntil; me.service = b.service; me.fuel = b.fuel;
  }
  private sendInput(own: Predictor, fired: Pose | null) {
    const i = this.input, hold = this.world.time < this.holdFire;
    const input: ControlInput = { ...i, fire: i.fire || this.sawFire.main || hold, fireSecondary: i.fireSecondary || this.sawFire.second };
    this.sawFire.main = this.sawFire.second = false;
    this.link.sendBytes(encodeInput({ fix: this.fix, vehicle: own.body.id, view: this.timing.clock.render, stamp: this.stamp, input, pose: fired ?? own.body, fate: this.fate, shot: fired !== null }, own.def.kind === 'air'));
  }
}
