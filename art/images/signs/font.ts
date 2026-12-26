/** Draws the controller's buttons as a small font, so that they stand in any line of text: node art/images/signs/font.ts */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { FIRST, SIGNS, type Sign } from '../../../src/play/input/pad/signs.ts';

type P = readonly [number, number];
interface Letter { wide: number; outer: P[][]; holes: P[][]; }
const EM = 1000, MID = 350, R = 530, GAP = 45;

const LETTER: Record<string, Letter> = {
  A: { wide: 8, outer: [[[0, 0], [2.1, 0], [2.7, 2], [5.3, 2], [5.9, 0], [8, 0], [5.1, 10], [2.9, 10]]], holes: [[[3.25, 3.8], [4.75, 3.8], [4, 6.9]]] },
  B: { wide: 7, outer: [[[0, 0], [5.2, 0], [7, 1.6], [7, 4.1], [6, 5.1], [6.8, 6.1], [6.8, 8.4], [5, 10], [0, 10]]], holes: [[[2, 1.9], [4.6, 1.9], [5, 2.3], [5, 3.8], [4.6, 4.2], [2, 4.2]], [[2, 6], [4.4, 6], [4.8, 6.4], [4.8, 7.7], [4.4, 8.1], [2, 8.1]]] },
  X: { wide: 8, outer: [[[0, 0], [2.3, 0], [4, 3.2], [5.7, 0], [8, 0], [5.2, 5.1], [7.8, 10], [5.5, 10], [4, 7], [2.5, 10], [0.2, 10], [2.8, 5.1]]], holes: [] },
  Y: { wide: 8, outer: [[[3, 0], [5, 0], [5, 4.2], [8, 10], [5.8, 10], [4, 6.2], [2.2, 10], [0, 10], [3, 4.2]]], holes: [] },
  L: { wide: 6, outer: [[[0, 0], [6, 0], [6, 2], [2, 2], [2, 10], [0, 10]]], holes: [] },
  R: { wide: 7.2, outer: [[[0, 0], [2, 0], [2, 3.6], [3.2, 3.6], [4.9, 0], [7.2, 0], [5.2, 4.1], [7, 5.6], [7, 8.2], [5.2, 10], [0, 10]]], holes: [[[2, 5.5], [4.5, 5.5], [5, 6], [5, 7.6], [4.5, 8.1], [2, 8.1]]] },
  T: { wide: 7, outer: [[[2.5, 0], [4.5, 0], [4.5, 8], [7, 8], [7, 10], [0, 10], [0, 8], [2.5, 8]]], holes: [] },
  1: { wide: 3.7, outer: [[[1.6, 0], [3.7, 0], [3.7, 10], [2, 10], [0, 8.6], [0, 6.5], [1.6, 7.5]]], holes: [] },
  2: { wide: 6.4, outer: [[[0, 0], [6.4, 0], [6.4, 1.9], [2.9, 1.9], [6.2, 5.4], [6.2, 8.2], [4.6, 10], [1.7, 10], [0.1, 8.4], [0.1, 6.8], [2, 6.8], [2, 7.6], [2.6, 8.1], [3.8, 8.1], [4.2, 7.6], [4.2, 6.2], [0, 1.8]]], holes: [] },
  3: { wide: 6.4, outer: [[[0, 1.6], [1.6, 0], [4.8, 0], [6.4, 1.6], [6.4, 4], [5.4, 5.1], [6.4, 6.2], [6.4, 8.4], [4.8, 10], [1.6, 10], [0, 8.4], [0, 7], [2, 7], [2, 7.7], [2.5, 8.1], [3.9, 8.1], [4.4, 7.6], [4.4, 6.5], [3.9, 6], [2.4, 6], [2.4, 4.2], [3.9, 4.2], [4.4, 3.7], [4.4, 2.4], [3.9, 1.9], [2.5, 1.9], [2, 2.3], [2, 3], [0, 3]]], holes: [] },
};

interface Glyph { wide: number; solid: P[][]; cut: P[][]; }
const round = (x: number, y: number, r: number, n = 40): P[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r]);
function plate(w: number, low: number, high: number, foot: number, top: number): P[] {
  const out: P[] = [], turn = (x: number, y: number, r: number, from: number) => { for (let i = 0; i <= 8; i++) { const a = from + (i / 8) * (Math.PI / 2); out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } };
  turn(w - foot, low + foot, foot, -Math.PI / 2);
  turn(w - top, high - top, top, 0);
  turn(top, high - top, top, Math.PI / 2);
  turn(foot, low + foot, foot, Math.PI);
  return out;
}
const box = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
function write(g: Glyph, text: string, x: number, y: number, high: number) {
  const k = high / 10, space = 1.5, wide = [...text].reduce((n, c) => n + LETTER[c]!.wide, 0) + space * (text.length - 1);
  let at = x - (wide * k) / 2;
  for (const c of text) {
    const l = LETTER[c]!, put = (list: P[][]) => list.map((p) => p.map(([a, b]): P => [at + a * k, y - high / 2 + b * k]));
    g.cut.push(...put(l.outer));
    g.solid.push(...put(l.holes));
    at += (l.wide + space) * k;
  }
}
const disc = (r = R): Glyph => ({ wide: r * 2, solid: [round(r, MID, r)], cut: [] });
function ring(g: Glyph, outer: P[], inner: P[]) { g.cut.push(outer); g.solid.push(inner); }
const face = (text: string) => { const g = disc(); write(g, text, R, MID, text.length > 1 ? 450 : 600); return g; };
const shoulder = (text: string, trigger: boolean) => {
  const wide = 1240, g: Glyph = { wide, solid: [trigger ? plate(wide, MID - 470, MID + R, 130, 420) : plate(wide, MID - 390, MID + 390, 130, 250)], cut: [] };
  write(g, text, wide / 2, MID - (trigger ? 30 : 10), 540);
  return g;
};
const triangle = (r: number, y: number): P[] => [90, 210, 330].map((a): P => [R + Math.cos((a * Math.PI) / 180) * r, y + Math.sin((a * Math.PI) / 180) * r]);
const shape = (name: 'cross' | 'circle' | 'square' | 'triangle') => {
  const g = disc();
  if (name === 'circle') ring(g, round(R, MID, 320), round(R, MID, 205));
  else if (name === 'square') ring(g, box(R - 280, MID - 280, 560, 560), box(R - 170, MID - 170, 340, 340));
  else if (name === 'triangle') ring(g, triangle(400, MID - 45), triangle(185, MID - 45));
  else { const a = 300, b = 80; g.cut.push([[0, b], [a - b, a], [a, a - b], [b, 0], [a, b - a], [a - b, -a], [0, -b], [b - a, -a], [-a, b - a], [-b, 0], [-a, a - b], [b - a, a]].map(([x, y]): P => [R + x!, MID + y!])); }
  return g;
};
const small = (name: 'view' | 'menu' | 'create' | 'options') => {
  const g = disc();
  if (name === 'view') { ring(g, box(R - 310, MID - 90, 400, 330), box(R - 220, MID, 220, 150)); g.cut.push([[R - 90, MID - 150], [R - 90, MID - 270], [R + 310, MID - 270], [R + 310, MID + 80], [R + 150, MID + 80], [R + 150, MID - 10], [R + 220, MID - 10], [R + 220, MID - 180], [R + 0, MID - 180], [R + 0, MID - 150]]); }
  else if (name === 'create') { g.cut.push(box(R - 45, MID - 60, 90, 340)); for (const s of [-1, 1]) g.cut.push([[R + s * 130, MID - 70], [R + s * 210, MID - 110], [R + s * 330, MID + 140], [R + s * 250, MID + 180]]); g.cut.push(box(R - 220, MID - 290, 440, 90)); }
  else for (const y of [-1, 0, 1]) g.cut.push(box(R - (name === 'menu' ? 290 : 250), MID - 45 + y * 185, name === 'menu' ? 580 : 500, 90));
  return g;
};
const WAY = { Up: 0, Right: 1, Down: 2, Left: 3 } as const;
const turned = (p: P[], n: number, x: number): P[] => p.map(([a, b]) => { let u = a, v = b; for (let i = 0; i < n; i++) [u, v] = [v, -u]; return [x + u, MID + v]; });
const cross = (r: number, half: number): P[] => [[half, half], [r, half], [r, -half], [half, -half], [half, -r], [-half, -r], [-half, -half], [-r, -half], [-r, half], [-half, half], [-half, r], [half, r]];
const pad = (way: keyof typeof WAY) => ({ wide: R * 2, solid: [turned(cross(R, 205), 0, R), turned(box(-125, 60, 250, 390), WAY[way], R)], cut: [turned(cross(R - 80, 125), 0, R)] });
const stick = (text: string, way?: keyof typeof WAY): Glyph => {
  const side = way === 'Left' || way === 'Right', r = way ? 395 : R, room = way ? 230 : 0, wide = r * 2 + (side ? room : 0), x = r + (way === 'Left' ? room : 0), y = MID + (way === 'Up' ? -135 : way === 'Down' ? 135 : 0), n = way ? WAY[way] : 0;
  const g: Glyph = { wide, solid: [round(x, y, r)], cut: [round(x, y, r - 75)] }, letter: Glyph = { wide: 0, solid: [], cut: [] };
  write(letter, text, x, y, way ? 420 : 540);
  g.solid.push(...letter.cut);
  g.cut.push(...letter.solid);
  if (way) g.solid.push(turned([[-200, r + 45], [200, r + 45], [0, r + 235]], n, x).map(([a, b]): P => [a, b + y - MID]));
  return g;
};
const DRAW: Record<Sign, () => Glyph> = {
  A: () => face('A'), B: () => face('B'), X: () => face('X'), Y: () => face('Y'), cross: () => shape('cross'), circle: () => shape('circle'), square: () => shape('square'), triangle: () => shape('triangle'),
  LB: () => shoulder('LB', false), RB: () => shoulder('RB', false), LT: () => shoulder('LT', true), RT: () => shoulder('RT', true), L1: () => shoulder('L1', false), R1: () => shoulder('R1', false), L2: () => shoulder('L2', true), R2: () => shoulder('R2', true),
  L3: () => face('L3'), R3: () => face('R3'), view: () => small('view'), menu: () => small('menu'), create: () => small('create'), options: () => small('options'),
  Up: () => pad('Up'), Down: () => pad('Down'), Left: () => pad('Left'), Right: () => pad('Right'), Ls: () => stick('L'), LsUp: () => stick('L', 'Up'), LsDown: () => stick('L', 'Down'), LsLeft: () => stick('L', 'Left'), LsRight: () => stick('L', 'Right'), Rs: () => stick('R'),
};

const area = (p: P[]) => p.reduce((n, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]!; return n + x * b - a * y; }, 0);
const wound = (p: P[], solid: boolean) => ((area(p) < 0) === solid ? p : [...p].reverse()).map(([x, y]): P => [Math.round(x + GAP), Math.round(y)]);
const bytes = (...parts: [size: 1 | 2 | 4, ...values: number[]][]) => Buffer.concat(parts.map(([size, ...v]) => { const b = Buffer.alloc(size * v.length); v.forEach((n, i) => { b.writeUIntBE(n < 0 ? n + 2 ** (size * 8) : n, i * size, size); }); return b; }));
const glyphs = [{ wide: 500, lines: [] as P[][] }, ...SIGNS.map((s) => { const g = DRAW[s](); return { wide: g.wide, lines: [...g.solid.map((p) => wound(p, true)), ...g.cut.map((p) => wound(p, false))] }; })];
const bounds = (lines: P[][]) => { const x = lines.flat().map((p) => p[0]), y = lines.flat().map((p) => p[1]); return x.length ? [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] : [0, 0, 0, 0]; };
const steps = (all: number[]) => all.map((v, i) => v - (i ? all[i - 1]! : 0));
const drawn = glyphs.map(({ lines }) => {
  if (!lines.length) return Buffer.alloc(0);
  const all = lines.flat();
  let end = -1;
  const g = bytes([2, lines.length, ...bounds(lines)], [2, ...lines.map((l) => (end += l.length))], [2, 0], [1, ...all.map(() => 1)], [2, ...steps(all.map((p) => p[0]))], [2, ...steps(all.map((p) => p[1]))]);
  return Buffer.concat([g, Buffer.alloc((4 - (g.length % 4)) % 4)]);
});
const n = glyphs.length, box4 = bounds(glyphs.flatMap((g) => g.lines)), wide = glyphs.map((g) => Math.round(g.wide + GAP * 2)), most = Math.max(...wide), last = FIRST + SIGNS.length - 1;
let at = 0;
const loca = [0, ...drawn.map((g) => (at += g.length))];
const NAMES = [[1, 'HD Signs'], [2, 'Regular'], [4, 'HD Signs'], [6, 'HDSigns']] as const, texts = NAMES.map(([, t]) => Buffer.from(t, 'utf16le').swap16());
let from = 0;
const TABLES: Record<string, Buffer> = {
  'OS/2': bytes([2, 4, Math.round(wide.reduce((a, b) => a + b) / n), 400, 5, 0, 650, 700, 0, 140, 650, 700, 0, 480, 50, 300, 0], [1, ...Array<number>(10).fill(0)], [4, 0, 0x10000000, 0, 0], [1, 72, 68, 32, 32], [2, 64, FIRST, last, 880, -200, 0, 900, 300], [4, 1, 0], [2, 500, 700, 0, 32, 0]),
  cmap: bytes([2, 0, 1, 3, 1], [4, 12], [2, 4, 32, 0, 4, 4, 1, 0, last, 0xffff, 0, FIRST, 0xffff, 1 - FIRST, 1, 0, 0]),
  glyf: Buffer.concat(drawn),
  head: bytes([4, 0x10000, 0x10000, 0, 0x5f0f3cf5], [2, 3, EM], [4, 0, 0, 0, 0], [2, ...box4, 0, 8, 2, 1, 0]),
  hhea: bytes([4, 0x10000], [2, 900, -300, 0, most, 0, 0, box4[2]!, 1, 0, 0, 0, 0, 0, 0, 0, n]),
  hmtx: bytes([2, ...wide.flatMap((w, i) => [w, bounds(glyphs[i]!.lines)[0]!])]),
  loca: bytes([4, ...loca]),
  maxp: bytes([4, 0x10000], [2, n, Math.max(...glyphs.map((g) => g.lines.flat().length)), Math.max(...glyphs.map((g) => g.lines.length)), 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]),
  name: Buffer.concat([bytes([2, 0, NAMES.length, 6 + NAMES.length * 12, ...NAMES.flatMap(([id], i) => { const len = texts[i]!.length, row = [3, 1, 0x409, id, len, from]; from += len; return row; })]), ...texts]),
  post: bytes([4, 0x30000, 0], [2, -100, 50], [4, 0, 0, 0, 0, 0]),
};
const sum = (b: Buffer) => { const p = Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]); let s = 0; for (let i = 0; i < p.length; i += 4) s = (s + p.readUInt32BE(i)) >>> 0; return s; };
const tags = Object.keys(TABLES).sort(), whole = 12 + tags.length * 16 + tags.reduce((s, t) => s + Math.ceil(TABLES[t]!.length / 4) * 4, 0), pow = 2 ** Math.floor(Math.log2(tags.length));
let place = 12 + tags.length * 16;
const plain = bytes([4, 0x10000], [2, tags.length, pow * 16, Math.log2(pow), (tags.length - pow) * 16]), index = tags.map((t) => { const row = Buffer.concat([Buffer.from(t), bytes([4, sum(TABLES[t]!), place, TABLES[t]!.length])]); place += Math.ceil(TABLES[t]!.length / 4) * 4; return row; });
const total = (sum(Buffer.concat([plain, ...index])) + tags.reduce((s, t) => s + sum(TABLES[t]!), 0)) % 2 ** 32;
TABLES.head!.writeUInt32BE((0xb1b0afba - total + 2 ** 32) % 2 ** 32, 8);
let put = 44 + tags.length * 20;
const rows: Buffer[] = [], bodies: Buffer[] = [];
for (const t of tags) {
  const raw = TABLES[t]!, zip = deflateSync(raw, { level: 9 }), body = zip.length < raw.length ? zip : raw, check = t === 'head' ? sum(Buffer.concat([raw.subarray(0, 8), Buffer.alloc(4), raw.subarray(12)])) : sum(raw);
  rows.push(Buffer.concat([Buffer.from(t), bytes([4, put, body.length, raw.length, check])]));
  bodies.push(body, Buffer.alloc((4 - (body.length % 4)) % 4));
  put += Math.ceil(body.length / 4) * 4;
}
const file = Buffer.concat([Buffer.from('wOFF'), bytes([4, 0x10000, put], [2, tags.length, 0], [4, whole], [2, 1, 0], [4, 0, 0, 0, 0, 0]), ...rows, ...bodies]);
writeFileSync(new URL('../../../public/fonts/signs.woff', import.meta.url), file);
console.log(`${SIGNS.length} signs, ${file.length} bytes`);
