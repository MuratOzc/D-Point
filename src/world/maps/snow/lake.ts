import type { PropKind } from '../../types.ts';
import { HIGHLAND } from '../../props/highland.ts';
import { ICE_WAYS, iceRoad } from './cover.ts';
import { THIN, thin } from './layout.ts';
import { INFO, type Placer, type Stuff } from './placer.ts';

export function lake(place: Placer) {
  const { s } = place, rng = s.rng;
  const flag = (x: number, z: number) => { s.add({ kind: 'snowpole', x, z, half: [...HIGHLAND.snowpole.half], crushT: 1, hp: 0.05, solid: false, variant: 1 }); };
  for (const t of THIN) {
    const n = Math.round((2 * Math.PI * (t.hx + 4)) / 7);
    for (let k = 0; k < n; k++) {
      const u = Math.cos((k / n) * 2 * Math.PI), v = Math.sin((k / n) * 2 * Math.PI);
      let r = 48;
      while (thin(t.x + u * (r - 0.5), t.z + v * (r - 0.5)) < -3) r -= 0.5;
      flag(t.x + u * r, t.z + v * r);
    }
  }
  for (const w of ICE_WAYS) for (let i = 1; i < w.length; i++) {
    const [ax, az] = w[i - 1], [bx, bz] = w[i], l = Math.hypot(bx - ax, bz - az), n = Math.round(l / 26);
    for (let k = 0; k < n; k++) for (const e of [1, -1]) {
      const t = (k + 0.5) / n, x = ax + (bx - ax) * t - ((bz - az) / l) * 5.5 * e, z = az + (bz - az) * t + ((bx - ax) / l) * 5.5 * e;
      if (place.L.lake.shore(x, z) < -3 && iceRoad(x, z) > 4.6 && thin(x, z) < -4) flag(x, z);
    }
  }
  const ice = (kind: Stuff, x: number, z: number, yaw: number, o: { variant?: number; scale?: number } = {}) => {
    const c = INFO[kind], k = o.scale ?? 1;
    if (place.L.lake.shore(x, z) > -5 || thin(x, z) > -5 || iceRoad(x, z) < 6.5 || !s.free(x, z, yaw, c.half[0] * k, c.half[2] * k, 1)) return;
    s.add({ kind: kind as PropKind, x, z, yaw, half: [c.half[0] * k, c.half[1] * k, c.half[2] * k], crushT: c.crushT, hp: c.hp, solid: c.solid, variant: o.variant ?? rng.int(c.variants), scale: k });
    s.mark(x, z, yaw, c.half[0] * k + 0.4, c.half[2] * k + 0.4);
  };
  for (const [x, z] of [[470, 60], [330, 210], [330, -230], [560, 250], [760, 330], [880, 230], [560, -260], [790, -340], [880, -230], [420, 560], [430, -570], [720, 620], [700, -640], [300, 420], [300, -430]] as const) {
    const n = 3 + rng.int(4);
    for (let k = 0; k < n; k++) ice('iceblock', x + rng.range(-9, 9), z + rng.range(-9, 9), rng.range(0, 3), { scale: rng.range(0.9, 1.5) });
    for (let k = 0; k < 3; k++) ice('sledge', x + rng.range(-12, 12), z + rng.range(-12, 12), rng.range(0, 6.28));
    if (rng.chance(0.6)) ice('logstack', x + rng.range(-14, 14), z + rng.range(-14, 14), rng.range(0, 3), { scale: 0.8 });
    ice('barrel', x + rng.range(-6, 6), z + rng.range(-6, 6), 0);
  }
  for (const [x, z, v] of [[520, 160, 0], [700, 270, 1], [470, -190, 2], [820, -300, 0], [600, 560, 1], [590, -560, 0], [350, 300, 1], [360, -320, 2], [880, 90, 1], [870, -110, 0]] as const) ice('hulk', x + rng.range(-10, 10), z + rng.range(-10, 10), rng.range(0, 6.28), { variant: v });
  for (let k = 0; k < 84; k++) {
    const e = k & 1 ? 1 : -1, x0 = k < 24 ? rng.range(318, 440) : rng.range(430, 930), z0 = e * (k < 24 ? rng.range(60, 520) : rng.range(14, 700)), a = rng.range(0, 6.28), n = 3 + rng.int(5);
    for (let i = 0; i < n; i++) {
      const x = x0 + Math.cos(a + i * 0.13) * i * 5.4, z = z0 - Math.sin(a + i * 0.13) * i * 5.4;
      if (place.L.lake.shore(x, z) > -8 || iceRoad(x, z) < 9 || thin(x, z) > -8 || !s.free(x, z, a, 2.9, 1, 1)) continue;
      s.add({ kind: 'snowbank', x, z, yaw: a + i * 0.13, half: [3, 0.7 * rng.range(0.9, 1.7), 1.1], crushT: 20, hp: 0.9, variant: 3 + rng.int(2) });
      s.mark(x, z, a, 2.8, 1);
    }
  }
}
