import { randomInt } from 'node:crypto';
import { Vector3 } from 'three';
import { Rng } from '../src/core/math.ts';
import type { Team } from '../src/core/types/ids.ts';
import type { VehicleState } from '../src/core/types/state.ts';
import { getDef } from '../src/content/index.ts';
import type { OfferWire } from '../src/net/protocol.ts';
import { TEAMS } from '../src/net/sides.ts';
import { BOT_NAMES, BotBrain, ladder, runHand, type BotGrade, type Hand } from '../src/battle/bots/index.ts';
import { neutralInput, type MatchSim } from '../src/battle/match/index.ts';

export interface Mate extends Hand {
  id: string;
  team: Team;
  level: number;
  next: number;
  guest: string | null;
}
export interface CrewOptions {
  sim: MatchSim;
  grade: BotGrade;
  side: number;
  people(): Record<Team, number>;
  taken(): Set<string>;
  watched(v: VehicleState): boolean;
}
const LEVEL_TICKS = 15;
const CLIMB_MAX = 0.2, BANK_MIN = 0.9, HIGH_M = 60;
const up = new Vector3();

export class Crew {
  private readonly o: CrewOptions;
  private readonly mates = new Map<string, Mate>();
  private readonly rng = new Rng(randomInt(2 ** 31));
  private readonly taste = new Rng(randomInt(2 ** 31));
  private tick = 0;
  private born = 0;

  constructor(o: CrewOptions) {
    this.o = o;
    this.level();
  }

  step() {
    if (++this.tick % LEVEL_TICKS === 0) this.level();
    let i = 0;
    for (const m of this.mates.values()) {
      const v = this.vehicleOf(m), turn = this.tick + i++;
      if (m.next !== m.level && !v) this.brief(m, m.next);
      if (m.guest !== null && v) this.o.sim.setInput(m.id, levelFlight(v));
      else runHand(this.o.sim, m, turn, this.rng, this.taste);
    }
  }
  driverOf(vehicleId: number) { return [...this.mates.values()].find((m) => this.vehicleOf(m)?.id === vehicleId); }
  offers(team: Team): OfferWire[] {
    return [...this.mates.values()].flatMap((m) => {
      const v = m.team === team && m.guest === null ? this.vehicleOf(m) : undefined;
      if (!v) return [];
      return [{ id: v.id, rounds: v.weapons[0]?.ammo.reduce((n, x) => n + x, 0) ?? 0, ...(v.fuel === undefined ? {} : { fuel: Math.round(v.fuel * 20) / 20 }), ...m.brain.task }];
    });
  }
  steady(m: Mate) {
    const v = this.vehicleOf(m)!;
    if (getDef(v.defId).kind === 'ground' || v.grounded) return true;
    return Math.abs(v.vel.y) < CLIMB_MAX * v.vel.length() && up.set(0, 1, 0).applyQuaternion(v.quat).y > BANK_MIN && (v.vel.y > 0 || v.pos.y - this.o.sim.map.height(v.pos.x, v.pos.z) > HIGH_M);
  }
  give(m: Mate, personId: string) {
    const all = this.o.sim.world.players, bot = all.get(m.id)!, p = all.get(personId)!;
    m.brain.retire(this.o.sim);
    this.o.sim.takeOver(m.id, personId);
    p.sp = bot.sp;
    p.sorties = bot.sorties;
    this.drop(m);
  }
  relieve(personId: string): Mate {
    const all = this.o.sim.world.players, p = all.get(personId)!, m = this.hire(p.team), bot = all.get(m.id)!;
    this.o.sim.takeOver(personId, m.id);
    bot.sp = p.sp;
    bot.sorties = p.sorties;
    this.deal(p.team);
    this.brief(m, m.next);
    return m;
  }
  find(id: string) { return this.mates.get(id); }
  rename(name: string) {
    for (const m of this.mates.values()) {
      const p = this.o.sim.world.players.get(m.id)!;
      if (p.name.toLowerCase() !== name.toLowerCase()) continue;
      p.name = this.name();
      const v = this.vehicleOf(m);
      if (v) v.name = p.name;
      return v ?? null;
    }
    return null;
  }

  private vehicleOf(m: Mate) {
    const w = this.o.sim.world, id = w.players.get(m.id)?.vehicleId, v = id == null ? undefined : w.vehicles.get(id);
    return v?.alive ? v : undefined;
  }
  private level() {
    const people = this.o.people(), size = Math.max(this.o.side, people.blue, people.red);
    for (const team of TEAMS) {
      const mine = [...this.mates.values()].filter((m) => m.team === team), want = size - people[team], was = mine.length;
      for (let n = was; n < want; n++) this.hire(team);
      let spare = was - want;
      for (const m of spare > 0 ? [...mine.filter((x) => !this.vehicleOf(x)), ...mine.filter((x) => this.vehicleOf(x))] : []) {
        const v = this.vehicleOf(m);
        if (spare <= 0) break;
        if (m.guest !== null || (v && this.o.watched(v))) continue;
        m.brain.retire(this.o.sim);
        this.drop(m);
        spare--;
      }
      if (was !== want) this.deal(team);
    }
  }
  private deal(team: Team) {
    const people = this.o.people(), mine = [...this.mates.values()].filter((m) => m.team === team).sort((a, b) => a.next - b.next), all = ladder(this.o.grade, Math.max(this.o.side, people.blue, people.red, mine.length));
    const cut = all.length - mine.length, from = Math.floor(mine.length / 2) + (mine.length % 2 && team === 'red' ? 1 : 0), left = [...all.slice(0, from), ...all.slice(from + cut)];
    mine.forEach((m, i) => { m.next = left[i]; });
  }
  private hire(team: Team): Mate {
    const id = `b${++this.born}`;
    this.o.sim.addPlayer(id, this.name(), true, team);
    const m: Mate = { id, team, level: NaN, next: this.rng.range(0, 3), guest: null, spawnAt: this.o.sim.world.time + this.rng.range(0.3, 6), brain: new BotBrain(id, 1, 0) };
    this.mates.set(id, m);
    return m;
  }
  private brief(m: Mate, level: number) {
    m.brain.retire(this.o.sim);
    m.level = m.next = level;
    m.brain = new BotBrain(m.id, level, this.rng.int(2 ** 31));
  }
  private drop(m: Mate) {
    this.mates.delete(m.id);
    this.o.sim.withdraw(m.id);
  }
  private name() {
    const taken = this.o.taken();
    for (const m of this.mates.values()) taken.add(this.o.sim.world.players.get(m.id)!.name.toLowerCase());
    const free = BOT_NAMES.filter((n) => !taken.has(n.toLowerCase()));
    return free.length ? this.rng.pick(free) : `Crew ${this.born}`;
  }
}
export function levelFlight(v: VehicleState): ReturnType<typeof neutralInput> {
  const i = neutralInput();
  i.throttle = 0.8;
  i.aim.set(0, 0, 1).applyQuaternion(v.quat).setY(0).normalize();
  return i;
}
