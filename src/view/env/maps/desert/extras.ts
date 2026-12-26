import * as THREE from 'three';
import type { GameMap } from '../../../../world/map.ts';
import { AIR_GLSL, airUniform } from '../../air.ts';
import type { Extras, ExtrasContext } from '../index.ts';

const NOISE = /* glsl */ `
float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = p - i; f *= f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fb( vec2 p ) { return vn( p ) * 0.52 + vn( p * 2.3 + 7.1 ) * 0.3 + vn( p * 5.1 + 3.7 ) * 0.18; }`;
const quads = (n: number, data: Record<string, [Float32Array, number]>) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, [a, size]] of Object.entries(data)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, size));
  g.instanceCount = n;
  return g;
};
const sheet = (name: string, geometry: THREE.InstancedBufferGeometry, vertexShader: string, fragmentShader: string, order: number, additive = false) => {
  const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uAtmo: airUniform }, vertexShader: AIR_GLSL + NOISE + vertexShader, fragmentShader: AIR_GLSL + NOISE + fragmentShader }));
  m.frustumCulled = false;
  m.renderOrder = order;
  return m;
};
interface Tip { x: number; y: number; z: number; id: number; }
const BEND = /* glsl */ `
vec3 bend( float t, float tall ) {
  float wind = length( airWind );
  vec2 lean = airWind / max( wind, 0.1 ) * min( wind * 0.09, 1.1 );
  return vec3( lean.x * t * t * tall, t * tall * ( 1.0 - 0.28 * min( wind * 0.05, 1.0 ) ), lean.y * t * t * tall );
}`;
const GONE_S = 99;
class Ends {
  readonly since: Float32Array;
  private readonly dying: number[] = [];
  private readonly per: number;
  private begun = false;
  constructor(n: number, per: number) { this.since = new Float32Array(n * per); this.per = per; }
  out(i: number) { this.set(i, this.begun ? 1e-3 : GONE_S); if (this.begun) this.dying.push(i); }
  private set(i: number, s: number) { this.since.fill(s, i * this.per, (i + 1) * this.per); }
  walk(dt: number, mesh: THREE.Mesh) {
    const at = mesh.geometry.getAttribute('aSince');
    if (!this.begun) { this.begun = at.needsUpdate = true; return; }
    if (!this.dying.length) return;
    for (let k = this.dying.length - 1; k >= 0; k--) {
      const i = this.dying[k], s = Math.min(GONE_S, this.since[i * this.per] + dt);
      this.set(i, s);
      if (s === GONE_S) this.dying.splice(k, 1);
    }
    at.needsUpdate = true;
  }
}

const LICKS = 4, PUFFS = 32;
function flames(tips: readonly Tip[], ends: Ends) {
  const PER = LICKS, foot = new Float32Array(tips.length * PER * 4), part = new Float32Array(tips.length * PER);
  tips.forEach((t, i) => { for (let k = 0; k < PER; k++) { foot.set([t.x, t.y, t.z, i * 3.7], (i * PER + k) * 4); part[i * PER + k] = k; } });
  return sheet('flare', quads(tips.length * PER, { aFoot: [foot, 4], aPart: [part, 1], aSince: [ends.since, 1] }), /* glsl */ `${BEND}
attribute vec4 aFoot; attribute float aPart, aSince; varying float vLit; varying vec2 vQ; varying vec3 vRel; varying vec2 vP; varying float vY;
void main() {
  vec3 view = normalize( cameraPosition - aFoot.xyz ), side = normalize( cross( vec3( 0.0, 1.0, 0.0 ), view ) );
  float gust = 0.8 + 0.4 * vn( vec2( airTime * 0.9, aFoot.w ) ), t = position.y * 0.5 + 0.5;
  vLit = 1.0 - smoothstep( 0.0, 0.8, aSince );
  float tall = ( 11.0 - 1.6 * aPart ) * gust * vLit, wide = ( 2.6 - 0.35 * aPart );
  vec3 w = aFoot.xyz + bend( t, tall ) + side * position.x * wide * ( 1.0 + 0.5 * t );
  if ( aPart > 2.5 ) { float far = distance( cameraPosition, aFoot.xyz ), r = 17.0 + far * 0.011; w = aFoot.xyz + bend( 0.45, 11.0 ) + ( side * position.x + cross( view, side ) * position.y ) * r; }
  vQ = position.xy; vP = vec2( aPart, aFoot.w ); vRel = w - cameraPosition; vY = cameraPosition.y;
  gl_Position = vLit < 0.01 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`, /* glsl */ `
varying vec2 vQ; varying vec3 vRel; varying vec2 vP; varying float vY, vLit;
void main() {
  vec3 seen = exp( - hdDepth( vRel, vY ) ), c;
  float sharp = hdSharp( seen );
  if ( vP.x > 2.5 ) {
    float d = length( vQ ), night = 1.0 / ( 1.0 + 3.0 * dot( airSun + airSky, vec3( 0.33 ) ) );
    float g = pow( max( 0.0, 1.0 - d ), 2.6 );
    c = vec3( 1.0, 0.42, 0.12 ) * g * ( 0.10 + 1.1 * night + 1.6 * ( 1.0 - sharp ) ) * ( 0.85 + 0.3 * vn( vec2( airTime * 5.0, vP.y ) ) ) * vLit;
  } else {
    float t = vQ.y * 0.5 + 0.5, n = fb( vec2( vQ.x * 1.5 + vP.x * 5.0, t * 2.6 - airTime * 2.7 ) + vP.y ), m = fb( vec2( vQ.x * 3.4 - vP.x * 3.0, t * 5.0 - airTime * 4.6 ) + vP.y );
    float x = abs( vQ.x + ( n - 0.5 ) * 1.1 * t ), body = 0.34 + 0.5 * smoothstep( 0.0, 0.3, t ) * ( 1.0 - t );
    float f = smoothstep( body, body * 0.25, x + ( m - 0.45 ) * 0.7 * t ) * smoothstep( 1.0, 0.45, t + ( n - 0.5 ) * 0.9 ) * smoothstep( 0.0, 0.05, t );
    if ( f < 0.01 ) discard;
    c = mix( vec3( 1.0, 0.24, 0.03 ), vec3( 1.0, 0.72, 0.30 ), smoothstep( 0.2, 0.9, f * ( 1.25 - t ) ) ) * f * 5.5 * sharp;
  }
  gl_FragColor = vec4( c * seen, 1.0 );
}`, 6, true);
}

function smoke(tips: readonly (Tip & { w: number; flame: boolean })[], ends: Ends) {
  const n = tips.length * PUFFS, foot = new Float32Array(n * 4), at = new Float32Array(n * 2);
  tips.forEach((t, i) => { for (let k = 0; k < PUFFS; k++) { foot.set([t.x, t.y, t.z, t.w], (i * PUFFS + k) * 4); at.set([k / PUFFS + i * 0.137, +t.flame], (i * PUFFS + k) * 2); } });
  return sheet('oilsmoke', quads(n, { aFoot: [foot, 4], aAt: [at, 2], aSince: [ends.since, 1] }), /* glsl */ `${BEND}
attribute vec4 aFoot; attribute vec2 aAt; attribute float aSince; varying vec2 vQ; varying vec3 vRel; varying vec4 vS; varying float vY;
void main() {
  float life = 58.0 * sqrt( aFoot.w ), a = fract( airTime / life + aAt.x ), seed = fract( aAt.x * 7.31 + aFoot.x * 0.013 ) * 6.283, wind = length( airWind );
  vec3 c = aFoot.xyz + bend( 0.62, 11.0 ) * aAt.y + vec3( 0.0, 62.0 * aFoot.w * pow( a, 0.62 ) / ( 1.0 + wind * 0.05 ), 0.0 );
  c.xz += airWind * life * ( 0.45 * a + 0.35 * a * a ) + vec2( cos( seed * 3.0 ), sin( seed * 5.0 ) ) * 6.0 * a;
  float r = ( aAt.y > 0.5 ? 1.0 : 2.2 ) + 27.0 * aFoot.w * pow( a, 0.8 ), t = seed + a * 1.2;
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), up = vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] );
  vec2 q = mat2( cos( t ), sin( t ), - sin( t ), cos( t ) ) * position.xy, way = vec2( dot( airWind, right.xz ), dot( airWind, up.xz ) ) * life * ( 0.45 + 0.7 * a ) / ${PUFFS.toFixed(1)};
  float gap = length( way ) * 2.2;
  if ( gap > r ) { way /= gap / 2.2; q = position.y * way * gap / r + position.x * vec2( - way.y, way.x ); }
  vec3 w = c + ( right * q.x + up * q.y ) * r;
  vQ = position.xy; vRel = w - cameraPosition; vY = cameraPosition.y;
  vS = vec4( a, seed, aFoot.w, step( aSince, a * life ) * smoothstep( 0.0, 0.02, a ) * ( 1.0 - smoothstep( 0.35, 1.0, a ) ) * smoothstep( 2.0, 40.0, length( c - cameraPosition ) - r * 0.6 ) );
  gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`, /* glsl */ `
varying vec2 vQ; varying vec3 vRel; varying vec4 vS; varying float vY;
void main() {
  float n = fb( vQ * 2.1 + vS.y * 17.0 + vS.x ), d = length( vQ ) + ( n - 0.5 ) * 0.8, a = smoothstep( 0.95, 0.2, d ) * vS.w * mix( 0.78, 0.34, vS.x );
  if ( a < 0.004 ) discard;
  float lit = clamp( 0.5 + 0.5 * dot( normalize( vec3( vQ, 0.55 ) ), normalize( ( viewMatrix * vec4( airSunDir, 0.0 ) ).xyz ) ) + ( n - 0.5 ) * 0.9, 0.0, 1.0 );
  vec3 soot = mix( vec3( 0.030, 0.026, 0.023 ), vec3( 0.16, 0.145, 0.125 ), vS.x * 0.8 + 0.2 * n );
  gl_FragColor = vec4( hdFog( soot * ( airSky * 0.9 + airSun * lit * 0.55 ), vRel, vY ), a );
}`, 4);
}

function crests(map: GameMap): Float32Array {
  const { n, cell, half, data } = map.core, out: number[] = [];
  for (let j = 6; j < n - 6; j += 5) for (let i = 8; i < n - 8; i += 2) {
    const o = j * n + i, y = data[o], up = (y - data[o - 6]) / (6 * cell), down = (y - data[o + 3]) / (3 * cell);
    if (up < 0.03 || down < 0.34 || y < data[o - 1] || y < data[o + 1]) continue;
    const x = i * cell - half, z = j * cell - half;
    if (map.surface(x, z) !== 'sand') continue;
    out.push(x, y, z, Math.min(1, up * 6));
  }
  return new Float32Array(out);
}
function drift(at: Float32Array) {
  return sheet('crestsand', quads(at.length / 4, { aCrest: [at, 4] }), /* glsl */ `
attribute vec4 aCrest; varying vec2 vQ; varying vec3 vRel; varying vec3 vS; varying float vY;
void main() {
  float wind = length( airWind ), blow = smoothstep( 2.5, 9.0, wind ), far = distance( cameraPosition, aCrest.xyz ), seed = h2( aCrest.xz * 0.37 );
  float gust = smoothstep( 0.42, 0.85, vn( aCrest.xz / 70.0 - airDrift / 60.0 ) ), k = blow * gust * aCrest.w;
  if ( far > 900.0 || k < 0.02 || seed > 0.35 + 0.65 * smoothstep( 900.0, 60.0, far ) + 0.4 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vS = vec3( 0.0 ); vQ = vec2( 0.0 ); vRel = vec3( 0.0 ); vY = 0.0; return; }
  vec3 along = normalize( vec3( airWind.x, 0.10 * wind, airWind.y ) );
  float l = ( 5.0 + 9.0 * seed ) * ( 0.6 + 0.08 * wind ), t = position.x * 0.5 + 0.5, h = ( 0.45 + 0.9 * seed ) * ( 0.35 + t * 1.3 );
  vec3 c = aCrest.xyz + along * l * 2.0 * t + vec3( 0.0, - t * t * 1.1 + 0.25, 0.0 ), w = c + vec3( 0.0, position.y * h, 0.0 );
  vQ = position.xy; vRel = w - cameraPosition; vY = cameraPosition.y;
  vS = vec3( k * smoothstep( 1.5, 14.0, far ) * smoothstep( 900.0, 500.0, far ), seed * 40.0, l );
  gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`, /* glsl */ `
varying vec2 vQ; varying vec3 vRel; varying vec3 vS; varying float vY;
void main() {
  float t = vQ.x * 0.5 + 0.5, n = fb( vec2( t * vS.z * 0.32 - airTime * 1.9, vQ.y * 1.1 + vS.y ) );
  float a = vS.x * smoothstep( 1.0, 0.1, abs( vQ.y ) ) * smoothstep( 0.0, 0.06, t ) * ( 1.0 - t ) * smoothstep( 0.32, 0.78, n ) * 0.55;
  if ( a < 0.004 ) discard;
  float glow = pow( max( dot( normalize( vRel ), airSunDir ), 0.0 ), 6.0 );
  gl_FragColor = vec4( hdFog( vec3( 0.60, 0.42, 0.25 ) * ( airSky * 0.8 + airSun * ( 0.34 + 0.8 * glow ) ), vRel, vY ), a );
}`, 5);
}

const DEVILS = [[-100, -400], [-50, 350], [725, 100], [625, -475], [1400, 800], [-1450, -25]] as const;

function devils(map: GameMap): { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; walk(dt: number): void } {
  const LEVELS = 30, phase = new Float32Array(DEVILS.length * LEVELS * 2), lift = new Float32Array(DEVILS.length * LEVELS), feet = DEVILS.map(() => new THREE.Vector3());
  DEVILS.forEach((_, i) => { for (let k = 0; k < LEVELS; k++) { phase.set([i, i * 1.37], (i * LEVELS + k) * 2); lift[i * LEVELS + k] = k / LEVELS; } });
  const mesh = sheet('dustdevil', quads(DEVILS.length * LEVELS, { aPhase: [phase, 2], aLift: [lift, 1] }), /* glsl */ `
uniform vec3 uFeet[ ${DEVILS.length} ]; attribute vec2 aPhase; attribute float aLift; varying vec2 vQ; varying vec3 vRel; varying vec3 vS; varying float vY;
void main() {
  float up = fract( aLift + airTime * 0.05 ), tall = 34.0 + 12.0 * sin( aPhase.y * 9.0 );
  vec3 c = uFeet[ int( aPhase.x ) ] + vec3( 0.0, up * tall - 1.0, 0.0 );
  c.xz += airWind * up * up * 1.6 + vec2( sin( up * 6.0 + airTime * 0.5 ), cos( up * 5.0 + airTime * 0.43 ) ) * 1.6 * up;
  float life = smoothstep( 0.35, 0.62, vn( vec2( airTime * 0.013, aPhase.y * 11.0 ) ) ) * smoothstep( 0.2, 0.6, dot( airSun, vec3( 0.2 ) ) ) * ( 1.0 - smoothstep( 0.25, 0.7, airDust ) ) * ( 1.0 - airWet );
  float r = 1.0 + 3.4 * pow( up, 1.25 ) + 3.2 * exp( - up * 16.0 );
  vec3 right = vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] );
  vec3 w = c + ( right * position.x + vec3( 0.0, position.y, 0.0 ) * 1.1 ) * r;
  vQ = position.xy; vRel = w - cameraPosition; vY = cameraPosition.y;
  vS = vec3( life * smoothstep( 1.0, 0.55, up ) * smoothstep( 3.0, 26.0, length( c - cameraPosition ) ), up, aPhase.y + aLift * 7.0 );
  gl_Position = life < 0.01 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * vec4( w, 1.0 );
}`, /* glsl */ `
varying vec2 vQ; varying vec3 vRel; varying vec3 vS; varying float vY;
void main() {
  float turn = asin( clamp( vQ.x, -0.99, 0.99 ) ), h = vQ.y + vS.y * 9.0;
  float n = fb( vec2( turn * 1.7 - airTime * 2.6 + h * 0.8, h * 0.9 + vS.z ) ), fine = vn( vec2( turn * 7.0 - airTime * 5.0 + h * 2.2, h * 2.6 + vS.z * 3.0 ) );
  float a = vS.x * smoothstep( 1.0, 0.35, length( vQ ) + ( n - 0.5 ) * 0.9 ) * smoothstep( 0.24, 0.66, n * 0.7 + fine * 0.3 ) * mix( 0.85, 0.2, sqrt( vS.y ) );
  if ( a < 0.004 ) discard;
  float shade = clamp( 0.5 + 0.5 * vQ.x * sign( dot( vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ), airSunDir ) ), 0.0, 1.0 );
  gl_FragColor = vec4( hdFog( vec3( 0.40, 0.335, 0.255 ) * ( airSky * 0.7 + airSun * ( 0.05 + 0.42 * shade * n ) ), vRel, vY ), a );
}`, 5);
  let clock = 0;
  mesh.material.uniforms['uFeet'] = { value: feet };
  return {
    mesh, walk: (dt) => { clock += dt; DEVILS.forEach(([x, z], i) => {
      const t = clock * 0.021 + i * 1.37, u = x + Math.cos(t) * 90 + 30 * Math.sin(t * 3.1), v = z + Math.sin(t * 0.83) * 80;
      feet[i].set(u, map.height(u, v), v);
    }); },
  };
}

function birds(map: GameMap) {
  const N = 26, b = new Float32Array(N * 4), g = new THREE.InstancedBufferGeometry();
  for (let i = 0; i < N; i++) { const z = map.zones[i % 3 === 0 ? 0 : i % 7 === 1 ? 2 : 1]; b.set([z.x + 60 * Math.sin(i * 4.1), map.height(z.x, z.z) + 46 + (i % 6) * 13, z.z + 60 * Math.cos(i * 2.7), i * 0.618], i * 4); }
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.42, 0, 0, -0.62, 0.86, 1, 0.12, 0.8, 1, -0.24, -0.86, 1, 0.12, -0.8, 1, -0.24, 0.16, 0, -0.8, -0.16, 0, -0.8], 3));
  g.setIndex([0, 2, 3, 0, 3, 1, 0, 5, 4, 0, 1, 5, 1, 6, 7]);
  g.setAttribute('aBird', new THREE.InstancedBufferAttribute(b, 4));
  g.instanceCount = N;
  return sheet('kites', g, /* glsl */ `
attribute vec4 aBird; varying vec3 vRel; varying float vY;
void main() {
  float r = 24.0 + 58.0 * fract( aBird.w * 3.3 ), w = ( 9.0 / r ) * ( fract( aBird.w * 7.0 ) > 0.3 ? 1.0 : -1.0 ), a = airTime * w + aBird.w * 6.283, flap = sin( airTime * 7.0 + aBird.w * 30.0 ) * smoothstep( 0.6, 0.8, sin( airTime * 0.31 + aBird.w * 20.0 ) );
  vec3 c = aBird.xyz + vec3( cos( a ) * r, 5.0 * sin( airTime * 0.17 + aBird.w * 9.0 ), sin( a ) * r ), f = normalize( vec3( - sin( a ), 0.0, cos( a ) ) ) * sign( w ), s = normalize( cross( vec3( 0.0, 1.0, 0.0 ), f ) + vec3( 0.0, 0.32 * sign( w ), 0.0 ) );
  vec3 p = c + 0.95 * ( s * position.x + f * position.z + vec3( 0.0, position.y * ( 0.14 + 0.32 * flap ), 0.0 ) );
  vRel = p - cameraPosition; vY = cameraPosition.y;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`, /* glsl */ `
varying vec3 vRel; varying float vY;
void main() { gl_FragColor = vec4( hdFog( vec3( 0.045, 0.032, 0.022 ) * ( airSky + airSun * 0.4 ), vRel, vY ), smoothstep( 1500.0, 700.0, length( vRel ) ) * ( 1.0 - smoothstep( 0.3, 0.7, airDust ) ) ); }`, 2);
}

export function extras({ map, quality }: ExtrasContext): Extras {
  const object = new THREE.Group(), torches = map.props.filter((p) => p.kind === 'flare').map((p): Tip => ({ x: p.x, y: p.y + 2 * p.half[1] - 0.4, z: p.z, id: p.id }));
  const burnt = (map.buildings ?? []).filter((b) => b.shape.name === 'q_tank_burnt').map((b) => ({ x: b.x, y: b.y + 1, z: b.z, id: -1, w: 1.5, flame: false }));
  const sources = [...torches.map((t) => ({ ...t, w: 0.55, flame: true })), ...burnt], lit = new Ends(torches.length, LICKS), smoking = new Ends(sources.length, PUFFS);
  const dust = devils(map), fire = flames(torches, lit), plume = smoke(sources, smoking), parts = [fire, plume, birds(map), dust.mesh];
  if (quality.tier !== 'low') parts.push(drift(crests(map)));
  object.name = 'desert';
  object.add(...parts);
  return {
    object,
    update: (_camera, dt) => { dust.walk(dt); lit.walk(dt, fire); smoking.walk(dt, plume); },
    onLost: (p) => { const i = p.kind === 'flare' ? torches.findIndex((t) => t.id === p.id) : -1; if (i >= 0) { lit.out(i); smoking.out(i); } },
    dispose: () => { for (const m of parts) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
