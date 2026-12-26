import { Vector3, type PerspectiveCamera } from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { salvoOf } from '../../battle/match/index.ts';
import type { GameSession } from '../../battle/session.ts';
import type { Display } from '../hud/display.ts';
import { roundSlots, storeSlots } from '../hud/slots.ts';
import type { Life } from '../life.ts';
import type { Battle } from '../session/battle.ts';
import { rayHit } from '../sights/rays.ts';
import type { Station } from '../station.ts';
import { store, type ClientState } from '../store.ts';
import type { Input } from './Input.ts';
import { graspOf, hits, type ActionId } from './keys.ts';
import type { Looking } from './looking.ts';
import type { Overlays } from './overlays.ts';

const ROUNDS = ['round1', 'round2', 'round3', 'round4'] as const, STORES = ['store1', 'store2', 'store3', 'store4', 'store5'] as const;
const NEXT = new Set(['Mouse0', 'KeyD', 'ArrowRight', 'PadRT', 'PadRight']), PREVIOUS = new Set(['Mouse2', 'KeyA', 'ArrowLeft', 'PadLT', 'PadLeft']), DONE = new Set(['Space', 'PadA']);
const PING_M = 4000;
type On = (id: ActionId) => boolean;

export interface PressParts { battle: Battle; station: Station; input: Input; overlays: Overlays; looking: Looking; life: Life; display: Display; camera: PerspectiveCamera; }

export class Presses {
  private readonly parts: PressParts;

  constructor(parts: PressParts) {
    this.parts = parts;
    parts.input.onPress = (code, again) => this.press(code, again);
  }

  press(code: string, again: boolean) {
    const { battle, station, input, overlays, looking, life } = this.parts, s = battle.session, v = battle.vehicle, { screen, escOpen, mapMode, scoreboard } = store.get();
    if (!s) return;
    if (!again && hits(code, 'scores') && !input.held.has('AltLeft') && !input.held.has('ControlLeft')) store.set({ scoreboard: !scoreboard });
    if (code === 'Escape' && !again && screen === 'battle' && !escOpen) { overlays.escape(); return; }
    if (escOpen || life.nuke.on) return;
    if (!v) { if (life.ride.on) this.riding(code, again); else if (DONE.has(code) && !again && screen === 'battle') life.skip(); return; }
    if (overlays.paused) return;
    const def = getDef(v.defId), on: On = (id) => hits(code, id, def.kind);
    if (def.kind === 'ground' && station.view === 'sight') { if (on('zeroUp')) station.zeroing.step(1); if (on('zeroDown')) station.zeroing.step(-1); }
    else if (def.kind === 'air' || station.view === 'chase') { if (on('camNear')) looking.steps--; if (on('camFar')) looking.steps++; }
    if (again) return;
    input.flip(code);
    if (mapMode !== 'off' && code === 'Mouse2') { overlays.setMap('off'); return; }
    if (on('map')) overlays.setMap(mapMode === 'map' && graspOf('map') === 'toggle' ? 'off' : 'map');
    if (on('ping')) this.ping(s, v, def);
    if (on('switchWeapon')) this.cycleWeapon(s, v, def, (k) => k !== 'mg' && (def.kind === 'ground' || k !== 'autocannon'));
    if (def.kind === 'ground') this.crew(on, s, v, def, mapMode); else this.pilot(on, s, v, def);
  }

  private riding(code: string, again: boolean) {
    const { life, looking } = this.parts;
    if (hits(code, 'camNear')) looking.steps--;
    if (hits(code, 'camFar')) looking.steps++;
    if (again) return;
    if (NEXT.has(code)) life.ride.turn(1);
    if (PREVIOUS.has(code)) life.ride.turn(-1);
    if (DONE.has(code)) life.endRide();
  }
  private crew(on: On, s: GameSession, v: VehicleState, def: GroundDef, mapMode: ClientState['mapMode']) {
    const { station, overlays, display } = this.parts, { cruise } = station;
    roundSlots(def).slice(0, ROUNDS.length).forEach(({ weapon, ammo }, i) => {
      if (!on(ROUNDS[i])) return;
      if (weapon !== v.activeWeapon) s.act({ type: 'selectWeapon', weapon });
      s.act({ type: 'selectAmmo', weapon, ammo });
    });
    if (on('forward') || on('back')) cruise.stop();
    if (on('gearUp')) cruise.shift(1);
    if (on('gearDown')) cruise.shift(-1);
    if (on('artillery')) overlays.setMap(mapMode === 'artillery' ? 'off' : 'artillery');
    if (on('sight') && station.sitting && graspOf('sight') === 'toggle') station.view = station.seat.toggleSight(station.sitting, v, def);
    if (on('magnify') && station.view === 'sight') station.zoomed = !station.zoomed;
    if (on('thermal') && def.optics.thermal) station.thermal = !station.thermal;
    if (on('range')) { s.act({ type: 'range' }); if (def.optics.lrf) station.zeroing.lase(v); }
    if (on('repair')) s.act({ type: v.fire > 0 ? 'extinguish' : 'repair' });
    if (on('extinguish')) s.act({ type: 'extinguish' });
    if (on('smoke')) s.act({ type: 'smoke' });
    if (on('tow')) s.act({ type: 'tow' });
    if (on('scout')) { const t = display.frame?.hovered; if (t) s.act({ type: 'scout', targetId: t.id }); }
  }
  private pilot(on: On, s: GameSession, v: VehicleState, def: AirDef) {
    const { station } = this.parts;
    storeSlots(def).slice(0, STORES.length).forEach((weapon, i) => { if (on(STORES[i])) s.act({ type: 'selectWeapon', weapon }); });
    if (on('sight')) station.toggleBombsight(v, def);
    if (on('cockpit')) { if (station.view === 'bombsight') station.takeStick(v, 'cockpit'); else if (station.view !== 'bombcam') station.view = station.view === 'cockpit' ? 'chase' : 'cockpit'; }
    if (on('lock')) s.act({ type: 'lock' });
    if (on('flares')) s.act({ type: 'flares' });
    if (on('landingGear')) s.act({ type: 'gear' });
    if (on('flaps')) { if (def.rotor) station.rotor.hover = !station.rotor.hover; else s.act({ type: 'flaps' }); }
    if (on('salvo')) {
      const w = def.weapons[v.activeWeapon], st = v.weapons[v.activeWeapon], list = w?.salvos;
      if (list && st) s.act({ type: 'salvo', weapon: v.activeWeapon, count: list[(list.indexOf(salvoOf(w, st)) + 1) % list.length] });
    }
  }
  private cycleWeapon(s: GameSession, v: VehicleState, def: VehicleDef, ok: (kind: string) => boolean) {
    const list = def.weapons.map((w, i) => (ok(w.kind) ? i : -1)).filter((i) => i >= 0);
    if (list.length) s.act({ type: 'selectWeapon', weapon: list[(list.indexOf(v.activeWeapon) + 1) % list.length] });
  }
  private ping(s: GameSession, v: VehicleState, def: VehicleDef) {
    const { station, camera } = this.parts, { seat, sitting, lookDir } = station, p = new Vector3();
    if (def.kind === 'ground' && sitting) { if (seat.focus(sitting, v, def, p, PING_M, sitting === 'chase' ? seat.gaze : undefined) < 0) return; } else {
      const d = rayHit(s, camera.position, lookDir, PING_M, v.id).dist;
      if (d < 0) return;
      p.copy(camera.position).addScaledVector(lookDir, d);
    }
    s.act({ type: 'ping', x: p.x, z: p.z });
  }
}
