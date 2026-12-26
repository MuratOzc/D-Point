import * as THREE from 'three';
import type { MapProp } from '../../world/types.ts';
import type { ShellState, VehicleState, WorldState } from '../../core/types/state.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { air } from '../env/air.ts';
import type { GameMap } from '../../world/map.ts';
import { RUBBLE } from '../../world/props/remains.ts';
import { at, type Quality } from '../gpu/quality.ts';
import { isLite, sunTaps } from '../env/sky/index.ts';
import { adoptMaterial } from '../env/sky/chunks.ts';
import type { VehicleRig } from '../vehicles/kit.ts';
import { booksNow, loadBooks, tileFor } from './bake.ts';
import { Bits } from './bits.ts';
import { Cables } from './cable.ts';
import { Blazes } from './blaze.ts';
import { SiteBorder } from './border.ts';
import { PlywoodFire } from './airscrew.ts';
import { explosion, fuelBall, scrap } from './blasts.ts';
import { live } from './calls.ts';
import { mainView, makeUniforms } from './common.ts';
import { GroundDecals } from './decals.ts';
import { Distort } from './distort.ts';
import { FrameGrab } from './grab.ts';
import { armorHit, autoShot, cannonShot, impact, launch, scarOf } from './guns.ts';
import { FlashLights, flashCount } from './lights.ts';
import { NukeFx } from './nuke.ts';
import { Pocks } from './pocks.ts';
import { Projectiles } from './projectiles.ts';
import { Ribbons } from './ribbons.ts';
import { Shade } from './shade.ts';
import { UnderShade } from './under.ts';
import { drawScreens, popSmoke, setView } from './screens.ts';
import { shockArrival } from '../../battle/explosions.ts';
import { Sprites } from './sprites.ts';
import { weathered, type FxStage } from './stage.ts';
import { bigFlush } from './toilet.ts';
import { VehicleFx } from './vehicles.ts';
import { broken, splash } from './wreckage.ts';

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

export class FxSystem {
  readonly group = new THREE.Group();
  flash = 0;
  shake = 0;
  close: ShellState | null = null;
  readonly stage: FxStage;
  readonly nuke: NukeFx;
  get load(): string { return `sprites ${this.sprites.count}/${this.sprites.max} drawn ${this.sprites.drawn} cover ${this.sprites.cover.toFixed(1)}`; }

  private readonly u = makeUniforms();
  private readonly sprites: Sprites;
  private readonly grab: FrameGrab;
  private readonly vehicles = new VehicleFx();
  private readonly blazes = new Blazes();
  private readonly shells: Projectiles;
  private readonly cables: Cables;
  private readonly border: SiteBorder;
  private readonly cam = new THREE.Vector3();
  private readonly jolts = Array.from({ length: 24 }, () => ({ at: -1, k: 0 }));
  private jolt = 0;
  private props: Map<number, MapProp> | null = null;
  private sun: THREE.DirectionalLight | null = null;
  private hemi: THREE.HemisphereLight | null = null;
  private probe: THREE.LightProbe | null = null;
  private lookAgain = 0;
  private rehearsed = false;
  private readonly shade: Shade | null;
  private readonly under: UnderShade;
  private readonly full: number;
  private readonly prep: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor(map: GameMap, q: Quality) {
    const u = this.u, k = q.particles, g = this.group;
    this.full = k;
    const lowFx = q.levels.effects === 'low';
    this.sprites = new Sprites(Math.round(5200 * Math.max(0.22, k)), u, q.levels.effects === 'ultra' ? 9 : q.levels.effects === 'high' ? 4 : 2, lowFx ? 0.32 : 0.5, lowFx);
    this.grab = new FrameGrab(u, !lowFx);
    this.shade = lowFx ? null : new Shade(u, { low: 192, medium: 256, high: 384, ultra: 512 }[q.levels.effects], this.sprites.shapes, q.levels.effects === 'medium' ? 4 : 12);
    this.under = new UnderShade(u, q.shadowCascades === 0);
    const rb = new Ribbons(Math.round(2600 * Math.max(0.5, k)), u), gd = new GroundDecals(80, Math.round(7000 * Math.max(0.8, k)), map, u), pk = new Pocks(u), ds = new Distort(u);
    const li = new FlashLights(flashCount(q.levels.effects), g, u), bits = new Bits(Math.round(900 * k), map, u, g);
    this.nuke = new NukeFx(map, at(q, 'effects'), u);
    this.stage = {
      sp: this.sprites, rb, bits, gd, pk, li, ds, map, time: 0, density: k, wet: 0, snow: 0, grounds: weathered(0, 0, map.id), bare: weathered(0, 0, map.id), cam: this.cam, localVehicle: null,
      kick: (a, d, reach = 1) => this.kick(a / (1 + (d / reach / 16) ** 1.45), d / 340),
    };
    this.shells = new Projectiles(g, u);
    this.cables = new Cables(map);
    this.border = new SiteBorder(map, u);
    adoptMaterial(this.cables.material, sunTaps(q.levels.shadows), false, isLite(q));
    g.add(this.cables.group);
    const prep = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, colorWrite: false }));
    prep.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    prep.frustumCulled = false;
    prep.renderOrder = 9;
    prep.onBeforeRender = (r, scene, camera) => {
      if (camera !== mainView.camera || (scene as THREE.Scene).overrideMaterial) return;
      const books = booksNow(r);
      if (!books) return;
      u.uAtlasA.value = books.a;
      u.uAtlasB.value = books.b;
      u.uFlow.value = books.flow;
      u.uNoise.value = books.noise;
      const ok = this.grab.grab(r, camera as THREE.PerspectiveCamera, ds.n > 0);
      ds.color.value = ok && ds.n > 0 ? this.grab.color : null;
      this.shade?.render(r, camera as THREE.PerspectiveCamera, this.sprites.counts);
      this.nuke.render(r, camera as THREE.PerspectiveCamera);
      if (ok) this.sprites.renderLow(r, camera);
      this.rehearsed = mainView.trial;
    };
    this.prep = prep;
    g.add(prep, gd.mesh, this.under.mesh, pk.mesh, this.border.mesh, ...(this.shade ? [this.shade.mesh] : []), ds.mesh, this.nuke.mesh, rb.mesh, this.sprites.overlay, this.sprites.mesh);
  }

  get nested(): THREE.Object3D[] { return [this.sprites.scene, ...this.nuke.passes, ...(this.shade ? this.shade.passes : [])]; }
  static load(r: THREE.WebGLRenderer, q: Quality): Promise<unknown> { return loadBooks(r, tileFor(q.levels.effects)); }

  setGaps(gaps: Sprites['gaps']) { this.sprites.gaps = gaps; if (!gaps.length) this.close = null; }
  sweep(places: Sprites['gaps']) { for (const { x, z, r } of places) { this.stage.rb.sweep(x, z, r); this.stage.bits.sweep(x, z, r); } }
  rehearse() { mainView.trial = true; }

  private readonly jar = (a: number) => this.kick(a);
  private kick(a: number, delay = 0) {
    if (a < 0.004) return;
    if (delay < 0.03) { this.shake = Math.min(1.6, Math.max(this.shake, a) + Math.min(this.shake, a) * 0.3); return; }
    const j = this.jolts[this.jolt];
    this.jolt = (this.jolt + 1) % this.jolts.length;
    j.at = this.stage.time + delay;
    j.k = a;
  }

  onEvent(e: SimEvent, world: WorldState, rigs: ReadonlyMap<number, VehicleRig>) {
    const s = this.stage;
    s.localVehicle = this.localVehicle(world);
    switch (e.t) {
      case 'shot': {
        const v = world.vehicles.get(e.vehicleId), w = v ? getDef(v.defId).weapons[e.weapon] : undefined, [x, y, z] = e.pos;
        if (v && s.localVehicle === null && this.cam.distanceTo(v.pos) < 14) s.localVehicle = v.id;
        switch (w?.kind ?? (e.shell.motor ? 'rockets' : e.shell.caliberMm >= 60 ? 'cannon' : 'autocannon')) {
          case 'cannon': cannonShot(s, v, e.shell, x, y, z, e.dir); break;
          case 'autocannon': case 'mg': autoShot(s, v, w, e.shell, x, y, z, e.dir); break;
          case 'atgm': case 'rockets': case 'aam': launch(s, v, e.shell, x, y, z, e.dir, w?.byHandS ? 0.12 : 1); break;
        }
        break;
      }
      case 'impact': {
        const at = e.surface === 'metal' ? this.onVehicle(e.pos, e.dir, world, rigs) : null;
        if (at) { at.mark?.(scarOf(e.shell, 'nopen')); impact(s, e.shell, e.surface, at.pos.x, at.pos.y, at.pos.z, at.nor.toArray(), e.dir, false); break; }
        impact(s, e.shell, e.surface, e.pos[0], e.pos[1], e.pos[2], e.normal, e.dir, true);
        break;
      }
      case 'armorHit': {
        const v = world.vehicles.get(e.victimId);
        if (!v) { armorHit(s, e.shell, e.outcome, null, e.pos[0], e.pos[1], e.pos[2], e.normal, e.dir); break; }
        const at = e.hull ?? _v.set(...e.pos).sub(v.pos).applyQuaternion(_q.copy(v.quat).invert()).toArray(), hit = rigs.get(v.id)?.struck(v, at, e.dir) ?? null;
        const p = hit?.pos ?? _v.set(...at).applyQuaternion(v.quat).add(v.pos);
        armorHit(s, e.shell, e.outcome, hit, p.x, p.y, p.z, hit ? hit.nor.toArray() : e.normal, e.dir);
        break;
      }
      case 'explosion': explosion(s, e.pos[0], e.pos[1], e.pos[2], e.tntKg, e.surface); break;
      case 'crater': { const { x, z, radius, wall, shift } = e.crater; if (wall) s.pk.cut(x, wall.y, z, radius); else if (!shift) s.gd.reshape(x, z, radius); break; }
      case 'ruins': {
        for (const c of e.craters) if (!c.wall && !c.shift) s.gd.reshape(c.x, c.z, c.radius);
        for (const id of e.props) { const p = this.prop(id); if (p) s.pk.lost(p); }
        break;
      }
      case 'prop': {
        const p = this.prop(e.propId);
        if (p?.floe) { splash(s, p.x, p.z, 0.5); break; }
        if (p) s.pk.lost(p);
        if (p && !RUBBLE.has(p.kind)) broken(s, p, e.dir);
        break;
      }
      case 'smoke': popSmoke(s, e.cloud); break;
      case 'flare': this.shells.flare(e.pos, e.vel); break;
      case 'kill': this.death(e, world); break;
      case 'nuke': if (e.stage === 'detonated' && e.pos) { this.nuke.detonate(e.pos[0], e.pos[2]); this.sprites.blowAway(e.pos[0], e.pos[2], shockArrival); this.kick(0.7); } break;
      default: break;
    }
  }
  private onVehicle(pos: V3, dir: V3, world: WorldState, rigs: ReadonlyMap<number, VehicleRig>) {
    for (const v of world.vehicles.values()) {
      if (_v.set(...pos).distanceTo(v.pos) > Math.max(...getDef(v.defId).dims) * 0.75) continue;
      const at = _v.sub(v.pos).applyQuaternion(_q.copy(v.quat).invert()).toArray(), hit = rigs.get(v.id)?.struck(v, at, dir);
      if (hit && Math.abs(hit.off) < 0.6) return hit;
    }
    return null;
  }
  private localVehicle(world: WorldState) {
    for (const p of world.players.values()) if (p.id === 'local' || (world as { localPlayerId?: string }).localPlayerId === p.id) return p.vehicleId;
    return null;
  }
  private prop(id: number) { return (this.props ??= new Map(this.stage.map.props.map((p) => [p.id, p]))).get(id); }
  private death(e: Extract<SimEvent, { t: 'kill' }>, world: WorldState) {
    const s = this.stage, v = world.vehicles.get(e.victimId), def = getDef(e.victimDef), [x, y, z] = e.pos;
    if (e.cause === 'drowned' || e.cause === 'bailout' || e.cause === 'nuke') return;
    if (def.kind === 'air') {
      if (e.cause === 'crash') return;
      const vx = v?.vel.x ?? 0, vy = v?.vel.y ?? 0, vz = v?.vel.z ?? 0, k = 0.55;
      fuelBall(s, x, y, z, 2.2 + Math.sqrt(def.massKg) * 0.022, vx * k, vy * k, vz * k);
      scrap(s, x, y, z, 26, 16, 0.55, vx * 0.8, vy * 0.8, vz * 0.8, 0.9);
      return;
    }
    if (def.glides) { bigFlush(s, x, y, z); return; }
    if (def.airscrew) { PlywoodFire.burst(s, v, x, y, z); return; }
    const top = def.turret.pivot[1];
    if (e.cause === 'ammo') {
      explosion(s, x, y + top * 0.8, z, 9, 'air');
      fuelBall(s, x, y + top, z, 3.6);
      scrap(s, x, y + top, z, 34, 21, 0.24, 0, 7, 0, 1.1);
    } else {
      fuelBall(s, x, y + top * 0.9, z, 1.9);
      scrap(s, x, y + top, z, 10, 9, 0.14, 0, 3, 0, 0.7);
      s.kick(0.3, this.cam.distanceTo(_v.set(x, y, z)));
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera, world: WorldState, _rigs: ReadonlyMap<number, VehicleRig>, sunDir: THREE.Vector3, own: VehicleState | null = null) {
    const s = this.stage;
    mainView.camera = camera;
    if (this.rehearsed) mainView.trial = this.rehearsed = false;
    this.cam.setFromMatrixPosition(camera.matrixWorld);
    const t = (s.time += dt);
    this.u.uTime.value = s.rb.time = s.gd.time = t;
    this.weather(air.wet, air.cover);
    live.stage = s;
    s.localVehicle = this.localVehicle(world);
    this.sprites.wind.set(world.weather.wind[0], 0, world.weather.wind[1]);
    s.rb.wind.value.copy(this.sprites.wind);
    this.light(dt, sunDir);

    s.ds.begin(dt);
    s.bits.begin();
    this.shells.update(s, dt, world.shells, this.close);
    const out = this.nuke.t >= 0;
    this.vehicles.update(s, dt, world.vehicles, world.time, out);
    this.cables.update(dt, world.vehicles);
    this.border.update(dt, world, own, s.snow);
    if (!out) this.blazes.update(s, dt, world.burning, world.destroyed, world.time);
    this.nuke.update(dt, camera, this.sprites, s.ds, s.li, this.jar);
    this.flash = this.nuke.flash;
    this.sprites.update(dt, t);
    s.bits.update(dt);
    const e = camera.matrixWorld.elements;
    setView(-e[8], -e[9], -e[10]);
    drawScreens(s, world.smokes, world.time);
    s.li.update(dt);
    if (mainView.trial) s.ds.ring(0, 0, 0, 0, 0);
    s.ds.flush();
    s.rb.flush();
    s.gd.flush();
    s.pk.flush();
    this.under.update(s, camera, world.vehicles);
    this.sprites.build(camera);
    this.shade?.aim(this.sprites.heart, this.sprites.spread, this.sprites.weight > 0.0002 || mainView.trial);
    s.density += (this.full * Math.min(1, Math.max(0.4, (60 / Math.max(1, this.sprites.cover)) ** 0.6)) - s.density) * Math.min(1, dt * 3);

    this.shake *= Math.exp(-(2.6 + 2.4 / (0.35 + this.shake)) * dt);
    for (const j of this.jolts) if (j.at >= 0 && t >= j.at) { j.at = -1; this.kick(j.k); }
  }
  private weather(wet: number, snow: number) {
    const s = this.stage;
    if (Math.abs(wet - s.wet) < 0.02 && Math.abs(snow - s.snow) < 0.02) return;
    s.wet = wet; s.snow = snow;
    s.grounds = weathered(wet, snow, s.map.id);
    s.bare = weathered(wet, 0, s.map.id);
  }
  private light(dt: number, sunDir: THREE.Vector3) {
    const u = this.u, scene = this.group.parent;
    this.lookAgain -= dt;
    if (scene && (!this.sun || this.lookAgain < 0)) {
      this.lookAgain = 3;
      this.sun = this.hemi = this.probe = null;
      scene.traverse((o) => {
        if (o instanceof THREE.DirectionalLight) this.sun ??= o;
        else if (o instanceof THREE.HemisphereLight) this.hemi ??= o;
        else if (o instanceof THREE.LightProbe) this.probe ??= o;
      });
    }
    u.uSunDir.value.copy(sunDir);
    if (this.sun) {
      if (u.uThermal.value > 0) u.uSunCol.value.setFromColor(this.sun.color).multiplyScalar(this.sun.intensity / Math.PI); else u.uSunCol.value.setFromColor(air.sun).multiplyScalar(1 / Math.PI);
      u.uSunM.value.copy(this.sun.shadow.matrix);
    }
    u.uSunOn.value = this.sun?.castShadow && u.uSunMap.value ? 1 : 0;
    if (this.probe) {
      this.probe.sh.getIrradianceAt(UP, u.uSky.value).multiplyScalar(this.probe.intensity / Math.PI);
      this.probe.sh.getIrradianceAt(DOWN, u.uGround.value).multiplyScalar(this.probe.intensity / Math.PI);
      u.uGround.value.max(_v.copy(u.uSky.value).multiplyScalar(0.12));
    } else if (this.hemi) {
      u.uSky.value.setFromColor(this.hemi.color).multiplyScalar(this.hemi.intensity / Math.PI);
      u.uGround.value.setFromColor(this.hemi.groundColor).multiplyScalar(this.hemi.intensity / Math.PI);
    }
    const fog = (scene as THREE.Scene | null)?.fog;
    if (fog instanceof THREE.FogExp2) { u.uFogCol.value.setFromColor(fog.color); u.uFogDen.value = fog.density; } else u.uFogDen.value = 0;
  }

  dispose() {
    const s = this.stage;
    this.group.removeFromParent();
    mainView.camera = null;
    mainView.trial = false;
    if (live.stage === s) live.stage = null;
    for (const d of [this.sprites, this.shade, this.under, s.rb, s.bits, s.gd, s.pk, s.ds, this.nuke, this.grab, this.shells, this.cables, this.border]) d?.dispose();
    this.prep.geometry.dispose();
    this.prep.material.dispose();
  }
}
