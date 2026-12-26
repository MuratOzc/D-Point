import * as THREE from 'three';
import type { VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { Dress, VehicleLook, VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { airMarks, airSkin } from '../vehicles/air/skins.ts';
import { createRig, getModel } from '../vehicles/index.ts';
import { makeMaterials, paintMaterial, type VehicleRig } from '../vehicles/kit.ts';
import { restOn } from '../vehicles/rest.ts';
import { artTexture } from '../vehicles/look/decal.ts';
import { sheet } from '../vehicles/look/leaves.ts';
import { sheets } from '../men/stock.ts';
import { skinMap } from '../vehicles/skin.ts';
import { stillState } from './subject.ts';

const SHARED = ['cA', 'cB', 'cC', 'cW', 'camo', 'share', 'wash', 'seed', 'wide'];
/** A vehicle parked for display, painted with materials of its own so the battle renderer's shadow set-up never reaches it. */
export class Showpiece {
  readonly def: VehicleDef;
  readonly rig: VehicleRig;
  readonly half = new THREE.Vector3();
  readonly centre = new THREE.Vector3();
  private readonly state: VehicleState;
  private readonly mine = new Set<THREE.Material>();
  private wears = '0|null';
  constructor(id: VehicleId) {
    const def = this.def = getDef(id);
    this.rig = createRig(id, undefined, def.kind === 'ground' && def.skis ? 'snow' : 'temperate');
    this.state = stillState(def, def.kind === 'air' ? def.gearHeight : 0);
    this.state.gearDown = true;
    if (def.kind === 'ground') { this.state.turretYaw = def.turret.yawLimit ? 0 : -0.16; this.state.gunPitch = 0.035; }
    else { const rest = restOn(def, this.rig, this.state); this.state.pos.y = rest.y; this.state.quat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), rest.pitch); }
    this.repaint();
    this.rig.update(this.state, 0);
    this.rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.rig.root), [w, h, l] = def.dims;
    if (!Number.isFinite(box.min.x)) box.set(new THREE.Vector3(-w / 2, 0, -l / 2), new THREE.Vector3(w / 2, h, l / 2));
    box.getSize(this.half).multiplyScalar(0.5);
    box.getCenter(this.centre);
  }
  private repaint() {
    const { def } = this, air = def.kind === 'air', swap = new Map<THREE.Material, THREE.Material>();
    const fresh: Record<string, THREE.Material> = { ...makeMaterials({ ...def.paint, dirt: air ? 0.08 : 0.5, wear: air ? 0.25 : 0.7 }), ...getModel(def.id).materials?.(def, false) };
    const own = (key: string, was: THREE.Material): THREE.Material => {
      const u = was.userData.uniforms as Record<string, THREE.IUniform> | undefined;
      if (air || !u?.cA || !(was instanceof THREE.MeshStandardMaterial)) {
        const m = fresh[key] ?? fresh.paint, mine = m.userData.uniforms as Record<string, THREE.IUniform> | undefined;
        if (u && mine) for (const k of SHARED) if (u[k] && mine[k]) mine[k].value = u[k].value;
        return m;
      }
      const m = paintMaterial({ base: 0, camo: [0, 0], roughness: was.roughness, metal: was.metalness }), mine = m.userData.uniforms as Record<string, THREE.IUniform>;
      for (const [k, v] of Object.entries(u)) if (mine[k]) mine[k].value = v.value;
      return m;
    };
    this.rig.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.mat) return;
      const was = o.material as THREE.Material, key = String(o.userData.mat);
      let m = swap.get(was);
      if (!m) { m = own(key, was); swap.set(was, m); }
      o.material = m;
      this.mine.add(m);
      if (key === 'blur' || key === 'burn') o.visible = false;
      if (m.transparent) o.castShadow = false;
    });
  }
  pictures(look: Dress): THREE.Texture[] {
    const { def } = this, list: THREE.Texture[] = [skinMap.value, ...Object.values(sheets).map((s) => s.value)];
    if (def.kind === 'air') { const { skin, form } = airSkin(def.id); list.push(skin.value, form.value, airMarks().value); }
    if (look.foliage) list.push(sheet);
    if (look.decal) list.push(artTexture(look.decal));
    return list;
  }
  setLook(look: VehicleLook) {
    const key = `${look.foliage}|${look.decal}`;
    if (key === this.wears) return this.rig.setLook(look);
    this.wears = key;
    this.rig.setLook(look, true);
    this.show(false);
    this.rig.root.updateMatrixWorld(true);
    return true;
  }
  reveal() { this.show(true); }
  private show(on: boolean) { this.rig.root.traverse((o) => { if (o.userData.look) o.visible = on; }); }
  dispose() {
    this.rig.dispose();
    for (const m of this.mine) m.dispose();
  }
}
