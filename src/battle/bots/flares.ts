import { Vector3 } from 'three';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { Airframe } from './airframe.ts';
import type { Ctx } from './context.ts';

const dir = new Vector3(), line = new Vector3(), UP = new Vector3(0, 1, 0);

export class MissileWatch {
  private seenAt = -1;
  private flareAt = 0;

  dodge(c: Ctx<AirDef>, frame: Airframe, hunted: boolean) {
    const { me, now, skill, input } = c;
    let near = 1e9;
    for (const s of c.world.shells.values()) if (s.targetId === me.id && s.def.type === 'IRAAM') { const d = s.pos.distanceTo(me.pos); if (d < near) { near = d; line.copy(s.pos).sub(me.pos).normalize(); } }
    if (near > 3500) {
      this.seenAt = -1;
      if (skill.craft > 0.5 && now >= this.flareAt && me.flares > 8 && hunted) {
        c.actions.push({ type: 'flares' });
        this.flareAt = now + (0.7 + c.rng.next() * 0.6);
      }
      return false;
    }
    if (this.seenAt < 0) this.seenAt = now + skill.flareDelay * (0.6 + c.rng.next() * 0.8);
    if (now < this.seenAt) return false;
    if (me.flares > 0 && now >= this.flareAt) { c.actions.push({ type: 'flares' }); this.flareAt = now + 0.55; }
    if (skill.careless || near > 1500) return false;
    dir.copy(frame.ahead).addScaledVector(line, -frame.ahead.dot(line));
    if (dir.lengthSq() < 0.02) dir.crossVectors(line, UP);
    input.aim.copy(dir.normalize()).setY(dir.y * 0.5 - (frame.agl > 600 ? 0.15 : 0)).normalize();
    input.throttle = 0.9;
    return true;
  }
}
