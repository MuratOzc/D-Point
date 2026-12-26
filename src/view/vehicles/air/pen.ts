import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import type { MatKey } from '../surfaces.ts';
import { add, cross, dot, norm, sub } from './vec.ts';

export type AirMat = MatKey | 'clear' | 'decal' | 'mark' | 'glow' | 'blur' | 'burn' | 'inst';
export interface Style { mat?: AirMat; color?: number; a?: number; }
export type RGBA = [number, number, number, number];
const COLOURED: ReadonlySet<string> = new Set(['decal', 'glow', 'blur', 'burn']);
const FINISH: Partial<Record<AirMat, [color: number, finish: number]>> = { dark: [0x1b1c1a, 1], steel: [0x6d6a63, 0.5], rubber: [0x1a1918, 1], glass: [0x10191c, 0] };

const colorCache = new Map<number, THREE.Color>();
export const rgba = (s: Style): RGBA => {
  const f = s.mat && FINISH[s.mat];
  if (f) return rgba({ mat: 'decal', color: s.color ?? f[0], a: f[1] });
  if (s.color === undefined) return s.mat === undefined || s.mat === 'paint' ? [0, 0, 0, 0] : [1, 1, 1, s.a ?? 1];
  let c = colorCache.get(s.color);
  if (!c) colorCache.set(s.color, (c = new THREE.Color(s.color)));
  return [c.r, c.g, c.b, s.a ?? 1];
};

export class Geo {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly surf: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];
  readonly hand: number[] = [];
  get count(): number { return this.pos.length / 3; }
  build(mat: string, pivot: V3) {
    const g = new THREE.BufferGeometry();
    const n = this.count;
    const p = new Float32Array(this.pos);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] -= pivot[k];
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    if (mat === 'paint') {
      g.setAttribute('surf', new THREE.Float32BufferAttribute(this.surf, 1));
      g.setAttribute('tint', new THREE.Float32BufferAttribute(this.col, 4));
      g.setAttribute('hpos', new THREE.Float32BufferAttribute(this.pos, 3));
    } else if (mat === 'mark') g.setAttribute('muv', new THREE.Float32BufferAttribute(this.uv, 2));
    else if (mat === 'inst') {
      g.setAttribute('iuv', new THREE.Float32BufferAttribute(this.uv, 2));
      g.setAttribute('tone', new THREE.Float32BufferAttribute(this.col, 4));
      g.setAttribute('hand', new THREE.Float32BufferAttribute(this.hand, 4));
    }
    else if (COLOURED.has(mat)) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export class Pen {
  readonly slots = new Map<string, Map<string, Geo>>();
  surf = 0;
  slot = 'hull';
  flip = false;
  geo(want: AirMat = 'paint', slot = this.slot): Geo {
    const mat = FINISH[want] ? 'decal' : want;
    let m = this.slots.get(slot);
    if (!m) this.slots.set(slot, (m = new Map()));
    let g = m.get(mat);
    if (!g) m.set(mat, (g = new Geo()));
    return g;
  }
  vert(g: Geo, p: V3, n: V3, c: RGBA, u = 0, v = 0) {
    const s = this.flip ? -1 : 1;
    g.pos.push(p[0] * s, p[1], p[2]);
    g.nor.push(n[0] * s, n[1], n[2]);
    g.uv.push(u, v);
    g.surf.push(this.surf);
    g.col.push(...c);
    return g.count - 1;
  }
  tri(g: Geo, a: number, b: number, c: number) {
    if (this.flip) g.idx.push(a, c, b); else g.idx.push(a, b, c);
  }
  face(g: Geo, q: V3[], inside: V3, c: RGBA): void {
    let n: V3 = [0, 0, 0];
    for (let i = 1; i < q.length - 1; i++) n = add(n, cross(sub(q[i], q[0]), sub(q[i + 1], q[0])));
    if (Math.hypot(...n) < 1e-9) return;
    n = norm(n);
    const mid = q.reduce((s, p) => add(s, p, 1 / q.length), [0, 0, 0] as V3);
    const rev = dot(n, sub(mid, inside)) < 0;
    if (rev) n = [-n[0], -n[1], -n[2]];
    const ids = q.map((p) => this.vert(g, p, n, c));
    for (let i = 1; i < q.length - 1; i++) if (rev) this.tri(g, ids[0]!, ids[i + 1]!, ids[i]!); else this.tri(g, ids[0]!, ids[i]!, ids[i + 1]!);
  }
}
