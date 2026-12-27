import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { clamp, lerp } from '../../core/math.ts';

const DROP_S = 1.9, HURRY = 5, CLEAR_M = 4, STEEP = 0.72;
const UP = new Vector3(0, 1, 0), soft = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const off = new Vector3(), end = new Vector3(), turn = new Quaternion(), face = new Quaternion(), m = new Matrix4();

/** From above the land down to the own vehicle: the way left shrinks by the same share in the same time, so the speed looks even. */
export class Drop {
  on = false;
  /** Far enough above that nothing is close to the camera. */
  high = false;
  private t = 0;
  private rate = 1;
  private fov = 38;
  private readonly from = new Vector3();
  private readonly quat = new Quaternion();

  begin(cam: PerspectiveCamera, fov: number) {
    this.on = this.high = true;
    this.t = 0;
    this.rate = 1;
    this.fov = fov;
    this.from.copy(cam.position);
    this.quat.copy(cam.quaternion);
  }
  hurry() { this.rate = HURRY; }
  stop() { this.on = this.high = false; }
  /** Moves a camera that already stands where the drop ends back to where the drop is now. */
  apply(cam: PerspectiveCamera, body: Vector3 | null, fov: number, dt: number, height: (x: number, z: number) => number): number {
    if (!this.on) return fov;
    if (!body) { cam.position.copy(this.from); cam.quaternion.copy(this.quat); return this.fov; }
    this.t += (dt * this.rate) / DROP_S;
    if (this.t >= 1) { this.stop(); return fov; }
    const { t } = this, far = this.from.distanceTo(cam.position), a = Math.log(Math.max(far, 10) / 5), left = Math.max(0, Math.exp(-a * soft(0, 1, t)) - Math.exp(-a)) / (1 - Math.exp(-a));
    this.high = left * far > 60;
    end.copy(cam.position);
    face.copy(cam.quaternion);
    off.copy(this.from).sub(end);
    cam.position.set(end.x + off.x * left, end.y + off.y * left ** STEEP, end.z + off.z * left);
    cam.position.y = Math.max(cam.position.y, lerp(end.y, height(cam.position.x, cam.position.z) + CLEAR_M, clamp(left * far / 30, 0, 1)));
    turn.setFromRotationMatrix(m.lookAt(cam.position, body, UP));
    cam.quaternion.copy(this.quat).slerp(turn, soft(0, 0.55, t)).slerp(face, soft(0.55, 1, t));
    return lerp(this.fov, fov, soft(0.3, 1, t));
  }
}
