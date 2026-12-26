import type { PerspectiveCamera } from 'three';
import { clamp } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import type { Life } from '../life.ts';
import type { Battle } from '../session/battle.ts';
import type { Station } from '../station.ts';
import { store } from '../store.ts';
import type { Input } from './Input.ts';
import { graspOf } from './keys.ts';
import type { Overlays } from './overlays.ts';

export const TURN = 0.0021;

export class Looking {
  steps = 0;
  private readonly battle: Battle;
  private readonly station: Station;
  private readonly input: Input;
  private readonly overlays: Overlays;
  private readonly life: Life;
  private readonly camera: PerspectiveCamera;

  constructor(battle: Battle, station: Station, input: Input, overlays: Overlays, life: Life, camera: PerspectiveCamera) {
    this.battle = battle;
    this.station = station;
    this.input = input;
    this.overlays = overlays;
    this.life = life;
    this.camera = camera;
  }

  look(v: VehicleState | null, dt: number) {
    const { input, station, overlays, life, steps } = this, m = input.consume(), cfg = store.get().settings;
    this.steps = 0;
    if (!v) overlays.setMap('off');
    if (store.get().escOpen || overlays.paused || life.nuke.on) return;
    if (!v) { if (life.seen && (station.view === 'spectate' || station.view === 'ride') && store.get().screen === 'battle') this.lookOver(life.seen, m, steps, dt); return; }
    const def = getDef(v.defId), zoom = station.zoomOf(def);
    input.realm = def.kind;
    if (store.get().mapMode === 'map' && graspOf('map') === 'hold' && !input.down('map')) overlays.setMap('off');
    const k = TURN * (station.scoped ? cfg.sightSensitivity : cfg.sensitivity) / zoom;
    const dx = -m.dx * k, dy = -m.dy * k, around = input.on('freeLook');
    if (def.kind === 'ground') {
      const { seat } = station;
      station.zeroing.take(v);
      if (station.sitting && graspOf('sight') === 'hold') station.view = station.peer(input.down('sight'), station.sitting, v, def);
      if (station.sitting) station.view = seat.raise(input.on('binoculars'), station.sitting, v, def);
      if (station.sitting) station.view = seat.peek(around, station.sitting, v, def);
      if (station.sitting) seat.turn(station.sitting, dx, dy, zoom, v, def, dt, around);
      if (steps) this.reach(steps, def);
    } else {
      if (station.followBomb(input.on('follow'), v)) return;
      if (station.view === 'bombsight') { station.bombsight.steer(m.dx * cfg.sightSensitivity, -m.dy * cfg.sightSensitivity, steps, innerHeight, v, this.battle.session!.map); return; }
      station.pilot.steer(station.aimDir, v, def, this.camera.quaternion, -dx, dy, around, station.view === 'cockpit', cfg.invertPitch, dt);
      if (steps) this.reach(steps, def);
    }
  }
  private lookOver(v: VehicleState, m: { dx: number; dy: number }, steps: number, dt: number) {
    const { station } = this, def = getDef(v.defId), cfg = store.get().settings, k = TURN * cfg.sensitivity / station.near, riding = station.view === 'ride';
    if (def.kind === 'ground') station.seat.turn('chase', -m.dx * k, -m.dy * k, 1, v, def, dt);
    else station.pilot.steer(station.aimDir, v, def, this.camera.quaternion, m.dx * k, -m.dy * k, riding, false, cfg.invertPitch, dt);
    if (riding && steps) this.reach(steps, def);
  }
  private reach(steps: number, def: VehicleDef) {
    const { station } = this;
    if (def.kind === 'ground') station.seat.slide(steps, def); else station.flightDist = clamp(station.flightDist * (1 + steps * 0.1), 12, 70);
  }
}
