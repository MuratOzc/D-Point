import * as THREE from 'three';
import { grainMap } from '../../gpu/grain.ts';
import { after, patchMaterial } from '../patch.ts';
import { VARY, shade } from './facade.ts';
import { FORM_GLSL } from './forms.ts';
import type { HouseUniforms } from './material.ts';
import { LAYER_SIZES } from './surfaces.ts';

const looseUniforms = (u: HouseUniforms): object => ({ tSur: u.tSur, tSurN: u.tSurN, uAt: u.uAt, tHouse: u.tHouse, uEye: u.uEye, tGrain: grainMap, uSize: { value: LAYER_SIZES } });
export function makeChunkMaterial(u: HouseUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = 'houseChunk';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, looseUniforms(u));
    s.vertexShader = after(after(s.vertexShader, 'common', `${VARY}\nvarying vec4 vBox; varying vec3 vWide;\nuniform highp sampler2D tHouse;\n${FORM_GLSL}`), 'begin_vertex', /* glsl */`
{
  vec3 size = vec3( length( instanceMatrix[ 0 ].xyz ), length( instanceMatrix[ 1 ].xyz ), length( instanceMatrix[ 2 ].xyz ) );
  transformed = crooked( position );
  bool tongue = aForm.x > 19.5, slab = aForm.x > 1.5 && ! tongue, whole = aHue.w < - 0.5, lying = ! slab && size.y < 0.4 * min( size.x, size.z );
  bool skin = whole || tongue || ( slab ? normal.z > 0.5 : lying ? abs( normal.y ) > 0.5 : abs( normal.z ) > 0.5 );
  float code = whole ? - 1.0 - aHue.w : aHue.w, metal = floor( code / 8.0 ), slot = code - metal * 8.0;
  int house = int( abs( aLook.w ) - 0.5 );
  vec3 own = slot < 0.5 || slot > 4.5 ? vec3( 1.0 ) : texelFetch( tHouse, ivec2( int( slot ), house ), 0 ).rgb, at = transformed * size;
  float tone = mix( 0.8, 1.12, ch( 3.0 ) );
  vSc = whole ? aHue.rgb * own * tone * tone : skin ? aHue.rgb * own : vec3( tone );
  vSd = vec4( skin ? aLook.x : aLook.y, 1.0, whole ? 255.0 : skin ? metal * 2.0 : 255.0, aLook.y );
  vSuv = vec3( ( lying ? at.xz : at.xy ) + aLook.z * 7.0, slab && skin ? max( 0.0, aForm.y * 0.5 + 0.3 * ch( 81.0 ) - 0.16 ) : 0.0 );
  vRo = vec4( 0.0 );
  vBox = vec4( position.xy, aForm.y, aForm.x > 19.5 ? - 1.0 : whole ? 1.0 : 0.0 );
  if ( whole ) vBox.z = position.z; vWide = aForm.x < 0.5 ? size : vec3( 0.0 );
  vOp = at + aLook.z * vec3( 13.0, 40.0, 29.0 ); vOn = normal;
  #ifndef HD_LITE
  vWp = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
  #endif
  vWn = mat3( modelMatrix ) * mat3( instanceMatrix ) * ( normal / ( size * size ) );
}`);
    shade(s);
    s.fragmentShader = after(s.fragmentShader, 'common', 'varying vec4 vBox; varying vec3 vWide;').replace('diffuseColor.rgb = sco * mix( 0.55, 1.0, sAo );', /* glsl */`
  if ( vBox.w < - 0.5 ) {
    bright = max( smoothstep( 0.7, 0.96, vBox.z + 0.3 * ( vn( vOp * 21.0 ) - 0.5 ) ), smoothstep( 0.86, 0.97, abs( vBox.x ) / ( 1.0 - 0.9 * pow( vBox.z, 1.6 ) ) + 0.1 * ( vn( vOp * 33.0 ) - 0.5 ) ) );
    sco = mix( sco * 0.8, vec3( 0.4, 0.4, 0.41 ), bright );
    sn.z = mix( sn.z, 0.34, bright );
  }
  #ifndef HD_LITE
  if ( vBox.w > 0.5 ) {
    float near = 1.0 - smoothstep( 14.0, 34.0, distance( vWp, uEye ) ), rough = vn( vOp * 19.0 ) * 0.6 + vn( vOp * 47.0 ) * 0.4;
    vec3 rim = ( 1.0 - abs( vBox.xyz ) ) * vWide + step( 0.5, abs( on ) ) * 9.0;
    float worn = vWide.x > 0.0 ? 1.0 - smoothstep( 0.0, 0.014, min( rim.x, min( rim.y, rim.z ) ) - 0.012 * ( rough - 0.35 ) ) : 0.0;
    sco *= 1.0 + near * ( ( rough - 0.5 ) * 0.55 - 0.5 * smoothstep( 0.6, 1.0, vn( vOp * 74.0 + 5.0 ) ) + 0.2 * worn );
    sn.xy += near * 0.34 * ( vec2( vn( vOp * 38.0 ), vn( vOp * 38.0 + 17.0 ) ) - 0.5 ) * ( 1.0 + 1.6 * worn );
  }
  #endif
  diffuseColor.rgb = sco * mix( 0.55, 1.0, sAo );`);
  });
  return m;
}
export function makeBedMaterial(u: HouseUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = 'houseBed';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, looseUniforms(u));
    s.vertexShader = after(after(s.vertexShader, 'common', `${VARY}\nattribute vec4 aBed;\nattribute vec2 aLay;\nvarying float vRim;`), 'begin_vertex', /* glsl */`
{
  vSc = aBed.rgb;
  vRim = aBed.w;
  vSd = vec4( aLay.x, 1.0, 0.0, aLay.y );
  vSuv = vec3( position.xz * 1.7, 0.26 );
  vRo = vec4( 0.0 );
  vOp = position; vOn = normal; vWn = normal;
  #ifndef HD_LITE
  vWp = position;
  #endif
}`);
    shade(s);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vRim;\nvoid main() {\n  if ( vRim > 0.42 + 0.34 * vn( vOp * 2.7 ) + 0.34 * vn( vOp * 13.0 ) ) discard;');
  });
  return m;
}
export function makeChunkDepthMaterial(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.name = 'houseChunkDepth';
  patchMaterial(m, m.name, (s) => { s.vertexShader = after(after(s.vertexShader, 'common', FORM_GLSL), 'begin_vertex', 'transformed = crooked( position );'); });
  return m;
}
