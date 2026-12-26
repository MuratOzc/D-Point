import * as THREE from 'three';
import { ETC2_MAIN } from './etc2.ts';
import type { Pieces } from './pieces.ts';

interface Format { name: 's3tc' | 'etc2'; three: THREE.CompressedPixelFormat; plain: number; srgb: number; }
const S3TC: Format = { name: 's3tc', three: THREE.RGBA_S3TC_DXT5_Format, plain: 0x83f3, srgb: 0x8c4f }, ETC2: Format = { name: 'etc2', three: THREE.RGBA_ETC2_EAC_Format, plain: 0x9278, srgb: 0x9279 };
export const packing: { on: boolean; format: Format } = { on: false, format: S3TC };
const early: THREE.CompressedArrayTexture[] = [];
let asked = false;
export function askPacking(r: THREE.WebGLRenderer): void {
  const s3tc = r.extensions.has('WEBGL_compressed_texture_s3tc') && r.extensions.has('WEBGL_compressed_texture_s3tc_srgb');
  packing.on = s3tc || r.extensions.has('WEBGL_compressed_texture_etc');
  packing.format = s3tc || !packing.on ? S3TC : ETC2;
  asked = true;
  for (const t of early.splice(0)) t.format = packing.format.three;
}

export interface Fill { picture: ImageBitmap; to: THREE.CompressedArrayTexture; layer: number; }

const mipsOf = (size: number) => Array.from({ length: Math.log2(size) + 1 }, (_, i) => ({ data: null as unknown as Uint8Array<ArrayBuffer>, width: size >> i, height: size >> i }));
/** Only before the first picture is put in. */
export function resize(t: THREE.CompressedArrayTexture, size: number): void {
  t.mipmaps = mipsOf(size);
  Object.assign(t.image, { width: size, height: size });
}
export function squeezed(size: number, layers: number, srgb: boolean, anisotropy = 8): THREE.CompressedArrayTexture {
  const t = new THREE.CompressedArrayTexture(mipsOf(size), size, size, layers, packing.format.three, THREE.UnsignedByteType);
  if (!asked) early.push(t);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = anisotropy;
  t.source.dataReady = false;
  t.needsUpdate = true;
  return t;
}

const HEAD = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D tFrom;
uniform int uLevel;
uniform ivec2 uAt;
uniform bool uSrgb;
out uvec4 block;
vec3 q[ 16 ];
vec4 texel( ivec2 p ) {
  vec4 c = texelFetch( tFrom, min( p, textureSize( tFrom, uLevel ) - 1 ), uLevel );
  return uSrgb ? vec4( mix( c.rgb * 12.92, 1.055 * pow( c.rgb, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c.rgb ) ), c.a ) : c.bgar;
}`, S3TC_MAIN = /* glsl */`
const vec3 BITS = vec3( 31.0, 63.0, 31.0 );
uint pack( vec3 c ) { uvec3 v = uvec3( clamp( c, 0.0, 1.0 ) * BITS + 0.5 ); return v.r << 11 | v.g << 5 | v.b; }
vec3 unpack( uint v ) { return vec3( v >> 11, v >> 5 & 63u, v & 31u ) / BITS; }
/** Best places on the palette between two colours, how far off they are, and better ends for the same places. */
float place( uint a, uint b, out uint at, out vec3 na, out vec3 nb ) {
  vec3 p[ 4 ]; p[ 0 ] = unpack( a ); p[ 1 ] = unpack( b ); p[ 2 ] = mix( p[ 0 ], p[ 1 ], 1.0 / 3.0 ); p[ 3 ] = mix( p[ 0 ], p[ 1 ], 2.0 / 3.0 );
  float w[ 4 ]; w[ 0 ] = 1.0; w[ 1 ] = 0.0; w[ 2 ] = 2.0 / 3.0; w[ 3 ] = 1.0 / 3.0;
  float off = 0.0, aa = 0.0, ab = 0.0, bb = 0.0; vec3 x = vec3( 0.0 ), y = vec3( 0.0 );
  at = 0u;
  for ( int i = 0; i < 16; i ++ ) {
    int best = 0; float least = 1e9;
    for ( int k = 0; k < 4; k ++ ) { vec3 d = ( q[ i ] - p[ k ] ) * vec3( 0.6, 1.0, 0.5 ); float e = dot( d, d ); if ( e < least ) { least = e; best = k; } }
    off += least; at |= uint( best ) << uint( 2 * i );
    float f = w[ best ], g = 1.0 - f;
    aa += f * f; ab += f * g; bb += g * g; x += f * q[ i ]; y += g * q[ i ];
  }
  float det = aa * bb - ab * ab;
  na = det > 1e-4 ? ( x * bb - y * ab ) / det : p[ 0 ];
  nb = det > 1e-4 ? ( y * aa - x * ab ) / det : p[ 1 ];
  return off;
}
void main() {
  ivec2 o = ( ivec2( gl_FragCoord.xy ) - uAt ) * 4;
  float s[ 16 ], hi = 0.0, lo = 1.0;
  vec3 mean = vec3( 0.0 ), top = vec3( 0.0 ), low = vec3( 1.0 );
  for ( int i = 0; i < 16; i ++ ) {
    vec4 c = texel( o + ivec2( i & 3, i >> 2 ) );
    q[ i ] = c.rgb; s[ i ] = c.a;
    hi = max( hi, c.a ); lo = min( lo, c.a );
    mean += c.rgb / 16.0; top = max( top, c.rgb ); low = min( low, c.rgb );
  }
  mat3 spread = mat3( 0.0 );
  for ( int i = 0; i < 16; i ++ ) { vec3 d = q[ i ] - mean; spread += outerProduct( d, d ); }
  vec3 axis = top - low + 1e-5;
  for ( int i = 0; i < 6; i ++ ) { axis = spread * axis; axis /= max( max( abs( axis.x ), abs( axis.y ) ), max( abs( axis.z ), 1e-9 ) ); }
  axis /= max( length( axis ), 1e-9 );
  float most = -1e9, least = 1e9;
  for ( int i = 0; i < 16; i ++ ) { float t = dot( q[ i ] - mean, axis ); most = max( most, t ); least = min( least, t ); }
  uint a = pack( mean + axis * most ), b = pack( mean + axis * least ), at;
  vec3 na, nb;
  float off = place( a, b, at, na, nb );
  for ( int n = 0; n < 2; n ++ ) {
    uint a2 = pack( na ), b2 = pack( nb ), at2;
    float off2 = place( a2, b2, at2, na, nb );
    if ( off2 < off ) { off = off2; a = a2; b = b2; at = at2; }
  }
  uint h = uint( hi * 255.0 + 0.5 ), l = uint( lo * 255.0 + 0.5 ), half0 = 0u, half1 = 0u;
  if ( h > l ) for ( int i = 0; i < 16; i ++ ) {
    int k = int( clamp( ( float( h ) - s[ i ] * 255.0 ) / float( h - l ), 0.0, 1.0 ) * 7.0 + 0.5 );
    uint v = k == 0 ? 0u : k == 7 ? 1u : uint( k + 1 );
    if ( i < 8 ) half0 |= v << uint( 3 * i ); else half1 |= v << uint( 3 * i - 24 );
  }
  block = uvec4( h | l << 8 | ( half0 & 65535u ) << 16, half0 >> 16 | half1 << 8, a | b << 16, at );
}`;
const VERTEX = 'in vec3 position; void main() { gl_Position = vec4( position, 1.0 ); }';

export const squeezeMaterial = (): THREE.RawShaderMaterial => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: HEAD + (packing.format === ETC2 ? ETC2_MAIN : S3TC_MAIN), uniforms: { tFrom: { value: null }, uLevel: { value: 0 }, uAt: { value: new THREE.Vector2() }, uSrgb: { value: false } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

const sideOf = (fills: readonly Fill[]) => Math.max(...fills.map((f) => f.to.image.width)) / 4, AT_ONCE = 8;
/** Takes the pictures out of `fills` as they go. All parts share one `side`: it decides where the last level of a picture comes from. */
export function* squeezing(r: THREE.WebGLRenderer, fills: Fill[], side = sideOf(fills)): Pieces<void> {
  while (fills.length) { squeeze(r, fills.splice(0, AT_ONCE), side); if (fills.length) yield; }
}
export function squeeze(r: THREE.WebGLRenderer, fills: readonly Fill[], side = sideOf(fills)): void {
  if (!fills.length) return;
  const gl = r.getContext() as WebGL2RenderingContext;
  const target = new THREE.WebGLRenderTarget(side * 1.5, side, { format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, internalFormat: 'RGBA32UI', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const m = squeezeMaterial();
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), quad = new THREE.Mesh(g, m), eye = new THREE.Camera(), blocks = gl.createBuffer(), BLOCK = 16;
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, blocks);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, side * side * 1.5 * BLOCK, gl.STREAM_COPY);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const was = { target: r.getRenderTarget(), clear: r.autoClear };
  quad.frustumCulled = false;
  r.autoClear = false;
  for (const { picture, to, layer } of fills) {
    const from = new THREE.Texture(picture), srgb = to.colorSpace === THREE.SRGBColorSpace, size = to.image.width;
    Object.assign(from, { colorSpace: to.colorSpace, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true });
    m.uniforms.tFrom.value = from;
    m.uniforms.uSrgb.value = srgb;
    const levels = Array.from({ length: Math.log2(size) + 1 }, (_, i) => ({ w: size >> i, n: Math.max(1, size >> i >> 2), x: i ? size / 4 : 0, y: i ? size / 4 - (size >> i >> 1) : 0, at: 0 }));
    // The last level of the largest pictures has no room on the target and shares the block of the one before.
    for (let i = 1; i < levels.length; i++) levels[i].at = levels[i - 1].at + (levels[i].y < side ? levels[i - 1].n ** 2 * BLOCK : 0);
    for (const [i, { n, x, y }] of levels.entries()) {
      m.uniforms.uLevel.value = i;
      m.uniforms.uAt.value.set(x, y);
      m.uniformsNeedUpdate = true;
      target.viewport.set(x, y, n, n);
      r.setRenderTarget(target);
      r.render(quad, eye);
    }
    // Read into an array instead, each picture would wait for everything the graphics card still has to do.
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, blocks);
    for (const { n, x, y, at } of levels) if (y < side) gl.readPixels(x, y, n, n, gl.RGBA_INTEGER, gl.UNSIGNED_INT, at);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    // ANGLE on Vulkan may otherwise send the blocks of the picture before.
    gl.flush();
    r.initTexture(to);
    r.state.bindTexture(gl.TEXTURE_2D_ARRAY, (r.properties.get(to) as { __webglTexture: WebGLTexture }).__webglTexture);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, blocks);
    for (const [i, { w, n, at }] of levels.entries()) gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, i, 0, 0, layer, w, w, 1, srgb ? packing.format.srgb : packing.format.plain, n * n * BLOCK, at);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    r.state.unbindTexture();
    from.dispose();
    picture.close();
  }
  r.setRenderTarget(was.target);
  r.autoClear = was.clear;
  gl.deleteBuffer(blocks);
  target.dispose();
  m.dispose();
  g.dispose();
}
