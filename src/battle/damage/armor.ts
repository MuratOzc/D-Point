import { DEG, clamp, invLerp } from '../../core/math.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { CPlate } from './geom.ts';

export type Family = 'ap' | 'apcr' | 'apds' | 'rod' | 'heat' | 'he' | 'hesh';
export function familyOf(s: ShellDef): Family {
  switch (s.type) {
    case 'APCR': return 'apcr';
    case 'APDS': return 'apds';
    case 'APFSDS': return 'rod';
    case 'HEAT': case 'ATGM': return 'heat';
    case 'HESH': return 'hesh';
    case 'ROCKET': return (s.pen[0]?.[1] ?? 0) > s.caliberMm * 0.9 ? 'heat' : 'he';
    case 'HE': case 'HEVT': case 'BOMB': case 'GBU': case 'IRAAM': case 'NUKE': return 'he';
    default: return 'ap';
  }
}

export const SLOPE: Record<Family, { normDeg: number; exp: number; core: number; td: number }> = {
  ap: { normDeg: 4, exp: 1.75, core: 1, td: 0.22 },
  apcr: { normDeg: 0, exp: 2.1, core: 0.5, td: 0.1 },
  apds: { normDeg: 1, exp: 1.5, core: 0.42, td: 0.1 },
  rod: { normDeg: 0, exp: 0.96, core: 0.24, td: 0 },
  heat: { normDeg: 0, exp: 1, core: 1, td: 0 },
  he: { normDeg: 0, exp: 0.6, core: 1, td: 0 },
  hesh: { normDeg: 0, exp: 0.35, core: 1, td: 0 },
};
export const PEN_SIGMA = 0.025;
export const PEN_SPREAD = 0.05;

export const breachMm = (tntKg: number): number => (tntKg > 0 ? 21 * tntKg ** 0.45 : 0);

const multiplier = (f: Family, p: CPlate) => {
  const ke = p.src.ke ?? 1, ce = p.src.ce ?? 1;
  return f === 'heat' ? ce : f === 'hesh' ? Math.max(ke, ce) : f === 'he' ? 1 : ke;
};

export function effectiveMm(f: Family, calMm: number, p: CPlate, cos: number, tandem = false): number {
  const s = SLOPE[f], base = p.baseMm, d = calMm * s.core;
  let deg = Math.acos(clamp(cos, 0, 1)) / DEG;
  const sin2 = 1 - cos * cos;
  deg = Math.max(0, deg - s.normDeg - (s.td > 0 ? clamp((d / Math.max(base, 0.1) - 1.5) * 3, 0, 25) : 0));
  const slope = Math.max(0.05, Math.cos(deg * DEG)) ** -s.exp;
  const td = s.td > 0 ? clamp(base / d, 0.35, 2) ** (s.td * sin2) : 1;
  return base * (tandem && p.src.material === 'era' ? 1 : multiplier(f, p)) * Math.max(1, slope * td);
}

export function ricochetChance(shell: ShellDef, f: Family, p: CPlate, cos: number): number {
  const over = (shell.caliberMm * SLOPE[f].core) / Math.max(p.baseMm * multiplier(f, p), 0.1);
  if (over >= 7) return 0;
  const a = Math.acos(clamp(cos, 0, 1)) / DEG - clamp((over - 1.5) * 4, 0, 22), [a0, a50, a100] = shell.ricochet;
  const chance = a <= a0 ? 0 : a < a50 ? 0.5 * invLerp(a0, a50, a) : a < a100 ? 0.5 + 0.5 * invLerp(a50, a100, a) : 1;
  return p.src.material === 'track' ? chance * 0.3 : chance;
}

export function residual(f: Family, pen: number, eff: number): number {
  if (eff >= pen) return 0;
  if (f === 'rod' || f === 'heat') return pen - eff;
  const keep = f === 'ap' ? 0.92 : 0.8;
  return pen * keep * (1 - (eff / pen) ** 1.4) ** 0.714;
}

export function jetFalloff(gapM: number, calMm: number): number {
  const cal = (gapM * 1000) / calMm;
  return cal <= 5 ? 1 : 1 / (1 + ((cal - 5) / 14) ** 1.3);
}

export function penChance(pen: number, eff: number): number {
  const z = (pen / Math.max(eff, 1e-3) - 1) / PEN_SIGMA;
  if (z >= PEN_SPREAD / PEN_SIGMA) return 1;
  if (z <= -PEN_SPREAD / PEN_SIGMA) return 0;
  return 1 / (1 + Math.exp(-1.7 * z));
}
