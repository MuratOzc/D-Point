import { G, clamp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { AIR_IDS, getDef } from '../../content/index.ts';
import { airSpec, density, jetRam, soundSpeed, waveDrag } from '../air/spec.ts';

export interface Figures {
  top: number;
  climb: number;
  climbMs: number;
  circleS: number;
  circleMs: number;
  rollS: number;
  dive: number;
  punch: number;
}
const ALT = 1000, known = new WeakMap<AirDef, Figures>();

export function figures(def: AirDef): Figures {
  const hit = known.get(def);
  if (hit) return hit;
  const spec = airSpec(def), rho = density(ALT), sound = soundSpeed(ALT), sigma = rho / 1.225, { cd0, k, clMax } = def.aero, t = def.thrust;
  const thrust = (v: number) => (t.prop ? t.wet / Math.sqrt(1 + (v / spec.propV) ** 2) : t.wet * sigma ** 0.75 * (spec.supersonic ? jetRam(v / sound) : Math.max(0.2, 1 - spec.lapse * (v / spec.top))));
  let climb = 0, climbMs = 0, circleS = 1e9, circleMs = 0;
  for (let v = spec.stallMs * 1.1; v < spec.top; v += 2) {
    const qs = 0.5 * rho * v * v * def.wingArea, free = thrust(v) / qs - cd0 - waveDrag(def, spec.wave, v / sound);
    if (free <= 0) continue;
    const up = ((free - k * (spec.weight / qs) ** 2) * qs * v) / spec.weight;
    if (up > climb) { climb = up; climbMs = v; }
    const n = Math.min((Math.min(Math.sqrt(free / k), clMax * 0.97) * qs) / spec.weight, spec.gPull, spec.gOnset);
    const s = n > 1.05 ? (2 * Math.PI * v) / (G * Math.sqrt(n * n - 1)) : 1e9;
    if (s < circleS) { circleS = s; circleMs = v; }
  }
  let punch = 0;
  for (const w of def.weapons) if ((w.kind === 'autocannon' || w.kind === 'mg') && w.mount === 'fixed') {
    const s = w.ammo[0].shell;
    punch += ((0.5 * s.massKg * s.velocity ** 2 + s.tntKg * 4.2e6) / 1000) * (w.rpm ?? 60) / 60;
  }
  const out = { top: spec.top, climb, climbMs, circleS, circleMs, rollS: 180 / def.rates.rollDegS, dive: spec.vne, punch };
  known.set(def, out);
  return out;
}

export interface Edge { turn: number; energy: number; dive: number; roll: number; guns: number; }
export function edge(a: AirDef, b: AirDef): Edge {
  const p = figures(a), q = figures(b), more = (x: number, y: number, full: number) => (y > 0 ? clamp((x / y - 1) / full, -1, 1) : x > 0 ? 1 : 0);
  return { turn: more(q.circleS, p.circleS, 0.3), energy: clamp(more(p.top, q.top, 0.2) * 0.5 + more(p.climb, q.climb, 0.5) * 0.5, -1, 1), dive: more(p.dive, q.dive, 0.2), roll: more(q.rollS, p.rollS, 0.5), guns: more(p.punch, q.punch, 1) };
}

const lofty = new WeakMap<AirDef, number>();
export function swoops(def: AirDef): number {
  let s = lofty.get(def);
  if (s !== undefined) return s;
  const others = AIR_IDS[def.era].map((id) => getDef(id) as AirDef).filter((o) => o.cls === 'fighter' && o !== def);
  s = clamp(others.reduce((sum, o) => sum - edge(def, o).turn, 0) / Math.max(1, others.length) / 0.2, 0, 1);
  lofty.set(def, s);
  return s;
}
