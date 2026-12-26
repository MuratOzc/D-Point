import * as THREE from 'three';
import { DEG, clamp, wrapPi } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { ACTIONS, codesOf, type ActionId } from '../../play/input/keys.ts';
import { TICK } from '../../battle/match/index.ts';
import { type Opts, type Orders, n1, xyz, need, num, ahead, yawOf } from './args.ts';
import type { Held } from './held.ts';
import type { Places } from './places.ts';

export class Hands {
  private readonly held: Held;
  private readonly places: Places;

  constructor(held: Held, places: Places) { this.held = held; this.places = places; }

  private press(name: string) {
    const code = ACTIONS.some((a) => a.id === name) ? need(codesOf(name as ActionId, this.held.me ? getDef(this.held.me.defId).kind : undefined)[0], `${name} has no key here`) : name, { input } = this.held.game;
    input.touched = performance.now();
    input.held.add(code);
    const { still } = this.held;
    this.held.still = false;
    try { input.onPress?.(code, false); } finally { this.held.still = still; }
    return code;
  }
  private async tap(name: string) {
    const code = this.press(name);
    await this.held.run(TICK);
    this.held.game.input.held.delete(code);
  }
  private async aim(text: string, o: Opts): Promise<object> {
    const v = this.held.mine, def = getDef(v.defId), { game } = this.held, line = new THREE.Vector3(), at = this.places.spot(text);
    this.held.goal = () => this.places.spot(text);
    if (def.kind === 'air') return { aimed: text };
    game.station.seat.zeroM = o.zero === undefined ? (game.station.view === 'sight' ? Math.round(at.distanceTo(v.pos)) : 0) : num(o.zero, 0);
    let calm = 0;
    const laid = await this.held.run(num(o.max, 20), () => { calm = game.station.seat.sightDir(v, def, line).angleTo(game.commands.control.aim) < 5e-4 ? calm + 1 : 0; return calm > 8; });
    return { laid: laid.met, ran: laid.ran, distM: Math.round(at.distanceTo(v.pos)) };
  }
  private async drive(text: string, o: Opts): Promise<object> {
    const v = this.held.mine, def = getDef(v.defId), to = this.places.spot(text), max = num(o.max, 180), t0 = this.held.solo.world.time, near = num(o.arrive, def.kind === 'air' ? 250 : 5);
    const left = () => Math.hypot(to.x - v.pos.x, to.z - v.pos.z);
    if (def.kind === 'air') this.held.goal = () => to;
    else {
      const path = [...this.held.map.findPath(v.pos.x, v.pos.z, to.x, to.z, v.pos.y), to];
      let i = 0;
      this.held.helm = (_, c) => {
        while (i < path.length - 1 && Math.hypot(path[i].x - v.pos.x, path[i].z - v.pos.z) < 7) i++;
        const p = path[i], err = wrapPi(Math.atan2(p.x - v.pos.x, p.z - v.pos.z) - yawOf(v)), off = Math.abs(err), top = (def as GroundDef).topKmh / 3.6, sp = v.vel.dot(ahead(yawOf(v) / DEG));
        let want = Math.min(num(o.speed, 1) * top, Math.sqrt(6 * Math.max(0.5, left() - 2)));
        want *= off > 1 ? ((def as GroundDef).wheeled || (def as GroundDef).skis ? 0.28 : 0.05) : off > 0.5 ? 0.38 : off > 0.25 ? 0.65 : 1;
        c.steer = clamp(err * 2.4 - v.angVel.y * 0.35, -1, 1);
        c.brake = sp > want + 3.5;
        c.throttle = c.brake ? 0 : (def as GroundDef).airscrew ? Number(sp < want) : clamp(want / top + (want - sp) * 0.35, -0.35, 1);
      };
    }
    try { await this.held.run(max, () => !v.alive || left() < near); } finally { this.held.helm = this.held.goal = null; }
    return { arrived: left() < near, tookS: n1(this.held.solo.world.time - t0), leftM: n1(left()), pos: xyz(v.pos), alive: v.alive };
  }

  readonly orders: Orders = {
    aim: { opts: 'zero max', run: ([at = 'off'], o) => { if (at !== 'off') return this.aim(at, o); this.held.goal = null; return undefined; } },
    fire: { opts: '', run: async () => { const n = this.held.log.length; await this.tap('fire'); return { shots: this.held.log.slice(n).filter((x) => x.e.t === 'shot').length }; } },
    tap: { opts: '', run: async (names) => { for (const n of names) await this.tap(n); } },
    down: { opts: '', run: (names) => names.map((n) => this.press(n)) },
    up: { opts: '', run: (names) => { const { held } = this.held.game.input; if (!names.length) held.clear(); for (const n of names) held.delete(ACTIONS.some((a) => a.id === n) ? codesOf(n as ActionId, getDef(this.held.mine.defId).kind)[0] : n); } },
    mouse: { opts: '', run: async ([dx = '0', dy = '0']) => { this.held.game.input.dx += num(dx, 0); this.held.game.input.dy += num(dy, 0); await this.held.run(TICK); } },
    drive: { opts: 'speed max arrive', run: ([to = ''], o) => this.drive(to, o) },
  };
}
