import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';

interface Gap { at: V3; r: V3; from: number; lasts: number; }
export const GAPS: readonly Gap[] = [
  { at: [0.06, 1.42, -0.56], r: [0.6, 0.42, 0.58], from: 1.5, lasts: 13 }, { at: [0.47, 1.02, -0.66], r: [0.3, 0.33, 0.4], from: 4, lasts: 15 }, { at: [-0.47, 0.96, -0.5], r: [0.3, 0.4, 0.52], from: 5, lasts: 17 },
  { at: [0.46, 1.13, 0.66], r: [0.3, 0.4, 0.33], from: 8, lasts: 16 }, { at: [-0.47, 1.2, 0.78], r: [0.3, 0.29, 0.38], from: 11, lasts: 16 }, { at: [0, 0.98, -1.27], r: [0.46, 0.3, 0.3], from: 2, lasts: 11 },
  { at: [-0.42, 0.66, -1.06], r: [0.3, 0.17, 0.27], from: 13, lasts: 14 }, { at: [0.48, 1.36, -0.02], r: [0.3, 0.16, 0.24], from: 9, lasts: 14 }, { at: [0.26, 1.56, 0.36], r: [0.32, 0.2, 0.36], from: 10, lasts: 14 },
];
export const HOT_S = 38, COLD_S = 240;
export const NEVER = 1e4;
const ragged = (x: number, y: number, z: number) => 0.13 * Math.sin(x * 9.1 + y * 13.7 + 1.3) * Math.sin(z * 11.3 - y * 5.1) + 0.1 * Math.sin(y * 31 + z * 23) * Math.sin(z * 37 - x * 19 + 2) + 0.05 * Math.sin(y * 71 - z * 53) * Math.sin(z * 83 + y * 29);
/** Seconds after the death at which the skin at this point is gone, or `NEVER`. The shader has the same sum. */
export function gone(x: number, y: number, z: number): number {
  const w = ragged(x, y, z);
  let t = NEVER;
  for (const g of GAPS) { const d = Math.hypot((x - g.at[0]) / g.r[0], (y - g.at[1]) / g.r[1], (z - g.at[2]) / g.r[2]) + w; if (d < 1) t = Math.min(t, g.from + g.lasts * Math.max(0, d)); }
  return t;
}
const n = (v: number) => v.toFixed(4), v3 = (v: V3) => `vec3(${v.map(n).join()})`;
export const CHAR_GLSL = /* glsl */ `
const vec3 GA[${GAPS.length}]=vec3[${GAPS.length}](${GAPS.map((g) => v3(g.at)).join()}); const vec3 GR[${GAPS.length}]=vec3[${GAPS.length}](${GAPS.map((g) => v3(g.r)).join()}); const vec2 GT[${GAPS.length}]=vec2[${GAPS.length}](${GAPS.map((g) => `vec2(${n(g.from)},${n(g.lasts)})`).join()});
vec2 burnThrough(vec3 p){
  float w=.13*sin(p.x*9.1+p.y*13.7+1.3)*sin(p.z*11.3-p.y*5.1)+.1*sin(p.y*31.+p.z*23.)*sin(p.z*37.-p.x*19.+2.)+.05*sin(p.y*71.-p.z*53.)*sin(p.z*83.+p.y*29.);
  vec2 o=vec2(${n(NEVER)},9.);
  for(int i=0;i<${GAPS.length};i++){float d=length((p-GA[i])/GR[i])+w; o.y=min(o.y,d); if(d<1.) o.x=min(o.x,GT[i].x+GT[i].y*max(0.,d));}
  return o;
}`;
export function charState(age: number, out: THREE.Vector4): THREE.Vector4 {
  const s = (a: number, b: number) => THREE.MathUtils.smoothstep(age, a, b);
  return out.set(age, s(0.4, 3) * (1 - 0.45 * s(HOT_S - 8, HOT_S + 14)) * (1 - s(70, 170)), s(COLD_S, COLD_S + 120), 1);
}
export function pierced(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src, p = g.getAttribute('position'), keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = [0, 1, 2].map((k) => (k === 0 ? [p.getX(i), p.getX(i + 1), p.getX(i + 2)] : k === 1 ? [p.getY(i), p.getY(i + 1), p.getY(i + 2)] : [p.getZ(i), p.getZ(i + 1), p.getZ(i + 2)]).reduce((a, b) => a + b, 0) / 3) as [number, number, number];
    if (gone(x, y, z) === NEVER) for (let k = i; k < i + 3; k++) keep.push(p.getX(k), p.getY(k), p.getZ(k));
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
}
