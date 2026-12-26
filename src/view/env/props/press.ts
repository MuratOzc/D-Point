import * as THREE from 'three';
import { approach, clamp } from '../../../core/math.ts';
import type { MapProp } from '../../../world/types.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import { REMAINS } from '../../../world/props/remains.ts';
import { after, patchMaterial } from '../plants/foliageMaterial.ts';

export interface Strips { value: THREE.DataTexture; }
export function strips(instances: number): Strips {
  const w = Math.ceil(Math.sqrt(instances)), t = new THREE.DataTexture(new Float32Array(w * w * 4), w, w, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return { value: t };
}

const RISE = 1;
export function flattened(x: number, y: number, z: number, from: number, to: number, ground: number, flat: number): number {
  const h = y - ground;
  if (flat <= 0 || h <= 0) return y;
  const low = Math.sqrt(h * flat) * (0.7 + 0.3 * Math.sin(2.1 * x + 1.3 * z) * Math.sin(1.7 * z - 0.9 * x)), k = clamp(Math.max(from - x, x - to) / RISE, 0, 1);
  return ground + h + (Math.min(h, low) - h) * (1 - k * k * (3 - 2 * k));
}
const PRESS_GLSL = /* glsl */`
#ifdef USE_BATCHING
uniform highp sampler2D tPress;
vec2 pressed( vec3 p ) {
  int i = int( getIndirectIndex( gl_DrawID ) ), w = textureSize( tPress, 0 ).x;
  vec4 s = texelFetch( tPress, ivec2( i % w, i / w ), 0 );
  float h = p.y - s.z;
  if ( s.w <= 0.0 || h <= 0.0 ) return vec2( 1.0, 0.0 );
  float low = sqrt( h * s.w ) * ( 0.7 + 0.3 * sin( 2.1 * p.x + 1.3 * p.z ) * sin( 1.7 * p.z - 0.9 * p.x ) );
  return vec2( mix( min( 1.0, low / h ), 1.0, smoothstep( 0.0, ${RISE.toFixed(1)}, max( s.x - p.x, p.x - s.y ) ) ), s.z );
}
#else
vec2 pressed( vec3 p ) { return vec2( 1.0, 0.0 ); }
#endif`;
export function pressable(s: THREE.WebGLProgramParametersWithUniforms, at: Strips): void {
  s.uniforms.tPress = at;
  s.vertexShader = after(after(after(after(s.vertexShader, 'batching_pars_vertex', PRESS_GLSL), 'batching_vertex', 'vec2 hdPress = pressed( position );'),
    'beginnormal_vertex', 'if ( hdPress.x < 1.0 ) objectNormal = normalize( vec3( objectNormal.x, objectNormal.y / hdPress.x, objectNormal.z ) );'),
    'begin_vertex', 'if ( hdPress.x < 1.0 ) transformed.y = hdPress.y + ( transformed.y - hdPress.y ) * hdPress.x;');
}
export function makePressDepthMaterial(at: Strips): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.name = 'pressDepth';
  patchMaterial(m, m.name, (s) => pressable(s, at));
  return m;
}

export interface Hull { tris: Float32Array; from: number; to: number; high: number; long: number; mid: THREE.Vector3; r: number; }
export function hullOf(mesh: Pick<THREE.BatchedMesh, 'geometry' | 'getGeometryRangeAt'>, step: number): Hull {
  const { start, count } = mesh.getGeometryRangeAt(step)!, at = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!, tris = new Float32Array(count * 3), box = new THREE.Box3(), v = new THREE.Vector3();
  let long = 0;
  for (let i = 0; i < count; i++) { box.expandByPoint(v.fromBufferAttribute(at, index.getX(start + i))); v.toArray(tris, i * 3); }
  for (let i = 0; i < tris.length; i += 9) long = Math.max(long, Math.max(tris[i], tris[i + 3], tris[i + 6]) - Math.min(tris[i], tris[i + 3], tris[i + 6]));
  return { tris, from: box.min.x, to: box.max.x, high: box.max.y, long, mid: box.getCenter(new THREE.Vector3()), r: box.getSize(v).length() / 2 };
}

export type Write = (from: number, to: number, ground: number, flat: number) => void;
interface Wreck { p: MapProp; hull: Hull; write: Write; at: THREE.Matrix4; back: THREE.Matrix4; mid: THREE.Vector3; r: number; top: number; sx: number; low: number; free: boolean; done: boolean; goal: [number, number]; now: [number, number] | null; ground: number; flat: number; }

const LYING = 0.2, SPEED = 25;
const AHEAD_M = 0.3, AHEAD_S = 0.14;
const CELL = 16, TOUCH_M = 8, LOW_M = 0.3;
const cell = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
const _hull = new THREE.Matrix4(), _in = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _f = new THREE.Vector3();

export class Press {
  private readonly near = new Map<number, Wreck[]>();
  private readonly moving = new Set<Wreck>();
  private readonly map: { height(x: number, z: number, level?: number): number };
  constructor(map: { height(x: number, z: number, level?: number): number }) { this.map = map; }
  add(p: MapProp, hull: Hull, at: THREE.Matrix4, lies: boolean, write: Write) {
    const e = at.elements, sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), low = (lies ? LYING : 0.8 * (REMAINS[p.kind]?.[0] ?? 0.35)) / sy;
    if (!p.deck && (hull.high <= low || hull.high * sy <= LOW_M)) return;
    const m = at.clone(), free = lies || !!p.deck, mid = hull.mid.clone().applyMatrix4(m), r = hull.r * m.getMaxScaleOnAxis();
    const w: Wreck = { p, hull, write, at: m, back: m.clone().invert(), mid, r, top: free ? Infinity : p.y + hull.high * sy, sx, low, free, done: false, goal: [Infinity, -Infinity], now: null, ground: 0, flat: 0 };
    for (let x = Math.floor((mid.x - r - TOUCH_M) / CELL); x <= (mid.x + r + TOUCH_M) / CELL; x++) for (let z = Math.floor((mid.z - r - TOUCH_M) / CELL); z <= (mid.z + r + TOUCH_M) / CELL; z++) {
      const key = cell(x * CELL, z * CELL), all = this.near.get(key);
      if (all) all.push(w); else this.near.set(key, [w]);
    }
  }
  update(dt: number, vehicles: Iterable<VehicleState>): void {
    if (dt <= 0) return;
    for (const v of vehicles) {
      const def = getDef(v.defId), around = this.near.get(cell(v.pos.x, v.pos.z));
      if (def.kind !== 'ground' || !around) continue;
      const [wide, high, long] = def.dims, pace = v.vel.dot(_f.set(0, 0, 1).applyQuaternion(v.quat)), lead = AHEAD_M + Math.abs(pace) * AHEAD_S, z0 = -long / 2 - (pace < 0 ? lead : 0), z1 = long / 2 + (pace < 0 ? 0 : lead);
      _hull.compose(v.pos, v.quat, _one).invert();
      for (const w of around) {
        if (w.done || w.top < v.pos.y + 0.8 * def.running.clearance || w.mid.distanceToSquared(v.pos) > (w.r + long / 2 + lead + 1) ** 2) continue;
        let a = Infinity, b = -Infinity;
        for (const x of [-wide / 2, wide / 2]) for (const z of [z0, z1]) { const q = _v.set(x, 0, z).applyQuaternion(v.quat).add(v.pos).applyMatrix4(w.back).x; a = Math.min(a, q); b = Math.max(b, q); }
        if (Math.max(a, w.hull.from) >= w.goal[0] && Math.min(b, w.hull.to) <= w.goal[1]) continue;
        if (!this.touches(w, wide / 2, def.running.clearance, high, z0, z1)) continue;
        this.give(w, a, b, v);
      }
    }
    for (const w of this.moving) this.move(w, dt);
  }
  private touches(w: Wreck, x1: number, y0: number, y1: number, z0: number, z1: number) {
    const { tris } = w.hull, [from, to] = w.goal, e = _in.multiplyMatrices(_hull, w.at).elements;
    for (let i = 0; i < tris.length; i += 9) {
      let ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity, flat = true;
      for (let j = i; j < i + 9; j += 3) {
        const x = tris[j], z = tris[j + 2], y = tris[j + 1];
        flat &&= x >= from && x <= to;
        const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
        ax = Math.min(ax, X); bx = Math.max(bx, X); ay = Math.min(ay, Y); by = Math.max(by, Y); az = Math.min(az, Z); bz = Math.max(bz, Z);
      }
      if (!flat && bx > -x1 && ax < x1 && by > y0 && ay < y1 && bz > z0 && az < z1) return true;
    }
    return false;
  }
  private give(w: Wreck, a: number, b: number, v: VehicleState) {
    const { hull, goal } = w, mid = clamp((a + b) / 2, hull.from, hull.to);
    if (w.free) w.ground = Math.min(w.now ? w.ground : Infinity, _v.set(v.pos.x, this.map.height(v.pos.x, v.pos.z, v.pos.y), v.pos.z).applyMatrix4(w.back).y);
    w.flat = w.low ** 2 / Math.max(w.low, hull.high - w.ground);
    w.now ??= [mid + RISE, mid - RISE];
    goal[0] = Math.max(hull.from, Math.min(goal[0], a - hull.long));
    goal[1] = Math.min(hull.to, Math.max(goal[1], b + hull.long));
    this.moving.add(w);
  }
  private move(w: Wreck, dt: number) {
    const now = w.now!, step = (SPEED * dt) / w.sx;
    for (const i of [0, 1] as const) now[i] = approach(now[i], w.goal[i], step);
    w.write(now[0], now[1], w.ground, w.flat);
    if (now[0] !== w.goal[0] || now[1] !== w.goal[1]) return;
    this.moving.delete(w);
    w.done = now[0] <= w.hull.from && now[1] >= w.hull.to;
  }
}
