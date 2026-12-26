"""Surfaces used by more than one sheet."""
from look import Mat

RAW = Mat('RawWood', 0.8, turn=True, tint=0xc7a878, keep=0.5, edge=0, dirt=0.4)
OLD = Mat('beam_old', 0.9, turn=True, tint=0x857866, keep=0.5, edge=0.6, edge_w=0.004, dirt=0.7, spread=0.2, streak=0.2)
DARK = Mat('beam_old', 0.9, turn=True, tint=0x5a4a3a, keep=0.45, edge=0.6, edge_w=0.004, dirt=0.7, spread=0.18, streak=0.25)
OAK = Mat('RawWood', 0.8, turn=True, tint=0xa98a60, keep=0.5, edge=0.5, edge_w=0.004, dirt=0.7, spread=0.2, streak=0.2)
IRON = Mat('iron', 0.8, tint=0x3c3a38, keep=0.15, paint=0x23292a, cover=0.8, metal=0.7, rust=0.35, edge=0.7, edge_c=0x6a655e, dirt=0.6, foot=0.10)
RUST = Mat('iron', 0.7, tint=0x4a3c32, keep=0.4, metal=0.35, rust=0.75, edge=0.5, edge_c=0x7a6a5c, dirt=0.6)
STEEL = Mat('sheet_galv', 0.8, tint=0x8d9192, keep=0.3, metal=0.75, rough=(0.38, 0.75), rust=0.22, edge=0.5, dirt=0.6, streak=0.3)
STONE = Mat('stone_trim', 1.1, tint=0x9a9384, keep=0.45, edge=0.6, edge_w=0.010, dirt=0.6, streak=0.35, moss=0.25, foot=0.12)
GRANITE = Mat('Granite002A', 0.8, tint=0x8a8a88, keep=0.4, edge=0.4, edge_w=0.008, dirt=0.5, streak=0.4, moss=0.2, foot=0.10, rough=(0.55, 0.9))
CONCRETE = Mat('concrete', 1.2, tint=0x9a978e, keep=0.4, edge=0.6, edge_w=0.010, dirt=0.5, streak=0.4, moss=0.12, foot=0.15)
GLASS = Mat('zinc', 1.0, tint=0xb9b8a4, keep=0.0, contrast=0.2, metal=0.0, rough=(0.08, 0.25), bump=0.1, edge=0, dirt=0.35, spread=0.02)
LEATHER = Mat('brown_leather', 0.35, tint=0x4a3222, keep=0.4, edge=0.6, edge_w=0.006, rough=(0.45, 0.8))
RUBBER = Mat('concrete', 0.5, tint=0x24231f, keep=0.0, contrast=0.4, edge=0.3, rough=(0.75, 0.95), dirt=0.6, foot=0.08)
CANVAS = Mat('hessian_230', 0.35, tint=0xb8ab8c, keep=0.25, edge=0, dirt=0.5, streak=0.2, rough=(0.8, 0.98), spread=0.1)
LINEN = Mat('rough_linen', 0.25, tint=0xd9d2c0, keep=0.0, edge=0, dirt=0.35, rough=(0.8, 0.98), spread=0.06)
WICKER = Mat('Wicker010A', 0.22, tint=0xa8804c, keep=0.5, edge=0, dirt=0.8, rough=(0.6, 0.95))
ROPE = Mat('Rope001', 0.12, tint=0xa8946a, keep=0.4, edge=0, dirt=0.6, rough=(0.8, 0.98))
STRAW = Mat('hay', 0.5, tint=0xbfa35e, keep=0.6, edge=0, dirt=0.8, rough=(0.8, 0.98))
EARTH = Mat('stone', 0.6, tint=0x3a2c20, keep=0.2, edge=0, rough=(0.9, 1.0), dirt=0.2)
ZINC = Mat('zinc', 0.9, tint=0x7d8488, keep=0.2, metal=0.6, rough=(0.4, 0.75), rust=0.12, edge=0.5, dirt=0.6, streak=0.4)
BRASS = Mat('Metal008', 0.4, tint=0xa8853e, keep=0.2, metal=0.9, rough=(0.25, 0.6), edge=0.5, dirt=0.7)


def paint(hexa, base=OLD, cover=0.8, **kw):
    return base.but(**{'paint': hexa, 'cover': cover, 'gloss': 0.55, 'edge': 0.8, 'streak': 0.25, **kw})


def enamel(hexa, cover=0.92, **kw):
    """Painted sheet steel that rusts where the paint is gone."""
    return IRON.but(**{'paint': hexa, 'cover': cover, 'rust': 0.22, 'gloss': 0.42, 'foot': 0.0, 'streak': 0.25, **kw})


def print_(file, **kw):
    """A board with lettering or a poster: the picture fills the chart."""
    return Mat(**{'img': f'labels/{file}.png', 'edge': 0.5, 'edge_c': 0x6a4a34, 'edge_w': 0.004, 'dirt': 0.5, 'streak': 0.35, 'spread': 0.05, **kw})


def off_wall(make, *back):
    """For what stands with its back to a house: the broken state comes forward by so many metres, one number for each variant, or it lies inside the wall."""
    return lambda v, lod, x: make(v, lod, x).at(0, -back[v], 0) if x else make(v, lod, x)
