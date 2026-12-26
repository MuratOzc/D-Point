import * as THREE from 'three';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import type { GameMap } from '../../../world/map.ts';
import { washOf } from '../../fx/downwash.ts';

export const PUSHES = 6;
const SIZE = 1024, SPAN = 205, MARGIN = 26, MAX = 12000, FLOATS = 9;

const VERT = /* glsl */`
attribute vec4 iA, iB; attribute float iC; uniform vec3 uTrample; varying vec2 vP; flat varying vec4 vB; flat varying vec2 vD; varying float vEnd;
void main() {
  vec2 d = iA.zw - iA.xy; float l = length( d ), w = iB.x < 0.0 ? iB.y : iB.z;
  d = l > 0.01 ? d / l : vec2( 0.0, 1.0 );
  vec2 n = vec2( d.y, - d.x ), mid = ( iA.xy + iA.zw ) * 0.5;
  float h = l * 0.5 + ( iB.x < 0.0 ? iB.y : 0.35 );
  vP = vec2( position.x * w, position.y * h ); vB = iB; vD = d * iC; vEnd = h;
  gl_Position = vec4( ( mid + n * vP.x + d * vP.y - uTrample.xy ) * uTrample.z * 2.0, 0.0, 1.0 );
}`;
const FRAG = /* glsl */`
varying vec2 vP; flat varying vec4 vB; flat varying vec2 vD; varying float vEnd;
float hash( vec2 p ) { return fract( sin( dot( floor( p ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
void main() {
  float flatness; vec2 to = vD;
  if ( vB.x < 0.0 ) {
    float r = length( vP ) / vB.y, a = atan( vP.y, vP.x ), ray = 0.78 + 0.22 * sin( a * 5.0 + vB.z ) * sin( a * 3.0 - vB.z * 2.0 );
    flatness = ( 1.0 - smoothstep( 0.45 * ray, ray, r ) ) * vB.w;
    vec2 n = vec2( vD.y, - vD.x );
    to = normalize( n * vP.x + vD * vP.y + 1e-4 );
  } else {
    float x = abs( vP.x ), track = 1.0 - smoothstep( vB.y, vB.y + 0.14, abs( x - vB.x ) ), belly = 0.5 * ( 1.0 - smoothstep( vB.z - 0.35, vB.z, x ) );
    flatness = max( track, belly ) * vB.w * ( 1.0 - smoothstep( vEnd - 0.35, vEnd, abs( vP.y ) ) );
  }
  if ( flatness < 0.01 ) discard;
  gl_FragColor = vec4( to * 0.5 + 0.5, 0.0, flatness );
}`;
export const tracks: { tTrample: THREE.IUniform<THREE.Texture | null>; uTrample: THREE.IUniform<THREE.Vector3> } = { tTrample: { value: null }, uTrample: { value: new THREE.Vector3() } };
interface Trail { x: number; z: number; dx: number; dz: number; from: number; to: number; slot: number; seen: number; }
interface Push { x: number; z: number; r: number; k: number; reach: number; }

export class Trample {
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
  private readonly data = new Float32Array(MAX * FLOATS);
  private readonly buf = new THREE.InstancedInterleavedBuffer(this.data, FLOATS, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly camera = new THREE.Camera();
  private readonly trails = new Map<number, Trail>();
  private readonly waves: Push[] = [];
  private readonly pushes = Array.from({ length: PUSHES }, () => new THREE.Vector4());
  private readonly at = new THREE.Vector3(NaN, NaN, 1 / SPAN);
  private readonly map: GameMap;
  private n = 0;
  private next = 0;
  private frame = 0;
  private moved = true;
  private readonly fresh = new Set<number>();
  constructor(map: GameMap) {
    this.map = map;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.buf, 1, 8));
    tracks.tTrample.value = this.target.texture;
    tracks.uTrample.value = this.at;
    this.uniforms = { ...tracks, uPush: { value: this.pushes } };
    this.mesh = new THREE.Mesh(g, trampleMaterial(this.uniforms));
    this.mesh.frustumCulled = false;
  }
  private mark(slot: number, v: readonly number[]) {
    this.data.set(v, slot * FLOATS);
    this.fresh.add(slot);
  }
  private slot() {
    const s = this.next;
    this.next = (s + 1) % MAX;
    this.n = Math.max(this.n, s + 1);
    return s;
  }
  blast(x: number, z: number, radius: number, wave: boolean) {
    if (this.map.height(x, z) < this.map.waterLevel) return;
    this.mark(this.slot(), [x, z, x, z, -1, radius, Math.random() * 6, 1, 1]);
    if (wave) this.waves.push({ x, z, r: radius * 0.5, k: 1.5, reach: radius * 5 });
  }
  shot(pos: V3, dir: V3, caliberMm: number) {
    const x = pos[0] + dir[0] * 3, z = pos[2] + dir[2] * 3;
    if (caliberMm >= 50 && pos[1] - this.map.height(x, z) < 6) this.waves.push({ x, z, r: 0.5, k: 0.9, reach: caliberMm * 0.11 });
  }
  private drive({ running: r, dims }: GroundDef, v: VehicleState) {
    const half = r.contactLength / 2, q = v.quat;
    let fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const l = Math.hypot(fx, fz) || 1, back = v.trackL + v.trackR < -0.2;
    fx /= l; fz /= l;
    let t = this.trails.get(v.id);
    const along = t ? (v.pos.x - t.x) * t.dx + (v.pos.z - t.z) * t.dz : 0;
    const off = t ? Math.abs((v.pos.x - t.x) * t.dz - (v.pos.z - t.z) * t.dx) : 0;
    if (!t || t.dx * fx + t.dz * fz < 0.9962 || off > 0.25 || Math.abs(along) > 14) {
      t = { x: v.pos.x, z: v.pos.z, dx: fx, dz: fz, from: -half, to: half, slot: this.slot(), seen: 0 };
      this.trails.set(v.id, t);
    } else {
      if (along - half > t.from - 0.2 && along + half < t.to + 0.2) { t.seen = this.frame; return; }
      t.from = Math.min(t.from, along - half);
      t.to = Math.max(t.to, along + half);
    }
    t.seen = this.frame;
    this.mark(t.slot, [t.x + t.dx * t.from, t.z + t.dz * t.from, t.x + t.dx * t.to, t.z + t.dz * t.to, r.gauge / 2, r.trackWidth / 2, dims[0] / 2, 1, back ? -1 : 1]);
  }
  update(eye: THREE.Vector3, dt: number, vehicles: Iterable<VehicleState>): void {
    this.frame++;
    const { map } = this, wash: Push[] = [];
    for (const v of vehicles) {
      const def = getDef(v.defId), lift = v.pos.y - map.height(v.pos.x, v.pos.z);
      if (def.kind === 'ground') { if (lift < 0.8 && v.pos.y > map.waterLevel - 0.3) this.drive(def, v); }
      else if (v.alive && def.rotor) { const w = washOf(def, v, lift - def.gearHeight); if (w.k > 0.03) wash.push({ x: w.x, z: w.z, r: w.r * 1.25, k: w.k * 1.7, reach: 0 }); }
      else if (v.alive && lift < 30) wash.push({ x: v.pos.x, z: v.pos.z, r: def.wingSpan * 0.6 + lift * 0.3, k: 1.3 * (1 - lift / 30) * Math.min(1, v.throttle * 0.5 + v.vel.length() / 90), reach: 0 });
    }
    for (const [id, t] of this.trails) if (t.seen < this.frame - 90) this.trails.delete(id);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.r += (60 + w.reach) * dt;
      if (w.r > w.reach) this.waves.splice(i, 1); else wash.push({ ...w, k: -w.k * (1 - w.r / w.reach) });
    }
    wash.sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z));
    this.pushes.forEach((p, i) => { const w = wash[i]; if (w) p.set(w.x, w.z, w.r, w.k); else p.setW(0); });
    if (!(Math.max(Math.abs(eye.x - this.at.x), Math.abs(eye.z - this.at.y)) < MARGIN)) {
      this.at.set(eye.x, eye.z, 1 / SPAN);
      this.moved = true;
    }
  }
  draw(r: THREE.WebGLRenderer) {
    if (!this.moved && !this.fresh.size) return;
    const g = this.mesh.geometry, old = r.getRenderTarget(), auto = r.autoClear, tone = r.toneMapping;
    this.buf.clearUpdateRanges();
    for (const s of this.fresh) this.buf.addUpdateRange(s * FLOATS, FLOATS);
    this.buf.needsUpdate = this.fresh.size > 0;
    this.fresh.clear();
    g.instanceCount = this.n;
    r.autoClear = false;
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.target);
    if (this.moved) { const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); r.setClearColor(0x808080, 0); r.clear(true, false, false); r.setClearColor(c, a); }
    r.render(this.mesh, this.camera);
    r.setRenderTarget(old);
    r.autoClear = auto;
    r.toneMapping = tone;
    this.moved = false;
  }
  dispose() { if (tracks.tTrample.value === this.target.texture) { tracks.tTrample.value = null; tracks.uTrample.value = new THREE.Vector3(); } this.target.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
export const trampleMaterial = (uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  vertexShader: VERT, fragmentShader: FRAG, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
});
