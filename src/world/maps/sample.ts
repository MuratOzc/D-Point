import { SMALL, clamp, lerp, local, smooth, type Pt } from '../terrain/grid.ts';
import { Noise } from '../terrain/noise.ts';
import type { MapRecipe } from '../design/recipe.ts';
import { defineBuilding, skinOf } from '../structures/index.ts';

const BLOCK = 84, STRIP = { x: -300, z: -4200, y: 24 };
const FLATS = defineBuilding({ name: 'flats', size: [22, 11], storeys: 3, ground: 3.4, wall: 'plaster', roof: { type: 'gable', cover: 'tile', pitch: 38 }, front: { doors: ['door'] } });
const HOUSE = defineBuilding({ name: 'house', size: [11, 9], storeys: 2, wall: 'stucco', roof: { type: 'hip', cover: 'tile' }, front: { doors: ['door'] } });

export const recipe: MapRecipe = {
  id: 'coast',
  seed: 7,
  size: SMALL,
  water: 0,
  design(plan) {
    const n = new Noise(plan.seed), coast = (x: number) => 330 + 45 * Math.sin(x / 190) + 260 * smooth(700, 2400, Math.abs(x));
    const shore = (x: number, z: number) => (coast(x) - z) * 0.95;
    plan.zones.push({ id: 'A', x: -168, z: 40, radius: 40, label: 'Market' }, { id: 'B', x: 0, z: 0, radius: 40, label: 'Station' }, { id: 'D', x: 168, z: 40, radius: 40, label: 'Quay' });
    const side = (s: 1 | -1) => ({
      ground: [-120, 0, 120].map((z) => ({ x: 560 * s, z: z - 60, yaw: (-s * Math.PI) / 2 })),
      air: { x: 5000 * s, z: -1500, alt: 1400, yaw: (-s * Math.PI) / 2 },
      airfield: { x: STRIP.x, z: STRIP.z, yaw: (s * Math.PI) / 2, length: 1200 },
    });
    plan.spawns = { blue: side(1), red: side(-1) };
    plan.runways.push({ ...STRIP, yaw: Math.PI / 2, length: 1200, width: 40, apron: 80 });
    for (const p of [...plan.spawns.blue.ground, ...plan.spawns.red.ground]) plan.clearings.push({ x: p.x, z: p.z, r: 45 });

    for (let k = -2; k <= 2; k++) {
      plan.road('street', 9, [{ x: k * BLOCK, z: -2 * BLOCK }, { x: k * BLOCK, z: 2 * BLOCK }], { straight: true, kerb: true, lines: k !== 0, rails: k === 0 });
      plan.road('street', 9, [{ x: -2 * BLOCK, z: k * BLOCK }, { x: 2 * BLOCK, z: k * BLOCK }], { straight: true, kerb: true });
    }
    for (const s of [1, -1]) plan.road('gravel', 7, [{ x: 2 * BLOCK * s, z: 0 }, { x: 380 * s, z: -20 }, { x: 560 * s, z: -60 }]);

    const bridge = plan.span({ x: 0, z: -236, yaw: 0, length: 120, width: 9, deckY: 21, kind: 'viaduct', pillars: 0, piece: 20, thick: 1.3 });
    plan.road('main', 7.5, [{ x: -330, z: -236 }, { x: -60, z: -236 }, { x: 60, z: -236 }, { x: 330, z: -236 }], { straight: true, over: [bridge], lines: true });
    plan.road('street', 8, [{ x: 0, z: -2 * BLOCK }, { x: 0, z: -330 }], { straight: true });
    const under = plan.span({ x: 250, z: 60, yaw: 0, length: 18, width: 9, deckY: 13, kind: 'viaduct', variant: 3, piece: 18 });
    plan.road('street', 7, [{ x: 2 * BLOCK, z: 60 }, { x: 241, z: 60 }, { x: 259, z: 60 }, { x: 330, z: 60 }], { straight: true, over: [under] });
    plan.road('concrete', 7, [{ x: 250, z: -100 }, { x: 250, z: 190 }], { straight: true, sink: (f) => 6 * smooth(0.12, 0.42, f) * (1 - smooth(0.68, 0.95, f)) });
    plan.road('rail', 5, [{ x: -330, z: -290 }, { x: 330, z: -290 }], { straight: true });
    plan.span({ x: 60, z: 372, yaw: Math.PI / 2, length: 110, width: 7, deckY: 2.2, kind: 'pier', piece: 11, thick: 0.6 });
    plan.ice = { y: 0.25, thick: 0.5, crushT: 45, hp: 0.6, fields: [{ x: -122, z: 373, half: 42 }], inside: (x, z) => Math.min(35 - Math.abs(x + 122), 28 - Math.abs(z - 373)) };

    const lots: { p: Pt; yaw: number }[] = [];
    for (let i = -2; i < 2; i++) for (let j = -2; j < 2; j++) for (let q = 0; q < 4; q++) {
      const c = { x: (i + 0.5) * BLOCK, z: (j + 0.5) * BLOCK }, yaw = (q * Math.PI) / 2;
      lots.push({ p: local(c.x, c.z, yaw, 0, BLOCK / 2 - 4.5 - 2.5 - 6), yaw });
    }
    return {
      rough: 0.6,
      relief: (x, z) => {
        const d = shore(x, z), land = 3 + 9 * smooth(0, 160, d) + 60 * smooth(420, 1800, d) * (0.6 + n.fbm(x / 700, z / 700, 3)) + 700 * smooth(3500, 9000, d) * n.ridged(x / 4000, z / 4000, 5);
        const dune = 7 * smooth(300, 380, x) * (1 - smooth(560, 640, x)) * smooth(60, 120, z) * Math.abs(Math.sin(x / 26 + 2 * n.n(x / 90, z / 90)));
        return d < 0 ? -1 - 24 * smooth(0, 700, -d) : land + dune;
      },
      far: (x, z, y) => lerp(y, STRIP.y, (1 - smooth(800, 1400, Math.abs(x - STRIP.x))) * (1 - smooth(200, 700, Math.abs(z - STRIP.z)))),
      near: (x, z, y, k) => lerp(y, lerp(-3.2, Math.max(y, 1.2), smooth(-14, 10, shore(x, z))), k),
      sculpt: (t) => {
        t.rect(0, 0, 0, 2 * BLOCK + 30, 2 * BLOCK + 30, 60, (y, out) => lerp(12, y, smooth(0, 60, out)));
        t.rect(-430, 40, 0, 90, 120, 20, (y, out, u) => (out > 0 ? y : 8 + 2.4 * Math.floor((90 - u) / 24)));
        for (const p of [...plan.spawns.blue.ground, ...plan.spawns.red.ground]) t.level(p.x, p.z, 40, 80, 0.9);
      },
      shore,
      build: (s) => { lots.forEach((l, k) => { s.building(k % 3 ? FLATS : HOUSE, l.p.x, l.p.z, l.yaw, { skin: skinOf(k), gap: 0 }); }); },
      wood: (x, z) => smooth(0.1, 0.4, n.n(x / 120, z / 120)) * smooth(-300, -420, z),
      woodFar: (x, z, y) => smooth(0, 0.3, n.fbm(x / 800, z / 800, 3)) * (1 - smooth(400, 600, y)) * smooth(20, 60, shore(x, z)),
      cover: (c) => {
        const town = clamp(1 - smooth(2 * BLOCK + 6, 2 * BLOCK + 14, Math.max(Math.abs(c.x), Math.abs(c.z))), 0, 1);
        c.sand = Math.max(1 - smooth(18, 40, c.shore), smooth(300, 340, c.x) * (1 - smooth(600, 660, c.x)) * smooth(50, 90, c.z));
        c.pave = town * 0.9;
        if (town > 0.5) c.crop = c.plough = c.gravel = 0;
      },
      dress: (s) => {
        s.run([{ x: -380, z: 200 }, { x: -520, z: 200 }], { piece: 4.5, put: (x, z, yaw) => { s.add({ kind: 'wall', x, z, yaw, half: [2.25, 0.8, 0.3], crushT: 25, hp: 1 }); } });
        s.beside(plan.roads[0], { off: 1.3, gap: 20, put: (x, z) => { if (!s.taken(x, z)) s.plant('linden', x, z, { scale: 0.7 }); } });
        s.around(-60, -430, 160, 260, (x, z) => { if (s.g.woodAt(x, z) > 0.3 && s.claim(x, z, 0, 0.8, 0.8, { gap: 2 })) s.plant('stonepine', x, z, { scale: s.rng.range(0.8, 1.2) }); });
        s.around(440, 160, 140, 60, (x, z) => { if (s.claim(x, z, 0, 1, 1)) s.plant('agave', x, z); });
      },
      scenery: { kinds: ['stonepine'], half: 3000, step: 22, pick: () => 0 },
    };
  },
};
