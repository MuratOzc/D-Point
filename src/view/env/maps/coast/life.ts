import * as THREE from 'three';
import { BREAKWATER, MOLE_HALF, SOUTH_MOLE } from '../../../../world/maps/coast/layout.ts';
import type { GameMap } from '../../../../world/map.ts';
import { AIR_GLSL, airUniform } from '../../air.ts';
import { M } from '../../props/buildings.ts';
import { Kit, mat, type P3 } from '../../props/kit.ts';
import { makeStructMaterial } from '../../props/structMaterial.ts';
import { swellAt, type WaterLook } from '../../terrain/water.ts';
import type { Extras, ExtrasContext } from '../index.ts';

type Sea = Pick<WaterLook, 'swell' | 'storm' | 'swellDir'>;
const NOISE = /* glsl */ `
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = p - i; f *= f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
`;
function sheet(name: string, corners: readonly number[], index: readonly number[], data: Float32Array[], vertexShader: string, fragmentShader: string) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  g.setIndex([...index]);
  data.forEach((a, i) => g.setAttribute(`a${i}`, new THREE.InstancedBufferAttribute(a, 4)));
  g.instanceCount = data[0].length / 4;
  const attributes = data.map((_, i) => `attribute vec4 a${i};`).join(' '), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uAtmo: airUniform }, vertexShader: `${AIR_GLSL}${NOISE}${attributes}${vertexShader}`, fragmentShader: `${AIR_GLSL}${NOISE}${fragmentShader}` }));
  m.frustumCulled = false;
  m.renderOrder = 3;
  return m;
}

function brunt(map: GameMap): P3[] {
  const out: P3[] = [];
  const mole = (pts: readonly { x: number; z: number }[], side: number, half: number) => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z), nx = ((b.z - a.z) / l) * side, nz = (-(b.x - a.x) / l) * side;
      for (let t = 4; t < l; t += 9) out.push([a.x + ((b.x - a.x) * t) / l + nx * (half + 6), a.z + ((b.z - a.z) * t) / l + nz * (half + 6), Math.atan2(nx, nz)]);
    }
  };
  mole(BREAKWATER, -1, MOLE_HALF);
  mole(SOUTH_MOLE, 1, MOLE_HALF - 1.5);
  for (const [from, to] of [[-1240, -640], [770, 1240]] as const) for (let z = from; z < to; z += 10) {
    let x = -1500;
    while (x < -700 && map.height(x, z) < 0.2) x += 2;
    if (map.height(x + 9, z) > 3.4) out.push([x - 1, z, -Math.PI / 2]);
  }
  return out;
}
const PUFFS = 13;
function spray(map: GameMap) {
  const at = brunt(map), foot = new Float32Array(at.length * PUFFS * 4), look = new Float32Array(at.length * PUFFS * 4);
  at.forEach(([x, z, out], i) => {
    for (let k = 0; k < PUFFS; k++) {
      const o = (i * PUFFS + k) * 4, side = ((k * 0.618 + i * 0.37) % 1) - 0.5;
      foot.set([x + Math.cos(out) * side * 9, z - Math.sin(out) * side * 9, out, (0.25 * Math.sin(i * 0.9) + i * 0.043 + 1) % 1], o);
      look.set([(i * 0.754 + k * 0.569) % 1, (i * 0.137 + k * 0.281) % 1, k / PUFFS, 0], o);
    }
  });
  return sheet('spray', [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3], [foot, look], /* glsl */ `
varying vec2 vQ; varying vec3 vRel; varying vec3 vS; varying float vY;
void main() {
  float gale = smoothstep( 5.0, 14.0, length( airWind ) ), beat = airTime / 8.5 + a0.w, n = floor( beat ), hit = h2( vec2( n, a0.x ) );
  float t = fract( beat ) * 8.5 - a1.z * 0.5, up = mix( 1.6, 11.5, gale ) * ( 0.45 + 0.75 * a1.x ) * ( 0.35 + 0.9 * hit ), life = up / 4.9 + 0.4;
  vec2 out_ = vec2( sin( a0.z ), cos( a0.z ) );
  vec3 c = vec3( a0.x, 0.1 + up * t - 4.9 * t * t, a0.y );
  c.xz += out_ * ( 1.6 + ( a1.y - 0.6 ) * 2.2 * t ) + airWind * 0.09 * t * t;
  float r = mix( 0.6, 2.2, gale ) * ( 0.4 + 2.0 * t / life ) * ( 0.7 + 0.6 * a1.y ), turn = a1.x * 6.283 + t;
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), top = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec2 q = mat2( cos( turn ), sin( turn ), -sin( turn ), cos( turn ) ) * position.xy;
  float on = step( 0.0, t ) * step( t, life );
  c.xz += out_ * r;
  vec3 w = c + ( right * q.x + top * q.y ) * r * on;
  vQ = position.xy; vRel = w - cameraPosition; vY = cameraPosition.y;
  vS = vec3( a1.x * 40.0 + n, on * smoothstep( 0.0, 0.12, t ) * ( 1.0 - smoothstep( 0.45, 1.0, t / life ) ) * mix( 0.3, 0.42, gale ) * smoothstep( 1.0, 6.0, length( c - cameraPosition ) ), t / life );
  gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`, /* glsl */ `
varying vec2 vQ; varying vec3 vRel; varying vec3 vS; varying float vY;
void main() {
  vec2 p = vQ * 2.6 + vS.x;
  float n = vn( p ) * 0.45 + vn( p * 2.7 ) * 0.33 + vn( p * 7.0 ) * 0.22, l = length( vQ ), a = smoothstep( 1.1, 0.0, l + ( n - 0.5 ) * 1.2 ) * smoothstep( 1.0, 0.5, l ) * vS.y * mix( 1.0, smoothstep( 0.3, 0.7, vn( p * 19.0 ) ), 0.25 + 0.4 * vS.z );
  if ( a < 0.01 ) discard;
  float lit = 0.35 + 0.65 * clamp( 0.5 + 0.5 * dot( normalize( vec3( vQ, 0.6 ) ), normalize( ( viewMatrix * vec4( airSunDir, 0.0 ) ).xyz ) ), 0.0, 1.0 );
  gl_FragColor = vec4( hdFog( vec3( 0.78, 0.80, 0.80 ) * ( airSky * 0.85 + airSun * lit * 0.32 ), vRel, vY ), a );
}`);
}

const FLOCKS: readonly (readonly [number, number, number, number, number])[] = [
  [-850, 40, 60, 16, 16], [-905, 210, 28, 9, 9], [-1010, 455, 40, 18, 10], [-1230, -905, 50, 42, 12], [-1010, 790, 55, 30, 10], [-900, 560, 70, 14, 9], [-560, 0, 80, 34, 8], [-1090, 34, 34, 12, 8],
];
function gulls() {
  const at: number[] = [], how: number[] = [];
  let i = 0;
  for (const [x, z, wide, high, n] of FLOCKS) for (let k = 0; k < n; k++, i++) { at.push(x + wide * 0.5 * Math.sin(i * 4.1), high * (0.7 + 0.9 * ((i * 0.618) % 1)), z + wide * 0.5 * Math.cos(i * 2.7), (i * 0.7548) % 1); how.push(9 + wide * ((i * 0.569) % 1), i % 3 ? 1 : -1, 0, 0); }
  return sheet('gulls', [0, 0, 0.30, 0, 0, -0.34, 0.42, 1, 0.16, 0.40, 1, -0.10, 1, 0.45, -0.2, -0.42, 1, 0.16, -0.40, 1, -0.10, -1, 0.45, -0.2, 0.09, 0, -0.5, -0.09, 0, -0.5], [0, 1, 3, 0, 3, 2, 2, 3, 4, 0, 5, 6, 0, 6, 1, 5, 7, 6, 1, 9, 8], [new Float32Array(at), new Float32Array(how)], /* glsl */ `
varying vec3 vRel; varying vec2 vB; varying float vY;
void main() {
  float w = a1.y * 7.0 / a1.x, a = airTime * w + a0.w * 6.283, flap = sin( airTime * 9.0 + a0.w * 30.0 ) * smoothstep( -0.2, 0.4, sin( airTime * 0.43 + a0.w * 20.0 ) );
  vec3 c = a0.xyz + vec3( cos( a ) * a1.x * 1.3, 3.0 * sin( airTime * 0.23 + a0.w * 9.0 ), sin( a ) * a1.x ), f = normalize( vec3( - sin( a ) * 1.3, 0.0, cos( a ) ) ) * a1.y, s = normalize( cross( vec3( 0.0, 1.0, 0.0 ), f ) + vec3( 0.0, 0.35 * a1.y, 0.0 ) );
  vec3 p = c + 0.72 * ( s * position.x + f * position.z + vec3( 0.0, position.y * ( 0.12 + 0.36 * flap ), 0.0 ) );
  vRel = p - cameraPosition; vY = cameraPosition.y; vB = position.xz;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`, /* glsl */ `
varying vec3 vRel; varying vec2 vB; varying float vY;
void main() {
  vec3 c = mix( vec3( 0.62, 0.63, 0.64 ), vec3( 0.05 ), smoothstep( 0.82, 0.95, abs( vB.x ) ) );
  gl_FragColor = vec4( hdFog( c * ( airSky + airSun * 0.35 ), vRel, vY ), smoothstep( 900.0, 400.0, length( vRel ) ) * ( 1.0 - 0.8 * airRain ) );
}`);
}

function sailer(hull: number, sail: number) {
  const k = new Kit(), body = mat('planks', 1.6, hull), band = mat('planks', 1.6, 0xe8e2d2), deck = M.planks(0x9c8566), wood = M.beam(0x9a7a52), cloth = mat('plaster', 2.4, sail), L = 5.2;
  k.occ = () => 1;
  const rib = (t: number, v: number, s: number): P3 => { const w = Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.92)) ** 0.7; return [(t * 2 - 1) * L * (0.9 + 0.1 * v), -0.5 + v * (1.15 + 0.5 * (t * 2 - 1) ** 2), s * 1.35 * w * (0.35 + 0.65 * Math.sqrt(v))]; };
  for (const s of [1, -1]) { k.sheet(16, 4, (u, v) => rib(u, v * 0.8, s), body, { size: [L * 2, 1.2], flip: s < 0 }); k.sheet(16, 1, (u, v) => rib(u, 0.8 + v * 0.2, s), band, { size: [L * 2, 0.3], flip: s < 0 }); }
  for (let i = 0; i < 12; i++) { const a = rib(i / 12, 0.72, 1), b = rib((i + 1) / 12, 0.72, 1); k.poly([a, b, [b[0], b[1], -b[2]], [a[0], a[1], -a[2]]], deck, { ao: 0.8 }); }
  k.tube([[0.8, 0.3, 0], [0.9, 5.4, 0]], [0.1, 0.07], 7, wood);
  k.tube([[3.9, 1.5, 0.2], [-3.4, 8.2, 0.2]], [0.07, 0.04], 6, wood);
  for (const e of [0, 0.02]) k.sheet(8, 8, (u, v) => { const top: P3 = [3.8 - 7.1 * u, 1.55 + 6.5 * u, 0.2], foot: P3 = [3.8 - 7.6 * u, 1.45 + 0.4 * u, 0.2]; return [top[0] + (foot[0] - top[0]) * v, top[1] + (foot[1] - top[1]) * v, 0.24 + e + 0.95 * Math.sin(Math.PI * v) * u]; }, cloth, { size: [7, 6], flip: e > 0 });
  k.box(-2.6, 0.75, 0, 1.3, 0.7, 1.2, mat('planks', 1.4, 0xd8d0bc));
  return k;
}
function freighter() {
  const k = new Kit(), hull = mat('rust', 5, 0x33383b), red = mat('rust', 5, 0x7d2f25), wall = mat('plaster', 5, 0xf1eee4), buff = mat('concrete', 6, 0xc7a55a), black = mat('concrete', 6, 0x23241f);
  const rail = (t: number) => 10 + 1.7 * t ** 4, wide = (t: number, v: number) => 8 * (1 - t ** 6) * (0.6 + 0.4 * Math.min(1, t * 5)) * Math.min(1, 0.8 + v), at = (t: number, v: number, s: number): P3 => [-54 + (104 + 4 * v) * t, rail(t) * v, s * wide(t, v)];
  k.occ = () => 1;
  for (const [a, b, m] of [[0, 0.36, red], [0.36, 1, hull]] as const) {
    for (const s of [1, -1]) k.sheet(10, 1, (u, v) => at(u, a + (b - a) * v, s), m, { size: [108, 5], flip: s < 0 });
    k.poly([at(0, a, -1), at(0, a, 1), at(0, b, 1), at(0, b, -1)], m);
  }
  k.sheet(10, 1, (u, v) => [-54 + 108 * u, rail(u) - 1, (1 - 2 * v) * wide(u, 1)], mat('planks', 1.8, 0x8d7a62), { size: [108, 16] });
  for (const [x, y, sx, sy, sz] of [[-4, 11.1, 16, 4, 13.2], [-3.5, 14.4, 12, 2.8, 9.6], [-1, 17, 6.8, 2.6, 14]] as const) k.box(x, y, 0, sx, sy, sz, wall);
  k.tube([[-7.8, 15, 0], [-8.3, 21.4, 0]], 1.5, 6, black);
  for (const x of [-40, -23, 14, 30]) k.box(x, 9.7, 0, 9.5, 1.4, 7.6, buff);
  for (const [x, high] of [[-31.5, 15], [22, 16], [38, 13]] as const) {
    k.tube([[x, 9, 0], [x, 9 + high, 0]], [0.36, 0.18], 4, buff);
    for (const e of [8.5, -8.5]) k.tube([[x, 10.5, 0], [x + e, 9 + high * 0.55, 0]], [0.2, 0.12], 3, buff);
  }
  return k;
}
const SAILERS = [[-1650, 120, 210, 1.7, 0x2f6b8f, 0xd9c7a2], [-1560, 480, 150, -1.4, 0x8a3a2c, 0xc98a55], [-1980, -340, 320, 1.9, 0x3f6a58, 0xe6dcc4], [-1420, -420, 120, 1.3, 0xb89a4a, 0xcfae7c], [-2500, 700, 380, 2, 0x5b4a3c, 0xdccdb0]] as const;
const CONVOY = [[-4300, -900, 1.75, 1.25], [-4700, -250, 1.68, 1], [-5200, 500, 1.72, 1.3], [-4500, 1350, 1.7, 0.95]] as const;

export const life = (sea: Sea) => ({ map }: ExtrasContext): Extras => {
  const object = new THREE.Group(), struct = makeStructMaterial(), solid: THREE.Mesh[] = [], sheets = [spray(map), gulls()];
  object.name = 'coast';
  const boats = SAILERS.map(([x, z, r, v, hull, sail], i) => { const m = new THREE.Mesh(sailer(hull, sail).geometry(), struct); m.rotation.order = 'YXZ'; solid.push(m); return { m, x, z, r, v, a: i * 1.9 }; });
  const cargo = freighter().geometry();
  for (const [x, z, yaw, k] of CONVOY) {
    const m = new THREE.Mesh(cargo, struct);
    m.position.set(x, -3.6 * k, z); m.rotation.y = yaw; m.scale.setScalar(k);
    solid.push(m);
  }
  object.add(...solid, ...sheets);
  let time = 0;
  return {
    object,
    update: (_camera, dt) => {
      time = (time + dt) % 1000;
      for (const b of boats) {
        b.a += (b.v / b.r) * dt;
        const s = Math.sign(b.v), x = b.x + Math.cos(b.a) * b.r, z = b.z + Math.sin(b.a) * b.r, tx = -Math.sin(b.a) * s, tz = Math.cos(b.a) * s, y = (e: number, o: number) => swellAt(sea, x + tx * e - tz * o, z + tz * e + tx * o, time), fore = y(4, 0), aft = y(-4, 0);
        b.m.position.set(x, map.waterLevel + (fore + aft) / 2, z);
        b.m.rotation.set((y(0, 1.5) - y(0, -1.5)) / 5 + 0.1, Math.atan2(-tz, tx), (fore - aft) / 9);
      }
    },
    dispose: () => { for (const m of [...solid, ...sheets]) m.geometry.dispose(); struct.dispose(); for (const m of sheets) m.material.dispose(); },
  };
};
