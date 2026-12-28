import * as THREE from 'three';
import { DEG, lerp, smooth } from '../../../core/math.ts';
import { atmo } from '../air.ts';
import type { Look } from './look.ts';
import { sunTransmittance } from './atmosphere.ts';

const W = 64, H = 32;
export const PROBE_W = W, PROBE_H = H * 3 + 1;
type RGB = [number, number, number];
const EARTH: RGB = [0.13, 0.125, 0.085], SNOW: RGB = [0.74, 0.77, 0.82], DUST: RGB = [0.98, 0.76, 0.52];
const WHITE_GAIN = 14;
const DECK_LIFT = 0.7, HIGH_GAIN = 0.5, SNOW_GAIN = 0.76;
const lum = (c: ArrayLike<number>, o = 0) => c[o] * 0.2126 + c[o + 1] * 0.7152 + c[o + 2] * 0.0722;

export const L = { sh: 0, fog: 27, broad: 30, narrow: 33, beam: 36, high: 39, top: 42, bottom: 45, earth: 48, disc: 51, gain: 54, seen: 55, ice: 56, size: 59 } as const;

const basis: Float32Array[] = [];
{
  const d = new THREE.Vector3(), b = new Array<number>(9).fill(0), all = new Float32Array(W * H * 9);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = ((y + 0.5) / H - 0.5) * Math.PI, a = ((x + 0.5) / W - 0.5) * Math.PI * 2, w = Math.cos(e) * (Math.PI / H) * ((Math.PI * 2) / W);
    THREE.SphericalHarmonics3.getBasisAt(d.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)), b);
    for (let i = 0; i < 9; i++) all[(y * W + x) * 9 + i] = b[i] * w;
  }
  basis.push(all);
}
const mean = (px: Float32Array, part: number, lo: number, hi: number, cosine: boolean): RGB => {
  const c: RGB = [0, 0, 0];
  let sum = 0;
  for (let y = 0; y < H; y++) {
    const el = ((y + 0.5) / H - 0.5) * 180;
    if (el < lo || el > hi) continue;
    const w = Math.cos(el * DEG) * (cosine ? Math.sin(el * DEG) : 1);
    for (let x = 0, o = (part * H + y) * W * 4; x < W; x++, o += 4) for (let k = 0; k < 3; k++) c[k] += px[o + k] * w;
    sum += w * W;
  }
  return [c[0] / sum, c[1] / sum, c[2] / sum];
};
const ring = (px: Float32Array, az: number, deg: number): RGB => {
  const row = (H / 2 + 1) * W, c: RGB = [0, 0, 0];
  for (const s of [-1, 1]) {
    const u = (((az + s * deg * DEG) / (Math.PI * 2) + 0.5) * W - 0.5 + W * 4) % W, i = Math.floor(u), f = u - i;
    for (let k = 0; k < 3; k++) c[k] += (px[(row + i) * 4 + k] * (1 - f) + px[(row + ((i + 1) % W)) * 4 + k] * f) * 0.5;
  }
  return c;
};

export function readLight(px: Float32Array, sun: THREE.Vector3, look: Look, dust: number, cover: number, sheet: number, ambient: number, eyeY: number, out: Float32Array): void {
  const el = Math.asin(sun.y), ground = sunTransmittance(el, look.turbidity).toArray() as RGB, high = sunTransmittance(el, look.turbidity, 2).toArray() as RGB, ice = sunTransmittance(el, look.turbidity, 8.5).toArray() as RGB, az = Math.atan2(sun.z, sun.x);
  const at = Math.max(eyeY, 0), over = (look.haze[0] / look.haze[1]) * Math.exp(-at * look.haze[1]) + (look.mist[0] / look.mist[1]) * Math.exp(-at * look.mist[1]);
  const through = Math.exp((-0.55 * over) / Math.max(sun.y, 0.06)), thick = smooth(0.3, 1.5, over), clear = mean(px, 0, 8, 90, false), under = mean(px, 1, 10, 60, false), skyIn = mean(px, 1, 0, 90, true);
  let near = 0, wide = 0;
  for (let i = 0, o = H * 3 * W * 4; i < 32; i++) { near += px[o + i * 4] / 32; wide += px[o + (i + 32) * 4] / 32; }
  const grey = lum(under), rings = [180, 60, 9].map((d) => ring(px, az, d)), away: RGB = [0, 0, 0], side: RGB = [0, 0, 0], toward: RGB = [0, 0, 0];
  let light = 0;
  const sand = smooth(0, 0.18, dust);
  const sunShare = [0, 1, 2].map((k) => ground[k] * sun.y * wide + skyIn[k] * Math.PI), pale = lum(sunShare), blend = lerp(0.6, 0.85, thick);
  for (let k = 0; k < 3; k++) {
    const beam = ground[k] * through, above = lerp(sunShare[k], pale, blend), deckCol = lerp(under[k], grey * [0.9, 1, 1.1][k], 0.85), haze = (above / Math.PI) * lerp(0.45 * [0.97, 1, 1.03][k], DUST[k] * 0.55, sand);
    const mix = (r: number, a: number, b: number) => lerp(lerp(r, deckCol * a, look.deck), haze * b, Math.max(thick, dust, 0.95 * sand));
    away[k] = mix(rings[0][k], 1.1, 0.86); side[k] = mix(rings[1][k], 1.15, 0.98); toward[k] = mix(rings[2][k], 1.3, 1.12 + 0.9 * wide * Math.exp(-over));
    const lit = beam * sun.y * wide + skyIn[k] * Math.PI, earth = (lit * lerp(EARTH[k], SNOW[k], cover)) / Math.PI;
    out[L.beam + k] = beam;
    out[L.high + k] = high[k];
    out[L.ice + k] = ice[k];
    out[L.top + k] = lerp(clear[k] * 1.15, ((high[k] * sun.y) / Math.PI + clear[k]) * 0.6, sheet);
    out[L.earth + k] = earth;
    // Above 0.5 for snow, light between ground and clouds would grow without end.
    out[L.bottom + k] = earth * lerp(1.6, 0.4, cover) + clear[k] * 0.22 * (1 - sheet) + under[k] * 0.22 * sheet;
    out[L.disc + k] = ground[k]!;
    light += [0.2126, 0.7152, 0.0722][k]! * (beam * wide * (0.45 * sun.y + 0.35) + skyIn[k]! * Math.PI * ambient);
  }
  fog(away, side, toward, sun, out);
  for (let i = 0; i < 9; i++) {
    let r = 0, g = 0, b = 0;
    for (let n = 0, o = H * 2 * W * 4, w = basis[0]!; n < W * H; n++, o += 4) { const k = w[n * 9 + i]!; r += px[o]! * k; g += px[o + 1]! * k; b += px[o + 2]! * k; }
    const l = r * 0.2126 + g * 0.7152 + b * 0.0722, grey = lerp(0.3, 0.6, look.broken);
    out[i * 3] = lerp(r, l, grey); out[i * 3 + 1] = lerp(g, l, grey); out[i * 3 + 2] = lerp(b, l, grey);
  }
  const meter = lerp(1, HIGH_GAIN, smooth(100, 900, eyeY)) * lerp(1, SNOW_GAIN, cover) * (1 + DECK_LIFT * look.deck * smooth(3, 18, el / DEG)) * 18 * (Math.max(1e-4, 0.04 * light + 0.55 * lum(mean(px, 2, 0, 40, false))) / 0.045) ** -0.36;
  out[L.gain] = meter * ((0.85 * (WHITE_GAIN / meter) ** 0.4) / (Math.max(5e-4, lum(side)) * meter)) ** (0.85 * look.white);
  out[L.seen] = near;
}
function fog(away: RGB, side: RGB, toward: RGB, sun: THREE.Vector3, out: Float32Array) {
  const lobes = (deg: number): [number, number] => { const h = Math.cos(deg * DEG) * Math.hypot(sun.x, sun.z) * 0.5 + 0.5; return [h ** 4, h ** 48]; };
  const [b0, n0] = lobes(180), [b1, n1] = lobes(60), [b2, n2] = lobes(9), low = smooth(0.06, 0.16, n2);
  for (let k = 0; k < 3; k++) {
    const A = away[k], d1 = side[k] - A, d2 = toward[k] - A, p1 = b1 - b0, q1 = n1 - n0, p2 = b2 - b0, q2 = n2 - n0;
    const wide = Math.max(0, d2 / p2), fit = Math.max(0, (d1 * q2 - d2 * q1) / (p1 * q2 - p2 * q1)), B = low > 0 ? lerp(wide, fit, low) : wide;
    out[L.fog + k] = Math.max(0, A - B * b0);
    out[L.broad + k] = B;
    // With a high sun this fit is singular; the narrow lobe must fade out before that.
    out[L.narrow + k] = low > 0 ? low * Math.min(A * 6, Math.max(0, (d2 - B * p2) / q2)) : 0;
  }
}
export function writeFog(s: Float32Array, gain: number): void {
  for (let k = 0; k < 3; k++) { atmo[4 + k] = s[L.fog + k] * gain; atmo[8 + k] = s[L.broad + k] * gain; atmo[12 + k] = s[L.narrow + k] * gain; }
}
