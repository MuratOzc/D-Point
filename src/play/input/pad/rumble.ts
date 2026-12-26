import type { Vector3 } from 'three';
import { clamp } from '../../../core/math.ts';
import type { SimEvent } from '../../../core/types/events.ts';
import type { HitOutcome } from '../../../core/types/hits.ts';

export interface Shake { heavy: number; light: number; ms: number; }
const LEAST = 0.06;
const STRUCK: Partial<Record<HitOutcome, Shake>> = { kill: { heavy: 1, light: 1, ms: 520 }, ricochet: { heavy: 0.4, light: 0.55, ms: 130 }, nopen: { heavy: 0.5, light: 0.5, ms: 150 }, splash: { heavy: 0.35, light: 0.3, ms: 160 } };

export function shakeOf(e: SimEvent, mine: number | null, isMine: (id: number) => boolean, at: Vector3 | null): Shake | null {
  if (e.t === 'shot' && e.vehicleId === mine) {
    const mm = e.shell.caliberMm;
    if (e.shell.velocity < 40) return { heavy: 0.15, light: 0.25, ms: 90 };
    return mm < 25 ? { heavy: 0, light: 0.1 + mm * 0.012, ms: 55 } : { heavy: clamp((mm / 125) ** 0.8, 0.2, 1), light: clamp(mm / 90, 0.35, 1), ms: 90 + mm * 1.6 };
  }
  if (e.t === 'hit' && isMine(e.report.victimId)) return e.report.shellType === 'MG' ? { heavy: 0, light: 0.22, ms: 60 } : STRUCK[e.report.outcome] ?? { heavy: 0.85, light: 0.8, ms: 300 };
  if (e.t === 'nuke' && e.stage === 'detonated') return { heavy: 1, light: 1, ms: 1600 };
  if (e.t !== 'explosion' || !at) return null;
  const far = Math.hypot(e.pos[0] - at.x, e.pos[1] - at.y, e.pos[2] - at.z), force = clamp((6 * Math.cbrt(e.tntKg)) / (far + 3), 0, 1);
  return force < LEAST ? null : { heavy: force * 0.9, light: force * 0.6, ms: 120 + force * 280 };
}

type Motor = Partial<Pick<GamepadHapticActuator, 'playEffect' | 'reset'>>;
export class Rumble {
  private level = 0;
  private until = 0;
  play(motor: Motor | null | undefined, s: Shake, strength: number, now = performance.now()): void {
    const level = Math.max(s.heavy, s.light * 0.6) * strength;
    if (!motor?.playEffect || level <= 0 || (now < this.until && level < this.level)) return;
    this.level = level;
    this.until = now + s.ms;
    motor.playEffect('dual-rumble', { duration: s.ms, strongMagnitude: s.heavy * strength, weakMagnitude: s.light * strength }).catch(() => {});
  }
  stop(motor: Motor | null | undefined): void {
    if (performance.now() < this.until) motor?.reset?.().catch(() => {});
    this.until = 0;
  }
}
