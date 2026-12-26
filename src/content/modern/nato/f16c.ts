import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines, type Body, type Foil } from '../../air/lines.ts';
import { armourGlass, crew, mod, mods, wings } from '../../air/parts.ts';
import { AIM9M, MK82, PGU28, drop, guns, lr } from '../../air/stores.ts';

export const F16_LINES: AirLines & { intake: Body; strake: Foil[]; ventral: Foil[] } = {
  fuselage: body([
    [8.05, -0.02, 0.015, 0.015, 0.015], [7.7, -0.02, 0.1, 0.1, 0.1], [7.1, -0.01, 0.23, 0.22, 0.22], [6.3, 0.01, 0.36, 0.34, 0.33, 2.05], [5.5, 0.03, 0.45, 0.44, 0.41, 2.15],
    [4.6, 0.05, 0.51, 0.52, 0.46, 2.2, 2.4], [3.4, 0.07, 0.57, 0.58, 0.5, 2.3, 2.6], [2, 0.08, 0.68, 0.66, 0.55, 2.2, 2.6], [0.5, 0.08, 0.8, 0.68, 0.62, 2.1, 2.5],
    [-1, 0.07, 0.84, 0.64, 0.7, 2.1, 2.4], [-2.6, 0.06, 0.78, 0.6, 0.66, 2.1, 2.3], [-4.2, 0.05, 0.63, 0.57, 0.6, 2.05], [-5.15, 0.05, 0.55, 0.55, 0.55, 2],
  ]),
  intake: body([
    [4.02, -0.68, 0.47, 0.19, 0.27, 2.8, 2.2], [3.7, -0.68, 0.52, 0.24, 0.3, 2.8, 2.3], [2.8, -0.66, 0.58, 0.3, 0.33, 2.8, 2.5], [1.2, -0.55, 0.64, 0.32, 0.38, 2.6], [-0.6, -0.42, 0.68, 0.3, 0.38, 2.5],
    [-2.4, -0.28, 0.62, 0.25, 0.34, 2.4], [-4, -0.15, 0.48, 0.2, 0.28, 2.2],
  ]),
  wing: wing([[0.55, 0, 1.52, 4.57, 0.045, 0, 0.005], [1.1, 0, 1.06, 4.1, 0.045, 0, 0.008], [4.45, 0, -1.75, 1.22, 0.04, -2, 0.01], [4.57, 0, -1.86, 1.1, 0.035, -2, 0.008]]),
  strake: wing([[0.4, 0.03, 4.35, 5, 0.022, 0, 0], [0.6, 0.03, 3.5, 4.3, 0.026, 0, 0], [0.8, 0.03, 2.45, 3.4, 0.034, 0, 0], [0.97, 0.02, 1.6, 2.6, 0.05, 0, 0], [1.16, 0, 1.0, 2, 0.06, 0, 0]]),
  tailplane: wing([[0.86, -0.03, -3.62, 2.1, 0.05, 0, 0], [2.68, -0.3, -5.15, 0.82, 0.04, 0, 0], [2.79, -0.32, -5.3, 0.6, 0.035, 0, 0]]),
  fin: fin([[0, 0.6, -1.95, 3.5, 0.055], [0, 1.2, -2.6, 3.05, 0.05], [0, 3.05, -4.55, 1.32, 0.04], [0, 3.15, -4.7, 1.12, 0.035]]),
  ventral: fin([[0.5, -0.42, -3.45, 1.35, 0.04], [0.72, -1.02, -3.9, 0.8, 0.04]]),
};

export const f16c: AirDef = {
  kind: 'air', id: 'f16c', era: 'modern', cls: 'fighter', name: 'F-16C Block 50', short: 'F-16C', nation: 'USA', cost: 600, storesCost: 140,
  blurb: 'One big engine in a small blended airframe. It holds nine g while staying fast and swaps between dogfights and strike runs without landing.',
  tips: [
    'Best turn sits near 700 km/h. Below 450 it wallows, so unload the wing and accelerate.',
    'Save flares for a missile you can actually see; dumping them early invites the second shot.',
    'Release Mk 82s in pairs from a shallow dive. Two close bombs beat one lucky one.',
  ],
  dims: [9.96, 5, 15.03], paint: { base: 0x78828a, camo: [0x5f696f, 0x7f8990] },
  crew: [crew('pilot', 'Pilot', [0, 0.45, 3.85], [0.5, 0.95, 0.8])],
  modules: [
    mod('engine', 'engine', 'F110-GE-129 engine', [0, 0.03, -3.3], [0.95, 0.95, 3.8], 85),
    mod('radar', 'radar', 'AN/APG-68 radar', [0, 0, 6.7], [0.5, 0.5, 0.7], 30),
    mod('fuel_fwd', 'fuel', 'Forward tank', [0, 0.25, 1.35], [0.9, 0.7, 1.4], 45), mod('fuel_aft', 'fuel', 'Aft tank', [0, 0.35, -0.6], [1, 0.5, 1.6], 45),
    mod('ammo', 'ammo', 'Ammunition drum', [0, 0.35, 2.4], [0.75, 0.55, 0.5], 35, { rounds: 511, blowout: true }),
    ...wings([2.7, 0, -0.95], [3.4, 0.16, 2.8], 65),
    mod('tail', 'tail', 'Tail', [0, 1.1, -4.6], [4.6, 3, 2.4], 60),
    mod('controls', 'controls', 'Flight computer', [0, 0.05, 4.85], [0.5, 0.45, 0.5], 35),
    ...mods('gear', 'gear', 'main gear', [0.5, -0.6, 0.2], [0.35, 0.35, 0.9], 30),
  ],
  plates: [
    ...bodyShell('fus', F16_LINES.fuselage, [7.7, 6.3, 4.6, 2, -1, -4.2, -5.15], (bay) => (bay === 0 ? { mm: 8, name: 'Radome', ke: 0.15 } : { mm: 2.2, name: 'Fuselage skin' }), 8, { rear: { mm: 2, name: 'Engine nozzle' } }),
    ...bodyShell('intake', F16_LINES.intake, [4.02, 1.2, -1.6, -4], (_, k) => (k === 1 ? null : { mm: 2, name: 'Intake duct' })),
    ...pair(wingShell('strake', F16_LINES.strake, { mm: 2.2, name: 'Left strake' })),
    ...pair(wingShell('wing', [F16_LINES.wing[0], F16_LINES.wing[3]], { mm: 2.5, name: 'Left wing skin' })),
    ...pair(wingShell('stab', [F16_LINES.tailplane[0], F16_LINES.tailplane[2]], { mm: 2, name: 'Left stabilator' })),
    ...wingShell('fin', [F16_LINES.fin[0], F16_LINES.fin[3]], { mm: 2, name: 'Fin' }),
    plate('canopy_front', 'hull', [[0.36, 0.56, 5.2], [-0.36, 0.56, 5.2], [-0.33, 1.1, 4.2], [0.33, 1.1, 4.2]], armourGlass('Canopy', 18), [0, 0.4, 3.6]),
  ],
  weapons: [
    guns('m61', '20 mm M61A1', 'autocannon', [[0.66, 0.36, 3.3]], PGU28, 511, 6000, 2),
    drop('aim9m', 'AIM-9M Sidewinder', 'aam', lr([4.74, 0, 0.1], [3.98, -0.32, -0.1]), AIM9M, 4, { reloadS: 1.2 }),
    drop('mk82', 'Mk 82 bombs', 'bombs', lr([2.95, -0.62, -0.6], [2.72, -0.86, -0.6], [3.18, -0.86, -0.6]), MK82, 6, { reloadS: 0.5, salvo: 2, salvos: [1, 2, 6], salvoGapS: 0.12, mrad: 6 }),
  ],
  massKg: 12500, wingArea: 27.87, wingSpan: 9.45,
  aero: { clAlpha: 3.9, clMax: 1.6, cd0: 0.0195, k: 0.115, machCrit: 0.92 },
  thrust: { dry: 76300, wet: 131600, prop: false }, rates: { rollDegS: 270, pitchDegS: 45, yawDegS: 10 },
  gLimit: [-3, 9], vne: 411, stallMs: 67, cornerMs: 201, engines: [[0, 0.05, -5.2]], cockpit: [0, 1.02, 4.05], gearHeight: 1.85, flares: 60,
  flaps: { steps: [[3, 20]], limits: [[0, 190], [20, 123]], lift: 0.3, drag: 0.02, runS: 3, auto: true },
  radar: { rangeM: 18000, coneDeg: 60 },
};
