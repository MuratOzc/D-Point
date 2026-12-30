import * as THREE from 'three';
import { DEG, clamp, lerp, smooth } from '../../../core/math.ts';
import type { WeatherNow, WeatherPlan } from '../../../core/types/weather.ts';
import { blankWeather, canSnow, dustAt, weatherAt } from '../../../world/weather.ts';
import type { Quality, Rank } from '../../gpu/quality.ts';
import { thermalUniform } from '../../vehicles/kit.ts';
import { setTheatre } from '../../vehicles/livery.ts';
import { ghost, viewer } from '../../vehicles/lod.ts';
import { air, atmo } from '../air.ts';
import { Atmosphere } from './atmosphere.ts';
import { Bolt } from './bolt.ts';
import { adoptMaterial, installChunks } from './chunks.ts';
import { lightPlane } from './sunlight.ts';
import { Clouds } from './clouds.ts';
import { PERIOD } from './cloudscape.ts';
import { SunCascades } from './csm.ts';
import { EnvMap } from './envmap.ts';
import { Fall } from './fall.ts';
import { Reader } from './reader.ts';
import { LightMap, type Relief } from './lightmap.ts';
import { blankLook, lookAt, type Look } from './look.ts';
import { L, PROBE_H, PROBE_W, readLight, writeFog } from './probe.ts';

installChunks();

const HEAT = new THREE.SphericalHarmonics3();
HEAT.coefficients[0].setScalar(3.9);
HEAT.coefficients[1].setScalar(0.7);
export const isLite = (q: Quality): boolean => q.levels.textures === 'low';
export const sunTaps = (t: Rank): number => (t === 'low' ? 0 : t === 'medium' ? 1 : 2);
const CLOUD_SHADE_SUN = 0.2;
const ambient = (l: Look) => lerp(1.3, 0.95, l.day), brokenFill = (l: Look) => 1 + lerp(0.4, 0.1, l.day) * l.broken;
const CYCLE_S = 0.7;
const CUT_M = 150;
const _v = new THREE.Vector3();
const SETTLE_ROUNDS = 4;

export interface Clock { readonly weatherPlan: WeatherPlan; readonly weather: WeatherNow; }

export class SkyView {
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  readonly look = blankLook();
  readonly clouds: Clouds;
  readonly sunLight = new THREE.Color();
  readonly group = new THREE.Group();
  readonly velocity = new THREE.Vector3();
  indoors = false;
  haze = 1;
  glass = 0;
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly clock: Clock;
  private readonly now = blankWeather();
  private readonly sun: SunCascades;
  private readonly sky: Atmosphere;
  private readonly shade: LightMap;
  private readonly env: EnvMap;
  private readonly fall: Fall;
  private readonly bolt: Bolt;
  private readonly probe = new THREE.LightProbe();
  private readonly ambient = new THREE.SphericalHarmonics3();
  private readonly fog = new THREE.FogExp2(0);
  private readonly shot = new THREE.WebGLRenderTarget(PROBE_W, PROBE_H, { type: THREE.FloatType, depthBuffer: false });
  private readonly pixels = new Float32Array(PROBE_W * PROBE_H * 4);
  private readonly light = new Float32Array(L.size);
  private readonly goal = new Float32Array(L.size);
  private readAt = 0;
  private readonly taps: number;
  private readonly lite: boolean;
  private readonly bgEvery: number;
  private bgTick = 0;
  private bgDt = 0;
  private readonly snowy: boolean;
  private readonly eye = new THREE.Vector3();
  private age = -1e9;
  private time = 0;
  private cycle = 0;
  private envSteps = 0;
  private readonly reader: Reader;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, clock: Clock, q: Quality, relief: Relief | null = null) {
    this.scene = scene;
    this.renderer = renderer;
    this.clock = clock;
    const { climate } = clock.weatherPlan;
    this.snowy = canSnow(climate);
    setTheatre(climate);
    this.taps = sunTaps(q.levels.shadows);
    this.lite = isLite(q);
    this.bgEvery = this.lite ? 4 : q.levels.clouds === 'medium' ? 2 : 1;
    viewer.slack = { low: 4.5, medium: 2.0, high: 0.8 }[q.levels.distance];
    atmo.fill(0);
    atmo.set([5.8e-6, 13.5e-6, 33.1e-6, 1 / 8000], 20);
    this.clouds = new Clouds(renderer, clock.weatherPlan, q.levels.clouds, q.clouds);
    this.shade = new LightMap(q.levels.shadows, relief, this.clouds.scape);
    this.fall = new Fall(q.levels.effects, this.snowy ? ['snow'] : climate === 'arid' ? ['dust'] : ['rain']);
    this.sky = new Atmosphere(renderer);
    this.reader = new Reader(renderer, this.shot, this.pixels);
    const u = this.sky.uniforms, wind = clock.weatherPlan.keys.at(-1)!.dirDeg * DEG;
    u.cirrusDir.value.set(Math.sin(wind + 0.35), -Math.cos(wind + 0.35));
    u.panoA = this.clouds.pano.from;
    u.panoB = this.clouds.pano.to;
    u.panoOn.value = q.clouds ? 0 : 1;
    this.bolt = new Bolt(u);
    u.lightMap.value = this.shade.map.texture;
    renderer.capabilities.textureTypeReadable = () => true;
    this.read(camera.position);
    this.sun = new SunCascades(renderer, this.sunDir, q.shadowCascades, q.shadowMap);
    this.env = new EnvMap(renderer, this.sky, this.lite);
    this.settle(camera);
    scene.environment = this.env.texture;
    scene.background = null;
    scene.fog = this.fog;
    this.group.add(this.probe, this.sun.light, this.sun.light.target, this.sky.dome, this.fall.group, this.bolt.mesh);
    scene.add(this.group);
    scene.userData.sky = this;
  }

  setupMaterial(m: THREE.Material) { adoptMaterial(m, this.taps, this.snowy, this.lite); }

  strike(pos: readonly [number, number, number], power: number) {
    const eye = this.scene.userData.eye as THREE.Vector3 | undefined ?? new THREE.Vector3();
    this.bolt.strike(pos[0], pos[2], lightPlane.value, this.now.clouds, power, eye);
    _v.copy(this.bolt.heart).sub(eye);
    _v.y = clamp(_v.y, -0.3 * Math.hypot(_v.x, _v.z), 0.6 * Math.hypot(_v.x, _v.z));
    atmo.set(_v.normalize().toArray(), 28);
  }

  private read(eye: THREE.Vector3) {
    const { now, look, sunDir: d } = this, plan = this.clock.weatherPlan;
    weatherAt(plan, plan.start + this.age, now);
    now.dust = dustAt(plan, now, eye.x, eye.z);
    lookAt(now, look);
    const e = now.sunElevDeg * DEG, a = now.sunAzimDeg * DEG;
    d.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    atmo.set([look.haze[0], look.haze[1], look.mist[0], look.mist[1]], 0);
    atmo.set([5.8e-6, 13.5e-6, 33.1e-6], 20);
    atmo.set([d.x, d.y, d.z, 0], 16);
    lightPlane.value = this.clouds.scape.planeOf(now);
    this.sky.uniforms.cirrusAt.value.set((plan.seed % 97) * 251 - now.drift[0] * 3.4, (plan.seed % 89) * 269 - now.drift[1] * 3.4, look.cirrus, 1 / 24000);
  }
  private settle(camera: THREE.PerspectiveCamera) {
    const r = this.renderer;
    this.age = this.clock.weather.age;
    this.read(camera.position);
    this.sky.update(r, this.sunDir.y, this.look.turbidity, camera.position.y);
    this.clouds.update(r, this.now, camera.position);
    this.shade.settle(r, this.sunDir);
    this.shade.update(r, this.sunDir, 0, CLOUD_SHADE_SUN * this.look.broken);
    this.clouds.pano.draw(r, 1);
    this.clouds.pano.turn();
    for (let i = 0; i < SETTLE_ROUNDS; i++) {
      this.measure(camera);
      if (i < SETTLE_ROUNDS - 1) for (let k = 0; k < 2; k++) { this.clouds.pano.draw(r, 1); this.clouds.pano.turn(); }
    }
    this.env.rebuild(r, this.sky);
    this.cycle = this.envSteps = 0;
    this.eye.copy(camera.position);
  }
  private measure(camera: THREE.PerspectiveCamera) {
    this.reader.drop();
    this.capture(camera.position);
    this.renderer.readRenderTargetPixels(this.shot, 0, 0, PROBE_W, PROBE_H, this.pixels);
    this.digest(camera.position.y);
    this.light.set(this.goal);
    this.shine();
  }
  private relight(camera: THREE.PerspectiveCamera) {
    this.measure(camera);
    this.env.rebuild(this.renderer, this.sky);
    this.envSteps = 0;
  }
  private capture(eye: THREE.Vector3) {
    const u = this.sky.uniforms, k = (lightPlane.value - eye.y) / Math.max(this.sunDir.y, 0.05);
    u.eyeY.value = Math.max(2, eye.y);
    u.sunAt.value.set((eye.x + this.sunDir.x * k) / PERIOD, (eye.z + this.sunDir.z * k) / PERIOD, 1 / PERIOD);
    this.sky.capture(this.renderer, this.shot);
  }
  private digest(eyeY: number) { readLight(this.pixels, this.sunDir, this.look, this.now.dust, this.snowy ? Math.max(0.6, this.now.cover) : this.now.cover, smooth(0.62, 0.92, this.now.clouds), ambient(this.look), eyeY, this.goal); }
  private shine() {
    const s = this.light, gain = s[L.gain], u = this.sky.uniforms, c = this.clouds.light, set = (o: THREE.Color, at: number, k = gain) => o.setRGB(s[at] * k, s[at + 1] * k, s[at + 2] * k);
    writeFog(s, gain);
    u.skyGain.value = gain;
    set(u.groundRad.value, L.earth);
    set(u.sunRad.value, L.disc, gain * 90);
    set(this.sunLight, L.beam);
    set(u.cirrusSun.value, L.ice);
    set(c.sun, L.high); set(c.top, L.top); set(c.bottom, L.bottom);
    for (let i = 0; i < 9; i++) this.ambient.coefficients[i].set(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]);
    this.fog.color.setRGB(atmo[4], atmo[5], atmo[6]);
    this.fog.density = Math.sqrt(3) * (atmo[0] + atmo[2]) * 0.6;
  }
  private publish() {
    const w = this.now, s = this.light, k = s[L.gain], a = 0.886 * k * ambient(this.look), seen = lerp(0.015, 1, s[L.seen]);
    air.wind.set(w.wind[0], w.wind[1]);
    air.drift.set(w.drift[0], w.drift[1]);
    air.sunDir.copy(this.sunDir);
    air.sun.copy(this.sunLight).multiplyScalar(seen);
    air.sky.setRGB(s[0] * a, s[1] * a, s[2] * a);
    Object.assign(air, { wet: w.wet, puddles: w.puddles, cover: w.cover, rain: w.rain, snow: w.snow, dust: w.dust, flash: this.bolt.land });
    atmo.set([w.wet, w.puddles, w.cover, w.rain, w.wind[0], w.wind[1], w.drift[0], w.drift[1], air.sun.r, air.sun.g, air.sun.b, w.snow, air.sky.r, air.sky.g, air.sky.b, w.dust], 32);
  }

  pace = 1;
  update(camera: THREE.PerspectiveCamera, dt: number, queued = 0) {
    const r = this.renderer, off = this.clock.weather.age - this.age - dt;
    this.time += dt;
    ghost.visible = false;
    viewer.pos.copy(camera.position);
    viewer.scale = r.domElement.height * 0.5 * camera.projectionMatrix.elements[5];
    this.scene.userData.eye = camera.position;
    this.group.visible = true;
    if (Math.abs(off) > 3) this.settle(camera); else this.age += dt + off * Math.min(1, dt * 4);
    this.read(camera.position);
    this.bolt.update(dt);
    atmo[24] = this.time % 3600;
    atmo[25] = thermalUniform.value;
    atmo[26] = this.bolt.flash;
    this.bgDt += dt;
    const tick = this.bgTick++;
    if (this.lite) {
      const slot = tick & 31;
      if (slot === 0) this.sky.update(r, this.sunDir.y, this.look.turbidity, camera.position.y);
      else if (slot === 8) this.clouds.update(r, this.now, camera.position);
      else if (slot === 16) this.shade.update(r, this.sunDir, this.bgDt, CLOUD_SHADE_SUN * this.look.broken);
      if (this.eye.distanceTo(camera.position) > CUT_M) this.relight(camera);
      this.eye.copy(camera.position);
      const near = 1 - Math.exp(-dt / 0.45);
      for (let i = 0; i < L.size; i++) this.light[i] += (this.goal[i] - this.light[i]) * near;
      this.shine();
      this.publish();
      const under = 1 - smooth(lightPlane.value + 400, lightPlane.value + 1800, camera.position.y), drops = Math.min(1, this.now.rain * 1.4 + this.now.snow * 0.4) * under;
      this.glass += (drops - this.glass) * (1 - Math.exp(-dt / (drops > this.glass ? 3 : 16)));
      if (slot === 24) {
        if (this.reader.fetch(this.bgDt, queued)) this.digest(this.readAt);
        this.refresh(camera, this.bgDt);
        this.bgDt = 0;
      }
      this.lamps(camera);
      this.fall.update(camera, dt * this.pace, this.now, under, this.indoors, this.velocity);
      return;
    }
    const due = tick % this.bgEvery === 0;
    if (due) {
      this.sky.update(r, this.sunDir.y, this.look.turbidity, camera.position.y);
      this.clouds.update(r, this.now, camera.position);
      this.shade.update(r, this.sunDir, this.bgDt, CLOUD_SHADE_SUN * this.look.broken);
    }
    if (this.eye.distanceTo(camera.position) > CUT_M) this.relight(camera);
    this.eye.copy(camera.position);
    const near = 1 - Math.exp(-dt / 0.45);
    for (let i = 0; i < L.size; i++) this.light[i] += (this.goal[i] - this.light[i]) * near;
    this.shine();
    this.publish();
    const under = 1 - smooth(lightPlane.value + 400, lightPlane.value + 1800, camera.position.y), drops = Math.min(1, this.now.rain * 1.4 + this.now.snow * 0.4) * under;
    this.glass += (drops - this.glass) * (1 - Math.exp(-dt / (drops > this.glass ? 3 : 16)));
    if (due) {
      if (this.reader.fetch(this.bgDt, queued)) this.digest(this.readAt);
      this.refresh(camera, this.bgDt);
      this.bgDt = 0;
    }
    this.lamps(camera);
    this.fall.update(camera, dt * this.pace, this.now, under, this.indoors, this.velocity);
  }
  private refresh(camera: THREE.PerspectiveCamera, dt: number) {
    const r = this.renderer, p = this.clouds.pano, u = this.sky.uniforms;
    this.cycle += dt / (this.lite ? 6 : CYCLE_S);
    p.draw(r, Math.min(1, this.cycle * 1.1));
    if (this.cycle >= 1) {
      p.draw(r, 1);
      p.turn();
      this.cycle %= 1;
      if (!this.lite) this.envSteps = this.env.steps;
      if (!this.reader.busy) {
        this.readAt = camera.position.y;
        this.capture(camera.position);
        this.reader.ask();
      }
    }
    u.panoMix.value = this.cycle;
    if (this.envSteps > 0) { this.env.advance(r, this.sky); this.envSteps--; }
  }
  private lamps(camera: THREE.PerspectiveCamera) {
    const hot = thermalUniform.value > 0, glow = ambient(this.look) * (1 + this.bolt.land * 1.6) * brokenFill(this.look), l = this.sun.light, gain = this.light[L.gain], peak = Math.max(this.sunLight.r, this.sunLight.g, this.sunLight.b, 1e-6);
    l.color.copy(this.sunLight).multiplyScalar(1 / peak);
    l.intensity = hot ? 1.5 : peak;
    this.probe.sh = hot ? HEAT : this.ambient;
    this.probe.intensity = hot ? 1 : gain * glow;
    this.scene.environmentIntensity = hot ? 0.4 / gain : glow;
    if (hot) {
      for (const i of [0, 2, 20, 21, 22]) atmo[i] *= 0.35;
      atmo[26] = 0;
      for (let k = 0; k < 3; k++) { atmo[4 + k] = 0.08; atmo[8 + k] = atmo[12 + k] = 0; }
    } else if (this.haze < 1) for (const i of [0, 2, 20, 21, 22]) atmo[i] *= this.haze;
    this.sun.turn(this.sunDir, camera.position);
    this.sun.update(camera);
  }
  dispose() {
    for (const x of [this.reader, this.sun, this.clouds, this.sky, this.shade, this.env, this.fall, this.bolt, this.shot]) x.dispose();
    this.group.removeFromParent();
    if (this.scene.userData.sky === this) delete this.scene.userData.sky;
    this.scene.environment = null;
    atmo.fill(0);
  }
}
