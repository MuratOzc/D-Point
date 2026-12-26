import type { WebGLRenderer } from 'three';

/** What the address switches off to find a fault on a device: `?look=nobloom,noao`. Listed in tools/debug/help.mjs. */
const asked = new Set(typeof location === 'undefined' ? [] : (new URLSearchParams(location.search).get('look') ?? '').split(','));
export type Look = 'nobloom' | 'noao' | 'nobeams' | 'nomirror' | 'noshadow' | 'nosmooth' | 'highp' | 'bad';
export const look = (name: Look): boolean => asked.has(name);

export function lookAt(r: WebGLRenderer): void {
  if (look('noshadow')) r.shadowMap.enabled = false;
  if (!look('highp')) return;
  const gl = r.getContext(), send = gl.shaderSource.bind(gl);
  gl.shaderSource = (s, text) => { send(s, text.replace(/\b(mediump|lowp)\b/g, 'highp')); };
}
/** With `?look=bad`, paints every pixel that is no number in magenta. Reads the bits, as a driver may leave out isnan. */
export const BAD_GLSL = look('bad') ? 'vec3 bad(vec3 to,vec3 from){return any(equal(floatBitsToUint(from)&0x7f800000u,uvec3(0x7f800000u)))?vec3(1.,0.,1.):to;}' : 'vec3 bad(vec3 to,vec3 from){return to;}';
