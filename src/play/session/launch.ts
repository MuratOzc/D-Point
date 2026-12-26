import type { AudioEngine } from '../../sound/index.ts';
import { settle } from '../../view/gpu/lent.ts';
import { atOnce, inPieces } from '../../view/gpu/pieces.ts';
import type { Era, MapId } from '../../core/types/ids.ts';
import type { WeatherPlan } from '../../core/types/weather.ts';
import { fielded, roster } from '../../content/index.ts';
import { DECALS } from '../../content/looks.ts';
import type { GameSession } from '../../battle/session.ts';
import { SoloSession } from '../../battle/solo.ts';
import { loadLook } from '../../view/env/maps/index.ts';
import { loadPropAssets } from '../../view/env/props/assets.ts';
import { PropsView } from '../../view/env/props/index.ts';
import { TerrainView } from '../../view/env/terrain/index.ts';
import { loadNoise } from '../../view/env/terrain/textures.ts';
import { FxSystem } from '../../view/fx/index.ts';
import { lower } from '../../view/gpu/pace.ts';
import { preset, qualityOf, type Graphics } from '../../view/gpu/quality.ts';
import { loadMen } from '../../view/men/stock.ts';
import { buildRoster, loadRoster } from '../../view/prepare/ahead.ts';
import { fetchNeeds } from '../../view/prepare/needs.ts';
import { early, prime, ready, sharedPictures } from '../../view/prepare/programs.ts';
import { prepareDrawings } from '../../view/scenes/hitcam.ts';
import type { Muster } from '../../view/scenes/muster.ts';
import { artTexture } from '../../view/vehicles/look/decal.ts';
import { loadLeaves } from '../../view/vehicles/look/leaves.ts';
import { loadSkin } from '../../view/vehicles/skin.ts';
import type { GameMap } from '../../world/map.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { canSnow, chosenWeather } from '../../world/weather.ts';
import type { Display } from '../hud/display.ts';
import { report } from '../guard.ts';
import type { HudOverlay } from '../hud/index.ts';
import type { Input } from '../input/Input.ts';
import type { Life } from '../life.ts';
import type { Picture } from '../stage/picture.ts';
import { Stage } from '../stage/stage.ts';
import type { Station } from '../station.ts';
import { store } from '../store.ts';
import type { Battle } from './battle.ts';
import { openMap } from './maps.ts';
import { Progress } from './progress.ts';

export interface LaunchParts { battle: Battle; picture: Picture; audio: AudioEngine; hud: HudOverlay; display: Display; station: Station; life: Life; muster: Muster; input: Input; }

export class Launch {
  private readonly progress = new Progress();
  private readonly parts: LaunchParts;
  private restaging = false;

  constructor(parts: LaunchParts) { this.parts = parts; }

  readonly loadMap = async (id: MapId, era: Era) => {
    if (this.parts.battle.session) this.leave(false);
    void fetchNeeds(id, era, this.parts.picture.quality);
    this.progress.begin();
    store.set({ screen: 'loading', battlefield: id });
    this.loadRest(id, era).catch(() => {});
    void loadNoise();
    const map = await openMap(id, (label, f) => this.progress.map(label, f));
    Promise.all([PropsView.ahead(map, this.parts.picture.quality), TerrainView.load(map)]).catch(() => {});
    await loadRoster(era, mapInfo(id).climate);
    this.progress.set('map', 1);
    return map;
  };
  /** What a battle needs apart from its map. A second call shares the work of the first. */
  private loadRest(id: MapId, era: Era) {
    const { renderer, quality: q } = this.parts.picture;
    return Promise.all([loadLook(id), loadPropAssets(q), ready(renderer).then(() => FxSystem.load(renderer, q)), loadLeaves(), loadSkin(), loadMen(q.levels.textures === 'low'), buildRoster(era, q, mapInfo(id).climate, (f) => this.progress.set('vehicles', f))]);
  }
  private loadField(map: GameMap) { return Promise.all([PropsView.load(map, this.parts.picture.quality), TerrainView.load(map)]); }
  async startSolo(id: MapId = store.get().solo.map, weather?: WeatherPlan): Promise<void> {
    this.leave(false);
    const { picture } = this.parts, { solo, callsign } = store.get();
    prime(picture.renderer, picture.quality, canSnow(mapInfo(id).climate));
    const seed = Math.floor(Math.random() * 1e6);
    let map: GameMap;
    try { map = await this.loadMap(id, solo.sleds ? 'ww2' : solo.era); } catch (e) { this.leave(); store.set({ toast: e instanceof Error ? e.message : 'The map could not be loaded' }); return; }
    await this.begin(new SoloSession({ map, era: solo.sleds ? 'ww2' : solo.era, weather: weather ?? chosenWeather(solo.weather, solo.daytime, map.climate, seed), callsign: callsign || 'Commander', own: solo.own, foes: solo.foes, difficulty: solo.difficulty, seed, sleds: solo.sleds, countries: solo.countries }));
  }

  async begin(session: GameSession): Promise<void> {
    const { battle, picture, audio, hud, life, station } = this.parts, { renderer } = picture;
    this.easeOff();
    if (battle.session && battle.session !== session) battle.session.dispose();
    battle.session = session;
    audio.setMap(session.map, session.localPlayerId);
    await new Promise((r) => setTimeout(r));
    await Promise.all([loadLook(session.map.id), this.loadField(session.map as GameMap)]);
    this.dropStage();
    const rest = this.loadRest(session.map.id, session.world.era).then(() => inPieces(sharedPictures(renderer), () => battle.session === session)).then(() => { settle(renderer); });
    rest.catch(() => {});
    const stage = await inPieces(Stage.pieces(session, picture, audio), () => battle.session === session);
    if (!stage) return;
    this.setStage(session, stage);
    early(renderer, battle.stage!.scene, battle.stage!.bakes);
    if (!picture.quality.phone) for (const d of DECALS) artTexture(d.id);
    await rest;
    await this.warm();
    this.progress.set('graphics', 1);
    prepareDrawings(roster(session.world.era).map((d) => fielded(d.id, session.map.climate)));
    if (battle.session !== session) return;
    life.reset();
    hud.feeds.reset();
    station.view = 'orbit';
    store.set({ lastDeath: null, filmed: false, escOpen: false, rehearsal: !battle.vehicle });
    for (let i = 0; i < 6 && !battle.vehicle && !document.hidden; i++) await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 600); });
    if (battle.session === session) { this.progress.end(); store.set({ screen: 'deploy', loading: null, rehearsal: false }); }
    else store.set({ rehearsal: false });
  }
  private easeOff() {
    const { picture } = this.parts, { settings } = store.get(), { graphics } = settings;
    if (picture.pace.strain <= 6 || graphics.preset !== 'auto' || graphics.phone) return;
    const less: Graphics = { ...preset(lower(picture.quality.tier), picture.large), preset: 'auto', brightness: graphics.brightness, cap: graphics.cap };
    picture.quality = qualityOf(less);
    picture.pace.reset();
    store.set({ settings: { ...settings, graphics: less } });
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
  private giveUp(e: unknown) {
    report(e);
    this.leave();
    store.set({ toast: 'The battle could not be drawn. Please start it again' });
  }
  async restyle(s: GameSession) {
    try { await this.redraw(s); } catch (e) { if (this.parts.battle.session === s && !this.parts.battle.stage) this.giveUp(e); else report(e); }
  }
  private async redraw(s: GameSession) {
    const { battle, picture } = this.parts, { renderer, quality: q } = picture;
    prime(renderer, q, canSnow(s.map.climate));
    await Promise.all([ready(renderer), this.loadField(s.map as GameMap), FxSystem.load(renderer, q)]);
    if (battle.session !== s || picture.quality !== q) return;
    this.dropStage();
    this.setStage(s, atOnce(Stage.pieces(s, picture, this.parts.audio)));
    await this.warm();
  }
  leave(toMenu = true) {
    const { battle, input, audio, display } = this.parts;
    input.grip.drop();
    battle.session?.dispose();
    battle.session = null;
    store.set({ dusk: false });
    audio.setMap(null);
    this.dropStage();
    display.clear();
    this.progress.end();
    if (toMenu) store.set({ screen: 'menu', escOpen: false, loading: null });
  }

  private setStage(s: GameSession, st: Stage) {
    const { battle, picture, muster } = this.parts;
    this.dropStage();
    battle.stage = st;
    muster.attach({ scene: st.scene, map: s.map, sun: st.sky.sunDir, destroyed: s.world.destroyed, adopt: (o) => st.adopt(o) });
    picture.resize();
  }
  private async warm() {
    const { battle, hud } = this.parts;
    await battle.stage?.warm((f) => this.progress.set('graphics', f * 0.8), () => hud.unroll(battle.session!));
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
