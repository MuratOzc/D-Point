import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { sparks } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { frame, type FxStage } from './stage.ts';
import { put, type Layout } from './vehicleLayout.ts';

const gust = (s: FxStage) => 1 + Math.min(1.4, Math.hypot(s.sp.wind.x, s.sp.wind.z) / 9);
const COOKOFF = 7.5;
/** Smoke lives long, so many wrecks would leave the pool no room for shots and hits. */
const steady = (s: FxStage, k: number) => Math.min(1, Math.max(0.4, k * 3.5)) * Math.min(1, Math.max(0.2, (0.9 - s.sp.count / s.sp.max) / 0.35));
const _u = new THREE.Vector3();

export class VehicleFire {
  private flame = 0;
  private smoke = 0;
  private readonly seed = Math.random() * 10;
  private readonly tongues = Array.from({ length: 6 }, (_, i): V3 => [srand(), ((i * 5) % 6) / 2.5 - 1, i / 7]);

  smoulder(s: FxStage, dt: number, v: VehicleState, at: V3, health: number) {
    this.smoke += dt * (health <= 0 ? 9 : 5) * s.density;
    while (this.smoke > 1) {
      this.smoke--;
      const p = put(v, at), t = health <= 0 ? 0.07 : 0.24;
      s.sp.add(LIT, p.x + srand() * 0.4, p.y, p.z + srand() * 0.4, rand(2, 4.4), 1).vel(v.vel.x * 0.4, rand(0.8, 1.8), v.vel.z * 0.4).size(0.22, rand(1.2, 2.2), 1.8).move(0.9, 0.55, 1, 0.8).rgb(t, t * 0.97, t * 0.93, 0.15).fade(health <= 0 ? 0.6 : 0.35, 0.1, 0.1).tile(Math.random() < 0.6 ? 'billow' : 'wisp').spin(srand() * 0.5);
    }
  }
  private flames(s: FxStage, x: number, y: number, z: number, vx: number, vz: number, spread: number, size: number, heat: number) {
    const w = size * rand(0.75, 1.7), a = Math.random() * 6.283, r = spread * Math.sqrt(Math.random()), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, tx = srand() * 0.1 - vx * 0.06 + s.sp.wind.x * 0.05, tz = srand() * 0.1 - vz * 0.06 + s.sp.wind.z * 0.05;
    s.sp.add(LIT, px + tx * w * 0.9, y + w * 0.86, pz + tz * w * 0.9, rand(0.9, 2), 2).vel(vx, 0, vz).size(w * 0.85, w * 1.1, 1).move(0).rgb(0.05, 0.04, 0.035).fade(1, 0.22, 0.6).fire(heat * rand(0.74, 1.02), 0.12, 0.9).tile(Math.random() < 0.5 ? 'flame' : 'flame2', rand(20, 28), rand(0, 20)).along(tx, 1, tz, rand(0.95, 1.25)).soft(0.3);
  }
  private soot(s: FxStage, x: number, y: number, z: number, vx: number, vz: number, up: number, size: number, growth: number, life: number, ember: number, thick = 0.85, pale = 0) {
    size /= Math.sqrt(steady(s, s.density));
    const sm = rand(0.75, 1.25), a = 0.034 + 0.2 * pale, b = 0.17 + 0.16 * pale, short = life < 7, pick = Math.random();
    s.sp.add(LIT, x, y, z, life, 2).vel(vx, up, vz).size(size * 0.62, size * growth, 1.3).move(0.32, 1.45 - 0.7 * pale, 0.95, 0.75).rgb(a * 1.05 * sm, a * sm, a * 0.95 * sm).rgbEnd(b * 1.03 * sm, b * sm, b * 0.97 * sm).fade(thick * rand(0.7, 1.05), 0.05, 0.25).fire(ember * 1.4, 2.6).tile(short ? (pick < 0.5 ? 'blast' : 'blast2') : pick < 0.35 ? 'billow' : pick < 0.7 ? 'billow2' : 'wisp', 0, short ? 9 : 0).spin(srand() * 0.18);
  }
  private flicker(s: FxStage, id: number, seed: number, x: number, y: number, z: number, k: number, range: number) {
    s.li.flash(x, y, z, k * (1 + 0.33 * Math.sin(s.time * 12 + seed) + 0.24 * Math.sin(s.time * 29 + seed * 3)), range, 5, s.cam, 1, 0.42, 0.12, id + 1);
  }
  burn(s: FxStage, dt: number, v: VehicleState, d: number, at: V3, size: number) {
    const p = put(v, at), x = p.x, y = p.y, z = p.z, k = s.density * (d > 700 ? 0.4 : 1);
    this.flame += dt * 5 * steady(s, k);
    while (this.flame > 1) {
      this.flame--;
      this.flames(s, x, y, z, v.vel.x * 0.8, v.vel.z * 0.8, size * 0.9, size, 1);
      if (Math.random() < 0.4) { frame(0, 1, 0); sparks(s, x, y + 0.3, z, 1.5 / s.density, 4.5, 0.6, 1.4, 0.01); }
    }
    this.smoke += dt * 5 * steady(s, k) * gust(s);
    while (this.smoke > 1) { this.smoke--; const w = size * rand(0.5, 0.9); const lx = v.vel.x * 0.5, lz = v.vel.z * 0.5, low = size * rand(0.9, 1.6); this.soot(s, x + srand() * size * 0.5, y + size * rand(1, 1.9), z + srand() * size * 0.5, lx, lz, rand(2, 3.4), w, rand(5, 8), rand(5, 9), rand(0.16, 0.34), 0.75); if (d < 700) this.soot(s, x + srand() * size * 0.7, y + low, z + srand() * size * 0.7, lx, lz, rand(1.6, 2.6), w * 1.15, rand(2, 3), rand(2, 3.6), rand(0.5, 0.95)); }
    this.flicker(s, v.id, this.seed, x, y + 1.9 * size, z, 62 * size, 17);
    if (d < 160) s.ds.haze(x, y + size, z, 0, 1, 0, 2.6 * size, 1.5 * size, 1.3);
  }

  wreck(s: FxStage, dt: number, v: VehicleState, L: Layout, size: V3, t: number, d: number) {
    const ammo = v.deathCause === 'ammo';
    if (ammo && t < COOKOFF) { this.cookoff(s, dt, v, L, d, t); return; }
    const age = ammo ? t - COOKOFF : t, vig = age < 40 ? 1 : Math.max(0.16, 1 - (age - 40) / 40), sz = ammo ? 0.95 : 0.8, k = s.density * (d > 600 ? 0.6 : 1);
    const p = put(v, ammo ? L.ring : L.engine), x = p.x, y = p.y - (ammo ? 0.25 : 0), z = p.z;
    if (vig > 0.25) {
      this.flame += dt * 14 * vig * steady(s, k);
      while (this.flame > 1) {
        this.flame--;
        const lick = Math.random() < 0.4 ? null : this.tongues[Math.floor(Math.random() * this.tongues.length)], reach = Math.min(1, age / 8);
        if (!lick) this.flames(s, x, y, z, 0, 0, sz * 1.15, sz * (0.7 + vig * 0.55), 0.95);
        else if (reach > lick[2]) { const q = put(v, [lick[0] * size[0] * 0.42, size[1] * (Math.abs(lick[0]) > 0.7 ? 0.32 : 0.5), lick[1] * size[2] * 0.42]); this.flames(s, q.x, q.y, q.z, 0, 0, sz * 0.7, sz * (0.55 + vig * 0.5), 0.9); }
        if (Math.random() < 0.25) { frame(0, 1, 0); sparks(s, x, y + 0.4, z, 2 / s.density, 6, 0.5, 1.8, 0.01, v.pos.y); }
      }
      this.flicker(s, v.id, this.seed, x, y + 2, z, 75 * vig, 18);
      if (d < 160) s.ds.haze(x, y + 1, z, 0, 1, 0, 2.6, 1.5, 1.3 * vig);
    }
    const pale = 1 - vig;
    const windy = gust(s);
    this.smoke += dt * (2 + 1.2 * vig) * steady(s, k) * windy;
    while (this.smoke > 1) {
      this.smoke--;
      const w = sz * rand(0.95, 1.4) * (0.65 + 0.35 * vig) * (d > 600 ? 1.35 : 1), low = y + 0.6 + vig * rand(0.1, 1);
      this.soot(s, x + srand() * 0.4, low + 0.3, z + srand() * 0.4, srand() * 0.3, srand() * 0.3, rand(3, 5) * (0.6 + 0.4 * vig), w, rand(11, 17), rand(22, 34) * (0.6 + 0.4 * vig) / windy ** 0.7, rand(0.3, 0.6) * vig, 0.3 + 0.44 * vig, pale);
      if (d < 900) this.soot(s, x + srand() * 0.6, low, z + srand() * 0.6, srand() * 0.3, srand() * 0.3, rand(1.7, 2.8), w * 1.05, rand(2.2, 3.4), rand(3, 5.5), rand(0.45, 0.85) * vig, 0.35 + 0.5 * vig, pale);
    }
  }
  private cookoff(s: FxStage, dt: number, v: VehicleState, L: Layout, d: number, t: number) {
    const p = put(v, L.ring), x = p.x, y = p.y, z = p.z, sp = s.sp, pulse = 0.78 + 0.22 * Math.sin(t * 17 + this.seed) * Math.sin(t * 7.3), pw = Math.min(1, t * 6 + 0.4) * Math.min(1, (COOKOFF - t) / 2.6) * pulse;
    _u.set(0, 1, 0).applyQuaternion(v.quat);
    const ux = _u.x, uy = _u.y, uz = _u.z;
    this.flame += dt * 18 * s.density * (d > 900 ? 0.5 : 1);
    while (this.flame > 1) {
      this.flame--;
      const w = rand(2, 4.4) * (0.35 + 0.65 * pw), tx = ux + srand() * 0.1, tz = uz + srand() * 0.1, asp = rand(1.2, 1.7), up = rand(4, 9) * pw;
      sp.add(LIT, x + tx * w * asp * 0.9, y - 0.2 + uy * w * asp * 0.9, z + tz * w * asp * 0.9, rand(0.3, 0.55), 3).vel(tx * up, uy * up, tz * up).size(w * 0.9, w * 1.1, 1).move(1).rgb(0.07, 0.06, 0.05).fade(1.1, 0.12, 0.45).fire(rand(1.45, 1.95), 0.8, 0.3).tile(Math.random() < 0.5 ? 'flame' : 'flame2', rand(44, 60), rand(0, 20)).along(tx, uy, tz, asp).soft(0.4);
      if (Math.random() < 0.5) { frame(ux, uy, uz); sparks(s, x, y + 0.5, z, 3 / s.density, 26 * pw, 0.35, 1.5, 0.014, v.pos.y); }
    }
    this.smoke += dt * 9 * s.density;
    while (this.smoke > 1) {
      this.smoke--;
      const w = rand(0.8, 1.4), sm = rand(0.7, 1.3);
      sp.add(LIT, x + srand(), y + (5 * pw + rand(0, 3)) * Math.min(1, t * 0.7), z + srand(), rand(7, 13), 2).vel(srand(), rand(7, 12) * (0.4 + pw * 0.6), srand()).size(w, w * rand(3.2, 4.8), 1.8).move(0.5, 1.1, 1, 0.9).rgb(0.10 * sm, 0.092 * sm, 0.084 * sm).rgbEnd(0.22 * sm, 0.21 * sm, 0.2 * sm).fade(0.85, 0.05, 0.08).fire(rand(0.9, 1.4), 3.2).tile(Math.random() < 0.5 ? 'blast' : 'blast2', 0, 8).spin(srand() * 0.3);
    }
    sp.glowNow(x, y + 2.4 * pw, z, 5.5 * pw, 1, 0.5, 0.2, 0.45, 1);
    this.flicker(s, v.id, this.seed, x, y + 3, z, 1300 * pw * pw, 48);
    s.kick(0.05 * pw, d, 0.7);
  }
  torch(s: FxStage, dt: number, v: VehicleState, x: number, y: number, z: number, speed: number, d: number) {
    const sp = s.sp, vx = v.vel.x, vy = v.vel.y, vz = v.vel.z;
    const fr = Math.min(110, 16 + speed * 0.5) * s.density, sr = Math.min(84, 8 + speed * 0.42) * s.density * Math.min(1, 1800 / (d + 1));
    this.flame += dt * fr;
    while (this.flame > 1) {
      this.flame--;
      const b = this.flame / fr, w = rand(0.5, 1.1);
      sp.add(LIT, x - vx * b, y - vy * b, z - vz * b, rand(0.14, 0.34), 3).vel(vx * 0.86, vy * 0.86, vz * 0.86).size(w * 0.6, w * 1.4, 2).move(1.6, 1, 0, 3).rgb(0.05, 0.04, 0.035).fade(0.8, 0.1, 0.25).fire(rand(1.5, 2.1), 4.5, 0.25).tile(Math.random() < 0.6 ? 'wisp' : 'blast', 0, 2).spin(srand() * 2);
    }
    this.smoke += dt * sr;
    while (this.smoke > 1) {
      this.smoke--;
      const b = this.smoke / sr, w = rand(0.8, 1.3), sm = rand(0.7, 1.3);
      sp.add(LIT, x - vx * b, y - vy * b, z - vz * b, rand(2.4, 5.5), 2).vel(vx * 0.35, vy * 0.35, vz * 0.35).size(w * 0.95, w * rand(3, 5), 4).move(1.4, 0.5, 1, 0.7).rgb(0.04 * sm, 0.034 * sm, 0.027 * sm).rgbEnd(0.13 * sm, 0.12 * sm, 0.106 * sm).fade(0.95, 0.03, 0.2).fire(rand(0.7, 1.1), 14).tile(Math.random() < 0.5 ? 'blast' : 'blast2', 0, 9).spin(srand() * 0.4);
    }
    this.flicker(s, v.id, this.seed, x, y, z, 260, 30);
  }
  pool(s: FxStage, dt: number, x: number, y: number, z: number, vig: number, d: number, id: number) {
    const k = s.density * (d > 1200 ? 0.55 : 1);
    this.flame += dt * 9 * vig * k;
    while (this.flame > 1) { this.flame--; this.flames(s, x, y, z, 0, 0, 3.2 * (0.4 + vig * 0.6), 1.55 * (0.5 + 0.5 * vig), 1); }
    this.smoke += dt * (2.5 + 3 * vig) * k;
    while (this.smoke > 1) { this.smoke--; this.soot(s, x + srand() * 2, y + rand(1.5, 4), z + srand() * 2, 0, 0, rand(3, 5.5), rand(1.6, 2.7), rand(5, 7.5), rand(15, 26), rand(0.3, 0.65) * vig); }
    this.flicker(s, id, this.seed, x, y + 2.5, z, 340 * vig, 30);
  }
}
