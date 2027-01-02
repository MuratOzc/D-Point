import { clamp } from '../../core/math.ts';
import { STEPS, buttonAt, inside, type Button, type Deed, type Layout } from './layout.ts';

export interface Port {
  press(act: Deed): void;
  release(act: Deed): void;
  aim(dx: number, dy: number, ms: number): void;
  look(on: boolean): void;
  tilt(right: number, up: number): void;
  power(share: number): void;
  chart(x: number, y: number, lifted: boolean): void;
}
type Role = { what: 'stick' } | { what: 'aim' } | { what: 'look' } | { what: 'slider' } | { what: 'chart' } | { what: 'button'; button: Button };
interface Finger { role: Role; x: number; y: number; at: number; }

const DEAD = 0.2, FULL = 0.72, TOP = 1.1, IDLE_SHARE = 0.05, STEP_SLACK = 12;
export const shape = (v: number): number => Math.sign(v) * clamp((Math.abs(v) - DEAD) / (FULL - DEAD), 0, 1);
export const powerAt = (s: { y: number; h: number }, y: number): number => {
  const p = clamp((((s.y + s.h - y) / s.h - IDLE_SHARE) / (1 - IDLE_SHARE)) * TOP, 0, TOP);
  return p > 0.95 && p < 1.05 ? 1 : p;
};
export const heightOf = (s: { y: number; h: number }, power: number): number => s.y + s.h * (1 - IDLE_SHARE - (power / TOP) * (1 - IDLE_SHARE));

export class Fingers {
  layout: Layout | null = null;
  readonly pressed = new Set<string>();
  stick: { x: number; y: number; dx: number; dy: number } | null = null;
  private readonly down = new Map<number, Finger>();
  private readonly port: Port;

  constructor(port: Port) { this.port = port; }

  get resting(): boolean { return this.down.size === 0; }
  private busy(what: Role['what']) { for (const f of this.down.values()) if (f.role.what === what) return true; return false; }
  private roleAt(l: Layout, x: number, y: number): Role | null {
    const button = buttonAt(l, x, y);
    if (button) return { what: 'button', button };
    if (l.hand === 'map' || l.hand === 'strike') return { what: 'chart' };
    if (l.slider && inside(l.slider, x, y, 10)) return { what: 'slider' };
    if (l.stick && inside(l.stick.zone, x, y)) return this.busy('stick') ? null : { what: 'stick' };
    return this.busy('look') ? null : { what: this.busy('aim') ? 'look' : 'aim' };
  }
  start(id: number, x: number, y: number, at: number) {
    const l = this.layout, role = l && this.roleAt(l, x, y);
    if (!l || !role) return;
    this.down.set(id, { role, x, y, at });
    if (role.what === 'button') { this.pressed.add(role.button.id); this.port.press(role.button.act); }
    if (role.what === 'look') this.port.look(true);
    if (role.what === 'stick') this.stick = { x, y, dx: 0, dy: 0 };
    if (role.what === 'slider') this.port.power(powerAt(l.slider!, y));
    if (role.what === 'chart') this.port.chart(x, y, false);
  }
  move(id: number, x: number, y: number, at: number) {
    const f = this.down.get(id), l = this.layout;
    if (!f || !l) return;
    const { role } = f, dx = x - f.x, dy = y - f.y, ms = Math.max(1, at - f.at);
    f.x = x; f.y = y; f.at = at;
    if (role.what === 'button' && STEPS.has(role.button.act) && !inside(role.button, x, y, STEP_SLACK)) { this.end(id); return; }
    if (role.what === 'look' || (!this.busy('look') && (role.what === 'aim' || (role.what === 'button' && role.button.aims)))) this.port.aim(dx, dy, ms);
    if (role.what === 'slider' && l.slider) this.port.power(powerAt(l.slider, y));
    if (role.what === 'chart') this.port.chart(x, y, false);
    if (role.what === 'stick' && this.stick && l.stick) this.pull(this.stick, x, y, l.stick.r);
  }
  private pull(s: NonNullable<Fingers['stick']>, x: number, y: number, r: number) {
    // Beyond the rim only the direction counts, or a far thumb would turn fully at the slightest slant.
    const far = Math.hypot(x - s.x, y - s.y), k = Math.min(1, (r * 1.35) / Math.max(far, 1e-6));
    s.dx = (x - s.x) * k;
    s.dy = (y - s.y) * k;
    this.port.tilt(shape(s.dx / r), shape(-s.dy / r));
  }
  end(id: number, lost = false) {
    const f = this.down.get(id);
    if (!f) return;
    this.down.delete(id);
    const { role } = f;
    if (role.what === 'chart' && !lost) this.port.chart(f.x, f.y, true);
    if (role.what === 'look') this.port.look(false);
    if (role.what === 'stick') { this.stick = null; this.port.tilt(0, 0); }
    if (role.what !== 'button') return;
    const { act, id: name } = role.button, others = [...this.down.values()].flatMap((o) => (o.role.what === 'button' ? [o.role.button] : []));
    if (!others.some((b) => b.id === name)) this.pressed.delete(name);
    if (!others.some((b) => b.act === act)) this.port.release(act);
  }
  clear() { for (const id of [...this.down.keys()]) this.end(id, true); }
}
