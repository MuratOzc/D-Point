import * as THREE from 'three';
import type { AudioEngine } from '../../sound/index.ts';
import { inPieces, type Pieces } from '../../view/gpu/pieces.ts';
import type { GameSession } from '../../battle/session.ts';
import { FxSystem } from '../../view/fx/index.ts';
import { PropsView } from '../../view/env/props/index.ts';
import { SkyView } from '../../view/env/sky/index.ts';
import { TerrainView } from '../../view/env/terrain/index.ts';
import { fine } from '../../view/gpu/fine.ts';
import type { Quality } from '../../view/gpu/quality.ts';
import { caughtUp } from '../../view/gpu/send.ts';
import { PostFX } from '../../view/post/index.ts';
import { hold, link, linkMore, sharedPictures, type Drawn } from '../../view/prepare/programs.ts';
import type { VehicleRig } from '../../view/vehicles/kit.ts';
import type { GameMap } from '../../world/map.ts';
import { canSnow } from '../../world/weather.ts';
import { Fleet } from './fleet.ts';

export interface Lens { readonly renderer: THREE.WebGLRenderer; readonly camera: THREE.PerspectiveCamera; readonly quality: Quality; }

const ahead = new THREE.Vector3();

interface Field { scene: THREE.Scene; sky: SkyView; terrain: TerrainView; props: PropsView; }
function* field(s: GameSession, { renderer, camera, quality: q }: Lens): Pieces<Field> {
  const map = s.map as GameMap, scene = new THREE.Scene(), made: { dispose(): void }[] = [], keep = <T extends { dispose(): void }>(x: T) => { made.unshift(x); return x; };
  let whole = false;
  fine.pixels = q.tier === 'medium' ? 0.7 : 0;
  try {
    const sky = keep(new SkyView(scene, renderer, camera, s.world, q, map));
    yield;
    const terrain = keep(new TerrainView(map, q));
    yield;
    const props = keep(yield* PropsView.pieces(map, q));
    yield;
    whole = true;
    return { scene, sky, terrain, props };
  } finally { if (!whole) for (const x of made) x.dispose(); }
}

export class Stage {
  static *pieces(s: GameSession, lens: Lens, audio: AudioEngine): Pieces<Stage> { return new Stage(s, lens, audio, yield* field(s, lens)); }
  readonly scene: THREE.Scene;
  readonly sky: SkyView;
  readonly terrain: TerrainView;
  readonly props: PropsView;
  readonly fx: FxSystem;
  post: PostFX;
  readonly fleet: Fleet;
  linked = false;
  private gone = false;
  private readonly lens: Lens;
  private made = 0;
  private readonly session: GameSession;

  private constructor(s: GameSession, lens: Lens, audio: AudioEngine, { scene, sky, terrain, props }: Field) {
    const { renderer, camera, quality: q } = lens, map = s.map as GameMap;
    this.lens = lens;
    this.session = s;
    this.scene = scene;
    this.sky = sky;
    this.terrain = terrain;
    this.props = props;
    this.fx = new FxSystem(map, q);
    scene.add(this.terrain.group, this.props.group, this.fx.group);
    this.post = new PostFX(renderer, scene, camera, q, this.sky.sunDir);
    this.fleet = new Fleet(scene, (o) => this.adopt(o));
    this.props.sync(s.world.destroyed, s.world.craters);
    this.props.onLanded = (at, surface, tonnes) => audio.collapse(at, surface, tonnes);
    if (this.terrain.ice) this.terrain.ice.onSound = (at, stage, power) => audio.ice(at, stage, power);
    for (const c of s.world.craters) this.terrain.applyCrater(c);
    for (const o of [this.terrain.group, this.props.group]) this.adopt(o);
    for (const m of this.terrain.turns) this.sky.setupMaterial(m);
  }

  get bakes(): THREE.Material[] { return this.terrain.bare; }
  get rigs(): Map<number, VehicleRig> { return this.fleet.rigs; }

  adopt(o: THREE.Object3D) {
    o.traverse((c) => {
      const m = (c as THREE.Mesh).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) this.sky.setupMaterial(x);
    });
  }

  async warm(progress: (f: number) => void, rehearse: () => void) {
    const { scene, fleet, lens } = this, { renderer, camera } = lens;
    await Promise.all([this.terrain.ready, this.props.ready]);
    if (this.gone) return;
    fleet.buildSpares(this.session.world);
    for (const r of fleet.spares) {
      r.root.position.copy(camera.position).addScaledVector(camera.getWorldDirection(ahead), 30);
      r.root.scale.setScalar(1e-4);
      scene.add(r.root);
    }
    const drawn: Drawn = { scene, bare: [...this.post.passes, this.sky, this.fx.nested, ...this.bakes] };
    const live = () => !this.gone;
    await Promise.all([link(renderer, drawn, progress), inPieces(this.uploads(), live)]);
    // Drawing into the packed pictures needs a linked program.
    if (!this.gone) await inPieces(this.terrain.pictures(renderer), live);
    if (!this.gone) await inPieces(this.props.uploads(renderer), live);
    if (!this.gone) await caughtUp(renderer);
    if (this.gone) return;
    this.linked = true;
    this.fx.rehearse();
    rehearse();
    await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 600); });
    if (this.gone) return;
    hold(renderer, drawn, lens.quality, canSnow(this.session.map.climate));
    for (const r of fleet.spares) scene.remove(r.root);
  }

  async finish(q: Quality) {
    const { renderer, camera } = this.lens, mine = ++this.made, live = () => !this.gone && mine === this.made, next = new PostFX(renderer, this.scene, camera, q, this.sky.sunDir, this.post);
    await linkMore(renderer, this.scene, next.passes, live);
    if (!live()) { const { toneMapping, autoClear } = renderer; next.dispose(); Object.assign(renderer, { toneMapping, autoClear }); return; }
    next.follow(this.post);
    this.post = next;
  }
  private *uploads(): Pieces<void> {
    const { renderer } = this.lens;
    yield* this.terrain.uploads(renderer);
    yield* sharedPictures(renderer);
  }

  dispose() {
    this.gone = true;
    this.fleet.dispose();
    for (const d of [this.fx, this.props, this.terrain, this.sky, this.post]) d.dispose();
  }
}
