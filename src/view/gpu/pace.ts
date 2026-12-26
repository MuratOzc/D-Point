import type * as THREE from 'three';
import { handheld } from '../../core/handheld.ts';

const STEPS = [1, 0.92, 0.84, 0.76, 0.69, 0.62, 0.55] as const;
const WINDOW_MS = 500;
const ENOUGH_FPS = 60, LEAST = 440, LEAST_ON_PHONE = 0.76;

interface Timer { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number; }

export class Pace {
  off = false;
  gpuMs = 0;
  strain = 0;
  private judged = 0;
  private fixed = false;
  lines = Infinity;
  private frameMs = 1000 / 60;
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: Timer | null;
  private at = 0;
  private live: WebGLQuery | null = null;
  private readonly waiting: WebGLQuery[] = [];
  private readonly seen: number[] = [];
  private busy = 0;
  private started = 0;
  private from = 0;
  private last = 0;
  private slow = 0;
  private easy = 0;
  private patience = 8;
  private grown = -1e9;
  private built = 0;
  private readonly r: THREE.WebGLRenderer;
  private readonly phone = handheld();

  constructor(r: THREE.WebGLRenderer) {
    this.r = r;
    this.gl = r.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
  }
  hold(floor: number, cap: number) {
    const goal = floor || ENOUGH_FPS;
    this.fixed = !floor;
    if (this.fixed) this.at = 0;
    this.frameMs = 1000 / (cap ? Math.min(goal, cap) : goal);
  }
  get scale(): number { return this.off ? 1 : STEPS[this.at]; }
  get worn(): boolean { return this.strain > 6 && (!this.fixed || this.strain > this.judged * 0.2); }
  reset() { this.at = this.slow = this.easy = this.strain = this.judged = this.from = this.last = 0; this.patience = 8; this.seen.length = 0; }
  begin() {
    this.started = performance.now();
    if (this.off || !this.ext || this.waiting.length > 3) return;
    this.live = this.gl.createQuery();
    if (this.live) this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.live);
  }
  end() {
    this.busy = performance.now() - this.started;
    if (!this.live) return;
    this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT);
    this.waiting.push(this.live);
    this.live = null;
  }
  tick(now: number) {
    if (this.off) return false;
    const gap = now - this.last, { gl } = this;
    this.last = now;
    if (this.ext) {
      const upset = gl.getParameter(this.ext.GPU_DISJOINT_EXT) as boolean;
      while (this.waiting.length && gl.getQueryParameter(this.waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = this.waiting.shift()!;
        if (!upset) this.seen.push((gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6);
        gl.deleteQuery(q);
      }
    } else if (gap < 250) this.seen.push(gap > this.frameMs * 1.11 && this.busy > gap * 0.7 ? this.frameMs * 0.75 : gap);
    if (gap > 250 || this.building()) { this.seen.length = 0; this.from = now; }
    if (now - this.from < WINDOW_MS || this.seen.length < 8) return false;
    const list = this.seen.sort((a, b) => a - b), ms = list[(list.length * 0.6) | 0];
    this.seen.length = 0;
    this.from = now;
    this.gpuMs = this.ext ? ms : 0;
    return this.judge(this.ext ? ms : ms > this.frameMs * 1.17 ? ms : ms < this.frameMs * 1.04 ? 0 : this.frameMs * 0.75, now);
  }
  /** Phones build shaders so slowly that the frames meanwhile say nothing about the picture's size. */
  private building() {
    if (!this.phone) return false;
    const n = this.r.info.programs?.length ?? 0, more = n > this.built;
    this.built = n;
    return more;
  }
  private get bottom(): number { return STEPS.reduce((a, s, i) => (s * this.lines >= LEAST && (!this.phone || s >= LEAST_ON_PHONE) ? i : a), 0); }
  get least(): number { return STEPS[this.bottom]; }
  private judge(ms: number, now: number) {
    const last = this.fixed ? 0 : this.bottom, here = STEPS[this.at], budget = this.frameMs * 0.75, over = this.frameMs * 0.852;
    this.judged += WINDOW_MS / 1000;
    if (ms > over) {
      this.easy = 0;
      this.slow++;
      if (this.at >= last) this.strain += WINDOW_MS / 1000;
      if (this.at >= last || (this.slow < 2 && (this.phone || ms < over * 1.8))) return false;
      const want = here * Math.sqrt(budget / ms);
      let to = this.at + 1;
      while (to < last && STEPS[to] > want) to++;
      if (now - this.grown < 15000) this.patience = Math.min(240, this.patience * 2);
      this.at = to;
      this.slow = 0;
      return true;
    }
    this.slow = 0;
    if (this.at === 0) return false;
    const up = STEPS[this.at - 1];
    this.easy = ms * (up / here) ** 2 < this.frameMs * 0.636 ? this.easy + 1 : 0;
    if (this.easy < this.patience * (this.ext ? 1 : 5)) return false;
    this.easy = 0;
    this.grown = now;
    this.at--;
    return true;
  }
}
