import * as THREE from 'three';
import { Crowd } from '../../../gpu/crowd.ts';
import type { GameMap } from '../../../../world/map.ts';
import type { Quality } from '../../../gpu/quality.ts';
import { hash01 } from '../../plants/forest.ts';

export class Icicles {
  readonly mesh: Crowd;
  private readonly far: number;
  private readonly at: { x: number; z: number; from: number; to: number }[] = [];
  private readonly by = new Map<number, number>();
  constructor(map: GameMap, q: Quality) {
    const rows: { id: number; pos: number[]; nor: number[] }[] = [];
    for (const b of map.buildings ?? []) {
      const { cells, planes } = b.shape, cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), from = rows.length;
      cells.forEach((cell, i) => {
        const f = cell.form;
        if (f.t !== 'roof' || f.q0 > 0) return;
        const p = planes[f.plane], slope = p.rise / p.run, row = { id: b.first + i, pos: [] as number[], nor: [] as number[] };
        if (slope < 0.25) return;
        const y = b.y + p.o[1] - p.over * slope + 0.02, l0 = f.f0 * p.length, l1 = f.f1 * p.length, thick = hash01(row.id, 1);
        for (let s = l0 + 0.06, k = 0; s < l1; s += 0.13 + 0.42 * hash01(row.id, 100 + k) * (1.4 - thick), k++) {
          const long = 0.06 + 0.62 * hash01(row.id, 200 + k) ** 3 * (0.35 + thick), r = 0.011 + long * 0.035, u = p.o[0] + p.u[0] * s + p.n[0] * (p.over - 0.03), v = p.o[2] + p.u[1] * s + p.n[1] * (p.over - 0.03), x = b.x + u * cs + v * sn, z = b.z - u * sn + v * cs;
          for (let e = 0; e < 3; e++) {
            const a = (e / 3) * Math.PI * 2 + k, c = a + (Math.PI * 2) / 3;
            row.pos.push(x + Math.cos(c) * r, y, z + Math.sin(c) * r, x + Math.cos(a) * r, y, z + Math.sin(a) * r, x, y - long, z);
            for (const t of [c, a, (a + c) / 2]) row.nor.push(Math.cos(t), 0, Math.sin(t));
          }
        }
        if (row.pos.length) { this.by.set(row.id, rows.length); rows.push(row); }
      });
      if (rows.length > from) this.at.push({ x: b.x, z: b.z, from, to: rows.length });
    }
    this.far = q.tier === 'low' ? 45 : 90;
    this.mesh = new Crowd(Math.max(1, rows.length), rows.reduce((n, r) => n + r.pos.length / 3, 0) + 3, 0, new THREE.MeshStandardMaterial({ color: new THREE.Color(0.50, 0.61, 0.68), roughness: 0.12, metalness: 0 }));
    for (const r of rows) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(r.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(r.nor.map((v) => Math.round(v * 127))), 3, true));
      this.mesh.addInstance(this.mesh.addGeometry(g));
      g.dispose();
    }
  }
  private readonly gone = new Set<number>();
  lost(id: number) { const i = this.by.get(id); if (i !== undefined) this.gone.add(i); }
  update(camera: THREE.PerspectiveCamera) {
    const zoom = Math.max(1, Math.tan((62 * Math.PI) / 360) / Math.tan((camera.fov * Math.PI) / 360));
    let any = false;
    for (const b of this.at) {
      const near = Math.hypot(b.x - camera.position.x, b.z - camera.position.z) < this.far * zoom;
      any ||= near;
      for (let i = b.from; i < b.to; i++) this.mesh.setVisibleAt(i, near && !this.gone.has(i));
    }
    this.mesh.visible = any;
  }
  dispose() { this.mesh.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
