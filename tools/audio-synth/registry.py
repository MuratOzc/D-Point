import numpy as np
from dsp import db, limit, momentary, peak, trim

SOUNDS = {}


def sound(rate=64, loop=False, stereo=False):
    """Register a renderer returning a list of variants. rate = Opus kbit/s."""
    def reg(f):
        SOUNDS[f.__name__] = dict(fn=f, rate=rate, loop=loop, stereo=stereo)
        return f
    return reg


def fit(x, n):
    return x[:n] if len(x) >= n else np.pad(x, (0, n - len(x)))


def mix(n, *layers):
    """Sum layers after bringing each to 0 LUFS momentary, then to its own level in dB."""
    out = np.zeros(n)
    for x, g in layers:
        out += fit(x, n) * db(g - momentary(x))
    return out


def finish(x, crest=3.0, tail=0.3, thr=-60):
    """Trim the tallest peaks by up to `crest` dB and leave 1 dB of headroom."""
    x = trim(x, thr, 0.05, tail)
    return limit(x / peak(x) * db(crest))
