import { Vector3 } from 'three';
import type { Crater, WorldState } from '../core/types/state.ts';
import type { SimEvent } from '../core/types/events.ts';
import { record } from '../world/props/heft.ts';
import type { GameMap } from '../world/map.ts';
import { now, type Timing } from './timing.ts';

export class Timeline {
  events: SimEvent[] = [];
  onSkip: () => void = () => {};
  private queue: { at: number; run: () => void }[] = [];
  private unseen: Extract<SimEvent, { t: 'ruins' }> | null = null;
  private readonly world: WorldState;
  private readonly map: GameMap;
  private readonly timing: Timing;
  constructor(world: WorldState, map: GameMap, timing: Timing) {
    this.world = world;
    this.map = map;
    this.timing = timing;
  }

  schedule(at: number, run: () => void) {
    if (now() - this.timing.framed > 1) this.catchUp();
    const q = this.queue;
    let i = q.length;
    while (i > 0 && q[i - 1].at > at) i--;
    q.splice(i, 0, { at, run });
  }
  run(until: number) {
    let n = 0;
    while (n < this.queue.length && this.queue[n].at <= until) this.queue[n++].run();
    if (n) this.queue.splice(0, n);
  }
  forget() { this.queue = []; }
  private catchUp() {
    for (const x of this.queue) x.run();
    this.overlook(this.events.flatMap((e) => (e.t === 'prop' ? [e.propId] : [])), this.events.flatMap((e) => (e.t === 'crater' ? [e.crater] : [])));
    this.queue = [];
    this.onSkip();
    this.events = this.events.filter((e) => e.t === 'chat' || e.t === 'chatSync' || e.t === 'phase' || e.t === 'nuke').slice(-20);
  }
  overlook(props: number[], craters: Crater[], redraw = false) {
    if (!props.length && !craters.length && !redraw) return;
    const u = (this.unseen ??= { t: 'ruins', props: [], craters: [], redraw: false });
    for (const id of props) u.props.push(id);
    u.craters.push(...craters);
    u.redraw ||= redraw;
  }
  apply(e: SimEvent) {
    const w = this.world;
    if (e.t === 'crater') { record(w.craters, e.crater); this.map.applyCrater(e.crater); }
    if (e.t === 'prop') { if (w.destroyed.has(e.propId)) return; w.destroyed.add(e.propId); w.burning.delete(e.propId); }
    if (e.t === 'burn') { if (w.destroyed.has(e.propId)) return; w.burning.set(e.propId, e.until); }
    if (e.t === 'smoke') { e = { ...e, cloud: { ...e.cloud, pos: new Vector3(e.cloud.pos.x, e.cloud.pos.y, e.cloud.pos.z) } }; w.smokes.push(e.cloud); }
    this.events.push(e);
  }
  drain() {
    const e = this.unseen ? [this.unseen, ...this.events] : this.events;
    this.events = [];
    this.unseen = null;
    return e;
  }
}
