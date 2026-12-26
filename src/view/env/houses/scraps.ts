import * as THREE from 'three';
import { clamp } from '../../../core/math.ts';
import type { MapProp, PropKind } from '../../../world/types.ts';
import type { SurfaceKind } from '../../../core/types/events.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { KINDS } from '../../../world/props/kinds.ts';
import { CAR_PAINT } from '../props/paint.ts';
import type { Chunks, Stuff } from './chunks.ts';
import type { Form } from './forms.ts';
import { masonryOf, piece } from './masonry.ts';
import { surf, type Layer } from './surfaces.ts';

const KNOCK = 4, MOST = 27, MOST_STONES = 70, MOST_DECK = 340;
const of = (out: Layer, core: Layer, surface: SurfaceKind, k = 1): Stuff => ({ out: surf(out, { k }), core: surf(core, { k: 0.8 }), surface });
const BOARD = of('boards', 'timber', 'wood', 0.8), POST = of('timber', 'timber', 'wood', 1.2), SHEET = of('corrugated_rust', 'zinc', 'metal'), STRUT = of('zinc', 'zinc', 'metal', 0.5), HAY = surf('thatch', { hex: 0xffdca0, k: 1.24 }), STRAW: Stuff = { out: HAY, core: HAY, surface: 'grass', whole: true }, CLAY = { ...surf('adobe'), c: [0.95, 0.62, 0.55] } as const, SHERD: Stuff = { out: CLAY, core: CLAY, surface: 'brick', whole: true };
const BARS: Partial<Record<SurfaceKind, readonly [flat: Stuff, long: Stuff]>> = { wood: [BOARD, POST], metal: [SHEET, STRUT] };
const RUST = 0x6d5a4e, WHEELED: ReadonlySet<PropKind> = new Set(['car', 'lorry', 'tractor']), BAGGED: ReadonlySet<PropKind> = new Set(['sandbags', 'mgnest', 'trench', 'clods']);
export const HOLLOW: ReadonlySet<PropKind> = new Set(['sabat', 'gatearch']);
const PANELS = [...CAR_PAINT, RUST].map((hex): Stuff => ({ out: surf('zinc', { hex, k: 1.6 }), core: surf('zinc', { hex: RUST, k: 0.8 }), surface: 'metal' }));

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Scraps {
  private readonly chunks: Chunks;
  private readonly rich: number;
  constructor(chunks: Chunks, rich: number) { this.chunks = chunks; this.rich = rich; }
  burst(p: MapProp, dir: V3): void {
    const { surface, leafy } = KINDS[p.kind], bars = BARS[surface], deck = !!p.deck, room = HOLLOW.has(p.kind), [hx, hy, hz] = p.half, c = Math.cos(p.yaw), s = Math.sin(p.yaw), l = Math.hypot(...dir), f = l < 1.05 ? KNOCK : 1;
    if (leafy || BAGGED.has(p.kind)) return;
    const stones = p.kind === 'jars' ? null : masonryOf(p), solid = 8 * hx * hy * hz * (room ? 0.25 : 1);
    const put = (form: Form, x: number, y: number, z: number, a: number, b: number, d: number, stuff: Stuff, tilt: number, turn = 0) => {
      const up = clamp(y / (2 * hy), 0, 1), k = f * rand(0.35, 1.25) * (0.35 + 0.65 * up), out = deck ? 0.6 : 1.3;
      _q.setFromEuler(_e.set(rand(-tilt, tilt), p.yaw + turn + rand(-tilt, tilt), rand(-tilt, tilt), 'YXZ'));
      this.chunks.add(form, p.x + x * c + z * s, p.y + y, p.z - x * s + z * c, a, b, d, _q, [dir[0] * k + rand(-out, out), dir[1] * k + (deck ? rand(-3, 1.5) : rand(0, 2.2)), dir[2] * k + rand(-out, out)], deck ? 0.7 : 2.6, stuff, -1);
    };
    if (stones) {
      const n = Math.round(clamp(62 * solid ** 0.55, 10, deck ? MOST_DECK : MOST_STONES) * this.rich), big = clamp(Math.cbrt(solid) / 2, 0.7, 1);
      for (let i = 0; i < n; i++) {
        const wall = room ? Math.random() : 1, { form, half: [a, b, d], stuff } = piece(stones, Math.random, big, room ? 0.16 : Math.min(hx, hy, hz));
        put(form, rand(-0.95, 0.95) * hx, (wall < 0.3 ? (wall < 0.15 ? 0.05 : 0.95) : rand(0.02, 0.98)) * 2 * hy, (wall >= 0.3 && wall < 1 ? (Math.random() < 0.5 ? -0.95 : 0.95) : rand(-0.95, 0.95)) * hz, a, b, d, stuff, form === 'slab' ? 0.3 : 1.2, hz > hx && !room ? Math.PI / 2 : 0);
      }
      if (room) for (let i = 0, m = Math.round(18 * this.rich); i < m; i++) put('block', rand(-0.3, 0.3) * hx, 0.1, rand(-0.95, 0.95) * hz, hx * rand(0.25, 0.6), i % 3 ? 0.016 : 0.08, i % 3 ? 0.1 : 0.08, i % 3 ? BOARD : POST, 0.2);
      return;
    }
    if (p.kind === 'jars') { for (let i = 0, n = Math.round(26 * this.rich); i < n; i++) put('stone', rand(-0.8, 0.8) * hx, rand(0.1, 0.9) * 2 * hy, rand(-0.8, 0.8) * hz, rand(0.03, 0.1), 0.009, rand(0.03, 0.08), SHERD, 1.4); return; }
    if (surface === 'grass') {
      const unit = Math.max(0.55, Math.cbrt((solid / 34) * this.rich)), [nx, ny, nz] = [hx, hy, hz].map((h) => Math.max(1, Math.round((2 * h) / unit))) as [number, number, number];
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) { const w = rand(0.35, 0.62); put('stone', ((i + rand(0.3, 0.7)) / nx - 0.5) * 2 * hx, ((j + 0.5) / ny) * 2 * hy, ((k + 0.5) / nz - 0.5) * 2 * hz, (hx / nx) * w * 1.6, (hy / ny) * w, (hz / nz) * w * 1.4, STRAW, 0.6); }
      return;
    }
    if (!bars) return;
    const wheeled = WHEELED.has(p.kind), long = bars[1], flat = wheeled ? PANELS[p.kind === 'car' ? Math.min(p.variant, 4) : 4] : bars[0], area = 4 * (hx * hy + hz * hy + hx * hz), n = Math.round(clamp(area * (deck ? 0.5 : wheeled ? 0.4 : 1.1), 4, (deck ? 72 : MOST) * this.rich)), wood = surface === 'wood', reach = Math.max(hx, hz), along = hz > hx ? Math.PI / 2 : 0;
    for (let i = 0; i < n; i++) {
      const post = i % 4 === 3, len = clamp(reach * rand(0.3, 0.9), 0.18, wood ? 1.3 : 1), side = Math.random() < 0.5 ? -1 : 1, x = rand(-0.8, 0.8) * hx, z = side * hz * rand(0.6, 1);
      _q.setFromEuler(_e.set(rand(-0.4, 0.4), p.yaw + along + rand(-0.3, 0.3), rand(-0.4, 0.4), 'YXZ'));
      const y = rand(0.1, 1) * 2 * hy, k = f * rand(0.35, 1.25), [a, b, d] = post ? [len, rand(0.03, 0.055), rand(0.03, 0.055)] : wood ? [len, rand(0.01, 0.018), rand(0.05, 0.1)] : [len * (wheeled ? 0.4 : 0.7), 0.01, rand(0.2, 0.45) * (wheeled ? 0.6 : 1)];
      this.chunks.add('block', p.x + x * c + z * s, p.y + y, p.z - x * s + z * c, a, b, d, _q, [dir[0] * k + rand(-1.6, 1.6), dir[1] * k + rand(0.3, 2.8), dir[2] * k + rand(-1.6, 1.6)], 3.2, post ? long : flat, -1);
    }
  }
}
