import type { MapProp, PropKind } from '../types.ts';
import { clamp } from '../terrain/grid.ts';
import { isPlant, PLANTS } from './plants.ts';

const kinds = (list: string): ReadonlySet<PropKind> => new Set(list.split(' ') as PropKind[]);
const ROWS = kinds('wall fence hedge mudwall palmfence vine avfence snowbank gate sandbags pipe barricade wire trench bicycle dustbin handpump churns laundry ladder doghouse cafe flowerbox newsstand');
const LYING = kinds('rock car lorry cart tractor implement wagon shovel hulk fieldgun barrel teeth hedgehog bench trough haystack hay boat log crate tent blacktent parasol jars wares bones planewreck rebar orecart loco tram steamer sledge iceblock lander container cabin stall valves spoil logstack boards woodpile ammo fuel kitchen radio mgnest camonet clods grave bush scrub agave');
const STEEP: Partial<Record<PropKind, number>> = {
  rock: 1.3, stump: 0.9, log: 0.7, spoil: 0.8, clods: 0.8, rebar: 0.8, scrub: 0.9, bush: 0.9, agave: 0.9, avfence: 1.6,
  spruce: 1.1, pine: 1.1, baretree: 1, deadtree: 1, cypress: 1, stonepine: 1, palm: 0.8, olive: 0.8, oak: 0.8, birch: 0.8, acacia: 0.7, linden: 0.6, poplar: 0.6, willow: 0.6, apple: 0.6,
  car: 0.42, lorry: 0.42, cart: 0.42, tractor: 0.42, implement: 0.42, orecart: 0.42, sledge: 0.42, fieldgun: 0.42, haystack: 0.42, hay: 0.42, woodpile: 0.42, logstack: 0.42, boards: 0.42, barrel: 0.42, crate: 0.42,
  bench: 0.3, stall: 0.25, cafe: 0.25, tent: 0.25, blacktent: 0.25, parasol: 0.25, cabin: 0.25, container: 0.25, jars: 0.35, wares: 0.35, trough: 0.4, radio: 0.25, kitchen: 0.3, ammo: 0.3, fuel: 0.3, mgnest: 0.35, camonet: 0.3,
  bicycle: 0.35, dustbin: 0.35, churns: 0.35, laundry: 0.35, ladder: 0.35, doghouse: 0.35, flowerbox: 0.35, newsstand: 0.35, handpump: 0.4,
  grave: 0.1, bollard: 0.2, shrine: 0.5, statue: 0.25, well: 0.4, adpillar: 0.3, watertank: 0.4, vessel: 0.3, pumpjack: 0.3, derrick: 0.3, flare: 0.3, column: 0.3, sign: 0.6, lamp: 0.6,
};
const EVEN = kinds('statue well tent blacktent stall trough adpillar cabin watertank grave shrine planewreck lander');
const LEANS = 0.6, HANG = 0.4, SPOTS = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] as const;
type Reach = readonly [left: number, right: number, back: number, front: number];
const FEET: Partial<Record<PropKind, Reach | readonly Reach[]>> = {
  grave: [1.1, 1.1, 1, 15.5], quaycrane: [1.24, 1.1, 1, 1.06], tent: [1.18, 1.18, 1.15, 1.15], blacktent: [1, 1, 1.22, 1.22], camonet: [1.13, 1.13, 1.12, 1.18], parasol: [1.1, 1.1, 0.4, 1.95], snowbank: [1.15, 1.15, 1.47, 1.5], radio: [1.8, 0.85, 1.5, 1.4],
  lorry: [[1, 1, 1, 1], [1, 1, 1, 1], [1.04, 1, 2.35, 1.9], [1, 1, 1, 1]], car: [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1.6, 1.65, 1.3], [1.25, 1, 1.3, 1.55]], cart: [[0.85, 1.48, 1, 1.1], [0.85, 1.48, 1, 1.1], [0.85, 1.48, 0.9, 1.9]],
  container: [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1.32, 1.5, 1.2], [1, 1, 1, 1]], planewreck: [1, 1, 1.35, 1.5], derrick: [1, 1, 1, 1.7], flare: [1.3, 1.85, 1.3, 1.45], sledge: [1.05, 1.25, 0.9, 1.1], lander: [1, 1.1, 1.2, 1.2],
  cabin: [1, 1, 1, 1.35], stall: [1, 1, 1, 1.35], doghouse: [1, 1, 1, 1.75], newsstand: [1, 1, 1, 1.85], churns: [1, 1.25, 1, 2.6], adpillar: [1.25, 1.8, 1.1, 1.55], jars: [1, 1.35, 1, 1], bones: [1, 1.2, 1.45, 1.1], fieldgun: [1, 1, 1.1, 1.3], hulk: [1, 1, 1.25, 1.15],
  barricade: [1, 1.05, 1.1, 1.5], avfence: [1, 1, 1, 2.1], spoil: [1, 1, 1, 1.1], stubwall: [1, 1, 5.3, 5], shard: [1, 1, 5.6, 5], ladder: [1.15, 1.9, 1.2, 1.2], laundry: [1, 1, 1, 2.2], pylon: [1.1, 1.1, 1, 1],
};
const ROOTS: Partial<Record<PropKind, number>> = { wall: 0.5, mudwall: 0.5, fence: 0.45, gate: 0.45, avfence: 2.4, vine: 0.1, stubwall: 0.1, shard: 0.1 };
const HEAPED = kinds('wall mudwall');
const FLARE = 1.9;
const DUG: Partial<Record<PropKind, readonly [reach: number, deep: number, most: number]>> = { rock: [1, 0.35, 0.8], iceblock: [1, 0, 0.8], log: [1, 0.2, 0.7], stump: [1.4, 0, 1.1] };
const RIM = Array.from({ length: 96 }, (_, i): readonly [number, number] => { const a = (i / 24) * Math.PI * 2, r = [1.05, 0.85, 0.6, 0.3][Math.floor(i / 24)]; return [Math.cos(a) * r, Math.sin(a) * r]; });
const BRINK = RIM.slice(0, 24).map(([a, b]) => [a * 1.5, b * 1.5] as const);

export const inRow = (kind: PropKind): boolean => ROWS.has(kind);
export function foot(p: MapProp): [x0: number, x1: number, z0: number, z1: number] {
  const f = FEET[p.kind], [a, b, c, d] = !f ? [1, 1, 1, 1] : typeof f[0] === 'number' ? f as Reach : (f as readonly Reach[])[p.variant % f.length]!;
  return [-a * p.half[0], b * p.half[0], -c * p.half[2], d * p.half[2]];
}
export function bed(p: MapProp, H: (x: number, z: number) => number): { x: number; z: number; hx: number; hz: number; y: number } | null {
  if (!EVEN.has(p.kind)) return null;
  const [x0, x1, z0, z1] = foot(p), c = Math.cos(p.yaw), s = Math.sin(p.yaw), u = (x0 + x1) / 2, v = (z0 + z1) / 2, hx = (x1 - x0) / 2 + 0.3, hz = (z1 - z0) / 2 + 0.3, x = p.x + u * c + v * s, z = p.z - u * s + v * c;
  const h = SPOTS.map(([a, b]) => H(x + a * hx * c + b * hz * s, z - a * hx * s + b * hz * c)), drop = Math.max(...h) - Math.min(...h);
  return drop < 0.12 || drop > 0.35 + 0.5 * Math.min(2 * hx, 2 * hz, 4) ? null : { x, z, hx, hz, y: h.reduce((q, w) => q + w, 0) / 8 };
}

const STEPS = [0, 0.25, 0.5, 0.75, 1] as const;
const U = new Float64Array(25), V = new Float64Array(25), Y = new Float64Array(25), REST = new Float64Array(25);
const least = (a: Float64Array) => { let m = Infinity; for (let i = 0; i < 25; i++) if (a[i] < m) m = a[i]; return m; };
const most25 = (a: Float64Array) => { let m = -Infinity; for (let i = 0; i < 25; i++) if (a[i] > m) m = a[i]; return m; };
export function stand(p: MapProp, H: (x: number, z: number) => number): boolean {
  const [hx, hy, hz] = p.half, c = Math.cos(p.yaw), s = Math.sin(p.yaw), at = (u: number, v: number): number => H(p.x + u * c + v * s, p.z - u * s + v * c);
  const row = ROWS.has(p.kind), dug = DUG[p.kind], lies = row || LYING.has(p.kind), steep = STEEP[p.kind] ?? (lies ? LEANS : Infinity), most = Math.min(steep, 1.3), roots = ROOTS[p.kind] ?? 0;
  const tree = isPlant(p.kind) && PLANTS[p.kind].shape === 'tree', [x0, x1, z0, z1] = tree ? [-hx * FLARE, hx * FLARE, -hz * FLARE, hz * FLARE] : row ? [-hx, hx, -hz, hz] : foot(p);
  const mu = (x0 + x1) / 2, mv = (z0 + z1) / 2;
  for (let k = 0; k < 25; k++) { const i = (k / 5) | 0, u = x0 + (x1 - x0) * STEPS[i], v = z0 + (z1 - z0) * STEPS[k - i * 5]; U[k] = u; V[k] = v; Y[k] = at(u, v); }
  if (tree) {
    const g = (a: number, b: number) => (at(a, b) - at(-a, -b)) / 3;
    p.y = Math.max(least(Y), at(0, 0) - Math.min(2, hy * 0.7));
    return Math.hypot(g(1.5, 0), g(0, 1.5)) <= steep;
  }
  let x = 0, z = 0, mean = 0;
  for (let k = 0; k < 25; k++) { const h = Y[k]; x += (U[k] - mu) * h; z += (V[k] - mv) * h; mean += h / 25; }
  x /= ((x1 - x0) ** 2 / 8) * 25;
  z /= ((z1 - z0) ** 2 / 8) * 25;
  const tilted = (): Float64Array => { for (let k = 0; k < 25; k++) REST[k] = Y[k] - x * U[k] - z * V[k]; return REST; };
  if (row) {
    const a = at(hx, 0), b = at(-hx, 0);
    x = clamp((a - b) / (2 * hx), -most, most);
    z = hz > 0.3 ? clamp(z, -most, most) : 0;
    const from = Math.min((a + b) / 2, at(0, 0) + 0.12), rest = tilted(), low = least(rest) + roots;
    p.y = Math.min(from, low + 0.06);
    if (HEAPED.has(p.kind)) p.y = Math.min(p.y, Math.max(p.y - 0.3, 0.1 + Math.min(...STEPS.flatMap((i) => [0.7, -0.7].map((v) => at(hx * (2 * i - 1), v) - x * hx * (2 * i - 1))))));
    if (Math.abs(x) + Math.abs(z) > 0.01) p.lean = [x, z];
    const [l, r, back, front] = foot(p), held = p.kind === 'pipe' || [l, r].every((u) => [back, front].every((v) => p.y + x * u + z * v - at(u, v) < HANG));
    return held && (p.kind === 'pipe' || most25(rest) - p.y < Math.max(0.5, hy)) && Math.abs((a - b) / (2 * hx)) <= steep && from - p.y < HANG;
  }
  if (dug) {
    x = z = 0;
    if (lies) for (const [a, b] of SPOTS) { const h = at(a * hx, b * hz); x += a * h / (6 * hx); z += b * h / (6 * hz); }
    x = clamp(x, -most, most);
    z = clamp(z, -most, most);
    const [reach, deep, room] = dug;
    let low = Infinity, sum = 0;
    for (const [a, b] of RIM) { const u = a * hx * reach, v = b * hz * reach, d = at(u, v) - x * u - z * v; low = Math.min(low, d); sum += d; }
    p.y = low - hy * deep * Math.hypot(1, x, z);
    if (Math.abs(x) + Math.abs(z) > 0.01) p.lean = [x, z];
    return Math.hypot(x, z) < (p.kind === 'rock' ? 1.35 : steep) && sum / RIM.length - low < hy * room && (p.kind !== 'rock' || BRINK.every(([a, b]) => { const u = a * hx, v = b * hz; return low - at(u, v) + x * u + z * v < hy * 0.7; }));
  }
  if (!lies) {
    const low = least(Y), mid = at(0, 0);
    p.y = Math.max(Math.min(low + roots, mid), mid - Math.min(2, hy * 0.7));
    return Math.hypot(x, z) <= steep;
  }
  if (Math.hypot(x, z) > steep) return false;
  const left = tilted(), low = least(left), flat = mean - x * mu - z * mv;
  p.y = Math.max(low + roots + Math.min(0.1, (flat - low) / 2), flat - (isPlant(p.kind) ? 0.08 : hy * 0.6));
  if (Math.abs(x) + Math.abs(z) > 0.01) p.lean = [x, z];
  if (isPlant(p.kind) && most25(left) - p.y > 0.3) return false;
  return p.y - low - roots < (isPlant(p.kind) ? 0.24 : HANG) && flat - low < Math.max(Math.min(0.35, hy * 0.6), hy * 0.45, hx * 0.16);
}
