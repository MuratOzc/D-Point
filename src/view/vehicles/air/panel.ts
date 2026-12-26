import * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import { add, type AirBuilder, cross, norm, type Surf } from './build.ts';
import { c } from './details.ts';
import type { Dial, Face, Hand } from './dials.ts';
import { FACE_GRID } from './faces.ts';
import { type PageSpec, SCREEN_GRID } from './pages.ts';

type P2 = [number, number];
type Tone = [number, number, number];
const N = 30, TAU = Math.PI * 2, HOLE = 0.47, STILL: [number, V3] = [0, [0, 0, 0]];
const IVORY: Tone = [0.86, 0.83, 0.68], AMBER: Tone = [0.95, 0.55, 0.12], RED: Tone = [0.75, 0.07, 0.04];
const SHAPES: Record<Hand['shape'], { pts: P2[]; tone: Tone }> = {
  long: { pts: [[-0.03, -0.22], [0.03, -0.22], [0.034, 0.56], [0, 0.88], [-0.034, 0.56]], tone: IVORY },
  half: { pts: [[-0.03, -0.18], [0.03, -0.18], [0.04, 0.5], [0, 0.76], [-0.04, 0.5]], tone: AMBER },
  short: { pts: [[-0.045, -0.16], [0.045, -0.16], [0.085, 0.34], [0, 0.58], [-0.085, 0.34]], tone: IVORY },
  tip: { pts: [[-0.012, -0.1], [0.012, -0.1], [0.012, 0.72], [0.075, 0.95], [-0.075, 0.95], [-0.012, 0.72]], tone: IVORY },
  bar: { pts: [[-0.025, -0.9], [0.025, -0.9], [0.025, 0.9], [-0.025, 0.9]], tone: IVORY },
  red: { pts: [[-0.022, 0], [0.022, 0], [0.022, 0.86], [-0.022, 0.86]], tone: RED },
  slip: { pts: Array.from({ length: 12 }, (_, i): P2 => [Math.cos((i / 12) * TAU) * 0.09, -1.12 + Math.sin((i / 12) * TAU) * 0.09]), tone: [0.02, 0.02, 0.02] },
  card: { pts: [], tone: IVORY },
};
const fan = (n: number) => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]);

const cellOf = (b: AirBuilder, f: Face): P2 => {
  let i = b.panel.faces.indexOf(f);
  if (i < 0) i = b.panel.faces.push(f) - 1;
  if (i >= FACE_GRID * FACE_GRID) throw new Error('too many dial faces');
  return [(i % FACE_GRID) + 0.5, Math.floor(i / FACE_GRID) + 0.5];
};
export function gauge(b: AirBuilder, s: Surf, x: number, y: number, r: number, d: Dial, bezel: number | null = 0x1b1c1c): void {
  const at = (u: number, v: number, h: number) => { const q = s(x + u * r, y + v * r); return add(q.p, q.n, h); }, n = s(x, y).n;
  const ring = Array.from({ length: N }, (_, i): P2 => [Math.cos((i / N) * TAU), Math.sin((i / N) * TAU)]);
  const disc = (k: number, h: number, uv: (p: P2) => P2, tone: Tone, kind: number, hand = STILL): void => { b.inst(ring.map((p) => ({ p: at(p[0] * k, p[1] * k, h), uv: uv(p) })), n, [...tone, kind], hand, fan(N)); };
  const printed = (cell: P2, k: number) => (p: P2): P2 => [(cell[0] + p[0] * HOLE * k) / FACE_GRID, (cell[1] - p[1] * HOLE * k) / FACE_GRID];
  const flat = (pts: P2[], h: number, tone: Tone): void => { b.inst(pts.map(([u, v]) => ({ p: at(u, v, h) })), n, [...tone, 6], STILL, fan(pts.length)); };
  if (d.ball) disc(1, 0.002, (p) => p, [0.09, 0.23, 0.42], 2); else disc(1, 0.002, printed(cellOf(b, d.face), 1), IVORY, 0);
  if (d.ball) {
    for (const e of [-1, 1]) flat([[e * 0.5, -0.03], [e * 0.16, -0.03], [e * 0.16, 0.03], [e * 0.5, 0.03]].map(([u, v]): P2 => [u!, v!]).sort((p, q) => Math.atan2(p[1], p[0] - e * 0.33) - Math.atan2(q[1], q[0] - e * 0.33)), 0.005, AMBER);
    flat([[-0.04, -0.04], [0.04, -0.04], [0.04, 0.04], [-0.04, 0.04]], 0.005, AMBER);
    flat([[-0.07, 0.98], [0, 0.8], [0.07, 0.98]].reverse() as P2[], 0.005, AMBER);
  }
  d.hands.forEach((h, j) => {
    const i = b.panel.hands.push(h) - 1, pivot: P2 = h.shape === 'slip' ? [0, 0.62] : (h.at ?? [0, 0]), k = h.k ?? 1, lift = 0.004 + 0.0012 * j;
    if (h.shape === 'card') { disc(0.88, lift, printed(cellOf(b, d.card!), 0.98), IVORY, 5, [i, at(0, 0, lift)]); return; }
    const { pts, tone } = SHAPES[h.shape];
    b.inst(pts.map(([u, v]) => ({ p: at(pivot[0] + u * k, pivot[1] + v * k, lift) })), n, [...tone, 1], [i, at(pivot[0], pivot[1], lift)], fan(pts.length));
  });
  if (d.card) {
    flat([[-0.018, 0.5], [0.018, 0.5], [0.018, 0.98], [-0.018, 0.98]], 0.008, AMBER);
    if (d.face.art === 'hsi') for (const p of [[[-0.03, -0.3], [0.03, -0.3], [0.03, 0.3], [-0.03, 0.3]], [[-0.24, -0.02], [0.24, -0.02], [0.24, 0.05], [-0.24, 0.05]], [[-0.11, -0.28], [0.11, -0.28], [0.11, -0.22], [-0.11, -0.22]]] as P2[][]) flat(p, 0.008, IVORY);
  } else if (!d.ball && d.face.art !== 'turn') flat(ring.filter((_, i) => i % 3 === 0).map(([u, v]): P2 => [u * 0.08, v * 0.08]), 0.0095, [0.05, 0.05, 0.05]);
  if (bezel === null) return;
  const rim: P2[] = [[0.98, 0.001], [0.98, 0.0105], [1.1, 0.0105], [1.17, 0.0005]];
  b.sweep([...ring, ring[0]].map(([u, v]) => rim.map(([k, h]) => at(u * k, v * k, h))), c(bezel), false);
}
export function screen(b: AirBuilder, s: Surf, x: number, y: number, w: number, h: number, page: PageSpec, keys: boolean | null = true): void {
  let i = b.panel.pages.indexOf(page);
  if (i < 0) i = b.panel.pages.push(page) - 1;
  if (i >= SCREEN_GRID * SCREEN_GRID) throw new Error('too many screen pages');
  const at = (u: number, v: number, l: number) => { const q = s(x + u * w * 0.5, y + v * h * 0.5); return add(q.p, q.n, l); }, n = s(x, y).n;
  const box = (k: number, m: number): P2[] => [[-k, -m], [k, -m], [k, m], [-k, m]];
  const frame = (p: P2[], l: number): V3[] => p.map(([u, v]) => at(u, v, l));
  if (keys !== null) b.sweep([[1, 0.002], [1, 0.012], [1.24, 0.012], [1.27, 0.0005]].map(([k, l]) => frame(box(k!, 1 + (k! - 1) * (w / h)), l!)), c(0x1d1f1f), false);
  const col = i % SCREEN_GRID, row = Math.floor(i / SCREEN_GRID);
  b.inst(box(1, 1).map(([u, v]) => ({ p: at(u, v, 0.003), uv: [(col + 0.5 + u * 0.495) / SCREEN_GRID, (row + 0.5 - v * 0.495 * Math.min(1, h / w)) / SCREEN_GRID] as P2 })), n, [0, 0, 0, 4], STILL, fan(4));
  if (keys) for (let k = -2; k <= 2; k++) for (const e of [-1, 1]) for (const across of [true, false]) {
    const u = across ? (k * 0.37) : e * 1.125, v = across ? e * (1 + 0.125 * (w / h)) : k * 0.37, q = s(x + u * w * 0.5, y + v * h * 0.5);
    b.prim(keycap(w * 0.05), c(0x4a4e4e), add(q.p, q.n, 0.013), [-Math.asin(q.n[1]), 0, 0]);
  }
}
const keycap = (k: number): THREE.BufferGeometry => new THREE.BoxGeometry(k, k * 0.8, 0.006);
export function facing(eye: V3, far: number, down: number, lean = 1): { s: Surf; o: V3 } {
  const o: V3 = [eye[0], eye[1] - down, eye[2] + far], n = norm([0, down * lean, -far]), u = norm(cross([0, 1, 0], n)), v = cross(n, u);
  return { o, s: (a, e) => ({ p: add(add(o, u, a), v, e), n }) };
}
