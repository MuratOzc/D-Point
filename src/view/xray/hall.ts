import * as THREE from 'three';
import { Rng } from '../../core/math.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { Finish } from './finish.ts';
import { gpu } from './gpu.ts';
import { buildHall, type HallSize } from './hallBuild.ts';
import { signs } from './hallSigns.ts';
import * as P from './props.ts';
import type { Showpiece } from './showpiece.ts';
import { bakeNoise, daylightMaterial, floorMaterial, hallMaterial, moteMaterial, type FloorPlan } from './surfaces.ts';

let noise: THREE.WebGLRenderTarget | null = null;
export function forgetDirt(): void { noise = null; }
export const dirt = (): THREE.Texture => (noise ??= bakeNoise()).texture;

export class Hall {
  readonly scene = new THREE.Scene();
  readonly size: HallSize;
  readonly sun = new THREE.DirectionalLight(0xffdfb8, 7.5);
  readonly floor: THREE.Mesh;
  private readonly lamps: THREE.SpotLight[] = [];
  private readonly plan: FloorPlan;
  private readonly motes: THREE.Points;
  private readonly moteMat = moteMaterial();
  private readonly dressing = new THREE.Group();
  private readonly solidMat: THREE.MeshStandardMaterial;
  private readonly dayMat: THREE.ShaderMaterial;
  private readonly trash: { dispose(): void }[] = [];
  private env: THREE.WebGLRenderTarget | null = null;
  private readonly fill = new THREE.HemisphereLight(0xb9cbdc, 0x6f675a, 0);
  private guest: THREE.Object3D | null = null;
  private lit = false;

  constructor(size: HallSize, finish: Finish) {
    this.size = size;
    const { solid, day } = buildHall(size), { hw, hl, ridge } = size, n = dirt();
    this.solidMat = hallMaterial(n);
    this.dayMat = daylightMaterial(n);
    const g = solid.merged()!, d = day.merged()!;
    const walls = new THREE.Mesh(g, this.solidMat), glow = new THREE.Mesh(d, this.dayMat);
    walls.castShadow = walls.receiveShadow = true;
    this.plan = { bay: new THREE.Vector2(3, 6), blob: new THREE.Vector4(1.7, 3.4, 0.9, 0.6), marks: new THREE.Vector3(1.3, 0.5, 1), hall: new THREE.Vector2(hw, hl), mirror: 0 };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, hl * 2).rotateX(-Math.PI / 2), floorMaterial(n, finish.mirrorUniforms, this.plan));
    this.floor.receiveShadow = true;
    const sign = signs(size);
    this.sun.position.set(0.74, 0.62, 0.3).normalize().multiplyScalar(hw * 3.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    const reach = Math.hypot(hw, hl) * 0.98;
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach * 0.72, bottom: -reach * 0.72, near: hw * 1.2, far: hw * 6 });
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.radius = 2.4;
    this.sun.shadow.autoUpdate = false;
    this.scene.add(walls, glow, this.floor, sign, this.sun, this.sun.target, this.dressing);
    for (let i = 0; i < 2; i++) {
      const l = new THREE.SpotLight(0xffe9c8, 0, 0, 0.62, 0.75, 2);
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.normalBias = 0.03;
      l.shadow.bias = -0.0015;
      l.shadow.radius = 3;
      l.shadow.autoUpdate = false;
      this.lamps.push(l);
      this.scene.add(l, l.target);
    }
    const r = new Rng(31), pts = new Float32Array(700 * 3);
    for (let i = 0; i < pts.length; i += 3) { pts[i] = r.range(-1, 1); pts[i + 1] = r.next(); pts[i + 2] = r.range(-1, 1); }
    const mg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.motes = new THREE.Points(mg, this.moteMat);
    this.motes.frustumCulled = false;
    this.moteMat.uniforms.uBox.value.set(hw * 0.75, ridge * 0.6, hl * 0.6);
    this.scene.add(this.motes);
    this.trash.push(g, d, this.solidMat, this.dayMat, this.floor.geometry, this.floor.material as THREE.Material, sign.geometry, sign.material as THREE.Material, (sign.material as THREE.MeshStandardMaterial).map!, mg, this.moteMat);
    const gen = new THREE.PMREMGenerator(gpu());
    this.env = gen.fromScene(new THREE.Scene(), 0, 0.1, 10, { size: 256 });
    gen.dispose();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 2.1;
    this.scene.add(this.fill);
  }

  private probe() {
    const gen = new THREE.PMREMGenerator(gpu()), eye = { position: new THREE.Vector3(0, 1.7, 0), size: 256 }, blank = this.env!;
    this.motes.visible = false;
    this.sun.shadow.needsUpdate = true;
    this.fill.intensity = 1.1;
    const first = gen.fromScene(this.scene, 0, 0.1, this.size.hl * 4, eye);
    this.fill.intensity = 0;
    this.scene.environment = first.texture;
    this.scene.environmentIntensity = 1;
    this.env = gen.fromScene(this.scene, 0.012, 0.1, this.size.hl * 4, eye);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 2.1;
    blank.dispose();
    first.dispose();
    gen.dispose();
    this.motes.visible = true;
    (this.floor.material as THREE.MeshStandardMaterial).userData.uniforms.uMirror.value = 1;
  }

  receive(p: Showpiece) {
    if (!this.lit) { this.lit = true; this.probe(); }
    if (this.guest === p.rig.root) { if (!this.sun.shadow.map) for (const l of [this.sun, ...this.lamps]) l.shadow.needsUpdate = true; return; }
    this.guest?.removeFromParent();
    this.guest = p.rig.root;
    const { def } = p, air = def.kind === 'air', [w, h, l] = def.dims, hx = w / 2, hz = air ? l / 2 : p.half.z, s = new P.Shop(), glow = new P.Shop(), k = this.size.hw / 14;
    this.plan.bay.set(hx + (air ? 1.4 : 1.35), hz + (air ? 1.6 : 1.5));
    if (air) this.plan.blob.set(hx * 0.42, hz * 0.55, 0.34, hx * 0.42);
    else this.plan.blob.set(hx - 0.12, l / 2 - 0.35, 0.9, 0.42);
    if (def.kind === 'ground') this.plan.marks.set(def.running.gauge / 2, def.running.trackWidth, def.wheeled ? 0 : 1);
    else this.plan.marks.set(Math.max(0.9, w * 0.12), 0.24, 0);

    this.dressing.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); });
    this.dressing.clear();
    const lampAt: [V3, number][] = air ? [[[-hx * 0.9 - 2.8, 2.2, -hz * 0.05], 1], [[hx * 0.5 + 2.6, 2.5, hz * 0.62 + 1.2], 1]] : [[[-hx - 2.5, 2.35, -hz - 3.6], 1], [[hx + 2.5, 2.2, hz + 2.1], 1]];
    lampAt.forEach(([q, side], i) => {
      const yaw = Math.atan2(-q[0], -q[2] * 0.55), light = this.lamps[i]!;
      s.place([q[0], 0, q[2]], yaw, (v) => { P.tripodLamp(v, q[1]); });
      const from = glow.geos.length;
      glow.part = 30;
      for (const x of [-0.2, 0.2]) glow.box(0xffe9c4, [x, q[1] + 0.024, 0.1], [0.27, 0.2, 0.004], [0.22, 0, 0]);
      glow.move(from, new THREE.Matrix4().makeRotationY(yaw).setPosition(q[0], 0, q[2]));
      light.position.set(q[0] + Math.sin(yaw) * 0.22, q[1] + 0.02, q[2] + Math.cos(yaw) * 0.22);
      light.target.position.set(0, h * (air ? 0.62 : 0.32), side * 0.12 * hz);
      light.intensity = (air ? 190 : 170) * (i ? 0.62 : 1) * k ** 1.2;
      light.angle = air ? 0.85 : 0.72;
      light.distance = 34 * k;
      light.shadow.needsUpdate = true;
    });
    const near = hx + (air ? -hx * 0.45 : 0.9);
    s.place([near + 1.25, 0, hz * 0.34], -Math.PI / 2 - 0.2, (v) => { P.toolChest(v); });
    s.place([near + 0.75, 0, -hz * 0.42], 0.3, (v) => { P.trolleyJack(v); });
    const shells = def.weapons.flatMap((a) => (['bombs', 'nuke', 'atgm', 'aam', 'rockets'].includes(a.kind) ? [] : a.ammo.map((b) => b.shell)));
    const bomb = def.weapons.find((a) => a.kind === 'bombs' || a.kind === 'nuke')?.ammo[0]?.shell;
    if (air) {
      if (bomb) for (const i of [0, 1]) s.place([-hx * 0.42 - i * (0.9 + (bomb.caliberMm / 1000) * 1.4), 0, hz * 0.42 - i * 0.5], 0.32, (v) => { P.bombTrolley(v, bomb); });
      s.place([hx * 0.34 + 1.4, 0, hz * 0.2], 0.5, (v) => { P.steps(v, Math.min(2.6, h * 0.42)); });
      s.place([-hx * 0.3, 0, hz * 0.95], 0.5, (v) => { P.crate(v, 0.9, 0.42, 0.5, 0x6d7350); });
      if (shells.length) s.place([-hx * 0.3 - 1.1, 0, hz * 0.95 + 0.2], 0.35, (v) => { P.rounds(v, dedupe(shells), 5); });
    } else {
      const apfs = shells.some((a) => a.type === 'APFSDS');
      if (shells.some((a) => a.caliberMm > 15)) s.place([-hx - 1.5, 0, hz * 0.98], 0.36, (v) => { P.rounds(v, dedupe(shells), apfs ? 7.2 : 9.4); });
      s.place([-hx - 1.75, 0, hz * 0.98 - 1.25], 0.5, (v) => { P.crate(v, 1.15, 0.36, 0.5, 0x6d7350); });
      s.place([hx + 1.7, 0, hz * 0.95], -0.4, (v) => { P.wheelStack(v, def.kind === 'ground' ? def.running.wheelRadius : 0.4, def.kind === 'ground' ? def.running.trackWidth * 0.36 : 0.2, 3, 9); });
      s.place([hx + 1.15, 0, -hz * 0.98], 0.9, (v) => { P.jackStand(v); });
      s.place([hx + 1.62, 0, -hz * 0.9], 0.2, (v) => { P.jackStand(v); });
      s.place([-hx - 1.2, 0, -hz * 0.2], 1.2, (v) => { P.jerrycan(v); });
      s.place([-hx - 1.24, 0, -hz * 0.2 - 0.26], 1.05, (v) => { P.jerrycan(v); });
    }
    const solid = new THREE.Mesh(s.merged()!, this.solidMat), lit = new THREE.Mesh(glow.merged()!, this.dayMat);
    solid.castShadow = solid.receiveShadow = true;
    this.dressing.add(solid, lit);
    this.scene.add(p.rig.root);
    this.sun.shadow.needsUpdate = true;
  }
  reshade() { for (const l of [this.sun, ...this.lamps]) l.shadow.needsUpdate = true; }
  tick(time: number, h: number) {
    const u = this.moteMat.uniforms;
    u.uTime.value = time;
    u.uPx.value = h * 1.9;
    u.tSun.value = this.sun.shadow.map?.texture ?? null;
    u.uSunMat.value = this.sun.shadow.matrix;
    u.uSun.value.set(this.sun.color.r, this.sun.color.g, this.sun.color.b).multiplyScalar(this.sun.intensity);
    this.motes.visible = !!this.sun.shadow.map;
  }
  sleep() { for (const l of [this.sun, ...this.lamps]) { l.shadow.map?.dispose(); l.shadow.map = null; } }
  dispose() {
    this.dressing.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); });
    for (const t of this.trash) t.dispose();
    this.env?.dispose();
    for (const l of [this.sun, ...this.lamps]) { l.shadow.map?.dispose(); l.dispose(); }
  }
}
const dedupe = (list: ShellDef[]) => list.filter((a, i) => list.findIndex((b) => b.id === a.id || (b.type === a.type && b.caliberMm === a.caliberMm)) === i);
