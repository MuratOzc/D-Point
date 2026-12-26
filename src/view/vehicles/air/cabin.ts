import * as THREE from 'three';
import { compass } from '../../../core/math.ts';
import type { AirDef } from '../../../core/types/vehicles.ts';
import type { AirId } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { density, soundSpeed } from '../../../battle/air/spec.ts';
import { type Face, type Hand, type Readings, turnOf } from './dials.ts';
import { drawFaces } from './faces.ts';
import { around, type PageSpec, Screens } from './pages.ts';

export const HANDS = 64;
export interface Panel { faces: Face[]; hands: Hand[]; pages: PageSpec[]; }
interface Cabin { turns: { value: Float32Array }; faces: { value: THREE.Texture | null }; screens: { value: THREE.Texture | null }; ball: { value: THREE.Vector2 }; }

const cabins = new Map<AirId, Cabin>();
export function cabinOf(id: AirId): Cabin {
  let c = cabins.get(id);
  if (!c) cabins.set(id, (c = { turns: { value: new Float32Array(HANDS) }, faces: { value: null }, screens: { value: null }, ball: { value: new THREE.Vector2() } }));
  return c;
}

const nose = new THREE.Vector3(), side = new THREE.Vector3(), back = new THREE.Quaternion();
const share = (s: VehicleState, def: AirDef, type: string) => {
  let k = 1;
  def.modules.forEach((m, i) => { const q = s.modules[i]; if (m.type === type && q && q.max > 0) k = Math.min(k, q.hp / q.max); });
  return k;
};
const near = (a: number, b: number, k: number) => a + (b - a) * k;

export function readings(def: AirDef): Readings & { read(s: VehicleState, dt: number, gear: number): void } {
  let last = 0;
  const r = {
    s: null as unknown as VehicleState, def, speed: 0, alt: 0, climb: 0, heading: 0, pitch: 0, roll: 0, turn: 0, slip: 0, rpm: 0, power: 0, boost: 0, fuel: 1, oil: 1, heat: 0.8, volts: 1, gear: 0, hour: 12, mach: 0,
    read(s: VehicleState, dt: number, gear: number) {
      const q = s.quat, k = dt > 0 ? 1 - Math.exp(-dt * 1.4) : 1, first = r.s === null;
      nose.set(0, 0, 1).applyQuaternion(q);
      r.s = s;
      r.speed = s.vel.length();
      r.alt = Math.max(0, s.pos.y - (around.map?.waterLevel ?? 0));
      r.climb = s.vel.y;
      r.heading = compass(nose);
      r.pitch = Math.asin(Math.max(-1, Math.min(1, nose.y)));
      r.roll = Math.atan2(2 * (q.x * q.y + q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z));
      if (dt > 0 && !first) { const d = ((((r.heading - last) % 360) + 540) % 360) - 180; r.turn = near(r.turn, (d * Math.PI) / 180 / dt, Math.min(1, dt * 5)); }
      last = r.heading;
      side.copy(s.vel).applyQuaternion(back.copy(q).invert());
      r.slip = near(r.slip, r.speed > 12 ? Math.max(-1, Math.min(1, Math.atan2(side.x, side.z) * 5)) : 0, k);
      const run = share(s, def, 'engine') > 0 && (s.fuel ?? 1) > 0 ? 1 : 0;
      r.power = s.throttle * run;
      r.rpm = s.rpm;
      r.boost = Math.min(1, r.power * near(1, density(s.pos.y) / density(0), 0.35));
      r.fuel = s.fuel ?? 1;
      r.oil = near(r.oil, run * (0.35 + 0.65 * share(s, def, 'engine')) * (0.8 + 0.2 * Math.min(1, s.rpm)), k);
      r.heat = near(r.heat, run ? 0.72 + 0.2 * Math.min(1.1, s.throttle) + 0.6 * (1 - share(s, def, 'radiator')) + 0.3 * (1 - share(s, def, 'engine')) : 0.2, dt > 0 ? 1 - Math.exp(-dt * 0.15) : 1);
      r.volts = run;
      r.gear = gear;
      r.hour = around.world?.weather.hour ?? 12;
      r.mach = r.speed / soundSpeed(s.pos.y);
    },
  };
  return r;
}

const RAD = Math.PI / 180;
export function instruments(def: AirDef, panel: Panel): (s: VehicleState, dt: number, gear: number) => void {
  const cabin = cabinOf(def.id), r = readings(def), shown = new Float32Array(panel.hands.length);
  let lit = false, wait = 0, screens: Screens | null = null;
  return (s, dt, gear) => {
    r.read(s, dt, gear);
    const snap = !lit || dt === 0, k = snap ? 1 : 1 - Math.exp(-dt * 14);
    panel.hands.forEach((h, i) => {
      const v = h.of(r), want = h.scale ? turnOf(h.scale, v) : v;
      let d = want - shown[i];
      if (h.wrap) d = (((d % 360) + 540) % 360) - 180;
      shown[i] = shown[i] + d * k;
      cabin.turns.value[i] = shown[i] * RAD;
    });
    cabin.ball.value.set(r.pitch, r.roll);
    if (!lit) {
      lit = true;
      if (!cabin.faces.value) cabin.faces.value = sheet(drawFaces(panel.faces), true);
      if (panel.pages.length) { screens = new Screens(panel.pages); cabin.screens.value?.dispose(); cabin.screens.value = sheet(screens.canvas, true); screens.draw(r, true); }
    }
    wait -= dt;
    if (screens && wait <= 0) { wait = 0.034; screens.draw(r, false); cabin.screens.value!.needsUpdate = true; }
  };
}
function sheet(c: HTMLCanvasElement, mips: boolean): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, flipY: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, anisotropy: 8 });
  return t;
}
