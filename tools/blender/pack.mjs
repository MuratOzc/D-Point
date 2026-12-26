// node tools/blender/pack.mjs in.glb out.glb [--lods 1,0.35,0.1 | --tris 20000,6000,1500] [--err 0.03] [--keep name,name]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const ratios = opt('lods', null)?.split(',').map(Number), counts = opt('tris', null)?.split(',').map(Number), err = Number(opt('err', 0.03)), keep = new Set((opt('keep', '') || '').split(',').filter(Boolean));
const [src, out] = args;
if (!src || !out) { console.log('usage: pack.mjs in.glb out.glb [--lods 1,0.35,0.1 | --tris 20000,6000,1500] [--err 0.03] [--keep part,part]'); process.exit(2); }
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const file = readFileSync(src), jsonLength = file.readUInt32LE(12), g = JSON.parse(file.subarray(20, 20 + jsonLength).toString()), bin = file.subarray(28 + jsonLength);
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, MAX = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
function read(i, as = Float32Array) {
  const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = COMP[a.componentType], n = SIZE[a.type], step = v.byteStride ?? T.BYTES_PER_ELEMENT * n, at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), o = new as(a.count * n), d = new DataView(bin.buffer, bin.byteOffset);
  const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], k = a.normalized ? 1 / MAX[a.componentType] : 1;
  for (let e = 0; e < a.count; e++) for (let c = 0; c < n; c++) o[e * n + c] = d[get](at + e * step + c * T.BYTES_PER_ELEMENT, true) * k;
  return { data: o, n, count: a.count };
}
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
const parts = [], views = [], accessors = [];
let size = 0, plain = 0;
const push = (b) => { const o = size, p = pad(Buffer.from(b)); parts.push(p); size += p.length; return o; };
function stream(raw, enc, count, stride, mode, filter, target) {
  views.push({ buffer: 1, byteOffset: plain, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: push(enc), byteLength: enc.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } });
  plain += (count * stride + 3) & ~3;
  return views.length - 1;
}
function simplify(pos, index, target) {
  const map = new Map(), first = new Uint32Array(pos.length / 3);
  for (let i = 0; i < first.length; i++) { const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`; const f = map.get(k); if (f === undefined) { map.set(k, i); first[i] = i; } else first[i] = f; }
  const [r, e] = MeshoptSimplifier.simplify(index, pos, 3, Math.max(3, Math.floor(target / 3) * 3), err);
  if (r.length <= target * 1.4) return [r, e];
  const w = index.map((i) => first[i]), [q, e2] = MeshoptSimplifier.simplify(w, pos, 3, Math.max(3, Math.floor(target / 3) * 3), err * 2);
  return q.length < r.length ? [q, e2] : [r, e];
}
function write(attrs, index) {
  const used = new Map(), idx = new Uint32Array(index.length);
  index.forEach((v, i) => { let n = used.get(v); if (n === undefined) used.set(v, (n = used.size)); idx[i] = n; });
  const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true), old = new Uint32Array(count);
  for (const [v, n] of used) old[remap[n]] = v;
  const attributes = {};
  for (const [name, a] of Object.entries(attrs)) {
    const pick = new Float32Array(count * a.n);
    for (let i = 0; i < count; i++) for (let c = 0; c < a.n; c++) pick[i * a.n + c] = a.data[old[i] * a.n + c];
    let raw, stride, type = `VEC${a.n}`, componentType, normalized, filter, extra = {};
    if (name === 'NORMAL' || name === 'TANGENT') {
      const four = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) { const l = Math.hypot(pick[i * a.n], pick[i * a.n + 1], pick[i * a.n + 2]) || 1; for (let c = 0; c < 3; c++) four[i * 4 + c] = pick[i * a.n + c] / l; four[i * 4 + 3] = a.n === 4 ? pick[i * 4 + 3] : 0; }
      raw = MeshoptEncoder.encodeFilterOct(four, count, 4, 8); stride = 4; componentType = 5120; normalized = true; filter = 'OCTAHEDRAL';
    } else if (name.startsWith('COLOR')) {
      const four = new Uint8Array(count * 4).fill(255);
      for (let i = 0; i < count; i++) for (let c = 0; c < a.n; c++) four[i * 4 + c] = Math.round(Math.min(1, Math.max(0, pick[i * a.n + c])) * 255);
      raw = four; stride = 4; componentType = 5121; normalized = true; type = 'VEC4';
    } else {
      raw = MeshoptEncoder.encodeFilterExp(pick, count, a.n * 4, name === 'POSITION' ? 15 : 14); stride = a.n * 4; componentType = 5126; filter = 'EXPONENTIAL';
      if (name === 'POSITION') { const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pick.length; i++) { min[i % 3] = Math.min(min[i % 3], pick[i]); max[i % 3] = Math.max(max[i % 3], pick[i]); } extra = { min, max }; }
    }
    const view = stream(raw, MeshoptEncoder.encodeGltfBuffer(bytes(raw), count, stride, 'ATTRIBUTES'), count, stride, 'ATTRIBUTES', filter, 34962);
    accessors.push({ bufferView: view, componentType, count, type, ...(normalized ? { normalized } : {}), ...extra });
    attributes[name] = accessors.length - 1;
  }
  const short = count < 65535, raw = short ? Uint16Array.from(idx) : idx, w = short ? 2 : 4;
  const view = stream(raw, MeshoptEncoder.encodeGltfBuffer(bytes(raw), idx.length, w, 'TRIANGLES'), idx.length, w, 'TRIANGLES', null, 34963);
  accessors.push({ bufferView: view, componentType: short ? 5123 : 5125, count: idx.length, type: 'SCALAR' });
  return { attributes, indices: accessors.length - 1 };
}

const nodes = [], meshes = [], report = [], want = counts?.length ?? ratios?.length ?? 1, handmade = new Set(g.nodes.map((n) => /^(.*)_lod\d+$/.exec(n.name ?? '')?.[1]).filter(Boolean));
const world = (i, m = [0, 0, 0]) => { const p = g.nodes.findIndex((n) => n.children?.includes(i)), t = g.nodes[i].translation ?? [0, 0, 0], s = m.map((v, k) => v + t[k]); return p < 0 ? s : world(p, s); };
g.nodes.forEach((n, i) => {
  if (n.mesh === undefined) return;
  if (n.rotation || n.scale || n.matrix) throw new Error(`${n.name}: apply rotation and scale before exporting`);
  const name = n.name ?? `part${i}`, own = /_lod\d+$/.test(name) || handmade.has(name) || keep.has(name), prims = g.meshes[n.mesh].primitives.map((p) => {
    const attrs = {};
    for (const [k, a] of Object.entries(p.attributes)) if (k === 'POSITION' || k === 'NORMAL' || k === 'TANGENT' || k.startsWith('TEXCOORD') || k.startsWith('COLOR')) attrs[k] = read(a);
    const index = p.indices === undefined ? Uint32Array.from({ length: attrs.POSITION.count }, (_, q) => q) : read(p.indices, Uint32Array).data;
    return { attrs, index, material: p.material };
  }), total = prims.reduce((s, p) => s + p.index.length / 3, 0), line = [];
  for (let l = 0; l < (own ? 1 : want); l++) {
    const goal = own ? total : counts ? counts[l] : total * (ratios?.[l] ?? 1), done = prims.flatMap((p) => {
      const t = (p.index.length * goal) / total, ix = goal >= total ? p.index : simplify(p.attrs.POSITION.data, p.index, t)[0];
      return ix.length ? [{ ...write(p.attrs, ix), ...(p.material === undefined ? {} : { material: p.material }), n: ix.length / 3 }] : [];
    });
    line.push(done.reduce((s, p) => s + p.n, 0));
    meshes.push({ name: own ? name : `${name}_lod${l}`, primitives: done.map(({ n: _, ...p }) => p) });
    nodes.push({ name: own || want === 1 ? name : `${name}_lod${l}`, mesh: meshes.length - 1, translation: world(i) });
  }
  report.push(`${name}: ${total} -> ${line.join(', ')}`);
});
const pictures = (g.images ?? []).map((im) => { const v = g.bufferViews[im.bufferView], b = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); views.push({ buffer: 0, byteOffset: push(b), byteLength: b.length }); return { ...im, bufferView: views.length - 1 }; });
const ext = new Set([...(g.extensionsUsed ?? []), 'EXT_meshopt_compression', 'KHR_mesh_quantization']);
const doc = { asset: { version: '2.0', generator: 'dpoint pack' }, extensionsUsed: [...ext], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views,
  buffers: [{ byteLength: size }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }], ...(g.materials ? { materials: g.materials } : {}), ...(g.textures ? { textures: g.textures } : {}), ...(g.samplers ? { samplers: g.samplers } : {}), ...(pictures.length ? { images: pictures } : {}) };
let j = Buffer.from(JSON.stringify(doc));
j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), mid = Buffer.alloc(8), body = Buffer.concat(parts);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + body.length, 8); head.writeUInt32LE(j.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
mid.writeUInt32LE(body.length, 0); mid.writeUInt32LE(0x004e4942, 4);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([head, j, mid, body]));
for (const l of report.length > 30 ? [...report.slice(0, 30), `... ${report.length} parts`] : report) console.log(l);
console.log(`${out}: ${(file.length / 1024).toFixed(0)} KB -> ${((28 + j.length + body.length) / 1024).toFixed(0)} KB, ${pictures.length} pictures`);
