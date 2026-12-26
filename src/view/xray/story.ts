import * as THREE from 'three';
import { polyNormal } from '../../content/blueprint.ts';
import { getDef } from '../../content/index.ts';
import type { ArmorPlate } from '../../core/types/armour.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { FragmentRay, HitReport, PlateHit } from '../../core/types/hits.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import { clamp } from '../../core/math.ts';
import type { Subject } from './subject.ts';
import { HOLD_S, harmed } from './turn.ts';

export type Pace = 'inset' | 'quick' | 'big' | 'film';
interface Tempo { strike: number; reach: number; hold: number; core: number; ray: number; gap: number; verdict: number; tail: number; }
const TEMPO: Record<Pace, Tempo> = {
  inset: { strike: 0.62, reach: 6, hold: 0.24, core: 0.3, ray: 6.5, gap: 0.06, verdict: 0.12, tail: 0 },
  quick: { strike: 0.14, reach: 4, hold: 0.04, core: 0.14, ray: 12, gap: 0.03, verdict: 0.1, tail: 0 },
  big: { strike: 2.3, reach: 9, hold: 1.0, core: 1.15, ray: 2, gap: 0.2, verdict: 0.35, tail: 2.6 },
  film: { strike: 0, reach: 0, hold: 0.5, core: 0.75, ray: 2.4, gap: 0.14, verdict: 0.15, tail: 4 },
};
const BIG_LENGTH = 9;
const FILM_TOLD_S = 2.2;

export interface Leg { from: THREE.Vector3; to: THREE.Vector3; t0: number; t1: number; jet: boolean; hit: boolean; }
export interface Streak { from: THREE.Vector3; to: THREE.Vector3; t0: number; t1: number; hit: boolean; frag: boolean; }
export interface PlateBeat { hit: PlateHit; plate: ArmorPlate | null; point: THREE.Vector3; normal: THREE.Vector3; t: number; entering: boolean; }
export interface PartBeat { slot: number; name: string; crew: boolean; killed: boolean; from: number; to: number; at: THREE.Vector3; t: number; }
export interface Story {
  report: HitReport;
  shell: ShellDef | null;
  pace: Pace;
  dir: THREE.Vector3;
  entry: THREE.Vector3;
  approach: THREE.Vector3;
  start: number;
  strike: number;
  legs: Leg[];
  rays: Streak[];
  plates: PlateBeat[];
  key: PlateBeat | null;
  parts: PartBeat[];
  bursts: { at: THREE.Vector3; t: number; size: number }[];
  finale: { kind: 'ammo' | 'fire' | 'pressure' | 'breakup'; at: THREE.Vector3; t: number; name?: string } | null;
  crew: number;
  verdict: number;
  end: number;
  focus: THREE.Vector3;
  extent: number;
  pathEnd: THREE.Vector3;
}

const V = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
const finite = (p: V3 | undefined): p is V3 => !!p && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]);

export function findShell(r: HitReport): ShellDef | null {
  try {
    for (const w of getDef(r.shooterDef).weapons) for (const a of w.ammo) if (a.shell.name === r.shell || a.shell.id === r.shell) return a.shell;
  } catch { }
  return null;
}
const solidRay = (k: FragmentRay['kind']) => k === 'core' || k === 'jet';

function chain(rays: FragmentRay[], entry: THREE.Vector3) {
  const left = rays.filter((r) => solidRay(r.kind) && finite(r.from) && finite(r.to)), out: FragmentRay[] = [], tip = entry.clone();
  while (left.length) {
    let best = 0, bd = Infinity;
    left.forEach((r, i) => { const d = tip.distanceToSquared(V(r.from)); if (d < bd) { bd = d; best = i; } });
    const r = left.splice(best, 1)[0];
    out.push(r);
    tip.copy(V(r.to));
  }
  return out;
}

function boxEntry(from: THREE.Vector3, to: THREE.Vector3, inv: THREE.Matrix4, c: V3, s: V3) {
  const a = from.clone().applyMatrix4(inv), d = to.clone().applyMatrix4(inv).sub(a);
  let lo = 0, hi = 1;
  for (const k of [0, 1, 2] as const) {
    const o = a.getComponent(k) - c[k], v = d.getComponent(k), h = s[k] / 2 + 0.02;
    if (Math.abs(v) < 1e-7) { if (Math.abs(o) > h) return -1; continue; }
    const p = (-h - o) / v, q = (h - o) / v;
    lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q));
  }
  return lo <= hi ? lo : -1;
}

export function tell(r: HitReport, s: Subject, pace: Pace, start = 0): Story {
  const k = TEMPO[pace], { def } = s, shell = findShell(r);
  const dir = finite(r.dir) && Math.hypot(...r.dir) > 0.01 ? V(r.dir).normalize() : new THREE.Vector3(0, 0, -1);
  const entry = finite(r.entry) ? V(r.entry) : new THREE.Vector3(0, def.dims[1] * 0.5, 0);
  const splash = r.outcome === 'splash' || (!r.rays.some((x) => solidRay(x.kind)) && r.rays.length > 0);
  const strike = start + k.strike;

  const plates: PlateBeat[] = r.plates.filter((p) => finite(p.point)).map((hit) => {
    const plate = s.plates.get(hit.plateId) ?? null, point = s.toHull(hit.group, hit.point);
    const normal = plate ? V(polyNormal(plate.verts)).transformDirection(s.frames[hit.group].matrixWorld) : dir.clone().negate();
    const entering = splash || normal.dot(dir) <= 0;
    if (!entering) normal.negate();
    return { hit, plate, point, normal, t: strike, entering };
  });
  const main = plates.filter((p) => !(p.hit.material === 'track' || p.hit.material === 'spaced' || p.hit.material === 'era') || p.hit.result !== 'pen');
  const front = main.filter((p) => p.entering), pool = front.length ? front : main.length ? main : plates;
  const barred = r.outcome === 'pen' || (r.outcome === 'kill' && !splash) ? [] : pool.filter((p) => p.hit.result !== 'pen');
  const key = barred.length ? barred[barred.length - 1] : pool.reduce<PlateBeat | null>((b, p) => (!b || p.hit.effectiveMm > b.hit.effectiveMm ? p : b), null);

  const raw = splash ? [] : chain(r.rays, entry);
  if (!raw.length && !splash) {
    const n = key?.normal ?? dir.clone().negate();
    if (r.outcome === 'ricochet') {
      const out = dir.clone().addScaledVector(n, -1.6 * dir.dot(n)).normalize().multiplyScalar(2.5).add(entry);
      raw.push({ from: [entry.x, entry.y, entry.z], to: [out.x, out.y, out.z], kind: 'core', hit: false });
    } else if (r.outcome === 'pen' || r.outcome === 'kill') {
      const out = entry.clone().addScaledVector(dir, 1.4);
      raw.push({ from: [entry.x, entry.y, entry.z], to: [out.x, out.y, out.z], kind: 'core', hit: true });
    }
  }
  const total = raw.reduce((a, x) => a + V(x.from).distanceTo(V(x.to)), 0);
  const speed = Math.max(total, 0.6) / (k.core * clamp(total / 2.2, 0.55, 1.5));
  const points: { p: THREE.Vector3; d: number }[] = [];
  let run = 0;
  for (const x of raw) { points.push({ p: V(x.from), d: run }); run += V(x.from).distanceTo(V(x.to)); points.push({ p: V(x.to), d: run }); }
  const along = (q: THREE.Vector3): number => {
    let best = 0, bd = Infinity;
    const seg = new THREE.Line3(), c = new THREE.Vector3();
    for (let i = 0; i < points.length; i += 2) {
      seg.set(points[i].p, points[i + 1].p);
      const f = seg.closestPointToPointParameter(q, true), d = seg.at(f, c).distanceToSquared(q);
      if (d < bd - 1e-6) { bd = d; best = points[i].d + (points[i + 1].d - points[i].d) * f; }
    }
    return best;
  };
  const keyAt = key ? along(key.point) : 0;
  const when = (d: number) => strike + d / speed + (d > keyAt + 0.015 ? k.hold : 0);
  const legs: Leg[] = [];
  for (let i = 0; i < raw.length; i++) {
    const a = points[i * 2], b = points[i * 2 + 1], jet = raw[i].kind === 'jet', hit = raw[i].hit;
    if (a.d < keyAt - 0.02 && b.d > keyAt + 0.02) {
      const mid = a.p.clone().lerp(b.p, (keyAt - a.d) / (b.d - a.d));
      legs.push({ from: a.p, to: mid, t0: when(a.d), t1: strike + keyAt / speed, jet, hit }, { from: mid, to: b.p, t0: strike + keyAt / speed + k.hold, t1: when(b.d), jet, hit });
    } else legs.push({ from: a.p, to: b.p, t0: a.d > keyAt - 0.02 ? strike + a.d / speed + k.hold : when(a.d), t1: when(b.d), jet, hit });
  }
  for (const p of plates) p.t = splash ? strike : strike + along(p.point) / speed;
  plates.sort((a, b) => a.t - b.t);

  const rays: Streak[] = r.rays.filter((x) => (splash || !solidRay(x.kind)) && finite(x.from) && finite(x.to)).map((x, i) => {
    const from = V(x.from), to = V(x.to), t0 = (splash ? strike : when(along(from) + 0.03)) + (i % 7) * 0.012 * k.hold;
    return { from, to, t0, t1: t0 + Math.max(0.05, from.distanceTo(to) / k.ray), hit: x.hit, frag: x.kind === 'frag' };
  });

  const bursts: Story['bursts'] = [];
  const tnt = shell?.tntKg ?? 0, sizeOf = (kg: number) => clamp(0.42 * Math.cbrt(Math.max(kg, 0.01)) * 2.2, 0.22, 3.2);
  if (splash) bursts.push({ at: entry, t: strike, size: clamp(sizeOf(tnt || 5), 0.7, pace === 'big' ? 1.9 : 1.3) });
  else {
    const frags = rays.filter((x) => x.frag);
    if (frags.length > 3) {
      const at = frags[0].from;
      bursts.push({ at, t: Math.min(...frags.map((f) => f.t0)), size: sizeOf(tnt || 0.1) });
    } else if (['HE', 'HEVT', 'HESH', 'BOMB', 'GBU', 'ROCKET', 'HEAT', 'ATGM', 'NUKE'].includes(r.shellType)) bursts.push({ at: entry, t: strike, size: sizeOf(tnt || 0.5) });
  }

  const inverse = { hull: s.frames.hull.matrixWorld.clone().invert(), turret: s.frames.turret.matrixWorld.clone().invert(), gun: s.frames.gun.matrixWorld.clone().invert() };
  const parts: PartBeat[] = [];
  for (const p of r.parts) {
    const crew = p.kind === 'crew', vol = crew ? def.crew[p.index] : def.modules[p.index];
    if (!vol) continue;
    const at = s.toHull(vol.group, vol.center), max = crew ? 1 : def.modules[p.index].hp || 1;
    let t = Infinity;
    for (const x of [...legs, ...rays]) {
      const f = boxEntry(x.from, x.to, inverse[vol.group], vol.center, vol.size);
      if (f >= 0) t = Math.min(t, x.t0 + (x.t1 - x.t0) * f);
    }
    if (t === Infinity) {
      const b = bursts[0], o = b?.at ?? entry;
      t = (b?.t ?? strike + k.hold + k.core) + o.distanceTo(at) / (k.ray * 1.5) + k.gap;
    }
    const wear = (hp: number) => (hp <= 0 ? 1 : clamp(1 - hp / max, 0, 1) * 0.72);
    parts.push({ slot: crew ? p.index : def.crew.length + p.index, name: p.name || vol.name, crew, killed: p.killed || p.after <= 0, from: wear(p.before), to: p.killed ? 1 : Math.max(0.3, wear(p.after)), at, t });
  }
  parts.sort((a, b) => a.t - b.t);
  for (let i = 1; i < parts.length; i++) parts[i].t = Math.max(parts[i].t, parts[i - 1].t + k.gap / Math.max(1, parts.length / 6));

  let last = strike + k.hold * 0.6;
  for (const x of [...legs, ...parts.map((p) => ({ t1: p.t })), ...rays.slice(0, 20)]) last = Math.max(last, x.t1);
  const wreck = parts.find((p) => p.killed && !p.crew && ['ammo', 'autoloader'].includes(def.modules[p.slot - def.crew.length]?.type ?? ''));
  const burnt = parts.find((p) => !p.crew && ['fuel', 'engine'].includes(def.modules[p.slot - def.crew.length]?.type ?? ''));
  const centre = new THREE.Vector3(0, def.dims[1] * 0.5, 0);
  let finale: Story['finale'] = null;
  if (r.outcome === 'kill') {
    const c = r.deathCause, t = last + k.gap;
    if (c === 'ammo') finale = { kind: 'ammo', at: (wreck ?? parts.find((p) => p.killed))?.at ?? centre, t, name: wreck?.name };
    else if (c === 'fire' || c === 'fuel') finale = { kind: 'fire', at: burnt?.at ?? centre, t };
    else if (c === 'overpressure' || c === 'nuke') finale = { kind: 'pressure', at: bursts[0]?.at ?? entry, t: Math.min(t, strike + k.hold * 0.4 + 0.1) };
    else if (c === 'breakup') finale = { kind: 'breakup', at: parts.find((p) => p.killed)?.at ?? centre, t };
  }
  if (finale) last = Math.max(last, finale.t + k.gap * 2);
  if (pace === 'film' && last > FILM_TOLD_S) {
    const f = FILM_TOLD_S / last;
    for (const x of [...legs, ...rays]) { x.t0 *= f; x.t1 *= f; }
    for (const x of [...plates, ...parts, ...bursts, ...(finale ? [finale] : [])]) x.t *= f;
    last = FILM_TOLD_S;
  }
  const verdict = last + k.verdict;
  const end = pace === 'big' ? Math.max(start + BIG_LENGTH, verdict + k.tail) : pace === 'film' ? verdict + k.tail + (r.outcome === 'kill' ? 0.35 : 0) : verdict + (harmed(r) ? HOLD_S.damage : HOLD_S.none);

  const pathEnd = legs.length ? legs.filter((l) => l.t1 <= last).at(-1)?.to ?? legs.at(-1)!.to : entry.clone().addScaledVector(dir, 0.3);
  const near = pathEnd.clone().sub(entry).clampLength(0, 1.6).add(entry);
  const area = new THREE.Box3().setFromPoints([entry, ...(r.outcome === 'ricochet' ? [] : [near]), ...parts.map((p) => p.at)]);
  if (splash) area.setFromPoints([entry.clone().sub(centre).clampLength(0, 5).multiplyScalar(0.75).add(centre), centre]);
  const focus = area.getCenter(new THREE.Vector3()), extent = area.getSize(new THREE.Vector3()).length() / 2;
  const bomb = splash && ['BOMB', 'GBU', 'NUKE', 'ROCKET', 'HE'].includes(r.shellType);
  const approach = bomb ? new THREE.Vector3(dir.x * 0.45, -0.9, dir.z * 0.45).normalize() : dir;
  return { report: r, shell, pace, dir, entry, approach, start, strike, legs, rays, plates, key, parts, bursts, finale, crew: def.crew.length, verdict, end, focus, extent, pathEnd };
}

export function roundAt(s: Story, t: number, pos: THREE.Vector3, dir: THREE.Vector3): boolean {
  if (t < s.start) return false;
  if (t < s.strike) {
    const f = (s.strike - t) / (s.strike - s.start);
    dir.copy(s.approach);
    pos.copy(s.entry).addScaledVector(s.approach, -TEMPO[s.pace].reach * f * (0.55 + 0.45 * f));
    return true;
  }
  if (s.bursts.some((b) => t >= b.t)) return false;
  let prev: Leg | null = null;
  for (const l of s.legs) {
    if (t < l.t0) { if (!prev) { pos.copy(s.entry); dir.copy(s.dir); } return !l.jet; }
    dir.copy(l.to).sub(l.from);
    if (dir.lengthSq() < 1e-6) dir.copy(s.dir); else dir.normalize();
    pos.copy(l.from).lerp(l.to, clamp((t - l.t0) / Math.max(l.t1 - l.t0, 1e-4), 0, 1));
    if (t <= l.t1) return !l.jet;
    prev = l;
  }
  if (!prev) { pos.copy(s.entry); dir.copy(s.dir); return t < s.strike + 0.4 && s.report.shellType !== 'HEAT'; }
  return !prev.jet && s.report.outcome !== 'ricochet' && t < s.end;
}

const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const mm = (v: number) => (v < 10 ? v.toFixed(1) : String(Math.round(v)));
export interface Verdict { title: string; reason: string; tone: 'kill' | 'pen' | 'hold' | 'glance' | 'minor'; }
const DEATH: Record<DeathCause, string> = {
  ammo: 'Ammunition detonated', crew: 'Crew knocked out', fire: 'Burned out', overpressure: 'Blast overpressure', crash: 'Crashed', breakup: 'Airframe broke up',
  nuke: 'Vaporised', bailout: 'Crew bailed out', drowned: 'Drowned', fuel: 'Fuel exploded',
};
export function fatal(s: Story, cause: DeathCause, lateS: number): string {
  const r = s.report, k = s.key?.hit, lost = r.parts.filter((p) => p.killed), crew = lost.filter((p) => p.kind === 'crew').length, part = (re: RegExp) => lost.find((p) => p.kind === 'module' && re.test(p.name))?.name;
  const way = r.outcome === 'splash' ? 'Burst close by' : k?.result === 'pen' ? `Through the ${lower(k.name)}` : '', late = lateS >= 1 ? `${Math.round(lateS)} s later` : '';
  const torn = part(/wing|tail/i), first = lost.find((p) => p.kind === 'module')?.name;
  const did: Record<DeathCause, string> = {
    ammo: late ? `it burned, ${late} the ammunition blew up` : 'the ammunition blew up', fire: late ? `it caught fire and burned out ${late}` : 'it caught fire', fuel: late ? `it burned, ${late} the fuel exploded` : 'the fuel exploded',
    crew: late ? `the last crew died ${late}` : crew >= s.crew ? 'the whole crew was lost' : crew ? `it killed ${crew === 1 ? `the ${lower(lost.find((p) => p.kind === 'crew')!.name)}` : `${crew} of ${s.crew} crew`}, too few were left` : 'the crew was lost', overpressure: 'the blast killed the crew', breakup: torn ? `it tore off the ${lower(torn)}` : 'the aircraft broke up',
    crash: `${first ? `it cost you the ${lower(first)}, ` : ''}you crashed${late ? ` ${late}` : ''}`, nuke: '', bailout: '', drowned: '',
  };
  const line = way ? `${way}, ${did[cause]}` : did[cause];
  return line.charAt(0).toUpperCase() + line.slice(1);
}
export function plateLine(s: Story): string {
  const k = s.key?.hit;
  return k?.result === 'pen' ? `${mm(k.thicknessMm)} mm at ${Math.round(k.angleDeg)}° count as ${mm(k.effectiveMm)} mm, this round goes through ${mm(k.penMm)} mm` : '';
}
export function judge(s: Story): Verdict {
  const r = s.report, k = s.key?.hit;
  const sum = k ? `${mm(k.penMm)} mm of penetration against ${mm(k.effectiveMm)} mm of effective armour` : '';
  const lost = r.parts.filter((p) => p.killed), down = lost.length, crew = lost.filter((p) => p.kind === 'crew').length;
  switch (r.outcome) {
    case 'kill': {
      const how = k?.result === 'pen' ? `Through the ${lower(k.name)}, ${mm(k.penMm)} mm against ${mm(k.effectiveMm)} mm` : '', rack = s.finale?.name;
      const what: Partial<Record<DeathCause, string>> = {
        ammo: rack ? `setting off the ${lower(rack)}` : 'setting off the ammunition', crew: crew ? `knocking out ${crew} of ${s.crew} crew` : 'no crew left to fight on', overpressure: 'the blast wave reached the crew',
        fuel: 'igniting the fuel', fire: 'starting a fire that spread', breakup: `tearing away the ${lower(lost.find((p) => /wing|tail/i.test(p.name))?.name ?? 'airframe')}`,
      };
      const why = what[r.deathCause ?? 'crash'] ?? 'critical damage';
      return { title: r.deathCause ? DEATH[r.deathCause] : 'Destroyed', reason: how ? `${how}: ${why}` : why.charAt(0).toUpperCase() + why.slice(1), tone: 'kill' };
    }
    case 'pen': return { title: 'Penetrated', reason: r.parts.length ? sum : sum ? `${sum}; nothing vital in the path` : 'Nothing vital in the path', tone: 'pen' };
    case 'ricochet': return { title: 'Ricochet', reason: k ? `${Math.round(k.angleDeg)}° on the ${lower(k.name)}: too shallow to bite` : 'Struck too shallow to bite', tone: 'glance' };
    case 'nopen': return { title: 'Stopped by armour', reason: k ? sum : 'The plate held', tone: 'hold' };
    case 'external': return { title: 'External damage', reason: k && k.result !== 'pen' ? sum : 'The hit stayed outside the hull', tone: 'minor' };
    case 'splash': return { title: down ? 'Fragments struck home' : 'Near miss', reason: 'Blast and splinters from a close burst', tone: down ? 'pen' : 'minor' };
  }
}
