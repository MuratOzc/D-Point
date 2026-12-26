import * as THREE from 'three';
import type { AirId } from '../../../core/types/ids.ts';
import { getAir } from '../../../content/index.ts';
import { csm } from '../../env/sky/sunlight.ts';

const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _q = new THREE.Quaternion();
export const casterMaterial = (): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, fog: false });

export class SunMap {
  readonly uniforms = { uCabinSun: { value: new THREE.Matrix4() }, tCabinSun: { value: null as THREE.Texture | null }, uCabinTexel: { value: 1 }, uCabinBounce: { value: 0 }, uCabinLow: { value: 0 } };
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly lamp = new THREE.OrthographicCamera();
  private readonly middle: THREE.Vector3;
  private reach = 1.3;
  private readonly drawn = new THREE.Vector3();
  private stamp = '';
  private readonly scene = new THREE.Scene();
  private readonly guests = new Set<THREE.BufferGeometry>();
  constructor(eye: readonly [number, number, number]) { this.middle = new THREE.Vector3(eye[0], eye[1] - 0.48, eye[2]); }
  follow(cabin: THREE.Object3D, first: THREE.Mesh, parts: readonly THREE.Mesh[], shell: THREE.BufferGeometry, size: number, reach = 1.3) {
    this.reach = reach;
    Object.assign(this.lamp, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0, far: reach * 2 }).updateProjectionMatrix();
    const scene = this.scene, paint = casterMaterial(), twins = parts.map((p) => ({ p, t: new THREE.Mesh(p.geometry, paint) }));
    for (const o of [...twins.map((q) => q.t), new THREE.Mesh(shell, paint)]) { o.frustumCulled = false; scene.add(o); }
    first.renderOrder = -1;
    first.frustumCulled = false;
    first.onBeforeRender = (r, _s, camera) => {
      _z.set(csm[17] * csm[22] - csm[18] * csm[21], csm[18] * csm[20] - csm[16] * csm[22], csm[16] * csm[21] - csm[17] * csm[20]);
      const low = 1 - THREE.MathUtils.smoothstep(_z.y / _z.length(), 0.08, 0.45);
      this.uniforms.uCabinLow.value = low;
      _z.applyQuaternion(cabin.getWorldQuaternion(_q).invert()).normalize();
      this.uniforms.uCabinBounce.value = 0.03 + 0.12 * Math.max(0, _z.y) + 0.06 * low;
      const stamp = twins.map(({ p }) => p.rotation.x + p.rotation.y * 3 + p.rotation.z * 7 + p.geometry.id + (p.geometry.index?.count ?? 0)).join();
      if (_z.distanceToSquared(this.drawn) > 1e-9 || stamp !== this.stamp || !this.target) {
        this.drawn.copy(_z);
        this.stamp = stamp;
        for (const { p, t } of twins) { t.position.copy(p.position); t.rotation.copy(p.rotation); }
        this.draw(r, scene, size);
      }
      const u = this.uniforms.uCabinSun.value;
      u.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.lamp.projectionMatrix).multiply(this.lamp.matrixWorldInverse).multiply(_m.copy(cabin.matrixWorld).invert()).multiply(camera.matrixWorld);
    };
  }
  cast(shape: THREE.BufferGeometry, at: THREE.Vector3, turn: number) {
    if (this.guests.has(shape)) return;
    this.guests.add(shape);
    const m = new THREE.Mesh(shape, casterMaterial());
    m.position.copy(at);
    m.rotation.y = turn;
    m.frustumCulled = false;
    this.scene.add(m);
    this.stamp = '';
  }
  forget() { this.stamp = ''; }
  private draw(r: THREE.WebGLRenderer, scene: THREE.Scene, size: number) {
    if (this.target?.width !== size) {
      this.target?.depthTexture?.dispose();
      this.target?.dispose();
      const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      depth.compareFunction = THREE.LessEqualCompare;
      depth.minFilter = depth.magFilter = THREE.LinearFilter;
      this.target = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth });
      this.uniforms.tCabinSun.value = depth;
      this.uniforms.uCabinTexel.value = 1 / size;
    }
    const cam = this.lamp, was = { target: r.getRenderTarget(), face: r.getActiveCubeFace(), level: r.getActiveMipmapLevel(), clear: r.autoClear, shadows: r.shadowMap.autoUpdate };
    _x.set(Math.abs(this.drawn.y) > 0.9 ? 1 : 0, Math.abs(this.drawn.y) > 0.9 ? 0 : 1, 0).cross(this.drawn).normalize();
    _y.copy(this.drawn).cross(_x);
    cam.matrixAutoUpdate = false;
    cam.matrix.makeBasis(_x, _y, this.drawn).setPosition(_x.copy(this.middle).addScaledVector(this.drawn, this.reach));
    cam.updateMatrixWorld(true);
    r.shadowMap.autoUpdate = false;
    r.autoClear = false;
    r.setRenderTarget(this.target);
    r.clear(true, true, false);
    r.render(scene, cam);
    r.shadowMap.autoUpdate = was.shadows;
    r.autoClear = was.clear;
    r.setRenderTarget(was.target, was.face, was.level);
  }
}
const maps = new Map<AirId, SunMap>();
export function forgetSunMaps(): void { for (const m of maps.values()) m.forget(); }
export function sunMap(id: AirId): SunMap {
  let m = maps.get(id);
  if (!m) maps.set(id, (m = new SunMap(getAir(id).cockpit)));
  return m;
}
