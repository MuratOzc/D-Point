"""Shared DSP for the HULLDOWN sound renderer. numpy + scipy only."""
import zlib
import numpy as np
from scipy.signal import butter, sosfilt, lfilter, fftconvolve

SR = 48000
OCT = (31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000)


def rng(name):
    return np.random.default_rng(zlib.crc32(name.encode()))


def db(x):
    return 10 ** (np.asarray(x, float) / 20)


def secs(s):
    return int(round(s * SR))


def rms(x):
    return float(np.sqrt(np.mean(np.square(x))) + 1e-12)


def peak(x):
    return float(np.max(np.abs(x)) + 1e-12)



def _sos(kind, f, order):
    f = np.clip(np.asarray(f, float), 5, SR * 0.47)
    return butter(order, f, kind, fs=SR, output='sos')


def lp(x, f, order=2):
    return sosfilt(_sos('lowpass', f, order), x)


def hp(x, f, order=2):
    return sosfilt(_sos('highpass', f, order), x)


def bp(x, lo, hi, order=2):
    return sosfilt(_sos('bandpass', (lo, min(hi, SR * 0.46)), order), x)


def reson(x, f, t60):
    """Two-pole resonator with unit peak gain."""
    r = 10 ** (-3 / (t60 * SR))
    w = 2 * np.pi * f / SR
    return lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], x)


def curve(points):
    f = np.log([p[0] for p in points])
    g = np.array([p[1] for p in points], float)
    return lambda fr: db(np.interp(np.log(np.maximum(fr, 1)), f, g))


def eq(x, points):
    """Minimum-phase EQ from (Hz, dB) points, so transients never pre-ring."""
    n = 8192
    fr = np.fft.rfftfreq(n, 1 / SR)
    mag = np.maximum(curve(points)(fr), 1e-5)
    full = np.concatenate([np.log(mag), np.log(mag[-2:0:-1])])
    c = np.fft.ifft(full).real
    w = np.zeros(n)
    w[0] = w[n // 2] = 1
    w[1:n // 2] = 2
    h = np.fft.ifft(np.exp(np.fft.fft(c * w))).real[: n // 2]
    return fftconvolve(x, h)[: len(x)]


def ceq(x, points):
    """Circular zero-phase EQ for loops."""
    return np.fft.irfft(np.fft.rfft(x) * curve(points)(np.fft.rfftfreq(len(x), 1 / SR)), len(x))


def cconv(x, h):
    """Circular convolution of a loop with a short kernel."""
    k = np.zeros(len(x))
    for i in range(0, len(h), len(x)):
        s = h[i:i + len(x)]
        k[: len(s)] += s
    return np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(k), len(x))



def noise(n, r, points=None):
    """Gaussian noise, periodic over n. Points are octave-band levels: a flat curve is pink, not white."""
    f = np.fft.rfftfreq(n, 1 / SR)
    s = r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))
    if points is not None:
        s *= curve(points)(f) / np.sqrt(np.maximum(f, 1))
    s[f < 12] = 0
    x = np.fft.irfft(s, n)
    return x / rms(x)


def wander(n, r, lo, hi):
    """Slow periodic random control signal, unit variance."""
    f = np.fft.rfftfreq(n, 1 / SR)
    s = np.zeros(len(f), complex)
    m = (f >= lo) & (f <= hi)
    if not m.any():
        m[1] = True
    s[m] = r.standard_normal(m.sum()) + 1j * r.standard_normal(m.sum())
    x = np.fft.irfft(s, n)
    return x / rms(x)


def burst(n, r, levels, t60, attack=0.0004, turb=0.35):
    """Octave-band noise burst: per-band level (dB) and decay (s), with turbulent flutter."""
    t = np.arange(n) / SR
    out = np.zeros(n)
    for i, fc in enumerate(OCT):
        l, d = levels[i], t60[i]
        if l is None:
            continue
        m = min(n, secs(d * 1.7) + 64)
        x = bp(r.standard_normal(m + 512), fc / 1.42, fc * 1.42)[512:]
        a = attack if np.isscalar(attack) else attack[i]
        env = np.exp(-6.91 * t[:m] / d) * (1 - np.exp(-t[:m] / max(a, 1 / SR)))
        if turb:
            w = lp(r.standard_normal(m + 4096), np.clip(fc / 6, 6, 60))[4096 - 0:][:m]
            env = env * np.exp(turb * w / rms(w))
        fade = np.minimum(1, (m - np.arange(m)) / 256)
        out[:m] += x / rms(x) * env * fade * db(l)
    return out


def friedlander(n, T, b=1.2):
    """Ideal blast wave: instant overpressure, exponential decay, negative phase."""
    t = np.arange(n) / SR
    return (1 - t / T) * np.exp(-b * t / T)


def thump(n, f0, f1, glide, t60, attack=0.002):
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / glide)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-6.91 * t / t60) * (1 - np.exp(-t / attack))


def modal(n, r, f0, count, spread=1.0, t60=1.0, damp=0.7, tilt=-3.0, fmax=11000, strike=2500.0):
    """Struck metal: inharmonic plate modes, high ones decay faster. strike = contact bandwidth in Hz."""
    t = np.arange(n) / SR
    out = np.zeros(n)
    f = f0
    for k in range(count):
        if f > fmax:
            break
        a = db(tilt * np.log2(f / f0)) / (1 + (f / strike) ** 2) * r.uniform(0.35, 1)
        d = t60 * (f0 / f) ** damp * r.uniform(0.6, 1.3)
        m = min(n, secs(d * 1.2) + 64)
        beat = 1 + 0.25 * np.sin(2 * np.pi * r.uniform(1, 9) * t[:m] + r.uniform(0, 6))
        out[:m] += a * beat * np.sin(2 * np.pi * f * t[:m] + r.uniform(0, 6.28)) * np.exp(-6.91 * t[:m] / d) * np.minimum(1, (m - np.arange(m)) / 128)
        f *= 1 + spread * r.uniform(0.12, 0.42) / (1 + 0.06 * k)
    k = secs(0.0003)
    out[:k] *= np.linspace(0, 1, k)
    return out


def place(out, x, at, g=1.0):
    i = secs(at)
    if i >= len(out) or i < 0:
        return
    m = min(len(x), len(out) - i)
    out[i:i + m] += x[:m] * g


def debris(n, r, count, peak_t, spread, lo=250, hi=3500, size=0.02, metal=0.0):
    """Falling clods, gravel and splinters."""
    out = np.zeros(n)
    for _ in range(count):
        at = r.gamma(2.2, spread) + peak_t * r.uniform(0.2, 1)
        f = np.exp(r.uniform(np.log(lo), np.log(hi)))
        m = secs(size * r.uniform(0.4, 2.2) * (700 / f) ** 0.4) + 32
        if r.random() < metal:
            g = modal(m * 5, r, f * 1.4, 7, 1.2, 0.09, strike=6000)
        else:
            g = bp(r.standard_normal(m), f / 1.5, f * 1.5) * np.exp(-6 * np.arange(m) / m)
        place(out, g / (rms(g) + 1e-9), at, 0.09 * np.exp(r.normal(0, 0.7)) * (600 / f) ** 0.25 * np.exp(-at * 0.55))
    return out


def valley_ir(r, length=3.6, bright=1.0, first=0.11):
    """Open-country impulse response: ground slap, treeline and hillside echoes, long low tail."""
    n = secs(length)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k in range(16):
        at = first * (1 + k * 0.85) * r.uniform(0.82, 1.18)
        if at > length * 0.7:
            break
        m = secs(r.uniform(0.05, 0.16) * (1 + at))
        e = r.standard_normal(m) * np.sin(np.pi * np.linspace(0, 1, m) ** 0.55) ** 1.5
        e = lp(e, 3800 * bright / (1 + 3.2 * at))
        place(out, e / rms(e), at, 0.7 / (1 + 2.6 * at) * r.uniform(0.45, 1.1))
    d = burst(n, r, (0, 0, -1, -2, -4, -8, -14, -22, -34, None), (3.4, 3.2, 2.8, 2.4, 1.9, 1.3, 0.9, 0.6, 0.3, 0.2), 0.12, 0.3)
    out += d / rms(d[: secs(0.5)]) * 0.35 * np.clip(t / 0.25, 0, 1)
    out *= np.clip((length - t) / 0.6, 0, 1)
    return out / np.sqrt(np.sum(out ** 2))


def wet(x, ir, level):
    """Reverb whose energy sits `level` dB below the dry sound."""
    w = fftconvolve(x, ir)[: len(x)]
    return w * (np.sqrt(np.sum(x ** 2)) / (np.sqrt(np.sum(w ** 2)) + 1e-12)) * db(level)


def drive(x, g, bias=0.0):
    """Soft saturation on a peak-normalised signal. Adds the harmonics small speakers need."""
    y = np.tanh(g * x / peak(x) + bias) - np.tanh(bias)
    return y / peak(y)



def limit(x, ceil=0.89, look=0.002, rel=0.08):
    """Look-ahead peak limiter."""
    n = secs(look)
    a = np.abs(x)
    from scipy.ndimage import maximum_filter1d
    need = np.minimum(1, ceil / np.maximum(maximum_filter1d(a, 2 * n + 1), 1e-9))
    g = np.empty_like(need)
    c = np.exp(-1 / (rel * SR))
    s = 1.0
    for i, v in enumerate(need):
        s = v if v < s else v + (s - v) * c
        g[i] = s
    k = np.hanning(n * 2 + 1)
    g = np.convolve(np.pad(g, n, mode='edge'), k / k.sum(), 'valid')
    return np.clip(x * g, -ceil * 1.02, ceil * 1.02)


def kweight(x):
    y = lfilter([1.53512485958697, -2.69169619940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], x)
    return lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y)


def momentary(x):
    """Loudest 400 ms, BS.1770, one channel."""
    k = kweight(np.concatenate([x, np.zeros(secs(0.4))]))
    c = np.concatenate([[0], np.cumsum(k ** 2)])
    w = secs(0.4)
    i = np.arange(0, len(c) - w, secs(0.01))
    return float(-0.691 + 10 * np.log10(np.max(c[i + w] - c[i]) / w + 1e-12))


def loop_loudness(x):
    k = kweight(np.concatenate([x[-SR // 2:], x]))[SR // 2:]
    return float(-0.691 + 10 * np.log10(np.mean(k ** 2) + 1e-12))


def centroid(x):
    s = np.abs(np.fft.rfft(x)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return float(np.sum(s * f) / (np.sum(s) + 1e-20))


def loopify(x, n, fade):
    """Equal-power crossfade of the overhang into the start; result repeats seamlessly."""
    assert len(x) >= n + fade
    y = x[:n].copy()
    a = np.linspace(0, np.pi / 2, fade)
    y[:fade] = x[:fade] * np.sin(a) + x[n:n + fade] * np.cos(a)
    return y


def fade_out(x, s):
    n = min(len(x), secs(s))
    x = x.copy()
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x


def trim(x, thr_db=-62, keep=0.03, tail=0.15):
    """Drop inaudible tail, then fade."""
    a = np.abs(x) > peak(x) * db(thr_db)
    end = min(len(x), int(np.max(np.nonzero(a))) + secs(keep))
    return fade_out(x[:end], tail)
