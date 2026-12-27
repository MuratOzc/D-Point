import { Vector3, type PerspectiveCamera } from 'three';
import { DEG, damp, v3 } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { leadPoint } from '../../battle/ballistics.ts';
import { NUKE } from '../../battle/match/consts.ts';
import type { GameSession } from '../../battle/session.ts';
import type { HitCam } from '../../view/scenes/hitcam.ts';
import type { Drop } from '../camera/drop.ts';
import { side } from '../../view/colours.ts';
import type { HitClock } from '../../view/xray/turn.ts';
import { gunPose } from '../camera/groundView.ts';
import type { Input } from '../input/Input.ts';
import type { Life } from '../life.ts';
import type { Battle } from '../session/battle.ts';
import { fallTime } from '../sights/bombsight.ts';
import { onScreen, rayHit } from '../sights/rays.ts';
import type { Station } from '../station.ts';
import { touching } from '../input/touching.ts';
import { store } from '../store.ts';
import type { HudFrame, ScreenPoint } from './frame.ts';
import type { HudOverlay } from './index.ts';

const at = new Vector3(), way = new Vector3(), muzzle = new Vector3(), still = new Vector3();
const AIM_M = 4000;

export interface DisplayParts { battle: Battle; station: Station; life: Life; input: Input; camera: PerspectiveCamera; hud: HudOverlay; hits: HitCam; blindHits: HitClock; drop: Drop; }
type Marks = Pick<HudFrame, 'aim' | 'bore' | 'pipper' | 'ccip' | 'lead' | 'hovered'>;

export class Display {
  frame: HudFrame | null = null;
  private readonly marks: Marks = { aim: null!, bore: null!, pipper: null, ccip: null, lead: null, hovered: null };
  private readonly parts: DisplayParts;

  constructor(parts: DisplayParts) { this.parts = parts; }

  clear() {
    const { hud, hits, blindHits } = this.parts;
    this.frame = null;
    hud.clear();
    hits.stop();
    blindHits.stop();
  }
  draw(v: VehicleState | null, dt: number, coarse: boolean) {
    const { hud } = this.parts, { screen } = store.get();
    if (screen !== 'battle' && screen !== 'deploy' && screen !== 'results') return;
    hud.lowDpr = coarse && !touching.on;
    this.frame = this.gather(v, dt);
    if (screen === 'battle' && !this.parts.drop.on) hud.draw(this.frame); else hud.clear();
  }

  private gather(v: VehicleState | null, dt: number): HudFrame {
    const { battle, station, life, input, camera, hits, blindHits } = this.parts, s = battle.session!, def = v ? getDef(v.defId) : null, w = innerWidth, h = innerHeight;
    const center: ScreenPoint = { x: w / 2, y: h / 2, visible: true }, { marks } = this;
    side.us = battle.me!.team;
    marks.aim = marks.bore = center;
    marks.pipper = marks.ccip = marks.lead = marks.hovered = null;
    if (v && def?.kind === 'ground') this.aimGun(s, v, def, marks); else if (v && def?.kind === 'air') this.aimPlane(s, v, def, dt, marks);
    return {
      dt, width: w, height: h, session: s, camera, me: battle.me!, vehicle: v, def, view: station.view, thermal: station.thermal, aim: marks.aim, bore: marks.bore, pipper: marks.pipper,
      zeroM: station.seat.zeroM, pxPerMrad: h / 2 / Math.tan((camera.fov * DEG) / 2) / 1000, zoom: station.zoomOf(def), ccip: marks.ccip, bomb: this.bombData(s, v), lead: marks.lead, hovered: marks.hovered,
      losses: hits.on ? { shade: hits.shade, under: hits.box } : blindHits.on ? { shade: blindHits.shade, under: null } : null,
      film: life.words,
      ride: life.ride.words,
      cruise: def?.kind === 'ground' ? station.cruise.gear : 0,
      keysHeld: { map: store.get().mapMode !== 'off', radio: input.on('radio') },
    };
  }
  private aimGun(s: GameSession, v: VehicleState, def: GroundDef, out: Marks) {
    const { station, camera } = this.parts, { seat } = station, p = gunPose(v, def), dir = way.set(0, 0, 1).applyQuaternion(p.quat), from = muzzle.copy(p.pos);
    if (station.view !== 'sight' && def.weapons[v.activeWeapon]?.kind === 'rockets') seat.sightDir(v, def, dir);
    const r = rayHit(s, from, dir, AIM_M, v.id);
    if (station.view === 'sight') {
      out.aim = onScreen(at.copy(camera.position).addScaledVector(station.lookDir, 1000), camera);
      out.hovered = rayHit(s, camera.position, camera.getWorldDirection(way), AIM_M, v.id).vehicle;
    } else {
      out.bore = onScreen(at.copy(from).addScaledVector(dir, r.dist < 0 ? 2000 : r.dist), camera);
      out.hovered = rayHit(s, camera.position, seat.gaze, AIM_M, v.id).vehicle;
      if (seat.astray) { seat.focus('chase', v, def, at, 3000); out.aim = onScreen(at, camera); }
    }
    if (v.lock) out.lead = this.leadOn(s, v.lock.targetId, def, from);
  }
  private aimPlane(s: GameSession, v: VehicleState, def: AirDef, dt: number, out: Marks) {
    const { station, camera, input } = this.parts, { guns, aimDir, strike, bombsight } = station;
    out.bore = onScreen(at.copy(v.pos).addScaledVector(way.set(0, 0, 1).applyQuaternion(v.quat), 1200), camera);
    const wd = def.weapons[v.activeWeapon], hit = strike.shell ? strike.hit : null;
    if (hit) out.ccip = onScreen(hit, camera);
    if (def.rotor) {
      const to = wd?.kind === 'atgm' && !input.on('fire') ? null : guns.ahead(s, v, def, aimDir), far = to ? to.distanceTo(v.pos) : rayHit(s, v.pos, aimDir, 3000, v.id).dist;
      guns.range = damp(guns.range, far < 0 ? 1200 : far, 7, dt);
      if (to) out.lead = onScreen(to, camera);
    } else if (guns.update(s, v, def, wd?.kind === 'rockets' ? hit : null, wd?.kind === 'atgm', dt)) {
      out.pipper = onScreen(guns.pipper, camera);
      if (guns.target) out.lead = onScreen(guns.lead, camera);
    }
    out.aim = station.view === 'bombsight' ? { ...onScreen(bombsight.mark, camera), ...(!bombsight.marked && { visible: false }) } : onScreen(at.copy(v.pos).addScaledVector(aimDir, guns.range), camera);
  }
  private leadOn(s: GameSession, targetId: number, def: GroundDef, from: Vector3): ScreenPoint | null {
    const t = s.world.vehicles.get(targetId), sh = def.weapons.find((w) => w.kind === 'autocannon' || w.kind === 'mg')?.ammo[0]?.shell;
    return t && sh ? onScreen(leadPoint(from, still, t.pos, t.vel, sh, at), this.parts.camera) : null;
  }
  private bombData(s: GameSession, v: VehicleState | null): HudFrame['bomb'] {
    const { view, strike, bombsight, bombcam } = this.parts.station;
    if (view === 'bombcam') return { altM: bombcam.altM, speedMs: bombcam.speed, fallS: bombcam.fallS, hit: v3(bombcam.hit), armed: strike.armed };
    if (view !== 'bombsight' || !v || !strike.shell) return null;
    const fallS = strike.shell.type === 'NUKE' ? NUKE.fallS : fallTime(v.pos, v.vel, strike.shell, bombsight.hit.y, s.world.weather.wind);
    return { altM: v.pos.y - bombsight.hit.y, speedMs: Math.hypot(v.vel.x, v.vel.z), fallS, hit: v3(bombsight.hit), armed: strike.armed };
  }
}
