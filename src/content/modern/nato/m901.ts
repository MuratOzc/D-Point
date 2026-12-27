import type { GroundDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { boxPlates, type PlateSpec } from '../../blueprint.ts';
import { at, carve, crew, frustum, hullShell, mod, pair, punch, sidePanel, solid, tracks, turretRing } from '../build.ts';
import { coax, SHELLS } from '../rounds.ts';

const alloy = (mm: number, name?: string): PlateSpec => ({ mm, name });
const RING = 0.46, CUPOLA_Z = -0.02;
export const HINGE: V3 = [0, 0.325, 0.5];
export const NOSE: readonly (readonly [x: number, y: number])[] = [[0.2, 0.31], [0.42, 0.21], [0.7, -0.01], [0.73, -0.09]];
export const NOSE_Z = [0.9, 0.95] as const;
export const TUBE = { x: 0.34, y: 0.03 } as const;

const hull = (() => {
  let p = hullShell({
    yb: 0.43, ys: 1.1, yd: 1.87, wt: 0.88, ws: 1.27, wd: 1.27,
    belly: [1.8, -2.0], nose: 2.22, glacis: 1.46, rear: [-2.22, -2.1],
    ufp: alloy(18), lfp: alloy(18), bellyMm: alloy(13), floor: alloy(12), rearUp: alloy(17, 'Rear ramp'), rearLow: alloy(17, 'Rear ramp, lower part'),
    stops: [0.55, -0.7],
    side: [alloy(20, 'Left side, driver'), alloy(20, 'Left side, crew compartment'), alloy(20, 'Left side, missile racks')],
    lower: [alloy(14), alloy(14), alloy(14)],
    deck: [alloy(17), alloy(17), alloy(17, 'Rear roof')],
  });
  p = punch(p, 'hull_deck', 0, CUPOLA_Z, RING);
  p = carve(p, 'hull_ufp', 'engine_cover', alloy(17, 'Engine access door'), { x: [-0.98, 0.1], z: [1.52, 2.12] });
  p = carve(p, 'hull_deck_0', 'engine_grille', alloy(6, 'Radiator grille'), { x: [-1.12, -0.18], z: [0.62, 1.36] });
  p = carve(p, 'hull_deck_0', 'hatch_driver', alloy(14, "Driver's hatch"), { x: [0.42, 0.98], z: [0.74, 1.3] });
  return carve(p, 'hull_deck_2', 'hatch_cargo', alloy(12, 'Cargo hatch'), { x: [-0.62, 0.62], z: [-1.78, -0.76] });
})();
const cupola = (() => {
  const p = frustum('cupola', 'turret', [0, 0.03, 0], 0.58, 0.47, 0.24, 12, () => alloy(18, 'Cupola'), alloy(14, "Gunner's hatch"), alloy(8, 'Cupola underside'));
  return punch(p, 'cupola_floor', 0, 0, RING);
})();
const armor = alloy(12), box: PlateSpec = { mm: 8, mat: 'structural', name: 'Launcher nose', hidden: true };

export const m901: GroundDef = {
  kind: 'ground', id: 'm901', era: 'modern', name: 'M901 ITV', short: 'M901', nation: 'USA', cls: 'td', cost: 120,
  blurb: 'Missile carrier on the hull of the M113. The launcher rises over a hill while everything else stays behind it.',
  tips: [
    'The launcher folds down while you drive. Stop, and it comes up and turns to your target within a few seconds.',
    'Park behind a crest so that only the launcher looks over it, and hold your aim on the target until the missile hits.',
    'Two missiles are ready and ten more are inside. Roll back out of sight while the crew loads the next pair.',
    'Heavy machine guns come through your sides. Never let anyone get close.',
  ],
  dims: [2.69, 3.41, 4.86], paint: { base: 0x4f5a3c, camo: [0x2b2c28, 0x5e4a35], roughness: 0.82, metal: 0.05 },
  crew: [
    crew('driver', 'Driver', 'hull', [0.62, 1.24, 1.0], [0.48, 1.05, 0.68]),
    crew('gunner', 'Gunner', 'turret', [0, -0.34, 0], [0.46, 1.1, 0.5]),
    crew('commander', 'Squad leader', 'hull', [0.62, 1.2, 0.2], [0.46, 1.15, 0.5]),
    crew('loader', 'Loader', 'hull', [0.1, 1.0, -1.25], [0.5, 1.05, 0.55]),
  ],
  modules: [
    mod('engine', 'engine', '6V53 diesel', 'hull', [-0.52, 1.15, 0.98], [0.68, 0.95, 0.9], 70),
    mod('trans', 'transmission', 'Transmission', 'hull', [0, 0.84, 1.68], [1.45, 0.42, 0.34], 60),
    mod('fuel', 'fuel', 'Fuel cell', 'hull', [1.06, 1.44, -1.5], [0.34, 0.56, 1.0], 50),
    mod('ammo_ready', 'ammo', 'Missiles in the launcher', 'gun', [0, TUBE.y, 0.36], [0.86, 0.2, 1.0], 30, { rounds: 2, order: 1, blowout: true }),
    mod('ammo_hull', 'ammo', 'Missile racks', 'hull', [-0.9, 1.45, -1.3], [0.62, 0.62, 1.3], 40, { rounds: 10, order: 0 }),
    mod('breech', 'breech', 'Launch electronics', 'gun', [0, 0.27, -0.27], [0.5, 0.16, 0.3], 35),
    ...pair('launcher', 'launcher', 'launch tube', 'gun', [TUBE.x, TUBE.y, 0.37], [0.2, 0.2, 1.02], 25, { shape: 'cylZ' }),
    mod('traverse', 'traverse', 'Cupola drive', 'turret', [-0.24, 0.12, 0.14], [0.16, 0.14, 0.2], 30),
    mod('elevation', 'elevation', 'Launcher drive', 'turret', [0.24, 0.12, 0.14], [0.16, 0.14, 0.2], 30),
    mod('optics', 'optics', "Gunner's sight", 'gun', [0, 0.1, 0.72], [0.24, 0.36, 0.36], 25),
    mod('radio', 'radio', 'Radio set', 'hull', [1.08, 1.5, 0.2], [0.24, 0.3, 0.5], 25),
    ...tracks(2.16, 0.381, 0.86, 4.5, 0.05),
  ],
  plates: [
    ...hull, ...cupola,
    ...turretRing(RING, 0, 0.03, 15),
    ...solid('head', 'gun', [0, 0.18, 0.3], [
      { id: 'front', at: at(2, NOSE_Z[0]), ...armor, name: 'Launcher front' },
      { id: 'side', sym: true, at: at(0, 0.5), ...armor, name: 'Left launcher side' },
      { id: 'slope', sym: true, at: [[0.5, 0.19, 0.9], [0.5, 0.25, -0.16], [0.38, 0.31, 0.9]], ...armor, name: 'Left launcher shoulder' },
      { id: 'top', at: [[0, 0.31, 0.9], [1, 0.31, 0.9], [0, 0.41, -0.16]], ...armor, name: 'Launcher roof' },
      { id: 'under', at: at(1, -0.08), ...armor, name: 'Launcher underside' },
      { id: 'back', at: at(2, -0.16), ...armor, name: 'Launcher rear' },
    ]),
    ...solid('hood', 'gun', [0, 0.25, -0.3], [
      { id: 'front', at: at(2, -0.16), ...armor, name: 'Rear hood' },
      { id: 'side', sym: true, at: at(0, 0.53), ...armor, name: 'Left rear hood' },
      { id: 'top', at: at(1, 0.43), ...armor, name: 'Rear hood, top' },
      { id: 'under', at: at(1, 0.02), ...armor, name: 'Rear hood, underside' },
      { id: 'back', at: at(2, -0.47), ...armor, name: 'Rear hood, blast opening' },
    ]),
    ...boxPlates('nose', 'gun', [0, -0.03, 0.925], [1.44, 0.12, 0.05], [box, box, box, box, box, box]),
    ...sidePanel('skirt', 1.32, [[1.9, 1.05], [1.9, 0.66], [-1.92, 0.66], [-1.92, 1.05]], { mm: 3, name: 'Left rubber skirt' }),
  ],
  weapons: [
    { id: 'main', name: 'TOW launcher', kind: 'atgm', mount: 'gun', muzzles: [[TUBE.x, TUBE.y, NOSE_Z[1]], [-TUBE.x, TUBE.y, NOSE_Z[1]]], ammo: [{ shell: SHELLS.tow2a, count: 12 }], reloadS: 40, rpm: 8, magazine: 2, dispersionMrad: 0.4, maxFireKmh: 5 },
    { ...coax('7.62 mm M60', [-0.74, -0.5, 0.1], 800, 550), maxFireKmh: 5 },
  ],
  massT: 11.8, powerHp: 212, topKmh: 64, reverseKmh: 14, hullTraverseDegS: 42, neutralSteer: false,
  running: { gauge: 2.16, contactLength: 2.67, trackWidth: 0.381, wheelRadius: 0.305, wheelCount: 5, clearance: 0.43, cgM: 1.1 },
  turret: { pivot: [0, 1.87, CUPOLA_Z], traverseDegS: 35 },
  gun: { pivot: [0, 0.93, HINGE[2]], elevMin: -30, elevMax: 35, elevDegS: 30, barrelLength: NOSE_Z[1], barrelRadius: 0.08, stabilizer: 'none', fold: { hinge: HINGE, swingDeg: 74, seconds: 2.5 } },
  optics: { zooms: [3, 13], lrf: true, thermal: 2, commander: true }, smokeSalvos: 2, fpe: 1,
};
