import { Vector3 } from 'three';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import type { MatchMsg } from '../../src/net/link.ts';
import { OnlineSession } from '../../src/net/session.ts';
import type { MatchSim } from '../../src/battle/match/index.ts';
import { TICK, neutralInput } from '../../src/battle/match/index.ts';
import { removeVehicle } from '../../src/battle/match/wrecks.ts';
import { finished, type GameMap } from './maps.ts';
import { openMap } from '../../server/maps.ts';
import { smallField } from '../../src/world/maps/small.ts';
import type { FromRoom, RoomOptions } from '../../server/roomTypes.ts';
import { sideOf, type Wish } from '../../src/net/sides.ts';
import { runRoom, type RoomRunner } from '../../server/runner.ts';
import './fixed-battle.ts';
import { core } from './match-range.ts';

finished();

interface Job { at: number; n: number; run: () => void; dead: boolean; }
const real = { now: performance.now.bind(performance), setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };

export class Seat {
  session!: OnlineSession;
  match: MatchMsg | null = null;
  readonly input = neutralInput();
  readonly events: SimEvent[] = [];
  readonly early: (string | Uint8Array<ArrayBuffer>)[] = [];
  upAt = 0;
  downAt = 0;
  frameAt = 0;
  frozenUntil = 0;
  readonly cid: number;
  readonly name: string;
  constructor(cid: number, name: string) { this.cid = cid; this.name = name; }
  get id(): string { return this.match!.me; }
  get me(): VehicleState { return this.session.world.vehicles.get(this.session.world.players.get(this.id)!.vehicleId!)!; }
  sees(o: Seat) { return this.session.world.vehicles.get(o.me.id); }
}

export class Duo {
  now = 0;
  delayMs: number;
  jitterMs = 0;
  readonly runner: RoomRunner;
  readonly seats: Seat[] = [];
  readonly map: GameMap;
  private readonly maps: readonly GameMap[];
  starvedUntil = 0;
  private jobs: Job[] = [];
  private n = 0;
  private dice = 1;

  private constructor(map: GameMap, delayMs: number, era: 'ww2' | 'modern', room: Partial<RoomOptions>, maps: readonly GameMap[]) {
    this.map = map;
    this.maps = maps;
    this.delayMs = delayMs;
    performance.now = () => this.now;
    globalThis.setTimeout = ((run: () => void, ms = 0) => {
      const go = () => { if (this.now < this.starvedUntil) this.push(this.starvedUntil - this.now, go); else run(); };
      return this.push(ms, go);
    }) as unknown as typeof setTimeout;
    globalThis.clearTimeout = ((j?: Job) => { if (j && 'dead' in j) j.dead = true; else real.clearTimeout(j as never); }) as unknown as typeof clearTimeout;
    this.runner = runRoom({ id: 'duo', name: 'Duo', official: true, private: false, era, max: 8, map: map.id, first: map.id, origin: null, warmupS: 0, durationS: 1e6, tickets: 1e6, ...room }, (m) => this.post(m));
  }
  static async open(pingMs: number, names = ['Alpha', 'Bravo'], era: 'ww2' | 'modern' = 'ww2', room: Partial<RoomOptions> = {}, maps: readonly GameMap[] = []) {
    const side = sideOf(room.max ?? 0), map = await openMap('valley', smallField('valley', side, side)), duo = new Duo(map, pingMs / 2, era, room, maps);
    names.forEach((name, i) => duo.seats.push(new Seat(i + 1, name)));
    for (const s of duo.seats) duo.runner.receive({ k: 'join', cid: s.cid, name: s.name, token: null, ping: pingMs, who: s.name });
    while (!duo.runner.room.sim) { duo.run(5); await new Promise((r) => real.setTimeout(r, 1)); }
    // The map takes as long as it takes. Without this everything after would fall into another phase of the server's ticks each time.
    do duo.next(Infinity); while (Math.round(duo.sim.world.time / TICK) % 60);
    duo.run(400);
    for (const s of duo.seats) duo.connect(s);
    duo.run(1500);
    return duo;
  }
  private connect(s: Seat) {
    const own = this.maps[this.seats.indexOf(s)] ?? Object.create(this.map, { applyCrater: { value: () => {} }, bind: { value: () => {} } }) as GameMap;
    s.session = new OnlineSession(own, s.match!, {
      send: (m) => { const c = JSON.parse(JSON.stringify(m)); this.up(s, () => this.runner.receive({ k: 'msg', cid: s.cid, m: c })); },
      sendBytes: (b) => { const c = b.slice(); this.up(s, () => this.runner.receive({ k: 'input', cid: s.cid, b: c })); }, leave: () => {},
    });
    this.up(s, () => this.runner.receive({ k: 'msg', cid: s.cid, m: { t: 'ready', match: s.match!.match, map: own.print } }));
    s.frameAt = this.now;
    this.push(s.cid * 3, () => this.frame(s));
  }
  enter(name: string, side: Wish = 'auto', o: { by?: string; token?: string } = {}) {
    const s = new Seat(Math.max(0, ...this.seats.map((x) => x.cid)) + 1, name);
    this.seats.push(s);
    this.runner.receive({ k: 'join', cid: s.cid, name, token: o.token ?? null, ping: this.delayMs * 2, who: name, side, by: o.by ?? null });
    this.run(this.delayMs + 50);
    this.connect(s);
    this.run(1000);
    return s;
  }
  leave(s: Seat, hard: boolean) {
    this.seats.splice(this.seats.indexOf(s), 1);
    this.runner.receive({ k: 'leave', cid: s.cid, hard });
  }
  close() { this.runner.stop(); performance.now = real.now; globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout; }

  get sim(): MatchSim { return this.runner.room.sim!; }
  truth(s: Seat) { return this.sim.world.vehicles.get(this.sim.world.players.get(s.id)!.vehicleId!)!; }
  team(s: Seat, team: 'blue' | 'red') {
    for (const x of this.runner.room['seats'].values()) if (x.id === s.id) Object.assign(x, { team, choosing: false });
    Object.assign(this.sim.world.players.get(s.id)!, { team, choosing: false });
  }
  spawn(s: Seat, def: VehicleId, x: number, z: number, yaw: number) {
    this.sim.world.players.get(s.id)!.sp = 1e6;
    this.sim.world.players.get(s.id)!.respawnAt = 0;
    this.run(400);
    const err = s.session.spawn(def, { point: 1 });
    if (err) throw new Error(err);
    this.run(500 + this.delayMs * 2);
    this.runner.room.teleport(s.id, x, z, yaw);
    s.input.aim.set(Math.sin(yaw), 0, Math.cos(yaw));
    this.run(300 + this.delayMs * 2);
  }
  clear() {
    for (const id of [...this.sim.world.vehicles.keys()]) { this.sim.destroy(id, 'crew'); removeVehicle(core(this.sim), id); }
    this.run(300);
  }
  run(ms: number, each?: () => void) {
    const end = this.now + ms;
    while (this.next(end)) each?.();
    this.now = end;
  }
  private next(end: number) {
    for (;;) {
      let next: Job | null = null;
      for (const j of this.jobs) if (!next || j.at < next.at || (j.at === next.at && j.n < next.n)) next = j;
      if (!next || next.at > end) return false;
      this.jobs.splice(this.jobs.indexOf(next), 1);
      if (next.dead) continue;
      this.now = Math.max(this.now, next.at);
      next.run();
      return true;
    }
  }
  private push(ms: number, run: () => void): Job { const j = { at: this.now + Math.max(0, ms), n: this.n++, run, dead: false }; this.jobs.push(j); return j; }
  private wait() { this.dice = (this.dice * 48271) % 2147483647; return this.delayMs + this.jitterMs * (this.dice / 2147483647); }
  private up(s: Seat, run: () => void) { s.upAt = Math.max(s.upAt, this.now + this.wait()); this.push(s.upAt - this.now, run); }
  private post(m: FromRoom) {
    if (m.k !== 'out') return;
    for (const [cids, d] of m.list) for (const cid of cids) {
      const s = this.seats.find((x) => x.cid === cid), x = typeof d === 'string' ? d : d.slice();
      if (!s) continue;
      s.downAt = Math.max(s.downAt, this.now + this.wait());
      this.push(s.downAt - this.now, () => this.deliver(s, x));
    }
  }
  private deliver(s: Seat, d: string | Uint8Array<ArrayBuffer>) {
    const m = typeof d === 'string' ? JSON.parse(d) : null;
    if (m?.t === 'match') s.match = m; else if (!s.session) s.early.push(d); else if (m) s.session.receive(m); else s.session.bytes((d as Uint8Array<ArrayBuffer>).slice().buffer);
  }
  private frame(s: Seat) {
    if (!this.seats.includes(s)) return;
    if (this.now < s.frozenUntil) { this.push(s.frozenUntil - this.now, () => this.frame(s)); return; }
    const dt = Math.min((this.now - s.frameAt) / 1000, 0.5);
    s.frameAt = this.now;
    s.session.setInput(s.input);
    s.session.update(dt);
    s.events.push(...s.session.drainEvents());
    this.push(1000 / 60, () => this.frame(s));
  }
}

export function strip(map: GameMap, length = 120, width = 14): { x: number; z: number; yaw: number } {
  let best = { x: 0, z: 0, yaw: 0, rough: Infinity };
  for (let x = -900; x <= 900; x += 60) for (let z = -900; z <= 900; z += 60) for (let k = 0; k < 4; k++) {
    const yaw = (k * Math.PI) / 4, s = Math.sin(yaw), c = Math.cos(yaw), y0 = map.height(x, z);
    if (y0 < map.waterLevel + 1.5 || best.rough < 0.25) continue;
    let rough = 0;
    for (let l = -length / 2; l <= length / 2 && rough < best.rough; l += 5) for (const w of [-width / 2, 0, width / 2]) rough = Math.max(rough, Math.abs(map.height(x + s * l + c * w, z + c * l - s * w) - y0));
    if (rough >= best.rough) continue;
    let clear = true;
    for (let l = -length / 2; l <= length / 2 && clear; l += 8) clear = map.queryProps(x + s * l, z + c * l, width / 2 + 2, []).length === 0;
    if (clear) best = { x, z, yaw, rough };
  }
  return best;
}
export const plan = (v: Vector3): number => Math.hypot(v.x, v.z);
