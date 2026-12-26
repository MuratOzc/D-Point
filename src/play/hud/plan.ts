import type { ArmorPlate, ModuleDef, PartGroup, PartVolume } from '../../core/types/armour.ts';
import type { PartState } from '../../core/types/state.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { C } from '../../view/colours.ts';

type Layer = 'hull' | 'turret';
interface Art { key: string; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; state: string; }

const upness = (vs: readonly V3[]) => {
  let y = 0;
  for (let i = 0; i < vs.length; i++) { const a = vs[i], b = vs[(i + 1) % vs.length]; y += (a[2] - b[2]) * (a[0] + b[0]); }
  return y;
};
const area = (vs: readonly V3[]) => Math.abs(upness(vs)) / 2;

export class PlanView {
  private readonly art = new Map<Layer, Art>();
  private hatch: CanvasPattern | null = null;
  private hatching(c: CanvasRenderingContext2D) {
    if (!this.hatch) {
      const t = document.createElement('canvas');
      t.width = t.height = 5;
      const h = t.getContext('2d')!;
      h.strokeStyle = C.paper;
      h.lineWidth = 1.4;
      h.beginPath();
      for (const o of [-5, 0, 5]) { h.moveTo(o - 1, 6); h.lineTo(o + 6, -1); }
      h.stroke();
      this.hatch = c.createPattern(t, 'repeat')!;
    }
    return this.hatch;
  }
  rehearse(c: CanvasRenderingContext2D) {
    c.fillStyle = this.hatching(c);
    for (const alpha of [1, 0.6]) {
      c.globalAlpha = alpha;
      c.beginPath();
      c.roundRect(60.3, 60.4, 30.3, 20.2, 3.1);
      c.fill();
    }
  }

  private volume(c: CanvasRenderingContext2D, m: PartVolume, s: number, oz: number, ox: number) {
    const w = m.size[0] * s, h = m.size[2] * s, x = -(m.center[0] + ox) * s - w / 2, y = -(m.center[2] + oz) * s - h / 2;
    const { gap = 0 } = m as Partial<ModuleDef>, end = (h - gap * s) / 2;
    c.beginPath();
    for (const at of gap ? [y, y + h - end] : [y]) c.roundRect(x, at, w, gap ? end : h, m.shape === 'cylY' ? Math.min(w, h) / 2 : Math.min(w, h) * 0.12);
  }
  private render(def: VehicleDef, layer: Layer, s: number, k: number, crew: PartState[], modules: PartState[], size: number) {
    const key = `${def.id}|${s.toFixed(2)}`;
    let a = this.art.get(layer);
    if (!a || a.key !== key) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.ceil(size);
      a = { key, canvas, ctx: canvas.getContext('2d')!, state: '' };
      this.art.set(layer, a);
    }
    let state = '';
    def.crew.forEach((_, i) => { const p = crew[i]; state += p.hp <= 0 ? 'x' : p.hp < p.max * 0.95 ? 'h' : 'o'; });
    def.modules.forEach((_, i) => { const p = modules[i]; state += p.hp <= 0 ? 'x' : p.hp < p.max * 0.95 ? (p.hp < p.max * 0.5 ? 'H' : 'h') : 'o'; });
    if (state === a.state) return a.canvas;
    a.state = state;
    const c = a.ctx, gun = def.kind === 'ground' ? def.gun.pivot : null;
    const groups: PartGroup[] = layer === 'hull' ? ['hull'] : ['turret', 'gun'];
    const off = (g: PartGroup): [number, number] => (g === 'gun' && gun ? [gun[0], gun[2]] : [0, 0]);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, size, size);
    c.translate(size / 2, size / 2);
    c.lineJoin = 'round';
    const plates = def.plates.filter((p) => groups.includes(p.group) && p.material !== 'era');
    const trace = (p: ArmorPlate) => {
      const [ox, oz] = off(p.group);
      c.beginPath();
      p.verts.forEach((v, i) => { const x = -(v[0] + ox) * s, y = -(v[2] + oz) * s; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      c.closePath();
    };
    const barrel = layer === 'turret' && def.kind === 'ground' ? def.gun : null;
    const wide = barrel ? Math.max(barrel.barrelRadius * 2 * s, 2.2 * k) : 0;
    const tube = (extra: number) => { if (barrel) { c.lineWidth = wide + extra; c.beginPath(); c.moveTo(-barrel.pivot[0] * s, -barrel.pivot[2] * s); c.lineTo(-barrel.pivot[0] * s, -(barrel.pivot[2] + barrel.barrelLength) * s); c.stroke(); } };
    const track = (side: number, extra: number) => {
      if (def.kind !== 'ground' || layer !== 'hull') return;
      const r = def.running, tw = r.trackWidth * s, len = Math.min(def.dims[2], r.contactLength + r.wheelRadius * 4) * s;
      c.beginPath();
      c.roundRect(side * (r.gauge / 2) * s - tw / 2 - extra, -len / 2 - extra, tw + extra * 2, len + extra * 2, 2 * k);
    };
    c.strokeStyle = C.paper;
    c.fillStyle = C.paper;
    tube(2.6 * k);
    for (const side of [-1, 1]) { track(side, 1.3 * k); c.fill(); }
    c.lineWidth = 2.6 * k;
    for (const p of plates) { trace(p); c.stroke(); }
    c.fillStyle = c.strokeStyle = '#171d19';
    tube(0);
    for (const side of [-1, 1]) { track(side, 0); c.fill(); }
    for (const p of plates) { trace(p); c.fill(); }
    c.strokeStyle = 'rgba(240,234,219,.2)';
    c.lineWidth = k * 0.8;
    for (const p of plates) if (Math.abs(upness(p.verts)) > 0.05 && area(p.verts) > 0.12) { trace(p); c.stroke(); }

    def.modules.forEach((m, i) => {
      if (!groups.includes(m.group)) return;
      const st = state[def.crew.length + i], [ox, oz] = off(m.group);
      this.volume(c, m, s, oz, ox);
      if (st === 'x') { c.fillStyle = C.red; c.globalAlpha = 0.92; c.fill(); }
      else if (st !== 'o') {
        c.fillStyle = '#171d19';
        c.fill();
        c.fillStyle = this.hatching(c);
        c.globalAlpha = st === 'H' ? 1 : 0.6;
        c.fill();
        c.strokeStyle = C.paper;
        c.lineWidth = k;
        c.stroke();
      } else if (m.type !== 'track_l' && m.type !== 'track_r' && m.type !== 'barrel') { c.fillStyle = C.paper; c.globalAlpha = 0.17; c.fill(); }
      c.globalAlpha = 1;
    });
    def.crew.forEach((m, i) => {
      if (!groups.includes(m.group)) return;
      const [ox, oz] = off(m.group), x = -(m.center[0] + ox) * s, y = -(m.center[2] + oz) * s, r = Math.max(3.6 * k, 0.24 * s), st = state[i];
      c.lineWidth = 1.8 * k;
      c.strokeStyle = '#0c100e';
      if (st === 'x') {
        c.strokeStyle = C.red;
        c.lineWidth = 2.4 * k;
        c.beginPath();
        c.moveTo(x - r, y - r);
        c.lineTo(x + r, y + r);
        c.moveTo(x + r, y - r);
        c.lineTo(x - r, y + r);
        c.stroke();
        return;
      }
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.stroke();
      c.fillStyle = st === 'h' ? '#171d19' : C.paper;
      c.fill();
      if (st === 'h') {
        c.strokeStyle = C.paper;
        c.lineWidth = 1.4 * k;
        c.stroke();
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI);
        c.fillStyle = C.paper;
        c.fill();
      }
    });
    return a.canvas;
  }
  draw(c: CanvasRenderingContext2D, def: VehicleDef, crew: PartState[], modules: PartState[], turretYaw: number, x: number, y: number, reach: number, k: number, dpr: number) {
    const half = def.kind === 'air' ? Math.max(def.dims[0], def.dims[2]) / 2 : def.dims[2] / 2;
    const s = (reach / half) * dpr;
    const far = def.kind === 'ground' ? Math.max(half + 0.5, Math.hypot(def.turret.pivot[0], def.gun.pivot[2]) + def.gun.barrelLength + 0.6) : half + 0.5;
    const size = Math.ceil(far * 2 * s);
    const hull = this.render(def, 'hull', s, k * dpr, crew, modules, size), css = size / dpr;
    c.drawImage(hull, x - css / 2, y - css / 2, css, css);
    if (def.kind !== 'ground') return;
    const turret = this.render(def, 'turret', s, k * dpr, crew, modules, size), px = reach / half;
    c.save();
    c.translate(x - def.turret.pivot[0] * px, y - def.turret.pivot[2] * px);
    c.rotate(-turretYaw);
    c.drawImage(turret, -css / 2, -css / 2, css, css);
    c.restore();
  }
}
