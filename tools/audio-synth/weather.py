"""Weather and the voice of each place: rain, gales, blizzard, dust, thunder, surf, water, insects, ruins."""
import numpy as np
from dsp import *
from engines import lmix
from registry import finish, mix, sound
from sources import cut, rec, repitch
from world import level, stereo


def gust(n, r, lo=0.06, hi=0.35, flutter=0.12):
    """Breath of the wind around 1, periodic, never negative."""
    g = np.exp(0.24 * np.clip(wander(n, r, lo, hi), -1.8, 1.8) + 0.6 * flutter * wander(n, r, 0.6, 3.5))
    return g / np.mean(g)


def howl(n, r, g, centre, travel=0.5, width=0.3, lo=90, hi=2600, count=22):
    """Noise whose resonance climbs with every gust. Bands are periodic, so the loop stays seamless."""
    f = np.fft.rfftfreq(n, 1 / SR)
    want = np.log(centre) + 1.7 * travel * np.log(g)
    out = np.zeros(n)
    for fb in np.geomspace(lo, hi, count):
        s = (r.standard_normal(len(f)) + 1j * r.standard_normal(len(f))) * np.exp(-0.5 * (np.log(np.maximum(f, 1) / fb) / 0.085) ** 2)
        b = np.fft.irfft(s, n)
        out += b / rms(b) * np.exp(-0.5 * ((np.log(fb) - want) / width) ** 2)
    return out / rms(out)


def grains(n, r, count, lo, hi, d, weight=None, spread=0.8, soft=False):
    """Countless tiny knocks: drops, sand, ice. `weight` is a loudness curve over the loop."""
    y = np.zeros(n)
    shape = np.hanning(secs(d)) if soft else np.exp(-6 * np.arange(secs(d)) / secs(d))
    kinds = [bp(r.standard_normal(secs(d) + 64), f / 1.4, f * 1.4)[64:] * shape for f in np.exp(r.uniform(np.log(lo), np.log(hi), 40))]
    kinds = [k / (rms(k) + 1e-9) for k in kinds]
    at = r.integers(0, n, count)
    amp = np.exp(r.normal(0, spread, count)) * (weight[at] if weight is not None else 1)
    for i in range(count):
        k = kinds[i % 40]
        j = at[i]
        e = min(n, j + len(k))
        y[j:e] += k[: e - j] * amp[i]
        if e - j < len(k):
            y[: len(k) - (e - j)] += k[e - j:] * amp[i]
    return y / rms(y)


def steady(i, starts, n, low, side=False):
    """The same stretch of weather for both ears, taken at two moments (or from two channels) and closed to a loop."""
    fade = secs(2.0)
    return [loopify(hp(rec(i, a, a + n / SR + 2.05, c if side else None), low), n, fade) for c, a in enumerate(starts)]


@sound(loop=True, stereo=True, rate=72)
def amb_downpour():
    """Storm rain: the ground itself roars, single heavy drops close by."""
    n = secs(11.0)

    def ch(c):
        r = rng(f'dp{c}')
        g = gust(n, rng('dpg'), 0.1, 0.5, 0.05) ** 0.5
        real = loopify(hp(rec('rain', (17.5, 47.0)[c], (30.2, 59.7)[c]), 240, 2), n, secs(1.4))
        roar = noise(n, r, [(60, -16), (160, -6), (420, -1), (1100, 0), (2600, -3), (6000, -9), (13000, -20)])
        heavy = grains(n, r, 1500, 500, 3200, 0.018)
        return lmix((ceq(real, [(200, 3), (900, 2), (3000, -1), (9000, -7)]) * g, 0), (roar * g, 0), (heavy, -11))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=64)
def amb_gale():
    """Storm wind over open ground: weight below, a voice that rises with the gusts."""
    n = secs(16.0)
    g = gust(n, rng('gale'), 0.07, 0.4, 0.14)
    real = steady('0154', (0.5, 28.0), n, 45)

    def ch(c):
        r = rng(f'gale{c}')
        h = np.roll(g, secs(0.35 * c))
        body = noise(n, r, [(32, -8), (70, 0), (160, -1), (420, -8), (1200, -20), (5000, -38)])
        leaves = noise(n, r, [(700, -16), (2000, -2), (4200, 0), (8500, -8), (14000, -22)])
        return lmix((body * h ** 1.6, -2), (ceq(real[c], [(60, 0), (900, 0), (2500, -4), (8000, -10)]), 0), (howl(n, r, h, 330, 0.9, 0.34) * h ** 1.5, -4), (leaves * h ** 2.2, -15))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=64)
def amb_blizzard():
    """Driven snow: a hollow moan with a second voice above it and dry ice crystals on everything."""
    n = secs(15.0)
    g = gust(n, rng('blz'), 0.08, 0.45, 0.16)
    real = steady('0155', (24.0, 25.2), n, 45)

    def ch(c):
        r = rng(f'blz{c}')
        h = np.roll(g, secs(0.3 * c))
        body = noise(n, r, [(36, -9), (80, -1), (190, 0), (500, -8), (1500, -22), (5000, -40)])
        low, high = howl(n, r, h, 420, 0.8, 0.2), howl(n, r, h, 840, 0.7, 0.1, 400, 1900, 26)
        ice = noise(n, r, [(1200, -18), (3000, -4), (5500, 0), (9000, -7), (14000, -24)]) * np.exp(0.25 * wander(n, r, 3, 20))
        return lmix((body * h ** 1.4, -3), (real[c], 0), (low * h ** 1.5, -4), (high * h ** 2, -11), (ice * h ** 1.8, -11))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=64)
def amb_dust():
    """A dust wall: deep roar, sand hissing past in sheets."""
    n = secs(15.0)
    g = gust(n, rng('dst'), 0.08, 0.5, 0.18)

    def ch(c):
        r = rng(f'dst{c}')
        h = np.roll(g, secs(0.25 * c))
        roar = noise(n, r, [(30, -5), (65, 0), (150, -1), (380, -7), (1000, -17), (4000, -34)])
        sheet = noise(n, r, [(800, -14), (1900, -3), (3600, 0), (6500, -5), (11000, -18)]) * np.exp(0.3 * wander(n, r, 2, 14))
        sand = grains(n, r, 16000, 1400, 4600, 0.009, h ** 2, 0.6, True)
        return lmix((roar * h ** 1.5, 0), (howl(n, r, h, 240, 0.7, 0.4, 90, 1200) * h ** 1.4, -3), (sheet * h ** 2.2, -7), (sand, -13))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=56)
def amb_desert():
    """Hot open ground: air that hardly moves, sand creeping over sand."""
    n = secs(16.0)
    g = gust(n, rng('des'), 0.06, 0.3, 0.1)

    def ch(c):
        r = rng(f'des{c}')
        h = np.roll(g, secs(0.5 * c))
        air = noise(n, r, [(40, -5), (100, 0), (260, -3), (700, -12), (2000, -24), (7000, -42)])
        creep = grains(n, r, 9000, 1500, 4200, 0.011, h ** 3, 0.6, True)
        return lmix((air * h ** 1.2, 0), (howl(n, r, h, 210, 0.7, 0.3, 90, 900) * h ** 1.4, -4), (creep, -14))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=56)
def amb_pines():
    """Wind combed by a million needles: a wide soft sigh that comes and goes."""
    n = secs(26.0)
    g = gust(n, rng('pin'), 0.05, 0.28, 0.08) ** 0.7
    real = [level(x, 0.6) for x in steady('1450', (36.0, 36.0), n, 90, True)]

    def ch(c):
        r = rng(f'pin{c}')
        h = np.roll(g, secs(0.6 * c))
        sigh = noise(n, r, [(120, -14), (300, -5), (700, 0), (1500, -1), (3000, -6), (6500, -16), (13000, -34)])
        low = noise(n, r, [(40, -5), (100, 0), (260, -5), (800, -18), (3000, -40)])
        return lmix((ceq(real[c], [(100, -3), (300, 0), (2000, 0), (5000, -6), (12000, -16)]), 0), (sigh * h ** 1.7, -2), (low * h, -5))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=72)
def amb_surf():
    """Recorded waves on a beach, given the weight of a sea behind them."""
    n = secs(22.0)
    near, sea = steady('1447', (13.0, 13.0), n, 60, True), steady('0698', (8.0, 58.0), n, 50)

    def ch(c):
        x = ceq(near[c], [(60, 3), (200, 2), (900, 0), (3000, -2), (7000, -6), (13000, -16)])
        beat = lp(np.abs(np.concatenate([near[0] + near[1]] * 2)), 1.6)[n:]
        weight = noise(n, rng(f'surf{c}'), [(38, -4), (75, 0), (160, -2), (420, -12), (1500, -34)]) * (beat / np.mean(beat)) ** 1.2
        return lmix((x, 0), (ceq(sea[c], [(60, 2), (400, 0), (2500, -5), (9000, -18)]), -3), (weight, -6))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=64)
def amb_stream():
    """Shallow water over stones."""
    n = secs(12.0)
    real = steady('0823', (6.0, 46.0), n, 120)
    return stereo(lambda c: ceq(real[c], [(120, 0), (400, 2), (1200, 0), (4000, -4), (9000, -14)]))


@sound(loop=True, stereo=True, rate=56)
def amb_ruins():
    """An empty shelled city: wind drawn through streets and window holes."""
    n = secs(17.0)
    g = gust(n, rng('rui'), 0.06, 0.35, 0.12)

    def ch(c):
        r = rng(f'rui{c}')
        h = np.roll(g, secs(0.45 * c))
        street = noise(n, r, [(34, -4), (70, 0), (150, -1), (330, -7), (900, -17), (3000, -34)])
        holes = howl(n, r, h, 290, 0.6, 0.11, 150, 700, 26) * h ** 1.7 + 0.5 * howl(n, r, np.roll(h, secs(1.1)), 465, 0.5, 0.08, 250, 1000, 28) * h ** 2.2
        ir = lp(valley_ir(rng(f'ruir{c}'), 1.6, 0.8, 0.03), 1800)
        return lmix((street * h, 0), (cconv(holes, ir), -4))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=56)
def amb_cicadas():
    """Heat of the day. The recording is one insect at arm's length, so distance is put back: air, echo, several of them."""
    n = secs(13.0)
    near = [loopify(hp(repitch(rec('1780', 4.0, 4.0 + 0.62 * (n / SR + 2.1), c), 0.62), 1100), n, secs(2.0)) for c in range(2)]

    def ch(c):
        r = rng(f'cica{c}')
        far = sum(np.roll(near[(c + k) % 2], secs(1.7 * k + 0.9)) * (0.9, 0.7, 0.55)[k] * np.clip(0.8 + 0.4 * wander(n, r, 0.08, 0.3), 0.1, 2) for k in range(3))
        y = cconv(far, lp(valley_ir(rng(f'cic{c}'), 0.9, 1.0, 0.02), 6500)) + 0.25 * far
        return lmix((ceq(y, [(1800, 3), (3500, 0), (5500, -4), (8000, -14), (13000, -34)]), 0), (noise(n, r, [(150, -8), (600, -2), (2200, 0), (4500, -6), (9000, -24)]), -8))
    return stereo(ch)


@sound(loop=True, stereo=True, rate=56)
def amb_crickets():
    """Evening grass."""
    n = secs(11.0)
    near = steady('1020', (0.2, 14.6), n, 1500)

    def ch(c):
        r = rng(f'cri{c}')
        far = near[c] + 0.6 * np.roll(near[1 - c], secs(4.3)) + 0.4 * np.roll(near[c], secs(7.1))
        y = cconv(far, lp(valley_ir(rng(f'crir{c}'), 0.8, 1.0, 0.02), 6000)) + 0.2 * far
        return lmix((ceq(y, [(2500, 0), (4500, -2), (7000, -14), (12000, -34)]), 0), (noise(n, r, [(150, -8), (500, -3), (2000, 0), (4500, -8), (9000, -26)]), -5))
    return stereo(ch)



def channel(r, height, reach):
    """A crooked path from the ground into the cloud, then sideways through it. Points every few metres."""
    p, out = np.zeros(3), []
    lean = r.normal(0, 0.25, 2)
    while p[2] < height:
        step = np.array([lean[0] + r.normal(0, 0.75), lean[1] + r.normal(0, 0.75), r.uniform(0.35, 1.3)])
        p = p + step / np.linalg.norm(step) * 5
        out.append(p)
    way = r.uniform(0, 2 * np.pi)
    way = np.array([np.cos(way), np.sin(way), 0])
    for _ in range(int(reach / 5)):
        step = way + r.normal(0, 0.8, 3) * (1, 1, 0.5)
        p = p + step / np.linalg.norm(step) * 5
        out.append(p)
    return np.array(out)


def strike(name, distance, length, reach, strokes=3):
    """Every piece of the channel is a small blast; its sound arrives when its own distance says so."""
    r = rng(name)
    n = secs(length)
    pts = channel(r, r.uniform(2600, 3600), reach)
    ear = np.array([distance, 0, 2.0])
    seg = np.diff(pts, axis=0)
    mid = (pts[1:] + pts[:-1]) / 2 - ear
    d = np.linalg.norm(mid, axis=1)
    along = np.abs(np.sum(seg * mid, axis=1)) / (np.linalg.norm(seg, axis=1) * d)
    bends = np.interp(np.arange(len(d)), np.arange(0, len(d) + 36, 36), r.normal(0, 1, len(d) // 36 + 2)[: len(range(0, len(d) + 36, 36))])
    amp = (1 - along ** 2) ** 1.5 * np.exp(r.normal(0, 0.55, len(d)) + 1.15 * bends) / d ** 0.85
    base = d.min() / 340
    edges = np.quantile(d, np.linspace(0, 1, 9))
    y = np.zeros(n)
    for a, b in zip(edges[:-1], edges[1:]):
        sel = (d >= a) & (d <= b)
        x = np.zeros(n)
        for s in range(strokes):
            at = d[sel] / 340 - base + s * r.uniform(0.045, 0.075) + 0.012
            i = (at * SR).astype(int)
            ok = i < n
            np.add.at(x, i[ok], amp[sel][ok] * (1, 0.55, 0.4, 0.3)[s] * r.choice((1, 1, 0.8), ok.sum()))
        far = d[sel].mean()
        k = np.arange(secs(0.05)) / SR
        T = 0.0032 * (1 + far / 900) ** 0.35
        x = fftconvolve(x, (1 - 2 * k / T) * (k < T))[:n]
        y += lp(lp(x, 14000 / (1 + (far / 330) ** 1.15)), 6000)
    return y / peak(y)


def thunder(name, take, start, length, points, model=None, extra=-60, low=26):
    """A recorded strike; the model adds the tearing crack a microphone far away never gets."""
    n = secs(length)
    y = np.zeros(n)
    x = hp(rec(take, start, start + length), low)
    place(y, x * np.minimum(1, np.arange(len(x)) / secs(0.01)), 0)
    if model:
        y = mix(n, (y, 0), (strike(name, model, length, 2200), extra))
    y = eq(y, points) * np.clip((length - np.arange(n) / SR) / (length * 0.4), 0, 1) ** 1.3
    return finish(drive(y, 1.5), 3, 1.5, -54)


@sound(rate=72)
def thunder_near():
    """The strike itself: tearing cloth, then the whole sky falls downstairs."""
    warm = [(28, -3), (55, 2), (150, 1), (500, 0), (2000, -1), (6000, -7)]
    return [thunder(f'tn{k}', t, a, d, warm, m, e) for k, (t, a, d, m, e) in enumerate((('3115', 0.78, 9.0, 200, -4), ('3116', 0.95, 9.5, 320, -3), ('3114', 0.85, 7.5, 260, -4)))]


@sound(rate=56)
def thunder_mid():
    even = [(28, -3), (60, 1), (200, 0), (700, -3), (2000, -10), (6000, -22)]
    return [thunder(f'tm{k}', t, a, d, even) for k, (t, a, d) in enumerate((('2718', 0.4, 10.0), ('3179', 0.42, 8.0), ('3113', 0.6, 4.4), ('3181', 0.9, 12.0)))]


@sound(rate=48)
def thunder_far():
    dull = [(28, -4), (55, 1), (110, 0), (250, -5), (600, -16), (2000, -40)]
    return [thunder(f'tf{k}', t, a, d, dull) for k, (t, a, d) in enumerate((('3184', 8.6, 13.0), ('3180', 0.0, 8.5), ('3181', 14.0, 12.0)))]



@sound(rate=56)
def det_creak():
    """Loose sheet iron somewhere in the ruins: dry friction in short runs."""
    out = []
    for k in range(3):
        r = rng(f'crk{k}')
        n = secs(2.2)
        t = np.arange(n) / SR
        rate = 34 + 26 * np.clip(wander(n, r, 0.5, 2), -1, 2)
        ph = np.cumsum(np.maximum(8, rate)) / SR
        slip = np.zeros(n)
        slip[np.nonzero(np.diff(np.floor(ph)))[0]] = 1
        slip *= np.exp(0.4 * wander(n, r, 3, 12))
        body = modal(secs(0.4), r, 260 + 70 * k, 16, 0.7, 0.16, 0.5, -2.5, 4200, 1800)
        y = fftconvolve(slip, body)[:n] * np.sin(np.pi * np.clip(t / 1.7, 0, 1)) ** 0.7
        y = y / peak(y) + wet(y / peak(y), valley_ir(r, 1.8, 0.8, 0.05), -6)
        out.append(finish(lp(y, 3000), 2, 0.5))
    return out


@sound(rate=56)
def det_trickle():
    """Mortar and small stones letting go."""
    out = []
    for k, at in enumerate((3.27, 27.32, 24.4)):
        r = rng(f'trk{k}')
        n = secs(2.6)
        y = np.zeros(n)
        place(y, cut('1635', at, (1.2, 1.1, 0.75)[k], 0.3), 0.05)
        place(y, cut('1635', (23.51, 6.53, 15.8)[k], 0.7, 0.3), 0.5 + 0.2 * k, 0.4)
        y = y / peak(y) + wet(y / peak(y), valley_ir(r, 1.6, 0.8, 0.05), -7)
        out.append(finish(lp(y, 4200), 2, 0.6))
    return out


@sound(rate=56)
def det_ice():
    """A frozen lake settling: a falling chirp running away under the ice."""
    out = []
    for k in range(3):
        r = rng(f'ice{k}')
        n = secs(3.0)
        t = np.arange(n) / SR
        f = 140 + (1500 - 250 * k) * np.exp(-t / (0.05 + 0.02 * k))
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.33) * np.minimum(1, t / 0.002)
        y += 0.6 * burst(n, r, (None, 0, 0, -3, -8, -14, None, None, None, None), (1, .5, .4, .25, .15, .1, 1, 1, 1, 1), 0.001)
        for q in range(5):
            m = secs(0.7)
            place(y, y[:m] * np.linspace(1, 0, m), 0.16 * (q + 1) * r.uniform(0.8, 1.3), 0.42 * 0.7 ** q)
        y = y / peak(y) + wet(y / peak(y), valley_ir(r, 2.8, 0.7, 0.12), -4)
        out.append(finish(lp(y, 2600), 2, 0.8))
    return out


@sound(rate=56)
def det_gull():
    out = []
    for k, (at, d) in enumerate(((23.73, 1.35), (15.45, 1.05), (46.04, 1.5), (51.5, 1.6))):
        r = rng(f'gul{k}')
        x = hp(cut('2573', at, d, 0.4), 700, 3)
        y = np.zeros(secs(d + 1.2))
        place(y, x / peak(x), 0)
        out.append(finish(lp(y + wet(y, valley_ir(r, 1.2, 1.0, 0.04), -7), 6500), 2, 0.5))
    return out


@sound(rate=56)
def det_crow():
    out = []
    for k, (at, d) in enumerate(((9.83, 1.5), (22.27, 1.5), (29.2, 1.7))):
        r = rng(f'crw{k}')
        x = hp(cut('0754', at, d, 0.4), 500, 3)
        y = np.zeros(secs(d + 1.4))
        place(y, x / peak(x), 0)
        out.append(finish(lp(y + wet(y, valley_ir(r, 1.6, 0.9, 0.06), -5), 4500), 2, 0.6))
    return out
