import { DEG, Rng } from '../../core/math.ts';
import type { Bloc, Climate, Era, MapId, Team, VehicleId } from '../../core/types/ids.ts';
import { BLOCS, blocsFor } from '../../content/blocs.ts';
import type { BotFill } from '../../core/types/lobby.ts';
import { getDef, mayField, startsForward } from '../../content/index.ts';
import { MAPS, isMapId, mapInfo } from '../../world/maps/list.ts';
import { store } from '../../play/store.ts';
import type { Game } from '../../play/Game.ts';
import { prime } from '../../view/prepare/programs.ts';
import { phone } from '../../view/gpu/phone.ts';
import { QUALITY, type Step } from '../../view/gpu/quality.ts';
import type { Difficulty } from '../../battle/bots/index.ts';
import { TICK } from '../../battle/match/index.ts';
import { SoloSession } from '../../battle/solo.ts';
import type { GameMap } from '../../world/map.ts';
import { canSnow, weatherFrom, weatherKinds } from '../../world/weather.ts';
import { type Opts, type Orders, n1, xyz, need, num } from './args.ts';
import type { Held } from './held.ts';
import type { Places } from './places.ts';
import type { Camera } from './camera.ts';
import type { Units } from './units.ts';
import type { Bots } from './bots.ts';
import type { Hide } from './hide.ts';

interface Seat { quality: Game['picture']['quality']; phone: boolean; settings: ReturnType<typeof store.get>['settings']; }
interface Seats { first?: Seat; all: Map<string, Seat>; }
const seats: Seats = (window as unknown as { seats?: Seats }).seats ??= { all: new Map() };
const LOG = 5000, SEED = 7;
const sky = (text: string, climate: Climate, seed: number) => {
  const [kind = '', hour] = text.split('@'), kinds: readonly string[] = [...weatherKinds(climate), 'golden', 'dawn', 'changing'];
  if (!kinds.includes(kind) || (hour !== undefined && !Number.isFinite(Number(hour)))) throw new Error(`no weather "${text}" here, only ${kinds.join(' ')}, with @hour`);
  return weatherFrom(text, climate, seed);
};

export class Scene {
  private readonly held: Held;
  private readonly places: Places;
  private readonly camera: Camera;
  private readonly units: Units;
  private readonly bots: Bots;
  private readonly hide: Hide;

  constructor(held: Held, places: Places, camera: Camera, units: Units, bots: Bots, hide: Hide) { this.held = held; this.places = places; this.camera = camera; this.units = units; this.bots = bots; this.hide = hide; seats.first ??= this.seat; }

  private get seat(): Seat { return { quality: this.held.game.picture.quality, phone: phone.on, settings: store.get().settings }; }
  sit(who: string, was: string) {
    const { game } = this.held, map = game.session?.map as GameMap | undefined;
    seats.all.set(was, this.seat);
    const { quality, phone: on, settings } = seats.all.get(who) ?? seats.first!;
    this.hide.clear();
    this.held.clock.go();
    this.held.film = this.held.goal = this.held.helm = this.held.head = null;
    game.input.held.clear();
    if (map) { game.leave(false); (window as { standMap?: GameMap | null }).standMap = map; }
    this.held.paged = false;
    store.set({ screen: 'loading', escOpen: false, toast: null, settings });
    game.picture.quality = quality;
    phone.on = on;
  }
  private async load(id: string, o: Opts): Promise<object> {
    const { game } = this.held, veh = o.veh as VehicleId | undefined, era = (o.era ?? (veh ? getDef(veh).era : 'ww2')) as Era, shared = window as { standMap?: GameMap | null }, was = (game.session?.map ?? shared.standMap) as GameMap | undefined;
    if (!isMapId(id)) throw new Error(`no map "${id}", only ${MAPS.map((m) => m.id).join(' ')}`);
    if (o.q) { game.picture.quality = need(QUALITY[o.q as Step], `no quality "${o.q}"`); phone.on = game.picture.quality.phone; this.camera.sharp(); }
    const { climate } = mapInfo(id), difficulty = (o.level ?? 'regular') as Difficulty, own = Math.max(1, num(o.bots, 0)), foes = num(o.foes ?? o.bots, 0), t0 = this.held.clock.wall();
    const weather = sky(o.weather ?? 'fair@14', climate, SEED);
    this.held.dice = new Rng(this.held.seed = SEED);
    Math.random = () => this.held.dice.next();
    this.held.film = this.held.goal = this.held.helm = this.held.head = this.bots.director = null;
    this.bots.minds.clear();
    this.held.paged = this.held.pinned = false;
    this.hide.clear();
    this.held.turn = this.bots.ticks = 0;
    this.places.names.clear();
    this.held.log.length = this.held.told = 0;
    this.held.dark = false;
    this.held.still = true;
    game.input.held.clear();
    store.set({ callsign: 'Commander', solo: { map: id, era, difficulty, own, foes, weather: 'changing', daytime: 'afternoon', sleds: !!o.sleds } });
    shared.standMap = null;
    game.camera.position.set(0, 0, 0);
    game.camera.quaternion.identity();
    (window as { wholeFleet?: boolean }).wholeFleet = own > 1 || foes > 0;
    for (const h of [game.hits, game.replay]) h.stop();
    this.held.park();
    this.held.clock.go();
    game.leave(false);
    prime(game.picture.renderer, game.picture.quality, canSnow(climate));
    const kept = was?.id === id && !o.anew ? was : null;
    const map = kept ?? await game.launch.loadMap(id as MapId, era), built = this.held.clock.wall();
    const s = new SoloSession({ map, era, weather, callsign: 'Commander', own, foes, difficulty, seed: SEED, sleds: !!o.sleds });
    if (o.countries) this.sides(s, o.countries, veh);
    const update = s.update.bind(s), drain = s.drainEvents.bind(s);
    s.update = (dt) => { const t = this.held.clock.wall(); this.bots.crews(); update(this.held.clock.held ? TICK : dt); this.held.simMs += this.held.clock.wall() - t; };
    s.drainEvents = () => { const l = drain(); for (const e of l) this.held.log.push({ at: s.world.time, e }); if (this.held.log.length > 2 * LOG) this.held.told = Math.max(0, this.held.told - this.held.log.splice(0, LOG).length); return l; };
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    try { await game.launch.begin(s); } finally { delete (document as { hidden?: boolean }).hidden; }
    this.held.stop();
    Object.assign(game.battle.stage!.sky, { time: 0, age: -1e9, bgTick: 0, bgDt: 0 });
    this.held.dice = new Rng(SEED);
    return { map: id, ...(o.seed !== undefined && { note: `seed=${o.seed} is ignored: every map has one fixed version` }), props: map.props.length, mapS: kept ? 'kept' : n1((built - t0) / 1000), loadS: n1((this.held.clock.wall() - t0) / 1000), ...(veh && { me: this.units.veh(veh, o) }) };
  }
  async join(o: { name: string; lobby: string | null; map: string; era: Era; bots: BotFill; veh: string | null; side: Team }): Promise<string> {
    const { game } = this.held, id = (o.veh ?? (o.era === 'ww2' ? 'tiger1' : 'leopard2a7')) as VehicleId;
    if (!isMapId(o.map)) throw new Error(`no map "${o.map}"`);
    getDef(id);
    game.picture.quality = QUALITY.low;
    (window as { wholeFleet?: boolean }).wholeFleet = true;
    store.set({ callsign: o.name });
    this.held.online();
    game.goOnline();
    await game.lobby.whenOnline();
    if (o.lobby) await game.joinLobby(o.lobby, o.side); else await game.createLobby({ name: 'Debug', era: o.era, max: 20, map: o.map, private: false, bots: o.bots });
    const s = need(game.session, String(store.get().toast ?? 'the server let nobody in')), t0 = this.held.clock.wall(), mine = () => { const p = s.world.players.get(s.localPlayerId); return p && mayField(s.world, p.team, getDef(id)) ? id : s.world.era === 'ww2' ? 't34_85' : 't90m'; };
    let err: string | null = null;
    while (!game.vehicle) {
      if (store.get().screen === 'deploy') err = game.spawn(mine(), { point: startsForward(getDef(id)) ? 0 : 'air', look: { foliage: 0, decal: null, paint: null } });
      if (this.held.clock.wall() - t0 > 15_000) throw new Error(`no vehicle on the server: ${err ?? store.get().screen}`);
      await new Promise((r) => { setTimeout(r, 300); });
    }
    return s.world.players.get(s.localPlayerId)!.name;
  }
  private sides(s: SoloSession, own: string, veh: VehicleId | undefined) {
    const { world: w } = s, { team } = w.players.get(s.localPlayerId)!, pair = BLOCS[w.era], other = team === 'blue' ? 'red' : 'blue';
    if (own !== '1' && !pair.includes(own as Bloc)) throw new Error(`countries of ${w.era}: ${pair.join(' ')}`);
    w.blocs = blocsFor(w.era, own === pair[1] ? other : team);
    if (own === '1' && veh && !mayField(w, team, getDef(veh))) w.blocs = blocsFor(w.era, other);
  }
  private weather(text: string): object {
    const w = this.held.solo.world, st = need(this.held.game.battle.stage, 'no battle');
    w.weatherPlan = { ...sky(text, this.held.map.climate, SEED), start: w.weatherPlan.start };
    this.held.solo.sim.world.weather.age = -1;
    st.sky['age'] = -1e9;
    return { name: w.weatherPlan.name, hours: w.weatherPlan.hours };
  }
  private near(args: string[], o: Opts): object {
    const r = num(o.r, 150), at = o.at ? this.places.spot(o.at) : this.held.me?.pos ?? this.held.game.camera.position, gone = this.held.solo.world.destroyed, count: Record<string, number> = {}, [kind] = args;
    const list = this.held.map.queryProps(at.x, at.z, r, []).filter((p) => !gone.has(p.id)).map((p) => ({ p, d: Math.hypot(p.x - at.x, p.z - at.z) })).sort((a, b) => a.d - b.d);
    if (kind) return list.filter(({ p }) => p.kind === kind).slice(0, num(o.n, 12)).map(({ p, d }) => ({ id: p.id, at: xyz(p), deg: Math.round(p.yaw / DEG), half: p.half.map(n1), distM: n1(d) }));
    for (const { p } of list) count[p.kind] = (count[p.kind] ?? 0) + 1;
    return count;
  }

  readonly orders: Orders = {
    map: { opts: 'seed era countries veh at dist dir up kmh view point foliage decal paint weather bots foes level q anew sleds', run: ([id = ''], o) => this.load(id, o) },
    weather: { opts: '', run: ([text = 'fair@14']) => this.weather(text) },
    hour: { opts: '', run: ([h = '14']) => this.weather(`${this.held.solo.world.weather.kind}@${h}`) },
    near: { opts: 'r at n', run: (args, o) => this.near(args, o) },
  };
}
