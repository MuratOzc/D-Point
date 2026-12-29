import { DEG, clamp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { heliReadout } from '../../battle/air/heli.ts';
import type { HudFrame } from './frame.ts';
import { C } from '../../view/colours.ts';
import { SOFT, type Pen } from './pen.ts';
import { named, phrase } from '../../words/index.ts';

export const nose = { x: 0, y: 0, z: 1 };
export const att = { pitch: 0, roll: 0 };
const LOW_FUEL = 0.3, NO_FUEL = 0.15;
const thousands = (n: number) => (n >= 1000 ? `${Math.floor(n / 1000)} ${String(n % 1000).padStart(3, '0')}` : String(n));

export function readAttitude(v: VehicleState): void {
  const q = v.quat;
  nose.x = 2 * (q.x * q.z + q.w * q.y);
  nose.y = 2 * (q.y * q.z - q.w * q.x);
  nose.z = 1 - 2 * (q.x * q.x + q.y * q.y);
  att.pitch = Math.asin(clamp(nose.y, -1, 1));
  att.roll = Math.atan2(2 * (q.x * q.y + q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z));
}

export interface FlightPlace { x: number; low: number; round: number; first: number; second: number; row: number; big: number; small: number; short?: boolean; }

/** Horizon and values as one group. `low` is the lowest line of letters, sizes are pixels on the screen. */
export function drawFlight(p: Pen, f: HudFrame, v: VehicleState, def: AirDef, at: FlightPlace): void {
  const { k } = p, { first, second, low, row } = at, heli = def.rotor ? heliReadout(v) : null, agl = v.pos.y - f.session.map.height(v.pos.x, v.pos.z) - (def.rotor ? def.gearHeight : 0);
  readAttitude(v);
  horizon(p, at.x, low - row * 1.45, at.round);
  const kmh = Math.round((def.rotor ? Math.hypot(v.vel.x, v.vel.z) : v.vel.length()) * 3.6), high = Math.max(0, Math.round((v.pos.y - f.session.map.waterLevel) / 10) * 10), climb = Math.round(v.vel.y), fuel = v.fuel ?? 1, turns = heli ? Math.round(heli.turns * 100) : 100;
  const big = (x: number, value: string, tail: string, color: string) => {
    const y = low - row * 2;
    p.text(value, x, y, at.big / k, color, -1, 'head', SOFT);
    p.text(tail, x + p.width(value, at.big / k, 'head') + at.small * 0.3, y, at.small / k, C.paper, -1, 'text', SOFT);
  };
  const line = (x: number, n: number, text: string, color: string = C.paper) => { p.text(text, x, low - row * n, at.small / k, color, -1, 'text', SOFT); };
  big(first, thousands(kmh), named('km/h'), kmh > def.vne * 3.6 * 0.93 ? C.red : C.paper);
  big(second, thousands(high), 'm', C.paper);
  line(first, 1, heli ? (heli.hover ? phrase`Hovering` : phrase`Power ${Math.round(heli.torque * 100)} %`) : v.throttle > 1 ? (def.thrust.prop ? (at.short ? phrase`Emergency` : phrase`Emergency power`) : phrase`Afterburner`) : phrase`Throttle ${Math.round(v.throttle * 100)} %`, heli && !heli.hover && heli.torque > 0.985 ? C.amber : C.paper);
  line(first, 0, phrase`Fuel ${Math.round(fuel * 100)} %`, fuel < NO_FUEL ? C.red : fuel < LOW_FUEL ? C.amber : C.paper);
  line(second, 1, Math.abs(climb) < 3 ? phrase`Level` : climb > 0 ? (at.short ? phrase`Climb ${climb} m/s` : phrase`Climbing ${climb} m/s`) : at.short ? phrase`Sink ${-climb} m/s` : phrase`Sinking ${-climb} m/s`);
  if (turns < 88 && !v.grounded) line(second, 0, phrase`Rotor ${turns} %`, C.red);
  else if (v.gLoad > def.gLimit[1] * 0.9 || v.gLoad < def.gLimit[0] * 0.9) line(second, 0, `${v.gLoad.toFixed(1)} g`, C.red);
  else if (agl < 500) { const m = Math.max(0, Math.round(agl)); line(second, 0, at.short ? phrase`Ground ${m} m` : phrase`${m} m to ground`); }
}

function horizon(p: Pen, x: number, y: number, r: number) {
  const { k, c } = p, deg = r / 54, o = clamp((att.pitch / DEG) * deg, -r * 0.86, r * 0.86), low = Math.asin(o / r), half = (d: number) => Math.sqrt(Math.max(0, r * r - d * d));
  p.path.start();
  p.path.bow(x, y, r, 0, 7);
  p.path.fill('rgba(14,17,19,.55)');
  p.path.start();
  p.path.bow(x, y, r, low - att.roll, Math.PI - low - att.roll);
  p.path.fill('rgba(244,241,234,.34)');
  c.save();
  c.translate(x, y);
  c.rotate(-att.roll);
  c.fillStyle = C.paper;
  c.fillRect(-half(o), o - k, half(o) * 2, 2 * k);
  for (const d of [-20, 20]) { const reach = Math.min(r * 0.24, half(o + d * deg)); c.fillRect(-reach, o + d * deg - 0.6 * k, reach * 2, 1.2 * k); }
  p.restore();
  p.path.start();
  p.path.bow(x, y, r, 0, 7);
  p.ink(C.paper, 1.6, 2.4);
  p.path.start();
  p.path.move(x - r * 0.52, y); p.path.to(x - r * 0.17, y); p.path.to(x, y + r * 0.15); p.path.to(x + r * 0.17, y); p.path.to(x + r * 0.52, y);
  p.ink(C.signal, 2.6, 2.4);
}
