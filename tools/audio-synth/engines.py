"""Seamless loops: engines, running gear, turret drives, jets, propellers, airflow."""
import numpy as np
from dsp import *
from registry import sound
from sources import match, notch, rec
from takes import even, ring


def lmix(*layers):
    out = 0
    for x, g in layers:
        out = out + x * db(g - loop_loudness(x))
    return out


def soften(x, g):
    """Gentle saturation of a loop, level-normalised."""
    x = x / rms(x)
    return np.tanh(x * g) / g


def field(i, a, length, fade=0.9, tones=(), low=28, width=0.04):
    """Steady stretch of a field recording as a seamless loop."""
    x = loopify(hp(rec(i, a - 0.3, a + length + fade + 0.1), low)[secs(0.3):], secs(length), secs(fade))
    return notch(x, tones, width) if tones else x


def train(n, times, amps):
    """Impulses at fractional positions of a loop."""
    x = np.zeros(n)
    p = np.mod(times, 1) * n
    i = p.astype(int)
    f = p - i
    np.add.at(x, i % n, amps * (1 - f))
    np.add.at(x, (i + 1) % n, amps * f)
    return x


def piston(name, n, rpm, cyl, offsets=None, pipe=2.4, width=1.6, spread=0.16, jitter=0.03, knock=-14, chuff=-7, valve=-20, fan=-14, muffle=1500):
    """Four-stroke engine from its firing order.

    Every cylinder has its own strength, every cycle its own variation. Pulses drive exhaust-pipe modes, gated
    turbulence and combustion knock; the pattern closes exactly on the loop length."""
    r = rng(name)
    cycles = max(1, round(n / SR * rpm / 120))
    gains = 1 + spread * r.normal(0, 1, cyl)
    off = np.array(offsets if offsets is not None else np.arange(cyl) / cyl)
    slow = np.interp(np.arange(cycles) / cycles, np.linspace(0, 1, 9), np.append(q := r.normal(0, 0.05, 8), q[0]))
    cyc = np.repeat(np.arange(cycles), cyl)
    times = (cyc + np.tile(off, cycles) + r.normal(0, jitter / cyl, cycles * cyl)) / cycles
    amps = np.tile(gains, cycles) * (1 + slow[cyc] + r.normal(0, 0.07, cycles * cyl))
    bank = np.tile(np.arange(cyl) % 2, cycles)
    k = secs(0.16)
    t = np.arange(k) / SR
    w = width / 1000
    exhaust = 0
    for b in (0, 1):
        length = pipe * (1 + 0.13 * b)
        h = (t / w) * np.exp(1 - t / w) - 0.55 * (t / (w * 2.6)) * np.exp(1 - t / (w * 2.6))
        for m in range(1, 7):
            f = (2 * m - 1) * 500 / (4 * length)
            h = h + 0.5 / m * np.sin(2 * np.pi * f * t) * np.exp(-t / (0.03 / m ** 0.5))
        exhaust = exhaust + cconv(train(n, times[bank == b], amps[bank == b]), h)
    exhaust = ceq(exhaust, [(20, -10), (35, 0), (muffle * 0.5, 0), (muffle, -5), (muffle * 3, -20), (16000, -50)])
    gate = cconv(train(n, times + 0.0012 * SR / n, amps), np.exp(-t / 0.0085) * (1 - np.exp(-t / 0.0012)))
    gate = gate / rms(gate)
    breath = noise(n, r, [(60, -14), (250, 0), (700, -1), (1800, -6), (5000, -18), (12000, -34)]) * gate
    knocks = 0
    for g in range(3):
        sel = np.tile(np.arange(cyl) % 3 == g, cycles)
        ring = modal(secs(0.03), r, r.uniform(780, 1050), 12, 0.9, 0.018, 0.4, -1, 7000, 4200)
        knocks = knocks + cconv(train(n, times[sel], amps[sel] * np.exp(r.normal(0, 0.35, sel.sum()))), ring)
    tick_t = (np.repeat(np.arange(cycles), cyl * 2) + np.tile((np.arange(cyl * 2) + 0.37) / (cyl * 2), cycles)) / cycles
    ticks = cconv(train(n, tick_t, np.exp(r.normal(0, 0.5, len(tick_t)))), modal(secs(0.015), r, 2300, 8, 0.8, 0.007, 0.3, -1, 9000, 6000))
    whirl = noise(n, r, [(60, -16), (180, -3), (450, 0), (1200, -5), (3500, -14), (9000, -30)]) * (1 + 0.12 * wander(n, r, 1, 8))
    y = lmix((exhaust, 0), (breath, chuff), (knocks, knock), (ticks, valve), (whirl, fan))
    smear = np.zeros(secs(0.05))
    smear[0] = 1
    for _ in range(14):
        smear[secs(r.uniform(0.002, 0.045))] += r.normal(0, 0.16)
    return soften(cconv(y, lp(smear, 5000)), 0.55)


V8 = np.array([0, 1, 2, 3, 4, 5, 6, 7]) / 8
RADIAL = np.arange(9) / 9


def balanced(x, ref, amount, tilt=()):
    y = ceq(x, match(x, ref, amount))
    return ceq(y, tilt) if tilt else y



@sound(loop=True)
def petrol_idle():
    real = even(ring('en_sherman', 5.0, 0.9, None, 100.0, 0.8, 32), 0.5)
    x = piston('pi', secs(5.0), 718, 12, pipe=2.9, spread=0.26, jitter=0.1, knock=-22, chuff=-6, valve=-22, fan=-13, muffle=1300)
    return [soften(lmix((real, 0), (balanced(x, real, 0.5), -3)), 0.4)]


@sound(loop=True)
def petrol_mid():
    real = even(ring('en_tiger2', 4.0, 0.8, None, 24.9, 1.0, 34), 0.7)
    x = piston('pm', secs(4.0), 1500, 12, pipe=2.9, spread=0.18, jitter=0.05, knock=-20, chuff=-5, valve=-22, fan=-11, muffle=1900)
    return [soften(lmix((real, 0), (balanced(x, real, 0.4), 0)), 0.4)]


@sound(loop=True)
def petrol_high():
    real = even(ring('en_m24', 4.0, 0.8, None, 115.0, 1.1, 36), 0.5)
    x = piston('ph', secs(4.0), 2600, 12, pipe=2.9, width=1.3, spread=0.3, jitter=0.1, knock=-17, chuff=-1.5, valve=-22, fan=-9, muffle=2600)
    return [ceq(soften(lmix((real, 0), (balanced(x, real, 0.4), -1)), 0.4), [(40, -2), (110, 1), (900, 0), (4000, -2), (9000, -6)])]



@sound(loop=True)
def v2_idle():
    real = even(ring('en_t44', 5.0, 0.9, None, 44.0, 1.0, 28), 0.5)
    x = piston('vi', secs(5.0), 576, 12, pipe=1.5, width=1.2, spread=0.3, jitter=0.12, knock=-9, chuff=-5, valve=-15, fan=-15, muffle=2300)
    return [soften(lmix((real, 0), (x, 0)), 0.4)]


@sound(loop=True)
def v2_mid():
    real = even(ring('tr_t44', 4.0, 0.8, None, 46.4, 1.32, 34), 0.6)
    x = piston('vm', secs(4.0), 1250, 12, pipe=1.5, width=1.2, spread=0.22, jitter=0.06, knock=-9, chuff=-3.5, valve=-16, fan=-12, muffle=2700)
    return [ceq(soften(lmix((real, 0), (balanced(x, real, 0.3), 0)), 0.4), [(40, 0), (1500, 1), (4000, 1), (9000, -4)])]


@sound(loop=True)
def v2_high():
    real = even(ring('795698', 4.0, 0.8, None, 143.4, 1.32, 34), 0.5)
    x = piston('vh', secs(4.0), 2000, 12, pipe=1.5, width=1.0, spread=0.32, jitter=0.1, knock=-8, chuff=-1, valve=-17, fan=-10, muffle=3000)
    return [ceq(lmix((x, 0), (real, -1)), [(40, -2), (110, 2), (260, 1), (900, 0), (3000, -2), (9000, -8)])]



@sound(loop=True, rate=72)
def diesel_idle():
    n = secs(5.2)
    real = field('1027908', 35.95, 5.2, tones=(642, 1284), width=0.05)
    pulse = piston('di', n, 700, 8, V8, pipe=3.4, spread=0.2, jitter=0.07, knock=-13, chuff=-8, valve=-20, fan=-14, muffle=1000)
    return [soften(lmix((real, 0), (pulse, -7)), 0.4)]


@sound(loop=True, rate=72)
def diesel_mid():
    n = secs(5.6)
    real = field('795698', 143.4, 5.6, tones=(1490, 2980), width=0.07)
    pulse = piston('dm', n, 1500, 8, V8, pipe=3.4, spread=0.15, jitter=0.05, knock=-13, chuff=-5, valve=-22, fan=-9, muffle=1500)
    return [ceq(soften(lmix((real, 0), (pulse, -3)), 0.4), [(30, -3), (80, -1), (165, -4), (300, 1), (900, 1), (3000, -1), (9000, -8)])]


@sound(loop=True)
def diesel_high():
    n = secs(4.0)
    r = rng('dh')
    pulse = piston('dh', n, 2300, 12, pipe=3.2, width=1.3, spread=0.26, jitter=0.09, knock=-12, chuff=-1, valve=-22, fan=-6, muffle=2000)
    f = np.round(2350 * n / SR) / (n / SR)
    turbo = bandtone(n, r, f, 90)
    return [ceq(lmix((pulse, 0), (turbo, -23)), [(40, -2), (120, 1), (300, 1), (1200, 0), (4000, -4), (9000, -12)])]


def bandtone(n, r, f, bw):
    """Whine with natural instability: a narrow noise band, never a bare sine."""
    fr = np.fft.rfftfreq(n, 1 / SR)
    s = (r.standard_normal(len(fr)) + 1j * r.standard_normal(len(fr))) * np.exp(-0.5 * ((fr - f) / bw) ** 2)
    x = np.fft.irfft(s, n)
    return x / rms(x)



@sound(loop=True, rate=72)
def turbine_idle():
    n = secs(4.2)
    r = rng('tbi')
    real = field('883259', 51.75, 4.2, 0.85, tones=(591, 989, 1420), width=0.03)
    air = noise(n, r, [(40, -8), (90, 0), (250, 0), (900, -3), (2500, -8), (7000, -18)])
    return [ceq(lmix((real, 0), (air, -7)), [(40, 0), (195, -3), (392, -4), (900, 0), (3000, -4), (9000, -10)])]


@sound(loop=True, rate=72)
def turbine_high():
    n = secs(4.6)
    r = rng('tbh')
    real = field('397679', 22.2, 4.6, 0.9, tones=(1160, 2330, 3500), width=0.06)
    roar = noise(n, r, [(40, -5), (110, 1), (300, 0), (900, -2), (2500, -6), (7000, -15), (14000, -28)]) * np.exp(0.12 * wander(n, r, 4, 30))
    whine = bandtone(n, r, 1450, 22) + 0.35 * bandtone(n, r, 2900, 40)
    return [ceq(lmix((real, 0), (roar, -1), (whine, -20)), [(40, 0), (1000, 0), (4000, -3), (9000, -9)])]



def clatter(name, n, rate, soft, squeak):
    """Links meeting sprocket, rollers and ground on two slightly different track runs."""
    r = rng(name)
    out = np.zeros(n)
    bank = [modal(secs(0.09), r, r.uniform(260, 620), 16, 0.8, r.uniform(0.02, 0.06), 0.6, -2, 6500, 1500 if soft else 3400) for _ in range(20)]
    for side in range(2):
        count = round(rate * (1 + 0.031 * side) * n / SR)
        sag = 1 + 0.35 * np.sin(2 * np.pi * np.arange(count) / count * round(count / 23) + side)
        for k in range(3):
            tm = (np.arange(count) + k * 0.31 + r.normal(0, 0.09, count)) / count
            am = sag * np.exp(r.normal(0, 0.45, count)) * (1, 0.55, 0.35)[k]
            pick = r.integers(len(bank), size=count)
            for b in range(len(bank)):
                m = pick == b
                if m.any():
                    out += cconv(train(n, tm[m], am[m]), bank[b])
    beat = np.abs(np.sin(np.pi * np.arange(n) / n * round(rate * n / SR)))
    ground = noise(n, r, [(35, -6), (70, 0), (160, 1), (400, -4), (1200, -12), (4000, -24)]) * (0.55 + 0.6 * beat) * np.exp(0.2 * wander(n, r, 2, 12))
    grit = noise(n, r, [(300, -16), (1200, -2), (3000, 0), (7000, -8), (14000, -24)]) * (0.4 + 0.8 * beat ** 2) * np.exp(0.3 * wander(n, r, 3, 25))
    layers = [(out, -3 if soft else 0), (ground, 0 if soft else -1.5), (grit, -13 if soft else -14)]
    if squeak:
        layers.append((squeaks(name + 'q', n, squeak), -19))
    return soften(lmix(*layers), 0.6)


def squeaks(name, n, count):
    r = rng(name)
    out = np.zeros(n)
    for _ in range(count):
        d = r.uniform(0.05, 0.22)
        m = secs(d)
        t = np.arange(m) / SR
        f = r.uniform(620, 1500) * (1 + r.uniform(-0.12, 0.12) * t / d)
        ph = 2 * np.pi * np.cumsum(f * (1 + 0.01 * wander(m, r, 20, 90))) / SR
        s = (np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.25 * np.sin(3 * ph)) * np.sin(np.pi * t / d) ** 0.8 * np.exp(0.4 * wander(m, r, 30, 200))
        i = r.integers(n)
        np.add.at(out, (i + np.arange(m)) % n, s * np.exp(r.normal(0, 0.5)))
    return out


@sound(loop=True, rate=72)
def tracks_slow():
    near = even(ring('tr_stuart', 5.0, 0.9, None, 7.0, 0.95, 130), 0.5)
    steel = even(ring('tr_t44', 5.0, 0.9, None, 106.0, 0.8, 130), 0.5)
    return [lmix((near, 0), (steel, -5), (clatter('trs', secs(5.0), 17, False, 5), -4))]


@sound(loop=True, rate=72)
def tracks_fast():
    left = even(ring('tr_m10fast', 5.0, 0.9, None, 21.9, 1.0, 100), 0.5)
    right = even(ring('tr_m10fast', 5.0, 0.9, None, 50.8, 0.97, 100), 0.5)
    steel = even(ring('tr_t44', 5.0, 0.9, None, 23.2, 1.1, 130), 0.5)
    return [lmix((left, 0), (right, -2), (steel, -5))]


@sound(loop=True)
def tracks_pad():
    drone = even(ring('tr_sherman', 5.0, 0.9, None, 66.7, 0.95, 70), 0.5)
    pads = even(ring('tr_m18', 5.0, 0.9, None, 19.0, 0.9, 90), 0.5)
    return [ceq(lmix((drone, 0), (pads, -2)), [(60, 0), (900, 0), (2500, -4), (8000, -8)])]


@sound(loop=True)
def track_squeal():
    """Steel dragging sideways in a tight turn."""
    n = secs(6.0)
    long = even(ring('me_scrlong', 6.0, 1.0, None, 12.0, 0.62, 200), 0.4)
    joint = np.tile(even(ring('me_squeal', 3.0, 0.7, None, 0.5, 0.9, 150), 0.3), 2)[:n]
    return [lmix((long, 0), (joint, -3), (even(ring('me_scrharsh', 6.0, 1.0, None, 8.0, 0.75, 200), 0.4), -4))]


@sound(loop=True, rate=56)
def tyres():
    n = secs(4.0)
    r = rng('tyr')
    x = noise(n, r, [(40, -6), (90, 0), (220, 1), (600, 0), (1100, -1), (2200, -8), (6000, -20), (14000, -36)])
    return [x * np.exp(0.14 * wander(n, r, 3, 20))]



@sound(loop=True, rate=56)
def turret_electric():
    motor = even(ring('fl_b17', 4.0, 0.8, None, 11.0, 0.78, 50), 0.5)
    ringgear = even(ring('tu_m24', 4.0, 0.8, None, 27.0, 0.85, 90), 0.5)
    return [ceq(lmix((motor, 0), (ringgear, -4)), [(60, -4), (150, 0), (1200, 0), (3000, -3), (9000, -10)])]


@sound(loop=True, rate=56)
def turret_hydraulic():
    return [even(ring('tu_m24', 5.0, 0.9, None, 11.5, 1.0, 60), 0.5)]


@sound(loop=True, rate=56)
def turret_crank():
    return [even(ring('tu_t34', 5.0, 0.8, None, 13.2, 1.0, 70), 0.3)]


@sound(loop=True, rate=72)
def hull_interior():
    """Crew compartment on the move, recorded in an M1A2."""
    x = field('882364', 10.6, 6.4, 1.1, tones=(738, 520), width=0.05)
    return [ceq(x, [(30, -4), (60, 0), (400, 0), (1500, -4), (5000, -12)])]



def crackle(n, r):
    """Skewed, steepened pressure of a supersonic exhaust: sharp compressions, slow expansions."""
    x = noise(n, r, [(40, -4), (120, 1), (320, 1), (900, -4), (3000, -11), (9000, -24)])
    x = x + 0.32 * np.maximum(x, 0) ** 2
    d = np.maximum(np.diff(x, append=x[0]), 0)
    y = x + ceq(d / rms(d) * np.maximum(wander(n, r, 5, 60), 0), [(200, -20), (900, 0), (4000, 0), (9000, -10), (16000, -24)]) * 0.35
    return y - y.mean()


@sound(loop=True, rate=80)
def jet_dry():
    n = secs(5.0)
    r = rng('jd')
    x = noise(n, r, [(30, -8), (75, -1), (160, 1), (380, 0), (900, -4), (2200, -9), (5500, -17), (13000, -32)])
    x *= np.exp(0.16 * wander(n, r, 3, 22))
    real = field('759869', 10.2, 5.0, 1.0)
    return [lmix((x, 0), (ceq(real, [(40, -4), (150, 0), (3000, 0)]), -4))]


@sound(loop=True, rate=88)
def jet_burner():
    n = secs(6.0)
    r = rng('jb')
    real = field('759869', 13.6, 6.0, 1.1)
    return [soften(lmix((real, 0), (crackle(n, r), 0)), 0.5)]


@sound(loop=True, rate=56)
def jet_whine():
    """Intake and fan: a soft cluster kept well under the roar."""
    n = secs(4.0)
    r = rng('jw')
    w = sum(g * bandtone(n, r, f, bw) for f, g, bw in ((1180, 0.6, 14), (1765, 1, 18), (2360, 0.4, 26), (3530, 0.35, 40)))
    air = noise(n, r, [(300, -14), (1200, -1), (2600, 0), (5000, -8), (12000, -26)])
    return [lmix((w * np.exp(0.12 * wander(n, r, 1, 8)), 0), (air, -3))]


@sound(loop=True, rate=72)
def jet_cockpit():
    """Recorded in an A-10 cockpit."""
    x = field('593024', 34.6, 6.2, 1.0, tones=(1700, 3400, 6500), width=0.12)
    return [ceq(x, [(30, 2), (90, 5), (215, -5), (600, -2), (1500, -3), (4000, -6), (9000, -14), (13000, -24)])]



def prop_engine(name, n, rpm, gear, blades, cyl, engines=1, buzz=-6, pipe=0.5, supercharger=None):
    """Firing pulses through short stacks plus blade-passing thunder."""
    r = rng(name)
    out = 0
    t = np.arange(n) / SR
    for e in range(engines):
        k = 1 + (0, 0.011, -0.013, 0.021)[e]
        eng = piston(f'{name}{e}', n, rpm * k, cyl, pipe=pipe, width=0.8, spread=0.2, jitter=0.05, knock=-15, chuff=-3, valve=-24, fan=-10, muffle=3800)
        bpf = max(1, round(rpm * k * gear / 60 * blades * n / SR))
        ph = 2 * np.pi * bpf * t * SR / n + 0.12 * wander(n, r, 0.5, 6)
        blade = sum(np.sin(h * ph + r.uniform(0, 6.28)) * (0.72 ** h) for h in range(1, 16))
        chop = noise(n, r, [(80, -10), (260, 0), (900, -2), (2600, -8), (8000, -22)]) * (1 + 0.7 * np.sin(ph))
        out = out + lmix((eng, 0), (blade, buzz), (chop, -5)) * r.uniform(0.85, 1.1)
    if supercharger:
        out = out / rms(out) + bandtone(n, r, supercharger, 24) * db(-27)
    return soften(ceq(out, [(35, -6), (70, 0), (300, 1), (1200, 0), (3500, -5), (9000, -14)]), 0.55)


@sound(loop=True, rate=72)
def prop_v12_low():
    real = even(ring('ai_109', 5.0, 0.9, None, 235.2, 0.852, 34), 0.5)
    return [soften(lmix((real, 0), (balanced(prop_engine('pvl', secs(5.0), 1500, 0.479, 4, 12, buzz=-3), real, 0.4), -2)), 0.4)]


@sound(loop=True, rate=72)
def prop_v12_high():
    real = even(ring('ai_p51', 5.0, 0.9, None, 119.2, 1.378, 38), 0.5)
    return [soften(lmix((real, 0), (balanced(prop_engine('pvh', secs(5.0), 2900, 0.479, 4, 12, buzz=-4, supercharger=2050), real, 0.4), -1)), 0.4)]


@sound(loop=True, rate=72)
def prop_radial4():
    real = even(ring('ai_b17', 5.0, 1.0, None, 17.2, 1.0, 34), 0.8)
    return [soften(lmix((real, 0), (balanced(prop_engine('pr4', secs(5.0), 2300, 0.35, 4, 18, engines=4, buzz=-1, pipe=0.9), real, 0.4), 0)), 0.4)]



@sound(loop=True, rate=56)
def wind_rush():
    n = secs(5.0)
    r = rng('wr')
    x = noise(n, r, [(40, -8), (120, 0), (350, 1), (1000, -2), (2600, -7), (7000, -16), (15000, -30)])
    return [x * np.exp(0.2 * wander(n, r, 0.6, 9))]


@sound(loop=True, rate=56)
def buffet():
    """Separated flow hammering the airframe near the stall or at high load."""
    n = secs(3.0)
    r = rng('buf')
    x = noise(n, r, [(18, -4), (35, 2), (80, 0), (200, -5), (700, -14), (3000, -30)]) * np.exp(0.5 * wander(n, r, 5, 14))
    rattle = noise(n, r, [(300, -10), (900, 0), (2400, -5), (7000, -22)]) * np.maximum(wander(n, r, 7, 18), 0) ** 2
    return [lmix((x, 0), (rattle, -8))]
