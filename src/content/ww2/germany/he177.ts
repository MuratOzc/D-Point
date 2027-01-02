import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, crew, mod, mods, wings } from '../../air/parts.ts';
import { MG131_AP, drop, guns } from '../../air/stores.ts';
import { MG151_20, MG81_SMK, NUKE_DE, SC500 } from './stores.ts';

export const HE177_LINES: AirLines & { nacelle: ReturnType<typeof body> } = {
  fuselage: body([
    [7.8, 0.17, 0.04, 0.04, 0.04], [7.74, 0.17, 0.25, 0.25, 0.25], [7.55, 0.16, 0.51, 0.51, 0.58], [7.3, 0.14, 0.71, 0.69, 0.79], [7.03, 0.11, 0.83, 0.85, 0.92, 2.1], [6.75, 0.08, 0.89, 0.94, 1.12, 2.3, 2], [6.5, 0.05, 0.92, 0.98, 1.27, 2.5, 1.9], [6.2, 0.02, 0.935, 1.01, 1.35, 2.7, 1.9],
    [5.05, 0, 0.945, 1.03, 1.34, 2.8, 2], [4.75, 0, 0.945, 1.03, 1.24, 2.8, 2.2], [4.4, 0, 0.945, 1.02, 0.99, 2.8, 2.5], [2, 0, 0.945, 1.01, 1.01, 2.8, 2.6], [0.8, 0, 0.945, 1, 1.01, 2.8, 2.7], [-3.5, 0.01, 0.93, 0.99, 1, 2.8, 2.7], [-5, 0.03, 0.905, 0.97, 0.97, 2.7, 2.6], [-6.5, 0.07, 0.865, 0.93, 0.93, 2.6, 2.5],
    [-8, 0.14, 0.81, 0.86, 0.88, 2.5, 2.4], [-9.5, 0.22, 0.72, 0.78, 0.82, 2.4, 2.3], [-10.5, 0.27, 0.64, 0.73, 0.76, 2.3, 2.2], [-11.5, 0.32, 0.54, 0.62, 0.68, 2.2, 2.1], [-12.5, 0.36, 0.44, 0.5, 0.58, 2.1], [-13.2, 0.4, 0.37, 0.38, 0.47], [-13.7, 0.43, 0.3, 0.28, 0.34], [-14, 0.44, 0.22, 0.2, 0.21],
  ]),
  wing: wing([
    [0.7, 0.12, 1.21, 4.1, 0.18, 2.5], [4.8, 0.2, 1.24, 4.15, 0.17, 2.5], [10, 0.69, 0.87, 2.9, 0.145, 1.5], [15, 1.16, 0.5, 1.72, 0.12, 0.5], [15.55, 1.21, 0.2, 1.2, 0.1, 0.5], [15.72, 1.22, -0.2, 0.6, 0.08, 0.5],
  ]),
  tailplane: wing([[0.3, 0.26, -10.4, 3.02, 0.11, 0, 0], [4.25, 0.26, -11.4, 1.98, 0.1, 0, 0], [4.7, 0.26, -11.8, 1.25, 0.08, 0, 0]]),
  fin: fin([
    [0, 0.6, -9.62, 2.9, 0.1], [0, 1.03, -9.8, 2.9, 0.1], [0, 1.07, -9.82, 3.47, 0.1], [0, 1.6, -10.04, 3.34, 0.1], [0, 2.5, -10.41, 2.9, 0.095], [0, 3.35, -10.78, 2.44, 0.09], [0, 3.65, -10.94, 2.2, 0.085], [0, 3.87, -11.11, 1.93, 0.08],
    [0, 4.02, -11.32, 1.56, 0.075], [0, 4.11, -11.6, 1.08, 0.07], [0, 4.14, -11.88, 0.55, 0.06],
  ]),
  nacelle: body([
    [2.52, 0.27, 0.58, 0.58, 0.58], [2.4, 0.27, 0.65, 0.65, 0.65], [2.05, 0.27, 0.68, 0.67, 0.68], [1.62, 0.27, 0.67, 0.66, 0.68], [1.47, 0.25, 0.65, 0.61, 0.67, 2, 2.1], [1.25, 0.21, 0.78, 0.56, 0.71, 2, 2.1], [1, 0.16, 1.1, 0.51, 0.74, 2.1, 2.1],
    [0.7, 0.12, 1.3, 0.48, 0.74, 2.3, 2.1], [0.2, 0.1, 1.16, 0.47, 0.68, 2.4, 2.2], [-0.5, 0.1, 0.74, 0.4, 0.52, 2.2], [-1.1, 0.08, 0.42, 0.28, 0.36, 2], [-1.6, 0.07, 0.07, 0.07, 0.1, 2],
  ], 3.6),
};

const PANE = { mm: 8, name: 'Nose glazing', mat: 'glass', ke: 0.15 } as const;
export const he177: AirDef = {
  kind: 'air', id: 'he177', era: 'ww2', cls: 'bomber', name: 'Heinkel He 177 A-5 Greif', short: 'He 177', nation: 'Germany', cost: 950, alwaysLoaded: true,
  blurb: 'Four engines that look like two: each propeller is driven by a coupled pair. Ten heavy bombs, a cannon in the tail, and engines known for catching fire.',
  tips: [
    'Ten bombs of 500 kg. Two on one target do more than all ten in a long row.',
    'The 20 mm cannon in the tail is the best guard you have. Keep fighters straight behind you.',
    'Losing one engine costs half the power. Turn for home at once.',
  ],
  dims: [31.44, 6.67, 22], paint: { base: 0x47523d, camo: [0x2f382f, 0x9aa6a4] },
  crew: [
    crew('pilot', 'Pilot', [0.42, 0.1, 6.35], [0.5, 1, 0.65]), crew('gunner', 'Bombardier', [-0.4, -0.05, 6.75], [0.5, 0.9, 0.6]),
    crew('tailgunner', 'Forward turret gunner', [0.1, 0.3, 5.2], [0.5, 0.95, 0.6]), crew('tailgunner', 'Rear turret gunner', [0, 0.05, -4.2], [0.5, 0.95, 0.6]),
    crew('tailgunner', 'Gondola gunner', [0, -0.75, 5], [0.5, 0.5, 1]), crew('tailgunner', 'Tail gunner', [0, 0.45, -13.15], [0.45, 0.62, 0.65]),
  ],
  modules: [
    ...mods('engine', 'engine', 'DB 610 engine', [3.6, 0.24, 1.42], [1.15, 1, 1.9], 150),
    ...mods('radiator', 'radiator', 'ring radiator', [3.6, 0.27, 2.43], [1.15, 1.15, 0.12], 45),
    ...mods('fuel_in', 'fuel', 'inner wing tank', [2, 0.14, -0.55], [1.7, 0.42, 1.5], 60), ...mods('fuel_out', 'fuel', 'outer wing tank', [7, 0.38, -0.2], [2.8, 0.36, 1.5], 60),
    mod('fuel_body', 'fuel', 'Fuselage tank', [0, 0.35, 0.3], [1.3, 0.7, 1.3], 60),
    ...wings([9, 0.58, -0.5], [12, 0.55, 2.8], 175),
    mod('tail', 'tail', 'Tail', [0, 1.95, -11.8], [8.4, 3.6, 2.8], 120),
    mod('controls', 'controls', 'Control runs', [0, 0.45, -7.5], [0.4, 0.3, 5.5], 50),
    mod('bay_fwd', 'ammo', 'Forward bomb bay', [0, -0.35, 2.5], [1.4, 1, 2.6], 70, { rounds: 5, order: 1 }), mod('bay_aft', 'ammo', 'Aft bomb bay', [0, -0.35, -2], [1.4, 1, 2.6], 70, { rounds: 5, order: 0 }),
    ...mods('gear', 'gear', 'main gear', [3.6, -0.25, 0.75], [1, 0.5, 0.9], 50),
  ],
  plates: [
    ...bodyShell('fus', HE177_LINES.fuselage, [7.74, 7.3, 6.75, 4.2, 0.8, -3.5, -6.5, -9.5, -12.5, -14], (bay) => (bay < 2 ? PANE : { mm: 1.8, name: 'Fuselage skin' }), 8, { front: PANE, rear: { mm: 2, name: 'Tail turret' } }),
    ...pair(wingShell('wing', HE177_LINES.wing.slice(0, 5), { mm: 2.5, name: 'Left wing skin' })),
    ...pair(bodyShell('nac', HE177_LINES.nacelle, [2.52, 1.62, 0.7, -0.5, -1.4], { mm: 1.5, name: 'Left nacelle' }, 8, { front: { mm: 1.5, name: 'Left nacelle' } })),
    ...pair(wingShell('stab', HE177_LINES.tailplane, { mm: 1.5, name: 'Left tailplane' })),
    ...wingShell('fin', HE177_LINES.fin, { mm: 1.5, name: 'Fin' }),
    plate('pilot_back', 'hull', [[0.7, -0.4, 5.95], [0.14, -0.4, 5.95], [0.16, 0.8, 5.88], [0.66, 0.8, 5.88]], armour('Pilot back armour', 9), [0.42, 0.2, 6.4]),
    plate('aft_gunner', 'hull', [[0.5, -0.5, -4.65], [-0.5, -0.5, -4.65], [-0.5, 0.6, -4.65], [0.5, 0.6, -4.65]], armour('Gunner screen', 7), [0, 0, -4]),
    plate('tail_glass', 'hull', [[0.22, 0.4, -13.72], [-0.22, 0.4, -13.72], [-0.18, 0.68, -13.68], [0.18, 0.68, -13.68]], { mm: 50, name: 'Tail gunner glass', mat: 'glass', ke: 0.35, hidden: true }, [0, 0.5, -13]),
  ],
  weapons: [
    guns('bola', '20 mm MG 151/20', 'autocannon', [[0.1, -0.98, 7.5]], MG151_20, 300, 700, 2.4),
    guns('nose', '7.92 mm MG 81', 'mg', [[-0.3, 0.52, 8.15]], MG81_SMK, 1000, 1500, 3),
    drop('bombs', 'SC 500 bombs', 'bombs', [[0.32, -1.15, 2.6], [-0.32, -1.15, 2.6], [0.32, -1.15, -1.9], [-0.32, -1.15, -1.9]], SC500, 10, { reloadS: 3, salvo: 2, salvos: [1, 2, 5, 10], salvoGapS: 0.16, mrad: 14 }),
    drop('nuke', 'Uranium bomb', 'nuke', [[0, -1.3, 2.4]], NUKE_DE, 1, { reloadS: 1 }),
  ],
  massKg: 28000, wingArea: 102, wingSpan: 31.44,
  aero: { clAlpha: 5.2, clMax: 1.6, cd0: 0.0245, k: 0.037, machCrit: 0.66 },
  thrust: { dry: 92000, wet: 102000, prop: true }, rates: { rollDegS: 21, pitchDegS: 11, yawDegS: 6 },
  gLimit: [-1, 3], vne: 178, stallMs: 52.3, cornerMs: 90, engines: [[3.6, 0.27, 2], [-3.6, 0.27, 2]], cockpit: [0.42, 0.56, 6.5], gearHeight: 2.38, flares: 0, nuclear: true, tailwheel: true,
  flaps: { steps: [[2, 20], [3, 40]], limits: [[20, 89], [40, 72]], lift: 0.75, drag: 0.075, runS: 15 },
  turrets: [
    { pivot: [0, 1.25, 1.9], dir: [0, 0.8, 0.6], arcDeg: 88, rpm: 1700, shell: MG131_AP, rangeM: 450 },
    { pivot: [0, 1.12, -4.2], dir: [0, 0.6, -0.8], arcDeg: 88, rpm: 880, shell: MG131_AP, rangeM: 450 },
    { pivot: [0, -1.14, 4.45], dir: [0, -0.5, -0.87], arcDeg: 55, rpm: 880, shell: MG131_AP, rangeM: 400 },
    { pivot: [0, 0.44, -14.5], dir: [0, 0, -1], arcDeg: 42, rpm: 700, shell: MG151_20, rangeM: 500 },
  ],
};
