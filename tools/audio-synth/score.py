"""Kill praise: one low stroke of the cellos, a step higher and heavier for every kill in a chain."""
import functools
import subprocess
import numpy as np
from scipy.signal import fftconvolve
from dsp import *
from registry import finish, sound
from sources import NOTES, fetch_note, repitch

LEAD, ROOT_NOTE, STEPS = 0.03, 50, (0, 1, 3, 5, 6, 7)


@functools.lru_cache(None)
def played(instrument, name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', fetch_note(instrument, name), '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
    loud = np.abs(x).max(1)
    at = max(0, int(np.argmax(loud > 0.12 * loud.max())) - 96)
    return x[at:at + secs(3.5)] / loud.max()


def note(instrument, pitch, length, release, low, soft=0.0):
    names = NOTES[instrument][2]
    near = min(names, key=lambda m: abs(m - pitch))
    x, k, d = played(instrument, names[near]), 2 ** ((pitch - near) / 12), length + release
    y = np.stack([hp(repitch(x[:secs(d * k) + 64, c], k) if near != pitch else x[:secs(d), c], low) for c in (0, 1)], 1)[:secs(d)]
    r = min(secs(release), len(y))
    y[-r:] *= np.linspace(1, 0, r)[:, None] ** 1.5
    if soft:
        y[:secs(soft)] *= np.linspace(0, 1, secs(soft))[:, None]
    return y / np.abs(y).max()


def praise(level):
    root, y = ROOT_NOTE + STEPS[level - 1], np.zeros((secs(4), 2))

    def add(x, g, late=0.0):
        i = secs(LEAD + late)
        y[i:i + len(x)] += x[:len(y) - i] * db(g)

    for up, g in ((0, 0), (0, -3), (7, -5), (12, -6)):
        add(note('cello', root + up, 0.45, 0.2, 60), g, 0.00025 * up)
    add(note('piano', root - 12, 0.5 + 0.06 * level, 0.4, 45), -5)
    if level > 2:
        add(note('violins', root + 19, 0.4, 0.15, 80), -9)
        add(note('cello', root - 2, 0.4, 0.2, 60), -6)
    if level > 4:
        add(note('trombone', root - 12, 0.4, 0.18, 50, 0.01), -3)
    out, n = [], secs(0.9)
    t = np.arange(n) / SR
    for c in (0, 1):
        room = bp(rng(f'h{c}').standard_normal(n) * np.exp(-6.91 * t / 0.85), 150, 3000)
        room[:secs(0.012)] = 0
        out.append(eq(y[:, c] + wet(y[:, c], room, -17), [(35, -12), (60, -2), (300, 0), (1000, 0), (2500, -2), (6000, -9), (12000, -18)]))
    top = max(peak(c) for c in out)
    m = min(len(finish(c, 1.5, 0.3, -50)) for c in out)
    return [np.stack([limit(fade_out(np.tanh(1.1 * c[:m] / top) * 1.05, 0.35)) for c in out], 1)]


@sound(rate=80, stereo=True)
def praise_1():
    return praise(1)


@sound(rate=80, stereo=True)
def praise_2():
    return praise(2)


@sound(rate=80, stereo=True)
def praise_3():
    return praise(3)


@sound(rate=80, stereo=True)
def praise_4():
    return praise(4)


@sound(rate=80, stereo=True)
def praise_5():
    return praise(5)


@sound(rate=80, stereo=True)
def praise_6():
    return praise(6)
