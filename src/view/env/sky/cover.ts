import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MapProp } from '../../../world/types.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { QualityTier } from '../../gpu/quality.ts';
import { thermalUniform } from '../../vehicles/kit.ts';
import { OPEN_COLS, OPEN_SLICES, openBox, openMap } from './skylight.ts';
import { draw, pass, target } from './gpu.ts';

/** The first must stay straight up: the share of rain and snow is read from it. */
export const SKY_DIRS: readonly V3[] = Array.from({ length: 40 }, (_, i) => {
  if (!i) return [0, 1, 0];
  const y = 0.06 + (0.9 * (i - 0.5)) / 39, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const ENOUGH = 0.42;
const REST = 0.05;
export const openShare = (clear: (dir: V3) => boolean): number => Math.min(1, SKY_DIRS.filter(clear).length / SKY_DIRS.length / ENOUGH);
export const covers = (p: MapProp, ground: number): boolean => !!p.part || (p.y + p.half[1] * 2 - ground > 2 && Math.max(p.half[0], p.half[2]) > 1);

const TUNNEL = { lining: 7.3, deep: 9 };
export function rock(decks: readonly MapProp[]): THREE.Mesh | null {
  const parts = decks.flatMap(({ kind, x, y, z, yaw, half: [a, b, c] }) => {
    if (kind !== 'tunnel') return [];
    const side = c - TUNNEL.lining, block = (h: number, d: number, up: number, v: number): THREE.BufferGeometry => new THREE.BoxGeometry(a * 2, h, d).translate(0, up, v).rotateY(yaw).translate(x, y, z);
    return [block(b * 2 - 1, c * 2, b - 0.5, 0), ...[1, -1].map((s) => block(TUNNEL.deep + b, side, (b - TUNNEL.deep) / 2, s * (TUNNEL.lining + side / 2)))];
  });
  if (!parts.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false }));
  mesh.castShadow = true;
  return mesh;
}

const TOGETHER = 2, FADE_S = 0.3, SETTLE_S = 3, SIGHT_FOV = 25;
interface Grid { readonly cell: number; readonly rise: number; readonly slices: number; readonly first: number; readonly back: number; readonly below: number; readonly ahead: number; readonly step: number; readonly high: number; }
const FINE: Grid = { cell: 0.5, rise: 0.6, slices: 32, first: 0, back: 60, below: 4, ahead: 10, step: 9, high: 120 };
const COARSE: Grid = { cell: 2.4, rise: 2, slices: OPEN_SLICES - 32, first: 32, back: 140, below: 14, ahead: 40, step: 45, high: 600 };
const TILE = 512;

/** A column must keep its pixel while the box moves on: BLEND and `hdOpenCell` count on it. */
const CELL = /* glsl */ `
uniform vec3 box,form;
vec2 px,at;float s;
void place(){px=floor(gl_FragCoord.xy)-vec2(0.,form.y);vec2 t=floor(px/(form.x+2.));s=t.x+t.y*${OPEN_COLS}.;at=box.xy+mod(px-t*(form.x+2.)-1.-box.xy,form.x);}`;
const COUNT = /* glsl */ `${CELL}
uniform highp sampler2DShadow depths;uniform mat4 to[${TOGETHER}];uniform vec3 way[${TOGETHER}];uniform vec3 size;
void main(){
  place();
  vec4 p=vec4((at.x+.5)*size.x,box.z+(s+.5)*size.y,(at.y+.5)*size.x,1.),sum=vec4(0.);
  for(int i=0;i<${TOGETHER};i++){
    vec4 q=to[i]*p;float v=texture(depths,vec3((q.x+float(i))/${TOGETHER}.,q.yz));
    sum+=v*vec4(1.,way[i].xz,step(.9999,way[i].y));
  }
  gl_FragColor=sum;
}`;
const SHARE = /* glsl */ `
uniform sampler2D sum;uniform float count;
void main(){
  vec4 s=texelFetch(sum,ivec2(gl_FragCoord.xy),0);float v=min(1.,s.r/count/${ENOUGH});
  gl_FragColor=vec4(sqrt(mix(${REST},1.,v)),s.gb/max(s.r,.5)*(1.-v)*.5+.5,s.a);
}`;
const BLEND = /* glsl */ `${CELL}
uniform sampler2D from,to_;uniform vec3 old;uniform float f;
void main(){
  place();
  vec4 b=texelFetch(to_,ivec2(px),0);float k=s+old.z;
  vec2 d=at-old.xy;
  if(f<1.&&min(d.x,d.y)>=0.&&max(d.x,d.y)<form.x&&k>=0.&&k<form.z){
    vec2 c=mod(at,form.x)+1.+vec2(mod(k,${OPEN_COLS}.),floor(k/${OPEN_COLS}.))*(form.x+2.);
    b=mix(texelFetch(from,ivec2(c),0),b,f);
  }
  gl_FragColor=b;
}`;
export const coverPasses = (): THREE.ShaderMaterial[] => [COUNT, SHARE, BLEND].map((f) => pass(f, {}));

export interface Overhead { gather(x: number, z: number, reach: number): THREE.Object3D[]; release(): void; }

const _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const VIEWS = Array.from({ length: TOGETHER }, (_, i) => new THREE.Vector4(i, 0, 1, 1));
class View {
  readonly camera = new THREE.OrthographicCamera();
  readonly frustum = new THREE.Frustum();
  readonly to = new THREE.Matrix4();
  readonly way = new THREE.Vector3();
  constructor() { this.camera.matrixAutoUpdate = false; }
  aim(d: V3, middle: THREE.Vector3, half: THREE.Vector3, back: number, bias: number) {
    const cam = this.camera, z = this.way.set(...d), x = new THREE.Vector3(d[2], 0, -d[0]), flat = x.length();
    if (flat < 1e-6) x.set(1, 0, 0); else x.divideScalar(flat);
    const y = new THREE.Vector3().crossVectors(z, x), wide = (a: THREE.Vector3) => Math.abs(a.x) * half.x + Math.abs(a.y) * half.y + Math.abs(a.z) * half.z;
    const hx = wide(x) * 1.01, hy = wide(y) * 1.01, hz = wide(z), far = hz * 2 + back, top = middle.dot(z) + hz + back;
    // Rounded to whole texels, or the same cell would see another edge each time the box moves.
    const snap = (v: number, h: number) => Math.round((v * TILE) / (2 * h)) * ((2 * h) / TILE), cx = snap(middle.dot(x), hx), cy = snap(middle.dot(y), hy);
    Object.assign(cam, { left: -hx, right: hx, bottom: -hy, top: hy, near: 0, far });
    cam.updateProjectionMatrix();
    cam.matrix.makeBasis(x, y, z).setPosition(_v.set(0, 0, 0).addScaledVector(x, cx).addScaledVector(y, cy).addScaledVector(z, top));
    cam.updateMatrixWorld(true);
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const a = 0.5 / hx, b = 0.5 / hy;
    this.to.set(x.x * a, x.y * a, x.z * a, 0.5 - cx * a, y.x * b, y.y * b, y.z * b, 0.5 - cy * b, -z.x / far, -z.y / far, -z.z / far, (top - bias) / far, 0, 0, 0, 1);
  }
}

class Layer {
  readonly g: Grid;
  readonly n: number;
  readonly sum: THREE.WebGLRenderTarget;
  sheets: [from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget];
  next: V3 = [0, 0, 0]; box: V3 = [0, 0, 0]; old: V3 = [0, 0, 0];
  k = -1; f = 1; falling = 0; settleGap = 0; stale = true; live = false;
  constructor(g: Grid, n: number, cell: number) {
    this.g = { ...g, cell: g.cell * cell };
    this.n = n;
    const w = (n + 2) * OPEN_COLS, h = (n + 2) * (g.slices / OPEN_COLS), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, sheet = () => target(w, h, { ...near, type: THREE.UnsignedByteType });
    this.sum = target(w, h, near);
    this.sheets = [sheet(), sheet()];
  }
  get reach(): number { return (this.n * this.g.cell) / 2; }
  off(x: number, z: number, [i, j] = this.k >= 0 ? this.next : this.box) { const c = this.g.cell, h = this.n / 2; return Math.max(Math.abs(x - (i + h) * c), Math.abs(z - (j + h) * c)); }
  start(x: number, z: number, ground: number) {
    const { cell, rise, below } = this.g, q = rise * 4;
    this.next = [Math.round(x / cell) - this.n / 2, Math.round(z / cell) - this.n / 2, Math.floor((ground - below) / q) * q];
    this.k = 0;
    this.stale = false;
  }
  dispose() { this.sum.dispose(); for (const s of this.sheets) s.dispose(); }
}

export class SkyCover {
  private readonly layers: readonly [Layer, Layer];
  private readonly dirs: readonly V3[];
  private readonly shown: THREE.WebGLRenderTarget;
  private readonly root = new THREE.Group();
  private readonly views = VIEWS.map(() => new View());
  private readonly light = new THREE.DirectionalLight();
  private readonly count: THREE.ShaderMaterial;
  private readonly share: THREE.ShaderMaterial;
  private readonly blend: THREE.ShaderMaterial;
  private readonly over: Overhead;
  private readonly height: (x: number, z: number, y?: number) => number;
  private readonly at = new THREE.Vector3();
  private readonly far = new THREE.Vector3();
  /** Must stay in the scene: three can only make the shaders for shadows while it draws one. */
  readonly hook = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  private fresh = true;
  private late = false;
  private due = false;
  private passed = 0;
  private turn: Layer;
  constructor(tier: QualityTier, over: Overhead, height: (x: number, z: number, y?: number) => number) {
    const low = tier === 'low', n = low ? 96 : 160, size = low ? 1.6 : 1;
    this.over = over;
    this.height = height;
    this.dirs = low ? SKY_DIRS.filter((_, i) => i % 2 === 0) : SKY_DIRS;
    this.layers = [new Layer(FINE, n, size), new Layer(COARSE, n, size)];
    this.turn = this.layers[0];
    this.shown = target((n + 2) * OPEN_COLS, (n + 2) * (OPEN_SLICES / OPEN_COLS), { type: THREE.UnsignedByteType });
    const s = this.light.shadow, depth = new THREE.DepthTexture(TILE * TOGETHER, TILE, THREE.UnsignedIntType), extents = new THREE.Vector2(TOGETHER, 1);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    s.mapSize.set(TILE, TILE);
    s.map = new THREE.WebGLRenderTarget(TILE * TOGETHER, TILE, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth });
    let active = this.views[0];
    Object.assign(s, { getViewportCount: () => TOGETHER, getFrameExtents: () => extents, getViewport: (i: number) => VIEWS[i], getFrustum: () => active.frustum, updateMatrices: (_l: THREE.Light, i = 0) => { active = this.views[i]; s.camera = active.camera; } });
    const box = { value: new THREE.Vector3() }, form = { value: new THREE.Vector3() };
    this.count = pass(COUNT, { box, form, depths: { value: depth }, to: { value: this.views.map((w) => w.to) }, way: { value: this.views.map((w) => w.way) }, size: { value: new THREE.Vector3() } });
    Object.assign(this.count, { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    this.share = pass(SHARE, { sum: { value: null }, count: { value: this.dirs.length } });
    this.blend = pass(BLEND, { box, form, from: { value: null }, to_: { value: null }, old: { value: new THREE.Vector3() }, f: { value: 1 } });
    this.hook.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    this.hook.frustumCulled = false;
    this.hook.renderOrder = -1e9;
    this.hook.onBeforeRender = (r) => { if (this.due) { this.due = false; this.work(r); } };
    openMap.value = this.shown.texture;
  }
  broken(x: number, z: number) { for (const l of this.layers) if (l.off(x, z) < l.reach + l.g.back) { l.stale = true; l.falling = SETTLE_S; } }
  update(cam: THREE.PerspectiveCamera, dt: number) {
    const { x, y, z } = cam.position, ground = this.height(x, z, y), way = cam.getWorldDirection(_v), flat = Math.hypot(way.x, way.z) || 1, aim = cam.fov < SIGHT_FOV ? this.aimed(cam.position, way) : null;
    this.late = false;
    this.due = true;
    this.passed += dt;
    for (const l of this.layers) {
      const { g } = l, ahead = (g.ahead / flat) * Math.min(1, flat * 1.5), at = aim && g === this.layers[1].g ? aim : this.at.set(x + way.x * ahead, ground, z + way.z * ahead);
      if (y - ground < g.high) {
        const off = l.off(at.x, at.z), up = at.y - g.below - (l.k >= 0 ? l.next : l.box)[2];
        if (!l.live || off > g.step || up < -g.rise || up > g.rise * 8 || (l.k < 0 && l.stale)) if (l.k < 0 || off > l.reach) l.start(at.x, at.z, at.y);
        this.late ||= l.k >= 0 && l.off(at.x, at.z, l.box) > l.reach;
      }
      if (l.falling > 0) {
        l.falling -= dt;
        l.settleGap -= dt;
        if (l.k < 0 && (l.falling <= 0 || l.settleGap <= 0)) { l.stale = true; l.settleGap = 0.45; }
      }
    }
  }
  private aimed(eye: THREE.Vector3, way: THREE.Vector3) {
    for (let d = 80; d < 2500; d *= 1.12) {
      const x = eye.x + way.x * d, z = eye.z + way.z * d, y = this.height(x, z);
      if (eye.y + way.y * d < y + 1) return d > 120 ? this.far.set(x, y, z) : null;
    }
    return null;
  }
  private work(r: THREE.WebGLRenderer) {
    for (let i = this.fresh ? this.dirs.length : this.late ? 4 : 1; i > 0; i--) {
      const l = this.turn.k >= 0 ? this.turn : this.layers.find((q) => q.k >= 0);
      if (!l) break;
      this.look(r, l);
    }
    if (this.fresh) { for (const l of this.layers) { l.f = 1; l.falling = SETTLE_S; } this.fresh = false; }
    for (const l of this.layers) this.show(r, l, this.passed);
    this.passed = 0;
    this.publish();
  }
  private look(r: THREE.WebGLRenderer, l: Layer) {
    const { n, g } = l, [i, j, foot] = l.next, half = new THREE.Vector3(l.reach, (g.slices * g.rise) / 2, l.reach), middle = new THREE.Vector3((i + n / 2) * g.cell, foot + half.y, (j + n / 2) * g.cell);
    this.views.forEach((v, q) => { v.aim(this.dirs[(l.k + q) % this.dirs.length], middle, half, g.back, g.cell * 0.3); });
    this.root.children = this.over.gather(middle.x, middle.z, l.reach * 1.42 + g.back);
    r.shadowMap.needsUpdate = true;
    r.shadowMap.render([this.light], this.root as unknown as THREE.Scene, this.views[0].camera);
    this.over.release();
    const u = this.count.uniforms;
    u.box.value.set(i, j, foot);
    u.form.value.set(n, 0, g.slices);
    u.size.value.set(g.cell, g.rise, 0);
    this.count.blending = l.k ? THREE.CustomBlending : THREE.NoBlending;
    draw(r, this.count, l.sum);
    l.k += TOGETHER;
    if (l.k < this.dirs.length) return;
    l.k = -1;
    this.turn = this.layers[l === this.layers[0] ? 1 : 0];
    l.sheets = [l.sheets[1], l.sheets[0]];
    l.old = l.box;
    l.box = l.next;
    this.share.uniforms.sum.value = l.sum.texture;
    draw(r, this.share, l.sheets[1]);
    l.f = l.live ? 0 : 1;
    l.live = true;
    this.lay(r, l);
  }
  private show(r: THREE.WebGLRenderer, l: Layer, dt: number) {
    if (l.f >= 1) return;
    l.f = Math.min(1, l.f + dt / FADE_S);
    this.lay(r, l);
  }
  private lay(r: THREE.WebGLRenderer, l: Layer) {
    const { n, g } = l, u = this.blend.uniforms, row = (n + 2) * (g.first / OPEN_COLS), [w, h] = [this.shown.width, (n + 2) * (g.slices / OPEN_COLS)];
    u.box.value.set(...l.box);
    u.form.value.set(n, row, g.slices);
    u.old.value.set(l.old[0], l.old[1], Math.round((l.box[2] - l.old[2]) / g.rise));
    u.from.value = l.sheets[0].texture;
    u.to_.value = l.sheets[1].texture;
    u.f.value = l.f;
    this.shown.viewport.set(0, row, w, h);
    draw(r, this.blend, this.shown);
  }
  private publish() {
    const hot = thermalUniform.value > 0;
    this.layers.forEach(({ box: [i, j, foot], n, g, live }, k) => { openBox.set([(i + n / 2) * g.cell, (j + n / 2) * g.cell, foot, 1 / g.cell, 1 / g.rise, g.first, live && !hot ? g.slices : 0, n], k * 8); });
  }
  dispose() {
    if (openMap.value === this.shown.texture) { openMap.value = null; openBox.fill(0); }
    const { map } = this.light.shadow;
    map!.depthTexture!.dispose();
    for (const x of [map!, this.hook.geometry, this.hook.material, this.shown, this.count, this.share, this.blend, ...this.layers]) x.dispose();
  }
}
