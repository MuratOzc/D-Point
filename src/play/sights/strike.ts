import { Vector3 } from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import { salvoOf } from '../../battle/match/index.ts';
import type { GameSession } from '../../battle/session.ts';
import { impactPoint } from './airSight.ts';

export class Strike {
  readonly hit = new Vector3();
  shell: ShellDef | null = null;
  armed = 0;

  aim({ map, world }: GameSession, v: VehicleState, def: AirDef, windy: boolean) {
    const st = v.weapons[v.activeWeapon], w = def.weapons[v.activeWeapon], shell = w?.ammo[st?.loaded ?? 0]?.shell;
    this.shell = null;
    if (!w || !st || !shell || (w.kind !== 'bombs' && w.kind !== 'rockets' && w.kind !== 'nuke')) return;
    if (!impactPoint(map, v, w, st, shell, this.hit, windy ? world.weather.wind : undefined)) return;
    this.shell = shell;
    this.armed = Math.min(salvoOf(w, st), st.ammo.reduce((a, b) => a + b, 0));
  }
}
