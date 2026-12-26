import * as THREE from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { AIR_TRAITS } from '../../content/traits.ts';
import type { AnimatedNode } from './model.ts';

const _p = new THREE.Vector3();

export class MovingNodes {
  readonly list: { def: AnimatedNode; obj: THREE.Group }[] = [];
  private readonly def: VehicleDef;
  private flapped = false;
  constructor(def: VehicleDef) { this.def = def; }
  update(s: VehicleState, dt: number, wrecked: boolean) { for (const { def: n, obj } of this.list) this.animate(n, obj, s, dt, wrecked); }
  private fit(s: VehicleState, tag?: string) { return tag === undefined || (s.crew[(this.def.crew ?? []).findIndex((c) => c.id === tag)]?.hp ?? 1) > 0; }
  private droop(s: VehicleState) { return (this.def.kind === 'air' ? AIR_TRAITS[this.def.id].flaperon : 0) * (s.flaps ?? (s.gearDown ? 1 : 0)); }
  private animate(n: AnimatedNode, obj: THREE.Group, s: VehicleState, dt: number, wrecked: boolean) {
    const turn = (a: number) => { obj.quaternion.setFromAxisAngle(_p.set(...n.axis), a); };
    switch (n.name) {
      case 'prop': obj.rotateOnAxis(_p.set(...n.axis), (s.alive ? n.gain * (0.35 + s.throttle) : 0) * dt); break;
      case 'propdisc': obj.visible = s.alive && s.throttle > 0.05; obj.rotateOnAxis(_p.set(...n.axis), 23 * dt); break;
      case 'radar': obj.rotateOnAxis(_p.set(...n.axis), s.alive ? n.gain * dt : 0); break;
      case 'elevator': turn(n.gain * s.stick.x); break;
      case 'aileron_l': turn(n.gain * s.stick.z - this.droop(s)); break;
      case 'aileron_r': turn(-n.gain * s.stick.z - this.droop(s)); break;
      case 'rudder': turn(n.gain * s.stick.y); break;
      case 'flap':
        if (s.flaps !== undefined) this.flapped = true;
        obj.visible = s.flaps !== undefined || !this.flapped;
        turn(n.gain * (s.flaps ?? (s.gearDown ? 1 : 0)));
        break;
      case 'gear': obj.visible = s.gearDown; break;
      case 'crew': obj.visible = !wrecked && s.alive && this.fit(s, n.tag); break;
      case 'burner': {
        obj.visible = s.alive && s.afterburner;
        obj.scale.set(1, 1, 0.8 + Math.random() * 0.4);
        break;
      }
    }
  }
  reset() {
    this.flapped = false;
    for (const { obj } of this.list) { obj.visible = true; obj.scale.set(1, 1, 1); obj.quaternion.identity(); }
  }
}
