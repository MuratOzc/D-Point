import * as THREE from 'three';
import { COPY_GLSL } from '../../gpu/copies.ts';
import { AIR_GLSL, atmo } from '../air.ts';
import { FOG_FRAGMENT, FOG_PARS_FRAGMENT, FOG_PARS_VERTEX, FOG_VERTEX } from './fogGlsl.ts';
import { OPEN_HERE, OPEN_LIGHT, openBox, openMap } from './skylight.ts';
import { HULL_LIGHT, hullBoxes } from './hulls.ts';
import { CSM_LEGACY, CSM_PARS, csm, lightBox, lightMap, lightPlane, sunShadowMap } from './sunlight.ts';
import { WET, WET_PARS } from './wetGlsl.ts';

const LITE = /* glsl */ `
#ifdef HD_LITE
  void RE_Direct_Lite( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    vec3 light = saturate( dot( geometryNormal, directLight.direction ) ) * RECIPROCAL_PI * directLight.color;
    reflectedLight.directDiffuse += light * material.diffuseColor;
    if ( material.roughness > 0.8 ) return;
    vec3 h = normalize( directLight.direction + geometryViewDir );
    float a = material.roughness * material.roughness, nh = saturate( dot( geometryNormal, h ) ), lh = saturate( dot( directLight.direction, h ) ), d = nh * nh * ( a * a - 1.0 ) + 1.00001;
    reflectedLight.directSpecular += light * material.specularColor * ( a * a / ( d * d * max( 0.1, lh * lh ) * ( a * 4.0 + 2.0 ) ) );
  }
  void RE_IndirectSpecular_Lite( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
    vec2 k = DFGApprox( geometryNormal, geometryViewDir, material.roughness );
    reflectedLight.indirectSpecular += radiance * ( material.specularColor * k.x + k.y );
    reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseColor;
  }
  #define RE_Direct_Physical RE_Direct_Lite
  #undef RE_IndirectSpecular
  #define RE_IndirectSpecular RE_IndirectSpecular_Lite
#endif`;

/** Must stand in front of everything that reads a picture. */
const FINER = /* glsl */ `${AIR_GLSL}
#undef texture2D
#define texture2D( s, p ) texture( s, p )
#define texture( s, p ) texture( s, p, airBias )
#define textureGrad( s, p, x, y ) textureGrad( s, p, ( x ) * exp2( airBias ), ( y ) * exp2( airBias ) )
#define fwidth( v ) ( fwidth( v ) * exp2( airBias ) )
`;

const swap = (src: string, from: string, to: string) => {
  if (!src.includes(from)) throw new Error(`three.js shader chunk changed: ${from.slice(0, 60)}`);
  return src.replace(from, to);
};

let installed = false;
/** Must run before any material compiles. */
export function installChunks(): void {
  if (installed) return;
  installed = true;
  const c = THREE.ShaderChunk as unknown as Record<string, string>;
  c.batching_pars_vertex = `${swap(c.batching_pars_vertex, 'float getIndirectIndex(', 'float hdListed(')}${COPY_GLSL}`;
  c.fog_pars_vertex = FOG_PARS_VERTEX;
  c.fog_vertex = FOG_VERTEX;
  c.fog_pars_fragment = FOG_PARS_FRAGMENT;
  c.fog_fragment = FOG_FRAGMENT;
  c.shadowmap_pars_fragment = swap(
    `${CSM_PARS}\n${c.shadowmap_pars_fragment}`,
    'float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {',
    `${CSM_LEGACY}
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		#if NUM_DIR_LIGHT_SHADOWS > 0
		if ( shadowRadius < 0.0 ) return hdCascadesPacked( shadowMap, shadowCoord.xyz, cross( uCsm[ 4 ].xyz, uCsm[ 5 ].xyz ) );
		#endif`,
  );
  const call = 'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
  const line = `directLight.color *= ( directLight.visible && receiveShadow ) ? ${call} : 1.0;`;
  c.lights_fragment_begin = swap(c.lights_fragment_begin, line, `
		#if defined( HD_SUN ) && defined( USE_FOG )
			#ifdef HD_BACKLIT
				if ( receiveShadow ) directLight.color *= hdSunShadow( vDirectionalShadowCoord[ i ].xyz, inverseTransformDirection( nonPerturbedNormal, viewMatrix ), vFogRel + cameraPosition, cross( uCsm[ 4 ].xyz, uCsm[ 5 ].xyz ) );
			#else
				if ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) directLight.color *= hdSunShadow( vDirectionalShadowCoord[ i ].xyz, inverseTransformDirection( nonPerturbedNormal, viewMatrix ), vFogRel + cameraPosition, cross( uCsm[ 4 ].xyz, uCsm[ 5 ].xyz ) );
			#endif
		#else
			${line}
		#endif`);
  c.lights_fragment_begin = swap(c.lights_fragment_begin, 'getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
		#if defined( HD_SUN ) && defined( USE_FOG ) && ( !defined( USE_SHADOWMAP ) || NUM_DIR_LIGHT_SHADOWS == 0 )
			#ifdef HD_BACKLIT
				directLight.color *= hdFarSun( vFogRel + cameraPosition, airSunDir );
			#else
				if ( dot( geometryNormal, directLight.direction ) > 0.0 ) directLight.color *= hdFarSun( vFogRel + cameraPosition, airSunDir );
			#endif
		#endif`);
  const lamp = 'getPointLightInfo( pointLight, geometryPosition, directLight );', [sun, lamps] = c.lights_fragment_begin.split(lamp) as [string, string];
  c.lights_fragment_begin = `${sun}${lamp}${swap(lamps, 'RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,')}`;
  c.lights_fragment_maps = swap(c.lights_fragment_maps, 'iblIrradiance += getIBLIrradiance( geometryNormal );', `
		#ifdef USE_FOG
			if ( uAtmo[ 0 ].y == 0.0 ) iblIrradiance += getIBLIrradiance( geometryNormal );
		#else
			iblIrradiance += getIBLIrradiance( geometryNormal );
		#endif`);
  c.lights_fragment_maps = swap(c.lights_fragment_maps, 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
		#if defined( HD_LITE ) && defined( USE_FOG )
			radiance += airSky * RECIPROCAL_PI * envMapIntensity * mix( 0.3, 1.1, smoothstep( - 0.3, 0.5, dot( reflect( - geometryViewDir, geometryNormal ), viewMatrix[ 1 ].xyz ) ) );
		#else
			radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
		#endif`);
  c.lights_fragment_maps += OPEN_LIGHT + HULL_LIGHT;
  c.clipping_planes_fragment += OPEN_HERE;
  c.lights_physical_fragment = `${WET}\n${c.lights_physical_fragment}`;
  c.lights_physical_pars_fragment = `${WET_PARS}\n${c.lights_physical_pars_fragment}\n${LITE}`;

  (THREE.UniformsLib.fog as Record<string, THREE.IUniform>).uAtmo = { value: atmo };
  (THREE.UniformsLib.lights as Record<string, THREE.IUniform>).uCsm = { value: csm };
  for (const s of Object.values(THREE.ShaderLib)) {
    const u = s.uniforms as Record<string, THREE.IUniform>;
    if (u.fogColor) u.uAtmo = { value: atmo };
    if (u.directionalLights) u.uCsm = { value: csm };
  }
}

const patched = new WeakSet<THREE.Material>();
export function adoptMaterial(m: THREE.Material, taps: number, snow: boolean, lite: boolean): void {
  const lit = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial || (m as THREE.MeshLambertMaterial).isMeshLambertMaterial
    || (m as THREE.MeshPhongMaterial).isMeshPhongMaterial || (m as THREE.MeshToonMaterial).isMeshToonMaterial || (m as THREE.ShaderMaterial).lights === true;
  const d = (m.defines ??= {}) as Record<string, unknown>;
  const want: Record<string, unknown> = {};
  if (m.blending === THREE.AdditiveBlending || 'FOG_ADDITIVE' in d) want.FOG_ADDITIVE = d.FOG_ADDITIVE ?? '';
  if (lit) {
    want.HD_SUN = taps;
    if (lite) want.HD_LITE = '';
    if (!m.userData.dry) want.HD_WET = '';
    if (snow && !m.userData.dry) want.HD_SNOW = '';
    if (m.userData.puddles && !lite) want.HD_PUDDLES = '';
    if (m.userData.backlit) want.HD_BACKLIT = '';
  }
  let dirty = false;
  for (const k of ['FOG_ADDITIVE', 'HD_SUN', 'HD_LITE', 'HD_WET', 'HD_SNOW', 'HD_PUDDLES', 'HD_BACKLIT']) {
    if (d[k] === want[k]) continue;
    dirty = true;
    if (k in want) d[k] = want[k]; else delete d[k];
  }
  if (lit && !patched.has(m)) {
    patched.add(m);
    dirty = true;
    const compile = m.onBeforeCompile, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
    m.onBeforeCompile = (s, r) => {
      compile.call(m, s, r);
      if (m.defines!.HD_SUN === 1 && !('HD_LITE' in m.defines!)) s.fragmentShader = FINER + s.fragmentShader;
      Object.assign(s.uniforms, { hdSunMap: sunShadowMap, hdLightMap: lightMap, hdLightBox: lightBox, hdLightPlane: lightPlane, hdOpenMap: openMap, uOpen: { value: openBox }, uHull: { value: hullBoxes } });
    };
    m.customProgramCacheKey = () => `${key ? key.call(m) : compile.toString()}|hd`;
  }
  if (dirty) m.needsUpdate = true;
}
