"""blender -b --factory-startup -P tools/blender/convert.py -- --out x.glb --name crate --lods 900,250 [--bake 1024] [--flat 2] [--preview x.png] (--env crate/crate_0 | file.glb ...)
Heavy GLB in, light GLB with levels of detail out. --bake puts the look of the original on one atlas; without it materials and UVs stay as they are."""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dpkit as k

p = argparse.ArgumentParser()
p.add_argument('files', nargs='*')
p.add_argument('--env', nargs='*', default=[])
p.add_argument('--out', required=True)
p.add_argument('--name', default='model')
p.add_argument('--lods', default='4000,1000,250')
p.add_argument('--bake', type=int, default=0)
p.add_argument('--cage', type=float, default=0.03)
p.add_argument('--flat', type=float, default=0)
p.add_argument('--preview')
a = p.parse_args(k.argv())

k.reset()
high = [o for f in a.env for o in k.env(f)] + [o for f in a.files for o in k.load(f)]
low = k.join([k.copy(o, 'low') for o in high], a.name)
k.weld(low)
counts = [int(x) for x in a.lods.split(',')]
if a.bake:
    k.decimate(low, counts[0], a.flat)
    k.unwrap(low)
    k.bake(high, low, a.bake, a.cage)
obs = k.lods(low, counts, 0 if a.bake else a.flat)
k.export(a.out, obs)
if a.preview:
    for o in high + obs[1:]:
        o.hide_render = True
    k.preview(a.preview, obs[:1])
