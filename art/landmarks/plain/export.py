"""python art/landmarks/plain/export.py <landmark> [folder]   The same file as lib.Kit.finish writes, without Blender, in ten seconds: normals by angle, occlusion by rays of 1.6 m (ao.mjs). A corner buried in another block is measured further inside its face."""
import json, runpy, struct, subprocess, sys, time
from pathlib import Path
import soft
from soft import HERE, KITS, ROOT, WORK, corners, np
name, out = sys.argv[1], Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'public/assets/houses/fit'
sys.argv = ['x', '--']
t0 = time.time()
runpy.run_path(str(HERE.parent / f'{name}.py'), run_name='__main__')
k, build = KITS[0]

s = k.shape; raw = (k.scratch / f'{k.name}.bin').read_bytes(); nv, ni = s['verts'], s['index']
pos = np.frombuffer(raw, 'f4', nv * 3).reshape(-1, 3).astype(float); idx = np.frombuffer(raw, 'u4', ni, nv * 20).reshape(-1, 3)
BODY = pos[idx]

BURIED = 0.12
def occlusion(rows, tris):
    es = [e for _, _, by in rows for e in by.values()]
    P, F = np.concatenate([e[0] for e in es]), np.concatenate([e[4] for e in es])
    PULLS = (0.08, 0.3, 0.55, 0.85)
    start = np.concatenate([P + (P.mean(1, keepdims=True) - P) * t + F * 0.015 for t in PULLS])
    f = [str(WORK / f'{name}.{x}') for x in ('tri', 'smp', 'ao')]
    tris.reshape(-1, 9).astype('f4').tofile(f[0]); np.concatenate([start, np.tile(F, (len(PULLS), 1, 1))], -1).reshape(-1, 6).astype('f4').tofile(f[1])
    subprocess.run(['node', str(HERE / 'ao.mjs'), *f], check=True)
    tries = np.fromfile(f[2], 'f4').reshape(len(PULLS), -1, 3).astype(float); ao = tries[0]
    for t in tries[1:]: ao = np.where(ao < BURIED, np.maximum(ao, t), ao)
    who = np.concatenate([np.full(len(e[0]), i) for i, (_, _, by) in enumerate(rows) for e in by.values()])
    k4 = np.concatenate([np.repeat(who[:, None, None], 3, 1).astype(float), np.round(P, 4)], -1).reshape(-1, 4)
    _, inv = np.unique(k4, axis=0, return_inverse=True); inv = inv.reshape(-1)
    mean = (np.bincount(inv, ao.ravel()) / np.bincount(inv))[inv].reshape(-1, 3)
    ao, at = np.clip(0.18 + 0.82 * (0.5 * ao + 0.5 * mean) ** 0.8, 0, 1), 0
    for e in es: e.append(ao[at:at + len(e[0])]); at += len(e[0])

blob, views, acc, meshes, nodes, mats, at = [], [], [], [], [], [], 0
def put(a, kind, target):
    global at
    b = a.tobytes(); views.append({'buffer': 0, 'byteOffset': at, 'byteLength': len(b), 'target': target}); blob.append(b); at += len(b)
    acc.append({'bufferView': len(views) - 1, 'componentType': 5126 if a.dtype == np.float32 else 5125, 'count': len(a) if kind != 'SCALAR' else a.size, 'type': kind, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if kind == 'VEC3' else {})})
    return len(acc) - 1
count, spent = [], []
for k.lod in (0, 1, 2):
    k.parts = {}; build(k); rows = corners(k.parts)
    if not k.lod:
        solids = [{**q, 'at': [round(float(v), 3) for v in q['at']], 'size': [round(v, 3) for v in q['size']], 'yaw': round(q['yaw'], 5)} for p in k.parts.values() for q in p.get('solids', ())]
        for q in solids: assert not q['on'] or next(c['name'] for c in s['cells'] if c['name'].startswith(q['on'])) == q['on'], q
        (HERE / 'solids').mkdir(exist_ok=True); (HERE / 'solids' / f'{name}.json').write_text(json.dumps(solids))
    ta = time.time(); occlusion(rows, np.concatenate([BODY] + [e[0] for _, _, by in rows for e in by.values()])); spent.append(round(time.time() - ta))
    count.append(sum(len(e[0]) for _, _, by in rows for e in by.values()))
    joined = {}
    for key, on, by in rows:
        for m, (P, N, U, R, _fn, ao) in by.items():
            col = np.stack([ao, np.clip((R[..., 0] + 4) / 8, 0, 1), np.clip(R[..., 1] / 4, 0, 1)], -1)
            o = np.broadcast_to(np.array(on, float), P.shape)
            joined.setdefault(m, []).append(np.concatenate([P, N, U[..., :1], 1 - U[..., 1:], col, o[..., :1], 1 - o[..., 1:2], o[..., 2:], np.ones(P.shape[:2] + (1,))], -1).reshape(-1, 15))
    prims = []
    for m, l in joined.items():
        if m not in mats: mats.append(m)
        full = np.concatenate(l).astype(np.float32)
        _, first, inv = np.unique(np.round(full, 4), axis=0, return_index=True, return_inverse=True); full = full[first]
        prims.append({'attributes': {n: put(full[:, i:j].copy(), t, 34962) for n, i, j, t in (('POSITION', 0, 3, 'VEC3'), ('NORMAL', 3, 6, 'VEC3'), ('TEXCOORD_0', 6, 8, 'VEC2'), ('COLOR_0', 8, 11, 'VEC3'), ('TEXCOORD_1', 11, 13, 'VEC2'), ('TEXCOORD_2', 13, 15, 'VEC2'))}, 'indices': put(inv.reshape(-1).astype(np.uint32), 'SCALAR', 34963), 'material': mats.index(m)})
    meshes.append({'primitives': prims}); nodes.append({'name': f'all_lod{k.lod}', 'mesh': len(meshes) - 1})
doc = json.dumps({'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': meshes, 'materials': [{'name': m, 'pbrMetallicRoughness': {}} for m in mats], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': at}]}).encode()
doc += b' ' * (-len(doc) % 4); body = b''.join(blob)
tmp = WORK / f'{name}.raw.glb'
tmp.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(doc) + len(body)) + struct.pack('<I4s', len(doc), b'JSON') + doc + struct.pack('<I4s', len(body), b'BIN\0') + body)
out.mkdir(parents=True, exist_ok=True)
r = subprocess.run(['node', 'tools/blender/pack.mjs', str(tmp), str(out / f'{name}.glb')], cwd=ROOT, capture_output=True, text=True)
print(name, 'solids', len(solids), 'triangles', count, 'rays', spent, f'{time.time() - t0:.0f} s', f'{(out / (name + ".glb")).stat().st_size / 1024:.0f} KB' if not r.returncode else r.stderr[-400:])
