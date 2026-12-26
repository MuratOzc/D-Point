import { Vector3, type PerspectiveCamera } from 'three';
import { DEG, clamp, smooth } from '../../core/math.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { ViewMode } from '../hud/frame.ts';

const SPRING = 18, CALM = 0.72, STEP = 1 / 120, MAX_PULL = 45, MAX_OFF = 0.34;
const TREMBLE_M = 0.13, TREMBLE = 0.42 * DEG, MAX_TILT = 1.1 * DEG;
const SHARE: Record<ViewMode, number> = { chase: 1, cockpit: 0.6, sight: 0.3, binocular: 0.3, bombsight: 0.12, bombcam: 0.5, nuke: 1, killcam: 0.5, orbit: 1, spectate: 1, ride: 1 };
const pull = new Vector3(), side = new Vector3();
const wave = (t: number, a: number, b: number) => (Math.sin(t * a) + Math.sin(t * b + 1.7)) * 0.5;

export class Feel {
  private readonly off = new Vector3();
  private readonly speed = new Vector3();
  private readonly was = new Vector3();
  private nod = 0;
  private nodSpeed = 0;
  private id = -1;
  private t = 0;
  private tremble = 0;

  shot(shell: ShellDef, dir: V3) {
    if (shell.velocity < 40) return;
    const c = (shell.caliberMm / 100) ** 1.4;
    this.speed.x -= dir[0] * c * 1.5;
    this.speed.z -= dir[2] * c * 1.5;
    this.nodSpeed += c * 0.36;
  }
  update(dt: number, v: VehicleState | null, def: VehicleDef | null, shake: number, wind: readonly [number, number]) {
    if (dt <= 0) return;
    this.t += dt;
    pull.set(0, 0, 0);
    if (v && v.id === this.id && def?.kind === 'ground') pull.copy(v.vel).sub(this.was).divideScalar(-dt).clampLength(0, MAX_PULL);
    if (v) { this.id = v.id; this.was.copy(v.vel); } else this.id = -1;
    this.tremble = shake + (v && def?.kind === 'air' ? this.buffet(v, def.aero.clMax / def.aero.clAlpha, def.stallMs, Math.hypot(wind[0], wind[1])) : 0);
    for (let left = dt; left > 1e-6; left -= STEP) {
      const h = Math.min(left, STEP), damp = 2 * CALM * SPRING;
      this.speed.addScaledVector(pull, h).addScaledVector(this.off, -SPRING * SPRING * h).multiplyScalar(1 / (1 + damp * h));
      this.off.addScaledVector(this.speed, h);
      this.nodSpeed = (this.nodSpeed + (pull.y * 0.05 - this.nod * SPRING * SPRING) * h) / (1 + damp * h);
      this.nod += this.nodSpeed * h;
    }
    this.off.clampLength(0, MAX_OFF);
  }
  private buffet(v: VehicleState, stall: number, stallMs: number, wind: number) {
    const speed = v.vel.length();
    if (v.grounded) return 0.1 * smooth(4, stallMs, speed);
    return 0.38 * smooth(0.86, 1.2, Math.abs(v.aoa) / stall) * smooth(20, stallMs, speed) + 0.07 * smooth(9, 22, wind);
  }
  apply(cam: PerspectiveCamera, view: ViewMode, zoom: number, strength: number) {
    const k = strength * SHARE[view];
    if (k <= 0) return;
    const { t } = this, a = Math.min(1.6, this.tremble), turn = k / Math.sqrt(zoom);
    cam.position.addScaledVector(this.off, k);
    side.set(wave(t, 47, 71), wave(t, 53, 79), wave(t, 43, 67)).multiplyScalar(TREMBLE_M * a * k);
    cam.position.add(side);
    cam.rotateX(clamp(this.nod + wave(t, 49, 73) * TREMBLE * a, -MAX_TILT, MAX_TILT) * turn);
    cam.rotateZ(wave(t, 41, 61) * TREMBLE * a * turn);
  }
}
