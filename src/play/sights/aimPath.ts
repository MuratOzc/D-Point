import { Vector3 } from 'three';
import { DEG, clamp, invLerp } from '../../core/math.ts';

const REACH = 80 * DEG, NODE = 5 * DEG;
const UP = new Vector3(0, 1, 0), RIGHT = new Vector3(1, 0, 0), axis = new Vector3();

export function swing(v: Vector3, to: Vector3, angle: number): Vector3 {
  axis.crossVectors(v, to);
  if (axis.lengthSq() < 1e-10) axis.copy(Math.abs(v.y) < 0.9 ? UP : RIGHT).addScaledVector(v, -(Math.abs(v.y) < 0.9 ? v.y : v.x));
  return v.applyAxisAngle(axis.normalize(), angle);
}

export class AimPath {
  private readonly nodes = [new Vector3(0, 0, 1)];
  private readonly next = new Vector3();

  reset(aim: Vector3) { this.nodes.length = 0; this.nodes.push(aim.clone()); }

  private length(nose: Vector3) {
    let sum = nose.angleTo(this.nodes[0]);
    for (let i = 1; i < this.nodes.length; i++) sum += this.nodes[i - 1].angleTo(this.nodes[i]);
    return sum;
  }
  extend(nose: Vector3, aim: Vector3, to: Vector3, slack = 90 * DEG, limit = 175 * DEG) {
    const { nodes, next } = this, step = aim.angleTo(to);
    if (step < 1e-6) return;
    const last = nodes[nodes.length - 1], prev = nodes.length > 1 ? nodes[nodes.length - 2] : nose, ahead = this.length(nose);
    if (prev.angleTo(to) > prev.angleTo(aim)) { const k = (1 - invLerp(slack, limit, ahead + step * 0.5)) ** 2; next.copy(aim); if (k > 0) swing(next, to, step * k); aim.copy(next); } else aim.copy(to);
    if (nodes.length > 1 && prev.angleTo(aim) < NODE) last.copy(aim); else nodes.push(aim.clone());
    this.straighten(nose);
  }
  private straighten(nose: Vector3) {
    const { nodes } = this, end = nodes[nodes.length - 1];
    let run = 0;
    for (let i = nodes.length - 1, cut = nodes.length - 1; i >= 0; i--) {
      const from = i > 0 ? nodes[i - 1] : nose;
      run += from.angleTo(nodes[i]);
      if (run > 12 * DEG && from.angleTo(end) < run * 0.72) cut = i;
      if (i === 0 && cut < nodes.length - 1) nodes.splice(cut, nodes.length - 1 - cut);
    }
  }
  follow(nose: Vector3, out: Vector3) {
    const { nodes } = this;
    while (nodes.length > 1 && nose.angleTo(nodes[1]) < REACH) nodes.shift();
    out.copy(nodes[0]);
    if (nodes.length < 2) return out;
    const a = nose.angleTo(nodes[0]), b = nose.angleTo(nodes[1]);
    return b > a ? swing(out, nodes[1], nodes[0].angleTo(nodes[1]) * clamp((REACH - a) / (b - a), 0, 1)) : out;
  }
}
