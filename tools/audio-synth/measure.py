"""Loudness, peaks and clicks of rendered scenes.

python tools/audio-synth/measure.py scene.wav ...  [--curve] [--bands]
--curve prints momentary loudness every half second, --bands the K-weighted level of each octave against the whole.
"""
import sys

import numpy as np
from scipy.io import wavfile

from dsp import OCT, SR, kweight, secs


def power(x):
    return sum(kweight(np.concatenate([c, np.zeros(secs(0.4))])) ** 2 for c in x.T)


def windows(p, width, hop):
    c = np.concatenate([[0], np.cumsum(p)])
    w = secs(width)
    if len(c) <= w:
        return c[-1:] / w
    i = np.arange(0, len(c) - w, secs(hop))
    return (c[i + w] - c[i]) / w


def lufs(p):
    return -0.691 + 10 * np.log10(np.maximum(p, 1e-12))


def integrated(p):
    b = windows(p, 0.4, 0.1)
    b = b[lufs(b) > -70]
    if not len(b):
        return -99.0
    b = b[lufs(b) > lufs(b.mean()) - 10]
    return float(lufs(b.mean()))


def clicks(x):
    """Isolated jumps: far above the slope of the 4 ms on both sides, unlike the onset of a real sound."""
    out = []
    for c in x.T:
        d = np.abs(np.diff(c, prepend=c[0]))
        w = secs(0.004)
        cs = np.concatenate([[0], np.cumsum(d ** 2)])
        i = np.arange(w + 4, len(d) - w - 4)
        before = np.sqrt((cs[i - 3] - cs[i - 3 - w]) / w)
        after = np.sqrt((cs[i + 4 + w] - cs[i + 4]) / w)
        hit = i[(d[i] > 9 * np.maximum(before, after)) & (d[i] > 0.0015)]
        out += list(hit / SR)
    return sorted({round(float(t), 2) for t in out})


def bands(x):
    """K-weighted energy per octave in dB against the total: what the ear gets, not what the meter shows."""
    s = sum(np.abs(np.fft.rfft(kweight(c))) ** 2 for c in x.T)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return [10 * np.log10(s[(f >= c / 2 ** .5) & (f < c * 2 ** .5)].sum() / s.sum() + 1e-9) for c in OCT]


def centroid(x):
    s = np.abs(np.fft.rfft(x.mean(1))) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return float((s * f).sum() / max(s.sum(), 1e-12))


if __name__ == '__main__':
    curve = '--curve' in sys.argv
    print(f'{"scene":18s} {"peak":>6s} {"Mmax":>6s} {"Smax":>6s} {"Int":>6s} {"centroid":>8s}  clicks')
    for f in [a for a in sys.argv[1:] if not a.startswith('--')]:
        sr, x = wavfile.read(f)
        assert sr == SR
        x = x.reshape(len(x), -1) / (np.iinfo(x.dtype).max if x.dtype.kind == 'i' else 1.0)
        p = power(x)
        m = lufs(windows(p, 0.4, 0.05))
        name = f.replace('\\', '/').split('/')[-1][:-4]
        c = clicks(x)
        print(f'{name:18s} {20 * np.log10(np.abs(x).max() + 1e-9):6.1f} {m.max():6.1f} {lufs(windows(p, 3, 0.1)).max():6.1f} {integrated(p):6.1f} {centroid(x):8.0f}  {len(c)} {c[:6] if c else ""}')
        if '--bands' in sys.argv:
            print('   ' + ' '.join(f'{c:g}:{v:.0f}' for c, v in zip(OCT, bands(x))))
        if curve:
            print('   ' + ' '.join(f'{v:.0f}' for v in lufs(windows(p, 0.4, 0.5))))
