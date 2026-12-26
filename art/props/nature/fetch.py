"""python art/props/nature/fetch.py <folder>: collects the scans (Poly Haven, CC0) that the scripts beside this file start from, as <folder>/<name>/<name>.gltf with 2K pictures. Files that are already there and whole stay."""
import hashlib
import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SCANS = ['namaqualand_boulder_03', 'namaqualand_boulder_04', 'boulder_01', 'rock_moss_set_02', 'rock_face_01',
         'namaqualand_cliff_01', 'mountainside', 'dead_tree_trunk', 'tree_stump_01', 'tree_stump_02']


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetcher/1.0'}), timeout=90).read()


def files(name):
    g = json.loads(get(f'https://api.polyhaven.com/files/{name}'))['gltf']['2k']['gltf']
    return [(OUT / name / f'{name}.gltf', g)] + [(OUT / name / k, v) for k, v in g['include'].items()]


def fetch(job):
    path, f = job
    if path.exists() and hashlib.md5(path.read_bytes()).hexdigest() == f['md5']:
        return
    data = get(f['url'])
    if hashlib.md5(data).hexdigest() != f['md5']:
        raise RuntimeError(f'{path}: broken download')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


OUT = Path(sys.argv[1])
with ThreadPoolExecutor(6) as pool:
    jobs = [j for js in pool.map(files, SCANS) for j in js]
    list(pool.map(fetch, jobs))
print(len(jobs), 'files')
