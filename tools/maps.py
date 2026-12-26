"""Photographs the battlefields for the map cards and the loading screen, in the game itself.

  python tools/maps.py valley                      every picture of a map -> public/assets/maps/<id>-{clear,evening,rough,card}.webp
  python tools/maps.py valley --look="x,h,z,yaw,pitch,fov;..."   contact sheet of camera places instead, written to --sheet
  --port 5317   a dev server that is already running is used as it is

A place is x, metres above the ground, z, yaw and pitch in degrees, field of view.
"""
import argparse
import os
import socket
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image, ImageStat

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public/assets/maps'
PLACES = {
    'valley': ({'clear': ('fair@10', '-758,3.4,-29,37,-1,50'), 'evening': ('golden', '471,2.6,911,45,3,48'), 'rough': ('storm@15', '-1086,3,692,-7,-2,52')}, 'clear'),
    'snow': ({'clear': ('clear@13', '330,2.2,-60,-130,14,65'), 'evening': ('clear@16.3', '-40,2.4,170,14,5,55'), 'rough': ('blizzard@14', '-760,6,120,20,8,50')}, 'clear'),
    'coast': ({'clear': ('clear@16.8', '-1165,12,-760,-137,-4,38'), 'evening': ('clear@18.1', '-480,14,-560,98,-4,48'), 'rough': ('storm@13', '-1105,15,-694,-80,-7,56')}, 'clear'),
    'city': ({'clear': ('clear@10', '25,2.6,52,12,5,60'), 'evening': ('golden', '-405,14,235,28,-6,60'), 'rough': ('storm@15', '-8,2.6,-150,170,5,55')}, 'clear'),
    'desert': ({'clear': ('fair@15', '-300,35,120,-66,-5,40'), 'evening': ('golden', '276,3,4,85,1,45'), 'rough': ('dust@17', '-92,2.6,21,-80,4,60')}, 'clear'),
}
STAGE = """
const g = window.game;
document.getElementById('root').style.visibility = document.getElementById('hud').style.visibility = 'hidden';
window.place = (x, h, z, yaw, pitch, fov) => { g.moveCamera = () => {
  const c = g.camera, r = Math.PI / 180;
  c.position.set(x, g.session.map.height(x, z) + h, z);
  c.rotation.set(pitch * r, yaw * r, 0, 'YXZ');
  c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld();
}; };
"""


def shoot(map_id, weather, places, out, port, size):
    each = f'const p={[[float(n) for n in p.split(",")] for p in places]};window.place(...p[i]);'
    cmd = ['node', 'tools/shot.mjs', f'/?auto=solo&map={map_id}&weather={weather}&bots=0&seed=7&q=high', str(out), '--port', str(port), '--size', size,
           '--frames', str(len(places)), '--gap', '1800', '--wait', '600', '--eval', STAGE, '--each', each]
    run = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
    files = [out] if len(places) == 1 else [out.with_name(f'{out.stem}-{i}.png') for i in range(len(places))]
    if not all(f.exists() and max(ImageStat.Stat(Image.open(f).convert('L')).stddev) > 5 for f in files):
        sys.exit(f'{map_id} {weather}: no picture\n{run.stdout[-1500:]}{run.stderr[-1500:]}')
    return files


def until_up(port):
    for _ in range(240):
        try:
            socket.create_connection(('localhost', port), 1).close()
            return
        except OSError:
            time.sleep(0.5)
    sys.exit(f'no dev server on {port}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('map')
    ap.add_argument('--look')
    ap.add_argument('--weather', default='golden')
    ap.add_argument('--sheet', default='sheet.jpg')
    ap.add_argument('--port', type=int, default=5317)
    a = ap.parse_args()
    server = subprocess.Popen(['node', 'node_modules/vite/bin/vite.js', '--port', str(a.port), '--strictPort'], cwd=ROOT, env={**os.environ, 'STILL': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        until_up(a.port)
        with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(3) as pool:
            tmp = Path(tmp)
            if a.look:
                shots = [Image.open(f).convert('RGB') for f in shoot(a.map, a.weather, a.look.split(';'), tmp / 'look.png', a.port, '960x540')]
                sheet = Image.new('RGB', (1920, 540 * -(-len(shots) // 2)))
                for i, s in enumerate(shots):
                    sheet.paste(s, (960 * (i % 2), 540 * (i // 2)))
                sheet.save(a.sheet, quality=88)
                return
            moods, card = PLACES[a.map]
            jobs = {m: pool.submit(shoot, a.map, w, [p], tmp / f'{m}.png', a.port, '2560x1440') for m, (w, p) in moods.items()}
            OUT.mkdir(parents=True, exist_ok=True)
            for m, job in jobs.items():
                img = Image.open(job.result()[0]).convert('RGB')
                img.resize((1920, 1080), Image.LANCZOS).save(OUT / f'{a.map}-{m}.webp', quality=80, method=6)
                if m == card:
                    img.crop((128, 0, 2432, 1440)).resize((768, 480), Image.LANCZOS).save(OUT / f'{a.map}-card.webp', quality=82, method=6)
            for f in sorted(OUT.glob(f'{a.map}-*.webp')):
                print(f.name, f.stat().st_size // 1024, 'KB')
    finally:
        server.kill()


main()
