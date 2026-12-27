import * as THREE from 'three';
import { Rng } from '../../../core/math.ts';
import type { ArmorPlate } from '../../../core/types/armour.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import { polyNormal } from '../../../content/blueprint.ts';
import { CLOTH, LEAF, STICK } from './leaves.ts';

type V = THREE.Vector3;
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = vec(0, 1, 0);
interface Face { name: string; n: V; vs: V[]; c: V; d: number; r: number; area: number; }
interface Ball { c: V; r: number; }
export interface Clear { group: 'hull' | 'turret'; c: V; r: number; }
export const clearings = (art: { group: 'hull' | 'turret' | 'gun'; geo: THREE.BufferGeometry }[], level: 1 | 2 | 3): Clear[] => art.flatMap(({ group, geo }) => (group === 'gun' ? [] : [{ group, c: geo.boundingSphere!.center, r: Math.max(0.6, geo.boundingSphere!.radius * (level === 3 ? 0.92 : 0.96)) }]));
export type Growth = { hull: THREE.BufferGeometry | null; turret: THREE.BufferGeometry | null };

const BARE = /hatch|cupola|visor|periscope|slot|sight|imager|notch|aperture|embrasure|\bport|recess|\bring\b|underside|floor|belly|grille|mesh|intake|mantlet|collar|MG ball|door|blow-off|blast|slat|end plate|inner face|lower (front|nose|rear|glacis)|\blfp|\bnose|rear low|final drive|differential|mount|front frame|bin/i;
const EYES = /hatch|cupola|visor|periscope|slot|sight|imager|notch|MG ball/i;
const PLAN = [
  null,
  { gap: 0.92, fan: 2, len: [0.62, 0.95], tilt: [0.2, 0.55], ropes: 1, net: 0, rags: 8 },
  { gap: 0.4, fan: 2, len: [0.55, 0.92], tilt: [0.25, 0.75], ropes: 2, net: 0.6, rags: 34 },
  { gap: 0.27, fan: 3, len: [0.6, 1.05], tilt: [0.35, 1.05], ropes: 2, net: 1, rags: 60 },
] as const;

const faces = (plates: ArmorPlate[]): Face[] => plates.map((p) => {
  const n = vec(...polyNormal(p.verts)), vs = p.verts.map((v) => vec(...v)), c = vs.reduce((s, v) => s.add(v), vec()).divideScalar(vs.length);
  let area = 0;
  for (let i = 1; i < vs.length - 1; i++) area += vs[i].clone().sub(vs[0]).cross(vs[i + 1].clone().sub(vs[0])).length() / 2;
  return { name: p.name, n, vs, c, d: n.dot(c), r: Math.max(...vs.map((v) => v.distanceTo(c))), area };
});
const _p = vec(), _e = vec(), _q = vec();
function strike(list: Face[], o: V, dir: V, far: number, front = false) {
  let best: { t: number; f: Face } | null = null;
  for (const f of list) {
    const k = f.n.dot(dir);
    if (Math.abs(k) < 1e-4 || (front && k > 0)) continue;
    const t = (f.d - f.n.dot(o)) / k;
    if (t < 1e-3 || t > far || (best && t > best.t)) continue;
    _p.copy(o).addScaledVector(dir, t);
    if (_p.distanceToSquared(f.c) > f.r * f.r + 1e-3) continue;
    if (f.vs.every((v, i) => _e.copy(f.vs[(i + 1) % f.vs.length]).sub(v).cross(_q.copy(_p).sub(v)).dot(f.n) > -1e-4)) best = { t, f };
  }
  return best;
}

class Sheaf {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly fol: number[] = [];
  private readonly ix: number[] = [];
  strip(layer: number, phase: number, rows: { a: V; b: V; na: V; nb: V; v: number; flex: number; ao: number }[], u0: number, u1: number) {
    const base = this.pos.length / 3;
    for (const r of rows) for (const [p, n, u] of [[r.a, r.na, u0], [r.b, r.nb, u1]] as const) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(u, r.v);
      this.fol.push(layer, phase, r.flex, r.ao);
    }
    for (let i = 0; i < rows.length - 1; i++) { const k = base + i * 2; this.ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  get empty(): boolean { return !this.ix.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('fol', new THREE.Float32BufferAttribute(this.fol, 4));
    g.setIndex(this.ix);
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 0.4;
    return g;
  }
}

function branch(s: Sheaf, rng: Rng, root: V, dir: V, n: V, len: number, layer: number, ao: number) {
  const cell = rng.int(4), phase = rng.next(), flip = rng.chance(0.5), u0 = (cell & 1) / 2 + 0.004, u1 = u0 + 0.492, v0 = cell < 2 ? 0.5 : 0, wide = len * rng.range(0.92, 1.1), droop = rng.range(0.05, 0.2) * len;
  const side = dir.clone().cross(n).normalize(), face = side.clone().cross(dir).normalize(), twist = rng.range(-0.5, 0.5);
  for (const turn of [twist, twist + 1.35]) {
    const w = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(face, Math.sin(turn)), out = face.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, -Math.sin(turn));
    const rows = [0, 0.52, 1].map((k) => {
      const c = root.clone().addScaledVector(dir, len * k).addScaledVector(UP, -droop * k * k), h = (wide / 2) * (k === 1 ? 0.96 : 1);
      const puff = (sg: number) => n.clone().multiplyScalar(0.55).addScaledVector(w, sg * 0.75).addScaledVector(dir, k * 0.7).addScaledVector(out, 0.25).addScaledVector(UP, 0.35).normalize();
      return { a: c.clone().addScaledVector(w, -h), b: c.clone().addScaledVector(w, h), na: puff(-1), nb: puff(1), v: v0 + 0.004 + k * 0.492, flex: k, ao: Math.min(1, ao + k * 0.6) };
    });
    s.strip(layer, phase, rows, flip ? u1 : u0, flip ? u0 : u1);
  }
  const twig = (from: number, to: V, r: number) => {
    const at = (k: number) => root.clone().addScaledVector(dir, len * k).addScaledVector(UP, -droop * k * k), a = at(from), rows = [0, 1].map((k) => {
      const c = a.clone().lerp(to, k), w = side.clone().multiplyScalar(r * (1 - k * 0.7));
      return { a: c.clone().sub(w), b: c.add(w), na: n, nb: n, v: k, flex: from + (Math.min(1, from + 0.45) - from) * k, ao: 0.6 };
    });
    s.strip(STICK, phase, rows, 0, 1);
  };
  const reach = (k: number, sg: number, f: number) => root.clone().addScaledVector(dir, len * k).addScaledVector(side, sg * len * 0.3).addScaledVector(face, f * len * 0.16).addScaledVector(UP, -droop * k * k);
  twig(0, root.clone().addScaledVector(dir, len * 0.42).addScaledVector(UP, -droop * 0.18), 0.011);
  twig(0.4, reach(0.84, rng.range(-0.3, 0.3), rng.range(-1, 1)), 0.007);
  twig(rng.range(0.2, 0.3), reach(rng.range(0.55, 0.7), 1, rng.range(-1, 1)), 0.006);
  twig(rng.range(0.3, 0.4), reach(rng.range(0.6, 0.78), -1, rng.range(-1, 1)), 0.006);
}
function rope(s: Sheaf, pts: { p: V; n: V }[], r: number) {
  if (pts.length < 2) return;
  for (const turn of [0, 1]) {
    const rows = pts.map(({ p, n }, i) => {
      const t = pts[Math.min(pts.length - 1, i + 1)].p.clone().sub(pts[Math.max(0, i - 1)].p).normalize(), w = turn ? n.clone() : t.clone().cross(n).normalize();
      return { a: p.clone().addScaledVector(w, -r), b: p.clone().addScaledVector(w, r), na: n.clone().addScaledVector(w, -0.9).normalize(), nb: n.clone().addScaledVector(w, 0.9).normalize(), v: i % 2 ? 0.98 : 0.52, flex: 0, ao: 0.85 };
    });
    s.strip(CLOTH, 0, rows, 0.02, 0.1);
  }
}
function rag(s: Sheaf, rng: Rng, p: V, n: V, len: number) {
  const tone = rng.int(4), u0 = 0.13 + tone * 0.2175, side = UP.clone().cross(n).normalize(), w = rng.range(0.03, 0.05), lean = rng.range(-0.35, 0.35), phase = rng.next();
  s.strip(CLOTH, phase, [0, 0.5, 1].map((k) => {
    const c = p.clone().addScaledVector(UP, -len * k).addScaledVector(side, lean * len * k).addScaledVector(n, 0.012 + 0.05 * k);
    return { a: c.clone().addScaledVector(side, -w), b: c.clone().addScaledVector(side, w), na: n, nb: n, v: 0.98 - k * 0.46, flex: k * 0.4, ao: 0.9 };
  }), u0, u0 + 0.2);
}

const LEAVES: Record<string, readonly number[]> = {
  USSR: [LEAF.birch, LEAF.birch, LEAF.spruce], USA: [LEAF.oak, LEAF.bush, LEAF.oak], Germany: [LEAF.oak, LEAF.spruce, LEAF.bush],
  Russia: [LEAF.birch, LEAF.bush, LEAF.spruce], 'United Kingdom': [LEAF.oak, LEAF.bush, LEAF.birch], Italy: [LEAF.bush, LEAF.oak], Turkey: [LEAF.oak, LEAF.bush],
};

function sapling(def: GroundDef, low: Sheaf, top: Sheaf, hull: Face[], turret: Face[], rng: Rng, free: (g: 'hull' | 'turret', p: V, stem: boolean) => boolean) {
  const plant = (g: 'hull' | 'turret', list: Face[], x: number, z: number, size: number) => {
    const h = strike(list, vec(x, 9, z), vec(0, -1, 0), 9, true);
    if (!h || !free(g, vec(x, 9 - h.t + 0.03, z), true)) return;
    const root = vec(x, 9 - h.t, z), lean = vec(x * 0.1, 1, -0.16).normalize(), kind = def.nation === 'Germany' ? LEAF.spruce : LEAF.birch;
    for (let k = 0; k < 3; k++) branch(g === 'hull' ? low : top, rng, root.clone().addScaledVector(lean, k * size * 0.2), vec(Math.cos(k * 2.1) * 0.3, 1, Math.sin(k * 2.1) * 0.3).add(lean).normalize(), vec(Math.sin(k * 2.1), 0.1, Math.cos(k * 2.1)).normalize(), size * (1 - k * 0.12), kind, 0.5);
  };
  const back = (list: Face[]) => Math.min(...list.flatMap((f) => f.vs.map((v) => v.z)));
  if (def.turret.yawLimit || !turret.length) { for (const s of [1, -1]) plant('hull', hull, s * 0.7, back(hull) * 0.42, 1.25); return; }
  plant('turret', turret, 0.55, back(turret) * 0.72, 1.35);
  plant('turret', turret, -0.62, back(turret) * 0.6, 1.05);
}

export function grow(def: GroundDef, level: 1 | 2 | 3, clear: Clear[]): Growth {
  const plan = PLAN[level], of = (g: string): Face[] => faces(def.plates.filter((p) => p.group === g && p.material !== 'track')), turret = of('turret'), hull = of('hull'), T = vec(...def.turret.pivot), G = vec(...def.gun.pivot), rng = new Rng(def.id.length * 977 + def.massT * 131 + level * 7919);
  const swing = turret.flatMap((f) => f.vs).map((v) => ({ r: Math.hypot(v.x, v.z), y: v.y + T.y })), reach = Math.max(0, ...swing.map((v) => v.r)), boreY = T.y + G.y, half = def.running.gauge / 2, track = def.running.wheelRadius * 2 + 0.15;
  const bores = [...new Set(def.weapons.filter((w) => w.mount === 'gun' || w.mount === 'coax').flatMap((w) => w.muzzles.map((m) => Math.round(m[0] * 5) / 5)))], barrelIn = Math.min(...def.gun.barrelLength ? [T.z + G.z] : [0]);
  const guns = of('gun'), boxes = [1, -1].map((s) => { const b = new THREE.Box3(); for (const f of guns) if (Math.abs(f.c.x) < 0.4 || Math.sign(f.c.x) === s) for (const v of f.vs) b.expandByPoint(vec(v.x + G.x, v.y + G.y, v.z + G.z)); return b.isEmpty() ? b : b.expandByScalar(0.12); });
  const eyes = (list: Face[]): Ball[] => [...new Set(list.filter((f) => EYES.test(f.name)).map((f) => f.name))].map((name) => { const q = list.filter((f) => f.name === name); const c = q.reduce((s, f) => s.add(f.c), vec()).divideScalar(q.length); return { c, r: Math.max(...q.flatMap((f) => f.vs.map((v) => v.distanceTo(c)))) + (level === 3 ? 0.06 : 0.16) }; });
  const under = (r: number) => Math.min(...swing.filter((v) => v.r > r - 0.05).map((v) => v.y), 99);

  const free = (g: 'hull' | 'turret', p: V, stem: boolean) => {
    if (g === 'turret') {
      for (const x of bores) if (p.z > G.z - 0.25 && Math.abs(p.x - x) < (level === 3 ? 0.3 : 0.42) && p.y > G.y - 0.6 && p.y < G.y + (level === 3 ? 0.55 : 1.4)) return false;
      if (boxes.some((b) => b.containsPoint(p))) return false;
      return true;
    }
    const x = p.x - T.x, z = p.z - T.z, r = Math.hypot(x, z);
    if (p.y < 0.4 || (def.airscrew && p.z < -def.dims[2] * 0.28)) return false;
    if (def.turret.yawLimit) return !(p.z > barrelIn - 0.35 && Math.abs(p.x - T.x) < 0.5 + Math.max(0, z) * 0.22 && p.y > boreY - 0.5);
    if (r < reach + 0.04 && p.y > under(r) - 0.03) return false;
    return p.y < boreY - def.gun.barrelRadius - (level === 3 ? 0.06 : 0.12 + (stem ? 0 : Math.min(0.12, r * 0.03)));
  };
  const make = (g: 'hull' | 'turret', list: Face[], s: Sheaf): void => {
    const art = clear.filter((c) => c.group === g), keep = [...eyes(list), ...art], base = g === 'turret' ? T.y : 0, kinds = LEAVES[def.nation] ?? [LEAF.oak, LEAF.bush], taken: V[] = [], front = Math.max(...list.map((f) => f.c.z)), roof = Math.max(...list.flatMap((f) => f.vs.map((v) => v.y)));
    for (const f of list) {
      if (BARE.test(f.name) || f.n.y < -0.35 || f.area < 0.015) continue;
      const wall = Math.abs(f.n.y) < 0.62, deck = f.n.y >= 0.62, ahead = f.n.z > 0.45;
      if (g === 'turret' && deck && level < 3) continue;
      if (level === 1 && deck && f.c.z > 0) continue;
      const tris = f.vs.slice(1, -1).map((v, i) => [f.vs[0], v, f.vs[i + 2]] as const);
      for (let i = Math.ceil((f.area / plan.gap ** 2) * 9); i > 0; i--) {
        const [a, b, c] = tris[rng.int(tris.length)], u = Math.sqrt(rng.next()), w = rng.next(), p = a.clone().multiplyScalar(1 - u).addScaledVector(b, u * (1 - w)).addScaledVector(c, u * w), y = p.y + base;
        if (y < (level === 3 ? 0.62 : level === 2 ? 0.95 : 1.05) || (g === 'hull' && Math.abs(p.x) < half + 0.05 && y < track && !ahead && f.n.z > -0.45)) continue;
        if (ahead && g === 'hull' && level < 3 && Math.abs(p.x) < half * 0.72) continue;
        if (g === 'turret' && deck && Math.hypot(p.x, p.z) < 0.5) continue;
        if (g === 'hull' && deck && level < 3 && Math.abs(p.x) < half * 0.62 && p.z > -def.dims[2] * 0.34) continue;
        const gap = plan.gap * (deck ? 1.25 : 1);
        if (taken.some((q) => q.distanceToSquared(p) < gap * gap) || keep.some((k) => k.c.distanceTo(p) < k.r)) continue;
        const o = p.clone().addScaledVector(f.n, 0.03);
        if (!free(g, o, true) || strike(list, o, f.n, wall ? 0.5 : 0.25)) continue;
        taken.push(p);
        const out = vec(p.x, 0, p.z * 0.7 - (g === 'hull' ? 0 : 0.15)).normalize(), along = wall ? UP.clone().addScaledVector(f.n, -f.n.y).normalize() : out.addScaledVector(f.n, -out.dot(f.n)).normalize(), cross = along.clone().cross(f.n).normalize();
        const hang = level === 3 && wall && rng.chance(g === 'hull' ? 0.45 : 0.25), tall = level === 3 && !ahead && p.z < front - 1 && y > roof + base - 0.4;
        for (let k = 0, tries = 0; k < plan.fan && tries < 10; tries++) {
          const spread = ((k + 0.5) / plan.fan - 0.5) * 1.5 + rng.range(-0.3, 0.3), a1 = rng.range(plan.tilt[0], plan.tilt[1]) * (ahead && g === 'hull' ? 0.6 : 1) * (deck ? 1 - tries * 0.1 : 1), len = rng.range(plan.len[0], plan.len[1]) * (tall ? 1.22 : 1) * (1 - tries * 0.07);
          const dir = along.clone().multiplyScalar(Math.cos(a1) * (hang ? -0.55 : 1)).addScaledVector(f.n, Math.sin(a1) + (hang ? 0.5 : 0)).addScaledVector(cross, spread).normalize(), root = p.clone().addScaledVector(f.n, 0.012).addScaledVector(dir, -len * 0.1);
          const tip = root.clone().addScaledVector(dir, len * 0.95), mid = root.clone().addScaledVector(dir, len * 0.55);
          if (!free(g, tip, false) || !free(g, mid, false) || keep.some((q) => q.c.distanceTo(mid) < q.r * 0.95 || q.c.distanceTo(tip) < q.r * 0.9) || art.some((q) => [0.3, 0.65, 1].some((f) => _e.copy(root).addScaledVector(dir, len * f).distanceTo(q.c) < q.r * 0.72 + len * 0.3)) || strike(list, o, dir, len * 0.75, true)) continue;
          branch(s, rng, root, dir, f.n, len, kinds[rng.chance(0.62) ? 0 : rng.int(kinds.length)], wall ? 0.3 : 0.42);
          k++;
        }
      }
    }
  };
  const bind = (s: Sheaf, g: 'hull' | 'turret', p: { p: V; n: V }[][], keep: Ball[]) => {
    for (const line of p) {
      let part: typeof line = [];
      for (const q of line) if (clear.some((c) => c.group === g && c.c.distanceTo(q.p) < c.r * 0.85)) { rope(s, part, 0.011); part = []; } else part.push(q);
      rope(s, part, 0.011);
      const n = Math.round((plan.rags * line.length) / Math.max(1, p.reduce((q, l) => q + l.length, 0)));
      for (let i = 0; i < n; i++) { const q = rng.pick(line); if (!keep.some((k) => k.c.distanceTo(q.p) < k.r * 0.8)) rag(s, rng, q.p, q.n, rng.range(0.12, 0.26)); }
    }
  };
  const net = (s: Sheaf, nu: number, nv: number, cell: number, probe: (u: number, v: number) => { p: V; n: V } | null, keep: Ball[], g: 'hull' | 'turret') => {
    const grid = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => probe(i / nu, j / nv)));
    const jag = Array.from({ length: nu + 1 }, () => rng.range(0.6, 1.1));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = [grid[j][i], grid[j][i + 1], grid[j + 1][i], grid[j + 1][i + 1]];
      if (q.some((k) => !k) || j / nv > jag[i]) continue;
      const [a, b, c, d] = q as { p: V; n: V }[], span = Math.max(a.p.distanceTo(b.p), a.p.distanceTo(c.p), b.p.distanceTo(d.p), c.p.distanceTo(d.p));
      if (span > cell * 2.4 || q.some((k) => keep.some((x) => x.c.distanceTo(k!.p) < x.r) || !free(g, k!.p, true))) continue;
      const u = (i % 4) / 4, v = 0.5 - ((j % 2) / 2) * 0.5;
      s.strip(CLOTH, 0.3, [{ a: a.p, b: b.p, na: a.n, nb: b.n, v: v - 0.004, flex: 0.06, ao: 0.8 }, { a: c.p, b: d.p, na: c.n, nb: d.n, v: v - 0.246, flex: 0.1, ao: 0.8 }], u + 0.002, u + 0.248);
    }
  };

  const top = new Sheaf(), low = new Sheaf();
  if (turret.length && !def.turret.yawLimit) {
    make('turret', turret, top);
    const walls = turret.filter((f) => !/ring|underside|roof|cupola|hatch/i.test(f.name)), ys = walls.flatMap((f) => f.vs.map((v) => v.y)), y0 = Math.min(...ys), y1 = Math.max(...ys), keep = [...eyes(turret), ...clear.filter((c) => c.group === 'turret')], mid = walls.reduce((q, f) => q + f.c.z / walls.length, 0);
    const at = (a: number, y: number, lift: number): { p: V; n: V } | null => {
      const dir = vec(-Math.sin(a), 0, -Math.cos(a)), o = vec(0, y, mid).addScaledVector(dir, -5), h = strike(walls, o, dir, 5, true);
      return h && { p: o.addScaledVector(dir, h.t).addScaledVector(h.f.n, lift), n: h.f.n.clone() };
    };
    const lines: { p: V; n: V }[][] = [];
    for (let k = 0; k < plan.ropes; k++) {
      let run: { p: V; n: V }[] = [];
      for (let i = 0; i <= 70; i++) {
        const h = at(0.85 + (i / 70) * (Math.PI * 2 - 1.7), y0 + (y1 - y0) * (0.74 - k * 0.36), 0.014);
        if (h && free('turret', h.p, true) && (!run.length || h.p.distanceTo(run[run.length - 1]!.p) < 0.5)) run.push(h); else if (run.length) { lines.push(run); run = h ? [h] : []; }
      }
      lines.push(run);
    }
    bind(top, 'turret', lines, keep);
    if (plan.net) net(top, 48, 6, 0.2, (u, v) => at(0.75 + u * (Math.PI * 2 - 1.5), y0 + (y1 - y0) * (0.96 - v * 0.9), 0.024), keep, 'turret');
  }
  make('hull', hull, low);
  if (level === 3) sapling(def, low, top, hull, turret, rng, free);
  const keep = [...eyes(hull), ...clear.filter((c) => c.group === 'hull')], L = def.dims[2] / 2;
  const beside = (sg: number, y: number, z: number, lift: number): { p: V; n: V } | null => {
    const o = vec(sg * 4, y, z), dir = vec(-sg, 0, 0), h = strike(hull, o, dir, 4 - half * 0.8, true);
    return h && { p: o.addScaledVector(dir, h.t).addScaledVector(h.f.n, lift), n: h.f.n.clone() };
  };
  const cover = (y: number) => { let n = 0; for (let i = 0; i < 24; i++) if (beside(1, y, (i / 23 - 0.5) * L * 1.7, 0)) n++; return n; };
  const high = Array.from({ length: 16 }, (_, i) => 1.0 + i * 0.05).reduce((b, y) => (cover(y) >= cover(b) - 1 ? y : b), 1.0) - 0.08;
  const lines: { p: V; n: V }[][] = [];
  for (const sg of [1, -1]) {
    let run: { p: V; n: V }[] = [];
    for (let i = 0; i <= 46; i++) { const h = beside(sg, high - 0.02 * Math.sin((i / 46) * Math.PI * 5) ** 2, (i / 46 - 0.5) * L * 1.8, 0.014); if (h && (!run.length || h.p.distanceTo(run[run.length - 1]!.p) < 0.4)) run.push(h); else if (run.length) { lines.push(run); run = h ? [h] : []; } }
    lines.push(run);
    if (plan.net) net(low, 32, 4, 0.2, (u, v) => (Math.abs(u - 0.5) < 0.5 * (level === 3 ? 1 : 0.86) ? beside(sg, high + 0.06 - v * (level === 3 ? 0.62 : 0.42), (u - 0.5) * L * 1.8, 0.024) : null), keep, 'hull');
  }
  bind(low, 'hull', lines, keep);
  return { hull: low.empty ? null : low.build(), turret: top.empty ? null : top.build() };
}
