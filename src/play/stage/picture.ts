import * as THREE from 'three';
import { fullRatio, handheld } from '../../core/handheld.ts';
import { followTargets } from '../../view/gpu/depth.ts';
import { settle } from '../../view/gpu/lent.ts';
import { lookAt } from '../../view/gpu/look.ts';
import { Pace } from '../../view/gpu/pace.ts';
import { phone } from '../../view/gpu/phone.ts';
import { Adviser } from '../../view/gpu/probe.ts';
import { isLarge, presetFor, qualityOf, type Graphics, type Quality } from '../../view/gpu/quality.ts';
import { askPacking } from '../../view/gpu/squeeze.ts';
import type { PostFX } from '../../view/post/index.ts';
import { Queue } from '../../view/prepare/queue.ts';
import type { Battle } from '../session/battle.ts';
import { store } from '../store.ts';

const QUEUE_MS = 500;

export class Picture {
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.25, 30000);
  readonly renderer: THREE.WebGLRenderer;
  pace: Pace;
  readonly queue: Queue;
  readonly adviser: Adviser;
  quality: Quality;
  built: Graphics;
  private readonly battle: Battle;
  private sized: { key: string; post: PostFX | undefined } = { key: '', post: undefined };
  private last = 0;
  private due = 0;
  private frames = 0;
  private fpsAt = 0;
  private fps = 0;

  constructor(canvas: HTMLCanvasElement, battle: Battle) {
    this.battle = battle;
    const { settings } = store.get();
    if (settings.graphics.preset === 'auto' && handheld()) store.set({ settings: { ...settings, graphics: { ...presetFor('phone', false, settings.graphics), preset: 'auto' } } });
    this.built = store.get().settings.graphics;
    this.quality = qualityOf(this.built);
    phone.on = this.quality.phone;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false, reverseDepthBuffer: true });
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.greet();
    this.pace = new Pace(this.renderer);
    this.adviser = new Adviser(this.renderer);
    this.queue = new Queue(this.renderer.getContext() as WebGL2RenderingContext);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    lookAt(this.renderer);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  }

  private greet() {
    const { renderer } = this;
    followTargets(renderer);
    askPacking(renderer);
    const corner = renderer.getContext().getExtension('WEBGL_provoking_vertex') as { FIRST_VERTEX_CONVENTION_WEBGL: number; provokingVertexWEBGL(mode: number): void } | null;
    corner?.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
  }
  /** After the browser has given a lost context back. */
  renew() {
    const { off } = this.pace;
    this.greet();
    this.pace = new Pace(this.renderer);
    this.pace.off = off;
  }
  get lost(): boolean { return this.renderer.getContext().isContextLost(); }
  get wanted(): Quality { return this.battle.autoplay ? this.quality : qualityOf(store.get().settings.graphics); }
  get stale(): boolean { return this.wanted !== this.quality; }
  adopt() {
    if (this.battle.autoplay) return;
    this.built = store.get().settings.graphics;
    this.quality = this.wanted;
    phone.on = this.quality.phone;
  }
  finish() {
    const { stage } = this.battle, { aa, ao, up } = store.get().settings.graphics, built = { ...this.built, aa, ao, up }, q = qualityOf(built);
    if (!stage?.linked || !this.stale || q !== this.wanted) return;
    this.built = built;
    this.quality = q;
    stage.finish(q).catch((e: unknown) => { console.warn('the picture keeps its old finish', e); });
  }
  get large(): boolean { const ratio = fullRatio(); return isLarge(innerWidth * innerHeight * ratio * ratio, ratio); }
  get size(): { drawn: [number, number]; window: [number, number]; fps: number } {
    const { x, y } = this.renderer.getDrawingBufferSize(new THREE.Vector2()), ratio = fullRatio();
    return { drawn: [x, y], window: [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)], fps: this.fps };
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    if (!w || !h) return;
    const { graphics } = store.get().settings, sharp = fullRatio(), share = this.battle.autoplay ? this.quality.pixelRatio : graphics.scale, full = sharp * (handheld() ? Math.min(1, share) : share), post = this.battle.stage?.post, gathers = post?.gathers ?? false;
    this.pace.up = graphics.up;
    if (post) this.pace.gathers = gathers;
    const ratio = full * this.pace.scale, across = Math.floor(w * (gathers ? full : ratio)), down = Math.floor(h * (gathers ? full : ratio)), key = `${w}x${h}@${ratio}>${across}x${down}`;
    this.pace.lines = h * full;
    if (post) post.tune = graphics;
    const same = key === this.sized.key;
    if (same && post === this.sized.post) return;
    this.sized = { key, post };
    if (!same) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
      if (gathers) this.spread(across, down, ratio);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    post?.setSize(w, h, across, down);
  }
  /** Everything is drawn at the ratio of the renderer, only the last step fills this larger canvas. */
  private spread(across: number, down: number, ratio: number) {
    Object.assign(this.renderer.domElement, { width: across, height: down });
    this.renderer.setViewport(0, 0, across / ratio, down / ratio);
  }
  refit() { if (!this.battle.stage && !store.get().changing) this.resize(); }

  secondsSinceLast(now: number): number | null {
    // While something covers the whole canvas the card may never report a frame as finished.
    if (this.queue.full && now - this.last < QUEUE_MS) return null;
    const { cap } = store.get().settings.graphics;
    if (cap && !this.battle.autoplay) {
      if (now < this.due - 1.5) return null;
      this.due = Math.max(this.due + 1000 / cap, now);
    }
    const passed = (now - this.last) / 1000;
    this.last = now;
    if (++this.frames && now - this.fpsAt > 500) {
      this.fps = Math.round((this.frames * 1000) / (now - this.fpsAt));
      if (store.get().settings.showFps) store.set({ fps: this.fps });
      this.frames = 0;
      this.fpsAt = now;
      settle(this.renderer);
    }
    return passed;
  }
}
