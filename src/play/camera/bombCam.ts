import { Vector3, type PerspectiveCamera } from 'three';
import { DEG, clamp, damp, lerp, smooth } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { ShellState, VehicleState, WorldState } from '../../core/types/state.ts';
import type { SimEvent, SurfaceKind } from '../../core/types/events.ts';
import { blastSize } from '../../battle/explosions.ts';
import { predictImpact } from '../../battle/ballistics.ts';
import { fallTime } from '../sights/bombsight.ts';
import { holdCourse } from '../input/holdCourse.ts';

const UP = new Vector3(0, 1, 0), back = new Vector3(), want = new Vector3(), target = new Vector3(), burst = new Vector3();
const STICK_S = 4, NEAR_M = 40;

const isStore = (s: ShellState) => s.def.velocity < 40;

export class BombCam {
  readonly hit = new Vector3();
  fallS = 0;
  speed = 0;
  altM = 0;
  readonly pos = new Vector3();
  private def: ShellDef | null = null;
  private id = -1;
  private hold = 0;
  private stand = 0;
  private lift = 0;
  private readonly at = new Vector3();
  private readonly eye = new Vector3();
  private readonly look = new Vector3();
  private readonly mark = new Vector3();
  /** From the hit back up the path. The last metres and near-vertical falls keep the last value, or the picture would swing round. */
  private el = 0;
  private readonly side = new Vector3(0, 0, 1);
  private marked = false;
  private surface: SurfaceKind | 'air' = 'dirt';

  open(w: WorldState, v: VehicleState, map: BattleMap, aim: Vector3) {
    let newest: ShellState | null = null, first: ShellState | null = null;
    for (const s of w.shells.values()) if (s.ownerId === v.id && isStore(s) && (!newest || s.age < newest.age)) newest = s;
    if (!newest) return false;
    let many = 0;
    for (const s of w.shells.values()) if (s.ownerId === v.id && s.def === newest.def && s.age < newest.age + STICK_S) { many++; if (!first || s.age > first.age) first = s; }
    this.id = first!.id;
    this.def = first!.def;
    this.hold = this.lift = 0;
    this.surface = 'dirt';
    this.stand = this.def.type === 'NUKE' ? NEAR_M : Math.max(NEAR_M, blastSize(this.def.tntKg).dustM * 1.6 + blastSize(this.def.tntKg).columnM * 0.5) * (1 + Math.min(0.5, (many - 1) * 0.06));
    const guided = this.def.guidance?.kind === 'laser', far = guided ? map.raycastTerrain(v.pos, aim, this.def.guidance!.rangeM) : -1;
    this.marked = far > 0;
    if (this.marked) this.mark.copy(v.pos).addScaledVector(aim, far);
    this.hit.copy(this.marked ? this.mark : first!.pos);
    this.fallS = 0;
    this.side.copy(first!.vel).setY(0).normalize().negate();
    this.track(first!, map, w.weather.wind);
    this.frame(1);
    return true;
  }
  update(w: WorldState, map: BattleMap, dt: number) {
    const s = this.id < 0 ? undefined : w.shells.get(this.id);
    if (s) this.track(s, map, w.weather.wind);
    else if (this.id >= 0) { this.id = -1; this.fallS = this.altM = 0; this.hold = this.def!.type === 'NUKE' ? 2.5 : blastSize(this.def!.tntKg).riseS + 1.2; if (this.at.distanceTo(this.hit) > this.stand) this.hit.copy(this.at); }
    else if ((this.hold -= dt) <= 0) return false;
    this.frame(1 - Math.exp(-7 * dt), dt);
    const floor = Math.max(map.height(this.eye.x, this.eye.z), map.waterLevel) + 4;
    this.pos.copy(this.eye).setY(Math.max(this.eye.y, floor));
    return true;
  }
  onEvent(e: SimEvent) {
    if (e.t !== 'explosion' || this.id < 0) return;
    if (burst.set(...e.pos).distanceTo(this.at) < Math.max(60, this.speed * 0.25)) { this.hit.copy(burst); this.surface = e.surface; }
  }
  private track(s: ShellState, map: BattleMap, wind: readonly [number, number]) {
    this.at.copy(s.pos);
    this.speed = s.vel.length();
    this.altM = Math.max(0, s.pos.y - Math.max(map.height(s.pos.x, s.pos.z), map.waterLevel));
    if (s.def.type === 'NUKE') { this.hit.set(s.pos.x + s.vel.x / 0.55, 0, s.pos.z + s.vel.z / 0.55); this.hit.y = Math.max(map.height(this.hit.x, this.hit.z), map.waterLevel); }
    else if (s.def.guidance) { if (this.marked) this.hit.copy(this.mark); else this.hit.copy(s.pos).addScaledVector(s.vel, 3); }
    else predictImpact(map, s.pos, s.vel, s.def, this.hit, 60, wind);
    this.fallS = s.def.type === 'NUKE' ? Math.max(0, (s.pos.y - this.hit.y) / Math.max(1, -s.vel.y)) : s.def.guidance ? s.pos.distanceTo(this.hit) / Math.max(1, this.speed) : fallTime(s.pos, s.vel, s.def, this.hit.y, wind);
  }
  private frame(k: number, dt = 0) {
    const { hit, at } = this, stand = this.id < 0 || this.def!.type === 'NUKE' ? this.stand : Math.max(this.stand, this.speed * 0.26), left = this.id < 0 ? 0 : at.distanceTo(hit), behind = 4 + this.def!.caliberMm * 0.013, far = ((left + behind) ** 2.4 + stand ** 2.4) ** (1 / 2.4);
    if (left > this.speed * 0.08) {
      const flat = Math.hypot(back.copy(at).sub(hit).divideScalar(left).x, back.z);
      this.el = Math.atan2(back.y, flat);
      if (flat > 0.3) this.side.set(back.x / flat, 0, back.z / flat);
    }
    const close = 1 - smooth(0, stand * 2.8, left), up = lerp(this.el, clamp(this.el, 20 * DEG, Math.max(34 * DEG, this.el * 0.7)), close);
    want.copy(this.side).multiplyScalar(Math.cos(up)).setY(Math.sin(up)).multiplyScalar(far).add(hit);
    want.x += this.side.z * behind * 0.4;
    want.y += behind * 0.25;
    want.z -= this.side.x * behind * 0.4;
    this.lift = damp(this.lift, this.id < 0 && this.surface !== 'air' ? blastSize(this.def!.tntKg, this.surface).columnM * 0.42 : 0, 2.2, dt);
    target.copy(hit).setY(hit.y + this.lift);
    if (left > 0) target.sub(want).normalize().addScaledVector(back.copy(at).sub(want).normalize(), 2.2 * smooth(0, stand * 0.9, left)).normalize().multiplyScalar(far).add(want);
    if (k === 1) { this.eye.copy(want); this.look.copy(target); return; }
    const lag = this.id < 0 ? 0 : 1;
    this.eye.addScaledVector(want.sub(this.eye), lerp(k * 0.25, 1, lag));
    this.look.lerp(target, k);
  }
  place(cam: PerspectiveCamera) {
    cam.position.copy(this.pos);
    cam.up.copy(UP);
    cam.lookAt(this.look);
    return 52;
  }
  fly(v: VehicleState, def: AirDef, map: BattleMap, throttle: number, out: ControlInput) {
    holdCourse(v, def, map, throttle, out);
    if (!this.marked || this.id < 0) return;
    const room = v.pos.y - Math.max(map.height(v.pos.x, v.pos.z), map.waterLevel);
    if (room < 180 + Math.max(0, -v.vel.y) * 4 || v.pos.distanceTo(this.mark) < v.vel.length() * 5) { this.marked = false; return; }
    out.aim.copy(this.mark).sub(v.pos).normalize();
  }
}
