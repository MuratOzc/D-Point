import * as THREE from 'three';

function only(g: THREE.BufferGeometry, index: readonly number[]) {
  const out = new THREE.BufferGeometry(), place = new Map<number, number>();
  for (const i of index) if (!place.has(i)) place.set(i, place.size);
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = a.itemSize, from = a.array, to = new (from.constructor as new (length: number) => typeof from)(place.size * n);
    for (const [i, k] of place) for (let c = 0; c < n; c++) to[k * n + c] = from[i * n + c];
    out.setAttribute(name, new THREE.BufferAttribute(to, n, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(Uint32Array.from(index, (i) => place.get(i)!), 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
export function split(g: THREE.BufferGeometry, high: number): [below: THREE.BufferGeometry, rest: THREE.BufferGeometry] {
  const pos = g.getAttribute('position'), ix = g.index!, up = Int32Array.from({ length: pos.count }, (_, i) => i), same = new Map<string, number>(), top = new Float32Array(pos.count).fill(-Infinity);
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < pos.count; i++) { const k = `${Math.round(pos.getX(i) * 500)},${Math.round(pos.getY(i) * 500)},${Math.round(pos.getZ(i) * 500)}`, o = same.get(k); if (o === undefined) same.set(k, i); else up[root(i)] = root(o); }
  for (let i = 0; i < ix.count; i += 3) { up[root(ix.getX(i))] = root(ix.getX(i + 1)); up[root(ix.getX(i + 1))] = root(ix.getX(i + 2)); }
  for (let i = 0; i < pos.count; i++) { const r = root(i); top[r] = Math.max(top[r], pos.getY(i)); }
  const lists: [number[], number[]] = [[], []];
  for (let i = 0; i < ix.count; i += 3) lists[top[root(ix.getX(i))]! < high + 0.02 ? 0 : 1].push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2));
  return lists.map((l) => only(g, l)) as [THREE.BufferGeometry, THREE.BufferGeometry];
}
export function floored(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), ix = g.index!, { min, max } = g.boundingBox!, roof: number[] = [];
  for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] as const; if (t.every((k) => pos.getY(k) > max.y - 0.15 && nor.getY(k) > 0.5)) roof.push(t[0], t[2], t[1]); }
  const low = only(g, roof), p = low.getAttribute('position'), n = low.getAttribute('normal'), tan = low.getAttribute('aTan').array as Int8Array, count = pos.count, out = new THREE.BufferGeometry();
  for (let i = 0; i < p.count; i++) { p.setY(i, min.y + max.y - p.getY(i) + 0.08); n.setY(i, -n.getY(i)); tan[i * 4 + 3] = -tan[i * 4 + 3]; }
  for (const [name, a] of Object.entries(g.attributes)) {
    const from = a.array, more = low.getAttribute(name).array, to = new (from.constructor as new (length: number) => typeof from)(from.length + more.length);
    to.set(from); to.set(more, from.length);
    out.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(Uint32Array.from([...ix.array, ...[...low.index!.array].map((k) => k + count)]), 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}
