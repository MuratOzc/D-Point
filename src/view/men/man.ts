import * as THREE from 'three';
import type { AirId, V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { ghost, viewer } from '../vehicles/lod.ts';
import { sunMap } from '../vehicles/air/sunmap.ts';
import { menMaterial } from './material.ts';
import { type Pose, Skeleton } from './pose.ts';
import { bonesOf, dress, type Face, freeze, loadMen, menReady, type Outfit } from './stock.ts';

export interface Seat {
  group: 'hull' | 'turret' | 'gun'; at: V3; yaw?: number; face: Face; outfit: Outfit; pose: Pose;
  tag?: string;
  seen?: 'inside' | 'outside';
  follow?: (p: Pose, s: VehicleState) => void;
}
const NEAR = 0.0125, LIVELY = 0.03, still = new WeakMap<Seat, THREE.BufferGeometry>();

class Bones extends THREE.Skeleton {
  readonly body: Skeleton;
  constructor(body: Skeleton) {
    super([]);
    this.body = body;
    const n = body.bones.at.length, size = Math.ceil(Math.sqrt(n * 4) / 4) * 4, data = new Float32Array(size * size * 4);
    data.set(body.matrices);
    this.boneMatrices = data;
    this.boneTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.FloatType);
    this.boneTexture.needsUpdate = true;
  }
  override update() {}
  send() { this.boneMatrices.set(this.body.matrices); this.boneTexture!.needsUpdate = true; }
}

export class Man {
  readonly root = new THREE.Group();
  readonly seat: Seat;
  private near: THREE.SkinnedMesh | null = null;
  private far: THREE.Mesh | null = null;
  private shadow: THREE.Mesh | null = null;
  private bones: Bones | null = null;
  private readonly cabin?: AirId;
  private readonly battle: () => boolean;
  private readonly seed = Math.random() * 100;
  private time = 0;
  private look = 0;
  private goal = 0;
  private turnAt = 1 + Math.random() * 5;
  private blink = 0;
  private blinkAt = Math.random() * 3;
  private glance = 0;
  constructor(seat: Seat, cabin: AirId | undefined, battle: () => boolean) {
    this.seat = seat;
    this.cabin = cabin;
    this.battle = battle;
    this.root.name = 'man';
    this.root.position.set(...seat.at);
    this.root.rotation.y = seat.yaw ?? 0;
    if (menReady()) this.build(); else void loadMen().then(() => { this.build(); }, () => {});
  }
  private build() {
    const { face, outfit, pose } = this.seat, body = new Skeleton(bonesOf(face)), mat = menMaterial(this.cabin);
    body.set(pose);
    let geo = still.get(this.seat);
    if (!geo) still.set(this.seat, (geo = freeze(dress(face, outfit, 1), body.matrices)));
    if (this.cabin) sunMap(this.cabin).cast(geo, this.root.position, this.root.rotation.y);
    this.bones = new Bones(body);
    this.near = new THREE.SkinnedMesh(dress(face, outfit, 0), mat);
    this.near.boundingSphere = this.near.geometry.boundingSphere!;
    if (!geo.boundingBox) geo.computeBoundingBox();
    this.near.boundingBox = geo.boundingBox!;
    this.near.bindMode = THREE.DetachedBindMode;
    this.near.bind(this.bones, new THREE.Matrix4());
    this.far = new THREE.Mesh(geo, mat);
    this.near.receiveShadow = this.far.receiveShadow = true;
    this.shadow = new THREE.Mesh(geo, ghost);
    this.shadow.castShadow = !this.cabin;
    this.near.name = 'man near';
    this.far.name = 'man far';
    this.near.visible = false;
    this.root.add(this.near, this.far, this.shadow);
  }
  update(s: VehicleState, dt: number, here: boolean) {
    this.root.visible = here;
    if (!here || !this.near || !this.far || !this.bones) return;
    const seen = this.battle() ? viewer.pos.distanceTo(this.root.getWorldPosition(_p)) / viewer.scale : 0, near = this.cabin !== undefined || seen < NEAR * (this.near.visible ? 1.1 : 1);
    this.near.visible = near;
    this.far.visible = !near;
    this.shadow!.visible = seen < LIVELY;
    if (!near) return;
    this.time += dt;
    if (this.time > this.turnAt) {
      this.goal = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 0.9;
      this.glance = this.goal * 0.35;
      this.turnAt = this.time + 2.5 + Math.random() * 6;
    }
    this.look += (this.goal - this.look) * (1 - Math.exp(-dt * 3.2));
    this.glance *= Math.exp(-dt * 1.4);
    if (this.time > this.blinkAt) { this.blink = 1; this.blinkAt = this.time + 2 + Math.random() * 4; }
    this.blink = Math.max(0, this.blink - dt * 6.5);
    const p: Pose = { ...this.seat.pose, look: (this.seat.pose.look ?? 0) + this.look, left: { ...this.seat.pose.left }, right: { ...this.seat.pose.right } };
    this.seat.follow?.(p, s);
    this.bones.body.set(p, Math.sin(this.time * 1.55 + this.seed), Math.sin(Math.min(1, this.blink) * Math.PI), this.glance);
    this.bones.send();
  }
  dispose() { this.bones?.boneTexture?.dispose(); }
}
const _p = new THREE.Vector3();
