import type { Vector3 } from 'three';
import { Trial, type TrialResult } from '../../battle/match/trial.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { ArmourMap, FaceHit } from '../xray/heat.ts';
import type { Threat } from './hangarLegend.ts';

const BUDGET_MS = 5, FIRST_WORD = 10, BACK_OFF_M = 60;
const LEFT = 0.02, RIGHT = 0.98;

/** Where the aim stands on the picture, from 0 to 1, and what the chosen round does there. */
export class HitTest {
  x = 0.5;
  y = 0.5;
  onAim: ((x: number, y: number) => void) | null = null;
  onResult: ((r: TrialResult | null) => void) | null = null;
  private key = '';
  private trial: Trial | null = null;
  private told = 0;

  move(x: number, y: number): void {
    this.x = Math.min(RIGHT, Math.max(LEFT, x));
    this.y = Math.min(RIGHT, Math.max(LEFT, y));
    this.onAim?.(this.x, this.y);
  }
  forget(): void { this.key = ''; this.trial = null; }

  work(def: VehicleDef, map: ArmourMap, eye: { o: Vector3; d: Vector3 }, dir: Vector3, { shell, dist }: Threat): FaceHit | null {
    const hit = map.cast(eye.o, eye.d), at = hit?.point.clone().addScaledVector(dir, -BACK_OFF_M);
    const key = `${def.id}|${shell.id}|${dist}|${at ? [...at.toArray(), ...dir.toArray()].map((v) => v.toFixed(3)).join() : ''}`;
    if (key !== this.key) {
      this.key = key;
      this.told = 0;
      this.trial = at ? new Trial(def, shell, dist, at.toArray() as V3, dir.toArray() as V3) : null;
      if (!at) this.onResult?.(null);
    }
    const { trial } = this;
    if (trial && !trial.done) {
      trial.run(BUDGET_MS);
      const { result } = trial, shots = result?.shots ?? 0;
      if (trial.missed || trial.done || (!this.told && shots >= FIRST_WORD)) { this.told = shots; this.onResult?.(trial.missed ? null : result); }
    }
    return hit;
  }
}
