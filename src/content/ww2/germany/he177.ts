import type { AirDef } from '../../../core/types/vehicles.ts';
import { plate } from '../../blueprint.ts';
import { body, bodyShell, fin, pair, wing, wingShell, type AirLines } from '../../air/lines.ts';
import { armour, crew, mod, mods, wings } from '../../air/parts.ts';
import { MG131_AP, drop, guns } from '../../air/stores.ts';
import { MG151_20, MG81_SMK, NUKE_DE, SC500 } from './stores.ts';

export const HE177_LINES: AirLines & { nacelle: ReturnType<typeof body> } = {
  fuselage: body([
    [7.8, 0.17, 0.04, 0.04, 0.04], [7.74, 0.17, 0.25, 0.25, 0.25], [7.55, 0.16, 0.51, 0.51, 0.51], [7.3, 0.14, 0.71, 0.69, 0.7], [7.03, 0.11, 0.83, 0.85, 0.84, 2.1], [6.75, 0.08, 0.89, 0.94, 1, 2.3, 2], [6.4, 0.04, 0.93, 0.99, 1.2, 2.6, 1.9],
    [4.8, 0, 0.945, 1.04, 1.19, 2.8, 2], [4.2, 0, 0.945, 1.03, 0.98, 2.8, 2.5], [0.8, 0, 0.945, 0.92, 1.02, 2.8, 2.7], [-3.5, 0, 0.945, 0.84, 1.07, 2.8, 2.7], [-7.2, 0, 0.92, 0.79, 1.04, 2.6, 2.5], [-10.1, 0, 0.76, 0.72, 0.86, 2.3, 2.2],
    [-11.9, 0, 0.6, 0.6, 0.64, 2.1], [-13.3, 0, 0.48, 0.38, 0.42, 2], [-14, -0.02, 0.38, 0.3, 0.32, 2], [-14.3, -0.03, 0.24, 0.2, 0.22, 2],
  ]),
  wing: wing([
    [0.7, 0.12, 1.21, 4.1, 0.18, 2.5], [4.9, 0.17, 1.24, 4.1, 0.17, 2.5], [10, 0.53, 0.87, 2.9, 0.145, 1.5], [15, 0.9, 0.5, 1.72, 0.12, 0.5], [15.55, 0.94, 0.2, 1.2, 0.1, 0.5], [15.72, 0.95, -0.2, 0.6, 0.08, 0.5],
  ]),
  tailplane: wing([[0.4, -0.06, -10.6, 3.2, 0.11, 0, 0], [4.35, -0.06, -11.65, 1.95, 0.1, 0, 0], [4.73, -0.06, -12.1, 1.1, 0.08, 0, 0]]),
  fin: fin([[0, 0.3, -9.92, 3.4, 0.1], [0, 1.2, -10.3, 3.2, 0.1], [0, 3.1, -11.15, 2.25, 0.09], [0, 3.5, -11.4, 1.7, 0.08], [0, 3.66, -11.9, 0.9, 0.06]]),
  nacelle: body([
    [3.03, 0.16, 0.58, 0.58, 0.58], [2.9, 0.16, 0.65, 0.65, 0.65], [2.5, 0.16, 0.68, 0.67, 0.68], [2.07, 0.16, 0.67, 0.66, 0.68], [1.9, 0.14, 0.64, 0.6, 0.66, 2, 2.1], [1.45, 0.1, 0.86, 0.52, 0.7, 2.1, 2.2],
    [1, 0.08, 1.14, 0.48, 0.72, 2.4, 2.2], [0.3, 0.08, 1.12, 0.46, 0.68, 2.4, 2.2], [-0.5, 0.08, 0.72, 0.38, 0.52, 2.2], [-1.1, 0.06, 0.4, 0.26, 0.36, 2], [-1.55, 0.05, 0.07, 0.07, 0.1, 2],
  ], 3.65),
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
    crew('tailgunner', 'Gondola gunner', [0, -0.75, 5], [0.5, 0.5, 1]), crew('tailgunner', 'Tail gunner', [0, 0.02, -13.15], [0.45, 0.62, 0.65]),
  ],
  modules: [
    ...mods('engine', 'engine', 'DB 610 engine', [3.65, 0.14, 1.95], [1.15, 1, 1.9], 150),
    ...mods('radiator', 'radiator', 'ring radiator', [3.65, 0.16, 2.94], [1.15, 1.15, 0.12], 45),
    ...mods('fuel_in', 'fuel', 'inner wing tank', [2, 0.14, -0.55], [1.7, 0.42, 1.5], 60), ...mods('fuel_out', 'fuel', 'outer wing tank', [7, 0.32, -0.2], [2.8, 0.36, 1.5], 60),
    mod('fuel_body', 'fuel', 'Fuselage tank', [0, 0.35, 0.3], [1.3, 0.7, 1.3], 60),
    ...wings([9, 0.45, -0.5], [12, 0.55, 2.8], 175),
    mod('tail', 'tail', 'Tail', [0, 1.4, -12], [8.4, 3.6, 2.8], 120),
    mod('controls', 'controls', 'Control runs', [0, 0.45, -7.5], [0.4, 0.3, 5.5], 50),
    mod('bay_fwd', 'ammo', 'Forward bomb bay', [0, -0.35, 2.5], [1.4, 1, 2.6], 70, { rounds: 5, order: 1 }), mod('bay_aft', 'ammo', 'Aft bomb bay', [0, -0.35, -2], [1.4, 1, 2.6], 70, { rounds: 5, order: 0 }),
    ...mods('gear', 'gear', 'main gear', [3.65, -0.25, 0.75], [1, 0.5, 0.9], 50),
  ],
  plates: [
    ...bodyShell('fus', HE177_LINES.fuselage, [7.74, 7.3, 6.75, 4.2, 0.8, -3.5, -7.2, -10.1, -12.6, -14.3], (bay) => (bay < 2 ? PANE : { mm: 1.8, name: 'Fuselage skin' }), 8, { front: PANE, rear: { mm: 2, name: 'Tail turret' } }),
    ...pair(wingShell('wing', HE177_LINES.wing.slice(0, 5), { mm: 2.5, name: 'Left wing skin' })),
    ...pair(bodyShell('nac', HE177_LINES.nacelle, [3.03, 2.07, 1, -0.5, -1.4], { mm: 1.5, name: 'Left nacelle' }, 8, { front: { mm: 1.5, name: 'Left nacelle' } })),
    ...pair(wingShell('stab', HE177_LINES.tailplane, { mm: 1.5, name: 'Left tailplane' })),
    ...wingShell('fin', HE177_LINES.fin, { mm: 1.5, name: 'Fin' }),
    plate('pilot_back', 'hull', [[0.7, -0.4, 5.95], [0.14, -0.4, 5.95], [0.16, 0.8, 5.88], [0.66, 0.8, 5.88]], armour('Pilot back armour', 9), [0.42, 0.2, 6.4]),
    plate('aft_gunner', 'hull', [[0.5, -0.5, -4.65], [-0.5, -0.5, -4.65], [-0.5, 0.6, -4.65], [0.5, 0.6, -4.65]], armour('Gunner screen', 7), [0, 0, -4]),
    plate('tail_glass', 'hull', [[0.24, -0.02, -13.75], [-0.24, -0.02, -13.75], [-0.2, 0.3, -13.7], [0.2, 0.3, -13.7]], { mm: 50, name: 'Tail gunner glass', mat: 'glass', ke: 0.35, hidden: true }, [0, 0.1, -13]),
  ],
  weapons: [
    guns('bola', '20 mm MG 151/20', 'autocannon', [[0.1, -0.86, 7.55]], MG151_20, 300, 700, 2.4),
    guns('nose', '7.92 mm MG 81', 'mg', [[-0.3, 0.52, 8.15]], MG81_SMK, 1000, 1500, 3),
    drop('bombs', 'SC 500 bombs', 'bombs', [[0.32, -1.15, 2.6], [-0.32, -1.15, 2.6], [0.32, -1.15, -1.9], [-0.32, -1.15, -1.9]], SC500, 10, { reloadS: 3, salvo: 2, salvos: [1, 2, 5, 10], salvoGapS: 0.16, mrad: 14 }),
    drop('nuke', 'Uranium bomb', 'nuke', [[0, -1.3, 2.4]], NUKE_DE, 1, { reloadS: 1 }),
  ],
  massKg: 28000, wingArea: 102, wingSpan: 31.44,
  aero: { clAlpha: 5.2, clMax: 1.6, cd0: 0.0245, k: 0.037, machCrit: 0.66 },
  thrust: { dry: 92000, wet: 102000, prop: true }, rates: { rollDegS: 21, pitchDegS: 11, yawDegS: 6 },
  gLimit: [-1, 3], vne: 178, stallMs: 52.3, cornerMs: 90, engines: [[3.65, 0.16, 2.5], [-3.65, 0.16, 2.5]], cockpit: [0.42, 0.56, 6.5], gearHeight: 2.73, flares: 0, nuclear: true, tailwheel: true,
  flaps: { steps: [[2, 20], [3, 40]], limits: [[20, 89], [40, 72]], lift: 0.75, drag: 0.075, runS: 15 },
  turrets: [
    { pivot: [0, 1.25, 1.9], dir: [0, 0.8, 0.6], arcDeg: 88, rpm: 1700, shell: MG131_AP, rangeM: 450 },
    { pivot: [0, 1.12, -4.2], dir: [0, 0.6, -0.8], arcDeg: 88, rpm: 880, shell: MG131_AP, rangeM: 450 },
    { pivot: [0, -1.22, 4.3], dir: [0, -0.5, -0.87], arcDeg: 55, rpm: 880, shell: MG131_AP, rangeM: 400 },
    { pivot: [0, -0.02, -14.6], dir: [0, 0, -1], arcDeg: 42, rpm: 700, shell: MG151_20, rangeM: 500 },
  ],
};
