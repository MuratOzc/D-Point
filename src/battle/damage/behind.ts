import { clamp } from '../../core/math.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { Family } from './armor.ts';
import type { CPart, CPlate } from './geom.ts';
import { at, scatter, unit, type Job } from './job.ts';

const DRAG: Record<string, [perM: number, max: number]> = {
  engine: [100, 160], transmission: [150, 150], breech: [260, 220], barrel: [220, 60], track_l: [25, 45], track_r: [25, 45],
  ammo: [45, 60], autoloader: [50, 60], fuel: [18, 30], radiator: [30, 30], traverse: [80, 40], elevation: [80, 40], launcher: [30, 15],
  wing_l: [8, 12], wing_r: [8, 12], tail: [8, 12], crew: [10, 8],
};
export const partDrag = (p: CPart, path: number): number => {
  const [perM, max] = DRAG[p.type] ?? [40, 20];
  return Math.min(max, perM * path);
};

const BORE: Record<Family, number> = { ap: 1, apcr: 0.72, apds: 0.75, rod: 0.68, heat: 0.62, he: 0.5, hesh: 0.4 };
export const coreDamage = (f: Family, cal: number, energy: number): number => 0.3 * cal ** 1.3 * BORE[f] * (0.55 + 0.45 * clamp(energy, 0, 1));
export const wear = (f: Family, cal: number, pen: number, p: CPart): number =>
  coreDamage(f, cal, 1) * clamp((pen / p.hardMm - 1) / 1.5, 0, 1) * Math.min(1, cal / 50) ** (p.type === 'track_l' || p.type === 'track_r' ? 1.5 : 0.75);
export const crewByCore = (cal: number): number => (cal >= 25 ? 3 : 0.3 + cal * 0.032);

interface SpallSpec { base: number; perCal: number; cone: number; power: number; pierce: number; }
const SPALL: Record<Family, SpallSpec> = {
  ap: { base: 3, perCal: 0.34, cone: 0.45, power: 0.45, pierce: 6 },
  apcr: { base: 3, perCal: 0.24, cone: 0.34, power: 0.42, pierce: 6 },
  apds: { base: 3, perCal: 0.26, cone: 0.34, power: 0.45, pierce: 7 },
  rod: { base: 4, perCal: 0.48, cone: 0.58, power: 0.56, pierce: 9 },
  heat: { base: 3, perCal: 0.34, cone: 0.34, power: 0.55, pierce: 6 },
  he: { base: 4, perCal: 0.26, cone: 0.7, power: 0.42, pierce: 4 },
  hesh: { base: 6, perCal: 0.4, cone: 0.6, power: 0.58, pierce: 8 },
};

const WIDE_SHARE = 0.35;
export function spall(job: Job, p: V3, dir: V3, plate: CPlate, f: Family, margin: number): void {
  const cal = job.shell.caliberMm, s = SPALL[f], mm = plate.baseMm;
  const bulk = clamp((mm / (cal * 0.45)) ** 0.6, 0.2, 1), small = clamp(cal / 60, 0.35, 1);
  const n = Math.round((s.base + s.perCal * cal) * (0.55 + 0.6 * margin) * bulk);
  const inward = job.scene.dirFrom(plate.gi, plate.n, [0, 0, 0]), flip = inward[0] * dir[0] + inward[1] * dir[1] + inward[2] * dir[2] < 0 ? -1 : 1;
  const w = f === 'hesh' || f === 'he' ? 0.85 : 0.22;
  const axis = unit(dir[0] * (1 - w) + inward[0] * flip * w, dir[1] * (1 - w) + inward[1] * flip * w, dir[2] * (1 - w) + inward[2] * flip * w);
  const from = at(p, dir, 0.01);
  for (let i = 0; i < n; i++) {
    const e = job.rng.range(0.55, 1.15) * small * (0.75 + 0.4 * margin);
    job.splinter(from, scatter(axis, s.cone * (job.rng.chance(WIDE_SHARE) ? 2 : 1), job.rng), 5, s.pierce * small * e, s.power * e, 'spall');
  }
}

export function burst(job: Job, p: V3, dir: V3, tntKg: number): void {
  const n = Math.round(clamp(8 + 130 * Math.sqrt(tntKg), 8, 70)), power = 0.52 * clamp((tntKg / 0.08) ** 0.2, 0.45, 1.25);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963 + job.rng.next();
    const out = unit(Math.cos(a) * r + dir[0] * 0.55, y + dir[1] * 0.55, Math.sin(a) * r + dir[2] * 0.55);
    job.splinter(p, out, 4, 5, power * job.rng.range(0.6, 1.2), 'frag');
  }
  overpressure(job, p, tntKg, 0.65);
}

export function overpressure(job: Job, p: V3, tntKg: number, k: number): void {
  const reach = 1.65 * Math.cbrt(tntKg) * k;
  if (reach < 0.12) return;
  for (const part of job.c.parts) {
    const d = job.scene.partDist(part, p);
    if (d > reach * 1.8) continue;
    const load = clamp((1.8 * reach - d) / (0.9 * reach), 0, 1);
    if (part.kind === 'crew') job.hurt(part, load >= 0.95 ? 2 : load * 0.75, 'blast');
    else if (!part.external) job.hurt(part, load * 14 * Math.cbrt(tntKg), 'blast');
  }
}
