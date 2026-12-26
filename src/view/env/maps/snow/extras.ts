import * as THREE from 'three';
import { registerDynamicShadow, unregisterDynamicShadow } from '../../sky/csm.ts';
import type { MapProp } from '../../../../world/types.ts';
import { ROPE } from '../../../../world/maps/snow/dress.ts';
import type { GameMap } from '../../../../world/map.ts';
import type { Building } from '../../../../world/structures/index.ts';
import { AIR_GLSL, airUniform } from '../../air.ts';
import { M } from '../../props/buildings.ts';
import { hash01 } from '../../plants/forest.ts';
import { ropePoints } from '../../props/highland.ts';
import { Kit, mat, type P3 } from '../../props/kit.ts';
import { makeStructMaterial } from '../../props/structMaterial.ts';
import type { Extras, ExtrasContext } from '../index.ts';
import { Drifts } from './drifts.ts';
import { Icicles } from './icicles.ts';

const DUSK = 'max( 1.0 - smoothstep( 0.03, 0.21, airSunDir.y ), airSnow * 0.8 )';
const spin = (b: Building, u: number, v: number): [number, number] => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw); return [b.x + u * c + v * s, b.z - u * s + v * c]; };
const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
class Sprites {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly by = new Map<number, number[]>();
  constructor(rows: readonly (readonly number[])[], owner: readonly number[], material: THREE.ShaderMaterial, order: number) {
    const g = quad(), data = new Float32Array(rows.length * 8);
    rows.forEach((r, i) => { data.set(r, i * 8); const l = this.by.get(owner[i]); if (l) l.push(i); else this.by.set(owner[i], [i]); });
    this.buf = new THREE.InstancedInterleavedBuffer(data, 8, 1) as THREE.InstancedInterleavedBuffer;
    g.setAttribute('aA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0));
    g.setAttribute('aB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    g.instanceCount = rows.length;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  out(id: number) {
    for (const i of this.by.get(id) ?? []) (this.buf.array as Float32Array)[i * 8 + 7] = 0;
    if (this.by.delete(id)) this.buf.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

function pools(map: GameMap): Sprites {
  const rows: number[][] = [], owner: number[] = [], add = (id: number, x: number, z: number, nx: number, nz: number, size: number, k: number) => {
    const h = map.height(x, z), e = 1;
    if (Math.abs(map.height(x + nx * size, z + nz * size) - h) > size * 0.6) return;
    rows.push([x, h, z, (map.height(x + e, z) - map.height(x - e, z)) / (2 * e), (map.height(x, z + e) - map.height(x, z - e)) / (2 * e), Math.atan2(nx, nz), size, k]);
    owner.push(id);
  };
  for (const b of map.buildings ?? []) {
    const { walls, cells, style, seed } = b.shape;
    if (!style.lit) continue;
    const tone = (b.index * 0.6180339 + seed * 0.137) % 97;
    cells.forEach((cell, c) => {
      const f = cell.form;
      if (f.t !== 'panel' && f.t !== 'pane') return;
      const w = walls[f.wall], v = (c + tone * 13) * 0.377;
      if (w.inner || v - Math.floor(v) > style.lit) return;
      for (const o of f.t === 'panel' ? f.holes : [f.opening]) {
        const q = w.openings[o];
        if (q.storey > 0 || q.kind === 'gate' || q.kind === 'door' || q.kind === 'double' || q.y0 > 2.6) continue;
        const s = (q.s0 + q.s1) / 2, [x, z] = spin(b, w.o[0] + w.u[0] * s + w.n[0] * 1.9, w.o[1] + w.u[1] * s + w.n[1] * 1.9), [ox, oz] = spin(b, w.n[0], w.n[1]);
        add(b.first + c, x, z, ox - b.x, oz - b.z, 2.3, 0.5);
      }
    });
  }
  for (const p of map.props) if (p.kind === 'lamp') add(p.id, p.x, p.z, 0, 1, 7.5, 1);
  return new Sprites(rows, owner, new THREE.ShaderMaterial({
    name: 'snowpools', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -30, uniforms: { uAtmo: airUniform },
    vertexShader: /* glsl */`${AIR_GLSL}
attribute vec4 aA, aB; varying vec2 vQ; varying float vK; varying vec3 vRel; varying float vY;
void main() {
  vK = aB.w * ${DUSK};
  float c = cos( aB.y ), s = sin( aB.y );
  vec2 d = vec2( position.x * c + position.y * s, position.y * c - position.x * s ) * aB.z;
  vec3 w = aA.xyz + vec3( d.x, dot( d, vec2( aA.w, aB.x ) ) + 0.05, d.y );
  vQ = position.xy; vRel = w - cameraPosition; vY = cameraPosition.y;
  if ( vK < 0.01 || dot( vRel, vRel ) > 640000.0 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`,
    fragmentShader: /* glsl */`${AIR_GLSL}
varying vec2 vQ; varying float vK; varying vec3 vRel; varying float vY;
void main() {
  float d = length( vQ ), a = sqrt( max( 0.0, 1.0 - d ) ) * ( 1.0 - d );
  gl_FragColor = vec4( vec3( 0.42, 0.20, 0.066 ) * a * vK * exp( - hdDepth( vRel, vY ) ), 1.0 );
}`,
  }), 1);
}

function halos(map: GameMap) {
  const lamps = map.props.filter((p) => p.kind === 'lamp');
  return new Sprites(lamps.map((p) => { const out = p.variant === 1 ? 1 : 0; return [p.x + Math.cos(p.yaw) * out, p.y + p.half[1] * 2 - (out ? 0.2 : 0.44), p.z - Math.sin(p.yaw) * out, 0, 0, 0, 1.5, 1]; }), lamps.map((p) => p.id), new THREE.ShaderMaterial({
    name: 'snowhalos', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uAtmo: airUniform },
    vertexShader: /* glsl */`${AIR_GLSL}
attribute vec4 aA, aB; varying vec2 vQ; varying float vK; varying vec3 vRel; varying float vY;
void main() {
  vK = aB.w * ${DUSK};
  vec3 c = aA.xyz - cameraPosition;
  float far = length( c );
  vQ = position.xy; vRel = c; vY = cameraPosition.y;
  vec4 v = viewMatrix * vec4( aA.xyz, 1.0 );
  v.xy += position.xy * max( aB.z * ( 1.0 + airSnow ), far * 0.004 );
  v.z += 0.4;
  gl_Position = vK < 0.01 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * v;
}`,
    fragmentShader: /* glsl */`${AIR_GLSL}
varying vec2 vQ; varying float vK; varying vec3 vRel; varying float vY;
void main() {
  float d = length( vQ );
  if ( d > 1.0 ) discard;
  float core = 1.0 - smoothstep( 0.06, 0.13, d ), glow = pow( 1.0 - d, 3.0 );
  gl_FragColor = vec4( ( vec3( 9.0, 5.4, 2.4 ) * core + vec3( 0.75, 0.38, 0.13 ) * glow ) * vK * exp( - hdDepth( vRel, vY ) ), 1.0 );
}`,
  }), 4);
}

const PUFFS = 9;
function chimneys(map: GameMap): Sprites {
  const rows: number[][] = [], owner: number[] = [];
  for (const b of map.buildings ?? []) b.shape.cells.forEach((cell, c) => {
    if (cell.form.t !== 'chimney' || !cell.form.top || hash01(b.index, c) < 0.45 || !b.shape.style.lit) return;
    const [x, z] = spin(b, cell.c[0], cell.c[2]), size = 0.75 + 0.6 * hash01(b.index, c + 1);
    for (let i = 0; i < PUFFS; i++) { rows.push([x, b.y + cell.c[1] + cell.h[1], z, (i + hash01(b.index, 9 + i) * 0.5) / PUFFS, hash01(b.index, i) * 6.28, 0, size, 1]); owner.push(b.first + c); }
  });
  return new Sprites(rows, owner, new THREE.ShaderMaterial({
    name: 'snowsmoke', transparent: true, depthWrite: false, uniforms: { uAtmo: airUniform },
    vertexShader: /* glsl */`${AIR_GLSL}
attribute vec4 aA, aB; varying vec2 vQ; varying vec4 vS; varying vec3 vRel; varying float vY;
void main() {
  float a = fract( airTime / 17.0 + aA.w ), k = length( airWind );
  vec3 c = aA.xyz + vec3( 0.0, 15.0 * aB.z * pow( a, 0.7 ) / ( 1.0 + k * 0.16 ), 0.0 );
  c.xz += airWind * 17.0 * ( 0.10 * a + 0.38 * a * a ) + vec2( sin( aB.x * 3.0 + a * 4.0 ), cos( aB.x * 5.0 + a * 3.0 ) ) * 0.9 * a;
  float r = aB.z * ( 0.42 + 4.6 * pow( a, 0.8 ) ), t = aB.x + a * 1.6, d = length( c - cameraPosition );
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec2 q = mat2( cos( t ), sin( t ), - sin( t ), cos( t ) ) * position.xy;
  vec3 w = c + ( right * q.x + up * q.y ) * r;
  vQ = position.xy; vRel = w - cameraPosition; vY = cameraPosition.y;
  vS = vec4( a, aB.x, 0.0, aB.w * smoothstep( 0.0, 0.05, a ) * pow( 1.0 - a, 1.3 ) * smoothstep( 2.0, 14.0, d - r ) * ( 1.0 - smoothstep( 1500.0, 2200.0, d ) ) );
  gl_Position = vS.w < 0.005 ? vec4( 0.0, 0.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`,
    fragmentShader: /* glsl */`${AIR_GLSL}
varying vec2 vQ; varying vec4 vS; varying vec3 vRel; varying float vY;
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn2( vec2 p ) { vec2 i = floor( p ), f = p - i; f *= f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  vec2 p = vQ * 1.9 + vS.y * 13.0;
  float n = vn2( p ) * 0.6 + vn2( p * 2.7 - vS.x * 2.0 ) * 0.4, d = length( vQ ) + ( n - 0.5 ) * 0.7, a = smoothstep( 0.95, 0.2, d ) * vS.w * 0.34;
  if ( a < 0.004 ) discard;
  float lit = clamp( 0.5 + 0.5 * dot( normalize( vec3( vQ, 0.6 ) ), normalize( ( viewMatrix * vec4( airSunDir, 0.0 ) ).xyz ) ) + ( n - 0.5 ) * 0.6, 0.0, 1.0 );
  gl_FragColor = vec4( hdFog( vec3( 0.46, 0.47, 0.49 ) * ( airSky + airSun * lit * 0.4 ), vRel, vY ), a );
}`,
  }), 3);
}

const GAP = 41, SPEED = 2.3;
interface Line { pts: P3[]; at: number[]; }
class Cableway {
  readonly group = new THREE.Group();
  private readonly lines: Line[] = [];
  private readonly buckets: THREE.InstancedMesh;
  private readonly holds: ReadonlySet<number>;
  private readonly m = new THREE.Matrix4();
  private way = 0;
  private broken = false;
  constructor(map: GameMap, material: THREE.Material) {
    const dx = ROPE.to.x - ROPE.from.x, dz = ROPE.to.z - ROPE.from.z, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len, along = (x: number, z: number) => (x - ROPE.from.x) * ux + (z - ROPE.from.z) * uz;
    const towers = map.props.filter((p) => p.kind === 'trestle').sort((a, b) => along(a.x, a.z) - along(b.x, b.z)), ends = (map.buildings ?? []).filter((b) => b.shape.name === 'snow_ropeway').sort((a, b) => along(a.x, a.z) - along(b.x, b.z));
    this.holds = new Set(towers.map((p) => p.id));
    const rope = new Kit(), black = mat('concrete', 1, 0x2a2826, { m: 0.2 });
    for (const [s, e] of [[0, 1], [1, -1]] as const) {
      const pts: P3[] = [];
      for (const [i, b] of ends.entries()) if (i === 0) pts.push([b.x - uz * 1.5 * e, b.y + 9.3, b.z + ux * 1.5 * e]);
      for (const p of towers) { const [u, v, w] = ropePoints(p.half[1])[s], c = Math.cos(p.yaw), n = Math.sin(p.yaw); pts.push([p.x + u * c + w * n, p.y + v, p.z - u * n + w * c]); }
      const last = ends[1];
      if (last) pts.push([last.x - uz * 1.5 * e, last.y + 9.3, last.z + ux * 1.5 * e]);
      const at = [0];
      for (let i = 1; i < pts.length; i++) at.push(at[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]));
      this.lines.push({ pts, at });
      for (let i = 1; i < pts.length; i++) rope.tube(Array.from({ length: 13 }, (_, k): P3 => this.on(this.lines[s]!, at[i - 1]! + ((at[i]! - at[i - 1]!) * k) / 12)), 0.045, 4, black);
    }
    const cable = new THREE.Mesh(rope.geometry(), material), n = this.lines.reduce((a, l) => a + Math.floor((l.at[l.at.length - 1] ?? 0) / GAP), 0);
    this.buckets = new THREE.InstancedMesh(bucket().geometry(), material, Math.max(1, n));
    this.buckets.count = n;
    for (const o of [cable, this.buckets]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.group.add(o); }
    registerDynamicShadow(this.buckets);
  }
  private on(l: Line, s: number): P3 {
    let i = 1;
    while (i < l.at.length - 1 && l.at[i] < s) i++;
    const a = l.pts[i - 1], b = l.pts[i], d = l.at[i] - l.at[i - 1], t = Math.min(1, Math.max(0, (s - l.at[i - 1]) / d)), sag = d * d * 0.00055;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  }
  lost(id: number) { if (this.holds.has(id)) { this.broken = true; this.group.visible = false; } }
  update(dt: number) {
    if (this.broken) return;
    this.way += dt * SPEED;
    const yaw = Math.atan2(-(ROPE.to.z - ROPE.from.z), ROPE.to.x - ROPE.from.x);
    let k = 0;
    this.lines.forEach((l, s) => {
      const total = l.at[l.at.length - 1] ?? 0, n = Math.floor(total / GAP);
      for (let i = 0; i < n; i++) {
        const d = (i * (total / n) + (s ? -this.way : this.way)) % total, [x, y, z] = this.on(l, d < 0 ? d + total : d);
        this.buckets.setMatrixAt(k++, this.m.makeRotationY(yaw).setPosition(x, y, z));
      }
    });
    this.buckets.instanceMatrix.needsUpdate = true;
  }
  dispose() { unregisterDynamicShadow(this.buckets); for (const o of this.group.children) (o as THREE.Mesh).geometry.dispose(); }
}
function bucket() {
  const k = new Kit(), iron = M.steel(0x5c544c), rust = M.rust, ore = mat('rubble', 1.2, 0x8f857b, { tri: true });
  k.box(0, 0.06, 0, 0.5, 0.16, 0.12, iron);
  for (const s of [1, -1]) { k.beam([0, 0, 0.05], [s * 0.62, -1.15, 0.05], 0.06, 0.06, iron); k.beam([s * 0.62, -1.15, 0.05], [s * 0.62, -1.6, 0.05], 0.06, 0.06, iron); }
  const top: P3[] = [[-0.6, -1.35, 0.42], [0.6, -1.35, 0.42], [0.6, -1.35, -0.42], [-0.6, -1.35, -0.42]], low: P3[] = [[-0.36, -2.05, 0.24], [0.36, -2.05, 0.24], [0.36, -2.05, -0.24], [-0.36, -2.05, -0.24]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.poly([low[i]!, low[j]!, top[j]!, top[i]!], rust); }
  k.poly([low[3]!, low[2]!, low[1]!, low[0]!], rust);
  k.sheet(5, 4, (u, v) => { const x = u * 2 - 1, z = 1 - 2 * v; return [x * 0.57, -1.38 + 0.2 * (1 - x * x) * (1 - z * z), z * 0.39]; }, ore, { size: [1.2, 0.8] });
  return k;
}

export function extras({ map, quality }: ExtrasContext): Extras {
  const object = new THREE.Group(), material = makeStructMaterial(), sprites = [pools(map), chimneys(map), halos(map)], way = new Cableway(map, material), drifts = new Drifts(map, quality), ice = new Icicles(map, quality);
  object.add(way.group, drifts.mesh, ice.mesh, ...sprites.map((s) => s.mesh));
  return {
    object,
    update: (camera, dt) => { way.update(dt); drifts.update(camera); ice.update(camera); },
    onLost: (p: MapProp) => { for (const s of sprites) s.out(p.id); way.lost(p.id); ice.lost(p.id); },
    dispose: () => { for (const s of sprites) s.dispose(); way.dispose(); drifts.dispose(); ice.dispose(); material.dispose(); },
  };
}
