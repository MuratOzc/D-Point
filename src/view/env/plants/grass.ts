import * as THREE from 'three';
import { ORDER } from '../order.ts';
import { Rng } from '../../../core/math.ts';
import type { GameMap } from '../../../world/map.ts';
import type { Quality } from '../../gpu/quality.ts';
import { letGo } from '../../gpu/send.ts';
import type { GrassLook } from '../maps/index.ts';
import { FIELD_GLSL, Field } from '../props/field.ts';
import { after, patchMaterial } from './foliageMaterial.ts';
import type { Trample } from './trample.ts';

const PATCH = 8, MAX_PATCHES = 1200, FULL = 8, SPARSE = 1.45, PER_M2 = 700;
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
    let v = after(s.vertexShader, 'common', `${FIELD_GLSL}\nattribute vec4 aBlade, iPatch; attribute float aSteps; uniform vec4 uHabit; uniform vec2 uSize; uniform mat4 uPaint; ${PRELIT}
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
    v = v.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );');
    v = v.replace('void main() {', /* glsl */`void main() {
      vec2 root = gPlace( position.xz, iPatch );
      float lod = length( vec3( root.x - uEye.x, uLift, root.y - uEye.z ) ) * uZoom, keep = pow( ${FULL}.0 / max( ${FULL}.0, lod ), ${SPARSE} );
      if ( aBlade.y > keep ) { gl_Position = vec4( 0.0, 0.0, -9.0, 1.0 ); return; }
      float t = position.y, rnd = aBlade.z, seed = gHash( root * 7.3 ), code = gCrop( root + ( seed - 0.5 ) * 0.8 * uCell.x );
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
      float ang = ( aBlade.w + iPatch.w ) * 6.2831853;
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

interface Layer { mesh: THREE.Mesh; inst: THREE.InstancedBufferAttribute; n: number; from: number; }

export class Grass {
  readonly group = new THREE.Group();
  readonly stats = { grass: 0 };
  private readonly field: Field;
  private readonly map: GameMap;
  private readonly base: number;
  private readonly layers: Layer[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly box = new THREE.Box3();
  constructor(map: GameMap, q: Quality, field: Field, trample: Trample, look: GrassLook | null = MEADOW) {
    this.map = map;
    this.field = field;
    this.base = Math.min(field.reach, q.tier === 'ultra' ? 150 : q.tier === 'high' ? 130 : 90);
    if (q.grass <= 0 || !look) return;
    const { low, tip, dryLow, dryTip } = look, row = (c: readonly number[] | undefined, w: number) => [...(c ?? [0, 0, 0]), w];
    const u = {
      ...field.uniforms, ...trample.uniforms, uHabit: { value: new THREE.Vector4(...HABIT[look.species]) }, uSize: { value: new THREE.Vector2(look.height, 1) },
      uPaint: { value: new THREE.Matrix4().fromArray([...row(low, low ? 1 : 0), ...row(tip ?? low, 0), ...row(dryLow ?? low, 0), ...row(dryTip ?? tip ?? low, 0)]) },
    };
    const blades = bladeMaterial(u), full = this.blades(Math.round(PER_M2 * q.grass * look.density * PATCH * PATCH));
    const models = new Map<number, THREE.InstancedBufferGeometry>();
    for (const [from, steps] of STEPS) {
      const count = Math.ceil(full.length * share(from)), model = models.get(steps) ?? this.bladePatch(full, count, steps), g = new THREE.InstancedBufferGeometry();
      models.set(steps, model);
      for (const [name, a] of Object.entries(model.attributes)) g.setAttribute(name, a);
      g.setIndex(model.index);
      g.setDrawRange(0, count * (steps * 2 - 1) * 3);
      this.layers.push(this.layer(g, blades, from));
    }
    this.mats.push(blades);
  }
  private layer(g: THREE.InstancedBufferGeometry, m: THREE.Material, from: number): Layer {
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PATCHES * 4), 4).setUsage(THREE.DynamicDrawUsage), mesh = new THREE.Mesh(g, m);
    g.setAttribute('iPatch', inst);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(PATCH / 2, 0.5, PATCH / 2), PATCH);
    g.instanceCount = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = ORDER.grass;
    this.group.add(mesh);
    return { mesh, inst, n: 0, from };
  }
  private blades(count: number): [number, number, number, number, number][] {
    const rng = new Rng(77), out: [number, number, number, number, number][] = [];
    for (let k = 1; out.length < count; k++) {
      const tx = ((0.5 + k * 0.7548776662466927) % 1) * PATCH + (rng.next() - 0.5) * 0.7, tz = ((0.5 + k * 0.5698402909980532) % 1) * PATCH + (rng.next() - 0.5) * 0.7, size = 3 + rng.int(4), spread = 0.035 + rng.next() * 0.075;
      for (let i = 0; i < size && out.length < count; i++) {
        const a = rng.next() * Math.PI * 2, r = Math.sqrt(rng.next()) * spread;
        out.push([tx + Math.cos(a) * r, tz + Math.sin(a) * r, (out.length + 0.5) / count, rng.next(), (a + (rng.next() - 0.5) * 1.2) / (Math.PI * 2)]);
      }
    }
    return out;
  }
  private bladePatch(blades: readonly [number, number, number, number, number][], count: number, steps: number) {
    const verts = steps * 2 + 1, pos = new Float32Array(count * verts * 3), bl = new Float32Array(count * verts * 4), idx = new Uint32Array(count * (steps * 2 - 1) * 3);
    let p = 0, b = 0, k = 0;
    for (let i = 0; i < count; i++) {
      const [x, z, rank, rnd, turn] = blades[i], o = i * verts;
      for (let n = 0; n < verts; n++) {
        pos[p++] = x; pos[p++] = (n >> 1) / steps; pos[p++] = z;
        bl[b++] = n === steps * 2 ? 0 : (n & 1) * 2 - 1; bl[b++] = rank; bl[b++] = rnd; bl[b++] = turn;
      }
      for (let n = 0; n < steps * 2 - 1; n++) { idx[k++] = o + n; idx[k++] = o + n + 1 + (n & 1); idx[k++] = o + n + 2 - (n & 1); }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aBlade', new THREE.BufferAttribute(bl, 4));
    g.setAttribute('aSteps', new THREE.BufferAttribute(new Float32Array(count * verts).fill(steps), 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    for (const a of [...Object.values(g.attributes), g.index!]) letGo(a as THREE.BufferAttribute);
    return g;
  }
  update(cam: THREE.PerspectiveCamera) {
    if (!this.layers.length) return;
    const { x, z } = cam.position, { zoom, lift } = this.field, reach = Math.min(this.field.reach, this.base * (1 + 1.3 * Math.max(0, 1 - zoom))), on = lift < reach;
    this.group.visible = on;
    this.stats.grass = 0;
    if (!on) return;
    this.field.uniforms.uReach.value = reach;
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const l of this.layers) l.n = 0;
    this.scan(PATCH, x, z, lift, reach, (px, pz, d) => {
      if (!this.field.grows(px, pz, PATCH)) return;
      const k = d * zoom;
      let l = this.layers.length - 1;
      while (l > 0 && k < this.layers[l].from) l--;
      this.put(this.layers[l], px, pz, PATCH);
    });
    for (const l of this.layers) {
      (l.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = l.n;
      l.mesh.visible = l.n > 0;
      l.inst.clearUpdateRanges();
      if (l.n) { l.inst.addUpdateRange(0, l.n * 4); l.inst.needsUpdate = true; }
      this.stats.grass += l.n;
    }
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
  private put(l: Layer, px: number, pz: number, size: number) {
    if (l.n >= MAX_PATCHES) return;
    const i = Math.round(px / size), j = Math.round(pz / size), h = Math.imul(i, 73856093) ^ Math.imul(j, 19349663), turn = (h >>> 5) & 3, o = l.n++ * 4, a = l.inst.array;
    a[o] = px + (turn === 1 || turn === 2 ? size : 0);
    a[o + 1] = pz + (turn === 2 || turn === 3 ? size : 0);
    a[o + 2] = turn;
    a[o + 3] = ((h >>> 9) & 255) / 255;
  }
  dispose() {
    for (const c of this.group.children) (c as THREE.Mesh).geometry.dispose();
    for (const m of this.mats) m.dispose();
  }
}
