import * as THREE from 'three';
import type { MapProp } from '../../../world/types.ts';
import type { GameMap } from '../../../world/map.ts';
import { shared } from './assets.ts';
import { after, patchMaterial } from '../plants/foliageMaterial.ts';

const SEG = 12, SIDES = 3;
export interface Line { points: readonly (readonly [number, number, number])[]; half: number; span: number; }
interface Span { a: number; b: number; first: number; }
interface Rope { now: Float32Array; was: Float32Array; len: Float32Array; free: [Uint8Array, Uint8Array]; quiet: number; }
const STEPS = 3, TEAR = 1.06, UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), at = new Float32Array((SEG + 1) * 3);

export function wireMaterial(pixel: THREE.IUniform<number>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x0e0d0b, roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  patchMaterial(m, 'wire', (s) => {
    Object.assign(s.uniforms, { uEye: shared.uEye, uPixel: pixel });
    s.vertexShader = after(after(s.vertexShader, 'common', 'uniform vec3 uEye; uniform float uPixel; varying float vThin;'), 'begin_vertex', 'float wd = max( 0.011, distance( position, uEye ) * 0.85 * uPixel ); vThin = 0.011 / wd; transformed += normal * wd;');
    s.fragmentShader = after(after(after(s.fragmentShader, 'common', 'varying float vThin;'), 'map_fragment', 'diffuseColor.a = clamp( vThin * 1.8, 0.0, 1.0 );'), 'lights_fragment_end', 'reflectedLight.directSpecular = vec3( 0.0 );');
  });
  return m;
}

export class Wires {
  readonly mesh: THREE.Mesh;
  private readonly spans: Span[] = [];
  private readonly map: GameMap;
  private readonly at = new Map<number, MapProp>();
  private readonly pixelAtOneMetre = { value: 0.001 };
  private readonly gone = new Set<number>();
  private readonly ropes = new Map<Span, Rope>();
  private readonly line: Line;
  constructor(poles: MapProp[], map: GameMap, line: Line) {
    this.map = map;
    this.line = line;
    for (const p of poles) this.at.set(p.id, p);
    const linked = new Set<string>(), ahead = (p: MapProp, s: number) => {
      const fx = Math.sin(p.yaw) * s, fz = Math.cos(p.yaw) * s;
      let best: MapProp | null = null, bd = line.span;
      for (const o of poles) { const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (o !== p && d < bd && (dx * fx + dz * fz) / d > 0.7) { bd = d; best = o; } }
      return best;
    };
    for (const p of poles) for (const s of [1, -1]) {
      const o = ahead(p, s), key = o ? `${Math.min(p.id, o.id)}:${Math.max(p.id, o.id)}` : '';
      if (o && !linked.has(key)) { linked.add(key); this.spans.push({ a: p.id, b: o.id, first: 0 }); }
    }
    const per = (SEG + 1) * SIDES * line.points.length, n = this.spans.length * per, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), idx: number[] = [];
    this.spans.forEach((sp, i) => {
      sp.first = i * per;
      for (let w = 0; w < line.points.length; w++) for (let j = 0; j < SEG; j++) for (let k = 0; k < SIDES; k++) {
        const a = sp.first + (w * (SEG + 1) + j) * SIDES + k, b = sp.first + (w * (SEG + 1) + j) * SIDES + ((k + 1) % SIDES);
        idx.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, wireMaterial(this.pixelAtOneMetre));
    this.mesh.onBeforeRender = (r, _scene, cam) => { this.pixelAtOneMetre.value = 2 / (cam.projectionMatrix.elements[5] * (r.getRenderTarget()?.height ?? r.domElement.height)); };
    this.mesh.frustumCulled = false;
    this.mesh.visible = n > 0;
    for (const s of this.spans) this.shape(s);
  }
  private hung(p: MapProp, point: readonly [number, number, number], turn: THREE.Quaternion | null, out: THREE.Vector3) {
    const [x, y, z] = point, c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    out.set(x * c + z * s, (y * p.half[1]) / this.line.half, z * c - x * s);
    if (turn) out.applyQuaternion(turn);
    out.x += p.x; out.y += p.y; out.z += p.z;
    if (turn) out.y = Math.max(out.y, this.map.height(out.x, out.z) + 0.04);
    return out;
  }
  private write(sp: Span, w: number, at: Float32Array) {
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, nrm = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (let j = 0; j <= SEG; j++) {
      const o = j * 3, i0 = Math.max(0, j - 1) * 3, i1 = Math.min(SEG, j + 1) * 3;
      T.set(at[i1] - at[i0], at[i1 + 1] - at[i0 + 1], at[i1 + 2] - at[i0 + 2]).normalize();
      A.crossVectors(T, Math.abs(T.y) > 0.95 ? SIDE : UP).normalize(); B.crossVectors(A, T);
      for (let k = 0; k < SIDES; k++) {
        const i = sp.first + (w * (SEG + 1) + j) * SIDES + k, r = (k / SIDES) * Math.PI * 2, c = Math.cos(r), s = Math.sin(r);
        pos.setXYZ(i, at[o], at[o + 1], at[o + 2]);
        nrm.setXYZ(i, A.x * c + B.x * s, A.y * c + B.y * s, A.z * c + B.z * s);
      }
    }
    pos.needsUpdate = nrm.needsUpdate = true;
  }
  private shape(sp: Span) {
    const a = this.at.get(sp.a)!, b = this.at.get(sp.b)!, { points } = this.line;
    for (let w = 0; w < points.length; w++) {
      const p0 = this.hung(a, points[w], null, P0), p1 = this.hung(b, points[this.flip(a, b) ? points.length - 1 - w : w], null, P1), span = p0.distanceTo(p1), sag = (0.012 + w * 0.0015) * span + (span * span) / 4200;
      for (let j = 0; j <= SEG; j++) { const q = j / SEG; at.set([p0.x + (p1.x - p0.x) * q, p0.y + (p1.y - p0.y) * q - sag * 4 * q * (1 - q), p0.z + (p1.z - p0.z) * q], j * 3); }
      this.write(sp, w, at);
    }
  }
  private readonly flip = (a: MapProp, b: MapProp) => Math.cos(a.yaw - b.yaw) < 0;
  private rope(sp: Span) {
    let r = this.ropes.get(sp);
    if (r) return r;
    const n = this.line.points.length, now = new Float32Array(n * (SEG + 1) * 3), len = new Float32Array(n), pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let w = 0; w < n; w++) for (let j = 0; j <= SEG; j++) {
      const i = sp.first + (w * (SEG + 1) + j) * SIDES, o = (w * (SEG + 1) + j) * 3;
      now[o] = pos.getX(i); now[o + 1] = pos.getY(i); now[o + 2] = pos.getZ(i);
      if (j) len[w] += Math.hypot(now[o] - now[o - 3], now[o + 1] - now[o - 2], now[o + 2] - now[o - 1]) / SEG;
    }
    r = { now, was: now.slice(), len, free: [new Uint8Array(n), new Uint8Array(n)], quiet: 0 };
    this.ropes.set(sp, r);
    return r;
  }
  update(dt: number, turnOf: (id: number) => THREE.Quaternion | null) {
    if (!this.ropes.size) return;
    const h = Math.min(dt, 0.05) / STEPS, n = this.line.points.length;
    for (const [sp, r] of this.ropes) {
      const a = this.at.get(sp.a)!, b = this.at.get(sp.b)!, flip = this.flip(a, b), ta = this.gone.has(sp.a) ? turnOf(sp.a) : null, tb = this.gone.has(sp.b) ? turnOf(sp.b) : null;
      let fast = 0;
      for (let s = 0; s < STEPS; s++) for (let w = 0; w < n; w++) {
        const o0 = w * (SEG + 1) * 3, { now, was } = r, len = r.len[w];
        for (let i = o0; i < o0 + (SEG + 1) * 3; i += 3) {
          const vx = (now[i] - was[i]) * 0.992, vy = (now[i + 1] - was[i + 1]) * 0.992, vz = (now[i + 2] - was[i + 2]) * 0.992;
          was[i] = now[i]; was[i + 1] = now[i + 1]; was[i + 2] = now[i + 2];
          now[i] += vx; now[i + 1] += vy - 9.81 * h * h; now[i + 2] += vz;
          if (s === 0) fast = Math.max(fast, Math.abs(vx) + Math.abs(vy) + Math.abs(vz));
        }
        const ends: [THREE.Vector3 | null, THREE.Vector3 | null] = [r.free[0][w] ? null : this.hung(a, this.line.points[w], ta, P0), r.free[1][w] ? null : this.hung(b, this.line.points[flip ? n - 1 - w : w], tb, P1)];
        if (ends[0] && ends[1] && P0.distanceTo(P1) > len * SEG * TEAR) { const k = this.gone.has(sp.a) && !this.gone.has(sp.b) ? 0 : this.gone.has(sp.b) && !this.gone.has(sp.a) ? 1 : (w + sp.a) & 1; r.free[k][w] = 1; ends[k] = null; }
        const pin = () => { for (const [k, e] of ends.entries()) if (e) { const i = o0 + (k ? SEG * 3 : 0); now[i] = e.x; now[i + 1] = e.y; now[i + 2] = e.z; } };
        for (let pass = 0; pass < 6; pass++) {
          pin();
          for (let j = 0; j < SEG; j++) {
            const i = o0 + j * 3, dx = now[i + 3] - now[i], dy = now[i + 4] - now[i + 1], dz = now[i + 5] - now[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
            if (d <= len) continue;
            const k = (0.5 * (d - len)) / d;
            now[i] += dx * k; now[i + 1] += dy * k; now[i + 2] += dz * k; now[i + 3] -= dx * k; now[i + 4] -= dy * k; now[i + 5] -= dz * k;
          }
        }
        pin();
        for (let i = o0; i < o0 + (SEG + 1) * 3; i += 3) {
          const g = this.map.height(now[i], now[i + 2]) + 0.03;
          if (now[i + 1] < g) { now[i + 1] = g; was[i + 1] = g; was[i] += (now[i] - was[i]) * 0.35; was[i + 2] += (now[i + 2] - was[i + 2]) * 0.35; }
        }
      }
      for (let w = 0; w < n; w++) this.write(sp, w, r.now.subarray(w * (SEG + 1) * 3, (w + 1) * (SEG + 1) * 3));
      r.quiet = fast < 0.0012 ? r.quiet + dt : 0;
      if (r.quiet > 1.5) this.ropes.delete(sp);
    }
  }
  cut(id: number) {
    this.gone.add(id);
    for (const s of this.spans) if (s.a === id || s.b === id) this.rope(s).quiet = 0;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
