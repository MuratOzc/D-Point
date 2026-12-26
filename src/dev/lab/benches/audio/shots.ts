import { type Scene, SURFACES } from './scene.ts';

export const SHOTS: Record<string, Scene> = {
  range: {
    sec: 24, era: 'modern', build(s) {
      [[60, 0.5], [250, 3], [600, 7], [1200, 12], [2000, 17]].forEach(([d, t]) => { const v = s.vehicle('m1a2', [0, 0, -d]); v.rpm = 0; s.at(t, () => s.shot(v, 0, 0, false)); });
    },
  },
  crack: {
    sec: 12, era: 'modern', build(s) {
      const v = s.vehicle('m1a2', [0, 2, -900]), g = s.vehicle('t90m', [300, 2, -500]);
      s.at(1, () => { s.shot(v); s.shell([3, 4, -900], [0, 0, 1600], v); });
      s.at(5, () => { s.shot(v); s.shell([20, 6, -900], [0, 0, 1600], v); });
      for (let k = 0; k < 14; k++) s.at(8 + k * 0.08, () => { s.shot(g, 1); s.shell([304 - k * 0.6, 3, -500], [-435, 0, 720], g, 1); });
    },
  },
  blasts: {
    sec: 40, era: 'ww2', build(s) {
      s.at(0.5, () => s.boom([20, 0, -20], 0.06));
      s.at(4, () => s.boom([-20, 0, -25], 0.74));
      s.at(8, () => s.boom([30, 0, -60], 6.8));
      s.at(14, () => s.boom([-120, 0, -200], 121));
      s.at(22, () => s.boom([500, 0, -900], 121));
    },
  },
  struck: {
    sec: 16, era: 'ww2', build(s) {
      const v = s.mine('tiger1');
      s.at(1, () => s.struck(v, 't34_85', 'ricochet'));
      s.at(4, () => s.struck(v, 't34_85', 'nopen'));
      s.at(7, () => s.struck(v, 't34_85', 'pen'));
      s.at(10, () => { s.interior = true; });
      s.at(11, () => s.struck(v, 't34_85', 'ricochet'));
      s.at(13.5, () => s.struck(v, 't34_85', 'pen'));
    },
  },
  impacts: {
    sec: 30, era: 'ww2', build(s) {
      SURFACES.forEach((k, i) => s.at(1 + i * 2, () => s.hit([10, 0, -20], k, 'tiger1')));
      s.at(28, () => s.event({ t: 'kill', victimId: 99, victimName: '', victimTeam: 'red', victimDef: 't34_85', killerId: null, killerName: null, killerTeam: null, killerDef: null, weapon: '', cause: 'ammo', assist: null, pos: [60, 0, -60] }));
    },
  },
  mg_hits: {
    sec: 28, era: 'ww2', build(s) { SURFACES.forEach((k, i) => { for (let n = 0; n < 12; n++) s.at(1 + i * 2 + n * 0.075, () => s.hit([-4 + n * 0.5, 0, -13], k, 'tiger1', 1)); }); },
  },
};
