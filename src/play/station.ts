import { Vector3 } from 'three';
import type { VehicleState } from '../core/types/state.ts';
import type { AirDef, GroundDef, VehicleDef } from '../core/types/vehicles.ts';
import { getDef } from '../content/index.ts';
import { BombCam } from './camera/bombCam.ts';
import { FlightView } from './camera/flightView.ts';
import { GLASSES_ZOOM, GroundView, type Seat } from './camera/groundView.ts';
import type { ViewMode } from './hud/frame.ts';
import { Cruise } from './input/cruise.ts';
import type { Input } from './input/Input.ts';
import { RotorHands } from './input/rotorHands.ts';
import type { Battle } from './session/battle.ts';
import { AirSight } from './sights/airSight.ts';
import { Bombsight } from './sights/bombsight.ts';
import { rayHit } from './sights/rays.ts';
import { Strike } from './sights/strike.ts';
import { Zeroing } from './sights/zeroing.ts';

export const APART: ReadonlySet<ViewMode> = new Set(['bombsight', 'bombcam', 'nuke', 'killcam']);
export const BOMBSIGHT_MIN_M = 90;
const nose = new Vector3();

export class Station {
  view: ViewMode = 'orbit';
  startView: ViewMode | null = null;
  readonly aimDir = new Vector3(0, 0, 1);
  readonly lookDir = new Vector3(0, 0, 1);
  readonly seat: GroundView;
  readonly zeroing: Zeroing;
  readonly cruise = new Cruise();
  readonly pilot = new FlightView();
  readonly rotor = new RotorHands();
  readonly guns = new AirSight();
  readonly strike = new Strike();
  readonly bombsight = new Bombsight();
  readonly bombcam = new BombCam();
  near = 1;
  magnified = 0;
  zoomed = false;
  thermal = false;
  flightDist = 30;
  private peering = false;
  private before: ViewMode = 'chase';
  private watched = false;
  private readonly battle: Battle;
  private readonly input: Input;

  constructor(battle: Battle, input: Input) {
    this.battle = battle;
    this.input = input;
    this.seat = new GroundView(this.lookDir, this.aimDir, {
      cast: (from, dir, max) => rayHit(battle.session!, from, dir, max, battle.vehicle?.id ?? -1).dist,
      height: (x, z, y) => battle.session!.map.height(x, z, y),
      wall: (from, dir, max) => {
        const hit = battle.session!.map.raycastProps(from, dir, max, battle.session!.world.destroyed, true);
        return hit && hit.prop.half[1] > 0.9 ? hit.dist : max;
      },
    });
    this.zeroing = new Zeroing(this.seat);
  }

  get sitting(): Seat | null { return this.view === 'chase' || this.view === 'sight' || this.view === 'binocular' ? this.view : null; }
  get scoped(): boolean { return this.view === 'sight' || this.view === 'binocular' || this.view === 'bombsight'; }
  zoomOf(def: VehicleDef | null) {
    return this.view === 'chase' || this.view === 'cockpit' || this.view === 'spectate' ? this.near : this.view === 'binocular' ? GLASSES_ZOOM : this.view === 'bombsight' ? this.bombsight.zoom : this.view === 'sight' && def?.kind === 'ground' ? def.optics.zooms[this.zoomed !== this.input.on('zoom') ? 1 : 0] : 1;
  }

  board(v: VehicleState, def: VehicleDef, used: boolean): boolean {
    const onItsWay = used && def.kind === 'air' && !def.rotor && !v.grounded;
    this.view = 'chase';
    this.thermal = this.zoomed = this.peering = false;
    this.near = 1;
    this.magnified = 0;
    this.cruise.stop();
    this.zeroing.reset();
    this.lookDir.set(0, 0, 1).applyQuaternion(v.quat);
    if (used && def.kind === 'ground') this.cruise.match(nose.set(0, 0, 1).applyQuaternion(v.quat).dot(v.vel) / (def.topKmh / 3.6));
    if (onItsWay) this.lookDir.setY(0).normalize();
    this.aimDir.copy(this.lookDir);
    this.rotor.reset();
    if (def.kind === 'air' && def.rotor) this.aimDir.setY(0).normalize();
    this.behind(v, def, used);
    if (this.startView) { this.view = this.startView; this.startView = null; }
    return onItsWay;
  }
  private behind(v: VehicleState, def: VehicleDef, used = false) {
    if (def.kind === 'ground') this.seat.reset(v, def, used); else { this.pilot.reset(v); this.flightDist = Math.max(...def.dims) * 1.6; }
  }
  ride(v: VehicleState) {
    this.view = 'ride';
    this.lookDir.set(0, 0, 1).applyQuaternion(v.quat);
    this.aimDir.copy(this.lookDir);
    this.behind(v, getDef(v.defId));
  }
  trail(v: VehicleState, def: AirDef) {
    if (!v.alive) return;
    nose.set(0, 0, 1).applyQuaternion(v.quat);
    if (def.rotor) nose.setY(0);
    if (nose.lengthSq() > 0.05) this.aimDir.copy(nose).normalize();
  }
  stepOut(v: VehicleState) {
    if (getDef(v.defId).kind === 'ground') this.seat.stepOut(); else if (APART.has(this.view)) this.takeStick(v, 'chase');
    this.view = 'spectate';
  }
  lookUp(v: VehicleState) { if (APART.has(this.view)) this.takeStick(v, 'chase'); else this.view = 'chase'; }
  takeStick(v: VehicleState, view: ViewMode) {
    this.view = view;
    if (APART.has(view)) return;
    this.aimDir.set(v.vel.x, 0, v.vel.z).normalize();
    this.pilot.reset(v);
  }

  peer(down: boolean, seat: Seat, v: VehicleState, def: GroundDef) {
    if (down === this.peering) return seat;
    this.peering = down;
    if (!down) this.seat.leaveSight();
    return down === (seat === 'sight') ? seat : this.seat.toggleSight(seat, v, def);
  }

  followBomb(down: boolean, v: VehicleState): boolean {
    if (!down) this.watched = false;
    if (this.view === 'bombcam') { if (!down) this.takeStick(v, this.before); return true; }
    if (!down || this.watched || !this.bombcam.open(this.battle.session!.world, v, this.battle.session!.map, this.aimDir)) return false;
    this.before = this.view;
    this.view = 'bombcam';
    return true;
  }
  leaveBomb(v: VehicleState | null) {
    this.watched = true;
    if (v) this.takeStick(v, this.before);
  }
  toggleBombsight(v: VehicleState, def: AirDef) {
    if (this.view === 'bombsight') { this.takeStick(v, 'chase'); return; }
    const s = this.battle.session!, ground = s.map.height(v.pos.x, v.pos.z), bomb = (i: number) => def.weapons[i]?.kind === 'bombs' || def.weapons[i]?.kind === 'nuke', full = (i: number) => bomb(i) && v.weapons[i].ammo.some((n) => n > 0);
    if (def.cls !== 'bomber' || this.view === 'bombcam' || v.grounded || v.pos.y - ground < BOMBSIGHT_MIN_M) return;
    const list = def.weapons.map((_, i) => i), pick = full(v.activeWeapon) ? v.activeWeapon : list.find(full) ?? list.find(bomb) ?? v.activeWeapon;
    if (pick !== v.activeWeapon) s.act({ type: 'selectWeapon', weapon: pick });
    this.view = 'bombsight';
    this.bombsight.open(v, ground);
  }
}
