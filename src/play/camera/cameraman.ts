import { Vector3, type PerspectiveCamera } from 'three';
import { DEG, clamp, damp, lerp } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef, VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import type { Muster } from '../../view/scenes/muster.ts';
import type { Overlook } from '../../view/scenes/overlook.ts';
import { sightline } from '../../view/vehicles/look/leaves.ts';
import type { BattleMap } from '../../world/types.ts';
import type { Commands } from '../input/commands.ts';
import type { Input } from '../input/Input.ts';
import type { Life } from '../life.ts';
import type { Battle } from '../session/battle.ts';
import { APART, BOMBSIGHT_MIN_M, type Station } from '../station.ts';
import { store } from '../store.ts';
import type { Drop } from './drop.ts';
import { Feel } from './feel.ts';
import { eyePoint } from './flightView.ts';

const UP = new Vector3(0, 1, 0), axis = new Vector3();
const OUTSIDE_ZOOM = 2.8;

export interface CameraParts { battle: Battle; station: Station; commands: Commands; life: Life; input: Input; muster: Muster; overlook: Overlook; drop: Drop; }

export class Cameraman {
  readonly feel = new Feel();
  private readonly cam: PerspectiveCamera;
  private readonly parts: CameraParts;
  private shown: Station['view'] = 'orbit';
  private wide = 62;
  private wasFar = false;

  constructor(cam: PerspectiveCamera, parts: CameraParts) { this.cam = cam; this.parts = parts; }

  move(v: VehicleState | null, dt: number, flow: number) {
    const { cam } = this, { battle, station, life, muster, overlook, drop } = this.parts, { settings: cfg, screen } = store.get(), s = battle.session!, st = battle.stage!, { map } = s;
    const def = v ? getDef(v.defId) : null;
    let fov = cfg.fov;
    sightline.value = !(v ?? life.seen) || station.view === 'sight' || APART.has(station.view) ? 0 : station.view === 'binocular' ? 7 : station.seat.camDist + 5;
    if (v && def?.kind === 'air') station.strike.aim(s, v, def, def.era === 'modern' || station.view === 'bombsight');
    this.leaveApart(v, flow);
    if (APART.has(station.view)) {
      if (v) st.rigs.get(v.id)?.setFirstPerson(false);
      fov = this.placeApart(v, map, flow, fov);
      cam.getWorldDirection(station.lookDir);
    } else if (screen === 'deploy' && overlook.pose(cam)) {
      fov = overlook.fov;
    } else if ((screen === 'deploy' || screen === 'results' || store.get().rehearsal) && muster.pose(cam, dt, s.world)) {
      fov = muster.fov;
    } else if (v && def?.kind === 'ground') {
      st.rigs.get(v.id)?.setFirstPerson(station.view === 'sight');
      const zoom = station.zoomOf(def);
      station.magnified = station.view !== 'sight' ? 0 : !station.magnified || Math.abs(station.magnified - zoom) < 0.03 ? zoom : damp(station.magnified, zoom, 16, dt);
      if (station.sitting) fov = station.seat.place(station.sitting, v, def, station.magnified || zoom, cam.position, cam.quaternion) || fov;
    } else if (v && def?.kind === 'air') {
      const cockpit = station.view === 'cockpit';
      st.rigs.get(v.id)?.setFirstPerson(cockpit);
      station.pilot.update(station.aimDir, dt);
      if (cockpit) {
        station.pilot.cockpit(v, station.aimDir, dt, cam.quaternion);
        eyePoint(v, def, v.gLoad, cam.position);
        fov = 72;
      } else fov = this.follow(v, def, map);
      cam.getWorldDirection(station.lookDir);
    } else if (life.seen && (station.view === 'spectate' || station.view === 'ride')) {
      const lost = life.seen, own = getDef(lost.defId);
      if (own.kind === 'ground') station.seat.place('chase', lost, own, 1, cam.position, cam.quaternion);
      else { if (station.view === 'ride') station.trail(lost, own); station.pilot.update(station.aimDir, dt); fov = this.follow(lost, own, map); cam.getWorldDirection(station.lookDir); }
    } else this.circle(map);
    this.feel.update(flow, v, def, st.fx.shake, s.world.weather.wind);
    this.feel.apply(cam, station.view, station.zoomOf(def), cfg.shake);
    if (screen !== 'battle' || APART.has(station.view)) drop.stop(); else fov = drop.apply(cam, v?.pos ?? null, fov, dt, (x, z) => map.height(x, z));
    this.focus(v, def, fov, dt);
  }

  private leaveApart(v: VehicleState | null, flow: number) {
    const { battle, station, commands } = this.parts, { world, map } = battle.session!;
    if (station.view === 'bombcam' && !station.bombcam.update(world, map, flow) && !(v && station.bombcam.open(world, v, map, commands.control.aim))) station.leaveBomb(v);
    if (station.view === 'bombsight' && v && v.pos.y - map.height(v.pos.x, v.pos.z) < BOMBSIGHT_MIN_M * 0.7) station.takeStick(v, 'chase');
  }
  private placeApart(v: VehicleState | null, map: BattleMap, flow: number, fov: number): number {
    const { cam } = this, { station, life } = this.parts;
    if (station.view === 'nuke') return life.nuke.place(cam, map, flow);
    if (station.view === 'killcam') return life.film.place(cam);
    if (station.view === 'bombcam') return station.bombcam.place(cam);
    if (!v) return fov;
    if (station.strike.shell) station.bombsight.update(v, station.strike.hit, flow);
    return station.bombsight.place(v, cam.position, cam.quaternion);
  }
  private follow(v: VehicleState, def: AirDef, map: BattleMap): number {
    const { cam } = this, { pilot, flightDist } = this.parts.station;
    pilot.chase(cam.quaternion);
    cam.position.copy(v.pos).add(axis.set(0, def.dims[1] * (def.rotor ? 1.3 : 0.75), flightDist).applyQuaternion(cam.quaternion));
    cam.position.y = Math.max(cam.position.y, map.height(cam.position.x, cam.position.z) + 1.5);
    return store.get().settings.fov + clamp((v.vel.length() - 120) * 0.03, 0, 8);
  }
  private circle(map: BattleMap) {
    const { cam } = this, z = map.zones[1], a = performance.now() / 40_000;
    axis.set(z.x, map.height(z.x, z.z) + 20, z.z);
    cam.position.set(axis.x + Math.sin(a) * 330, axis.y + 95, axis.z + Math.cos(a) * 330);
    cam.position.y = Math.max(cam.position.y, map.height(cam.position.x, cam.position.z, axis.y) + 3);
    cam.up.copy(UP);
    cam.lookAt(axis);
  }
  private focus(v: VehicleState | null, def: VehicleDef | null, wanted: number, dt: number) {
    const { cam } = this, { station, input } = this.parts, { view, lookDir } = station;
    const far = this.parts.drop.high || (store.get().screen === 'deploy' && this.parts.overlook.on), cut = far || this.wasFar !== far || this.shown !== view && (APART.has(view) || APART.has(this.shown));
    this.shown = view;
    this.wasFar = far;
    this.wide = cut || view === 'sight' || view === 'binocular' ? wanted : lerp(this.wide, wanted, 1 - Math.exp(-8 * dt));
    station.near = view === 'chase' || view === 'cockpit' || view === 'spectate' ? damp(station.near, input.on('zoom') ? OUTSIDE_ZOOM : 1, 13, dt) : 1;
    const fov = 2 * Math.atan(Math.tan(this.wide * DEG / 2) / station.near) / DEG;
    // A cabin roof and its sides are closer than 0.25 m, and a nearer plane costs distant depth precision: the sky can spare it, the view ahead cannot.
    const inside = view === 'cockpit' && v !== null, roof = inside && axis.set(0, 1, 0).applyQuaternion(v.quat).dot(lookDir) > 0.5;
    const side = inside && axis.set(0, 0, 1).applyQuaternion(v.quat).dot(lookDir) < 0.75;
    const near = far || view === 'bombsight' || view === 'nuke' ? 5 : def?.kind === 'air' && (view === 'chase' || view === 'bombcam') ? 1.5 : roof ? 0.08 : side ? 0.12 : 0.25;
    if (Math.abs(cam.fov - fov) > 0.01 || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
}
