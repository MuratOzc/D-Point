"""python art/props/street/make.py street+stones souk ... [--count|--draft|--keep|--pack] [--only=bench,lamp]: one Blender run per word, sheets joined by + go one after the other. Writes public/assets/props/<sheet>.webp and _n.webp beside the <kind>.glb from Blender, and one contact sheet per kind."""
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
S = Path(__file__).resolve().parents[2] / '_work/street'
RAW, LOOK, OUT = S / 'raw', S / 'look', ROOT / 'public' / 'assets' / 'props'
for d in (RAW, LOOK):
    d.mkdir(parents=True, exist_ok=True)
draft, count = '--draft' in sys.argv, '--count' in sys.argv
pass_on = ' '.join(a for a in sys.argv[1:] if a.startswith('--'))


def srgb(a):
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)


def sheet(kind, names):
    ims = [Image.open(LOOK / f'{kind}-{n}.jpg') for n in names if (LOOK / f'{kind}-{n}.jpg').exists()]
    w = 1100
    ims = [i.resize((w, i.size[1] * w // i.size[0])) for i in ims]
    page = Image.new('RGB', (w, sum(i.size[1] for i in ims)))
    y = 0
    for i in ims:
        page.paste(i, (0, y))
        y += i.size[1]
    page.save(LOOK / f'{kind}.jpg', quality=88)


def pack(kind, text):
    """Pictures and contact sheets of one baked sheet."""
    said = '\n'.join(x for x in text.splitlines() if x.startswith(('[', 'ROW')))
    if count or f'[done] {kind}' not in text:
        return f'{kind}: {"counted" if count else "NOT DONE"}\n{said[-2500:]}'
    names = list(dict.fromkeys(re.findall(r'^\[(\w+)\] v0 lod0', text, re.M)))
    for n in names:
        sheet(n, ['draft', 'draftx', 'draftl'] if draft else 'abxl')
    if draft:
        return f'{kind}: draft\n{said}'
    z = {n: v.astype(np.float32) / 65535 for n, v in np.load(RAW / f'{kind}.npz').items() if n != 'layout'}
    col, orm, nor = (z[n][::-1] for n in ('col', 'orm', 'nor'))
    save = lambda name, rgb, a, q: Image.fromarray((np.clip(np.dstack([rgb, a]), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(OUT / name, quality=q, method=6, exact=True, alpha_quality=45)
    save(f'{kind}.webp', srgb(col), np.maximum(orm[..., 0], 0.04), 80)
    save(f'{kind}_n.webp', np.dstack([nor[..., 0], nor[..., 1], orm[..., 1]]), np.maximum(orm[..., 2], 0.04), 84)
    kb = sum((OUT / f).stat().st_size for f in (f'{kind}.webp', f'{kind}_n.webp', *(f'{n}.glb' for n in names))) / 1024
    return f'{kind}: {kb:.0f} KB\n{said}'


def job(kinds):
    """One Blender run for all kinds of the job; with --pack only what comes after it, for the sheets that are through."""
    log = RAW / f'{kinds}.log'
    if '--pack' not in sys.argv:
        arg = f" -b --factory-startup -noaudio --python-exit-code 7 -P art/props/street/build.py -- {kinds} {pass_on}"
        r = subprocess.run(['pwsh', '-NoProfile', '-File', 'tools/blender.ps1', '-Do', arg, '-Seconds', '5400', '-Log', str(log)], cwd=ROOT, capture_output=True, text=True)
        err = Path(str(log) + '.err')
        print(r.stdout.strip(), err.read_text(errors='replace')[-1800:] if r.returncode and err.exists() else '', flush=True)
    text = log.read_text(errors='replace')
    for part in text.split('[sheet] ')[1:]:
        print(pack(part.split()[0], part), flush=True)


with ThreadPoolExecutor(3) as pool:
    list(pool.map(job, [a for a in sys.argv[1:] if not a.startswith('--')]))
