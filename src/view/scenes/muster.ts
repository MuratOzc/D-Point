import * as THREE from 'three';
import { clamp, damp } from '../../core/math.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleLook, VehicleState, WorldState } from '../../core/types/state.ts';
import { fielded, getDef, startsForward } from '../../content/index.ts';
import { Duel } from './duel.ts';
import { CORNER, aim, findSpot, type Ground, type Spot } from './spot.ts';
import { createRig } from '../vehicles/index.ts';
import type { VehicleRig } from '../vehicles/kit.ts';
import { restOn } from '../vehicles/rest.ts';
import { stillState } from '../xray/subject.ts';

export interface MusterWish { id: VehicleId; look: VehicleLook; team: Team; point: SpawnOptions['point']; }
interface Unit { def: VehicleDef; rig: VehicleRig | null; state: VehicleState; flying: boolean; side: 1 | -1; half: THREE.Vector3; centre: THREE.Vector3; look: string; age: number; }

const FOV = 38, ORBIT_M = 3400, FLY_M = 640;
const SHOT = { turn: CORNER, pitch: 0.12, zoom: 0.86 };
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion();
const smoothTo = (from: number, to: number, k: number) => (k === 1 ? to : from + (to - from) * k);

function unitOf(def: VehicleDef): Omit<Unit, 'rig' | 'state' | 'look'> {
  const g = def.kind === 'ground' ? def : null, nose = g ? Math.max(def.dims[2] / 2, g.turret.pivot[2] + g.gun.pivot[2] + g.gun.barrelLength) : def.dims[2] / 2;
  return {
    def, flying: false, side: 1, age: 0,
    half: new THREE.Vector3((def.kind === 'air' ? Math.max(def.wingSpan, (def.rotor?.radius ?? 0) * 1.2) : def.dims[0]) / 2, def.dims[1] / 2, (nose + def.dims[2] / 2) / 2), centre: new THREE.Vector3(0, g ? def.dims[1] * 0.47 : 0, (nose - def.dims[2] / 2) / 2),
  };
}

export class Muster {
  readonly frame = { left: 0, right: 1, top: 0, bottom: 1 };
  readonly fov = FOV;
  readonly duel = new Duel();
  private readonly canvas: HTMLElement;
  private stage: Ground | null = null;
  private unit: Unit | null = null;
  private wish: MusterWish | null = null;
  private place = '';
  private readonly spots = new Map<string, Spot>();
  private cut = true;
  private readonly user = { turn: 0, pitch: 0, zoom: 1, spin: 0, idle: 0 };
  private taken: THREE.PerspectiveCamera | null = null;
  private readonly cam = { turn: CORNER, pitch: 0.13, dist: 20, x: 0, y: 0, at: new THREE.Vector3() };
  private drag: { id: number; x: number; y: number } | null = null;
  private open: AbortController | null = null;
  private time = 0;

  constructor(canvas: HTMLElement) { this.canvas = canvas; }

  attach(stage: Ground) { this.detach(); this.taken = null; this.stage = stage; this.spots.clear(); this.apply(); this.duel.attach(stage); }
  detach() { this.duel.detach(); this.drop(); this.stage = null; }
  private drop() {
    this.unit?.rig?.dispose();
    this.unit = null;
    this.place = '';
  }

  begin() {
    this.open?.abort();
    const { signal } = this.open = new AbortController(), c = this.canvas, u = this.user;
    this.cut = true;
    c.addEventListener('pointerdown', (e) => { if (e.button) return; this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; }, { signal });
    c.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      Object.assign(d, { x: e.clientX, y: e.clientY });
      u.turn -= dx * 0.0062;
      u.spin = -dx * 0.0062;
      u.pitch += dy * 0.004;
      u.idle = 0;
    }, { signal });
    const end = () => { this.drag = null; c.style.cursor = 'grab'; };
    c.addEventListener('pointerup', end, { signal });
    c.addEventListener('pointercancel', end, { signal });
    c.addEventListener('wheel', (e) => { u.zoom = clamp(u.zoom * (1 + Math.sign(e.deltaY) * 0.09), 0.5, 1.9); }, { signal, passive: true });
    c.style.cursor = 'grab';
    c.style.touchAction = 'none';
  }
  end() { this.open?.abort(); this.open = this.drag = null; this.canvas.style.cursor = ''; this.drop(); }
  turn(by: number) { this.user.turn += by; this.user.idle = 0; }

  show(w: MusterWish) { this.wish = w; this.apply(); }
  follow(v: VehicleState) {
    const u = this.unit;
    if (!this.stage || !this.open) return;
    if (u && !u.rig && u.state.id === v.id) { u.state = v; return; }
    this.drop();
    this.cut = true;
    this.unit = { ...unitOf(getDef(v.defId)), rig: null, state: v, look: '' };
  }
  get turning(): boolean { return this.drag !== null; }
  private apply() {
    const s = this.stage, w = this.wish;
    if (!s || !w || !this.open) return;
    const def = getDef(fielded(w.id, s.map.climate)), look = JSON.stringify(w.look);
    if (this.unit?.def !== def || !this.unit.rig) {
      this.drop();
      const rig = createRig(def.id, w.look);
      s.adopt(rig.root);
      s.scene.add(rig.root);
      this.unit = { ...unitOf(def), rig, state: stillState(def), look };
    } else if (this.unit.look !== look) {
      this.unit.look = look;
      if (this.unit.rig.setLook(w.look)) s.adopt(this.unit.rig.root);
    }
    const place = `${w.team}|${w.point}`;
    if (place !== this.place) { this.place = place; this.stand(this.unit, w); }
  }
  private stand(u: Unit, w: MusterWish) {
    const { map } = this.stage!, st = u.state, base = map.spawns[w.team];
    this.cut = true;
    u.flying = w.point === 'air';
    st.vel.set(0, 0, 0);
    st.throttle = 0;
    if (u.def.kind === 'air' && !startsForward(u.def)) {
      u.side = 1;
      st.gearDown = !u.flying;
      if (u.flying) { st.throttle = 0.8; this.fly(u, 0); return; }
      const f = base.airfield, back = f.length / 2 - 20, rest = restOn(u.def, u.rig!, st);
      st.pos.set(f.x - Math.sin(f.yaw) * back, 0, f.z - Math.cos(f.yaw) * back);
      st.pos.y = map.height(st.pos.x, st.pos.z) + rest.y;
      st.quat.setFromAxisAngle(UP, f.yaw).multiply(_q.setFromAxisAngle(X, rest.pitch));
      return;
    }
    const at = base.ground[w.point as number] ?? base.ground[0]!, key = this.place, spot = this.spots.get(key) ?? findSpot(this.stage!, at);
    this.spots.set(key, spot);
    u.side = spot.side;
    st.pos.set(spot.x, map.height(spot.x, spot.z), spot.z);
    const n = new THREE.Vector3();
    for (let i = 0; i < 8; i++) n.add(map.normal(spot.x + Math.sin(i * 0.785) * 2.4, spot.z + Math.cos(i * 0.785) * 2.4, _n));
    st.quat.setFromUnitVectors(UP, n.normalize()).multiply(_q.setFromAxisAngle(UP, spot.yaw));
    if (u.def.kind === 'air') { u.side = 1; st.gearDown = true; st.pos.y += u.def.gearHeight; return; }
    st.turretYaw = u.def.turret.yawLimit ? 0 : spot.side * 0.16;
    st.gunPitch = 0.05;
  }
  private fly(u: Unit, dt: number) {
    const { map } = this.stage!, st = u.state, a = map.spawns[this.wish!.team].air, v = u.def.kind === 'air' ? Math.min(u.def.cornerMs, u.def.vne * 0.6) : 0;
    this.time += dt;
    const t = (this.time * v) / ORBIT_M, x = a.x + Math.cos(t) * ORBIT_M, z = a.z + Math.sin(t) * ORBIT_M, yaw = -t, bob = Math.sin(this.time * 0.7), alt = Math.max(FLY_M, map.height(x, z) + 300) + bob * 1.2;
    st.pos.set(x, dt ? damp(st.pos.y, alt, 0.5, dt) : alt, z);
    st.vel.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(v);
    st.quat.setFromAxisAngle(UP, yaw).multiply(_q.setFromAxisAngle(_b.set(0, 0, 1), 0.26 + bob * 0.03)).multiply(_q.setFromAxisAngle(X, -0.03));
    st.stick.set(0.08, 0, Math.cos(this.time * 0.9) * 0.05);
  }

  last(cam: THREE.PerspectiveCamera) { if (this.taken) cam.copy(this.taken, false); return this.taken !== null; }
  pose(cam: THREE.PerspectiveCamera, dt: number, world: WorldState) {
    if (this.duel.on) return this.duel.pose(cam, dt);
    const u = this.unit, s = this.stage;
    if (!u || !s) return false;
    const st = u.state, me = this.user, c = this.cam;
    u.age += dt;
    if (u.flying) this.fly(u, dt);
    const drop = u.flying || !u.rig ? 0 : 0.05 * Math.exp(-5.5 * u.age) * Math.cos(17 * u.age);
    st.pos.y += drop;
    u.rig?.update(st, dt, (x, z) => s.map.height(x, z));

    if (this.drag) me.spin = damp(me.spin, 0, 14, dt); else { me.turn += me.spin; me.spin = damp(me.spin, 0, 4.5, dt); me.idle += dt; }
    me.pitch = clamp(me.pitch, -SHOT.pitch - 0.02, 0.95 - SHOT.pitch);
    const sway = Math.sin(me.idle * 0.22) * 0.09 * Math.min(1, me.idle / 4), k = this.cut ? 1 : 1 - Math.exp(-6.5 * dt), f = this.frame;
    const band = Math.min(1, (240 / 108) / cam.aspect), edge = (1 - band) / 2, fl = edge + f.left * band, fr = edge + f.right * band;
    c.turn = this.cut ? SHOT.turn * u.side + me.turn : smoothTo(c.turn, SHOT.turn * u.side + me.turn, k);
    c.pitch = smoothTo(c.pitch, SHOT.pitch + me.pitch, k);
    c.x = smoothTo(c.x, fl + fr - 1, k);
    c.y = smoothTo(c.y, 1 - f.top - f.bottom, k);
    const angle = c.turn + sway, sin = Math.abs(Math.sin(angle)), cos = Math.abs(Math.cos(angle)), tan = Math.tan((FOV * Math.PI) / 360), { half } = u;
    const wide = (sin * half.z + cos * half.x) / (tan * cam.aspect * Math.max(0.2, fr - fl)), tall = (half.y * Math.cos(c.pitch) + (sin * half.x + cos * half.z) * Math.sin(Math.abs(c.pitch))) / (tan * Math.max(0.2, f.bottom - f.top));
    const want = (Math.max(wide, tall) * 1.06 + (sin * half.x + cos * half.z) * 0.8) * (u.rig ? SHOT.zoom : 1) * me.zoom;
    c.dist = smoothTo(c.dist, want, k);
    if (this.cut) c.at.copy(u.centre); else c.at.lerp(u.centre, k);
    this.cut = false;

    const heading = Math.atan2(_a.set(0, 0, 1).applyQuaternion(st.quat).x, _a.z), az = heading + angle, at = _b.copy(c.at).applyQuaternion(st.quat).add(st.pos);
    const dir = _a.set(Math.sin(az) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(az) * Math.cos(c.pitch));
    let d = c.dist;
    if (!u.flying) {
      const hit = s.map.raycastProps(at, dir, d + 0.6, world.destroyed);
      if (hit) d = Math.max(Math.max(half.x, half.y) + 2, hit.dist - 0.6);
    }
    cam.position.copy(at).addScaledVector(dir, d);
    const floor = s.map.height(cam.position.x, cam.position.z) + 0.7;
    if (cam.position.y < floor) cam.position.y = floor;
    aim(cam, at, c.x, c.y);
    cam.updateMatrixWorld();
    st.pos.y -= drop;
    (this.taken ??= cam.clone(false)).copy(cam, false).fov = FOV;
    return true;
  }
}
