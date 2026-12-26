import type { GroundDef } from '../../../../core/types/vehicles.ts';
import { getDef } from '../../../../content/index.ts';
import { hooksOf } from '../../../../battle/ground/tow.ts';
import type { Scene } from './scene.ts';

export const CONTACTS: Record<string, Scene> = {
  breaking: {
    sec: 44, era: 'ww2', build(s) {
      const ids = s.stand([
        { kind: 'glass_cell', at: [6, 0, -14], half: [0.8, 0.8, 0.05] }, { kind: 'fence', at: [5, 0, -12], half: [1.5, 0.6, 0.1] }, { kind: 'wall', at: [6, 0, -14], half: [2, 0.8, 0.25] }, { kind: 'oak', at: [8, 0, -16], half: [0.3, 6, 0.3] }, { kind: 'bush', at: [4, 0, -8], half: [1, 0.8, 1] },
        { kind: 'barn', at: [10, 0, -30], half: [6, 4, 8] }, { kind: 'hangar', at: [10, 0, -40], half: [12, 5, 12] }, { kind: 'house', at: [10, 0, -30], half: [5, 4, 6] }, { kind: 'church', at: [30, 0, -120], half: [8, 12, 14] },
      ]);
      [1, 4, 7, 10, 13, 16, 22, 28, 36].forEach((t, i) => s.at(t, () => s.fell(ids[i])));
    },
  },
  breach: {
    sec: 16, era: 'ww2', build(s) {
      const v = s.mine('tiger1'), ids = s.stand([0, 1, 2, 3].map((i) => ({ kind: 'wall', at: [0, 0, 15 + i * 36], half: [2, 1.6, 0.3] }) as const));
      v.rpm = 0.7; v.trackL = v.trackR = 7; v.vel.set(0, 0, 7);
      ids.forEach((id, i) => s.at(1.6 + i * 36 / 7, () => s.fell(id)));
      s.at(6, () => { s.interior = true; });
    },
  },
  tow: {
    sec: 14, era: 'ww2', build(s) {
      const v = s.mine('tiger1'), o = s.vehicle('t34_85', [0, 0, -13], 'blue'), { rear } = hooksOf(getDef('tiger1') as GroundDef), { front } = hooksOf(getDef('t34_85') as GroundDef);
      s.stand([]);
      s.at(1, () => { v.tow = { otherId: o.id, mine: rear, theirs: front, lengthM: v.pos.z + rear[2] - o.pos.z - front[2] + 0.6 }; });
      s.each = (dt, t) => {
        const sp = t < 3 ? 0 : Math.min(2.2, (t - 3) * 0.8);
        v.rpm = t < 3 ? 0.2 : 0.8; v.trackL = v.trackR = sp; v.vel.set(0, 0, sp);
        const taut = v.tow && v.pos.z + rear[2] - o.pos.z - front[2] > v.tow.lengthM + 0.35;
        o.vel.set(0, 0, taut ? sp : 0);
        if (t > 10 && v.tow) { o.pos.z -= dt * 3; if (t > 10.4) v.tow = null; }
      };
    },
  },
  ram: {
    sec: 16, era: 'ww2', build(s) {
      const v = s.mine('tiger1'), a = s.vehicle('t34_85', [0, 0, 16], 'red'), gap = (getDef('tiger1').dims[2] + getDef('t34_85').dims[2]) / 2;
      s.stand([]);
      a.alive = false; a.diedAt = -100;
      s.each = (_dt, t) => {
        const want = t < 5 ? 6 : t < 9 ? 0 : 1.2, touching = a.pos.z - v.pos.z < gap + 0.05, sp = touching ? Math.min(want, 2) : want;
        v.rpm = want ? 0.8 : 0.3; v.trackL = v.trackR = sp; v.vel.set(0, 0, sp);
        a.vel.set(0, 0, touching ? sp : 0);
      };
    },
  },
  heavy: {
    sec: 20, era: 'ww2', map: 'coast', build(s) {
      const v = s.mine('tiger1'), z0 = v.pos.z + 7;
      const ids = s.stand([{ kind: 'hulk', at: [0, 0, z0], half: [1.6, 1.1, 3.3] }, { kind: 'container', at: [14, 0, -4], half: [1.2, 1.3, 3] }, { kind: 'wagon', at: [-14, 5, -8], half: [1.4, 1.6, 4.5] }, { kind: 'tetrapod', at: [8, 0, -10], half: [1.2, 1.1, 1.2] }]);
      const to = (i: number, x: number, y: number, z: number, tip = 0): void => s.event({ t: 'crater', crater: { x, z, radius: 0, depth: 0, shift: { id: ids[i], y, yaw: 0, tip, lean: [0, 0] } } });
      s.each = (_dt, t) => { const sp = t > 1 && t < 6 ? 2.5 : 0; v.rpm = sp ? 0.8 : 0.2; v.trackL = v.trackR = sp; v.vel.set(0, 0, sp); };
      for (let k = 1; k <= 11; k++) s.at(1 + k * 0.45, () => to(0, 0, 0, v.pos.z + 7 + 0.3));
      s.at(8, () => to(1, 16, 0, -4, 1));
      s.at(11, () => to(2, -14, 0, -8));
      s.at(14, () => to(3, 8, 0, -8.5));
      s.at(17, () => to(3, 8, -2, -8.5));
    },
  },
  ice: {
    sec: 16, era: 'ww2', map: 'snow', build(s) {
      s.camera.position.set(0, 2, 0);
      s.stand([]);
      for (let k = 0; k < 10; k++) s.at(1 + k * 0.32, () => s.audio.ice([12 - k, 0, -18 - k], 'crack', 0.3 + k * 0.07));
      s.at(5, () => s.audio.ice([4, 0, -20], 'break', 0.9));
      s.at(11, () => s.audio.ice([20, 0, -45], 'hole', 0.7));
    },
  },
};
