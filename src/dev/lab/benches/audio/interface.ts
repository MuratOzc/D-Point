import type { UiSound } from '../../../../sound/index.ts';
import type { Scene } from './scene.ts';

export const INTERFACE: Record<string, Scene> = {
  praise: { sec: 26, era: 'ww2', build(s) { s.mine('tiger1'); for (let k = 1; k <= 7; k++) s.at(k * 3.4 - 2.4, () => s.audio.praise(k)); } },
  interface: {
    sec: 40, era: 'ww2', build(s) {
      s.world.phase = 'warmup';
      (['hover', 'click', 'deploy', 'error', 'ready', 'lock', 'reward', 'capture', 'win', 'lose', 'back', 'tab', 'tick', 'select', 'join', 'start'] as UiSound[]).forEach((k, i) => s.at(1 + i * 2.2, () => s.audio.ui(k)));
    },
  },
  pause: {
    sec: 12, era: 'ww2', build(s) {
      const v = s.mine('t34_85'), e = s.vehicle('tiger1', [0, 0, 1200]);
      v.rpm = 0.8; v.trackL = v.trackR = 8;
      s.at(2, () => s.shot(e, 0, 0, false));
      s.at(3, () => s.audio.setPaused(true));
      s.at(6, () => s.audio.setPaused(false));
      s.at(9, () => { s.world.vehicles.delete(v.id); s.own = null; });
    },
  },
};
