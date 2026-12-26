"""Cutting single events out of the recordings in art/_work/audio and layering them."""
import functools
import numpy as np
from dsp import SR, cconv, db, fade_out, hp, loopify, lp, momentary, peak, place, rms, secs
from sources import rec, repitch, whole


@functools.lru_cache(None)
def level(key, win=0.005):
    x = hp(whole(key), 60)
    c = np.concatenate([[0], np.cumsum(x ** 2)])
    w, h = secs(win), secs(0.0025)
    i = np.arange(0, len(x) - w, h)
    e = 10 * np.log10((c[i + w] - c[i]) / w + 1e-12)
    return e - e.max()


@functools.lru_cache(None)
def events(key, floor=-26, rise=9, gap=0.18):
    e = level(key)
    c = np.concatenate([[0], np.cumsum(e)])
    i = np.arange(2, len(e) - 8)
    now = np.max([e[i + k] for k in range(6)], axis=0)
    a = np.maximum(0, i - 12)
    out, last = [], -9.0
    for i in i[(now > floor) & (now - (c[i] - c[a]) / (i - a) > rise)]:
        t = i * 0.0025
        if t - last > gap:
            j = i + int(np.argmax(np.diff(e[i - 1:i + 7])))
            out.append(round(max(0, j * 0.0025 - 0.002), 4))
            last = t
    return tuple(out)


@functools.lru_cache(None)
def starts(key, quiet=-34, floor=-22):
    e = level(key)
    out = []
    for t in events(key, floor, 9, 0.1):
        i = int(t / 0.0025)
        if i < 8 or e[max(0, i - 90):max(1, i - 6)].mean() < quiet:
            out.append(t)
    return tuple(out)


def take(key, at=0.0, d=None, fade=0.25, pitch=1.0, gate=None):
    x = whole(key)
    a = secs(at)
    y = x[a:a + secs(d) if d else None].astype(float)
    if gate is not None:
        y = y[max(0, int(np.argmax(np.abs(y) > peak(y) * db(gate))) - 48):]
    k = min(48, len(y))
    y[:k] *= np.linspace(0, 1, k)
    y = fade_out(y, min(fade, len(y) / SR * 0.8))
    if abs(pitch - 1) > 0.004:
        y = repitch(y, pitch)
    return y / peak(y)


def hit(key, k, d=0.6, fade=0.3, pitch=1.0, **o):
    t = events(key, **o)
    return take(key, t[k % len(t)], d, fade, pitch)


@functools.lru_cache(None)
def steady(key, d, depth=-24):
    e = level(key, 0.1)
    n = int(d / 0.0025)
    good = [i * 0.0025 for i in range(0, max(1, len(e) - n), 80) if e[i:i + n].min() > depth]
    return tuple(good) or (float(np.argmax(np.convolve(e, np.ones(min(n, len(e))) / n, 'valid')) * 0.0025),)


def texture(key, r, d, fade=0.4, pitch=1.0):
    t = steady(key, d * pitch)
    return take(key, t[r.integers(len(t))], d * pitch, fade, pitch)


def shape(x, full, fall, floor=-30):
    t = np.arange(len(x)) / SR
    k = db(floor)
    return x * (k + (1 - k) * np.exp(-np.maximum(t - full, 0) / fall))


def swell(x, up, hold=None, down=None):
    t = np.arange(len(x)) / SR
    y = x * np.clip(t / up, 0, 1) ** 1.5
    if hold is not None:
        y = y * np.exp(-np.maximum(t - hold, 0) / down)
    return y


def stack(seconds, *layers):
    """Sum of (sound, start s, dB): every sound first brought to 0 LUFS, so the numbers say what is heard."""
    out = np.zeros(secs(seconds))
    for x, at, g in layers:
        place(out, x * db(g - momentary(x)), at)
    return out


def weight(x, hz=160):
    return lp(x, hz, 3)


def ring(key, length, fade, r=None, at=None, pitch=1.0, low=30):
    d = (length + fade) * pitch + 0.1
    t = at if at is not None else steady(key, d)[r.integers(len(steady(key, d)))]
    x = rec(key, t, t + d)
    x = hp(repitch(x, pitch) if abs(pitch - 1) > 0.004 else x, low)
    return loopify(x, secs(length), secs(fade))


def even(x, k=0.6, win=0.6):
    n = secs(win)
    e = np.sqrt(np.maximum(cconv(x ** 2, np.hanning(n) / np.hanning(n).sum()), 1e-12))
    return x * (rms(x) / np.roll(e, -n // 2)) ** k
