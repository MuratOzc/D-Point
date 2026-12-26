import * as THREE from 'three';
import { getDef } from '../../../../content/index.ts';
import type { Scene } from './scene.ts';

export const AIRCRAFT: Record<string, Scene> = {
  cockpit_tones: {
    sec: 14, era: 'modern', build(s) {
      const v = s.mine('f16c', [0, 500, 0]), w = getDef('f16c').weapons.findIndex((x) => x.kind === 'aam');
      v.grounded = false; v.vel.set(0, 0, 180); v.activeWeapon = w; s.interior = true;
      s.each = (_dt, t) => { v.lock = t > 1 && t < 6 ? { targetId: 5, progress: Math.min(1, (t - 1) / 2) } : null; v.aoa = t > 7 && t < 9 ? 0.45 : 0.03; if (t > 7 && t < 9) v.vel.set(0, 0, 80); };
      s.at(10, () => { const e = s.vehicle('su27', [0, 500, -2500]); s.shell([0, 500, -2500], [0, 0, 800], e, 1); [...s.world.shells.values()].at(-1)!.targetId = v.id; });
    },
  },
  nuke: {
    sec: 34, era: 'modern', build(s) {
      s.mine('m1a2');
      const v = s.vehicle('b2', [900, 1500, -800]);
      v.grounded = false;
      s.at(1, () => s.event({ t: 'nuke', stage: 'released', team: 'red', by: '', vehicleId: v.id, pos: [900, 1500, -800] }));
      s.at(8, () => { s.event({ t: 'nuke', stage: 'detonated', team: 'red', by: '', vehicleId: v.id, pos: [900, 60, -800] }); s.world.phase = 'ended'; s.world.endReason = 'nuke'; s.world.winner = 'red'; s.event({ t: 'phase', phase: 'ended', winner: 'red' }); });
    },
  },
  service: {
    sec: 24, era: 'modern', build(s) {
      const v = s.mine('f16c');
      v.rpm = 0.2; v.throttle = 0;
      s.each = (_dt, t) => { v.service = t < 1 ? null : { repair: Math.min(1, 0.4 + t / 30), rearm: Math.min(1, t / 18), fuel: Math.min(1, 0.3 + t / 20), left: Math.max(0, 19 - t) }; };
    },
  },
  bomb_ride: {
    sec: 14, era: 'ww2', build(s) {
      const v = s.mine('b29', [0, 1500, 0]), i = getDef('b29').weapons.findIndex((w) => w.kind === 'bombs');
      v.grounded = false; v.vel.set(0, 0, 110); v.rpm = 0.8;
      s.at(2, () => {
        s.shot(v, i); s.shell([0, 1498, 220], [0, 0, 110], v, i); s.chase = 0;
        const b = [...s.world.shells.values()].at(-1)!;
        s.each = (dt) => { if (s.world.shells.has(b.id)) { b.vel.y -= 9.81 * dt * 4; s.camera.position.copy(b.pos).add(new THREE.Vector3(0, 6, -9)); } };
        s.at(9.5, () => { s.world.shells.clear(); s.boom([b.pos.x, b.pos.y, b.pos.z + 40], 121); });
      });
    },
  },
};
