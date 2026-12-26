import * as THREE from 'three';
import { clamp, DEG, damp, smooth, wrapPi } from '../../core/math.ts';
import type { ModuleType } from '../../core/types/armour.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleLook } from '../../core/types/state.ts';
import { getDef, roster } from '../../content/index.ts';
import { probeArmor } from '../../battle/damage/index.ts';
import { air } from '../env/air.ts';
import { loadLeaves, sightline } from '../vehicles/look/leaves.ts';
import { DRAFT_DEFAULTS, Drafting, type DraftOptions } from '../xray/drafting.ts';
import { Finish } from '../xray/finish.ts';
import { present, reserve, whenIdle } from '../xray/gpu.ts';
import { dirt, Hall, hallFor, Showpiece } from '../xray/hall.ts';
import { ArmourMap, CHANCE, type FaceHit, THICKNESS } from '../xray/heat.ts';
import { css, INK } from '../xray/palette.ts';
import { mainShell, subject, type Subject } from '../xray/subject.ts';

export type HangarMode = 'showcase' | 'armor' | 'xray' | 'protection';
export interface HangarPick {
  plate: string; thicknessMm: number; angleDeg: number; effectiveMm: number; penMm: number; chance: number; behind: string[];
  kind?: 'plate' | 'crew' | 'module';
}
export interface HangarLegend { mode: HangarMode; title: string; unit: string; stops: { value: number; color: string; label: string }[]; note: string; }

const STACK = '"Bahnschrift","DIN Alternate","DIN 2014","Roboto Condensed","Arial Narrow",sans-serif';
const MAX_PIXELS = 3.7e6, FADE_S = 0.55, IDLE_S = 3.5, RAY_START = 60;
const PART_KEY: { label: string; color: number; types: ModuleType[] }[] = [
  { label: 'Ammunition', color: INK.brass, types: ['ammo', 'autoloader', 'launcher'] },
  { label: 'Fuel', color: INK.fuel, types: ['fuel'] },
  { label: 'Engine and drive', color: INK.iron, types: ['engine', 'transmission', 'radiator'] },
  { label: 'Gun and laying gear', color: INK.steel, types: ['breech', 'barrel', 'traverse', 'elevation'] },
  { label: 'Sights', color: INK.lens, types: ['optics'] },
  { label: 'Electronics', color: INK.indigo, types: ['radio', 'radar'] },
  { label: 'Airframe and controls', color: INK.darkSteel, types: ['wing_l', 'wing_r', 'tail', 'controls', 'gear', 'rotor', 'tail_rotor'] },
];
const EXTERNAL = new Set<ModuleType>(['track_l', 'track_r']);
interface PartHit { slot: number; name: string; kind: 'crew' | 'module'; point: THREE.Vector3; }

interface Stage { def: VehicleDef; mode: HangarMode; hall: Hall | null; piece: Showpiece | null; sub: Subject | null; map: ArmourMap | null; }
function rival(def: VehicleDef) {
  const guns = roster(def.era).filter((d) => d.id !== def.id && d.kind === 'ground' && d.weapons.some((w) => w.kind === 'cannon')).map(mainShell).filter((s): s is ShellDef => !!s);
  guns.sort((a, b) => a.pen[0][1] - b.pen[0][1]);
  const shell = guns[guns.length >> 1];
  return shell ? { shell, dist: def.era === 'ww2' ? 500 : 1500 } : null;
}

const studio = { finish: null as Finish | null, draft: null as Drafting | null, halls: new Map<string, Hall>(), pieces: new Map<VehicleId, Showpiece>(), queue: Promise.resolve() as Promise<unknown> };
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
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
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
  private wear: VehicleLook = { foliage: 0, decal: null };
  private ticket = 0;
  private pending = '';
  private next: Stage | null = null;
  private def: VehicleDef | null = null;
  private piece: Showpiece | null = null;
  private hall: Hall | null = null;
  private sub: Subject | null = null;
  private map: ArmourMap | null = null;
  private mode: HangarMode = 'showcase';
  private measure: 'nominal' | 'effective' = 'nominal';
  private threat: { shell: ShellDef; dist: number } | null = null;
  private w = 2;
  private h = 2;
  private css: [w: number, h: number] = [2, 2];
  private scale = 1;
  private resized = true;
  private slow = 0;
  private readonly old = document.createElement('canvas');
  private fade = 0;
  private reveal = 1;
  private readonly orbit = { yaw: -0.62, pitch: 0.1, zoom: 1, vYaw: -0.62, vPitch: 0.1, vZoom: 1.1 };
  private readonly offset = { x: 0, y: 0, room: 1, vx: 0, vy: 0, vroom: 1 };
  private readonly look = new THREE.Vector3();
  private idle = 0;
  private pointer: { x: number; y: number; id: number | null; moved: boolean; inside: boolean } = { x: 0, y: 0, id: null, moved: false, inside: false };
  private hot: FaceHit | null = null;
  private part: PartHit | null = null;
  private pickKey = '';
  private lastPick = '';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.ctx.fillStyle = '#0c0f11';
    this.ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.watch = new ResizeObserver(() => { this.resized = true; });
    this.watch.observe(canvas);
    canvas.style.touchAction = 'none';
    const on = <T extends keyof HTMLElementEventMap>(t: T, f: (e: HTMLElementEventMap[T]) => void, o?: AddEventListenerOptions) => {
      canvas.addEventListener(t, f as EventListener, o);
      this.undo.push(() => { canvas.removeEventListener(t, f as EventListener, o); });
    };
    on('pointerdown', (e) => { if (e.button > 1) return; this.pointer.id = e.pointerId; this.settleDrift(); try { canvas.setPointerCapture(e.pointerId); } catch { } });
    on('pointermove', (e) => {
      const r = canvas.getBoundingClientRect(), p = this.pointer;
      if (p.id === e.pointerId) {
        const k = 3.4 / Math.max(400, r.height);
        this.orbit.yaw -= e.movementX * k;
        this.orbit.pitch = clamp(this.orbit.pitch + e.movementY * k * 0.8, this.mode === 'showcase' ? -0.02 : -0.35, 1.25);
        this.idle = 0;
      }
      p.x = (e.clientX - r.left) / r.width; p.y = (e.clientY - r.top) / r.height;
      p.moved = p.inside = true;
    });
    const drop = (e: PointerEvent) => { if (this.pointer.id === e.pointerId) this.pointer.id = null; };
    on('pointerup', drop);
    on('pointercancel', drop);
    on('pointerleave', () => { this.pointer.inside = false; this.pointer.moved = true; });
    on('wheel', (e) => {
      e.preventDefault();
      this.settleDrift();
      this.orbit.zoom = clamp(this.orbit.zoom * Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0011), 0.34, 1.7);
    }, { passive: false });
  }

  show(id: VehicleId) {
    if (id === this.goal.id) return;
    this.goal.id = id;
    this.wait = 2;
  }
  setMode(m: HangarMode) { this.goal.mode = m; }
  setLook(look: VehicleLook) {
    this.wear = look;
    if (this.piece) void inTurn(() => this.dress(this.piece));
  }
  private async dress(piece: Showpiece | null) {
    if (this.wear.foliage) await loadLeaves();
    if (!piece?.setLook(this.wear)) return;
    if (piece === this.piece && this.hall) await this.finish.ready(this.hall.scene, this.camera, piece.rig.root);
    piece.reveal();
    if (piece === this.piece) this.hall?.reshade();
  }
  setMeasure(m: 'nominal' | 'effective') { this.measure = m; this.lastPick = ''; this.pointer.moved = true; }
  setThreat(shell: ShellDef, distM: number) {
    this.threat = { shell, dist: distM };
    this.map?.setThreat(shell, distM);
    this.pointer.moved = true;
  }
  getThreat() { const def = this.goal.id ? getDef(this.goal.id) : this.def; return this.threat ?? (def ? rival(def) : null); }
  setOffset(x: number, y: number, room = 1) { Object.assign(this.offset, { x, y, room }); }
  view(yawDeg: number, pitchDeg: number, zoom = 1) { this.settleDrift(); Object.assign(this.orbit, { yaw: this.orbit.vYaw + wrapPi(yawDeg * DEG - this.orbit.vYaw), pitch: pitchDeg * DEG, zoom }); }

  getLegend(): HangarLegend | null {
    const { mode, id } = this.goal;
    if (mode === 'armor') return { mode, title: this.measure === 'nominal' ? 'Plate thickness' : 'Thickness along the view', unit: 'mm', stops: THICKNESS.map((s) => ({ value: s.value, color: css(s.color), label: `${s.value}` })), note: this.measure === 'nominal' ? 'As built, before slope.' : 'Slope and material included.' };
    if (mode === 'protection') {
      const t = this.getThreat();
      return { mode, title: 'Chance to penetrate', unit: '%', stops: CHANCE.map((s) => ({ value: s.value * 100, color: css(s.color), label: `${Math.round(s.value * 100)}` })), note: t ? `${t.shell.name} at ${Math.round(t.dist)} m, fired from where you are looking.` : '' };
    }
    if (mode === 'xray') {
      const has = new Set(id ? getDef(id).modules.map((m) => m.type) : []);
      return { mode, title: 'Inside the vehicle', unit: '', stops: [{ value: 0, color: css(INK.linen), label: 'Crew' }, ...PART_KEY.filter((k) => k.types.some((t) => has.has(t))).map((k, i) => ({ value: i + 1, color: css(k.color), label: k.label }))], note: 'Point at a part for its name.' };
    }
    return null;
  }

  prepare(ids: VehicleId[]) { for (const id of ids) whenIdle(() => { subject(id); }); }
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
    if (document.hidden) return;
    this.measureCanvas(gap);
    if (this.w < 16 || this.h < 16) return;
    const { goal } = this, key = `${goal.id}|${goal.mode}`, built = !!this.next && this.next.def !== this.def;
    if (goal.id && key !== this.pending && --this.wait < 0) { this.pending = key; void this.load(goal.id, goal.mode); }
    if (this.next) { this.snapshot(); this.enter(this.next); this.next = null; }
    if (!this.def) return;
    this.clock += dt;
    this.steer(dt, built);
    this.fade = Math.max(0, this.fade - dt / FADE_S);
    this.reveal = Math.min(1, this.reveal + dt / 1.1);
    const { ctx, w, h } = this;
    if (this.mode === 'showcase') { this.piece?.rig.rustle(dt); this.photograph(); } else this.drawPlan();
    ctx.globalAlpha = 1;
    present(ctx, w, h, w, h);
    if (this.mode !== 'showcase') this.annotate();
    if (this.fade > 0) {
      ctx.globalAlpha = smooth(0, 1, this.fade);
      ctx.drawImage(this.old, 0, 0, w, h);
      ctx.globalAlpha = 1;
    }
    if (built) this.onReady?.(this.def.id);
  }

  private measureCanvas(gap: number) {
    this.slow = gap > 26 && gap < 120 ? this.slow + 1 : Math.max(0, this.slow - 0.25);
    if (this.slow > 45 && this.scale > 0.55) { this.scale *= 0.84; this.slow = 0; this.resized = true; }
    if (!this.resized) return;
    this.resized = false;
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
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
    if (mode === 'showcase') {
      const size = hallFor(def);
      let hall = this.halls.get(size.key);
      if (!hall) this.halls.set(size.key, hall = new Hall(size, this.finish));
      st.hall = hall;
      const { scene } = hall;
      await inTurn(async () => {
        if (ticket !== this.ticket) return;
        st.piece ??= parked(id);
        await this.dress(st.piece);
        await this.finish.ready(scene, this.camera, st.piece.rig.root);
      });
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
    const flat = this.mode === 'showcase' || st.mode === 'showcase', fresh = st.def !== this.def, o = this.orbit;
    if (fresh) this.map?.dispose();
    this.def = st.def; this.mode = st.mode; this.piece = st.piece; this.sub = st.sub; this.map = st.map;
    this.hot = this.part = null;
    this.lastPick = '';
    this.pointer.moved = true;
    this.idle = 0;
    this.reveal = flat || fresh ? 0 : 1;
    if (st.mode === 'showcase') {
      this.hall = st.hall!;
      this.hall.receive(this.piece!);
      this.setLook(this.wear);
      for (const [k, h] of this.halls) if (this.halls.size > 2 && h !== this.hall) { h.dispose(); this.halls.delete(k); }
      if (flat && !fresh) { o.pitch = clamp(o.pitch, 0.02, 0.5); o.zoom = 1; }
    } else {
      if (st.mode === 'protection') o.pitch = 0.07; else if (flat) o.pitch = Math.max(o.pitch, 0.26);
      this.sub!.reset();
      this.sub!.pose(0, 0);
      const t = this.getThreat();
      if (t) this.map?.setThreat(t.shell, t.dist);
    }
    if (fresh) { if (st.mode === 'showcase') o.zoom = 1; o.vZoom = o.zoom * 1.1; }
  }

  private settleDrift() { this.orbit.yaw = this.orbit.yaw + this.drift(); this.idle = 0; }
  private drift() { return this.mode === 'showcase' ? Math.sin(Math.max(0, this.idle - IDLE_S) * 0.085) * 0.3 : 0; }
  private steer(dt: number, snap: boolean) {
    const { orbit: o, offset: f, camera: cam } = this, def = this.def!, show = this.mode === 'showcase', aspect = this.w / this.h;
    if (this.pointer.id === null) this.idle += dt; else this.idle = 0;
    const rate = snap && !this.fade ? 1e3 : 9;
    o.vYaw = damp(o.vYaw, o.yaw + this.drift(), rate, dt);
    o.vPitch = damp(o.vPitch, o.pitch, rate, dt);
    o.vZoom = damp(o.vZoom, o.zoom, 4.5, dt);
    f.vx = damp(f.vx, f.x, 6, dt);
    f.vy = damp(f.vy, f.y, 6, dt);
    f.vroom = damp(f.vroom, f.room, 6, dt);

    const [w, h, l] = def.dims, air = def.kind === 'air', half = show && this.piece ? this.piece.half : new THREE.Vector3(w / 2, h / 2, l / 2 + (def.kind === 'ground' ? 0.5 : 0));
    this.look.set(0, show && this.piece ? half.y * (air ? 0.92 : 0.84) : air ? 0 : h * 0.46, show && this.piece && !air ? this.piece.centre.z * 0.55 : 0);
    const fov = show ? (hallFor(def).key === 'great' ? 40 : 31) : 17, tv = Math.tan((fov * DEG) / 2), th = tv * Math.min(aspect, 2.2);
    const snug = air ? (w > 27 ? 0.82 : show ? 0.66 : 0.74) : show ? 0.84 : 0.92, wide = (half.x * 0.79 + half.z * 0.61) * snug, tall = half.y + wide * 0.16, deep = half.x * 0.61 + half.z * 0.79;
    let dist = (Math.max(wide / (th * (show ? 0.74 : 0.76)), tall / (tv * 0.64)) + deep * (show ? 0.42 : 0.2)) * (o.vZoom / f.vroom);
    const cp = Math.cos(o.vPitch), dir = new THREE.Vector3(Math.sin(o.vYaw) * cp, Math.sin(o.vPitch), Math.cos(o.vYaw) * cp);
    let grow = 1;
    if (show && this.hall) {
      const { hw, hl, eaves } = this.hall.size, room = (a: number, d: number, lim: number) => (Math.abs(d) < 1e-4 ? 1e4 : ((d > 0 ? lim : -lim) - a) / d);
      const max = Math.min(room(0, dir.x, hw - 1.3), room(this.look.z, dir.z, hl - 0.9), dir.y > 0 ? (eaves - 1.4 - this.look.y) / dir.y : (0.32 - this.look.y) / Math.min(-1e-4, dir.y));
      if (dist > max) { grow = dist / max; dist = max; }
    }
    cam.position.copy(this.look).addScaledVector(dir, dist);
    if (show) cam.position.y = Math.max(0.32, cam.position.y);
    cam.fov = clamp((Math.atan(tv * Math.min(grow, 1.55)) * 2) / DEG, 5, 62);
    cam.aspect = aspect;
    cam.near = show ? 0.1 : Math.max(0.1, dist - Math.hypot(w, h, l) - 4);
    cam.far = show ? 400 : dist + Math.hypot(w, h, l) * 3 + 20;
    cam.lookAt(this.look);
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -2 * f.vx;
    cam.projectionMatrix.elements[9] = 2 * f.vy;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
  }

  private photograph() {
    const { hall, piece } = this;
    if (!hall || !piece) return;
    hall.tick(this.clock, this.h);
    this.finish.render({ scene: hall.scene, camera: this.camera, sun: hall.sun, floor: hall.floor, noise: dirt(), exposure: 1.12, time: this.clock, far: hall.size.hl * 1.5, dim: 1, haze: (14 / hall.size.hw) ** 1.1 });
  }

  private threatDir() { return this.look.clone().sub(this.camera.position).normalize(); }
  private drawPlan() {
    const { sub, map, camera, mode } = this;
    if (!sub) return;
    const px = this.w / this.css[0], air = sub.def.kind === 'air', plates = mode !== 'xray';
    this.hover();
    if (mode === 'protection') map?.work(this.threatDir(), 6);
    if (plates) map?.prepare(mode === 'protection' ? 'chance' : this.measure, camera, px, this.hot?.face ?? null);
    const o: DraftOptions = {
      ...DRAFT_DEFAULTS, sheet: 1, veil: 0, ground: air ? 0 : 1, line: 1.25 * px, cell: air ? 2 : 1, blob: sub.blob, reveal: this.reveal,
      shell: plates ? 0.2 : 0.13, crease: plates ? 0.5 : 0.42, bias: !plates ? 0 : air ? 0.25 : 0.1, rim: plates ? 1 : 0,
    };
    this.draft.render(plates && map ? { shell: sub.shell, inner: map.scene, parts: sub.parts } : sub, camera, o);
  }

  private ray() {
    const p = this.pointer, o = this.camera.position.clone();
    return { o, d: new THREE.Vector3(p.x * 2 - 1, 1 - p.y * 2, 0.5).applyMatrix4(this.camera.projectionMatrixInverse).applyMatrix4(this.camera.matrixWorld).sub(o).normalize() };
  }
  private hover() {
    const p = this.pointer, c = this.camera, key = `${this.mode}|${c.position.x.toFixed(3)}|${c.position.y.toFixed(3)}|${c.position.z.toFixed(3)}|${c.projectionMatrix.elements[8].toFixed(4)}`;
    if (!p.moved && key === this.pickKey) return;
    this.pickKey = key;
    p.moved = false;
    if (!p.inside || p.id !== null) { this.hot = this.part = null; this.light(); this.emit(null, ''); return; }
    const { o, d } = this.ray();
    if (this.mode === 'xray') {
      this.part = this.findPart(o, d);
      this.light();
      const q = this.part;
      this.emit(q && { plate: q.name, thicknessMm: 0, angleDeg: 0, effectiveMm: 0, penMm: 0, chance: 0, behind: [], kind: q.kind }, q ? `${q.slot}` : '');
      return;
    }
    const hit = this.hot = this.map?.cast(o, d) ?? null;
    if (!hit) { this.emit(null, ''); return; }
    const def = this.def!, t = this.getThreat(), along = this.mode === 'protection' ? this.threatDir() : d, from = hit.point.clone().addScaledVector(along, -RAY_START), { plate } = hit.face;
    const probe = t ? probeArmor(def, 0, 0, from.toArray() as unknown as V3, along.toArray() as unknown as V3, t.shell, t.dist) : null;
    if (this.mode === 'protection' && probe) {
      const wall = def.plates.find((q) => q.name === probe.plate) ?? plate;
      this.emit({ plate: probe.plate || plate.name, thicknessMm: wall.thicknessMm, angleDeg: probe.angleDeg, effectiveMm: probe.effectiveMm, penMm: probe.penMm, chance: probe.chance, behind: [...new Set(probe.behind)], kind: 'plate' }, `${hit.face.centre.x}|${probe.effectiveMm.toFixed(0)}|${probe.chance.toFixed(2)}`);
      return;
    }
    const eff = (plate.thicknessMm * (plate.ke ?? 1)) / Math.max(0.13, hit.cos);
    this.emit({ plate: plate.name, thicknessMm: plate.thicknessMm, angleDeg: Math.acos(Math.min(1, hit.cos)) / DEG, effectiveMm: eff, penMm: probe?.penMm ?? 0, chance: probe?.chance ?? 0, behind: [...new Set(probe?.behind ?? [])], kind: 'plate' }, `${plate.id}|${eff.toFixed(0)}`);
  }
  private emit(p: HangarPick | null, key: string) {
    if (key === this.lastPick) return;
    this.lastPick = key;
    this.canvas.style.cursor = p ? 'crosshair' : '';
    this.onPick?.(p);
  }
  private findPart(o: THREE.Vector3, d: THREE.Vector3): PartHit | null {
    const sub = this.sub!, { def } = sub, ray = new THREE.Ray(), box = new THREE.Box3(), at = new THREE.Vector3(), inv = new THREE.Matrix4();
    let best: PartHit | null = null, near = Infinity;
    const list = [...def.crew.map((c) => ({ c, kind: 'crew' as const, name: c.name })), ...def.modules.map((c) => ({ c, kind: 'module' as const, name: c.name }))];
    list.forEach(({ c, kind, name }, slot) => {
      if (kind === 'module' && EXTERNAL.has((c as { type: ModuleType }).type)) return;
      ray.set(o, d).applyMatrix4(inv.copy(sub.frames[c.group].matrixWorld).invert());
      box.setFromCenterAndSize(new THREE.Vector3(...c.center), new THREE.Vector3(...c.size).multiplyScalar(kind === 'crew' ? 0.86 : 0.94));
      if (!ray.intersectBox(box, at)) return;
      const t = at.distanceTo(ray.origin);
      if (t < near) { near = t; best = { slot, name, kind, point: sub.toHull(c.group, c.center) }; }
    });
    return best;
  }
  private light() {
    const sub = this.sub;
    if (!sub) return;
    sub.reset();
    if (this.part) for (let i = 0; i < sub.def.crew.length + sub.def.modules.length; i++) { const p = sub.parts[i]; if (i === this.part.slot) p.y = 0.3; else p.z = 0.55; }
  }

  private project(v: THREE.Vector3) {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h };
  }
  private annotate() {
    const c = this.ctx, px = this.w / this.css[0], k = px * clamp(this.css[1] / 860, 0.85, 1.35), ink = smooth(0.55, 1, this.reveal);
    c.globalAlpha = ink;
    c.lineJoin = 'round';
    if (this.hot) {
      const pts = this.hot.face.verts.map((v) => this.project(v));
      c.beginPath();
      pts.forEach((p, i) => { if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
      c.closePath();
      c.strokeStyle = 'rgba(10,14,18,.75)'; c.lineWidth = 4.5 * px; c.stroke();
      c.strokeStyle = css(INK.line); c.lineWidth = 1.8 * px; c.stroke();
    }
    if (this.mode === 'armor') this.numbers(c, k);
    if (this.part) this.tag(c, k, this.part);
    c.globalAlpha = 1;
  }
  private numbers(c: CanvasRenderingContext2D, k: number): void {
    const eye = this.camera.position, d = new THREE.Vector3(), taken: { x: number; y: number; w: number }[] = [], named: { key: string; x: number; y: number }[] = [];
    const list = this.map!.faces.map((f) => { d.copy(f.centre).sub(eye); const t = d.length(); return { f, size: (f.area * -f.n.dot(d)) / (t * t * t) }; }).filter((q) => q.size > 0).sort((a, b) => b.size - a.size).slice(0, 46);
    const min = ((22 * k) / this.h) ** 2 * Math.tan((this.camera.fov * DEG) / 2) ** 2 * 4;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const { f, size } of list) {
      if (size < min) break;
      d.copy(f.centre).sub(eye);
      const far = d.length();
      d.divideScalar(far);
      const seen = this.map!.cast(eye, d);
      if (!seen || seen.t < far - 0.05) continue;
      const cos = -f.n.dot(d), mm = this.measure === 'nominal' ? f.plate.thicknessMm : (f.plate.thicknessMm * (f.plate.ke ?? 1)) / Math.max(0.13, cos), text = `${mm < 9.5 ? Math.round(mm * 10) / 10 : Math.round(mm)}`, p = this.project(f.centre), key = `${f.plate.name}|${text}`;
      const px = Math.round(clamp(Math.sqrt(size / min) * 9, 11, 17) * k);
      c.font = `600 ${px}px ${STACK}`;
      const w = c.measureText(text).width + 8 * k;
      if (taken.some((q) => Math.abs(q.x - p.x) < (q.w + w) / 2 && Math.abs(q.y - p.y) < px * 1.25) || named.some((q) => q.key === key && Math.hypot(q.x - p.x, q.y - p.y) < 110 * k)) continue;
      taken.push({ x: p.x, y: p.y, w });
      named.push({ key, x: p.x, y: p.y });
      c.fillStyle = mm < 70 ? 'rgba(24,20,18,.92)' : 'rgba(250,244,230,.96)';
      c.fillText(text, p.x, p.y);
    }
  }
  private tag(c: CanvasRenderingContext2D, k: number, part: PartHit) {
    const p = this.project(part.point), px = 15 * k, left = p.x > this.w * 0.68, dir = left ? -1 : 1, x = p.x + dir * 58 * k, y = p.y - 52 * k;
    c.strokeStyle = css(INK.line);
    c.lineWidth = 1.3 * k;
    c.beginPath(); c.arc(p.x, p.y, 3 * k, 0, 7); c.moveTo(p.x + dir * 3 * k, p.y - 3 * k); c.lineTo(x, y); c.lineTo(x + dir * 14 * k, y); c.stroke();
    c.font = `600 ${px}px ${STACK}`;
    const w = c.measureText(part.name).width + 20 * k, bx = left ? x - 14 * k - w : x + 14 * k;
    c.fillStyle = css(INK.line);
    c.fillRect(bx, y - px * 0.85, w, px * 1.7);
    c.fillStyle = css(INK.paper);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(part.name, bx + 10 * k, y + 0.5 * k);
  }
}
