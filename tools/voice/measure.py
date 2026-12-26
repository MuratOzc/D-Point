"""How hard a voice is, in numbers (Praat through parselmouth). python measure.py <wav ...> prints the table."""
import math, pathlib, sys
import numpy as np
import parselmouth
from parselmouth.praat import call

HEAD = f"{'':34}{'sec':>6}{'pitch':>7}{'top':>6}{'range':>7}{'HNR':>6}{'CPPS':>6}{'jitter':>8}{'shimmer':>9}{'effort':>8}{'ending':>8}{'rough':>7}"


def measure(a, rate):
    """pitch, top: median and 90 % of the pitch in Hz; range in semitones; HNR and CPPS in dB, jitter and shimmer in %: a clean voice has high, high, low, low;
    effort: energy 1 to 4 kHz against 100 Hz to 1 kHz in dB; ending: pitch of the last voiced 0.25 s against the line before it, in semitones."""
    s = parselmouth.Sound(np.asarray(a, np.float64), rate)
    f = s.to_pitch_ac(time_step=0.005, pitch_floor=55, pitch_ceiling=420, voicing_threshold=0.35).selected_array["frequency"]
    v = f[f > 0]
    if len(v) < 12:
        return None
    med = float(np.median(v))
    st = 12 * np.log2(v / med)
    points = call(s, "To PointProcess (periodic, cc)", 55, 420)
    h = s.to_harmonicity_cc(time_step=0.01, minimum_pitch=60).values
    cep = call(call(s, "To PowerCepstrogram", 60, 0.01, 5000, 50), "Get CPPS", "no", 0.02, 0.0005, 60, 330, 0.05, "Parabolic", 0.001, 0, "Straight", "Robust")
    p, fr = np.abs(np.fft.rfft(a)) ** 2, np.fft.rfftfreq(len(a), 1 / rate)
    out = {
        "sec": len(a) / rate, "pitch": med, "top": float(np.percentile(v, 90)), "range": float(np.percentile(st, 90) - np.percentile(st, 10)),
        "hnr": float(np.mean(h[h > -100])), "cpps": float(cep), "jitter": 100 * call(points, "Get jitter (local)", 0, 0, 0.0001, 0.02, 1.4),
        "shimmer": 100 * call([s, points], "Get shimmer (local)", 0, 0, 0.0001, 0.02, 1.4, 1.8),
        "effort": 10 * math.log10(p[(fr > 1000) & (fr < 4000)].sum() / p[(fr > 100) & (fr < 1000)].sum()), "ending": float(np.median(st[-50:]) - np.median(st[:-50])) if len(st) > 90 else 0.0,
    }
    out = {k: 0.0 if isinstance(x, float) and math.isnan(x) else x for k, x in out.items()}
    out["rough"] = rough(out)
    return out


def rough(m):
    """0 a clean presenter .. 1 a wrecked throat: mean of how far HNR, CPPS, jitter and shimmer are from the one to the other."""
    part = lambda x, clean, wrecked: min(1.3, max(-0.3, (x - clean) / (wrecked - clean)))
    return (part(m["hnr"], 14, 4) + part(m["cpps"], 15, 6) + part(m["jitter"], 1.2, 4.5) + part(m["shimmer"], 6, 16)) / 4


def row(name, m):
    return f"{name[:33]:34}{m['sec']:6.2f}{m['pitch']:7.0f}{m['top']:6.0f}{m['range']:7.1f}{m['hnr']:6.1f}{m['cpps']:6.1f}{m['jitter']:8.2f}{m['shimmer']:9.1f}{m['effort']:8.1f}{m['ending']:8.1f}{m['rough']:7.2f}"


def mean(rows):
    return {k: float(np.mean([r[k] for r in rows])) for k in rows[0]}


if __name__ == "__main__":
    import soundfile as sf
    print(HEAD)
    for f in sys.argv[1:]:
        a, r = sf.read(f)
        m = measure(a, r)
        print(row(pathlib.Path(f).stem, m) if m else f"{pathlib.Path(f).stem}: no voice")
