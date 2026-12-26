"""Cuts, compresses and levels a take, copies the filters of src/sound/radio/set.ts for the check, and measures a voice."""
import numpy as np
from scipy import signal

RATE = 24000
LEVEL = -18.0


def db(x):
    return 10 ** (x / 20)


def level(a, rate=RATE):
    """Loudness of the spoken part: K-weighted, the louder half of the 100 ms blocks."""
    b, k = signal.butter(2, 90, "high", fs=rate, output="sos"), signal.butter(1, 1500, "high", fs=rate, output="sos")
    x = signal.sosfilt(b, a) + 0.58 * signal.sosfilt(k, a)
    n = rate // 10
    e = np.sort([np.mean(x[i:i + n] ** 2) for i in range(0, max(1, len(x) - n + 1), n // 4)])
    return 10 * np.log10(np.mean(e[len(e) // 2:]) + 1e-12) - 0.691


def trim(a, rate=RATE):
    n = rate // 100
    e = np.sqrt(np.convolve(a * a, np.ones(n) / n, "same"))
    on = np.flatnonzero(e > max(e.max() * 0.018, 2e-4))
    if not len(on):
        return a[:0]
    a = a[max(0, on[0] - n * 2): on[-1] + n * 5].copy()
    a[:n] *= np.linspace(0, 1, n)
    a[-3 * n:] *= np.linspace(1, 0, 3 * n) ** 2
    return a


def squeeze(a, rate, threshold, ratio, attack=0.004, release=0.09):
    env, up, down, g = 0.0, np.exp(-1 / (attack * rate)), np.exp(-1 / (release * rate)), np.empty(len(a))
    for i, v in enumerate(np.abs(a)):
        env = v + (env - v) * (up if v > env else down)
        g[i] = env
    over = np.maximum(0, 20 * np.log10(g + 1e-9) - threshold)
    return a * db(-over * (1 - 1 / ratio))


def shape(raw, speed=1.0, push=1.0):
    """`push` 0..1.5 is how hard the voice is pressed."""
    a = trim(np.asarray(raw, np.float64))
    if len(a) < RATE // 8:
        return a
    if speed != 1:
        a = signal.resample(a, int(len(a) / speed))
    a = signal.sosfilt(signal.butter(2, 85, "high", fs=RATE, output="sos"), a)
    a *= db(-20 - level(a))
    a = squeeze(a, RATE, -24 - 3 * push, 2.2 + push)
    a *= db(-20 - level(a))
    k = 1 + 1.6 * push
    a = np.tanh(a * k) / k
    a *= db(LEVEL - level(a))
    top = np.abs(a).max()
    return a * min(1, 0.97 / top)


def biquad(a, kind, hz, q=0.7, gain=0.0, rate=RATE):
    """As the Web Audio API defines its BiquadFilterNode, where Q of low and high pass is in dB."""
    w, big = 2 * np.pi * min(hz, rate * 0.499) / rate, 10 ** (gain / 40)
    c, al = np.cos(w), np.sin(w) / (2 * (db(q) if kind in ("lowpass", "highpass") else q))
    b, d = {
        "lowpass": ([(1 - c) / 2, 1 - c, (1 - c) / 2], [1 + al, -2 * c, 1 - al]),
        "highpass": ([(1 + c) / 2, -1 - c, (1 + c) / 2], [1 + al, -2 * c, 1 - al]),
        "bandpass": ([al, 0, -al], [1 + al, -2 * c, 1 - al]),
        "peaking": ([1 + al * big, -2 * c, 1 - al * big], [1 + al / big, -2 * c, 1 - al / big]),
    }[kind]
    return signal.lfilter(np.array(b) / d[0], np.array(d) / d[0], a)


def on_air(a, far=0.3, seed=0):
    """What src/sound/radio/set.ts makes of a clip, near enough for the recogniser; without key clicks. The real thing: air.mjs."""
    high = 2900 - 300 * far
    x = biquad(biquad(biquad(a, "highpass", 360, 1.5), "highpass", 360, 1.5), "peaking", 1900, 0.9, 7)
    x = x + biquad(np.random.default_rng(seed).uniform(-1, 1, len(x)), "bandpass", 1700, 0.5) * db(-50 + 5 * far)
    x = squeeze(x, RATE, -34, 7, 0.003, 0.11) * db(17.5) * 0.9
    k = 4 + 0.8 * far
    x = np.where(x > 0, np.tanh(k * np.clip(x, -1, 1)), 0.82 * np.tanh(k * 1.35 * np.clip(x, -1, 1) / 0.82))
    x = biquad(biquad(biquad(biquad(x, "lowpass", high, 1), "lowpass", high, 1), "highpass", 234), "peaking", 1150, 1.8, 3.5)
    return x * db(LEVEL - level(x))
