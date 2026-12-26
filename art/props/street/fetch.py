"""python art/props/street/fetch.py <folder>: collects the free scans the street models are painted with, as <name>_c.jpg (colour), _r.jpg (roughness), _n.jpg (OpenGL normal), 1K."""
import io
import json
import sys
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

OUT = Path(sys.argv[1])
ENV = Path(__file__).resolve().parents[2] / '_work/library/out/env/_textures'
OURS = ['beam_old', 'boards_grey', 'planks', 'crate_wood', 'RawWood', 'iron', 'steel_green', 'sheet_galv', 'zinc', 'sheet_rust', 'stone_trim', 'stone', 'concrete', 'field_wall', 'hay', 'tile', 'RockMoss',
        'plaster_ochre', 'brick_worn', 'paint_white']
HAVEN = ['hessian_230', 'rough_linen', 'terlenka', 'green_metal_rust', 'blue_metal_plate', 'rusty_painted_metal', 'rusty_metal_02', 'rusty_metal_04', 'distressed_painted_planks', 'oak_veneer_01', 'weathered_brown_planks',
         'lichen_rock', 'old_sandstone_02', 'reed_roof_03', 'brown_leather', 'palm_tree_bark', 'wool_boucle', 'denim_fabric']
AMBIENT = ['Wicker004', 'Wicker010A', 'Rope001', 'Granite002A', 'Granite005A', 'Rust005', 'Metal008', 'PaintedMetal006', 'Marble012']


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60).read()


def save(im, name, kind, size=1024):
    im = im.convert('L' if kind == 'r' else 'RGB')
    if im.size[0] > size:
        im = im.resize((size, size * im.size[1] // im.size[0]), Image.LANCZOS)
    im.save(OUT / f'{name}_{kind}.jpg', quality=93)


def ours(n):
    m = json.loads((ENV / n / 'set.json').read_text())['maps']
    save(Image.open(ENV / n / m['BaseColor']), n, 'c', 2048)
    save(Image.open(ENV / n / m['ORM']).convert('RGB').split()[1], n, 'r', 2048)
    r, g, b = Image.open(ENV / n / m['Normal']).convert('RGB').split()
    save(Image.merge('RGB', (r, g.point(lambda v: 255 - v), b)), n, 'n', 2048)


def haven(n):
    f = json.loads(get(f'https://api.polyhaven.com/files/{n}'))
    for k, kind in (('Diffuse', 'c'), ('Rough', 'r'), ('nor_gl', 'n')):
        save(Image.open(io.BytesIO(get(f[k]['1k']['jpg']['url']))), n, kind)


def ambient(n):
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={n}_1K-JPG.zip')))
    for k, kind in (('Color', 'c'), ('Roughness', 'r'), ('NormalGL', 'n')):
        for f in z.namelist():
            if f.endswith(f'_{k}.jpg'):
                save(Image.open(io.BytesIO(z.read(f))), n, kind)


def one(job):
    make, n = job
    try:
        make(n)
    except Exception as e:
        print('no', n, e)


OUT.mkdir(parents=True, exist_ok=True)
jobs = [(make, n) for make, names in ((ours, OURS), (haven, HAVEN), (ambient, AMBIENT)) for n in names if not (OUT / f'{n}_n.jpg').exists()]
with ThreadPoolExecutor(4) as pool:
    list(pool.map(one, jobs))
print(len(list(OUT.glob('*_c.jpg'))), 'sets')
