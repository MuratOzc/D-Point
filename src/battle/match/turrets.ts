import { Vector3 } from 'three';
import { DEG, clamp, v3 } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { leadPoint } from '../ballistics.ts';
import { blameOf, emit, isAir, type Core, type VehRt } from './core.ts';
import { stanceOf } from './film.ts';
import { launch } from './shells.ts';

const from = new Vector3(), axis = new Vector3(), to = new Vector3(), aim = new Vector3(), vel = new Vector3();
const BURST_S = 1.3, PAUSE_S = 0.9, ERROR_MRAD = 11;

export function stepTurrets(c: Core, rt: VehRt, dt: number): void {
  const def = rt.def as AirDef, { v } = rt;
  if (!def.turrets?.length || v.grounded) return;
  while (rt.turrets.length < def.turrets.length) rt.turrets.push({ target: -1, cool: 0, burst: 0, scan: c.rng.range(0, 0.3) });
  const gunners: number[] = [];
  def.crew.forEach((m, i) => { if (m.role === 'tailgunner') gunners.push(i); });
  def.turrets.forEach((t, i) => {
    const st = rt.turrets[i]!, g = gunners.length ? gunners[i % gunners.length]! : -1;
    if (g >= 0 && v.crew[g]!.hp <= 0) return;
    from.set(t.pivot[0], t.pivot[1], t.pivot[2]).applyQuaternion(v.quat).add(v.pos);
    axis.set(t.dir[0], t.dir[1], t.dir[2]).normalize().applyQuaternion(v.quat);
    st.scan -= dt;
    if (st.scan <= 0) {
      st.scan = 0.3;
      st.target = -1;
      let near = t.rangeM;
      for (const e of c.vehs.values()) {
        if (e.dead || !isAir(e.def) || e.v.team === v.team || e.v.grounded) continue;
        const r = to.copy(e.v.pos).sub(from).length();
        if (r < near && to.angleTo(axis) < t.arcDeg * DEG) { near = r; st.target = e.v.id; }
      }
    }
    st.cool -= dt;
    st.burst -= dt;
    if (st.burst < -PAUSE_S) st.burst = BURST_S * c.rng.range(0.7, 1.3);
    const e = st.target < 0 ? undefined : c.vehs.get(st.target);
    if (!e || e.dead || st.burst < 0) { st.cool = Math.max(st.cool, 0); return; }
    const gap = 60 / t.rpm;
    let shot = false;
    for (let k = 0; st.cool <= 0 && k < 2; k++) {
      leadPoint(from, v.vel, e.v.pos, e.v.vel, t.shell, aim).sub(from).normalize();
      if (aim.angleTo(axis) > (t.arcDeg + 4) * DEG) return;
      const s = ERROR_MRAD / 1000;
      aim.x += c.rng.gauss() * s; aim.y += c.rng.gauss() * s; aim.z += c.rng.gauss() * s;
      vel.copy(aim.normalize()).multiplyScalar(t.shell.velocity).add(v.vel);
      launch(c, { shell: t.shell, by: blameOf(v, t.shell.name), pos: from, vel, advance: clamp(-st.cool, 0, dt), shot: { stance: stanceOf(v, v.vel), weapon: def.weapons.length + i, look: v.look } });
      st.cool += gap;
      if (!shot) emit(c, { t: 'shot', vehicleId: v.id, weapon: def.weapons.length + i, shell: t.shell, pos: v3(from), dir: v3(aim) });
      shot = true;
    }
  });
}
