import * as THREE from 'three';
import { ORDER } from '../order.ts';
import type { GameMap } from '../../../world/map.ts';
import { BANK, bankFront, ledgeEnd, SLUMP, slumped, type Ledge } from '../../../world/terrain/ledges.ts';
import type { Deck } from '../../../world/design/scatter.ts';

const TILE = 512, REACH = 1700, COLS = 7, STEP = 0.2, LID = 0.04, WING = 4.4;
interface Strip { ledge: Ledge; tile: THREE.Mesh<THREE.BufferGeometry>; from: number; down: boolean; }
interface Build { pos: number[]; up: number[]; at: number[]; index: number[]; strips: { ledge: Ledge; from: number }[]; x: number; z: number; }
const blank = (x = 0, z = 0): Build => ({ pos: [], up: [], at: [], index: [], strips: [], x, z });

export class LedgeView {
  readonly group = new THREE.Group();
  private readonly strips: Strip[] = [];
  private readonly lids: { id: number; tile: THREE.Mesh }[] = [];
  private readonly map: GameMap;
  private readonly material: THREE.Material;
  constructor(map: GameMap, material: THREE.Material) {
    this.map = map;
    this.material = material;
    this.group.name = 'ledges';
    const tiles = new Map<string, Build>();
    for (const l of map.ledges) {
      const i = Math.floor(l.prop.x / TILE), j = Math.floor(l.prop.z / TILE), key = `${i},${j}`;
      let b = tiles.get(key);
      if (!b) tiles.set(key, (b = blank((i + 0.5) * TILE, (j + 0.5) * TILE)));
      b.strips.push({ ledge: l, from: b.pos.length });
      this.sheet(l, b, false);
    }
    for (const b of tiles.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.up, 3));
      g.setAttribute('aFrom', new THREE.Float32BufferAttribute(b.at, 2));
      g.setIndex(b.index);
      const tile = new THREE.Mesh(g, material);
      tile.renderOrder = ORDER.ground;
      tile.receiveShadow = true;
      tile.userData.at = [b.x, b.z];
      this.group.add(tile);
      for (const s of b.strips) this.strips.push({ ledge: s.ledge, tile, from: s.from, down: false });
    }
    for (const d of map.decks) if (d.prop.kind === 'tunnel') for (const side of [1, -1] as const) {
      const tile = new THREE.Mesh(this.lid(d, side), material);
      tile.renderOrder = ORDER.ground;
      tile.receiveShadow = true;
      tile.userData.at = [d.x, d.z];
      this.group.add(tile);
      this.lids.push({ id: d.prop.id, tile });
    }
  }
  private lid(d: Deck, side: 1 | -1) {
    const half = d.width / 2, across = [0.001, half * 0.35, half * 0.7, half - 0.001, half + WING], pos: number[] = [], up: number[] = [], from: number[] = [], index: number[] = [], c = Math.cos(d.yaw), s = Math.sin(d.yaw);
    for (const u of [-d.length / 2, 0, d.length / 2]) for (const w of across) {
      const x = d.x + u * 0.999 * c + side * w * s, z = d.z - u * 0.999 * s + side * w * c, at = this.map.raised(x, z);
      pos.push(d.x + u * c + side * w * s, d.deckY + LID, d.z - u * s + side * w * c); up.push(0, 1, 0); from.push(at?.x ?? x, at?.z ?? z);
    }
    for (const i of [0, 5]) for (let k = i; k < i + 4; k++) index.push(...(side > 0 ? [k, k + 1, k + 5, k + 1, k + 6, k + 5] : [k, k + 5, k + 1, k + 1, k + 5, k + 6]));
    const g = new THREE.BufferGeometry();
    for (const [name, v, n] of [['position', pos, 3], ['normal', up, 3], ['aFrom', from, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, n));
    g.setIndex(index);
    return g;
  }
  private sheet(l: Ledge, b: Build, down: boolean) {
    const { map } = this, bare = (x: number, z: number) => map.height(x, z, -Infinity), X = (u: number, w: number) => l.prop.x + u * l.cos + w * l.sin, Z = (u: number, w: number) => l.prop.z - u * l.sin + w * l.cos;
    const put = (u: number, y: number, w: number, n: readonly [number, number, number], from: readonly [number, number]) => {
      const q = Math.hypot(n[0], n[1], n[2]);
      b.pos.push(X(u, w), y, Z(u, w));
      b.up.push((n[0] * l.cos + n[2] * l.sin) / q, n[1] / q, (n[2] * l.cos - n[0] * l.sin) / q);
      b.at.push(X(from[0], from[1]), Z(from[0], from[1]));
    };
    const o = b.pos.length / 3, u0 = -ledgeEnd(l, -1), u1 = ledgeEnd(l, 1), UP = [0, 1, 0] as const;
    let y = 0, w = 0, tilt = 0;
    const edge = (u: number) => {
      y = Math.min(l.cap, bare(X(u, -l.depth), Z(u, -l.depth)));
      w = down ? -SLUMP[0] : 0;
      tilt = down ? (y - l.foot) / (SLUMP[1] - SLUMP[0]) : 0;
      while (w < l.depth && bare(X(u, -w), Z(u, -w)) < y - 0.015) w += STEP;
    };
    for (let c = 0; c < COLS; c++) {
      const u = u0 + ((u1 - u0) * c) / (COLS - 1);
      edge(u);
      const back = [u, -w - 0.9] as const, brow = down ? SLUMP[0] : -w;
      put(u, down ? l.foot - 0.05 : y, down ? SLUMP[1] : 0, [0, 1, tilt], back);
      put(u, y + 0.01, brow, [0, 1, tilt / 2], down ? back : [u, -w]);
      put(u, Math.min(y, bare(X(u, -w - 0.4), Z(u, -w - 0.4))) - 0.08, -w - 0.4, UP, [u, -w - 0.4]);
      if (c < COLS - 1) for (const r of [0, 1]) { const a = o + c * 3 + r, d = a + 3; b.index.push(a, d, d + 1, a, d + 1, a + 1); }
    }
    for (const k of [-1, 1] as const) {
      const u = k > 0 ? u1 : u0, p = b.pos.length / 3;
      edge(u);
      const back = [u, -w - 0.9] as const;
      if (!l.free[k > 0 ? 1 : 0]) {
        for (const v of [0, w / 2, w]) { put(u, v < w ? y : y + 0.01, -v, [k, 0, 0], back); put(u, down ? y : bare(X(u, -v), Z(u, -v)) - 0.1, -v, [k, 0, 0], back); }
        for (const a of [p, p + 2]) if (k > 0) b.index.push(a, a + 1, a + 3, a, a + 3, a + 2); else b.index.push(a, a + 3, a + 1, a, a + 2, a + 3);
        continue;
      }
      const hz = l.prop.half[2], front = bankFront(l), most = l.cap - l.foot + 0.6, side = Math.PI / 2;
      const rays = down ? [-w, SLUMP[0], SLUMP[0] * 0.6, SLUMP[0] * 0.2, SLUMP[1] * 0.4, SLUMP[1]].map((v) => [v, 0] as const) : ([[-w, 0], [-w * 0.6 - hz * 0.4, 0], [-hz, 0], [-hz, 0.5], [-hz, 1], [-hz, side]] as const);
      for (const [v, turn] of rays) {
        const du = (k * Math.cos(turn)) / BANK, dw = Math.sin(turn) / front, top = down ? slumped(l, y, v) : y;
        let d = 0;
        while (d < most && top - d > bare(X(u + du * d, v + dw * d), Z(u + du * d, v + dw * d)) - 0.06) d += 0.1;
        const n = [k * BANK * Math.cos(turn), 1, BANK * Math.sin(turn) + (v > SLUMP[0] ? tilt : 0)] as const;
        put(u, top, v, n, back);
        put(u + du * d, top - d, v + dw * d, n, [u + du * d, back[1]]);
      }
      for (let r = 0; r < rays.length - 1; r++) { const a = p + r * 2; if (k > 0) b.index.push(a, a + 2, a + 3, a, a + 3, a + 1); else b.index.push(a, a + 3, a + 2, a, a + 1, a + 3); }
    }
  }
  update(camera: THREE.PerspectiveCamera) {
    const reach = REACH * Math.max(1, 0.6 / Math.tan((camera.fov * Math.PI) / 360)) + TILE * 0.7, changed: Ledge[] = [];
    for (const t of this.group.children) { const [x, z] = t.userData.at as [number, number]; t.visible = Math.hypot(x - camera.position.x, z - camera.position.z) < reach; }
    for (const l of this.lids) if (this.map.fallen(l.id)) l.tile.visible = false;
    for (const s of this.strips) {
      const down = this.map.fallen(s.ledge.prop.id);
      if (down === s.down) continue;
      s.down = down;
      const b = blank();
      this.sheet(s.ledge, b, down);
      for (const [name, v] of [['position', b.pos], ['normal', b.up]] as const) {
        const a = s.tile.geometry.getAttribute(name) as THREE.BufferAttribute;
        a.array.set(v, s.from);
        a.addUpdateRange(s.from, v.length);
        a.needsUpdate = true;
      }
      changed.push(s.ledge);
    }
    return changed;
  }
  dispose() {
    for (const t of this.group.children) (t as THREE.Mesh).geometry.dispose();
    this.material.dispose();
  }
}
