"""Building surfaces for the browser: colour 1024 px (occlusion baked in), normal + roughness 512 px. python tools/art/houses.py <env/_textures folder>, then python tools/art/repeats.py even 0.8 <new pictures>"""
import json, os, sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageChops, ImageEnhance

SRC, OLD, OUT = sys.argv[1] if len(sys.argv) > 1 else '', 'public/assets/buildings', 'public/assets/houses'
SETS = {
    'plaster': ('plaster_cream', 1.25), 'plaster_worn': ('plaster_grey', 1.15), 'stucco': ('plaster_white', 1.3), 'brick': ('brick_wall', 1.1), 'brick_dark': ('brick_worn', 1.0), 'ashlar': ('ashlar_wall', 1.25),
    'fieldstone': ('field_wall', 1.05), 'stone': ('rubble_wall', 1.1), 'trim': ('stone_trim', 1.25), 'inside': ('plaster_in', 1.35), 'adobe': ('plaster_core', 1.3), 'concrete': ('concrete', 1.25),
    'thatch': ('hay', 0.95), 'boards': ('planks', 1.45), 'timber': ('beam_old', 1.5), 'paint': ('paint_white', 1.4), 'corrugated': ('corrugated', 1.0), 'corrugated_rust': ('corrugated_rust', 1.3), 'zinc': ('zinc', 1.4), 'rubble': ('rubble', 1.0),
    'floor': ('farm_floor', 1.4),
}
KEPT = ['plaster_moss', 'tile', 'tile_dark', 'slate']

def one(job):
    name, (src, gain) = job
    d = f'{SRC}/{src}'
    m = json.load(open(f'{d}/set.json'))['maps']
    im = lambda k, n: Image.open(f'{d}/{m[k]}').convert('RGB').resize((n, n), Image.LANCZOS)
    ao = im('ORM', 1024).split()[0].point(lambda v: int(90 + v * 165 / 255))
    c = ImageChops.multiply(ImageEnhance.Brightness(im('BaseColor', 1024)).enhance(gain), Image.merge('RGB', (ao,) * 3))
    c.save(f'{OUT}/{name}.webp', quality=80, method=6)
    r, g, _ = im('Normal', 512).split()
    Image.merge('RGB', (r, ImageChops.invert(g), im('ORM', 512).split()[1])).save(f'{OUT}/{name}_n.webp', quality=84, method=6)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    with ProcessPoolExecutor(6) as p:
        list(p.map(one, SETS.items()))
    for k in KEPT:
        for e in ('', '_n'):
            open(f'{OUT}/{k}{e}.webp', 'wb').write(open(f'{OLD}/{k}{e}.webp', 'rb').read())
    print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB')
