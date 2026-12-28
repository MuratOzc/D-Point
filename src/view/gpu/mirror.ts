import * as THREE from 'three';
import { FS_VERT, draw, target } from '../env/sky/gpu.ts';
import { DEPTH_GLSL } from './depth.ts';

export const mirror = { tMirror: { value: null as THREE.Texture | null }, uMirrorVP: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uMirrorTurn: { value: 0 } };

export const MIRROR_GLSL = /* glsl */ `
uniform highp sampler2D tMirror;
uniform highp mat4 uMirrorVP;
uniform float uMirrorOn, uMirrorTurn;
vec3 mirrorSpot( vec3 p ) { vec4 c = uMirrorVP * vec4( p, 1.0 ); return vec3( c.xy / c.w * 0.5 + 0.5, c.w ); }
vec4 mirrorAt( vec3 from, vec3 dir, float away ) {
  if ( uMirrorOn < 0.5 ) return vec4( 0.0 );
  vec2 size = vec2( textureSize( tMirror, 0 ) );
  // Where many pictures become one, each looks at a few places of its own.
  bool few = uMirrorTurn > 0.0;
  float grow = few ? 1.42 : 1.17, t = ( 0.2 + away * 0.01 ) * ( few ? pow( grow, fract( 52.9829189 * fract( dot( gl_FragCoord.xy + uMirrorTurn * 5.588238, vec2( 0.06711056, 0.00583715 ) ) ) ) ) : 1.0 ), was = 0.0;
  for ( int i = few ? 25 : 0; i < 46; i ++ ) {
    vec3 s = mirrorSpot( from + dir * t );
    if ( s.z < 0.1 || max( abs( s.x - 0.5 ), abs( s.y - 0.5 ) ) > 0.5 ) break;
    if ( s.z > texelFetch( tMirror, ivec2( s.xy * size ), 0 ).a ) {
      float a = was, b = t;
      for ( int k = 0; k < 6; k ++ ) {
        float m = 0.5 * ( a + b );
        s = mirrorSpot( from + dir * m );
        if ( s.z > texelFetch( tMirror, ivec2( s.xy * size ), 0 ).a ) b = m; else a = m;
      }
      s = mirrorSpot( from + dir * b );
      if ( s.z - texelFetch( tMirror, ivec2( s.xy * size ), 0 ).a < 0.4 + 0.04 * s.z ) {
        vec2 rim = min( s.xy, 1.0 - s.xy );
        return vec4( textureLod( tMirror, s.xy, 0.0 ).rgb, smoothstep( 0.0, 0.06, min( rim.x, rim.y ) ) );
      }
    }
    was = t;
    t *= grow;
  }
  return vec4( 0.0 );
}
`;

export class Mirror {
  private readonly sheet = target(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  readonly mat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, uniforms: { tex: { value: null }, depthTex: { value: null }, lens: { value: new THREE.Vector2() } },
    fragmentShader: /* glsl */ `${DEPTH_GLSL}
varying vec2 vUv;uniform sampler2D tex;uniform highp sampler2D depthTex;uniform vec2 lens;
void main(){
  float z=texture2D(depthTex,vUv).r;
  gl_FragColor=vec4(min(texture2D(tex,vUv).rgb,vec3(60.)),hdSky(z,lens)?6e4:min(hdEyeZ(z,lens),6e4));
}`,
  });
  setSize(w: number, h: number) { this.sheet.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); mirror.uMirrorOn.value = 0; }
  keep(r: THREE.WebGLRenderer, cam: THREE.Camera, picture: THREE.Texture, depth: THREE.Texture, lens: THREE.Vector2) {
    const u = this.mat.uniforms;
    u.tex.value = picture; u.depthTex.value = depth; (u.lens.value as THREE.Vector2).copy(lens);
    draw(r, this.mat, this.sheet);
    mirror.tMirror.value = this.sheet.texture;
    mirror.uMirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
  /** Only the main view may look into it. */
  open(on: boolean) { mirror.uMirrorOn.value = on && mirror.tMirror.value === this.sheet.texture ? 1 : 0; }
  dispose() {
    if (mirror.tMirror.value === this.sheet.texture) { mirror.tMirror.value = null; mirror.uMirrorOn.value = 0; }
    this.sheet.dispose();
    this.mat.dispose();
  }
}
