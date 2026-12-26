import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

export type Form = 'block' | 'stone' | 'slab' | 'tongue';
export const FORMS: readonly Form[] = ['block', 'stone', 'slab', 'tongue'];
export const COURSES = 7;

const marked = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => readonly [number, number]) => {
  const p = g.getAttribute('position'), a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) a.set(f(p.getX(i), p.getY(i), p.getZ(i)), i * 2);
  g.setAttribute('aForm', new THREE.BufferAttribute(a, 2));
  return g;
};
function stone() {
  const pts: THREE.Vector3[] = [], n = 24;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + 0.5 * Math.sin(i * 7.3), r = Math.sqrt(1 - y * y), v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), k = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
    pts.push(v.multiplyScalar((0.45 + 0.55 / k) * (0.82 + 0.18 * Math.sin(i * 12.9))).clampScalar(-1, 1));
  }
  const g = new ConvexGeometry(pts);
  return marked(g, () => [1, 0]);
}
function slab(): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], form: number[] = [], idx: number[] = [];
  for (let c = 0; c < COURSES; c++) {
    const y0 = (2 * c) / COURSES - 1, y1 = (2 * (c + 1)) / COURSES - 1, put = (q: readonly (readonly [number, number, number])[], n: readonly [number, number, number]) => {
      const o = pos.length / 3;
      for (const [x, y, z] of q) { pos.push(x, y, z); nrm.push(...n); form.push(2 + c, Math.max(Math.abs(x), Math.abs(y) ** 3)); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    for (const [a, b] of [[-1, 0], [0, 1]] as const) {
      put([[a, y0, 1], [b, y0, 1], [b, y1, 1], [a, y1, 1]], [0, 0, 1]);
      put([[b, y0, -1], [a, y0, -1], [a, y1, -1], [b, y1, -1]], [0, 0, -1]);
      put([[a, y1, 1], [b, y1, 1], [b, y1, -1], [a, y1, -1]], [0, 1, 0]);
      put([[a, y0, -1], [b, y0, -1], [b, y0, 1], [a, y0, 1]], [0, -1, 0]);
    }
    put([[1, y0, 1], [1, y0, -1], [1, y1, -1], [1, y1, 1]], [1, 0, 0]);
    put([[-1, y0, -1], [-1, y0, 1], [-1, y1, 1], [-1, y1, -1]], [-1, 0, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aForm', new THREE.Float32BufferAttribute(form, 2));
  g.setIndex(idx);
  return g;
}
function tongue(): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [], N = 5;
  for (const side of [1, -1]) {
    const o = pos.length / 3;
    for (let i = 0; i <= N; i++) { const s = i / N, w = 1 - 0.9 * s ** 1.6; for (const x of [-1, 0, 1]) { pos.push(x * w, 2 * s - 1, s * s); nrm.push(0, -s * side, side); } }
    for (let i = 0; i < N; i++) for (const c of [0, 1]) { const a = o + i * 3 + c, q = [a, a + 1, a + 4, a, a + 4, a + 3]; idx.push(...(side > 0 ? q : q.reverse())); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setIndex(idx);
  return marked(g, (_, y) => [20, (y + 1) / 2]);
}
const MAKE: Record<Form, () => THREE.BufferGeometry> = { block: () => marked(new THREE.BoxGeometry(2, 2, 2), () => [0, 0]), stone, slab, tongue };
export const formOf = (f: Form): THREE.BufferGeometry => MAKE[f]();

export const FORM_GLSL = /* glsl */`
attribute vec4 aLook, aHue;
attribute vec2 aForm;
float ch( float n ) { return fract( sin( n * 91.17 + aLook.z * 47.3 ) * 43758.5453 ); }
vec3 crooked( vec3 p ) {
  if ( aForm.x < 0.5 ) {
    float corner = dot( step( 0.0, p ), vec3( 1.0, 2.0, 4.0 ) ), k = aLook.w < - 0.5 ? 0.06 : 0.16;
    return p * ( 1.0 - k * vec3( ch( corner + 1.0 ), ch( corner + 11.0 ), ch( corner + 23.0 ) ) );
  }
  if ( aForm.x < 1.5 ) return p;
  if ( aForm.x > 19.5 ) return p + aForm.y * vec3( 0.7 * ch( 1.0 ) - 0.35 + 0.5 * p.x * ( ch( p.x + aForm.y * 7.0 ) - 0.5 ), 0.0, 0.0 );
  float row = aForm.x - 2.0, v = row / ${(COURSES - 1).toFixed(1)}, side = sign( p.x ), rim = abs( v * 2.0 - 1.0 );
  float lost = 0.5 * mix( ch( 41.0 + side ), ch( 47.0 + side ), v ) + 0.09 * floor( 3.0 * ch( row * 3.1 + side * 17.0 + 5.0 ) ) + 0.3 * step( 0.99, rim ) * ch( row + side * 3.0 + 29.0 );
  p.x *= 1.0 - lost * abs( side );
  if ( p.z < 0.0 ) p.z += 0.8 * ch( 71.0 ) * ch( floor( row * 0.5 ) * 1.7 + side * 5.0 + 61.0 );
  return p;
}
`;
