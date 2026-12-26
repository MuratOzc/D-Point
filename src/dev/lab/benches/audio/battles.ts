import type { V3, VehicleId } from '../../../../core/types/ids.ts';
import { getDef } from '../../../../content/index.ts';
import { type Scene, SURFACES } from './scene.ts';

function battle(era: 'ww2' | 'modern', mine: VehicleId): Scene {
  const ids: VehicleId[] = era === 'ww2' ? ['t34_85', 'sherman76', 'panzer4h', 'panther_g', 'kv2', 'm18', 'wirbelwind', 'tiger1', 'p51d', 'bf109k'] : ['m1a2', 'leopard2a7', 't90m', 'challenger2', 'bmp2m', 'gepard', 'centauro', 'f16c', 'su25', 'a10c'];
  return {
    sec: 40, era, build(s) {
      let seed = 7;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const own = s.mine(mine), air = getDef(mine).kind === 'air';
      own.rpm = 0.7;
      const walls = s.stand(Array.from({ length: 24 }, (_, i) => ({ kind: (['wall', 'house', 'barn', 'oak', 'fence', 'glass_cell'] as const)[i % 6], at: [Math.cos(i * 2.4) * (30 + i * 9), 0, 80 + Math.sin(i * 2.4) * (30 + i * 9)], half: i % 6 === 1 || i % 6 === 2 ? [5, 4, 6] : [1.5, 1, 0.3] })));
      walls.forEach((id, i) => s.at(2 + i * 1.5, () => s.fell(id)));
      s.at(16, () => s.audio.praise(1));
      s.at(24, () => s.audio.praise(3));
      if (air) { own.pos.y = 400; own.grounded = false; own.vel.set(0, 0, 60); own.rpm = 1; } else { own.trackL = own.trackR = 6; own.vel.set(0, 0, 6); }
      for (let i = 0; i < 20; i++) {
        const id = ids[i % ids.length], def = getDef(id), a = rnd() * 6.28, d = 60 + 1100 * rnd() ** 1.3, v = s.vehicle(id, [Math.cos(a) * d, def.kind === 'air' ? 250 : 0, Math.sin(a) * d], i % 2 ? 'red' : 'blue', a + 2);
        v.rpm = 0.4 + 0.6 * rnd();
        const sp = def.kind === 'air' ? 130 : 6;
        v.grounded = def.kind === 'ground';
        if (v.grounded) v.trackL = v.trackR = sp;
        v.vel.set(0, 0, 1).applyQuaternion(v.quat).multiplyScalar(sp);
        for (let t = rnd() * 6; t < 40; t += 5 + rnd() * 6) {
          const w = def.weapons[0], at = t, tx: V3 = [own.pos.x + rnd() * 300 - 150, 0, 6 * at + rnd() * 300 - 150], fly = 0.6 + rnd();
          if (w.kind === 'cannon') { s.at(at, () => s.shot(v, 0, 0, false)); s.at(at + fly, () => { if (rnd() < 0.5) s.boom(tx, w.ammo[0].shell.tntKg || 1.5); else s.event({ t: 'impact', pos: tx, normal: [0, 1, 0], surface: SURFACES[i % SURFACES.length], shell: w.ammo[0].shell, dir: [0, 0, 1] }); }); } else s.burst(v, 0, at, 0.5 + rnd());
          if (rnd() < 0.3 && def.kind === 'ground' && def.weapons[1]) s.burst(v, 1, at + 2, 1);
        }
      }
      if (air) { s.burst(own, 0, 5, 1); s.burst(own, 0, 22, 1.3); } else for (let t = 3; t < 38; t += getDef(mine).weapons[0].reloadS + 0.8) s.at(t, () => s.shot(own));
      s.at(20, () => s.boom([own.pos.x + 60, 0, own.pos.z + 40], 121));
      s.at(28, () => s.struck(own, ids[0], 'nopen'));
    },
  };
}

export const BATTLES: Record<string, Scene> = {
  battle_ww2: battle('ww2', 'tiger1'),
  battle_modern: battle('modern', 'm1a2'),
  battle_air: battle('modern', 'f16c'),
  battle_storm: { ...battle('ww2', 'tiger1'), weather: 'storm' },
  battle_city: { ...battle('ww2', 'tiger1'), map: 'city', weather: 'overcast' },
  battle_loud: { ...battle('modern', 'm1a2'), volumes: { master: 1, engines: 1, combat: 1, ui: 1 } },
};
