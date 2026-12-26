import * as THREE from 'three';
import { clamp, damp, wrapPi } from '../../core/math.ts';
import type { BattleMap, MapProp } from '../../world/types.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleLook, VehicleState, WorldState } from '../../core/types/state.ts';
import { fielded, getDef, startsForward } from '../../content/index.ts';
import type { Mix } from '../../battle/ammo.ts';
import { anchorInWorld, anchorsOf, type AnchorId, type Anchors } from './anchors.ts';
import { RackView } from './racks.ts';
import { createRig } from '../vehicles/index.ts';
import type { VehicleRig } from '../vehicles/kit.ts';
import { restOn } from '../vehicles/rest.ts';
import { stillState } from '../xray/subject.ts';

export type MusterFocus = 'whole' | 'art' | 'racks';
export interface MusterWish { id: VehicleId; look: VehicleLook; team: Team; point: SpawnOptions['point']; mix: Mix | null; stores?: 'guns' | 'full'; }
interface Stage { scene: THREE.Scene; map: BattleMap; sun: THREE.Vector3; adopt: (o: THREE.Object3D) => void; destroyed: ReadonlySet<number>; }
interface Spot { x: number; z: number; yaw: number; side: 1 | -1; }
interface Unit { def: VehicleDef; rig: VehicleRig | null; state: VehicleState; racks: RackView | null; flying: boolean; side: 1 | -1; half: THREE.Vector3; centre: THREE.Vector3; look: string; paint: string | null; age: number; anchors: Anchors; anchorsFor: string; }

const FOV = 38, CORNER = 0.66, ORBIT_M = 3400, FLY_M = 640, SEARCH_M = [38, 52, 68, 86, 108, 135, 0];
const SHOT = {
  whole: { turn: CORNER, pitch: 0.12, zoom: 0.86 }, art: { turn: 1.36, pitch: 0.09, zoom: 0.74 }, racks: { turn: 1.02, pitch: 0.34, zoom: 0.72 },
};
const SKIN = 4 / 3;
interface Film { id: string; w: number; h: number; buffer: WebGLBuffer; fence: WebGLSync; }
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion();
const props: MapProp[] = [];
const smoothTo = (from: number, to: number, k: number) => (k === 1 ? to : from + (to - from) * k);

function findSpot({ map, sun, destroyed }: Stage, at: { x: number; z: number; yaw: number }): Spot {
  const found: { x: number; z: number; cost: number }[] = [], H = map.groundHalf - 24;
  for (const r of SEARCH_M) for (let i = 0; i < (r ? 24 : 1); i++) {
    const a = at.yaw + Math.PI + (i / 24) * Math.PI * 2, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r, y = map.height(x, z);
    if (Math.abs(x) > H || Math.abs(z) > H || y < map.waterLevel + 0.6) continue;
    const n = map.normal(x, z, _n);
    if (n.y < 0.965) continue;
    let bump = 0, cost = r ? Math.abs(r - 60) * 0.006 : 1.5;
    for (let k = 0; k < 12; k++) { const u = Math.sin(k * 0.5236) * 5, v = Math.cos(k * 0.5236) * 5; bump = Math.max(bump, Math.abs(map.height(x + u, z + v) - (y - (n.x * u + n.z * v) / n.y))); }
    if (bump > 0.9) continue;
    cost += bump * 1.6 + (1 - n.y) * 14 - (map.surface(x, z) === 'grass' ? 0 : 0.55);
    let blocked = false;
    for (const p of map.queryProps(x, z, 19, props)) {
      if (destroyed.has(p.id) || p.half[1] < 0.35) continue;
      const d = Math.hypot(p.x - x, p.z - z) - Math.max(p.half[0], p.half[2]);
      if (d < 6.5) { blocked = true; break; }
      cost += 0.35 * (1 - (d - 6.5) / 14);
    }
    if (!blocked) found.push({ x, z, cost });
  }
  found.sort((a, b) => a.cost - b.cost);
  let best: Spot | null = null, top = -Infinity;
  const flat = Math.hypot(sun.x, sun.z) || 1;
  for (const f of found.slice(0, 10)) for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), y = map.height(f.x, f.z) + 1.6;
    _a.set(f.x, y, f.z);
    _b.set(dx, 0.14, dz).normalize();
    if (map.raycastTerrain(_a, _b, 21) >= 0 || map.raycastProps(_a, _b, 21, destroyed)) continue;
    _b.set(-dx, 0.035, -dz).normalize();
    const land = map.raycastTerrain(_a, _b, 900), prop = map.raycastProps(_a, _b, land < 0 ? 900 : land, destroyed), open = Math.min(1, (prop?.dist ?? (land < 0 ? 900 : land)) / 500);
    const light = (dx * sun.x + dz * sun.z) / flat, ahead = -(dx * Math.sin(at.yaw) + dz * Math.cos(at.yaw));
    const score = open * 1.1 - Math.abs(light - 0.55) * 1.2 + ahead * 0.35 - f.cost;
    if (score > top) {
      top = score;
      const side = sun.x * dz - sun.z * dx > 0 ? 1 : -1;
      best = { x: f.x, z: f.z, yaw: a - side * CORNER, side };
    }
  }
  return best ?? { x: at.x, z: at.z, yaw: at.yaw, side: 1 };
}

const skinKey = (u: Unit) => `${u.def.id}|${u.paint ?? ''}`;
function unitOf(def: VehicleDef): Omit<Unit, 'rig' | 'state' | 'racks' | 'look' | 'paint'> {
  const g = def.kind === 'ground' ? def : null, nose = g ? Math.max(def.dims[2] / 2, g.turret.pivot[2] + g.gun.pivot[2] + g.gun.barrelLength) : def.dims[2] / 2;
  return {
    def, flying: false, side: 1, age: 0, anchors: anchorsOf(def, 1, 'full'), anchorsFor: '',
    half: new THREE.Vector3((def.kind === 'air' ? Math.max(def.wingSpan, (def.rotor?.radius ?? 0) * 1.2) : def.dims[0]) / 2, def.dims[1] / 2, (nose + def.dims[2] / 2) / 2), centre: new THREE.Vector3(0, g ? def.dims[1] * 0.47 : 0, (nose - def.dims[2] / 2) / 2),
  };
}

export class Muster {
  readonly frame = { left: 0, right: 1, top: 0, bottom: 1 };
  onPose: ((camera: THREE.PerspectiveCamera) => void) | null = null;
  onTap: (() => void) | null = null;
  readonly fov = FOV;
  private readonly canvas: HTMLElement;
  private stage: Stage | null = null;
  private unit: Unit | null = null;
  private wish: MusterWish | null = null;
  private place = '';
  private readonly spots = new Map<string, Spot>();
  private focused: MusterFocus = 'whole';
  private cut = true;
  private readonly user = { turn: 0, pitch: 0, zoom: 1, spin: 0, idle: 0 };
  private taken: THREE.PerspectiveCamera | null = null;
  private readonly cam = { turn: CORNER, pitch: 0.13, dist: 20, x: 0, y: 0, at: new THREE.Vector3() };
  private drag: { id: number; x: number; y: number; far: number } | null = null;
  private open: AbortController | null = null;
  private readonly skins = new Map<string, string>();
  private film: Film | null = null;
  private time = 0;
  private lit = 0;

  constructor(canvas: HTMLElement) { this.canvas = canvas; }

  attach(stage: Stage) { this.detach(); this.taken = null; this.stage = stage; this.spots.clear(); this.apply(); }
  detach() { this.drop(); this.stage = null; for (const url of this.skins.values()) URL.revokeObjectURL(url); this.skins.clear(); }
  private drop() {
    this.unit?.rig?.dispose();
    this.unit?.racks?.dispose();
    this.unit = null;
    this.place = '';
  }

  begin() {
    this.open?.abort();
    const { signal } = this.open = new AbortController(), c = this.canvas, u = this.user;
    this.cut = true;
    c.addEventListener('pointerdown', (e) => { if (e.button) return; this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; }, { signal });
    c.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.far += Math.abs(dx) + Math.abs(dy);
      Object.assign(d, { x: e.clientX, y: e.clientY });
      u.turn -= dx * 0.0062;
      u.spin = -dx * 0.0062;
      u.pitch += dy * 0.004;
      u.idle = 0;
    }, { signal });
    const end = () => { this.drag = null; c.style.cursor = 'grab'; };
    c.addEventListener('pointerup', () => { const tap = this.drag && this.drag.far < 6; end(); if (tap) this.onTap?.(); }, { signal });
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
    this.unit = { ...unitOf(getDef(v.defId)), rig: null, state: v, racks: null, look: '', paint: null };
  }
  focus(f: MusterFocus) {
    if (f === this.focused) return;
    this.focused = f;
    Object.assign(this.user, { turn: 0, pitch: 0, zoom: 1, spin: 0, idle: 0 });
  }
  get racks(): RackView | null { return this.unit?.racks ?? null; }
  get turning(): boolean { return this.drag !== null; }
  anchor(id: AnchorId, cam: THREE.PerspectiveCamera, out: THREE.Vector3) {
    const u = this.unit;
    if (!u) return false;
    anchorInWorld(u.anchors[id], u.def, u.state, out);
    if (id === 'spawn' && !u.flying) out.y = this.stage!.map.height(out.x, out.z);
    const away = (id === 'look' ? _a.set(u.anchors.look.at[0], 0, 0).applyQuaternion(u.state.quat) : _a.copy(out).sub(u.state.pos)).setY(0), off = away.length();
    return off < 0.4 || away.dot(_b.copy(cam.position).sub(u.state.pos).setY(0).normalize()) / off > -0.2;
  }

  get skin(): string { return this.unit && this.skins.get(skinKey(this.unit)) || ''; }
  photograph(renderer: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (this.film) { this.develop(gl, this.film); return; }
    const u = this.unit, tall = u?.anchors.look.tall ?? 0.6, from = renderer.domElement;
    if (!u?.rig || u.age < 0.6 || this.focused !== 'whole' || this.skins.has(skinKey(u)) || !this.anchor('look', cam, _n)) return;
    const y = _n.y, top = _a.copy(_n).setY(y + tall * 0.4).project(cam).y, low = _b.copy(_n).setY(y - tall * 0.4).project(cam).y, x = _n.project(cam).x;
    const h = Math.floor(((top - low) / 2) * from.height), w = Math.floor(h * SKIN), left = Math.round((x * 0.5 + 0.5) * from.width - w / 2), up = Math.round((low * 0.5 + 0.5) * from.height);
    if (h < 8 || left < 0 || up < 0 || left + w > from.width || up + h > from.height) return;
    const buffer = gl.createBuffer();
    renderer.setRenderTarget(null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ);
    gl.readPixels(left, up, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) { gl.deleteBuffer(buffer); return; }
    this.film = { id: skinKey(u), w, h, buffer, fence };
    gl.flush();
  }
  private develop(gl: WebGL2RenderingContext, { id, w, h, buffer, fence }: Film) {
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    const raw = new Uint8Array(w * h * 4), c = document.createElement('canvas'), { skins } = this;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, raw);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(buffer);
    gl.deleteSync(fence);
    this.film = null;
    [c.width, c.height] = [w, h];
    const ink = c.getContext('2d', { willReadFrequently: true })!, image = ink.createImageData(w, h);
    for (let y = 0; y < h; y++) image.data.set(raw.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
    ink.putImageData(image, 0, 0);
    skins.set(id, '');
    c.toBlob((b) => { if (b && skins.has(id)) skins.set(id, URL.createObjectURL(b)); });
  }

  private apply() {
    const s = this.stage, w = this.wish;
    if (!s || !w || !this.open) return;
    const def = getDef(fielded(w.id, s.map.climate)), look = JSON.stringify(w.look);
    if (this.unit?.def !== def || !this.unit.rig) {
      this.drop();
      const rig = createRig(def.id, w.look), g = def.kind === 'ground' ? def : null;
      s.adopt(rig.root);
      s.scene.add(rig.root);
      const racks = g ? new RackView(g) : null;
      if (racks) s.scene.add(racks.hull);
      this.unit = { ...unitOf(def), rig, state: stillState(def), racks, look, paint: w.look.paint };
      this.lit = 0;
    } else if (this.unit.look !== look) {
      this.unit.look = look;
      this.unit.paint = w.look.paint;
      if (this.unit.rig.setLook(w.look)) s.adopt(this.unit.rig.root);
    }
    if (w.mix) this.unit.racks?.set(w.mix);
    const place = `${w.team}|${w.point}`;
    if (place !== this.place) { this.place = place; this.stand(this.unit, w); }
    const u = this.unit, stores = w.stores ?? 'full', key = `${u.side}|${stores}`;
    if (key !== u.anchorsFor) { u.anchorsFor = key; u.anchors = anchorsOf(def, u.side, stores); }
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

  private picture(u: Unit, angle: number): THREE.Sphere | null {
    let best: THREE.Sphere | null = null;
    u.rig?.root.updateMatrixWorld();
    u.rig?.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.art) return;
      const s = (o.geometry as THREE.BufferGeometry).boundingSphere!.clone().applyMatrix4(o.matrixWorld);
      s.center.sub(u.state.pos).applyQuaternion(_q.copy(u.state.quat).invert());
      if (!best || s.center.x * Math.sin(angle) > best.center.x * Math.sin(angle)) best = s;
    });
    return best;
  }

  last(cam: THREE.PerspectiveCamera) { if (this.taken) cam.copy(this.taken, false); return this.taken !== null; }
  pose(cam: THREE.PerspectiveCamera, dt: number, world: WorldState) {
    const u = this.unit, s = this.stage;
    if (!u || !s) return false;
    const st = u.state, me = this.user, c = this.cam, shot = SHOT[u.def.kind === 'air' && this.focused === 'racks' ? 'whole' : this.focused];
    u.age += dt;
    if (u.flying) this.fly(u, dt);
    const drop = u.flying || !u.rig ? 0 : 0.05 * Math.exp(-5.5 * u.age) * Math.cos(17 * u.age);
    st.pos.y += drop;
    u.rig?.update(st, dt, (x, z) => s.map.height(x, z));
    const wantRacks = this.focused === 'racks' && this.wish?.mix ? 1 : 0;
    this.lit = damp(this.lit, wantRacks, 7, dt);
    if (u.racks) { u.racks.pose(st); u.racks.fade = this.lit; u.racks.hull.updateMatrixWorld(); }

    if (this.drag) me.spin = damp(me.spin, 0, 14, dt); else { me.turn += me.spin; me.spin = damp(me.spin, 0, 4.5, dt); me.idle += dt; }
    me.pitch = clamp(me.pitch, -shot.pitch - 0.02, 0.95 - shot.pitch);
    const sway = Math.sin(me.idle * 0.22) * 0.09 * Math.min(1, me.idle / 4), k = this.cut ? 1 : 1 - Math.exp(-6.5 * dt), f = this.frame;
    c.turn = this.cut ? shot.turn * u.side + me.turn : smoothTo(c.turn, shot.turn * u.side + me.turn, k);
    c.pitch = smoothTo(c.pitch, shot.pitch + me.pitch, k);
    c.x = smoothTo(c.x, f.left + f.right - 1, k);
    c.y = smoothTo(c.y, 1 - f.top - f.bottom, k);
    const angle = c.turn + sway, sin = Math.abs(Math.sin(angle)), cos = Math.abs(Math.cos(angle)), tan = Math.tan((FOV * Math.PI) / 360), { half } = u;
    const wide = (sin * half.z + cos * half.x) / (tan * cam.aspect * Math.max(0.2, f.right - f.left)), tall = (half.y * Math.cos(c.pitch) + (sin * half.x + cos * half.z) * Math.sin(Math.abs(c.pitch))) / (tan * Math.max(0.2, f.bottom - f.top));
    const want = (Math.max(wide, tall) * 1.06 + (sin * half.x + cos * half.z) * 0.8) * (u.rig ? shot.zoom : 1) * me.zoom;
    const art = this.focused === 'art' ? this.picture(u, angle) : null;
    c.dist = smoothTo(c.dist, art ? Math.min(want, art.radius * 19) * me.zoom : want, k);
    if (this.cut) c.at.copy(art?.center ?? u.centre); else c.at.lerp(art?.center ?? u.centre, k);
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
    this.onPose?.(cam);
    return true;
  }
}
function aim(cam: THREE.PerspectiveCamera, at: THREE.Vector3, nx: number, ny: number) {
  const tan = Math.tan((cam.fov * Math.PI) / 360), a = nx * tan * cam.aspect, b = ny * tan, dx = at.x - cam.position.x, dy = at.y - cam.position.y, dz = at.z - cam.position.z, len = Math.hypot(dx, dy, dz) || 1;
  const pitch = Math.asin(clamp((dy / len) * Math.sqrt((1 + a * a + b * b) / (1 + b * b)), -1, 1)) - Math.atan(b), yaw = wrapPi(Math.atan2(dx, dz) + Math.atan2(a, Math.cos(pitch) - b * Math.sin(pitch)));
  cam.up.copy(UP);
  cam.quaternion.setFromAxisAngle(UP, yaw + Math.PI).multiply(_q.setFromAxisAngle(X, pitch));
}
