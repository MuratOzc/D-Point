"""Where everything lies on the two sheets of ornaments, in texels of 1024 from the lower left corner: x, y, width, height. Strips run over the whole width and repeat."""
STRIPS = {
    'orna': {'dentil': (0, 93, 3.75), 'vine': (93, 77, 3.75), 'quatre': (170, 128, 7.5), 'balus': (298, 128, 7.5)},
    'ornb': {'zellige': (0, 205, 3.0), 'knot': (205, 98, 3.75)},
}
TILES = {
    'orna': {'clock': (0, 427, 297, 297), 'rose': (0, 726, 297, 297), 'gothic3': (300, 428, 226, 595), 'gothic2': (529, 591, 144, 432), 'roundel': (529, 428, 144, 160),
             'round': (676, 627, 138, 396), 'small': (676, 428, 138, 196), 'louvre': (817, 726, 207, 298), 'lead': (817, 427, 207, 297)},
    'ornb': {'sebka': (0, 305, 358, 718), 'lobed': (361, 461, 250, 562), 'lattice': (361, 305, 250, 153), 'star': (614, 305, 410, 718)},
}
ASPECT = {name: r[3] / r[2] for sheet in TILES.values() for name, r in sheet.items()}


def tile(name):
    """Sheet and rectangle in 0..1, half a texel inside."""
    for sheet, rows in TILES.items():
        if name in rows:
            x, y, w, h = rows[name]
            return sheet, ((x + 1) / 1024, (y + 1) / 1024, (w - 2) / 1024, (h - 2) / 1024)
    raise KeyError(name)


def strip(name):
    """Sheet, lower edge and height in 0..1, metres in one repeat, metres high."""
    for sheet, rows in STRIPS.items():
        if name in rows:
            y, h, long = rows[name]
            return sheet, (y + 1) / 1024, (h - 2) / 1024, long, h / 1024 * long
    raise KeyError(name)
