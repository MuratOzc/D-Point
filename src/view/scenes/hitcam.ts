import * as THREE from 'three';
import { DEG, clamp, lerp, smooth } from '../../core/math.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import { roster } from '../../content/index.ts';
import { DRAFT_DEFAULTS, Drafting, inkMaterial, MAX_PARTS, type DraftOptions } from '../xray/drafting.ts';
import { gpu, present, reserve, whenIdle } from '../xray/gpu.ts';
import { drawBig, drawFilm, drawInset, placeCallouts, rehearseFilm, rehearseInset, strongest, type Callout, type Pen, type Project, type Rect } from '../xray/labels.ts';
import { Overlay } from '../xray/overlay.ts';
import { projectile } from '../xray/rounds.ts';
import { Sketch } from '../xray/shapes.ts';
import { roundAt, tell, type Story } from '../xray/story.ts';
import { subject, type Subject } from '../xray/subject.ts';
import { MAX_BURST, OUT_S, endOf, queueUp, standsTill, turnOf, type Listener } from '../xray/turn.ts';

const FOV = 26;
const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _q = new THREE.Quaternion(), FORWARD = new THREE.Vector3(0, 0, 1);

const uploaded = new Set<VehicleId>();
let primer: Drafting | null = null;
const primerView = new THREE.PerspectiveCamera(FOV, 1, 0.5, 900);
function upload(id: VehicleId) {
  const s = subject(id), far = Math.max(...s.def.dims) * 4;
  primer ??= new Drafting();
  primer.setSize(16, 16);
  primerView.position.set(far, far * 0.4, far);
  primerView.lookAt(0, 0, 0);
  primer.render(s, primerView, DRAFT_DEFAULTS);
}

export function prepareDrawings(ids: readonly VehicleId[]): void {
  for (const id of ids) if (!uploaded.has(id)) {
    uploaded.add(id);
    whenIdle(() => { subject(id); });
    whenIdle(() => { upload(id); });
  }
}

export interface Picture { subject: Subject; round: THREE.Object3D; overlay: Overlay; camera: THREE.PerspectiveCamera; options: DraftOptions; t: number; alpha: number; w: number; h: number; px: number; fine: number; }
/** All that the views share: whatever a picture sets here must come with every picture, or it shows up in another view. */
export interface Board {
  paint(owner: object, p: Picture): void;
  copy(to: CanvasRenderingContext2D, w: number, h: number, dw: number, dh: number): void;
  release(owner: object): void;
}
let draft: Drafting | null = null;
const shared: Board = {
  paint(owner, { subject: s, round, overlay, camera, options: o, t, alpha, w, h, px, fine }) {
    const r = gpu();
    draft ??= new Drafting();
    reserve(owner, w, h);
    r.setRenderTarget(null);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.clear(true, false, false);
    r.setScissorTest(false);
    s.inner.add(round);
    draft.setSize(w, h, fine);
    overlay.update(t, alpha, camera, w * fine, h * fine, px * fine, { a: o.a, b: o.b, r: o.cut });
    draft.render(s, camera, o, null, overlay.scene);
    round.removeFromParent();
  },
  copy: present,
  release(owner) { draft?.setSize(4, 4); reserve(owner, 0, 0); },
};

export type Use = 'hit' | 'replay' | 'film';
const FINE = { hit: 2.5e6, replay: 6.5e6 };
const PACE = { hit: 'inset', replay: 'big', film: 'film' } as const;
let warm = false, era: string | null = null;

export class HitCam {
  readonly canvas: HTMLCanvasElement;
  private readonly use: Use;
  private readonly board: Board;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.2, 600);
  private readonly observer: ResizeObserver;
  private readonly overlay = new Overlay();
  private readonly big: boolean;
  private round: THREE.Group | null = null;
  private roundKey = '';
  private stories: Story[] = [];
  private subject: Subject | null = null;
  private calls: Callout[] = [];
  private callsFor = '';
  listener: Listener | null = null;
  private waiting: HitReport[] = [];
  private readonly told = new Set<Story>();
  private folded = 0;
  private worn: HitReport | null = null;
  private cutIn = false;
  private ease = 1;
  private readonly tip = new THREE.Vector3();
  private playing = false;
  private t = 0;
  private cssW = 0;
  private cssH = 0;
  private readonly focus = new THREE.Vector3();
  private extent = 0;
  private side = 1;
  private fade = 0;
  private pixels = 0;

  constructor(canvas: HTMLCanvasElement, use: Use, board: Board = shared) {
    this.canvas = canvas;
    this.use = use;
    this.board = board;
    this.big = use === 'replay';
    canvas.classList.add('xray', use);
    this.ctx = canvas.getContext('2d')!;
    this.observer = new ResizeObserver(() => { this.cssW = canvas.clientWidth; this.cssH = canvas.clientHeight; });
    this.observer.observe(canvas);
    if (!warm) { warm = true; whenIdle(() => { this.warmUp(); }); }
  }

  play(r: HitReport) {
    const turn = this.use === 'hit' && this.playing ? turnOf(this.stories, this.t, r) : 'take';
    if (turn === 'add') { this.append(r); return; }
    if (turn === 'wait') { this.waiting = queueUp(this.waiting, r); return; }
    this.begin(r);
    this.show();
  }
  load(r: HitReport, pixels: number) {
    this.pixels = pixels;
    this.fade = 0;
    this.begin(r);
    return this.stories[0];
  }
  show() { this.canvas.classList.add('on'); }
  follow(t: number, cam: THREE.PerspectiveCamera, fade: number) {
    const { camera } = this;
    if (!this.playing) return;
    this.t = t;
    this.fade = fade;
    camera.position.copy(cam.position);
    camera.quaternion.copy(cam.quaternion);
    camera.fov = cam.fov;
    camera.aspect = cam.aspect;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (this.cssW > 8 && this.cssH > 8) this.draw();
  }

  private begin(r: HitReport) {
    const s = subject(r.victimDef);
    this.subject = s;
    this.waiting = [];
    this.cutIn = this.playing;
    this.told.clear();
    this.folded = 0;
    this.worn = null;
    s.pose(r.turretYaw, r.gunPitch);
    this.stories = [tell(r, s, PACE[this.use])];
    this.t = 0;
    this.playing = true;
    this.callsFor = '';
    this.overlay.load(this.stories, s);
    this.frame(-1);
    this.chooseSide();
    this.loadRound(this.stories[0]!);
    this.listener?.begin(r);
    this.cssW = this.canvas.clientWidth;
    this.cssH = this.canvas.clientHeight;
    if (era !== s.def.era) {
      era = s.def.era;
      prepareDrawings(roster(s.def.era).map((d) => d.id));
    }
  }
  private append(r: HitReport): void {
    const s = this.subject!, last = this.stories[this.stories.length - 1], start = Math.max(this.t, Math.min(last.strike - 0.04, this.t + 0.6));
    s.pose(this.stories[0].report.turretYaw, this.stories[0].report.gunPitch);
    const next = tell(r, s, 'quick', start);
    this.stories.push(next);
    if (this.stories.length > MAX_BURST) {
      const best = strongest(this.stories), [old] = this.stories.splice(this.stories.findIndex((x, i) => i > 0 && x !== best), 1);
      this.tell(old);
      this.folded++;
      this.worn = old.report;
    }
    const end = this.finish();
    for (const x of this.stories) x.end = end;
    this.overlay.load(this.stories, s);
    this.loadRound(next);
  }
  private finish() { return this.use === 'hit' ? endOf(this.stories) : Math.max(...this.stories.map((s) => s.end)); }
  private tell(s: Story) { if (!this.told.has(s)) { this.told.add(s); this.listener?.tell(s.report); } }
  get shade(): number { return this.playing ? (this.cutIn ? 1 : smooth(0, 0.16, this.t)) * (1 - smooth(this.finish() - OUT_S, this.finish(), this.t)) : 0; }
  get box(): { x: number; low: number; wide: number } { return { x: this.canvas.offsetLeft, low: this.canvas.offsetTop + this.cssH, wide: this.cssW }; }

  update(dt: number) {
    if (!this.playing) return;
    this.t += dt;
    const end = this.finish();
    if (this.waiting.length && this.t >= standsTill(this.stories)) {
      const [first, ...rest] = this.waiting;
      this.begin(first);
      for (const r of rest) this.append(r);
    } else if (this.t >= end) {
      if (this.big) this.t -= end;
      else { this.stop(); return; }
    }
    for (const s of this.stories) if (this.t >= s.verdict) this.tell(s);
    this.frame(dt);
    if (this.use === 'hit') this.canvas.style.opacity = String(this.shade);
    if (this.cssW > 8 && this.cssH > 8) this.draw();
  }
  seek(t: number) {
    this.cssW = this.canvas.clientWidth;
    this.cssH = this.canvas.clientHeight;
    this.t = t;
    if (this.stories.length) { this.frame(-1); this.draw(); }
  }
  get length(): number { return this.stories.length ? this.finish() : 0; }
  private get annotated(): boolean { return this.big && this.cssW >= 700; }

  get on(): boolean { return this.playing; }
  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.stories = [];
    this.waiting = [];
    this.overlay.unload();
    this.canvas.classList.remove('on');
    if (this.use === 'hit') { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); return; }
    this.canvas.width = this.canvas.height = 0;
    this.board.release(this);
  }
  dispose() {
    this.stop();
    this.observer.disconnect();
    this.board.release(this);
  }

  private warmUp() {
    if (this.playing) return;
    const def = roster('ww2')[0], id = def.id, p = def.plates[0], r: HitReport = {
      id: 0, time: 0, shooterId: 0, shooterName: '', shooterDef: id, victimId: 0, victimName: '', victimDef: id, shell: '', shellType: 'APHE', distM: 0, impactMs: 0, turretYaw: 0, gunPitch: 0,
      dir: [0, 0, -1], entry: [0, 1, 2],
      plates: p ? [{ plateId: p.id, name: '', group: p.group, material: p.material, point: p.verts[0], thicknessMm: 1, angleDeg: 0, effectiveMm: 1, penMm: 2, result: 'pen' }] : [],
      parts: [], rays: [{ from: [0, 1, 2], to: [0, 1, 0], kind: 'core', hit: true }], outcome: 'kill', deathCause: 'ammo', crewHp: [], moduleHp: [],
    };
    this.begin(r);
    this.t = strongest(this.stories).verdict;
    this.render(420, 260, 1, 0.95);
    rehearseInset(this.stories[0]!, (c) => { this.board.copy(c, 420, 260, 420, 260); });
    rehearseFilm(this.stories[0], (c) => { this.board.copy(c, 420, 260, 256, 256); });
    this.stop();
    era = null;
  }

  private loadRound(s: Story) {
    const cal = (s.shell?.caliberMm ?? 75) / 1000, span = Math.max(...this.subject!.def.dims), d = Math.max(cal * (this.big ? 1.25 : 1.6), Math.min(span, 12) * (this.big ? 0.009 : 0.013)), key = `${s.report.shellType}|${d.toFixed(3)}`;
    if (key !== this.roundKey) {
      this.round?.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); });
      const sk = new Sketch(), g = new THREE.Group();
      sk.part = MAX_PARTS - 1;
      projectile(sk, s.report.shellType, d);
      const mesh = new THREE.Mesh(sk.merged()!, inkMaterial);
      mesh.frustumCulled = false;
      g.add(mesh);
      this.round = g;
      this.roundKey = key;
    }
  }
  private frame(dt: number) {
    const box = new THREE.Box3();
    for (const s of this.stories) box.expandByPoint(_p.copy(s.focus).subScalar(s.extent * 0.5)).expandByPoint(_p.copy(s.focus).addScalar(s.extent * 0.5));
    const one = this.stories.length === 1, k = dt < 0 ? 1 : 1 - Math.exp(-dt * 7);
    this.ease = k;
    this.focus.lerp(one ? this.stories[0].focus : box.getCenter(_p), k);
    this.extent = lerp(this.extent, one ? this.stories[0].extent : box.getSize(_p).length() * 0.42, k);
  }
  private chooseSide() {
    const s = this.stories[0], side = _p.copy(s.dir).setY(0).cross(UP);
    this.side = side.lengthSq() < 0.02 ? 1 : side.dot(s.key?.normal ?? _d.copy(s.focus).sub(s.entry)) >= -0.02 ? 1 : -1;
  }

  private aim(t: number, aspect: number) {
    const s = this.stories[0], last = this.stories[this.stories.length - 1], { def } = this.subject!, [dx, dy, dz] = def.dims, cam = this.camera, big = this.big;
    const flat = Math.hypot(s.dir.x, s.dir.z), base = flat > 0.2 ? Math.atan2(-s.dir.x, -s.dir.z) : 0.6;
    const half = Math.tan((FOV * DEG) / 2), plane = def.kind === 'air', wide = Math.min(Math.max(dy * 0.78, (Math.hypot(dx, dz) / 2 / Math.max(aspect, 1)) * (plane ? 0.7 : 0.98)), 9), full = wide / half;
    const tight = Math.min(full * (plane ? 0.62 : 1), Math.max(dy * 0.46, 0.75, this.extent * (s.report.outcome === 'splash' ? 1 : 1.25) + (big ? 0.75 : 0.55)) / half / clamp(aspect * 0.75, 0.6, 1));
    const best = strongest(this.stories), verdict = s.verdict, hold = big ? 1.2 : 0.35, lift = smooth(best.verdict - 0.25, best.verdict + hold, t);
    const into = smooth(s.start, s.strike + (big ? 0.5 : 0.1), t), out = smooth(verdict - 0.25, verdict + hold, t), finale = best.finale;
    const age = t - s.start, orbit = (big ? 7 * (age - (last.end - s.start) * 0.4) : 11 * (1.3 - 2 * Math.exp(-age / 1.6)) + 2.4 * age) * DEG;
    const off = lerp(lerp(big ? 34 : 44, 64, into), 58, out) * DEG;
    const az = base - this.side * off - this.side * orbit * 0.5, el = lerp(lerp(11, 19, into), 24, out) * DEG + (s.approach.y < -0.6 ? 6 * DEG : 0);
    const dist = lerp(lerp(full * 0.98, tight, into), Math.min(full, tight * 1.75) * (finale?.kind === 'ammo' ? 1 + 0.18 * (this.stories.length > 1 ? lift : 1) : 1), out);
    _t.set(0, dy * 0.48, 0).lerp(_d.copy(s.entry).lerp(this.focus, 0.4), 0.3 * (1 - into)).lerp(this.focus, into * lerp(0.92, 0.5, out));
    if (finale?.kind === 'ammo') _t.y += dy * 0.26 * lift;
    cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(_t);
    let shake = 0;
    for (const x of this.stories) if (t > x.strike) shake += Math.exp(-(t - x.strike) * 9) * 0.006;
    if (finale && t > finale.t) shake += Math.exp(-(t - finale.t) * 4) * (finale.kind === 'ammo' ? 0.02 : 0.006);
    _t.x += Math.sin(t * 71) * shake * dist; _t.y += Math.sin(t * 87 + 1) * shake * dist;
    cam.lookAt(_t);
    cam.near = Math.max(0.1, dist * 0.02);
    cam.far = dist + 80;
    if (this.annotated) cam.setViewOffset(1000, 1000, 0, -14, 1000, 1000); else cam.clearViewOffset();
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  private pieces(t: number) {
    const s = this.subject!, { def } = s, first = this.stories[0], calm = this.stories.some((x) => x.parts.length) ? smooth(first.strike, first.strike + 0.5, t) : 0, big = this.big;
    s.reset();
    const wear = (hp: number | undefined, max: number) => (hp === undefined ? 0 : hp <= 0 ? 1 : clamp(1 - hp / max, 0, 1) * 0.72);
    const touched = new Set(this.stories.flatMap((x) => x.parts.map((p) => p.slot)));
    const base = this.worn ?? first.report, wornAt = (slot: number) => (slot < def.crew.length ? wear(base.crewHp[slot], 1) : wear(base.moduleHp[slot - def.crew.length], def.modules[slot - def.crew.length].hp));
    const old = (i: number, hp: number | undefined, max: number) => { if (!touched.has(i)) { const v = wear(hp, max); s.setPart(i, v, 0, calm * 0.7, s.parts[i].w > 0 && v < 0.05); } };
    def.crew.forEach((_, i) => { old(i, base.crewHp[i], 1); });
    def.modules.forEach((m, i) => { if (def.crew.length + i < MAX_PARTS - 1) old(def.crew.length + i, base.moduleHp[i], m.hp); });
    const seen = new Set<number>();
    for (const x of this.stories) for (const p of x.parts) {
      if (p.slot >= MAX_PARTS - 1) continue;
      const age = t - p.t;
      if (age < 0) { if (!seen.has(p.slot)) s.setPart(p.slot, p.from, 0, 0, s.parts[p.slot].w > 0 && p.from < 0.05); } else s.setPart(p.slot, this.worn && x === first ? Math.max(p.to, wornAt(p.slot)) : p.to, Math.exp(-age * (big ? 3.4 : 7)), 0);
      seen.add(p.slot);
    }
    s.setPart(MAX_PARTS - 1, 0, 0, 0);
  }

  private render(w: number, h: number, px: number, line: number) {
    const s = this.subject!, t = this.t, first = this.stories[0], best = strongest(this.stories), live = [...this.stories].reverse().find((x) => t >= x.start) ?? first, { big } = this, film = this.use === 'film', { def } = s;
    const f = best.finale, toss = f?.kind === 'ammo' && def.kind === 'ground' && t > f.t && !def.turret.yawLimit ? this.toss((t - f.t) / (big ? 1.5 : film ? 1.4 : 0.8), def.dims[1]) : 0;
    this.pieces(t);
    s.pose(first.report.turretYaw, first.report.gunPitch, toss);
    if (!film) this.aim(t, w / h);
    const round = this.round!;
    round.visible = roundAt(live, t, _p, _d);
    if (round.visible) { round.position.copy(_p); round.quaternion.copy(_q.setFromUnitVectors(FORWARD, _d)); }
    round.updateMatrixWorld(true);

    const inside = ['pen', 'kill', 'splash'].includes(best.report.outcome), o: DraftOptions = { ...DRAFT_DEFAULTS };
    o.a = first.report.outcome === 'splash' ? _t.set(0, def.dims[1] * 0.5, def.dims[2] * 0.15).clone() : first.entry;
    o.b = inside ? (first.report.outcome === 'splash' ? new THREE.Vector3(0, def.dims[1] * 0.5, -def.dims[2] * 0.15) : live.pathEnd) : first.entry.clone().addScaledVector(first.dir, 0.7);
    if (this.stories.length > 1) o.b = this.tip.lerp(o.b, this.ease).clone(); else this.tip.copy(o.b);
    const reach = best.report.outcome === 'external' ? 0 : (clamp(def.dims[1] * 0.27, 0.5, 1.05) + Math.min(first.extent, 1.4) * 0.22) * (inside ? 1 : 0.62);
    o.cut = reach * smooth(first.strike - (big ? 0.7 : 0.28), first.strike + (big ? 0.5 : 0.12), t);
    o.line = line;
    o.blob = s.blob;
    o.cell = Math.max(...def.dims) > 16 ? 5 : 1;
    o.ground = def.kind === 'air' ? 0 : big ? 1 : 0.55;
    o.sheet = big ? 1 : 0;
    o.veil = big ? 0 : 0.55;
    o.shell = big ? 0.6 : 0.66;
    o.crease = big ? 0.7 : 0.42;
    const end = this.finish();
    o.reveal = big ? smooth(0, 1.5, t) * (1 - smooth(end - 0.45, end, t)) : 1;
    o.fade = 1;

    if (film) {
      o.sheet = 0.86;
      o.veil = 0;
      o.ground = 0;
      o.shell = 0.5;
      o.crease = 0.6;
      o.reveal = 1;
      o.fade = this.fade;
    }

    const alpha = big ? smooth(1.1, 1.7, t) * (1 - smooth(end - 0.6, end - 0.3, t)) : o.fade;
    this.board.paint(this, { subject: s, round, overlay: this.overlay, camera: this.camera, options: o, t, alpha, w, h, px, fine: this.use === 'film' ? 2 : clamp(Math.floor(Math.sqrt(FINE[this.use] / (w * h))), 1, 4) });
  }
  private toss(u: number, dy: number) {
    const top = (this.big ? 0.62 : 0.46) * dy;
    return top * clamp(1 - (1 - Math.min(u, 1)) ** 2.4, 0, 1) + Math.sin(u * 1.6) * 0.03 * dy;
  }

  private outline(project: Project): Rect {
    const [x, y, z] = this.subject!.def.dims, all = [-0.5, 0.5].flatMap((a) => [0, 1].flatMap((b) => [-0.5, 0.5].map((c) => project(_t.set(a * x, b * y, c * z))))), xs = all.map((q) => q.x), ys = all.map((q) => q.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  private barrel(project: Project) {
    const { def, frames } = this.subject!, end = def.kind === 'ground' ? def.weapons[0]?.muzzles[0] : undefined;
    return end ? [project(_t.set(0, 0, 0).applyMatrix4(frames.gun.matrixWorld)), project(_t.set(...end).applyMatrix4(frames.gun.matrixWorld))] : [];
  }
  private draw() {
    const { canvas, ctx, cssW: w, cssH: h, big, annotated } = this, dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const film = this.use === 'film', q = film ? Math.min(dpr, Math.sqrt(this.pixels / (w * h))) : dpr, gw = Math.round(w * q), gh = Math.round(h * q);
    const k = film ? Math.max(0.84, Math.min(w / 1600, h / 900)) : annotated ? clamp(Math.min(w / 1180, h / 680), 0.55, 1.7) : clamp(Math.min(w / 420, h / 260), 0.7, big ? 1.6 : 4);
    this.render(gw, gh, q * (big ? Math.max(1, k * 0.9) : k), q * (big ? 1.05 * Math.max(1, k * 0.85) : 0.95));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingQuality = 'high';
    this.board.copy(ctx, gw, gh, cw, ch);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const project = (v: THREE.Vector3) => {
      _p.copy(v).project(this.camera);
      return { x: (_p.x * 0.5 + 0.5) * w, y: (0.5 - _p.y * 0.5) * h };
    };
    const pen: Pen = { c: ctx, w, h, k }, t = this.t, end = this.finish();
    if (film) drawFilm(pen, this.stories[0], t, project, this.outline(project), this.barrel(project), this.fade);
    else if (annotated) {
      const id = `${w}x${h}`;
      if (this.callsFor !== id) {
        this.callsFor = id;
        const now = t;
        this.aim(strongest(this.stories).verdict + 1.2, w / h);
        this.calls = placeCallouts(this.stories.flatMap((s) => s.parts), project, w, h, k);
        this.aim(now, w / h);
      }
      drawBig(pen, this.stories, t, project, this.calls, smooth(0, 1.2, t) * (1 - smooth(end - 0.45, end, t)));
    } else drawInset(pen, this.stories, t, this.folded);
  }
}
