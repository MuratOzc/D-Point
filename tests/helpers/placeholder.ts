import type { AirDef, GroundDef } from '../../src/core/types/vehicles.ts';
import type { AirId, Era, GroundId } from '../../src/core/types/ids.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import { boxPlates } from '../../src/content/blueprint.ts';

const shell: ShellDef = {
  id: 'ph_ap', name: 'Test APHE', type: 'APHE', caliberMm: 88, massKg: 10, velocity: 800, drag: 0.00011,
  pen: [[10, 165], [500, 150], [1000, 138], [2000, 115]], tntKg: 0.1, fuseMm: 14, fuseDelayM: 1.2, ricochet: [47, 60, 65], tracer: true,
};
export const placeholderGround = (id: GroundId, era: Era): GroundDef => ({
  kind: 'ground', id, era, name: id, short: id, nation: '-', cls: 'medium', cost: 150, blurb: '', tips: [],
  dims: [3.2, 2.6, 6.4], paint: { base: 0x5b6148, camo: [0x3e4433, 0x6d5f43] },
  crew: [
    { id: 'driver', role: 'driver', name: 'Driver', group: 'hull', center: [0.6, 1, 2.2], size: [0.5, 0.9, 0.6] },
    { id: 'gunner', role: 'gunner', name: 'Gunner', group: 'turret', center: [0.5, 0.2, 0.3], size: [0.5, 0.9, 0.5] },
    { id: 'loader', role: 'loader', name: 'Loader', group: 'turret', center: [-0.5, 0.2, 0], size: [0.5, 1, 0.5] },
    { id: 'commander', role: 'commander', name: 'Commander', group: 'turret', center: [0.5, 0.3, -0.5], size: [0.5, 1, 0.5] },
  ],
  modules: [
    { id: 'engine', type: 'engine', name: 'Engine', group: 'hull', center: [0, 0.95, -2.2], size: [1.4, 0.8, 1.4], hp: 100 },
    { id: 'trans', type: 'transmission', name: 'Transmission', group: 'hull', center: [0, 0.7, -3], size: [1.4, 0.5, 0.4], hp: 100 },
    { id: 'ammo', type: 'ammo', name: 'Ammo rack', group: 'hull', center: [-1, 1, 0.6], size: [0.4, 0.5, 1.4], hp: 60, rounds: 60, order: 1 },
    { id: 'breech', type: 'breech', name: 'Gun breech', group: 'gun', center: [0, 0, -0.3], size: [0.4, 0.4, 0.8], hp: 80 },
    { id: 'barrel', type: 'barrel', name: 'Gun barrel', group: 'gun', center: [0, 0, 2.5], size: [0.2, 0.2, 4], hp: 60, shape: 'cylZ' },
    { id: 'track_l', type: 'track_l', name: 'Left track', group: 'hull', center: [1.35, 0.45, 0], size: [0.5, 0.9, 5.6], hp: 70 },
    { id: 'track_r', type: 'track_r', name: 'Right track', group: 'hull', center: [-1.35, 0.45, 0], size: [0.5, 0.9, 5.6], hp: 70 },
  ],
  plates: [
    ...boxPlates('hull', 'hull', [0, 1, 0], [2.6, 1.1, 6], [{ mm: 90 }, { mm: 50 }, { mm: 50 }, { mm: 50 }, { mm: 25 }, { mm: 20 }]),
    ...boxPlates('turret', 'turret', [0, 0.45, 0], [2, 0.9, 2.4], [{ mm: 100 }, { mm: 60 }, { mm: 60 }, { mm: 60 }, { mm: 25 }, null]),
  ],
  weapons: [{ id: 'main', name: 'Test gun', kind: 'cannon', mount: 'gun', muzzles: [[0, 0, 4.6]], ammo: [{ shell, count: 60 }], reloadS: 7, dispersionMrad: 0.4 }],
  massT: 32, powerHp: 600, topKmh: 48, reverseKmh: 12, hullTraverseDegS: 36, neutralSteer: true,
  running: { gauge: 2.7, contactLength: 4, trackWidth: 0.5, wheelRadius: 0.4, wheelCount: 5, clearance: 0.45 },
  turret: { pivot: [0, 1.55, 0.2], traverseDegS: 20 },
  gun: { pivot: [0, 0.45, 0.9], elevMin: -8, elevMax: 18, elevDegS: 6, barrelLength: 4.6, barrelRadius: 0.08, stabilizer: 'none' },
  optics: { zooms: [3, 6], lrf: false, thermal: 0, commander: true }, smokeSalvos: 1, fpe: 2,
});
export const placeholderAir = (id: AirId, era: Era): AirDef => ({
  kind: 'air', id, era, name: id, short: id, nation: '-', cls: 'fighter', cost: 350, blurb: '', tips: [],
  dims: [11, 3.5, 10], paint: { base: 0x6b7478, camo: [0x555c60, 0x7c868a] },
  crew: [{ id: 'pilot', role: 'pilot', name: 'Pilot', group: 'hull', center: [0, 0.5, 0.6], size: [0.5, 0.9, 0.6] }],
  modules: [
    { id: 'engine', type: 'engine', name: 'Engine', group: 'hull', center: [0, 0, 3], size: [0.9, 0.9, 1.8], hp: 60 },
    { id: 'wing_l', type: 'wing_l', name: 'Left wing', group: 'hull', center: [3, 0, 0.3], size: [4.6, 0.2, 1.8], hp: 60 },
    { id: 'wing_r', type: 'wing_r', name: 'Right wing', group: 'hull', center: [-3, 0, 0.3], size: [4.6, 0.2, 1.8], hp: 60 },
    { id: 'tail', type: 'tail', name: 'Tail', group: 'hull', center: [0, 0.4, -4], size: [3, 1.4, 1.2], hp: 50 },
    { id: 'fuel', type: 'fuel', name: 'Fuel tank', group: 'hull', center: [0, 0, -0.6], size: [0.8, 0.6, 1], hp: 40 },
  ],
  plates: boxPlates('body', 'hull', [0, 0, 0], [1, 1.2, 9], Array(6).fill({ mm: 2, mat: 'structural' })),
  weapons: [{ id: 'mg', name: 'Test guns', kind: 'autocannon', mount: 'fixed', muzzles: [[1.5, 0, 1], [-1.5, 0, 1]], ammo: [{ shell: { ...shell, id: 'ph_mg', name: 'Test 20 mm', caliberMm: 20, massKg: 0.1, pen: [[10, 30], [1000, 15]], tntKg: 0.01, drag: 0.0009 }, count: 400 }], reloadS: 0, rpm: 800, dispersionMrad: 2 }],
  massKg: 4200, wingArea: 21, wingSpan: 11.3, aero: { clAlpha: 5, clMax: 1.5, cd0: 0.02, k: 0.06, machCrit: 0.75 },
  thrust: { dry: 11000, wet: 15000, prop: true }, rates: { rollDegS: 110, pitchDegS: 35, yawDegS: 12 }, gLimit: [-4, 9], vne: 225, stallMs: 46, cornerMs: 115,
  engines: [[0, 0, 4]], cockpit: [0, 0.95, 0.4], gearHeight: 1.6, flares: 0,
});
