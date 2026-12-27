"""Access to the recordings in art/_work/audio; SOURCES.md there says where each came from and on what terms."""
import functools
import hashlib
import html
import os
import re
import subprocess
import time
import urllib.parse
import urllib.request
import numpy as np
from scipy.signal import resample_poly
from dsp import SR, bp, db, hp, peak, rms, secs

DVIDS = {
    '1025881': 'Bradley 25 mm single shots',
    '1027908': 'Bradley 25 mm bursts with valley tail; diesel idle',
    '800945': 'M2 .50 cal bursts',
    '882364': 'M1A2 crew compartment on the move',
    '883259': 'M1A2 turbine at idle',
    '397679': 'M1A2 turbine under load',
    '795698': 'M109 diesel under load',
    '759869': 'F-16 afterburner take-off',
    '593024': 'A-10 cockpit in flight',
}
COMMONS = {
    'birds': 'Birdsong_mild_sunny_day.ogg',
    'garden': 'Birds_singing_in_garden.ogg',
    'rain': 'Rain_and_thunder_(1).ogg',
    'thunder': 'Rain_thunder_and_birds.ogg',
}
BSB = {
    '0154': 'Strong wind 4', '0155': 'Whistling of the Wind 2', '0698': 'Sea Waves', '0710': 'Electric pump and water', '0754': 'Crows 1',
    '0795': 'Large ratchet', '0823': 'Small Stream', '0964': 'Impact wrench 1', '0965': 'Impact wrench 2', '1020': 'Field cricket',
    '1133': 'Manual chain hoist', '1294': 'Big rain on car roof', '1447': 'Small Waves, Froth and Beach', '1450': 'Strong wind and trees 1',
    '1635': 'Wheelbarrow of limestone, filling', '1780': 'Sun and Heat 2', '2573': 'Gulls on the Harbor', '2718': 'Thunder 1', '3113': 'Thunder 2',
    '3114': 'Thunder 3', '3115': 'Thunder 4', '3116': 'Thunder 5', '3179': 'Thunder 6', '3180': 'Thunder 7', '3181': 'Thunder 8',
    '3184': 'Thunder 11',
}
NOTES = {
    'cello': ('VSCO-2-CE', 'Strings/Cello Section/spic/spic_{}_v2_RR1.wav', {50: 'D2', 57: 'A2', 53: 'F2', 60: 'C3', 64: 'E3', 71: 'B3', 67: 'G3'}),
    'violins': ('VSCO-2-CE', 'Strings/Violin Section/Spic/VlnEns_Spic_{}_v2_rr1.wav', {72: 'C4', 76: 'E4'}),
    'trombone': ('VSCO-2-CE', 'Brass/Tenor Trombone/stac/tenortbn_stac_{}_v4_rr1.wav', {46: 'A#1'}),
    'piano': ('VCSL', 'Chordophones/Zithers/Grand Piano, Steinway B/NoSus/JHPiano_NoSus_Close_{}_vl3_rr1.wav', {38: 'D2', 40: 'E2', 42: 'F#2', 46: 'A#2', 44: 'G#2'}),
}
DIR = os.environ.get('HD_AUDIO_SRC', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', '_work', 'audio'))
UA = {'User-Agent': 'asset-fetch/1.0 (generic client)'}


def fetch_note(instrument, name):
    repo, path, _ = NOTES[instrument]
    path = path.format(name)
    out = os.path.join(DIR, os.path.basename(path))
    if not os.path.exists(out):
        os.makedirs(DIR, exist_ok=True)
        url = f'https://raw.githubusercontent.com/sgossner/{repo}/master/{urllib.parse.quote(path)}'
        data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
        with open(out, 'wb') as f:
            f.write(data)
    return out


def fetch_commons(i):
    name = COMMONS[i]
    out = os.path.join(DIR, f'pd_{i}.ogg')
    if not os.path.exists(out):
        os.makedirs(DIR, exist_ok=True)
        page = urllib.request.urlopen(urllib.request.Request(f'https://commons.wikimedia.org/wiki/File:{name}', headers=UA), timeout=60).read().decode('utf8', 'ignore')
        if 'PD-author' not in page:
            raise RuntimeError(f'{name}: no longer marked public domain')
        h = hashlib.md5(name.encode()).hexdigest()
        url = f'https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(name)}'
        with open(out, 'wb') as f:
            f.write(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read())
        time.sleep(5)
    return out


def fetch_bsb(i):
    out = os.path.join(DIR, f'bsb_{i}.ogg')
    if not os.path.exists(out):
        raise RuntimeError(f'"{BSB[i]}" has to be downloaded by hand from https://bigsoundbank.com/s{i}.html (the site asks programs to stay out of its sound files) and saved as {out}')
    return out


def fetch(i):
    kept = os.path.join(DIR, f'{i}.flac')
    if os.path.exists(kept):
        return kept
    if i in COMMONS:
        return fetch_commons(i)
    if i in BSB:
        return fetch_bsb(i)
    out = os.path.join(DIR, f'dv_{i}.m4a')
    if os.path.exists(out):
        return out
    os.makedirs(DIR, exist_ok=True)
    page = urllib.request.urlopen(urllib.request.Request(f'https://www.dvidshub.net/video/{i}', headers=UA), timeout=60).read().decode('utf8', 'ignore')
    if 'PUBLIC DOMAIN' not in page:
        raise RuntimeError(f'{i}: page no longer states PUBLIC DOMAIN')
    url = sorted(set(re.findall(r'https?://[^"\' ]+\.mp4', html.unescape(page))))[0]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-user_agent', UA['User-Agent'], '-i', url, '-vn', '-c:a', 'copy', out], check=True)
    return out


@functools.lru_cache(16)
def whole(i, side=None):
    pick = ['-ac', '1'] if side is None else ['-af', f'pan=mono|c0=c{side}']
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', fetch(i), *pick, '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32)


def rec(i, a, b, side=None):
    """side 0 or 1 takes one channel of a stereo recording."""
    return whole(i, side)[secs(a):secs(b)].astype(float)


def cut(i, a, d, fade=0.03):
    """One event out of a recording, from just before its onset, faded at the end."""
    x = rec(i, max(0, a - 0.012), a + d)
    x[:48] *= np.linspace(0, 1, 48)
    f = min(len(x), secs(fade))
    x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2
    return x / peak(x)


def repitch(x, ratio):
    """ratio > 1 is higher and shorter."""
    up, down = 200, int(round(200 * ratio))
    return resample_poly(x, up, down)


def onset(x, a, b, rel=0.12):
    s = x[secs(a):secs(b)]
    return secs(a) + int(np.argmax(np.abs(s) > rel * peak(s))) - 24


def _single(x, start, last, body, xf, length):
    """Shot body from one round, reverberant tail from the final round of the burst."""
    n = secs(length)
    a = np.zeros(n)
    t = x[last:last + n]
    a[: len(t)] = t
    k, f = secs(body), secs(xf)
    w = np.ones(n)
    w[k:k + f] = np.cos(np.linspace(0, np.pi / 2, f))
    w[k + f:] = 0
    s = x[start:start + n]
    s = np.pad(s, (0, n - len(s)))
    y = s * w + a * np.sqrt(1 - w ** 2)
    y[:24] *= np.linspace(0, 1, 24)
    return y


@functools.lru_cache(None)
def ac25():
    """Clean individual 25 mm rounds, 2.2 s each."""
    x = hp(whole('1025881'), 32)
    last1, last2 = onset(x, 82.2, 82.35), onset(x, 68.3, 68.45)
    out = []
    for t, last in ((67.2, last2), (67.47, last2), (67.75, last2), (68.03, last2), (81.85, last1), (82.2, last1), (77.18, last1), (77.5, last1), (77.82, last1)):
        out.append(_single(x, onset(x, t, t + 0.13), last, 0.2, 0.05, 2.2))
    return out


@functools.lru_cache(None)
def ac25_valley():
    """25 mm heard with the full valley response: last round of the burst and what follows."""
    x = hp(whole('1027908'), 105, 3)
    o = onset(x, 88.97, 89.05, 0.3)
    return x[o:o + secs(2.45)].copy()


@functools.lru_cache(None)
def m2():
    x = hp(whole('800945'), 40)
    last1, last2 = onset(x, 34.1, 34.16, 0.5), onset(x, 47.1, 47.16, 0.5)
    out = []
    for t, last in ((32.6, last1), (32.79, last1), (32.99, last1), (33.18, last1), (33.55, last1), (46.0, last2), (46.28, last2), (46.65, last2)):
        out.append(_single(x, onset(x, t, t + 0.06, 0.5), last, 0.07, 0.02, 1.15))
    return out


def third_octave(x):
    s = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    c = 1000 * 2 ** (np.arange(-15, 13) / 3)
    p = [np.mean(s[(f >= a / 2 ** (1 / 6)) & (f < a * 2 ** (1 / 6))]) + 1e-20 for a in c]
    return c, 10 * np.log10(p)


def match(x, ref, amount=0.8, lo=35, hi=11000):
    """Points for an EQ that moves x towards the third-octave balance of ref."""
    c, a = third_octave(x)
    _, b = third_octave(ref)
    d = (b - a) * amount
    m = (c > 100) & (c < 3000)
    d -= np.mean(d[m])
    d = np.convolve(np.pad(d, 1, mode='edge'), [0.25, 0.5, 0.25], 'valid')
    return [(f, float(np.clip(g, -24, 18))) for f, g in zip(c, d) if lo <= f <= hi]


def notch(x, tones, width=0.04, depth=-18):
    """Spectral dip around steady whines (circular)."""
    s = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.zeros(len(f))
    for t in tones:
        g = np.minimum(g, depth * np.exp(-0.5 * ((f - t) / (t * width / 2)) ** 2))
    return np.fft.irfft(s * db(g), len(x))
