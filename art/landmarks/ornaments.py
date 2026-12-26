"""The sheets of ornaments all landmarks share: public/assets/houses/orna.webp, ornb.webp and their _n (normal X and Y as slopes, roughness). Laid out in tiles.py.
Alpha as in art/houses/pack.py: 0.25 glass, 0.63 own colour, 1 takes the colour of the house.

    pwsh -NoProfile -File tools/blender.ps1 -Do ' -b --python art/landmarks/ornaments.py -- orna' -Log <file>
"""
import math
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy
import numpy as np

import lib
from lib import GLASS, IRON, LEAD, Frame, Kit, M, arc, dp
from parts import balustrade, clock, dark, dentils, foil, knot, lattice, leaded, lobed, louvres, ogive, quatrefoils, rose, round_arch, sash, sebka, star_door, tracery, zellige
from tiles import STRIPS, TILES

UNIT, SIZE = 128, 2048
STONE, STUCCO, OAK, PAINT = M('trim'), M('stucco'), M('timber', 0xffffff, 0.9), M('paint', 0xcfc9b8, 0.9)
FRONT = Frame((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))


def dentil(k, f, a, b, h):
    k.box(f, (a, b), (0, h * 0.2), (0, 0.04), STONE, bevel=0.01)
    dentils(k, f, a, b, h * 0.22, h * 0.36, 0.1, STONE, 0.1875)
    k.mould(f, [(a, h * 0.6), (b, h * 0.6)], [(0, 0), (0, 0.11), (h * 0.05, 0.12), (h * 0.08, 0.13), (h * 0.2, 0.15), (h * 0.3, 0.19), (h * 0.33, 0.21), (h * 0.4, 0.21)], STONE, ends=False)
    n = round((b - a) / 0.1875)
    for i in range(n):
        g = f.sub(a + (b - a) * (i + 0.5) / n, h * 0.76, 0.15)
        k.ball(g, 0.045, STONE, 10, 1.3)


def vine(k, f, a, b, h):
    k.box(f, (a, b), (0, h * 0.12), (0, 0.06), STONE, bevel=0.015)
    k.box(f, (a, b), (h * 0.88, h), (0, 0.06), STONE, bevel=0.015)
    step = 3.75 / 12
    for i in range(round((b - a) / step)):
        x, up = a + step * (i + 0.5), 1 if i % 2 else -1
        k.tube([f.at(x + step * t, h * (0.5 + 0.2 * up * math.cos(math.pi * t)), 0.03) for t in (-0.5, -0.25, 0, 0.25, 0.5)], 0.012, 6, STONE)
        for t, q in ((-105, 0.7), (-55, 0.9), (0, 1.1), (55, 0.9), (105, 0.7)):
            g = f.sub(x, h * (0.5 + 0.12 * up), 0.03).roll(t + (180 if up > 0 else 0))
            k.ball(g.sub(0, 0.05 * q), 0.024 * q, STONE, 10, 2.1)
        k.ball(f.sub(x, h * (0.5 + 0.12 * up), 0.05), 0.02, STONE, 8)


def window(k, f, w, h, name):
    if name.startswith('gothic'):
        spring = h - w * 0.866
        tracery(k, f, w, spring, STONE, 3 if name == 'gothic3' else 2, d=0.03, t=0.1, n=18, seed=len(name) + int(name[-1]), lost=0.5)
    elif name == 'round':
        leaded(k, f, round_arch(w, h - w / 2), h, w, 0.03, 12, 0.35)
        k.box(f, (-0.05, 0.05), (0, h - 0.04), (0.03, 0.12), STONE, bevel=0.012)
        for y in (0.36, 0.7):
            k.box(f, (-w / 2, w / 2), (h * y - 0.045, h * y + 0.045), (0.03, 0.115), STONE, bevel=0.012)
    elif name == 'small':
        sash(k, f, round_arch(w, h - w / 2), w, h, STONE, PAINT, 5, 1, 3, 0.35)
    elif name == 'lead':
        leaded(k, f, [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)], h, w, 0.03, 21, 0.5)
    elif name == 'louvre':
        dark(k, f, [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)])
        louvres(k, f, w, h, M('boards', 0xb8b0a4, 0.9), 0.2, 0.03, 0.12)
        for x in (-0.25, 0.25):
            k.box(f, (w * x - 0.03, w * x + 0.03), (0, h), (0.02, 0.07), OAK, bevel=0.006)


def build(k, name, f, w, h):
    if name == 'clock':
        clock(k, f.sub(0, h / 2), h * 0.415, STONE, time=(4, 53), broken=0.09, seed=8)
    elif name == 'rose':
        rose(k, f.sub(0, h / 2), h / 2, STONE)
    elif name == 'roundel':
        dark(k, f.sub(0, h / 2), arc(0, 0, w / 2, 360, 0, 32)[:-1])
        foil(k, f.sub(0, h / 2), w * 0.44, STONE, 0.02, 0.16, 4)
    elif name == 'sebka':
        sebka(k, f, w, h, STUCCO)
    elif name == 'lobed':
        lobed(k, f, w, h, STUCCO, OAK)
    elif name == 'lattice':
        lattice(k, f, -w / 2, w / 2, 0, h, OAK, 0.09)
    elif name == 'star':
        star_door(k, f, w, h, M('timber', 0xffffff, 1.3))
    else:
        window(k, f, w, h, name)


WIDE = {'clock': 3.4, 'rose': 4.2, 'gothic3': 1.9, 'gothic2': 1.25, 'roundel': 1.2, 'round': 1.15, 'small': 0.85, 'louvre': 1.7, 'lead': 1.7, 'sebka': 2.0, 'lobed': 1.25, 'lattice': 1.25, 'star': 1.9}
RUN = {'dentil': dentil, 'vine': vine, 'zellige': lambda k, f, a, b, h: zellige(k, f, a, b, h, STUCCO), 'knot': lambda k, f, a, b, h: knot(k, f, a, b, h, STUCCO),
       'quatre': lambda k, f, a, b, h: (dark(k, f, [(a, 0), (a, h), (b, h), (b, 0)], 0.0), quatrefoils(k, f.sub(0, 0, 0.1), a, b, h, STONE, 0.9375)),
       'balus': lambda k, f, a, b, h: (dark(k, f, [(a, 0), (a, h), (b, h), (b, 0)], 0.0), balustrade(k, f.sub(0, 0, 0.14), a, b, h, STONE, 0.3))}


def place(k, key, x, y, texels):
    ob = k._mesh(key)
    s = texels / UNIT
    ob.scale, ob.location = (s, s, s), (x / UNIT, 0, y / UNIT)


def glow(mode):
    for m in bpy.data.materials:
        t = m.node_tree
        p, out = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
        e = t.nodes.new('ShaderNodeEmission')
        if mode == 'mask':
            e.inputs[0].default_value = ((1.0 if m.name.startswith(('trim@none#ffffff', 'stucco@none#ffffff')) else 0.25 if m.name.endswith('!') else 0.63),) * 3 + (1,)
        elif mode == 'normal':
            if p.inputs['Normal'].is_linked:
                src = p.inputs['Normal'].links[0].from_socket
            else:
                src = t.nodes.new('ShaderNodeNewGeometry').outputs['Normal']
            v = t.nodes.new('ShaderNodeVectorMath')
            v.operation, v.inputs[1].default_value, v.inputs[2].default_value = 'MULTIPLY_ADD', (0.5, 0.5, 0.5), (0.5, 0.5, 0.5)
            t.links.new(src, v.inputs[0])
            t.links.new(v.outputs[0], e.inputs[0])
        else:
            s = p.inputs['Base Color' if mode == 'color' else 'Roughness']
            if s.is_linked:
                src = s.links[0].from_socket
            else:
                src = t.nodes.new('ShaderNodeRGB').outputs[0]
                src.default_value = tuple(s.default_value) if mode == 'color' else (s.default_value,) * 3 + (1,)
            if mode == 'color':
                ao, ramp, mul = t.nodes.new('ShaderNodeAmbientOcclusion'), t.nodes.new('ShaderNodeMapRange'), t.nodes.new('ShaderNodeVectorMath')
                ao.samples, ao.inputs['Distance'].default_value = 12, 0.3
                ramp.inputs['To Min'].default_value, ramp.inputs['To Max'].default_value, mul.operation = 0.16, 1.05, 'MULTIPLY'
                t.links.new(ao.outputs['AO'], ramp.inputs['Value'])
                t.links.new(src, mul.inputs[0])
                t.links.new(ramp.outputs['Result'], mul.inputs[1])
                src = mul.outputs[0]
            t.links.new(src, e.inputs[0])
        t.links.new(e.outputs[0], out.inputs[0])


def shot(mode, folder):
    glow(mode)
    s, path = bpy.context.scene, Path(folder) / f'{mode}.exr'
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(str(path))
    im.colorspace_settings.name = 'Non-Color'
    return dp._pixels(im)[..., :3].copy()


def shrink(a, n):
    return a.reshape(a.shape[0] // n, n, a.shape[1] // n, n, -1).mean((1, 3))


def lay(sheet):
    k = Kit('clock', 'city')
    k.skin, k.edge = {}, 0.012
    with k.piece('ground', (0, 0, 0)):
        k.sheet([(-1, -1, -0.2), (9, -1, -0.2), (9, 9, -0.2), (-1, 9, -0.2)], [[0, 1, 2, 3]], STONE if sheet == 'orna' else STUCCO)
    place(k, 'ground', 0, 0, UNIT)
    for name, (y, h, long) in STRIPS[sheet].items():
        with k.piece(name, (0, 0, 0)):
            tall, step = h / 1024 * long, long / 4
            RUN[name](k, FRONT, -step, long + step, tall)
        place(k, name, 0, y, 1024 / long)
    for name, (x, y, w, h) in TILES[sheet].items():
        wide = WIDE[name]
        with k.piece(name, (0, 0, 0)):
            build(k, name, FRONT, wide, wide * h / w)
        place(k, name, x + w / 2, y, w / wide)


def main(sheet):
    lay(sheet)
    s = dp.cycles(24)
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.render.image_settings.file_format, s.render.image_settings.color_depth = 'OPEN_EXR', '32'
    s.view_settings.view_transform = 'Raw'
    s.cycles.use_denoising = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale, cam.data.clip_end = 'ORTHO', 1024 / UNIT, 50
    cam.location, cam.rotation_euler = (512 / UNIT, -20, 512 / UNIT), (np.pi / 2, 0, 0)
    s.collection.objects.link(cam)
    s.camera = cam
    with tempfile.TemporaryDirectory() as d:
        rough, nor, col, mask = shot('rough', d), shot('normal', d) * 2 - 1, shot('color', d), shot('mask', d)
        z = np.maximum(-nor[..., 1], 0.3)
        slope = shrink(np.clip(np.stack([nor[..., 0] / z, nor[..., 2] / z], -1) / 1.2, -1, 1), 4)
        n = np.concatenate([slope * 0.5 + 0.5, shrink(rough[..., :1], 4)], -1)
        c = np.clip(shrink(col, 2), 0, 1)
        c = np.concatenate([np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055), shrink(mask[..., :1], 2)], -1)
        for a, file, q in ((c, f'{sheet}.webp', 86), (n, f'{sheet}_n.webp', 90)):
            np.save(f'{d}/a.npy', (np.clip(a[::-1], 0, 1) * 255 + 0.5).astype(np.uint8))
            out = dp.ASSETS / 'houses' / file
            dp._run(shutil.which('python'), '-c', 'import sys, numpy as np; from PIL import Image; Image.fromarray(np.load(sys.argv[1])).save(sys.argv[2], quality=int(sys.argv[3]), alpha_quality=90, method=6, exact=True)', f'{d}/a.npy', out, q)
            print('sheet', file, out.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main(dp.argv()[0])
