import * as THREE from 'three';
import { fullRatio, handheld } from '../../core/handheld.ts';
import { DEG, smooth } from '../../core/math.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { Dress, Paints } from '../../core/types/state.ts';
import { cleanLook } from '../../content/looks.ts';
import { getDef, roster } from '../../content/index.ts';
import { probeArmor } from '../../battle/damage/index.ts';
import { air } from '../env/air.ts';
import { recall } from '../gpu/lent.ts';
import { loadLeaves, sightline } from '../vehicles/look/leaves.ts';
import { DRAFT_DEFAULTS, Drafting, type DraftOptions } from '../xray/drafting.ts';
import { Finish } from '../xray/finish.ts';
import { gpuOut, present, reserve, whenIdle } from '../xray/gpu.ts';
import { dirt, forgetDirt, Hall } from '../xray/hall.ts';
import { hallFor } from '../xray/hallBuild.ts';
import { loadAirSkin } from '../vehicles/air/skins.ts';
import { loadModel } from '../vehicles/index.ts';
import { Showpiece } from '../xray/showpiece.ts';
import { ArmourMap, type FaceHit } from '../xray/heat.ts';
import { mainShell } from '../xray/furnish.ts';
import { prepareSubject, returnHulls, subject, type Subject } from '../xray/subject.ts';
import { HangarLabels } from './hangarLabels.ts';
import { legendOf, type HangarLegend, type HangarMode, type Measure, type Threat } from './hangarLegend.ts';
import { HangarOrbit } from './hangarOrbit.ts';
import { HitTest } from './hitTest.ts';
import { findPart, type PartHit } from './partPick.ts';

export type { HangarLegend, HangarMode } from './hangarLegend.ts';
export interface HangarPick {
  plate: string; thicknessMm: number; angleDeg: number; effectiveMm: number; penMm: number; chance: number; behind: string[];
  kind?: 'plate' | 'crew' | 'module';
}

const MAX_PIXELS = handheld() ? 2.4e6 : 8.3e6, LEAST = handheld() ? 0.75 : 0.55, FADE_S = 0.55, RAY_START = 60;

interface Stage { def: VehicleDef; mode: HangarMode; hall: Hall | null; piece: Showpiece | null; sub: Subject | null; map: ArmourMap | null; }
function rival(def: VehicleDef) {
  const guns = roster(def.era).filter((d) => d.id !== def.id && d.kind === 'ground' && d.weapons.some((w) => w.kind === 'cannon')).map(mainShell).filter((s): s is ShellDef => !!s);
  guns.sort((a, b) => a.pen[0][1] - b.pen[0][1]);
  const shell = guns[guns.length >> 1];
  return shell ? { shell, dist: def.era === 'ww2' ? 500 : 1500 } : null;
}

const studio = { finish: null as Finish | null, draft: null as Drafting | null, halls: new Map<string, Hall>(), pieces: new Map<VehicleId, Showpiece>(), queue: Promise.resolve() as Promise<unknown> };
export function forgetStudio(): void {
  for (const x of [...studio.halls.values(), ...studio.pieces.values()]) x.dispose();
  studio.halls.clear();
  studio.pieces.clear();
  Object.assign(studio, { finish: null, draft: null, queue: Promise.resolve() });
  forgetDirt();
}
/** One job at a time: three throws and never answers if a material is disposed while its shader is being built. */
function inTurn(job: () => Promise<void>) {
  const p = studio.queue.then(job);
  studio.queue = p.catch(() => {});
  return p;
}
function parked(id: VehicleId) {
  const { pieces } = studio, p = pieces.get(id) ?? new Showpiece(id);
  pieces.delete(id);
  pieces.set(id, p);
  if (pieces.size > 4) { const [k, old] = pieces.entries().next().value!; old.dispose(); pieces.delete(k); }
  return p;
}

export class Hangar {
  readonly canvas: HTMLCanvasElement;
  onPick: ((p: HangarPick | null) => void) | null = null;
  onReady: ((id: VehicleId) => void) | null = null;
  private readonly ctx: CanvasRenderingContext2D;
  readonly hits = new HitTest();
  private readonly orbit = new HangarOrbit();
  private readonly camera = this.orbit.camera;
  private readonly labels: HangarLabels;
  private readonly finish = studio.finish ??= new Finish();
  private readonly draft = studio.draft ??= new Drafting();
  private readonly halls = studio.halls;
  private readonly watch: ResizeObserver;
  private readonly undo: (() => void)[] = [];
  private raf = 0;
  private last = 0;
  private clock = 0;
  private readonly goal: { id: VehicleId | null; mode: HangarMode } = { id: null, mode: 'showcase' };
  private wait = 0;
  private wear: Dress = { foliage: 0, decal: null };
  private paints: Paints = {};
  private ticket = 0;
  private pending = '';
  private next: Stage | null = null;
  private def: VehicleDef | null = null;
  private piece: Showpiece | null = null;
  private hall: Hall | null = null;
  private sub: Subject | null = null;
  private map: ArmourMap | null = null;
  private mode: HangarMode = 'showcase';
  private measure: Measure = 'nominal';
  private threat: Threat | null = null;
  private w = 2;
  private h = 2;
  private css: [w: number, h: number] = [2, 2];
  private scale = 1;
  private resized = true;
  private slow = 0;
  private readonly old = document.createElement('canvas');
  private fade = 0;
  private reveal = 1;
  private pointer: { x: number; y: number; atX: number; atY: number; id: number | null; moved: boolean; inside: boolean } = { x: 0, y: 0, atX: 0, atY: 0, id: null, moved: false, inside: false };
  private hot: FaceHit | null = null;
  private part: PartHit | null = null;
  private pickKey = '';
  private lastPick = '';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.labels = new HangarLabels(this.ctx, this.camera);
    this.ctx.fillStyle = '#0c0f11';
    this.ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.watch = new ResizeObserver(() => { this.resized = true; });
    this.watch.observe(canvas);
    canvas.style.touchAction = 'none';
    const on = <T extends keyof HTMLElementEventMap>(t: T, f: (e: HTMLElementEventMap[T]) => void, o?: AddEventListenerOptions) => {
      canvas.addEventListener(t, f as EventListener, o);
      this.undo.push(() => { canvas.removeEventListener(t, f as EventListener, o); });
    };
    on('pointerdown', (e) => { if (e.button > 1) return; if (e.pointerType === 'touch' && this.mode === 'protection') { const r = canvas.getBoundingClientRect(); this.hits.move((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); } Object.assign(this.pointer, { id: e.pointerId, atX: e.clientX, atY: e.clientY }); this.orbit.settle(); try { canvas.setPointerCapture(e.pointerId); } catch { } });
    on('pointermove', (e) => {
      const r = canvas.getBoundingClientRect(), p = this.pointer;
      if (p.id === e.pointerId) { this.orbit.drag(e.clientX - p.atX, e.clientY - p.atY, r.height); p.atX = e.clientX; p.atY = e.clientY; }
      p.x = (e.clientX - r.left) / r.width; p.y = (e.clientY - r.top) / r.height;
      p.moved = p.inside = true;
      if (p.id === null && this.mode === 'protection') this.hits.move(p.x, p.y);
    });
    const drop = (e: PointerEvent) => { if (this.pointer.id === e.pointerId) this.pointer.id = null; };
    on('pointerup', drop);
    on('pointercancel', drop);
    on('pointerleave', () => { this.pointer.inside = false; this.pointer.moved = true; });
    on('wheel', (e) => {
      e.preventDefault();
      this.orbit.wheel(e.deltaY * (e.deltaMode ? 30 : 1));
    }, { passive: false });
  }

  show(id: VehicleId) {
    if (id === this.goal.id) return;
    this.goal.id = id;
    this.wait = 2;
  }
  setMode(m: HangarMode) { this.goal.mode = m; }
  setLook(look: Dress, paints = this.paints) {
    this.wear = look;
    this.paints = paints;
    if (this.piece) void inTurn(async () => { if (this.piece) await this.dress(this.piece); });
  }
  private async dress(piece: Showpiece): Promise<boolean> {
    try {
      if (this.wear.foliage) await loadLeaves();
      await recall(piece.pictures(this.wear));
    } catch { return false; }
    if (!piece.setLook(cleanLook({ ...this.wear, paint: this.paints[piece.def.id] }, piece.def))) return true;
    if (piece === this.piece && this.hall) await this.finish.ready(this.hall.scene, this.camera, piece.rig.root);
    piece.reveal();
    if (piece === this.piece) this.hall?.reshade();
    return true;
  }
  setMeasure(m: Measure) { this.measure = m; this.lastPick = ''; this.pointer.moved = true; }
  setThreat(shell: ShellDef, distM: number) {
    this.threat = { shell, dist: distM };
    this.map?.setThreat(shell, distM);
    this.pointer.moved = true;
  }
  getThreat() { const def = this.goal.id ? getDef(this.goal.id) : this.def; return this.threat ?? (def ? rival(def) : null); }
  turn(dx: number, dy: number) {
    this.orbit.settle();
    this.orbit.drag(dx, dy, this.canvas.clientHeight);
    if (this.mode === 'showcase' || this.mode === 'protection') return;
    const r = this.canvas.getBoundingClientRect(), [x, y] = this.orbit.middle;
    this.canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: -1, clientX: r.left + r.width * x, clientY: r.top + r.height * y, bubbles: true }));
  }
  setOffset(x: number, y: number, room = 1) { this.orbit.setOffset(x, y, room); }
  zoom(px: number) { this.orbit.wheel(px); }
  zoomTo(k: number) { this.orbit.zoomTo(k); }
  view(yawDeg: number, pitchDeg: number, zoom = 1) { this.orbit.face(yawDeg, pitchDeg, zoom); }
  rest() { this.orbit.rest(); }

  getLegend(): HangarLegend | null {
    const { mode, id } = this.goal;
    return legendOf(mode, id, this.measure, mode === 'protection' ? this.getThreat() : null);
  }

  prepare(ids: VehicleId[]) { for (const id of ids) loadModel(id).then(() => prepareSubject(id)).catch(() => {}); }
  start() {
    if (this.raf) return;
    this.resized = true;
    this.last = 0;
    air.wind.set(1.4, 0.6);
    sightline.value = 0;
    this.raf = requestAnimationFrame(this.tick);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    reserve(this, 0, 0);
    this.emit(null, '');
  }
  dispose() {
    this.stop();
    this.ticket++;
    if (this.next) this.discard(this.next);
    this.watch.disconnect();
    for (const f of this.undo) f();
    this.map?.dispose();
    for (const h of this.halls.values()) h.sleep();
    this.finish.setSize(4, 4);
    this.draft.setSize(4, 4);
    returnHulls();
    this.piece = this.map = this.hall = this.sub = this.def = null;
  }

  private readonly tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const gap = this.last ? now - this.last : 16.7;
    if (gap < 11 && this.pointer.id === null) return;
    this.last = now;
    this.frame(Math.min(gap / 1000, 0.05), gap);
  };

  private frame(dt: number, gap: number) {
    if (document.hidden || gpuOut()) return;
    this.measureCanvas(gap);
    if (this.w < 16 || this.h < 16) return;
    const { goal } = this, key = `${goal.id}|${goal.mode}`, built = !!this.next && this.next.def !== this.def;
    if (goal.id && key !== this.pending && --this.wait < 0) { this.pending = key; void this.load(goal.id, goal.mode); }
    if (this.next) { this.snapshot(); this.enter(this.next); this.next = null; }
    if (!this.def) return;
    this.clock += dt;
    this.orbit.steer(dt, this.w / this.h, this.pointer.id !== null, built && !this.fade, this.def, this.piece, this.hall?.size ?? null);
    this.fade = Math.max(0, this.fade - dt / FADE_S);
    this.reveal = Math.min(1, this.reveal + dt / 1.1);
    const { ctx, w, h } = this;
    if (this.mode === 'showcase') { this.piece?.rig.rustle(dt); this.photograph(); } else this.drawPlan();
    ctx.globalAlpha = 1;
    present(ctx, w, h, w, h);
    if (this.mode !== 'showcase') this.labels.draw(w, h, this.css, this.reveal, this.hot, this.mode === 'armor' ? this.map : null, this.measure, this.part);
    if (this.fade > 0) {
      ctx.globalAlpha = smooth(0, 1, this.fade);
      ctx.drawImage(this.old, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (built) this.onReady?.(this.def.id);
  }

  private measureCanvas(gap: number) {
    this.slow = gap > 26 && gap < 120 && (this.clock > 3 || !handheld()) ? this.slow + 1 : Math.max(0, this.slow - 0.25);
    if (this.slow > 45 && this.scale > LEAST) { this.scale = handheld() ? Math.max(LEAST, this.scale * 0.84) : this.scale * 0.84; this.slow = 0; this.resized = true; }
    if (!this.resized) return;
    this.resized = false;
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight, dpr = fullRatio();
    if (cw < 2 || ch < 2) { this.w = this.h = 2; this.resized = true; return; }
    const k = Math.min(dpr, Math.sqrt(MAX_PIXELS / (cw * ch))) * this.scale, w = Math.round(cw * k), h = Math.round(ch * k);
    this.css = [cw, ch];
    if (w === this.w && h === this.h && this.canvas.width === w) { reserve(this, w, h); return; }
    this.w = this.canvas.width = w;
    this.h = this.canvas.height = h;
    this.fade = 0;
    reserve(this, w, h);
    this.finish.setSize(w, h);
    this.draft.setSize(w, h);
  }
  private snapshot() {
    if (!this.def) { this.fade = 0; return; }
    this.old.width = this.w;
    this.old.height = this.h;
    this.old.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.fade = 1;
  }

  private async load(id: VehicleId, mode: HangarMode): Promise<void> {
    const ticket = ++this.ticket, def = getDef(id), same = this.def === def, st: Stage = { def, mode, hall: null, piece: same ? this.piece : null, sub: same ? this.sub : null, map: same ? this.map : null };
    try { await loadModel(id); if (def.kind === 'air' && mode === 'showcase') await loadAirSkin(def.id, false); } catch { this.pending = ''; this.wait = 60; return; }
    if (ticket !== this.ticket) return;
    if (mode === 'showcase') {
      const size = hallFor(def);
      let hall = this.halls.get(size.key);
      if (!hall) this.halls.set(size.key, hall = new Hall(size, this.finish));
      st.hall = hall;
      const { scene } = hall;
      let dressed = true;
      await inTurn(async () => {
        if (ticket !== this.ticket) return;
        st.piece ??= parked(id);
        dressed = await this.dress(st.piece);
        if (!dressed) return;
        await this.finish.ready(scene, this.camera, st.piece.rig.root);
      });
      if (!dressed && ticket === this.ticket) { this.pending = ''; this.wait = 60; return; }
    } else {
      const sub = st.sub ??= subject(id);
      if (mode !== 'xray') st.map ??= new ArmourMap(def);
      await this.draft.ready({ shell: sub.shell, inner: st.map?.scene ?? sub.inner, parts: sub.parts }, this.camera);
    }
    if (ticket !== this.ticket) { this.discard(st); return; }
    if (this.next) this.discard(this.next);
    this.next = st;
  }
  private discard(st: Stage) {
    if (st.map !== this.map) st.map?.dispose();
  }
  private enter(st: Stage) {
    const flat = this.mode === 'showcase' || st.mode === 'showcase', fresh = st.def !== this.def;
    if (fresh) this.map?.dispose();
    this.def = st.def; this.mode = st.mode; this.piece = st.piece; this.sub = st.sub; this.map = st.map;
    this.hot = this.part = null;
    this.lastPick = '';
    this.pointer.moved = true;
    this.reveal = flat || fresh ? 0 : 1;
    if (st.mode === 'showcase') {
      this.hall = st.hall!;
      this.hall.receive(this.piece!);
      this.setLook(this.wear);
      for (const [k, h] of this.halls) if (this.halls.size > 2 && h !== this.hall) { h.dispose(); this.halls.delete(k); }
    } else {
      this.sub!.reset();
      this.sub!.pose(0, 0);
      const t = this.getThreat();
      if (t) this.map?.setThreat(t.shell, t.dist);
    }
    this.orbit.enter(st.mode, flat, fresh);
    this.hits.forget();
    if (st.mode === 'protection') { const [mx, my] = this.orbit.middle; this.hits.move(mx, my); }
  }

  private photograph() {
    const { hall, piece } = this;
    if (!hall || !piece) return;
    hall.tick(this.clock, this.h);
    this.finish.render({ scene: hall.scene, camera: this.camera, sun: hall.sun, floor: hall.floor, noise: dirt(), exposure: 1.12, time: this.clock, far: hall.size.hl * 1.5, dim: 1, haze: (14 / hall.size.hw) ** 1.1 });
  }

  private threatDir() { return this.orbit.look.clone().sub(this.camera.position).normalize(); }
  private drawPlan() {
    const { sub, map, camera, mode } = this;
    if (!sub) return;
    const px = this.w / this.css[0], air = sub.def.kind === 'air', plates = mode !== 'xray';
    const t = mode === 'protection' && map ? this.getThreat() : null;
    if (t) { const dir = this.threatDir(); this.hot = this.hits.work(sub.def, map!, this.ray(this.hits), dir, t); map!.work(dir, 6); } else this.hover();
    if (plates) map?.prepare(mode === 'protection' ? 'chance' : this.measure, camera, px, this.hot?.face ?? null);
    const o: DraftOptions = {
      ...DRAFT_DEFAULTS, sheet: 1, veil: 0, ground: air ? 0 : 1, line: 1.25 * px, cell: air ? 2 : 1, blob: sub.blob, reveal: this.reveal,
      shell: plates ? 0.2 : 0.13, crease: plates ? 0.5 : 0.42, bias: !plates ? 0 : air ? 0.25 : 0.1, rim: plates ? 1 : 0,
    };
    this.draft.render(plates && map ? { shell: sub.shell, inner: map.scene, parts: sub.parts } : sub, camera, o);
  }

  private ray(p: { x: number; y: number }) {
    const o = this.camera.position.clone();
    return { o, d: new THREE.Vector3(p.x * 2 - 1, 1 - p.y * 2, 0.5).applyMatrix4(this.camera.projectionMatrixInverse).applyMatrix4(this.camera.matrixWorld).sub(o).normalize() };
  }
  private hover() {
    const p = this.pointer, c = this.camera, key = `${this.mode}|${c.position.x.toFixed(3)}|${c.position.y.toFixed(3)}|${c.position.z.toFixed(3)}|${c.projectionMatrix.elements[8].toFixed(4)}`;
    if (!p.moved && key === this.pickKey) return;
    this.pickKey = key;
    p.moved = false;
    if (!p.inside || p.id !== null) { this.hot = this.part = null; this.light(); this.emit(null, ''); return; }
    const { o, d } = this.ray(p);
    if (this.mode === 'xray') {
      this.part = findPart(this.sub!, o, d);
      this.light();
      const q = this.part;
      this.emit(q && { plate: q.name, thicknessMm: 0, angleDeg: 0, effectiveMm: 0, penMm: 0, chance: 0, behind: [], kind: q.kind }, q ? `${q.slot}` : '');
      return;
    }
    const hit = this.hot = this.map?.cast(o, d) ?? null;
    if (!hit) { this.emit(null, ''); return; }
    const def = this.def!, t = this.getThreat(), { plate } = hit.face, probe = t ? probeArmor(def, 0, 0, hit.point.clone().addScaledVector(d, -RAY_START).toArray() as V3, d.toArray() as V3, t.shell, t.dist) : null;
    const eff = (plate.thicknessMm * (plate.ke ?? 1)) / Math.max(0.13, hit.cos);
    this.emit({ plate: plate.name, thicknessMm: plate.thicknessMm, angleDeg: Math.acos(Math.min(1, hit.cos)) / DEG, effectiveMm: eff, penMm: probe?.penMm ?? 0, chance: probe?.chance ?? 0, behind: [...new Set(probe?.behind ?? [])], kind: 'plate' }, `${plate.id}|${eff.toFixed(0)}`);
  }
  private emit(p: HangarPick | null, key: string) {
    if (key === this.lastPick) return;
    this.lastPick = key;
    this.canvas.style.cursor = p ? 'crosshair' : '';
    this.onPick?.(p);
  }
  private light() {
    const sub = this.sub;
    if (!sub) return;
    sub.reset();
    if (this.part) for (let i = 0; i < sub.def.crew.length + sub.def.modules.length; i++) { const p = sub.parts[i]; if (i === this.part.slot) p.y = 0.3; else p.z = 0.55; }
  }

}
