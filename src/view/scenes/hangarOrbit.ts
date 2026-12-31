import * as THREE from 'three';
import { clamp, DEG, damp, wrapPi } from '../../core/math.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { hallFor, type HallSize } from '../xray/hallBuild.ts';
import type { HangarMode } from './hangarLegend.ts';

const IDLE_S = 3.5;

export class HangarOrbit {
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
  readonly look = new THREE.Vector3();
  private readonly orbit = { yaw: -0.62, pitch: 0.1, zoom: 1, vYaw: -0.62, vPitch: 0.1, vZoom: 1.1 };
  private readonly offset = { x: 0, y: 0, room: 1, vx: 0, vy: 0, vroom: 1 };
  private idle = 0;
  private show = true;
  private xScale = 1;

  drag(dx: number, dy: number, heightPx: number) {
    const k = 3.4 / Math.max(400, heightPx);
    this.orbit.yaw -= dx * k;
    this.orbit.pitch = clamp(this.orbit.pitch + dy * k * 0.8, this.show ? -0.02 : -0.35, 1.25);
    this.idle = 0;
  }
  wheel(delta: number) {
    this.settle();
    this.orbit.zoom = clamp(this.orbit.zoom * Math.exp(clamp(delta, -240, 240) * 0.0011), 0.34, 1.7);
  }
  zoomTo(k: number) { this.settle(); this.orbit.zoom = k; }
  get middle(): readonly [number, number] { return [0.5 + this.offset.x * this.xScale, 0.5 + this.offset.y]; }
  setOffset(x: number, y: number, room: number) { Object.assign(this.offset, { x, y, room }); }
  face(yawDeg: number, pitchDeg: number, zoom: number) { this.settle(); Object.assign(this.orbit, { yaw: this.orbit.vYaw + wrapPi(yawDeg * DEG - this.orbit.vYaw), pitch: pitchDeg * DEG, zoom }); }
  enter(mode: HangarMode, flat: boolean, fresh: boolean) {
    const o = this.orbit;
    this.show = mode === 'showcase';
    this.idle = 0;
    if (this.show) { if (flat && !fresh) { o.pitch = clamp(o.pitch, 0.02, 0.5); o.zoom = 1; } }
    else if (mode === 'protection') o.pitch = 0.07;
    else if (flat) o.pitch = Math.max(o.pitch, 0.26);
    if (fresh) { if (this.show) o.zoom = 1; o.vZoom = o.zoom * 1.1; }
  }
  /** Ends every move of the camera at once. */
  rest() { const { orbit: o, offset: f } = this; Object.assign(o, { vYaw: o.yaw, vPitch: o.pitch, vZoom: o.zoom }); Object.assign(f, { vx: f.x, vy: f.y, vroom: f.room }); }
  settle() { this.orbit.yaw = this.orbit.yaw + this.drift(); this.idle = 0; }
  private drift() { return this.show ? Math.sin(Math.max(0, this.idle - IDLE_S) * 0.085) * 0.3 : 0; }

  steer(dt: number, aspect: number, held: boolean, snap: boolean, def: VehicleDef, piece: { half: THREE.Vector3; centre: THREE.Vector3 } | null, hall: HallSize | null) {
    const { orbit: o, offset: f, camera: cam, show } = this;
    if (held) this.idle = 0; else this.idle += dt;
    const rate = snap ? 1e3 : 9;
    o.vYaw = damp(o.vYaw, o.yaw + this.drift(), rate, dt);
    o.vPitch = damp(o.vPitch, o.pitch, rate, dt);
    o.vZoom = damp(o.vZoom, o.zoom, 4.5, dt);
    f.vx = damp(f.vx, f.x, 6, dt);
    f.vy = damp(f.vy, f.y, 6, dt);
    f.vroom = damp(f.vroom, f.room, 6, dt);

    const [w, h, l] = def.dims, air = def.kind === 'air', half = show && piece ? piece.half : new THREE.Vector3(w / 2, h / 2, l / 2 + (def.kind === 'ground' ? 0.5 : 0));
    this.look.set(0, show && piece ? half.y * (air ? 0.92 : 0.84) : air ? 0 : h * 0.46, show && piece && !air ? piece.centre.z * 0.55 : 0);
    const fov = show ? (hallFor(def).key === 'great' ? 40 : 31) : 17, tv = Math.tan((fov * DEG) / 2), th = tv * Math.min(aspect, 2.2);
    const snug = air ? (w > 27 ? 0.82 : show ? 0.66 : 0.74) : show ? 0.84 : 0.92, wide = (half.x * 0.79 + half.z * 0.61) * snug, tall = half.y + wide * 0.16, deep = half.x * 0.61 + half.z * 0.79;
    let dist = (Math.max(wide / (th * (show ? 0.74 : 0.76)), tall / (tv * 0.64)) + deep * (show ? 0.42 : 0.2)) * (o.vZoom / f.vroom);
    const cp = Math.cos(o.vPitch), dir = new THREE.Vector3(Math.sin(o.vYaw) * cp, Math.sin(o.vPitch), Math.cos(o.vYaw) * cp);
    let grow = 1;
    if (show && hall) {
      const { hw, hl, eaves } = hall, room = (a: number, d: number, lim: number) => (Math.abs(d) < 1e-4 ? 1e4 : ((d > 0 ? lim : -lim) - a) / d);
      const max = Math.min(room(0, dir.x, hw - 1.3), room(this.look.z, dir.z, hl - 0.9), dir.y > 0 ? (eaves - 1.4 - this.look.y) / dir.y : (0.32 - this.look.y) / Math.min(-1e-4, dir.y));
      if (dist > max) { grow = dist / max; dist = max; }
    }
    cam.position.copy(this.look).addScaledVector(dir, dist);
    if (show) cam.position.y = Math.max(0.32, cam.position.y);
    cam.fov = clamp((Math.atan(tv * Math.min(grow, 1.55)) * 2) / DEG, 5, 62);
    cam.aspect = aspect;
    cam.near = show ? 0.1 : Math.max(0.1, dist - Math.hypot(w, h, l) - 4);
    cam.far = show ? 400 : dist + Math.hypot(w, h, l) * 3 + 20;
    cam.lookAt(this.look);
    cam.updateProjectionMatrix();
    this.xScale = Math.min(1, (16 / 9) / Math.max(0.1, aspect));
    cam.projectionMatrix.elements[8] = -2 * f.vx * this.xScale;
    cam.projectionMatrix.elements[9] = 2 * f.vy;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
  }
}
