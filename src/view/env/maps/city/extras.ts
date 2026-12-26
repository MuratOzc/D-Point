import * as THREE from 'three';
import { COPING, Canal, QUAY, SQUARE, STATION, WORKS } from '../../../../world/maps/city/layout.ts';
import { MAIN, RAILS } from '../../../../world/maps/city/wide.ts';
import { smooth } from '../../../../world/terrain/grid.ts';
import type { GameMap } from '../../../../world/map.ts';
import { Crowd } from '../../../gpu/crowd.ts';
import { bySide } from '../../../gpu/sides.ts';
import { AIR_GLSL, airUniform } from '../../air.ts';
import { M, chimney, gableRoof } from '../../props/buildings.ts';
import { hash01 } from '../../hash.ts';
import { Kit, fitUv, fitting, mat, type Mat, type P3 } from '../../props/kit.ts';
import { makeStructMaterial } from '../../props/structMaterial.ts';
import type { Extras, ExtrasContext } from '../index.ts';

const TILE = 8;

function quay(map: GameMap, canal: Canal) {
  const kits: Kit[] = [], face = mat('stone', 2.6, 0xb7ab98), wet = mat('rock_moss', 2.4, 0x6f7462), cope = mat('stone', 1.7, 0xa39a8a), iron = M.rust, edge = map.core.half - 2, { step: STEP, front, back, top } = COPING;
  for (const s of [1, -1] as const) for (let z0 = -edge; z0 < edge; z0 += STEP * TILE) {
    const k = new Kit();
    k.occ = (_x, y) => 0.66 + 0.34 * smooth(-1.5, 3.4, y);
    for (let i = 0; i < TILE; i++) {
      const za = z0 + i * STEP, zb = Math.min(edge, za + STEP);
      if (zb <= za || !canal.walled(za, zb, s, (x, z) => map.height(x, z, 0))) continue;
      const a = canal.beside(za, s * (canal.half(za) - 0.08)), b = canal.beside(zb, s * (canal.half(zb) - 0.08)), a1 = canal.beside(za, s * (canal.half(za) + back)), b1 = canal.beside(zb, s * (canal.half(zb) + back)), a2 = canal.beside(za, s * (canal.half(za) + front)), b2 = canal.beside(zb, s * (canal.half(zb) + front));
      const quad = (p: P3, q: P3, r: P3, t: P3, m: Mat, ao = 1) => k.poly(s > 0 ? [p, q, r, t] : [q, p, t, r], m, { ao });
      const low = QUAY - 0.14;
      quad([a.x, -2, a.z], [b.x, -2, b.z], [b.x, 0.55, b.z], [a.x, 0.55, a.z], wet);
      quad([a.x, 0.55, a.z], [b.x, 0.55, b.z], [b.x, low, b.z], [a.x, low, a.z], face);
      quad([a.x, low, a.z], [b.x, low, b.z], [b2.x, low, b2.z], [a2.x, low, a2.z], cope, 0.5);
      quad([a2.x, low, a2.z], [b2.x, low, b2.z], [b2.x, top, b2.z], [a2.x, top, a2.z], cope);
      quad([a2.x, top, a2.z], [b2.x, top, b2.z], [b1.x, top - 0.03, b1.z], [a1.x, top - 0.03, a1.z], cope);
      quad([b1.x, QUAY - 0.5, b1.z], [a1.x, QUAY - 0.5, a1.z], [a1.x, top - 0.03, a1.z], [b1.x, top - 0.03, b1.z], cope, 0.8);
      for (const [on, p, q, u, v] of [[za - STEP, a1, a, a1, a2], [zb, b, b1, b2, b1]] as const) {
        if (on >= -edge && on < edge && canal.walled(on, on + STEP, s, (x, z) => map.height(x, z, 0))) continue;
        quad([p.x, -2, p.z], [q.x, -2, q.z], [q.x, low, q.z], [p.x, low, p.z], face);
        quad([u.x, low, u.z], [v.x, low, v.z], [v.x, top, v.z], [u.x, top, u.z], cope);
      }
      const n = Math.round((za + edge) / STEP), yaw = Math.atan2(-(b.z - a.z), b.x - a.x) + (s > 0 ? Math.PI : 0);
      if (n % 7 === 2) { k.push((a.x + b.x) / 2, 0, (a.z + b.z) / 2, yaw); for (const q of [-0.24, 0.24]) k.tube([[q, -0.6, 0.14], [q, QUAY + 0.2, 0.2], [q, QUAY + 0.62, -0.05], [q, QUAY + 0.3, -0.5]], 0.03, 5, iron); for (let y = -0.2; y < QUAY; y += 0.34) k.box(0, y, 0.15, 0.48, 0.035, 0.035, iron); k.pop(); }
      if (n % 5 === 0) { k.push((a.x + b.x) / 2, 0, (a.z + b.z) / 2, yaw); k.tube([[0, -1.5, 0.2], [0, 3.1, 0.2]], 0.17, 7, M.beam(0x4d4034)); k.pop(); }
    }
    if (k.tris) kits.push(k);
  }
  return kits;
}

function mound(k: Kit, x: number, z: number, r: number, h: number, seed: number) {
  const at = (i: number, q: number, y: number): P3 => { const a = (i % 7) * 0.8976 + seed, w = r * q * (0.75 + 0.45 * hash01(seed * 9 + (i % 7), q * 10)); return [x + Math.cos(a) * w * 1.35, y, z + Math.sin(a) * w]; };
  for (let i = 0; i < 7; i++) { k.poly([at(i + 1, 1, -0.6), at(i, 1, -0.6), at(i, 0.45, h * 0.75), at(i + 1, 0.45, h * 0.75)], i % 3 ? M.worn(0xa39684) : M.brick); k.poly([at(i + 1, 0.45, h * 0.75), at(i, 0.45, h * 0.75), [x, h, z]], M.worn(0x9a8d7c)); }
}
function block(kind: number, plain: boolean, fallen: number) {
  const k = new Kit(), r = (i: number) => hash01(kind * 91 + 7, i), FRONT = fallen ? [0x8f887b, 0x857c70, 0x979184, 0x7c766c, 0x8a8076, 0x858883] : [0xd8c39a, 0xc9a88a, 0xb9bba6, 0xd6cdb8, 0xb58f66, 0xa9b0ad], roofs = [M.tile, M.tileDark, M.slate];
  k.occ = (_x, y) => 1 - 0.35 * Math.exp(-Math.max(0, y) * 0.5);
  const house = (x: number, z: number, yaw: number, w: number, d: number, i: number) => {
    const h = (11 + r(i) * 8) * (1 - 0.45 * fallen * r(i + 6)), gone = r(i + 1) < 0.42 + 0.5 * fallen, m = r(i + 2) < (fallen ? 0.12 : 0.3) ? M.brick : M.worn(FRONT[Math.floor(r(i + 3) * FRONT.length)]), floors = Math.floor(h / 3.3), n = Math.max(2, Math.floor(w / 2.6));
    k.push(x, 0, z, yaw);
    const window = (q: number, y: number, side: number, shade: number) => { k.push(0, 0, 0, side > 0 ? 0 : Math.PI).poly([[q - 0.58, y, d / 2 + 0.04], [q + 0.58, y, d / 2 + 0.04], [q + 0.58, y + 1.7, d / 2 + 0.04], [q - 0.58, y + 1.7, d / 2 + 0.04]], fitting(shade), { uv: fitUv('windowBroken') }); k.pop(); };
    if (gone && plain) {
      k.box(0, h * 0.35 - 1, 0, w, h * 0.7 + 2, d, m, { skip: 'y' });
      if (fallen) for (let f = 0; f * 3.3 + 3 < h * 0.7; f++) for (let j = 0; j < n; j++) window(-w / 2 + (w / n) * (j + 0.5), f * 3.3 + 0.9, 1, 0x3a3835);
    }
    else if (gone) {
      const top = (q: number) => h * (0.62 + 0.3 * Math.sin(q * 0.5 + i) + 0.12 * Math.sin(q * 1.7 + i * 2)), ops = Array.from({ length: n * floors }, (_, j) => ({ x: (w / n) * ((j % n) + 0.5), y: Math.floor(j / n) * 3.3 + 0.9, w: 1.2, h: 1.7 })).filter((o) => o.y < 7);
      for (const [px, pz, py, l] of [[-w / 2, d / 2, 0, w], [w / 2, -d / 2, Math.PI, w]] as const) k.push(px, 0, pz, py).broken(l, 0.5, top, m, M.worn(0xb8a98f), M.brick, ops, 2.6, -2), k.pop();
      for (const s of [1, -1]) k.push((s * w) / 2, 0, (s * d) / 2, (s * Math.PI) / 2).broken(d, 0.5, (q) => h * (0.7 + 0.25 * Math.cos(q * 0.45 + i + s)), M.brick, M.worn(0xb8a98f), M.brick, [], 3, -2), k.pop();
    } else {
      k.box(0, h / 2 - 1, 0, w, h + 2, d, m, { skip: 'yY' });
      for (let f = 0; f < floors; f++) for (const s of plain ? [1] : [1, -1]) for (let j = 0; j < n; j++) window(-w / 2 + (w / n) * (j + 0.5), f * 3.3 + 0.9, s, r(i * 7 + f * 9 + j) < 0.5 ? 0x5a5a58 : 0xffffff);
      gableRoof(k, roofs[Math.floor(r(i + 4) * 3)], { L: w / 2, R: d / 2, y0: h, y1: h + 4.4, lod: 1 });
      for (const s of [1, -1]) k.push((s * w) / 2, 0, 0, (s * Math.PI) / 2).poly([[-d / 2, h, 0], [d / 2, h, 0], [0, h + 4.4, 0]], M.brick), k.pop();
      chimney(k, w * 0.25, 0, h + 2, h + 5.6, M.brick, 1.1, 0.7, 1);
    }
    k.pop();
  };
  let i = 0;
  for (const s of [1, -1]) { let x = -30; while (x < 27) { const w = Math.min(30 - x, 13 + r(i) * 8); if (r(i + 5) > 0.13 + 0.4 * fallen) house(x + w / 2, s * 16, s > 0 ? 0 : Math.PI, w - 0.2, 12, i); else if (fallen) mound(k, x + w / 2, s * (15 + 2 * r(i + 7)), w * 0.42, 1.6 + 2 * r(i + 8), i); x += w; i += 11; } if (r(i + 9) > 0.55 * fallen) house(s * 24, 0, (s * Math.PI) / 2, 19, 11, i); else mound(k, s * 24, 0, 7, 2.6, i); i += 11; }
  return k;
}
function skyline(map: GameMap, material: THREE.Material, canal: Canal, plain: boolean): Crowd | null {
  const KINDS = 5, RUINS = 8, entries: { kind: number; matrix: THREE.Matrix4 }[] = [], e0 = map.groundHalf + 26;
  for (let z = -1500; z <= 1500; z += 62) for (let x = -1540; x <= 1540; x += 80) {
    const i = x * 3.7 + z * 1.3, px = x + (hash01(i, 1) - 0.5) * 16 + 14 * Math.sin(z / 160), pz = z + (hash01(i, 2) - 0.5) * 12 + 12 * Math.sin(x / 190), e = Math.max(Math.abs(px), Math.abs(pz));
    if (e < e0 + 6 || Math.hypot(px, pz) > 1180 + 330 * hash01(i, 3) || Math.abs(canal.off(px, pz)) < canal.half(pz) + 46 || MAIN.some((w) => Math.abs(w.off(px, pz)) < 34) || Math.abs(RAILS[0].off(px, pz)) < 36 || hash01(i, 4) < 0.16) continue;
    let y = Infinity;
    for (const [u, v] of [[-26, -18], [26, -18], [-26, 18], [26, 18]] as const) y = Math.min(y, map.height(px + u, pz + v));
    if (y < map.waterLevel + 1) continue;
    const hit = 1 - smooth(60, 400, e - e0 + 150 * Math.sin(px / 83 + 1.1) * Math.cos(pz / 97 + 0.6)), ruined = hash01(i, 8) < hit, kind = ruined ? KINDS + Math.floor(hash01(i, 5) * RUINS) : Math.floor(hash01(i, 5) * KINDS);
    if (hash01(i, 9) < 0.36 * hit) continue;
    entries.push({ kind, matrix: new THREE.Matrix4().compose(new THREE.Vector3(px, y, pz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.16 * Math.sin(x / 300 + z / 260) + (hash01(i, 6) < 0.5 ? Math.PI : 0)), new THREE.Vector3(1, 0.86 + 0.34 * hash01(i, 7), 1)) });
  }
  if (!entries.length) return null;
  const shapes = Array.from({ length: KINDS + RUINS }, (_, i) => block(i, plain, i < KINDS ? 0 : i % 2 ? 1 : 0.6).geometry());
  let verts = 0, indices = 0;
  for (const g of shapes) { verts += g.getAttribute('position').count; indices += g.index!.count; }
  const crowd = new Crowd(entries.length, verts, indices, material);
  const ids = shapes.map((g) => {
    const index = g.index!.array as Uint16Array | Uint32Array, sides = bySide(index, g.getAttribute('position').array, 0, index.length), id = crowd.addGeometry(g);
    crowd.split(id, sides);
    g.dispose();
    return id;
  });
  for (const e of entries) crowd.setMatrixAt(crowd.addInstance(ids[e.kind]), e.matrix);
  crowd.receiveShadow = true;
  crowd.castShadow = false;
  crowd.renderOrder = 0.5;
  return crowd.seal();
}

const PUFFS = 34;
const FIRES: readonly (readonly [number, number, number, number])[] = [
  [SQUARE.x + 118, SQUARE.z - 190, 1, 1], [SQUARE.x - 92, SQUARE.z + 175, 0.8, 0.8], [WORKS.x + 25, WORKS.z - 78, 1.3, 0.9], [STATION.x + 90, STATION.z + 170, 1.1, 1], [-300, -360, 0.9, 0.7], [250, 410, 0.9, 0.8],
  [-900, -520, 2.2, 0.9], [820, -760, 2.4, 1], [-820, 700, 2, 0.8], [980, 420, 2.3, 0.9], [120, -1150, 2.6, 0.8], [-260, 1180, 2.4, 0.9],
];
function heap(map: GameMap, x: number, z: number): [number, number, number] {
  const tall = map.props.filter((p) => Math.hypot(p.x - x, p.z - z) < 40 && 2 * p.half[1] * p.scale > 0.4);
  let best: [number, number, number] = [x, map.height(x, z), z], top = -Infinity;
  for (let i = 0; i < 400; i++) {
    const a = i * 2.39996, q = 30 * Math.sqrt(i / 400), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, y = map.height(px, pz), s = y - q * 0.02;
    if (s > top && !tall.some((p) => Math.hypot(p.x - px, p.z - pz) < Math.max(p.half[0], p.half[2]) * p.scale + 0.8)) { top = s; best = [px, y, pz]; }
  }
  return best;
}
function smoke(map: GameMap): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), n = FIRES.length * PUFFS, foot = new Float32Array(n * 4), look = new Float32Array(n * 2);
  FIRES.forEach(([fx, fz, w, dark], f) => { const [x, y, z] = w < 1.5 ? heap(map, fx, fz) : [fx, map.height(fx, fz) + 7, fz]; for (let i = 0; i < PUFFS; i++) { foot.set([x, y, z, w], (f * PUFFS + i) * 4); look.set([i / PUFFS + f * 0.137, dark], (f * PUFFS + i) * 2); } });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aFoot', new THREE.InstancedBufferAttribute(foot, 4));
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 2));
  g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    name: 'citysmoke', transparent: true, depthWrite: false, uniforms: { uAtmo: airUniform },
    vertexShader: /* glsl */`${AIR_GLSL}
attribute vec4 aFoot; attribute vec2 aLook; varying vec2 vQ; varying vec3 vRel; varying vec4 vS; varying float vY;
void main() {
  float life = 46.0 * sqrt( aFoot.w ), a = fract( airTime / life + aLook.x ), rise = pow( a, 1.2 ), seed = fract( aLook.x * 7.31 + aFoot.x * 0.013 ) * 6.283;
  vec3 c = aFoot.xyz + vec3( 0.0, rise * 118.0 * aFoot.w, 0.0 );
  c.xz += airWind * life * ( 0.12 * a + 0.42 * a * a ) + vec2( cos( seed * 3.0 ), sin( seed * 5.0 ) ) * 5.0 * a * aFoot.w;
  float r = aFoot.w * ( mix( 1.1, 4.5, step( 1.5, aFoot.w ) ) + 25.0 * pow( a, 0.95 ) ), t = seed + a * 1.4;
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec2 q = mat2( cos( t ), sin( t ), -sin( t ), cos( t ) ) * position.xy;
  vec3 w = c + ( right * q.x + up * q.y ) * r;
  vQ = position.xy; vRel = w - cameraPosition; vY = cameraPosition.y;
  vS = vec4( a, seed, aLook.y, smoothstep( 0.0, 0.015, a ) * ( 1.0 - smoothstep( 0.45, 1.0, a ) ) * smoothstep( 1.0, mix( 9.0, 40.0, step( 1.5, aFoot.w ) ), length( c - cameraPosition ) - r * 0.6 ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`,
    fragmentShader: /* glsl */`${AIR_GLSL}
varying vec2 vQ; varying vec3 vRel; varying vec4 vS; varying float vY;
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn2( vec2 p ) { vec2 i = floor( p ), f = p - i; f *= f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  vec2 p = vQ * 2.1 + vS.y * 17.0;
  float n = vn2( p ) * 0.52 + vn2( p * 2.3 - vS.x * 2.0 ) * 0.3 + vn2( p * 5.1 + vS.x * 3.0 ) * 0.18, d = length( vQ ) + ( n - 0.5 ) * 0.75;
  float a = smoothstep( 0.95, 0.25, d ) * vS.w * mix( 0.72, 0.22, sqrt( vS.x ) ) * vS.z;
  if ( a < 0.004 ) discard;
  float lit = clamp( 0.5 + 0.5 * dot( normalize( vec3( vQ, 0.55 ) ), normalize( ( viewMatrix * vec4( airSunDir, 0.0 ) ).xyz ) ) + ( n - 0.5 ) * 0.9, 0.0, 1.0 );
  vec3 soot = mix( vec3( 0.045, 0.041, 0.038 ), vec3( 0.17, 0.165, 0.16 ), vS.x * 0.8 + 0.2 * n );
  vec3 col = soot * ( airSky * 0.9 + airSun * lit * 0.55 );
  gl_FragColor = vec4( hdFog( col, vRel, vY ), a );
}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

export function extras({ map, quality }: ExtrasContext): Extras {
  const object = new THREE.Group(), canal = new Canal(), stone = makeStructMaterial(), town = makeStructMaterial(), parts: THREE.Mesh[] = [];
  object.name = 'city';
  const quayGeos = quay(map, canal).map((k) => k.geometry());
  if (quayGeos.length) {
    let verts = 0, indices = 0;
    for (const g of quayGeos) { verts += g.getAttribute('position').count; indices += g.index!.count; }
    const qCrowd = new Crowd(quayGeos.length, verts, indices, stone), idMat = new THREE.Matrix4();
    for (const g of quayGeos) { const gid = qCrowd.addGeometry(g); g.dispose(); qCrowd.setMatrixAt(qCrowd.addInstance(gid), idMat); }
    qCrowd.receiveShadow = true;
    qCrowd.castShadow = false;
    parts.push(qCrowd.seal());
  }
  const sky = skyline(map, town, canal, quality.tier === 'low');
  if (sky) parts.push(sky);
  const puff = smoke(map);
  parts.push(puff);
  object.add(...parts);
  return { object, dispose: () => { for (const m of parts) { if (m instanceof Crowd) m.dispose(); else m.geometry.dispose(); } stone.dispose(); town.dispose(); (puff.material as THREE.Material).dispose(); } };
}
