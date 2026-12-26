import * as THREE from 'three';
import type { AudioEngine } from '../../sound/index.ts';
import type { GameSession } from '../../battle/session.ts';
import { FxSystem } from '../../view/fx/index.ts';
import { PropsView } from '../../view/env/props/index.ts';
import { SkyView } from '../../view/env/sky/index.ts';
import { TerrainView } from '../../view/env/terrain/index.ts';
import type { Quality } from '../../view/gpu/quality.ts';
import { PostFX } from '../../view/post/index.ts';
import { hold, link, type Drawn } from '../../view/prepare/programs.ts';
import type { VehicleRig } from '../../view/vehicles/kit.ts';
import type { GameMap } from '../../world/map.ts';
import { canSnow } from '../../world/weather.ts';
import { Fleet } from './fleet.ts';

export interface Lens { readonly renderer: THREE.WebGLRenderer; readonly camera: THREE.PerspectiveCamera; readonly quality: Quality; }

const ahead = new THREE.Vector3();

export class Stage {
  readonly scene = new THREE.Scene();
  readonly sky: SkyView;
  readonly terrain: TerrainView;
  readonly props: PropsView;
  readonly fx: FxSystem;
  readonly post: PostFX;
  readonly fleet: Fleet;
  linked = false;
  private gone = false;
  private readonly lens: Lens;
  private readonly session: GameSession;

  constructor(s: GameSession, lens: Lens, audio: AudioEngine) {
    const { scene } = this, { renderer, camera, quality: q } = lens, map = s.map as GameMap;
    this.lens = lens;
    this.session = s;
    this.sky = new SkyView(scene, renderer, camera, s.world, q, map);
    this.terrain = new TerrainView(map, q);
    this.props = new PropsView(map, q);
    this.fx = new FxSystem(map, q);
    scene.add(this.terrain.group, this.props.group, this.fx.group);
    this.post = new PostFX(renderer, scene, camera, q, this.sky.sunDir);
    this.fleet = new Fleet(scene, (o) => this.adopt(o));
    this.props.sync(s.world.destroyed, s.world.craters);
    this.props.onLanded = (at, surface, tonnes) => audio.collapse(at, surface, tonnes);
    if (this.terrain.ice) this.terrain.ice.onSound = (at, stage, power) => audio.ice(at, stage, power);
    for (const c of s.world.craters) this.terrain.applyCrater(c);
    for (const o of [this.terrain.group, this.props.group]) this.adopt(o);
  }

  get bakes(): THREE.Material[] { const { bakeMat } = this.terrain; return bakeMat ? [bakeMat] : []; }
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
    await link(renderer, drawn, progress);
    if (this.gone) return;
    this.linked = true;
    this.fx.rehearse();
    rehearse();
    await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 600); });
    if (this.gone) return;
    hold(renderer, drawn, lens.quality, canSnow(this.session.map.climate));
    for (const r of fleet.spares) scene.remove(r.root);
  }

  dispose() {
    this.gone = true;
    this.fleet.dispose();
    for (const d of [this.fx, this.props, this.terrain, this.sky, this.post]) d.dispose();
  }
}
