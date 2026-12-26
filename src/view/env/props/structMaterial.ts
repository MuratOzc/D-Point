import * as THREE from 'three';
import { GRAIN_GLSL, grainMap } from '../../gpu/grain.ts';
import { shared, surfaceColor, surfaceLayer, surfaceNormal } from './assets.ts';
import { DITHER_GLSL, after, before, patchMaterial } from '../plants/foliageMaterial.ts';
import { pressable, strips, type Strips } from './press.ts';

const VARY = 'varying vec2 vSuv; varying vec4 vSd; varying vec3 vSc; varying vec3 vOp; varying vec3 vOn; varying vec3 vWp; varying vec3 vWn;';

const FADE_PARS = 'varying float vFade;', FADE = /* glsl */`
#ifdef USE_BATCHING_COLOR
{
  int fi = int( getIndirectIndex( gl_DrawID ) ), fw = textureSize( batchingColorTexture, 0 ).x;
  vFade = texelFetch( batchingColorTexture, ivec2( fi % fw, fi / fw ), 0 ).a;
}
#else
  vFade = 1.0;
#endif`, HIDE = 'if ( faded( vFade ) ) discard;';
export const keep = (share: number, next: boolean): number => (next ? 3 - share : share);

export function makeStructMaterial(flat: Strips = strips(1)): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = 'structure';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, { tSur: { value: surfaceColor }, tSurN: { value: surfaceNormal }, uEye: shared.uEye, tGrain: grainMap });
    pressable(s, flat);
    s.vertexShader = after(after(s.vertexShader, 'common', `${VARY}\n${FADE_PARS}\nattribute vec4 aDat; attribute vec4 aTint;`), 'begin_vertex', /* glsl */`${FADE}
{
  #if defined( USE_BATCHING )
    mat4 pm = batchingMatrix;
  #elif defined( USE_INSTANCING )
    mat4 pm = instanceMatrix;
  #else
    mat4 pm = mat4( 1.0 );
  #endif
  vec3 sc = vec3( length( pm[ 0 ].xyz ), length( pm[ 1 ].xyz ), length( pm[ 2 ].xyz ) );
  vOp = position * sc; vOn = normal.xyz / sc; vSuv = uv;
  vWp = ( modelMatrix * pm * vec4( position, 1.0 ) ).xyz;
  vWn = mat3( modelMatrix ) * mat3( pm ) * ( normal.xyz / ( sc * sc ) );
  vSd = vec4( aDat.x, aDat.y / 255.0, aDat.z, aDat.w ); vSc = 4.0 * aTint.rgb * aTint.rgb;
}`);
    let f = after(s.fragmentShader, 'common', `${VARY}\n${FADE_PARS}\n${DITHER_GLSL}\n#define HD_BARE step( 127.0, vSd.w )\nuniform sampler2DArray tSur, tSurN;\n${GRAIN_GLSL}`);
    f = after(f, 'map_fragment', /* glsl */`
      ${HIDE}
      float sl = floor( vSd.x + 0.5 );
      bool tri = vSd.z > 230.0;
      vec4 sn; vec3 sw = vec3( 0.0 ), sco; vec2 sx, sy, sz;
      #ifdef HD_LITE
      vec3 ax = abs( vOn ), at = vOp * 0.36;
      sco = texture( tSur, vec3( ! tri ? vSuv : ax.y > max( ax.x, ax.z ) ? at.xz : ax.x > ax.z ? at.zy : at.xy, sl ) ).rgb;
      sn = vec4( 0.5, 0.5, 0.8, 1.0 );
      #else
      if ( tri ) {
        sw = pow( abs( normalize( vOn ) ), vec3( 5.0 ) ); sw /= sw.x + sw.y + sw.z;
        float k = 0.36;
        sx = vOp.zy * k; sy = vOp.xz * k + 0.31; sz = vOp.xy * k + 0.67;
        sco = texture( tSur, vec3( sx, sl ) ).rgb * sw.x + texture( tSur, vec3( sy, sl ) ).rgb * sw.y + texture( tSur, vec3( sz, sl ) ).rgb * sw.z;
        sn = texture( tSurN, vec3( sx, sl ) ).agrb * sw.x + texture( tSurN, vec3( sy, sl ) ).agrb * sw.y + texture( tSurN, vec3( sz, sl ) ).agrb * sw.z;
      } else {
        sco = texture( tSur, vec3( vSuv, sl ) ).rgb;
        sn = texture( tSurN, vec3( vSuv, sl ) ).agrb;
      }
      #endif
      vec3 wn = normalize( vWn );
      float nLow = vn( vWp * vec3( 0.32, 0.45, 0.32 ) ), sideways = 1.0 - abs( wn.y );
      #ifdef HD_LITE
      float nMid = nLow, streak = 0.0;
      #else
      float nMid = vn( vWp * vec3( 1.7, 1.1, 1.7 ) ), streak = vn( vec3( vWp.x * 2.6, vWp.y * 0.22, vWp.z * 2.6 ) );
      #endif
      sco *= vSc * mix( 0.84, 1.12, nLow ) * mix( 0.93, 1.05, nMid );
      sco *= 1.0 - sideways * 0.26 * smoothstep( 0.45, 0.95, streak ) * ( 0.4 + 0.6 * nLow );
      float low = vOp.y;
      float dirt = tri ? 0.0 : exp( - max( low, 0.0 ) * 1.5 ) * smoothstep( 0.15, 0.8, nMid * 0.6 + nLow * 0.6 ) * ( 1.0 - HD_BARE );
      sco = mix( sco, vec3( 0.105, 0.085, 0.055 ), dirt * 0.55 );
      float up = smoothstep( 0.35, 0.85, wn.y );
      float moss = up * smoothstep( 0.52, 0.8, nLow * 0.65 + nMid * 0.45 ) * ( sl > 18.5 || vSd.z > 20.0 && ! tri ? 0.0 : sl > 5.5 && sl < 8.5 ? 0.55 : 0.75 ) * ( 1.0 - HD_BARE );
      sco = mix( sco, vec3( 0.075, 0.09, 0.032 ) * ( 0.6 + nMid ), moss * 0.8 );
      float sAo = vSd.y;
      diffuseColor.rgb = sco * mix( 0.62, 1.0, sAo );`);
    f = after(f, 'roughnessmap_fragment', 'roughnessFactor = clamp( mix( sn.b, 1.0, max( dirt, moss ) * 0.7 ) * ( 1.0 - 0.72 * HD_BARE ), 0.06, 1.0 );');
    f = after(f, 'metalnessmap_fragment', 'metalnessFactor = tri ? 0.0 : saturate( vSd.z / 200.0 ) * ( 1.0 - max( dirt, moss ) );');
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`
      {
        vec3 gn = normalize( vNormal );
        vec2 nm = ( sn.xy * 2.0 - 1.0 ) * 1.15;
        nonPerturbedNormal = gn;
        #ifdef HD_LITE
        normal = gn;
        #else
        if ( tri ) {
          vec3 on = normalize( vOn ), d = vec3( 0.0 );
          d.zy += nm * sw.x; d.xz += nm * sw.y; d.xy += nm * sw.z;
          d -= on * dot( on, d );
          vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), o0 = dFdx( vOp ), o1 = dFdy( vOp );
          vec3 r1 = cross( q1, gn ), r0 = cross( gn, q0 );
          float det = dot( q0, r1 );
          vec3 g = ( r1 * dot( o0, d ) + r0 * dot( o1, d ) ) / ( abs( det ) < 1e-9 ? 1e-9 : det );
          normal = normalize( gn + g );
        } else {
          vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition );
          vec2 st0 = dFdx( vSuv ), st1 = dFdy( vSuv );
          vec3 q1p = cross( q1, gn ), q0p = cross( gn, q0 ), T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
          float dt = max( dot( T, T ), dot( B, B ) ), sc2 = inversesqrt( max( dt, 1e-24 ) );
          normal = normalize( gn + ( T * nm.x + B * nm.y ) * sc2 );
        }
        #endif
      }`);
    f = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= sAo; reflectedLight.indirectSpecular *= sAo * mix( 0.4, 1.0, metalnessFactor + ( 1.0 - roughnessFactor ) * 0.7 );');
    s.fragmentShader = f;
  });
  return m;
}

export const BARE = 255;
const BAKED_VARY = `varying vec2 vSuv; varying vec4 vTan; varying vec2 vLay; varying vec3 vOp; varying vec3 vWp; varying vec3 vTone; ${FADE_PARS}\n#ifndef HD_LITE\nvarying vec3 vOt; varying vec3 vOn;\n#endif`;
export interface Sheets { color: THREE.Texture | null; normal: THREE.Texture | null; }
export function makeBakedMaterial(sheets: Sheets = { color: null, normal: null }, flat: Strips = strips(1)): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = 'baked';
  patchMaterial(m, m.name, (s) => {
    Object.assign(s.uniforms, { tSheet: { value: sheets.color }, tSheetN: { value: sheets.normal }, tSur: { value: surfaceColor }, tSurN: { value: surfaceNormal }, tGrain: grainMap });
    pressable(s, flat);
    s.vertexShader = after(after(s.vertexShader, 'common', `${BAKED_VARY}\nattribute vec4 aTan, aTone;`), 'begin_vertex', /* glsl */`${FADE}
{
  #ifdef USE_BATCHING
    mat4 pm = batchingMatrix;
  #else
    mat4 pm = mat4( 1.0 );
  #endif
  vOp = position * vec3( length( pm[ 0 ].xyz ), length( pm[ 1 ].xyz ), length( pm[ 2 ].xyz ) );
  vSuv = uv; vTone = aTone.rgb * aTone.rgb;
  vWp = ( modelMatrix * pm * vec4( position, 1.0 ) ).xyz;
  vLay = vec2( abs( aTan.w ) * 127.0, aTone.w * 255.0 ) - 1.0;
  #ifndef HD_LITE
  vOn = normal; vOt = aTan.xyz;
  #endif
  vTan = vec4( normalize( ( modelViewMatrix * pm * vec4( aTan.xyz, 0.0 ) ).xyz ), sign( aTan.w ) );
}`);
    let f = after(s.fragmentShader, 'common', `${BAKED_VARY}\n#define HD_BARE step( ${BARE - 1.5}, vLay.y )\nuniform sampler2DArray tSheet, tSheetN, tSur, tSurN;\n${DITHER_GLSL}\n${GRAIN_GLSL}`);
    f = after(f, 'map_fragment', /* glsl */`
      ${HIDE}
      vec3 at = vec3( vSuv, floor( vLay.x + 0.5 ) );
      vec4 sco = texture( tSheet, at ), sn = texture( tSheetN, at ).agrb;
      sco.rgb *= vTone; sn.a *= dot( vTone, vec3( 0.3333 ) );
      vec3 over = vec3( 1.0 ), bump = vec3( 0.0 );
      #ifdef HD_LITE
      vec2 fine = vec2( 0.0 );
      #else
      vec3 an = abs( vOn ), px = dFdx( vOp ), py = dFdy( vOp );
      float lay2 = floor( vLay.y + 0.5 ), near = lay2 < 0.0 || HD_BARE > 0.5 ? 0.0 : 1.0 - smoothstep( 0.013, 0.028, min( length( px ), length( py ) ) );
      if ( near > 0.0 ) {
        vec3 w = pow( an, vec3( 5.0 ) ), q = vOp * 0.7, qx = px * 0.7, qy = py * 0.7; w /= w.x + w.y + w.z;
        over = textureGrad( tSur, vec3( q.zy, lay2 ), qx.zy, qy.zy ).rgb * w.x + textureGrad( tSur, vec3( q.xz + 0.31, lay2 ), qx.xz, qy.xz ).rgb * w.y + textureGrad( tSur, vec3( q.xy + 0.67, lay2 ), qx.xy, qy.xy ).rgb * w.z;
        over = mix( vec3( 1.0 ), over / textureLod( tSur, vec3( 0.5, 0.5, lay2 ), 12.0 ).rgb, near * 0.75 );
        bump.zy += ( textureGrad( tSurN, vec3( q.zy, lay2 ), qx.zy, qy.zy ).ag * 2.0 - 1.0 ) * w.x;
        bump.xz += ( textureGrad( tSurN, vec3( q.xz + 0.31, lay2 ), qx.xz, qy.xz ).ag * 2.0 - 1.0 ) * w.y;
        bump.xy += ( textureGrad( tSurN, vec3( q.xy + 0.67, lay2 ), qx.xy, qy.xy ).ag * 2.0 - 1.0 ) * w.z;
        bump *= near * 0.9;
      }
      vec2 fine; {
        vec3 op = vOp * 3.1; px *= 3.1; py *= 3.1;
        float fl = sn.b > 0.5 ? ${surfaceLayer('rust')}.0 : ${surfaceLayer('concrete')}.0;
        vec4 fs = an.y > max( an.x, an.z ) ? textureGrad( tSurN, vec3( op.xz, fl ), px.xz, py.xz ).agrb : an.x > an.z ? textureGrad( tSurN, vec3( op.zy, fl ), px.zy, py.zy ).agrb : textureGrad( tSurN, vec3( op.xy, fl ), px.xy, py.xy ).agrb;
        fine = ( fs.xy * 2.0 - 1.0 ) * mix( 0.12, 0.6, sco.a * sco.a );
      }
      #endif
      float nLow = vn( vWp * vec3( 0.32, 0.45, 0.32 ) );
      #ifdef HD_LITE
      float nMid = nLow;
      #else
      float nMid = vn( vWp * vec3( 1.7, 1.1, 1.7 ) );
      #endif
      float dirt = exp( - max( vOp.y, 0.0 ) * 2.6 ) * smoothstep( 0.2, 0.8, nMid * 0.6 + nLow * 0.6 ) * 0.42;
      diffuseColor.rgb = sco.rgb * over * mix( 0.92, 1.07, nLow ) * ( 1.0 + ( fine.x + fine.y ) * 0.35 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.105, 0.085, 0.055 ), dirt );
      #ifdef USE_FOG
        float dusty = airDust * smoothstep( 0.1, 0.9, inverseTransformDirection( normalize( vNormal ), viewMatrix ).y + nMid * 0.5 ) * 0.6;
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.33, 0.21 ), dusty );
        dirt = max( dirt, dusty );
      #endif
      diffuseColor.rgb *= mix( 0.72, 1.0, sn.a );`);
    f = after(f, 'roughnessmap_fragment', 'roughnessFactor = clamp( mix( sco.a + ( fine.x - fine.y ) * 0.12, 1.0, dirt ), 0.05, 1.0 );');
    f = after(f, 'metalnessmap_fragment', 'metalnessFactor = sn.b * ( 1.0 - dirt );');
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`
      {
        nonPerturbedNormal = normalize( vNormal );
        vec2 nm = sn.xy * 2.0 - 1.0;
        float nz = sqrt( max( 0.0, 1.0 - dot( nm, nm ) ) );
        #ifndef HD_LITE
        nm += fine + vec2( dot( bump, normalize( vOt ) ), dot( bump, cross( normalize( vOn ), normalize( vOt ) ) ) * vTan.w );
        #endif
        normal = normalize( vTan.xyz * nm.x + cross( vNormal, vTan.xyz ) * ( vTan.w * nm.y ) + vNormal * nz );
      }`);
    f = after(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= sn.a; reflectedLight.indirectSpecular *= sn.a * mix( 0.4, 1.0, metalnessFactor + ( 1.0 - roughnessFactor ) * 0.7 );');
    s.fragmentShader = f;
  });
  return m;
}

export function makePaneMaterial(flat: Strips = strips(1)): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x0c1512, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false });
  m.name = 'pane';
  patchMaterial(m, m.name, (s) => {
    pressable(s, flat);
    s.vertexShader = after(after(s.vertexShader, 'common', FADE_PARS), 'begin_vertex', FADE);
    s.fragmentShader = before(after(after(s.fragmentShader, 'common', `${FADE_PARS}\n${DITHER_GLSL}`), 'map_fragment', HIDE), 'opaque_fragment', 'outgoingLight = totalDiffuse + totalSpecular / diffuseColor.a;');
  });
  return m;
}
