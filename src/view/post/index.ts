import { EffectComposer, RenderPass, SMAAPreset } from 'postprocessing';
import * as THREE from 'three';
import { setGathered } from '../env/air.ts';
import { lensOf, picture, reversed } from '../gpu/depth.ts';
import type { SkyView } from '../env/sky/index.ts';
import { blankLook } from '../env/sky/look.ts';
import { look } from '../gpu/look.ts';
import { mirror } from '../gpu/mirror.ts';
import { FinishPass, GradePass } from './grade.ts';
import { mainView } from '../fx/common.ts';
import { SmoothPass, tenBits } from './smooth.ts';
import { TemporalPass } from './temporal.ts';
import { Underlay } from './underlay.ts';
import { preset, type Quality, type Tune } from '../gpu/quality.ts';

export interface PostParams {
  thermal: 0 | 1 | 2 | 3;
  scope: number;
  g: number;
  hurt: number;
  flash: number;
  speed: number;
  glass: number;
  cabin?: boolean;
}
const SMAA = { low: SMAAPreset.LOW, medium: SMAAPreset.MEDIUM, high: SMAAPreset.HIGH, ultra: SMAAPreset.ULTRA };
const _v = new THREE.Vector3();

export class PostFX {
  tune: Tune = preset('high');
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunDir: THREE.Vector3;
  private readonly composer: EffectComposer;
  private readonly main: RenderPass;
  private readonly grade: GradePass;
  private readonly finish = new FinishPass();
  private readonly under: Underlay | null = null;
  private readonly scene: THREE.Scene;
  private readonly depth: THREE.WebGLRenderTarget;
  private near = 0.25;
  private fitted = NaN;
  private readonly old: { tone: THREE.ToneMapping; auto: boolean };

  private readonly smooth: SmoothPass | null;
  private readonly gather: TemporalPass | null;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, q: Quality, sunDir: THREE.Vector3, before: PostFX | null = null) {
    this.renderer = renderer; this.camera = camera; this.sunDir = sunDir; this.scene = scene;
    const gathers = q.aa && q.levels.aa === 'medium' && !look('nosmooth');
    this.smooth = q.aa && !gathers && !look('nosmooth') ? new SmoothPass(SMAA[q.levels.aa]) : null;
    this.old = before?.old ?? { tone: renderer.toneMapping, auto: renderer.autoClear };
    renderer.toneMapping = THREE.NoToneMapping;
    const sky = scene.userData.sky as SkyView | undefined;
    const c = this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false });
    picture((c as unknown as { inputBuffer: THREE.WebGLRenderTarget }).inputBuffer);
    const main = this.main = new RenderPass(scene, camera);
    this.grade = new GradePass(sky?.look ?? blankLook(), q.tier === 'low' || q.tier === 'medium' ? 4 : 7);
    this.gather = gathers ? new TemporalPass(scene, camera, this.grade.state.lens) : null;
    c.addPass(main);
    c.addPass(this.grade);
    this.finish.from = this.smooth ?? this.gather;
    if (this.finish.from) c.addPass(this.finish.from);
    c.addPass(this.finish);
    const own = c as unknown as { depthRenderTarget: THREE.WebGLRenderTarget; outputBuffer: THREE.WebGLRenderTarget };
    this.depth = own.depthRenderTarget;
    this.depth.texture.format = THREE.RedFormat;
    Object.assign(own.outputBuffer, { depthTexture: null, depthBuffer: false });
    tenBits(own.outputBuffer.texture);
    const clouds = sky?.clouds.live ? sky.clouds : null;
    main.needsDepthBlit = !clouds && !q.ao;
    if (clouds || q.ao) {
      this.under = new Underlay(scene, this.depth, clouds, q, renderer.capabilities.reverseDepthBuffer);
      if (!before) scene.add(this.under.group);
    }
  }
  follow(before: PostFX) {
    before.dispose();
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;
    if (this.under) this.scene.add(this.under.group);
  }
  /** Whether a small picture becomes a large one here, so that its size may change unseen. */
  get gathers(): boolean { return this.gather !== null; }
  /** The size in the page, and the pixels of the screen it fills. */
  setSize(w: number, h: number, across = Math.floor(w * this.renderer.getPixelRatio()), down = Math.floor(h * this.renderer.getPixelRatio())) {
    this.composer.setSize(w, h, false);
    this.gather?.grow(across, down);
    if (this.gather) this.finish.setSize(across, down);
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.under?.setSize(s.x, s.y);
  }
  get passes(): unknown[] { return [this.composer, this.under]; }
  render(dt: number, p: PostParams) {
    const s = this.grade.state, cam = this.camera;
    this.fitNear(p.cabin ?? false);
    Object.assign(s, { scope: p.scope, g: p.g, hurt: Math.min(1, p.hurt), flash: p.flash, speed: p.speed, glass: p.glass, thermal: p.thermal });
    _v.copy(cam.position).addScaledVector(this.sunDir, 1e4).applyMatrix4(cam.matrixWorldInverse);
    const ahead = _v.z < 0;
    _v.applyMatrix4(cam.projectionMatrix);
    s.sun = ahead ? _v.multiplyScalar(0.5).addScalar(0.5) : null;
    const src = (this.composer as unknown as { inputBuffer: THREE.WebGLRenderTarget }).inputBuffer;
    lensOf(cam, reversed(this.renderer, src), s.lens);
    if (this.under) { this.under.target = src; this.under.thermal = p.thermal > 0; this.under.mirror.open(p.thermal === 0); }
    this.grade.tune = this.finish.tune = this.tune;
    this.main.needsDepthBlit = !this.under && (this.gathers || p.thermal > 0 || p.glass > 0.004 || this.tune.shafts);
    const skipFinish = !this.finish.from && this.tune.sharpen <= 0 && this.tune.grain <= 0;
    this.finish.enabled = !skipFinish;
    this.grade.renderToScreen = skipFinish;
    this.gather?.begin(p.thermal > 0);
    setGathered(this.gather?.bias ?? 0, this.gather?.place ?? 0);
    mirror.uMirrorTurn.value = this.gather?.place ?? 0;
    this.composer.render(dt);
    this.gather?.end();
    if (this.under) { this.under.target = mainView.depth = null; this.under.mirror.open(false); }
    this.renderer.setRenderTarget(null);
  }
  private fitNear(cabin: boolean) {
    const cam = this.camera, zoom = 0.6 / Math.tan((cam.fov * Math.PI) / 360);
    if (cam.near !== this.fitted) this.near = cam.near;
    this.setNear(zoom > 1.5 && !cabin ? Math.max(this.near, Math.min(6, 0.25 * zoom ** 1.6)) : this.near);
  }
  private setNear(v: number) {
    this.fitted = v;
    if (this.camera.near === v) return;
    this.camera.near = v;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    if (this.camera.near === this.fitted) this.setNear(this.near);
    this.under?.dispose();
    this.composer.dispose();
    this.renderer.toneMapping = this.old.tone;
    this.renderer.autoClear = this.old.auto;
    this.renderer.setRenderTarget(null);
  }
}
