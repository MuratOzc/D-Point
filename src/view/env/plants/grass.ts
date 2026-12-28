import * as THREE from 'three';
import { ORDER } from '../order.ts';
import { Rng } from '../../../core/math.ts';
import type { GameMap } from '../../../world/map.ts';
import type { Quality, QualityTier } from '../../gpu/quality.ts';
import type { GrassLook } from '../maps/index.ts';
import { farness } from '../zoom.ts';
import { FIELD_GLSL, Field } from '../props/field.ts';
import { BLADES_GLSL, Blades, PATCH, type Turf } from './blades.ts';
import { after, patchMaterial } from './foliageMaterial.ts';
import type { Trample } from './trample.ts';

const HALF = PATCH / 2, QUARTERED = 18, FULL = 8, SPARSE = 1.45, PER_M2 = 700;
const share = (d: number) => Math.pow(FULL / Math.max(FULL, d), SPARSE);
const STEPS = [[0, 4], [4, 3], [9, 2], [13, 2], [18, 1], [23, 1], [30, 1], [39, 1], [50, 1], [65, 1], [85, 1], [115, 1]] as const;

const MEADOW: GrassLook = { species: 'meadow', height: 1, density: 1 };
const HABIT: Record<GrassLook['species'], [number, number, number, number]> = { meadow: [0, 0.07, 0.25, 0.05], steppe: [0.45, 0.45, 0.9, 0.12], dune: [0.3, 0.3, 0.85, 0.05], winter: [0.35, 0.9, 0.7, 0.2], macchia: [0.2, 0.3, 0.6, 0.12] };

const PRELIT = /* glsl */`\n#define HD_FALLEN vec3( 0.70, 0.74, 0.80 )\nvarying vec3 vCol, vGn; varying vec4 vLeaf; float leafAo; float leafThin;`;
const LIGHT_GLSL = /* glsl */`
void RE_Direct_Grass( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float ndl = dot( geometryNormal, directLight.direction ), front = saturate( ( ndl + 0.4 ) / 1.4 );
  float back = ( 0.14 * saturate( 0.7 - ndl ) + 0.55 * pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 4.0 ) ) * leafThin;
  vec3 leaf = front * front * mix( 0.2, 1.15, leafAo ) + back * leafAo * vec3( 1.5, 1.4, 0.45 );
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor ) * mix( leaf, vec3( saturate( ndl ) ), vLeaf.z );
  vec3 h = normalize( directLight.direction + geometryViewDir + geometryNormal * 1e-4 );
  reflectedLight.directSpecular += directLight.color * front * vLeaf.w * pow( saturate( dot( geometryNormal, h ) ), 18.0 ) * leafAo;
}
`;

export function bladeMaterial(u: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  m.name = 'grass';
  m.userData.backlit = true;
  patchMaterial(m, 'grass', (s) => {
    Object.assign(s.uniforms, u);
    let v = after(s.vertexShader, 'common', `${FIELD_GLSL}${BLADES_GLSL}\nattribute float aSteps; uniform vec4 uHabit; uniform vec2 uSize; uniform mat4 uPaint; ${PRELIT}
const vec4 GAIN[ 3 ] = vec4[ 3 ]( vec4( 1.4, 1.08, 1.02, 1.0 ), vec4( 2.4, 1.6, 1.3, 1.0 ), vec4( 2.0, 1.0, 1.0, 1.0 ) );
float girth( float t, float stalk, float corn ) { return corn == 1.0 ? mix( 0.36, 1.0, smoothstep( 0.62, 0.8, t ) ) : corn > 1.0 ? 1.0 : mix( 1.0 - 0.8 * t * t, 1.0 + 3.2 * smoothstep( 0.72, 0.8, t ) * ( 1.0 - smoothstep( 0.93, 1.0, t ) ), stalk ); }
vec2 node( float row, float n, float stalk, float corn ) {
  float gain = GAIN[ int( corn ) ][ int( n ) - 1 ];
  if ( corn > 1.0 ) return n > 1.5 ? vec2( min( 1.0, row / ( n - 1.0 ) ), gain ) : vec2( min( 1.0, row ), row > 0.5 ? 0.0 : gain );
  float t = min( 1.0, row / n );
  return vec2( t, t > 0.999 ? 0.0 : girth( t, stalk, corn ) * gain );
}
bool unseen( vec3 p, float r ) {
  vec4 c = projectionMatrix * viewMatrix * vec4( p, 1.0 ); vec2 k = vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] );
  return any( greaterThan( abs( c.xy ) - c.w, r * sqrt( 1.0 + k * k ) ) );
}
vec3 curve( float t, vec2 bend, float stiff ) { float l = length( bend ), c = mix( t * t, t * t * t, stiff ); return vec3( bend.x * c, t * ( 1.0 - 0.2 * l * l * t ), bend.y * c ); }`);
    v = v.replace('#include <batching_vertex>', 'mat4 batchingMatrix = mat4( 1.0 );').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );');
    v = v.replace('void main() {', /* glsl */`void main() {
      vec4 own4; vec2 root = bladeAt( gl_DrawID, int( position.z ), own4 );
      vec4 aBlade = vec4( position.x, own4.xyz );
      float lod = length( vec3( root.x - uEye.x, uLift, root.y - uEye.z ) ) * uZoom, keep = pow( ${FULL}.0 / max( ${FULL}.0, lod ), ${SPARSE} );
      if ( aBlade.y > keep ) { gl_Position = vec4( 0.0, 0.0, -9.0, 1.0 ); return; }
      float t = position.y, rnd = aBlade.z, seed = own4.w, code = gCrop( root + ( seed - 0.5 ) * 0.8 * uCell.x );
      bool wheat = code == 1.0 || code == 6.0, stub = code == 2.0, crop = wheat || stub, straw = stub && seed > 0.86;
      if ( crop && ! straw ) { float a = gRows( root ), v = dot( root, vec2( - sin( a ), cos( a ) ) ) / 0.15; root += vec2( - sin( a ), cos( a ) ) * ( floor( v + 0.5 ) - v ) * 0.15 * ( wheat ? 0.7 : 0.88 ); }
      vec4 gr = gGround( root ), cv = gCover( root );
      vec3 P = vec3( root.x, gr.w, root.y );
      float tall = gNoise( root * 0.07 ).x, patchy = gNoise( root * 0.43 ).y, clump = gNoise( root * 1.9 + 5.0 ).z, stalk = crop ? 0.0 : step( 1.0 - uHabit.w, gHash( root * 5.7 + 8.0 ) ) * step( 0.35, tall + patchy * 0.4 );
      float most = mix( 0.17, 0.62, tall * tall * 0.8 + patchy * 0.35 ) * mix( 0.30, 1.3, rnd * rnd ) * mix( 1.0, 0.32 + 0.95 * smoothstep( 0.42, 0.64, clump ), uHabit.z ) * uSize.x * ( 1.0 + stalk * 0.65 );
      if ( ( ! crop && ( code > 0.0 || cv.x < 0.0999 + seed * 0.84 ) ) || gr.w < uWater + 0.06 || unseen( P, 2.5 * ( crop ? 1.0 : most * 1.2 ) + 0.05 + lod * 0.003 ) ) { gl_Position = vec4( 0.0, 0.0, -9.0, 1.0 ); return; }`);
    v = v.replace('#include <begin_vertex>', /* glsl */`
      vec4 soil = gSoil( root );
      vec3 tr = gTrample( root ), toEye = uEye - P;
      float dist = length( toEye ), far = smoothstep( uReach * 0.4, uReach * 0.92, dist );
      float dry = soil.a;
      float cover = crop ? 1.0 : code > 0.0 ? 0.0 : cv.x * smoothstep( 0.0, 0.5, cv.x + patchy * 0.6 - 0.35 ) * mix( 1.0, smoothstep( 0.30, 0.62, clump ), uHabit.z * 0.6 );
      float dead = step( 1.0 - uHabit.y - dry * 0.3, gHash( root * 3.1 + 2.0 ) );
      float high = most * mix( 0.85, 1.2, dry ), wide = mix( 0.0062, 0.0078, rnd ) * ( 1.0 - 0.6 * stalk ) * min( 1.0, 0.3 + high * 2.6 ) * mix( 0.55, 1.0, smoothstep( 0.1, 0.8, cover ) ), lean = mix( 0.62, 0.2, max( uHabit.x, stalk ) );
      vec3 own = mix( soil.rgb, mix( uLush * 1.05, uDry, step( gHash( root * 9.1 + 1.0 ), dry * 0.9 ) ), 0.55 ), low = own * 0.72, tip = own * mix( vec3( 1.42, 1.62, 1.22 ), vec3( 1.80, 1.62, 1.42 ), seed );
      if ( uPaint[ 0 ].w > 0.0 ) { low = mix( uPaint[ 0 ].rgb, uPaint[ 2 ].rgb, dry ); tip = mix( uPaint[ 1 ].rgb, uPaint[ 3 ].rgb, dry ) * ( 0.85 + 0.3 * seed ); }
      tip = mix( tip, vec3( 0.40, 0.33, 0.165 ) * ( 0.7 + 0.5 * seed ), dead * 0.8 );
      if ( stalk > 0.0 ) tip = mix( tip, vec3( 0.36, 0.27, 0.14 ), 0.6 );
      if ( crop ) {
        high = wheat ? 0.86 + 0.14 * rnd - 0.1 * patchy : straw ? 0.22 + 0.2 * rnd : 0.15 + 0.04 * rnd;
        lean = wheat ? 0.16 : mix( 0.08, 0.9, step( 0.93, rnd ) );
        wide = wheat ? 0.0125 : 0.0034;
        low = wheat ? vec3( 0.135, 0.098, 0.036 ) : vec3( 0.25, 0.198, 0.115 );
        tip = ( wheat ? vec3( 0.52, 0.375, 0.150 ) : vec3( 0.45, 0.372, 0.215 ) ) * ( 0.82 + 0.36 * tall ) * ( wheat ? 0.55 + 0.9 * seed : 0.7 + 0.6 * fract( seed * 17.0 ) );
      }
      high *= mix( 0.45, 1.0, smoothstep( 0.05, 0.8, cover ) ) * ( 1.0 - 0.35 * airCover * ( 1.0 - dead ) ) * ( 1.0 - smoothstep( uReach * 0.7, uReach * 0.97, dist + ( rnd - 0.5 ) * uReach * 0.12 ) );
      float on = step( 0.1 + seed * 0.84, cover ) * step( uWater + 0.06, gr.w ) * step( 0.045, high );
      float going = mix( 0.65, 0.2, keep * keep );
      wide = max( wide * pow( keep, stub ? -0.5 : -0.62 ), lod * 0.00045 ) * smoothstep( 0.0, going, 1.0 - aBlade.y / keep ) * 0.9 / ( 1.0 - going * 0.5 );
      float ang = aBlade.w * 6.2831853;
      vec2 dir = vec2( cos( ang ), sin( ang ) ), side = vec2( - dir.y, dir.x ), across = normalize( vec2( - toEye.z, toEye.x ) + 1e-5 );
      side = normalize( side + across * dot( side, across ) * 1.3 );
      vec2 bend = dir * lean * ( 0.3 + rnd * 0.9 ) + gWind( root, seed ) * ( wheat ? 0.42 : mix( 0.9, 0.55, uHabit.x ) );
      bend *= min( 1.0, 1.5 / max( length( bend ), 1e-3 ) );
      float stiff = max( uHabit.x, stalk ), corn = wheat ? 1.0 : stub ? 2.0 : 0.0, row = floor( t * aSteps + 0.5 ), k = min( aSteps, lod < 4.0 ? 4.0 : lod < 9.0 ? 3.0 : lod < 18.0 ? 2.0 : 1.0 ), next = k > 3.5 ? 4.0 : k > 2.5 ? 9.0 : 18.0, ease = k > 1.5 ? smoothstep( next * 0.6, next * 0.98, lod ) : 0.0;
      vec2 a = node( row, k, stalk, corn ), b = node( row, max( 1.0, k - 1.0 ), stalk, corn );
      vec3 off = mix( curve( a.x, bend, stiff ), curve( b.x, bend, stiff ), ease );
      float full = mix( a.y, b.y, ease );
      t = mix( a.x, b.x, ease );
      vec2 lie = tr.xy + dir * ( straw ? 1.0 : 0.35 );
      tr.z = max( tr.z, straw ? 1.0 : 0.0 );
      off = mix( off, vec3( lie.x * t, 0.05 + 0.07 * t * ( 1.0 - t ) * 4.0 * rnd, lie.y * t ), tr.z ) * high;
      off.y *= t > 0.0 ? 1.0 : 0.0;
      P += off * on;
      P.xz += side * aBlade.x * wide * full * on;
      vGn = normalize( mix( vec3( side.x * aBlade.x * 0.55 + dir.x * 0.5, 0.75, side.y * aBlade.x * 0.55 + dir.y * 0.5 ) + gr.xyz * 0.6, gr.xyz, max( far, smoothstep( 5.0, 60.0, lod ) * 0.75 ) ) );
      vCol = mix( low, tip, t * mix( 0.8, 1.0, t ) );
      vec2 seen = normalize( toEye.xz + 1e-5 );
      vCol *= 1.0 + tr.z * ( 0.1 - 0.28 * dot( tr.xy, seen ) );
      vCol = mix( vCol, vec3( 0.70, 0.74, 0.80 ), airCover * smoothstep( 0.25, 0.95, t + ( seed - 0.5 ) * 0.5 ) * ( 0.85 - 0.6 * dead ) );
      vCol *= mix( 1.0, 0.72, airWet );
      vLeaf = vec4( mix( smoothstep( -0.12, 0.75, t * high / ( wheat ? 1.0 : 0.3 ) ) * 0.85 + 0.15, 1.0, max( far, max( tr.z * 0.6, stub ? 0.6 : 0.0 ) ) ), aBlade.x, far, mix( 0.016, 0.07, airWet ) );
      vCol = mix( vCol, crop ? mix( low, tip, 0.45 ) : soil.rgb, far );
      vec3 transformed = P;`);
    s.vertexShader = v;
    s.fragmentShader = lit(s.fragmentShader, 'diffuseColor.rgb = vCol * ( 1.0 - 0.16 * ( 1.0 - smoothstep( 0.0, 0.3, abs( vLeaf.y ) ) ) ); leafAo = vLeaf.x; leafThin = 1.0;');
  });
  return m;
}
function lit(src: string, color: string) {
  let f = after(src, 'common', PRELIT);
  f = after(f, 'lights_physical_pars_fragment', `${LIGHT_GLSL}\n#undef RE_Direct\n#define RE_Direct RE_Direct_Grass`);
  f = after(f, 'map_fragment', color);
  f = f.replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( vGn, 0.0 ) ).xyz ); nonPerturbedNormal = normal;');
  return after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= leafAo; reflectedLight.indirectSpecular *= leafAo * 0.15;');
}

type Blade = [x: number, z: number, rank: number, rnd: number, turn: number];
const hashOf = (px: number, pz: number) => Math.imul(Math.round(px / PATCH), 73856093) ^ Math.imul(Math.round(pz / PATCH), 19349663), turnOf = (hash: number) => (hash >>> 5) & 3;
/** Which quarter of the ground the quarters of a patch lie on, for each turn of it. */
const CORNERS = [[[0, 0], [1, 0], [0, 1], [1, 1]], [[1, 0], [1, 1], [0, 0], [0, 1]], [[1, 1], [0, 1], [1, 0], [0, 0]], [[0, 1], [0, 0], [1, 1], [1, 0]]] as const;
/** The square metres that would hold as many blades as all the ground in reach, were they as dense as at the eye. */
const spread = (reach: number) => Math.PI * FULL * FULL * (1 + (2 / (2 - SPARSE)) * (Math.pow(Math.max(1, reach / FULL), 2 - SPARSE) - 1));
const WHOLE = 4, ROOM = 0.75;

export class Grass {
  readonly group = new THREE.Group();
  readonly stats = { grass: 0 };
  private readonly field: Field;
  private readonly map: GameMap;
  private readonly base: number;
  private readonly tier: QualityTier;
  private readonly zoomed = { value: 1 };
  /** Near the eye the four quarters of a patch are drawn, each as fine as its own distance asks, farther away whole ones. */
  private readonly blades: Blades | null = null;
  private readonly frustum = new THREE.Frustum();
  private readonly view = new THREE.Matrix4();
  private readonly box = new THREE.Box3();
  constructor(map: GameMap, q: Quality, field: Field, trample: Trample, look: GrassLook | null = MEADOW) {
    this.map = map;
    this.field = field;
    this.base = Math.min(field.reach, q.tier === 'ultra' ? 150 : q.tier === 'high' ? 130 : 90);
    this.tier = q.tier;
    if (q.grass <= 0 || !look) return;
    const { low, tip, dryLow, dryTip } = look, row = (c: readonly number[] | undefined, w: number) => [...(c ?? [0, 0, 0]), w];
    const u = {
      ...field.uniforms, ...trample.uniforms, uZoom: this.zoomed, uHabit: { value: new THREE.Vector4(...HABIT[look.species]) }, uSize: { value: new THREE.Vector2(look.height, 1) },
      uPaint: { value: new THREE.Matrix4().fromArray([...row(low, low ? 1 : 0), ...row(tip ?? low, 0), ...row(dryLow ?? low, 0), ...row(dryTip ?? tip ?? low, 0)]) },
    };
    const perM2 = PER_M2 * q.grass * look.density, full = this.sown(Math.round(perM2 * PATCH * PATCH)), quarters = [0, 1, 2, 3].map((k) => full.filter(([x, z]) => Number(x >= HALF) + 2 * Number(z >= HALF) === k));
    const turf = (own: readonly Blade[], steps: readonly (readonly [number, number])[]): Turf => {
      const column = (k: number) => Float32Array.from(own, (b) => b[k]);
      return { x: column(0), z: column(1), rank: column(2), rnd: column(3), turn: column(4), levels: steps.map(([from, n]) => { const most = share(from), beyond = own.findIndex((b) => b[2] >= most); return { from, steps: n, count: beyond < 0 ? own.length : beyond }; }) };
    };
    this.blades = new Blades(field, [...quarters.map((own) => turf(own, STEPS.filter(([from]) => from <= QUARTERED))), turf(full, STEPS.filter(([from]) => from >= QUARTERED))], perM2 * spread(this.base) * ROOM, (sheet) => bladeMaterial({ ...u, tBlades: { value: sheet } }));
    this.blades.mesh.receiveShadow = true;
    this.blades.mesh.renderOrder = ORDER.grass;
    this.group.add(this.blades.mesh);
  }
  private sown(count: number): Blade[] {
    const rng = new Rng(77), out: Blade[] = [];
    for (let k = 1; out.length < count; k++) {
      const tx = ((0.5 + k * 0.7548776662466927) % 1) * PATCH + (rng.next() - 0.5) * 0.7, tz = ((0.5 + k * 0.5698402909980532) % 1) * PATCH + (rng.next() - 0.5) * 0.7, size = 3 + rng.int(4), spread = 0.035 + rng.next() * 0.075;
      for (let i = 0; i < size && out.length < count; i++) {
        const a = rng.next() * Math.PI * 2, r = Math.sqrt(rng.next()) * spread;
        out.push([tx + Math.cos(a) * r, tz + Math.sin(a) * r, (out.length + 0.5) / count, rng.next(), (a + (rng.next() - 0.5) * 1.2) / (Math.PI * 2)]);
      }
    }
    return out;
  }
  update(cam: THREE.PerspectiveCamera) {
    const { blades } = this;
    if (!blades) return;
    const { x, z } = cam.position, { lift } = this.field, reach = Math.min(this.field.reach, this.base * (1 + 1.3 * Math.max(0, 1 - this.field.zoom))), on = lift < reach, zoom = this.zoomed.value = Math.max(0.12, farness(cam.fov, this.tier));
    this.group.visible = on;
    this.stats.grass = 0;
    if (!on) return;
    this.field.uniforms.uReach.value = reach;
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    blades.begin();
    this.scan(PATCH, x, z, lift, reach, (px, pz, d) => {
      if (!this.field.grows(px, pz, PATCH)) return;
      const hash = hashOf(px, pz);
      if (d * zoom >= QUARTERED) { blades.put(WHOLE, px, pz, hash, d, d * zoom); return; }
      const corners = CORNERS[turnOf(hash)], y = this.box.min.y, top = this.box.max.y;
      for (let q = 0; q < 4; q++) {
        const qx = px + HALF * corners[q][0], qz = pz + HALF * corners[q][1], near = Math.hypot(Math.max(qx - x, 0, x - qx - HALF), Math.max(qz - z, 0, z - qz - HALF), lift);
        this.box.min.set(qx - 0.5, y, qz - 0.5);
        this.box.max.set(qx + HALF + 0.5, top, qz + HALF + 0.5);
        if (this.frustum.intersectsBox(this.box) && this.field.grows(qx, qz, HALF)) blades.put(q, px, pz, hash, near, near * zoom);
      }
    });
    this.stats.grass = blades.end();
  }
  private scan(size: number, x: number, z: number, lift: number, reach: number, f: (px: number, pz: number, d: number) => void) {
    const n = Math.ceil(reach / size), ci = Math.floor(x / size), cj = Math.floor(z / size);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const px = (ci + i) * size, pz = (cj + j) * size, dx = Math.max(px - x, 0, x - px - size), dz = Math.max(pz - z, 0, z - pz - size), d = Math.hypot(dx, dz, lift);
      if (d > reach) continue;
      const h = this.map.height(px + size / 2, pz + size / 2), tilt = size * 0.6 + 1;
      this.box.min.set(px - 0.5, h - tilt, pz - 0.5);
      this.box.max.set(px + size + 0.5, h + tilt, pz + size + 0.5);
      if (this.frustum.intersectsBox(this.box)) f(px, pz, d);
    }
  }
  dispose() { this.blades?.dispose(); }
}
