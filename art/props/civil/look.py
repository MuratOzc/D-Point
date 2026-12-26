"""Pictures of raw models with their real sheets: -- <kind> <v0,v0x,...> <out.jpg> [turn] [lift] [gap] [lods] [+ next picture ...]; a gap below 0 puts them behind each other"""
import sys
from itertools import groupby
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lib as L  # noqa: E402


def pixels(file):
    im = bpy.data.images.load(str(L.OUT / f'{file}.webp'))
    im.alpha_mode = 'CHANNEL_PACKED'
    im.colorspace_settings.name = 'Non-Color'
    return L._pix(im)


def tinted(m):
    m = m.copy()
    t = m.node_tree
    sock = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']
    mix, col = t.nodes.new('ShaderNodeMix'), t.nodes.new('ShaderNodeVertexColor')
    mix.data_type, mix.blend_type, mix.inputs[0].default_value = 'RGBA', 'MULTIPLY', 1
    t.links.new(sock.links[0].from_socket, mix.inputs[6])
    t.links.new(col.outputs[0], mix.inputs[7])
    t.links.new(mix.outputs[2], sock)
    return m


def picture(kind, want, out, turn='32', lift='12', gap='0', lods='0'):
    L.k.reset()
    turn, lift, gap = float(turn), float(lift), float(gap)
    obs, made = [o for f in sorted(L.RAW.glob(f'{kind}.*.glb')) for o in L.k.load(f)], {}
    for o in obs:
        for s in o.material_slots:
            n = s.material.name.split('.')[0]
            colour = n != 'glass' and len(o.data.color_attributes) > 0
            if n not in made:
                file = n if len(n) > 1 else kind if n == 'a' else f'{kind}_{n}'
                made[n] = L.glass_material() if n == 'glass' else L.sheet_material('S' + n, pixels(file), pixels(f'{file}_n'))
            if colour and n + '*' not in made:
                made[n + '*'] = tinted(made[n])
            s.material = made[n + '*' * colour]
    L.glass_material()
    pick = [next(o for o in obs if o.name.split('.')[0] == f'{v}_lod{i}') for v in want.split(',') for i in lods.split(',')]
    if len(pick) > 1:
        L.side_by_side(pick, (gap, 0) if gap > 0 else (0, -gap))
    L.look(out, pick, turn, lift, (1300, 760) if len(pick) == 1 else (1600, 640), spp=20)


for end, words in groupby(L.k.argv(), lambda w: w == '+'):
    if not end:
        picture(*words)
