import type { AudioEngine } from '../../sound/index.ts';
import { renewed, settle } from '../../view/gpu/lent.ts';
import { breathe, inPieces } from '../../view/gpu/pieces.ts';
import type { Era, MapId, Team, VehicleId } from '../../core/types/ids.ts';
import type { WeatherPlan } from '../../core/types/weather.ts';
import { fielded, getDef, roster } from '../../content/index.ts';
import { DECALS } from '../../content/looks.ts';
import type { GameSession } from '../../battle/session.ts';
import { ROUND, sizeOf } from '../../battle/match/size.ts';
import { DrillSession } from '../../battle/drill.ts';
import { SoloSession } from '../../battle/solo.ts';
import { loadLook } from '../../view/env/maps/index.ts';
import { loadPropAssets } from '../../view/env/props/assets.ts';
import { PropsView } from '../../view/env/props/index.ts';
import { TerrainView } from '../../view/env/terrain/index.ts';
import { loadNoise, soilFor, soilsOf } from '../../view/env/terrain/textures.ts';
import { FxSystem } from '../../view/fx/index.ts';
import { presetFor, type Quality } from '../../view/gpu/quality.ts';
import { loadMen } from '../../view/men/stock.ts';
import { buildRoster, loadRoster } from '../../view/prepare/ahead.ts';
import { fetchNeeds } from '../../view/prepare/needs.ts';
import { early, prime, primeGround, priming, ready, sharedPictures } from '../../view/prepare/programs.ts';
import { prepareDrawings } from '../../view/scenes/hitcam.ts';
import type { Muster } from '../../view/scenes/muster.ts';
import { artTexture } from '../../view/vehicles/look/decal.ts';
import { loadLeaves } from '../../view/vehicles/look/leaves.ts';
import { loadSkin } from '../../view/vehicles/skin.ts';
import { loadModel } from '../../view/vehicles/index.ts';
import type { NetSession } from '../../net/client.ts';
import type { GameMap } from '../../world/map.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { smallField, type Battlefield } from '../../world/maps/small.ts';
import { canSnow, chosenWeather } from '../../world/weather.ts';
import type { Display } from '../hud/display.ts';
import { report } from '../guard.ts';
import type { HudOverlay } from '../hud/index.ts';
import type { Input } from '../input/Input.ts';
import type { Life } from '../life.ts';
import type { Picture } from '../stage/picture.ts';
import { Stage } from '../stage/stage.ts';
import type { Station } from '../station.ts';
import { lookOf, store } from '../store.ts';
import type { Battle } from './battle.ts';
import { Change, type Site } from './change.ts';
import { openMap } from './maps.ts';
import { Progress } from './progress.ts';

export interface LaunchParts { battle: Battle; picture: Picture; audio: AudioEngine; hud: HudOverlay; display: Display; station: Station; life: Life; muster: Muster; input: Input; }

const NAMES = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' } as const, PIECES = 6;

export class Launch {
  readonly change: Change;
  private fetched: Quality | null = null;
  private readonly progress = new Progress();
  private readonly parts: LaunchParts;
  private restaging = false;
  private turn = 0;
  private out = false;
  private worn: ReadonlyMap<number, number[]> = new Map();
  private entry: Promise<void> = Promise.resolve();
  private enter = () => {};
  /** The battle whose loading screen is up. */
  opening: GameSession | null = null;

  constructor(parts: LaunchParts) { this.parts = parts; this.change = new Change({ ...parts, site: this.site }); }

  readonly loadMap = async (id: MapId, era: Era, field?: Battlefield) => {
    if (this.parts.battle.session) this.leave(false);
    this.settle();
    void fetchNeeds(id, era, this.parts.picture.quality);
    this.progress.begin();
    store.set({ screen: 'loading', battlefield: id });
    this.loadRest(id, era).catch(() => {});
    void loadNoise();
    const map = await openMap(id, (label, f) => this.progress.map(label, f), field);
    Promise.all([PropsView.ahead(map, this.parts.picture.quality), TerrainView.load(map)]).catch(() => {});
    await loadRoster(era, mapInfo(id).climate);
    this.progress.set('map', 1);
    return map;
  };
  /** What a battle needs apart from its map. A second call shares the work of the first. */
  private loadRest(id: MapId, era: Era) {
    const { renderer, quality: q } = this.parts.picture;
    primeGround(renderer, q, id, canSnow(mapInfo(id).climate)).catch(() => {});
    loadLook(id).then((look) => soilFor(q, soilsOf(look))).catch(() => {});
    return Promise.all([loadLook(id), loadPropAssets(q), ready(renderer).then(() => FxSystem.load(renderer, q)), loadLeaves(), loadSkin(), loadMen(q.levels.textures === 'low'), buildRoster(era, q, mapInfo(id).climate, (f) => this.progress.set('vehicles', f)), renewed()]);
  }
  private loadField(map: GameMap) { return Promise.all([PropsView.load(map, this.parts.picture.quality), TerrainView.load(map)]); }
  /** The effects come last: sending their pictures while programs are linked would stop the page until the last one is done. */
  private async fetch(map: GameMap, q: Quality, linked: Promise<unknown> = Promise.resolve(), part: (f: number) => void = () => {}) {
    const work = [PropsView.load(map, q), TerrainView.load(map), linked.then(() => FxSystem.load(this.parts.picture.renderer, q))];
    let done = 0;
    await Promise.all(work.map((w) => w.then(() => part(++done / work.length))));
  }
  private async fetchMap(id: MapId, era: Era, { drilling = null, field }: { drilling?: VehicleId | null; field?: Battlefield } = {}): Promise<GameMap | null> {
    this.leave(false);
    store.set({ ballot: null, drilling });
    this.settle();
    const { picture } = this.parts, { turn } = this, snow = canSnow(mapInfo(id).climate);
    primeGround(picture.renderer, picture.quality, id, snow).catch(() => {});
    prime(picture.renderer, picture.quality, snow);
    let map: GameMap | null = null;
    try { map = await this.loadMap(id, era, field); } catch (e) { if (this.turn === turn) { this.leave(); store.set({ toast: e instanceof Error ? e.message : 'The map could not be loaded' }); } }
    return this.turn === turn ? map : null;
  }
  async startDrill(vehicle: VehicleId): Promise<void> {
    const def = getDef(vehicle), { loads, callsign } = store.get(), { mix, stores } = loads[vehicle] ?? {}, map = await this.fetchMap('desert', def.era, { drilling: vehicle });
    if (map) await this.start(new DrillSession({ map, vehicle, callsign: callsign || 'Commander', seed: Math.floor(Math.random() * 1e6), load: { look: lookOf(def), ...(mix && { ammo: mix }), ...(def.kind === 'air' && stores && { stores }) } }));
  }
  async startSolo(id: MapId = store.get().solo.map, weather?: WeatherPlan, side?: Team): Promise<void> {
    const { solo, callsign } = store.get(), seed = Math.floor(Math.random() * 1e6), map = await this.fetchMap(id, solo.sleds ? 'ww2' : solo.era, { field: smallField(id, solo.own, solo.foes) });
    if (!map) return;
    const { autoplay } = this.parts.battle, size = sizeOf(solo.own, solo.foes), s = new SoloSession({ map, era: solo.sleds ? 'ww2' : solo.era, weather: weather ?? chosenWeather(solo.weather, solo.daytime, map.climate, seed), callsign: callsign || 'Commander', own: solo.own, foes: solo.foes, difficulty: solo.difficulty, seed, sleds: solo.sleds, countries: solo.countries, choose: !autoplay, ...(size && ROUND[size] && { groundOnly: ROUND[size].groundOnly, durationS: ROUND[size].lastsS, sidesS: ROUND[size].musterS }) });
    if (side) s.chooseSide(side);
    if (!autoplay) {
      s.onBallot = (ballot) => store.set({ ballot });
      s.onNext = (next, team) => queueMicrotask(() => { if (this.parts.battle.session === s) void this.startSolo(next, undefined, team); });
    }
    await this.start(s);
  }
  private async start(s: GameSession) { try { await this.begin(s); } catch (e) { this.giveUp(e, 'The battle could not be loaded. Please start it again'); } }

  async begin(session: GameSession): Promise<void> {
    const turn = ++this.turn, live = () => this.turn === turn && !this.parts.picture.lost;
    this.opening = session;
    try { await this.open(session, live); } catch (e) { if (live()) throw e; } finally { if (live()) this.opening = null; }
  }
  private async open(session: GameSession, mine: () => boolean) {
    if (session !== this.parts.battle.session) this.worn = new Map();
    const { battle, picture, audio, hud, life, station } = this.parts, live = () => mine() && battle.session === session;
    await this.entry;
    if (!mine()) return;
    this.settle();
    if (battle.session && battle.session !== session) battle.session.dispose();
    battle.session = session;
    life.reset();
    station.view = 'orbit';
    hud.feeds.reset();
    audio.setMap(session.map, session.localPlayerId);
    await new Promise((r) => setTimeout(r));
    await Promise.all([loadLook(session.map.id), this.loadField(session.map as GameMap)]);
    if (!live() || !(await this.raise(session, live))) return;
    this.progress.set('graphics', 1);
    store.set({ lastDeath: null, filmed: false, escOpen: false, rehearsal: !battle.vehicle });
    for (let i = 0; i < 6 && !battle.vehicle && !document.hidden; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 600); });
    if (live()) { this.progress.end(); store.set({ screen: session.drill ? 'battle' : 'deploy', loading: null, eased: null, rehearsal: false }); if (session.mode === 'online') (session as NetSession).here(); }
    else store.set({ rehearsal: false });
  }
  private async raise(session: GameSession, live: () => boolean): Promise<boolean> {
    const { picture, hud } = this.parts, { renderer } = picture;
    this.dropStage();
    const rest = this.loadRest(session.map.id, session.world.era).then(() => inPieces(sharedPictures(renderer), live)).then(() => { settle(renderer); });
    rest.catch(() => {});
    const stage = await this.raiseStage(session, live);
    if (!stage) return false;
    stage.fleet.worn = this.worn;
    early(renderer, stage.scene, stage.bakes);
    if (!picture.quality.phone) for (const d of DECALS) artTexture(d.id);
    await rest;
    if (!live()) return false;
    await stage.warm((f) => this.progress.set('graphics', f * 0.8), () => hud.unroll(session));
    if (!live()) return false;
    prepareDrawings(roster(session.world.era).map((d) => fielded(d.id, session.map.climate)));
    return true;
  }
  private async raiseStage(s: GameSession, live: () => boolean): Promise<Stage | null> {
    const stage = await inPieces(Stage.pieces(s, this.parts.picture, this.parts.audio), live);
    if (stage) this.setStage(s, stage);
    return stage;
  }

  /** A battle that runs without a stage while `resume` builds a new one. */
  get stageless(): boolean { return this.parts.battle.session !== null && this.opening === null && !this.restaging; }
  /** The graphics card is gone: all building stops, and a new start waits for `free`. */
  halt() {
    this.turn++;
    if (!this.out) { this.out = true; this.entry = new Promise((r) => { this.enter = r; }); }
    this.change.shut();
    this.worn = this.parts.battle.stage?.fleet.wear ?? this.worn;
    this.dropStage();
  }
  free() {
    this.out = false;
    this.enter();
    if (!this.parts.battle.session && !this.opening) void this.change.open();
  }
  async resume(): Promise<void> {
    const { opening } = this, { session } = this.parts.battle;
    try {
      if (opening) await this.begin(opening); else if (session) await this.rebuild(session);
    } catch (e) { this.giveUp(e); }
  }
  private async rebuild(s: GameSession): Promise<void> {
    const { battle, picture } = this.parts, turn = ++this.turn, q = picture.quality, live = () => this.turn === turn && !picture.lost && battle.session === s;
    try {
      prime(picture.renderer, q, canSnow(s.map.climate));
      await Promise.all([loadLook(s.map.id), this.loadField(s.map as GameMap), this.loadRest(s.map.id, s.world.era), ...[...s.world.vehicles.values()].map((v) => loadModel(v.defId))]);
      if (!live() || !(await this.raise(s, live))) return;
    } catch (e) { if (live()) throw e; return; }
    await this.change.open();
  }
  private still() { if (this.out) this.change.shut(); else this.change.stop(); }
  private settle() {
    const { picture } = this.parts, { settings } = store.get(), { graphics } = settings, { tier } = picture.quality;
    this.still();
    if (picture.pace.worn && graphics.preset === 'auto' && !graphics.phone && tier !== 'low') {
      const less = picture.adviser.tooMuch(tier);
      picture.pace.reset();
      store.set({ eased: `Graphics set to ${NAMES[less]}, the last battle was slow`, settings: { ...settings, graphics: { ...presetFor(less, picture.large, graphics), preset: 'auto' } } });
    }
    picture.adopt();
  }

  async restage() {
    const { battle, input } = this.parts, s = battle.session;
    if (!s || this.restaging) return;
    this.restaging = true;
    this.progress.begin();
    this.progress.set('map', 1);
    store.set({ screen: 'loading', escOpen: false });
    input.grip.drop();
    await new Promise((r) => setTimeout(r, 50));
    try { if (battle.session === s) await this.begin(s); } catch (e) { if (battle.session === s) this.giveUp(e); else report(e); }
    this.restaging = false;
  }
  private giveUp(e: unknown, toast = 'The battle could not be drawn. Please start it again') {
    report(e);
    this.leave();
    store.set({ toast });
  }
  private readonly site: Site = {
    prepare: async (q, live, part) => {
      const { picture: { renderer }, battle } = this.parts, snow = battle.session ? canSnow(battle.session.map.climate) : false;
      let read = 0, linked = 0;
      const tell = () => part(0.5 * read + 0.5 * linked), programs = Promise.all([inPieces(priming(renderer, q, snow), live, 12), battle.session && primeGround(renderer, q, battle.session.map.id, snow)]).then(() => (live() ? ready(renderer, (f) => { linked = f; tell(); }) : undefined));
      await Promise.all([programs, battle.session && this.fetch(battle.session.map as GameMap, q, programs, (f) => { read = f; tell(); })]);
      this.fetched = q;
    },
    drop: () => { this.dropStage(); },
    build: async (live, part, seen) => {
      const { battle, picture, hud } = this.parts, { quality } = picture, s = battle.session!;
      if (this.fetched !== quality) await this.fetch(s.map as GameMap, quality);
      this.fetched = null;
      if (!live()) return;
      let made = 0;
      const stage = await this.raiseStage(s, () => { part(0.5 * Math.min(1, ++made / PIECES)); return live(); });
      if (!stage) return;
      await breathe();
      await stage.warm((f) => part(0.5 + 0.4 * f), () => { hud.unroll(s); seen(); });
      part(1);
      if (live() && picture.lost) throw new Error('the graphics card dropped the page');
    },
    leave: () => { this.leave(); },
  };
  leave(toMenu = true) {
    const { battle, input, audio, display } = this.parts, screen = store.get().drilling ? 'hangar' : 'menu';
    this.turn++;
    this.opening = null;
    input.grip.drop();
    battle.session?.dispose();
    battle.session = null;
    store.set({ dusk: false, drilling: null });
    audio.setMap(null);
    this.still();
    this.dropStage();
    display.clear();
    this.progress.end();
    if (toMenu) store.set({ screen, escOpen: false, loading: null, eased: null });
  }

  private setStage(s: GameSession, st: Stage) {
    const { battle, picture, muster } = this.parts;
    this.dropStage();
    battle.stage = st;
    muster.attach({ scene: st.scene, map: s.map, sun: st.sky.sunDir, destroyed: s.world.destroyed, adopt: (o) => st.adopt(o) });
    picture.resize();
  }
  private dropStage() {
    const { battle, life, muster } = this.parts;
    if (!battle.stage) return;
    life.film.stop();
    muster.detach();
    battle.stage.dispose();
    battle.stage = null;
  }
}
