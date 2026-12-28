import * as THREE from 'three';
import { ghost } from '../../vehicles/lod.ts';
import { csm, sunShadowMap } from './sunlight.ts';

const BACK = 1900, FRONT = 1500;
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4();

export interface Cascade { x: number; y: number; half: number; /** Drawn in this frame. */ due: boolean; /** Static geometry (terrain, houses, props, trees) must be redrawn into this cascade. */ staticDue: boolean; readonly frustum: THREE.Frustum; readonly camera: THREE.OrthographicCamera; }
const TURNS: Record<number, readonly number[]> = { 1: [1], 2: [3, 9], 3: [1, 2, 4], 4: [1, 1, 2, 2] };
const DRIFT = 0.04, SUN_STEP = Math.cos((0.02 * Math.PI) / 180);
export const cascades: { list: readonly Cascade[] } = { list: [] };
/** Frames between two pictures of a world that changes, and for how many of them something may still be falling. */
const APART = 16, SETTLES = 300;
let staticWorldVer = 1;
export function invalidateStaticShadows(): void { staticWorldVer++; }
const dynamicShadowRoots = new Set<THREE.Object3D>();
export function registerDynamicShadow(o: THREE.Object3D): void {
  dynamicShadowRoots.add(o);
  o.traverse((c) => { c.layers.enable(2); });
}
export function unregisterDynamicShadow(o: THREE.Object3D): void { dynamicShadowRoots.delete(o); }

export const NOWHERE = new THREE.Sphere(new THREE.Vector3(0, -1e9, 0), 0);
const casters = new WeakMap<THREE.Object3D, (cascade: number) => boolean>();
export function castBy(o: THREE.Object3D, f: (cascade: number) => boolean): void { casters.set(o, f); o.frustumCulled = true; }
export const castNear = (o: THREE.Object3D): void => { castBy(o, (i) => i < cascades.list.length - 1); };
class Lens extends THREE.Frustum {
  private readonly index: number;
  constructor(index: number) { super(); this.index = index; }
  override intersectsObject(o: THREE.Object3D) { const f = casters.get(o); return f ? f(this.index) : super.intersectsObject(o); }
}

type Axes = [x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3];
const VIEWS = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(1, 0, 1, 1), new THREE.Vector4(0, 1, 1, 1), new THREE.Vector4(1, 1, 1, 1)];

type PassMode = 'full' | 'static' | 'save' | 'cached';
interface PassItem { index: number; mode: PassMode; }

class CascadeShadow {
  readonly cascades: Cascade[];
  readonly shadow: THREE.DirectionalLightShadow;
  readonly extents: THREE.Vector2;
  readonly staticFrom: number;
  private readonly axes: Axes;
  readonly phase = new THREE.Vector2();
  private active = 0;
  private stripped = false;
  private readonly now: PassItem[] = [];
  private readonly renderer: THREE.WebGLRenderer;
  private readonly tile = new THREE.Vector4();
  private readonly staticMap: THREE.WebGLRenderTarget | null;
  private readonly hiddenDynamic: THREE.Object3D[] = [];
  /** The camera of the picture: three asks its layers, not those of the light, for what casts a shadow. */
  private eye: THREE.Camera | null = null;
  private readonly drawn: THREE.WebGLShadowMap['render'];
  top = 0;
  constructor(renderer: THREE.WebGLRenderer, light: THREE.DirectionalLight, n: number, size: number, axes: Axes) {
    this.renderer = renderer;
    this.axes = axes;
    this.staticFrom = n >= 4 ? 2 : n >= 3 ? 1 : 99;
    this.cascades = Array.from({ length: n }, (_, i) => {
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, BACK + FRONT);
      camera.matrixAutoUpdate = false;
      camera.layers.enable(1);
      return { x: 0, y: 0, half: 1, due: true, staticDue: true, frustum: new Lens(i), camera };
    });
    this.extents = new THREE.Vector2(2, n > 2 ? 2 : 1);
    const s = this.shadow = light.shadow, w = size * this.extents.x, h = size * this.extents.y;
    s.mapSize.set(size, size);
    s.radius = -1;
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    s.map = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth });
    Object.assign(s.map, { scissorTest: true, scissor: new THREE.Vector4() });
    const cachedCount = Math.max(0, n - this.staticFrom);
    if (cachedCount > 0) {
      const sd = new THREE.DepthTexture(size * cachedCount, size, THREE.UnsignedIntType);
      this.staticMap = new THREE.WebGLRenderTarget(size * cachedCount, size, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: sd });
    } else {
      this.staticMap = null;
    }
    sunShadowMap.value = depth;
    s.getViewportCount = () => this.now.length;
    s.getFrameExtents = () => this.extents;
    s.getFrustum = () => this.cascades[this.active].frustum;
    Object.assign(s, { getViewport: (i: number) => VIEWS[this.now[i].index], updateMatrices: (_l: THREE.Light, i = 0) => this.aim(this.now[i]) });
    renderer.shadowMap.autoUpdate = false;
    const { shadowMap } = renderer;
    this.drawn = shadowMap.render;
    shadowMap.render = (lights, scene, camera) => {
      const { mask } = camera.layers;
      this.eye = camera;
      try { this.drawn.call(shadowMap, lights, scene, camera); } finally { camera.layers.mask = mask; }
    };
  }
  plan() {
    const [x, y, z] = this.axes;
    this.now.length = 0;
    this.cascades.forEach((c, i) => {
      if (!c.due) return;
      if (i >= this.staticFrom && this.staticMap) {
        if (c.staticDue) {
          this.now.push({ index: i, mode: 'static' }, { index: i, mode: 'save' });
        } else {
          this.now.push({ index: i, mode: 'cached' });
        }
      } else {
        this.now.push({ index: i, mode: 'full' });
      }
      const cam = c.camera;
      cam.left = cam.bottom = -c.half;
      cam.right = cam.top = c.half;
      cam.updateProjectionMatrix();
      cam.matrix.makeBasis(x, y, z).setPosition(_p.set(0, 0, 0).addScaledVector(x, c.x - this.phase.x).addScaledVector(y, c.y - this.phase.y).addScaledVector(z, this.top));
      cam.updateMatrixWorld(true);
      c.frustum.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    });
    this.renderer.shadowMap.needsUpdate = this.now.length > 0;
  }
  private strip() {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
    if (this.staticMap) {
      const prev = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(this.staticMap);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0);
      this.renderer.setRenderTarget(prev);
    }
    this.stripped = true;
  }
  private blitTile(from: THREE.WebGLRenderTarget, sx: number, sy: number, to: THREE.WebGLRenderTarget, dx: number, dy: number, size: number) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const fbo = (t: THREE.WebGLRenderTarget) => (this.renderer.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(from));
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo(to));
    gl.blitFramebuffer(sx, sy, sx + size, sy + size, dx, dy, dx + size, dy + size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo(this.shadow.map!));
    gl.enable(gl.SCISSOR_TEST);
  }
  private aim(item: PassItem) {
    const wasStripped = this.stripped;
    if (!wasStripped) this.strip();
    const i = item.index, mode = item.mode, { state } = this.renderer, size = this.shadow.mapSize.x, { x, y } = VIEWS[i];
    this.active = i;
    ghost.visible = true;
    const cam = this.cascades[i].camera;
    this.shadow.camera = cam;
    this.tile.set(x * size, y * size, size, size);
    if (!wasStripped) state.viewport(this.tile);
    if (mode === 'full') {
      cam.layers.set(0);
      cam.layers.enable(1);
      state.scissor(this.tile);
      this.renderer.clear(true, true, false);
    } else if (mode === 'static') {
      this.hiddenDynamic.length = 0;
      for (const o of dynamicShadowRoots) {
        if (o.visible) { o.visible = false; this.hiddenDynamic.push(o); }
      }
      cam.layers.set(0);
      state.scissor(this.tile);
      this.renderer.clear(true, true, false);
    } else if (mode === 'save') {
      for (let k = 0; k < this.hiddenDynamic.length; k++) this.hiddenDynamic[k].visible = true;
      this.hiddenDynamic.length = 0;
      this.blitTile(this.shadow.map!, x * size, y * size, this.staticMap!, (i - this.staticFrom) * size, 0, size);
      cam.layers.set(2);
      state.scissor(this.tile);
    } else {
      this.blitTile(this.staticMap!, (i - this.staticFrom) * size, 0, this.shadow.map!, x * size, y * size, size);
      cam.layers.set(2);
      state.scissor(this.tile);
    }
    this.eye!.layers.mask = cam.layers.mask;
  }
  dispose() {
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.render = this.drawn;
    const m = this.shadow.map!;
    if (sunShadowMap.value === m.depthTexture) sunShadowMap.value = null;
    m.depthTexture?.dispose();
    m.dispose();
    this.shadow.map = null;
    if (this.staticMap) {
      this.staticMap.depthTexture?.dispose();
      this.staticMap.dispose();
    }
  }
}

export class SunCascades {
  readonly light: THREE.DirectionalLight;
  private readonly shadow: CascadeShadow | null;
  private readonly axes: Axes;
  private readonly n: number;
  private readonly size: number;
  private lift = 0;
  private frame = 0;
  private stale = true;
  private seenVer = 0;
  private changedAt = -SETTLES;
  private readonly staticVer = [0, 0, 0, 0];
  private readonly staticAt = [-999, -999, -999, -999];
  private readonly dummyShadow: THREE.WebGLRenderTarget | null = null;
  constructor(renderer: THREE.WebGLRenderer, dir: THREE.Vector3, n: number, size: number) {
    this.n = Math.min(4, n);
    this.size = size;
    this.axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(), new THREE.Vector3()];
    this.turn(dir, null);
    this.light = new THREE.DirectionalLight(0xffffff, 1);
    this.light.castShadow = this.n > 0;
    this.shadow = this.n > 0 ? new CascadeShadow(renderer, this.light, this.n, size, this.axes) : null;
    if (!this.shadow) {
      const d = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      const rt = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d });
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.clearDepth();
      renderer.setRenderTarget(prev);
      this.dummyShadow = rt;
      sunShadowMap.value = d;
    }
    cascades.list = this.shadow ? this.shadow.cascades : [];
  }
  turn(dir: THREE.Vector3, eye: THREE.Vector3 | null) {
    const [x, y, z] = this.axes, px = eye ? eye.dot(x) : 0, py = eye ? eye.dot(y) : 0;
    _p.copy(dir).normalize();
    if (eye && _p.dot(z) > SUN_STEP) return;
    this.stale = true;
    z.copy(_p);
    x.set(z.z, 0, -z.x).normalize();
    y.copy(z).cross(x).normalize();
    if (eye && this.shadow) this.shadow.phase.set(this.shadow.phase.x + px - eye.dot(x), this.shadow.phase.y + py - eye.dot(y));
  }
  /** Cascade sizes must not depend on camera orientation or small movements, or shadow edges shimmer. */
  update(cam: THREE.PerspectiveCamera) {
    const [x, y, z] = this.axes, shadow = this.shadow;
    if (!shadow) {
      csm.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, 0, 1, 1, 1], 16);
      this.light.position.copy(cam.position).addScaledVector(z, 100);
      this.light.target.position.copy(cam.position);
      return;
    }
    const fov = Math.max(4, Math.ceil(cam.fov / 6) * 6), tan = Math.tan((fov * Math.PI) / 360);
    const diag = tan * Math.hypot(1, Math.ceil(cam.aspect * 8) / 8), zoom = Math.max(1, 0.62 / tan);
    const height = Math.max(0, cam.position.y - 250) / 150;
    if (height > this.lift || height < this.lift - 1.5) this.lift = Math.ceil(height);
    const far = Math.min(2600, 450 * zoom ** 0.8 + this.lift * 210);
    const near = Math.min(14 * zoom ** 1.6, far * 0.12);
    cam.getWorldDirection(_f);
    const splits = this.n === 2 ? [near * 1.6, far * 0.6] : this.n === 3 ? [near, Math.sqrt(near * far) * 1.05, far] : [near * 0.85, near * 0.85 * (far / near) ** 0.36, near * 0.85 * (far / near) ** 0.68, far];
    const top = Math.ceil((cam.position.dot(z) + BACK) / 64) * 64, turns = TURNS[this.n]!;
    if (top !== this.shadow.top) this.stale = true;
    this.shadow.top = top;
    this.frame++;
    if (this.seenVer !== staticWorldVer) { this.seenVer = staticWorldVer; this.changedAt = this.frame; }
    const range = BACK + FRONT, phase = this.shadow.phase;
    let a = 0, worldBakedThisFrame = false;
    splits.forEach((b, i) => {
      const mid = Math.min(b, (b + a) * 0.5 * (1 + diag * diag)), r = Math.sqrt((b - mid) ** 2 + (b * diag) ** 2);
      const half = Math.ceil(r * 4) / 4 * 1.03, texel = (half * 2) / this.size, c = shadow.cascades[i];
      _p.copy(cam.position).addScaledVector(_f, mid);
      const moved = Math.max(Math.abs(_p.dot(x) + phase.x - c.x), Math.abs(_p.dot(y) + phase.y - c.y)) > DRIFT * half;
      const worldDirty = !worldBakedThisFrame && (this.staticVer[i] !== staticWorldVer || this.frame - this.changedAt < SETTLES) && this.frame - this.staticAt[i] >= APART;
      const staticNeeded = this.stale || half !== c.half || moved || worldDirty;
      const turnDue = (this.frame + i) % (zoom > 2 ? Math.max(2, turns[i]) : turns[i]) === 0;
      c.due = staticNeeded || turnDue;
      c.staticDue = i >= shadow.staticFrom ? staticNeeded : c.due;
      a = b;
      if (!c.due) return;
      if (c.staticDue) {
        if (worldDirty && i >= shadow.staticFrom) worldBakedThisFrame = true;
        this.staticVer[i] = staticWorldVer;
        this.staticAt[i] = this.frame;
        c.half = half;
        c.x = Math.round((_p.dot(x) + phase.x) / texel) * texel;
        c.y = Math.round((_p.dot(y) + phase.y) / texel) * texel;
        csm.set([c.x, c.y, 1 / (half * 2), texel], i * 4);
      }
    });
    this.stale = false;
    this.shadow.plan();
    csm.set([x.x, x.y, x.z, 1 / range, y.x, y.y, y.z, 0, this.n, 1 / this.shadow.extents.x, 1 / this.shadow.extents.y, 1 / this.size], 16);
    this.shadow.shadow.matrix.set(x.x, x.y, x.z, phase.x, y.x, y.y, y.z, phase.y, -z.x / range, -z.y / range, -z.z / range, this.shadow.top / range, 0, 0, 0, 1);
    this.light.position.copy(cam.position).addScaledVector(z, 100);
    this.light.target.position.copy(cam.position);
  }
  dispose() {
    if (this.shadow && cascades.list === this.shadow.cascades) cascades.list = [];
    this.shadow?.dispose();
    if (this.dummyShadow) {
      if (sunShadowMap.value === this.dummyShadow.depthTexture) sunShadowMap.value = null;
      this.dummyShadow.depthTexture?.dispose();
      this.dummyShadow.dispose();
    }
    this.light.removeFromParent();
    this.light.target.removeFromParent();
  }
}
