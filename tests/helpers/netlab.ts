import { Vector3 } from 'three';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import type { MatchMsg } from '../../src/net/link.ts';
import { OnlineSession } from '../../src/net/session.ts';
import { neutralInput, type MatchSim } from '../../src/battle/match/index.ts';
import './fixed-battle.ts';
import { storeEverywhere } from './maps.ts';
import { openMap } from '../../server/maps.ts';
import type { FromRoom } from '../../server/roomTypes.ts';
import { runRoom, type RoomRunner } from '../../server/runner.ts';
import { core } from './match-range.ts';

storeEverywhere();

type Side = 'server' | 'client';
interface Job { at: number; n: number; late: number; side: Side; run: () => void; dead: boolean; }
const real = { now: performance.now.bind(performance), setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout };

export class NetLab {
  now = 0;
  weapon = 0;
  readonly runner: RoomRunner;
  session!: OnlineSession;
  readonly input = neutralInput();
  readonly shown: { at: number; dir: Vector3 }[] = [];
  readonly fired: { at: number; dir: Vector3 }[] = [];
  up = 40;
  down = 40;
  private readonly held = { server: 0, client: 0 };
  private readonly busy = { server: 0, client: 0 };
  private readonly last = { server: 0, client: 0 };
  private jobs: Job[] = [];
  private n = 0;
  private side: Side = 'server';
  private frameAt = 0;

  private constructor(era: 'ww2' | 'modern') {
    performance.now = () => this.now;
    globalThis.setTimeout = ((run: () => void, ms = 0) => this.push(this.side, ms, 0, run)) as unknown as typeof setTimeout;
    globalThis.clearTimeout = ((j?: Job) => { if (j && 'dead' in j) j.dead = true; else real.clearTimeout(j as never); }) as unknown as typeof clearTimeout;
    this.runner = runRoom({ id: 'lab', name: 'Lab', official: true, private: false, era, max: 8, map: 'valley', first: 'valley', origin: null, warmupS: 0, durationS: 1e6, tickets: 1e6 }, (m) => this.post(m));
  }
  static async open(era: 'ww2' | 'modern' = 'ww2') {
    const map = await openMap('valley'), lab = new NetLab(era), inbox: string[] = [];
    let match: MatchMsg | null = null;
    lab.deliver = (d) => {
      const m = typeof d === 'string' ? JSON.parse(d) : null;
      if (m?.t === 'match') match = m; else if (!lab.session) { if (typeof d === 'string') inbox.push(d); } else if (m) lab.session.receive(m); else lab.session.bytes((d as Uint8Array<ArrayBuffer>).slice().buffer);
    };
    lab.runner.receive({ k: 'join', cid: 1, name: 'Alpha', token: null, ping: 40, who: 'lab' });
    while (!lab.sim) { lab.run(5); await new Promise((r) => real.setTimeout(r, 1)); }
    lab.run(200);
    lab.session = new OnlineSession(map, match!, {
      send: (m) => lab.wire('server', () => lab.runner.receive({ k: 'msg', cid: 1, m: JSON.parse(JSON.stringify(m)) })),
      sendBytes: (b) => { const c = b.slice(); lab.wire('server', () => lab.runner.receive({ k: 'input', cid: 1, b: c })); }, leave: () => {},
    });
    lab.wire('server', () => lab.runner.receive({ k: 'msg', cid: 1, m: { t: 'ready', match: match!.match, map: map.print } }));
    lab.frameAt = lab.now;
    lab.push('client', 0, 0, () => lab.frame());
    lab.run(1500);
    const drain = lab.sim.drainEvents.bind(lab.sim);
    lab.sim.drainEvents = () => { const ev = drain(); for (const e of ev) if (e.t === 'shot' && e.weapon === lab.weapon) lab.fired.push({ at: lab.now, dir: new Vector3(...e.dir) }); return ev; };
    return lab;
  }
  close() { this.runner.stop(); performance.now = real.now; globalThis.setTimeout = real.setTimeout; globalThis.clearTimeout = real.clearTimeout; }

  get sim(): MatchSim { return this.runner.room.sim!; }
  get tank(): VehicleState { return this.sim.world.vehicles.get(this.sim.world.players.get(this.session.localPlayerId)!.vehicleId!)!; }
  spawn(def: VehicleId) {
    const w = this.sim.world.players.get(this.session.localPlayerId)!;
    w.sp = 1e6;
    this.session.spawn(def, { point: 1 });
    this.run(700);
    core(this.sim).rng.gauss = () => 0;
    (this.session as unknown as { own: { predictor: { core: { rng: { gauss: () => number } } } } }).own.predictor.core.rng.gauss = () => 0;
  }
  stall(side: Side, ms: number) { this.busy[side] = Math.max(this.busy[side], this.now + ms); }
  hold(to: Side, ms: number) { this.held[to] = Math.max(this.held[to], this.now + ms); }
  run(ms: number, each?: () => void) {
    const end = this.now + ms;
    for (;;) {
      let next: Job | null = null;
      for (const j of this.jobs) {
        const b = this.busy[j.side];
        if (j.at < b) j.at = b;
        if (!next || j.at < next.at || (j.at === next.at && (j.late < next.late || (j.late === next.late && j.n < next.n)))) next = j;
      }
      if (!next || next.at > end) break;
      this.jobs.splice(this.jobs.indexOf(next), 1);
      if (next.dead) continue;
      this.now = Math.max(this.now, next.at);
      this.side = next.side;
      next.run();
      each?.();
    }
    this.now = end;
  }
  private push(side: Side, ms: number, late: number, run: () => void): Job { const j = { at: this.now + Math.max(0, ms), n: this.n++, late, side, run, dead: false }; this.jobs.push(j); return j; }
  private wire(to: Side, run: () => void) {
    const at = Math.max(this.last[to], this.held[to], this.now + (to === 'server' ? this.up : this.down));
    this.last[to] = at;
    this.push(to, at - this.now, 1, run);
  }
  private deliver: (d: string | Uint8Array) => void = () => {};
  private post(m: FromRoom) { if (m.k === 'out') for (const [, d] of m.list) { const x = typeof d === 'string' ? d : d.slice(); this.wire('client', () => this.deliver(x)); } }
  private frame() {
    const dt = Math.min((this.now - this.frameAt) / 1000, 0.1);
    this.frameAt = this.now;
    this.session.setInput(this.input);
    this.session.update(dt);
    for (const e of this.session.drainEvents() as SimEvent[]) if (e.t === 'shot' && e.weapon === this.weapon) this.shown.push({ at: this.now, dir: new Vector3(...e.dir) });
    this.push('client', 14, 0, () => this.frame());
  }
}
