import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ShellState } from '../../core/types/state.ts';
import type { Team, V3 } from '../../core/types/ids.ts';
import { sparks } from './blasts.ts';
import { FIRE_RAMP, FX_PARS, HAZE, OUT, rand, srand, type FxUniforms } from './common.ts';
import { newTrail, type Trail, type TrailStyle } from './ribbons.ts';
import { LIT } from './sprites.ts';
import { frame, type FxStage } from './stage.ts';

const TRACER: Record<Team, V3> = { blue: [0.42, 1, 0.36], red: [1, 0.24, 0.1] };
const SHELL_WAKE: TrailStyle = { width: 0.05, grow: 0.35, rate: 3, life: 0.75, r: 0.8, g: 0.8, b: 0.8, alpha: 0.24, heat: 0, step: 30 };
const MOTOR: TrailStyle = { width: 0.16, grow: 1.5, rate: 0.85, life: 5.5, r: 0.86, g: 0.85, b: 0.83, alpha: 0.95, heat: 0.75, step: 9 };
const MOTOR_THIN: TrailStyle = { width: 0.09, grow: 0.75, rate: 1, life: 3, r: 0.82, g: 0.81, b: 0.8, alpha: 0.62, heat: 0.7, step: 8 };
const FLARE: TrailStyle = { width: 0.12, grow: 1.7, rate: 0.7, life: 5, r: 0.9, g: 0.9, b: 0.9, alpha: 0.62, heat: 0.9, step: 4 };
const BODY = new Set(['ROCKET', 'BOMB', 'GBU', 'ATGM', 'IRAAM', 'NUKE']);

interface Track { trail: Trail; ox: number; oy: number; oz: number; seen: number; }
interface Flare { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; trail: Trail; }
const FLARES = 40;

const CHUTE_VERT = /* glsl */ `${HAZE} varying vec3 vN,vC,vT,vI; attribute vec3 color; void main(){vec4 w=modelMatrix*vec4(position,1.);vN=mat3(modelMatrix)*normal;vC=color;haze(w.xyz-cameraPosition,vT,vI);gl_Position=projectionMatrix*viewMatrix*w;}`;
const CHUTE_FRAG = /* glsl */ `${FX_PARS}${FIRE_RAMP} varying vec3 vN,vC,vT,vI; void main(){vec3 n=normalize(vN); if(!gl_FrontFacing)n=-n; float t=max(dot(n,uSunDir),0.)+.35*max(-dot(n,uSunDir),0.); vec3 c=vC*(uSunCol*t+mix(uGround,uSky,n.y*.5+.5)*.8); if(uThermal>.5)c=vec3(.3); gl_FragColor=vec4(c*vT+vI,1.); ${OUT}}`;
function chuteGeometry() {
  const canopy = new THREE.SphereGeometry(4.2, 32, 8, 0, Math.PI * 2, 0, 1.25), p = canopy.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.07 * Math.abs(Math.sin(a * 8));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.8 + 6.4, p.getZ(i) * k);
  }
  canopy.computeVertexNormals();
  const parts = [canopy.toNonIndexed()], up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, e = new THREE.Vector3(Math.cos(a) * 3.9, 7.4, Math.sin(a) * 3.9), l = new THREE.CylinderGeometry(0.02, 0.02, e.length(), 3, 1, true);
    parts.push(l.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, e.clone().normalize())).translate(e.x / 2, e.y / 2, e.z / 2).toNonIndexed());
  }
  parts.forEach((g, i) => {
    const n = g.getAttribute('position').count, c = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { const q = g.getAttribute('position'), gore = Math.floor(((Math.atan2(q.getZ(k), q.getX(k)) / Math.PI) * 8 + 8.01)) & 1; c.set(i ? [0.25, 0.24, 0.2] : gore ? [0.72, 0.7, 0.62] : [0.62, 0.6, 0.53], k * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
  });
  return mergeGeometries(parts);
}
function slugGeometry() {
  const steel: V3 = [0.075, 0.075, 0.07], copper: V3 = [0.4, 0.17, 0.07], rows: [z: number, r: number, c: V3][] = [[-1.6, 0, steel], [-1.6, 0.44, steel], [-1.5, 0.48, steel], [-1.2, 0.485, steel], [-1.2, 0.51, copper], [-0.95, 0.51, copper], [-0.95, 0.485, steel], [0.2, 0.485, steel], [0.75, 0.42, steel], [1.2, 0.3, steel], [1.6, 0.14, steel], [1.8, 0, steel]];
  const pos: number[] = [], col: number[] = [], n = 24, at = ([z, r]: readonly [number, number, V3], a: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z];
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, lo = rows[i]!, hi = rows[i + 1]!;
    for (const p of [at(lo, a), at(lo, b), at(hi, b), at(lo, a), at(hi, b), at(hi, a)]) { pos.push(...p); col.push(...(lo[2] === hi[2] ? lo[2] : steel)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);

export class Projectiles {
  private readonly tracks = new Map<number, Track>();
  private readonly spare: Track[] = [];
  private readonly flares: Flare[] = Array.from({ length: FLARES }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 0, trail: newTrail() }));
  private nextFlare = 0;
  private tick = 0;
  private puff = 0;
  private readonly chute: THREE.Mesh;
  private readonly slug: THREE.Mesh;
  constructor(group: THREE.Group, u: FxUniforms) {
    this.chute = new THREE.Mesh(chuteGeometry(), new THREE.ShaderMaterial({ vertexShader: CHUTE_VERT, fragmentShader: CHUTE_FRAG, uniforms: u, side: THREE.DoubleSide }));
    this.chute.visible = false;
    this.slug = new THREE.Mesh(slugGeometry(), this.chute.material);
    this.slug.visible = false;
    group.add(this.chute, this.slug);
  }
  flare(p: V3, v: V3) {
    const f = this.flares[this.nextFlare];
    this.nextFlare = (this.nextFlare + 1) % FLARES;
    f.x = p[0]; f.y = p[1]; f.z = p[2]; f.vx = v[0]; f.vy = v[1]; f.vz = v[2];
    f.t = 0;
    f.life = rand(4.2, 5.4);
    f.trail.on = false;
  }
  update(s: FxStage, dt: number, shells: ReadonlyMap<number, ShellState>, close: ShellState | null = null) {
    this.tick++;
    this.chute.visible = this.slug.visible = false;
    let kids = false;
    this.puff += dt;
    if (this.puff > 0.022) { this.puff = 0; kids = dt > 0; }
    for (const sh of shells.values()) {
      const def = sh.def, body = BODY.has(def.type), big = def.caliberMm >= 57;
      let k = this.tracks.get(sh.id);
      if (!k) {
        k = this.spare.pop() ?? { trail: newTrail(), ox: 0, oy: 0, oz: 0, seen: 0 };
        k.trail.on = false;
        k.ox = sh.pos.x; k.oy = sh.pos.y; k.oz = sh.pos.z;
        this.tracks.set(sh.id, k);
      }
      k.seen = this.tick;
      const x = sh.pos.x, y = sh.pos.y, z = sh.pos.z, sp = sh.vel.length();
      if (sp < 1) continue;
      _v.copy(sh.vel).multiplyScalar(1 / sp);
      if (body) this.body(s, sh, k, _v, kids);
      else if (sh === close) this.solid(s, sh);
      else if (def.tracer || big) {
        const flown = Math.max(sh.dist, Math.hypot(x - k.ox, y - k.oy, z - k.oz)), len = Math.min(sp * (big ? 0.022 : 0.026), flown);
        if (def.tracer && len > 0.3) {
          const c = def.tracerColor, base = TRACER[sh.team], r = c === undefined ? base[0] : ((c >> 16) & 255) / 255, g = c === undefined ? base[1] : ((c >> 8) & 255) / 255, b = c === undefined ? base[2] : (c & 255) / 255;
          const w = big ? 0.07 + def.caliberMm * 0.00035 : def.caliberMm < 16 ? 0.024 : 0.032 + def.caliberMm * 0.0006, gain = big ? 7 : def.caliberMm < 16 ? 3 : 4.5;
          s.sp.beamNow(x, y, z, x - _v.x * len, y - _v.y * len, z - _v.z * len, w, r, g, b, gain, 1, big ? 1.5 : 1.15);
          s.sp.glowNow(x - _v.x * w * 2, y - _v.y * w * 2, z - _v.z * w * 2, w * 5.5, r, g, b, gain * 0.55, big ? 3 : 1.8, 0.4);
        }
        if (big && dt > 0) s.rb.extend(k.trail, x, y, z, SHELL_WAKE);
      }
    }
    for (const [id, k] of this.tracks) if (k.seen !== this.tick) { this.tracks.delete(id); if (this.spare.length < 64) this.spare.push(k); }
    for (const f of this.flares) if (f.t < f.life) this.burn(s, f, dt, kids);
  }
  private solid(s: FxStage, sh: ShellState) {
    const { def } = sh, { x, y, z } = sh.pos, thin = def.caliberMm < 57, cal = (Math.max(def.caliberMm, 34) / 1000) * 1.7, len = cal * (def.type === 'APFSDS' ? 9 : 3.4), end = len * 0.5, c = def.tracerColor ?? 0xffb060, r = ((c >> 16) & 255) / 255, g = ((c >> 8) & 255) / 255, b = (c & 255) / 255;
    if (def.type === 'APFSDS') s.bits.ordnance(x, y, z, _v, len, cal / 0.144 / len, 0.34, 0.3, 0.24); else {
      this.slug.visible = true;
      this.slug.position.set(x, y, z);
      this.slug.quaternion.setFromUnitVectors(_z, _v);
      this.slug.scale.setScalar(cal);
    }
    s.sp.beamNow(x - _v.x * end, y - _v.y * end, z - _v.z * end, x - _v.x * (end + cal * 5), y - _v.y * (end + cal * 5), z - _v.z * (end + cal * 5), cal * 0.5, r, g, b, thin ? 5 : 2.4, 1, 1.2);
    if (thin) s.sp.glowNow(x - _v.x * end, y - _v.y * end, z - _v.z * end, cal * 3, r, g, b, 2.5, 2, 0.4);
  }
  private body(s: FxStage, sh: ShellState, k: Track, dir: THREE.Vector3, kids: boolean) {
    const def = sh.def, x = sh.pos.x, y = sh.pos.y, z = sh.pos.z, cal = def.caliberMm / 1000, motor = def.motor;
    if (def.type === 'NUKE') {
      const open = Math.min(1, Math.max(0, (sh.age - 1) / 1.2)), sway = Math.sin(sh.age * 1.3) * 0.14 * open;
      _w.copy(dir).lerp(_v.set(sway, -1, Math.cos(sh.age * 1.1) * 0.1), open).normalize();
      s.bits.ordnance(x, y, z, _w, 3.6, 2.6, 0.13, 0.15, 0.1);
      if (open > 0) {
        this.chute.visible = true;
        this.chute.position.set(x, y, z).addScaledVector(_w, -1.6);
        this.chute.quaternion.setFromUnitVectors(_up, _w.negate());
        this.chute.scale.set(0.15 + 0.85 * open, 0.6 + 0.4 * open, 0.15 + 0.85 * open);
      }
      return;
    }
    const bomb = def.type === 'BOMB' || def.type === 'GBU', len = bomb ? 0.9 + def.massKg ** (1 / 3) * 0.24 : Math.max(0.7, cal * 11), thick = cal / 0.144 / len;
    if (bomb) { s.bits.ordnance(x, y, z, dir, len, Math.max(0.6, thick), 0.10, 0.115, 0.075); return; }
    s.bits.ordnance(x, y, z, dir, len, thick, 0.3, 0.31, 0.29);
    if (!motor || sh.age > motor.burnS + 0.05) { s.rb.end(k.trail); return; }
    const ex = x - dir.x * len * 0.5, ey = y - dir.y * len * 0.5, ez = z - dir.z * len * 0.5, fl = 0.85 + Math.random() * 0.3, fat = cal > 0.11;
    s.sp.glowNow(ex, ey, ez, cal * 6.5, 1, 0.62, 0.28, 7 * fl, 2.6, 0.5);
    s.sp.beamNow(ex, ey, ez, ex - dir.x * len * 1.1 * fl, ey - dir.y * len * 1.1 * fl, ez - dir.z * len * 1.1 * fl, cal * 0.95, 1, 0.55, 0.2, 9, 1, 1.2);
    s.rb.extend(k.trail, ex, ey, ez, fat ? MOTOR : MOTOR_THIN);
    if (kids && fat) s.sp.add(LIT, ex - dir.x * rand(0, 6), ey - dir.y * rand(0, 6), ez - dir.z * rand(0, 6), rand(1.6, 3.6), 1).vel(srand(), srand(), srand()).size(0.35, rand(0.9, 1.7), 3).move(1.4, 0.15, 1, 0.8).rgb(0.8, 0.79, 0.77).fade(0.42, 0.2, 0.25).tile('wisp').spin(srand());
    s.li.flash(ex, ey + 0.7, ez, 120, 22, 14, s.cam, 1, 0.6, 0.3, 100000 + sh.id);
  }
  private burn(s: FxStage, f: Flare, dt: number, kids: boolean) {
    f.t += dt;
    const k = Math.exp(-0.75 * dt), fade = Math.min(1, (f.life - f.t) * 1.6) * Math.min(1, f.t * 9), fl = 0.8 + Math.random() * 0.4;
    f.vx *= k; f.vz *= k; f.vy = f.vy * k - 6.5 * dt;
    f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    const gy = s.map.height(f.x, f.z, f.y + 1) + 0.1;
    if (f.y < gy) { f.y = gy; f.vx = f.vy = f.vz = 0; }
    if (f.t >= f.life) { s.rb.end(f.trail); return; }
    s.sp.glowNow(f.x, f.y, f.z, 0.36, 1, 0.86, 0.72, 55 * fade * fl, 2.2, 0.3);
    s.sp.glowNow(f.x, f.y, f.z, 2.6, 1, 0.55, 0.3, 2.4 * fade * fl, 5, 1);
    if (dt > 0) s.rb.extend(f.trail, f.x, f.y, f.z, FLARE, fade);
    if (kids && Math.random() < 0.5) { frame(-f.vx * 0.05, 1, -f.vz * 0.05); sparks(s, f.x, f.y, f.z, 1.2, 7, 1.2, 0.8, 0.014); }
    s.li.flash(f.x, f.y, f.z, 420 * fade, 45, 8, s.cam, 1, 0.8, 0.62, 200000 + this.flares.indexOf(f));
  }
  dispose() { this.slug.geometry.dispose(); this.chute.geometry.dispose(); (this.chute.material as THREE.Material).dispose(); }
}
