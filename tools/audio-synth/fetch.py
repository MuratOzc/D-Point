"""python tools/audio-synth/fetch.py [key ...]: gets the recordings listed in art/_work/audio/sonniss.json again.

They are single files inside the free GDC archives of sonniss.com, read by byte range, so nobody downloads 300 GB for 300 MB.
Licence: https://sonniss.com/gdc-bundle-license/ (use inside a game is free; the recordings themselves may not be passed on)."""
import io
import json
import os
import struct
import subprocess
import sys
import threading
import urllib.request
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', '_work', 'audio')
UA = {'User-Agent': 'asset-fetch/1.0 (generic client)'}
LONGEST, BLOCK = 80_000_000, 1 << 20


def read(url, a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={**UA, 'Range': f'bytes={a}-{b}'}), timeout=180).read()


class Remote(io.RawIOBase):
    """A file on a server as far as zipfile needs one."""

    def __init__(self, url):
        self.url, self.pos, self.cache = url, 0, {}
        self.size = int(urllib.request.urlopen(urllib.request.Request(url, headers=UA, method='HEAD'), timeout=60).headers['Content-Length'])

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, o, whence=0):
        self.pos = (0, self.pos, self.size)[whence] + o
        return self.pos

    def readinto(self, out):
        k, o = divmod(self.pos, BLOCK)
        if self.pos >= self.size:
            return 0
        if k not in self.cache:
            self.cache[k] = read(self.url, k * BLOCK, min(self.size, (k + 1) * BLOCK) - 1)
        part = self.cache[k][o:o + len(out)]
        out[:len(part)] = part
        self.pos += len(part)
        return len(part)


indexes, lock = {}, threading.Lock()


def entry(url, member):
    with lock:
        slot = indexes.setdefault(url, [threading.Lock(), None])
    with slot[0]:
        if slot[1] is None:
            slot[1] = {i.filename: i for i in zipfile.ZipFile(io.BufferedReader(Remote(url), 1 << 18)).infolist()}
    return slot[1][member]


def get(job):
    key, src = job
    out = os.path.join(DIR, key + '.flac')
    if os.path.exists(out):
        return
    i = entry(src['zip'], src['file'])
    name, extra = struct.unpack('<HH', read(src['zip'], i.header_offset + 26, i.header_offset + 29))
    a = i.header_offset + 30 + name + extra
    raw = read(src['zip'], a, a + min(i.compress_size, LONGEST) - 1)
    if i.compress_type:
        raw = zlib.decompressobj(-15).decompress(raw)
    at = raw.find(b'fmt ')
    channels = struct.unpack_from('<H', raw, at + 10)[0] if at >= 0 else 1
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '-', '-vn', '-map_metadata', '-1', *(['-af', 'pan=mono|c0=c0'] if channels > 2 else []), '-ar', '48000', '-c:a', 'flac', out], input=raw, check=True)
    print(key, flush=True)


if __name__ == '__main__':
    table = json.load(open(os.path.join(DIR, 'sonniss.json'), encoding='utf8'))
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(get, [(k, v) for k, v in table.items() if not sys.argv[1:] or k in sys.argv[1:]]))
