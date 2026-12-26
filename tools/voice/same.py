"""Is it the same man? Wespeaker's ResNet34 (VoxCeleb, CC BY 4.0) knows nothing of our speech model. On the processor.
python same.py <work dir> learn        how alike real men are to themselves and to each other when they shout (BERSt, CC BY 4.0)
python same.py <work dir> <folder ...>  every clip of a folder against the others of that folder, and the folders against each other"""
import io, pathlib, sys
import numpy as np
import onnxruntime
import soundfile as sf
import torch
import torchaudio
from scipy import signal

HZ = 16000


class Same:
    def __init__(self, work):
        o = onnxruntime.SessionOptions()
        o.intra_op_num_threads = 3
        self.net = onnxruntime.InferenceSession(str(pathlib.Path(work) / "models/speaker/resnet34.onnx"), o, providers=["CPUExecutionProvider"])

    def print(self, a, rate):
        """What marks the speaker, as a unit vector."""
        a = np.asarray(a, np.float64)
        x = signal.resample_poly(a if a.ndim == 1 else a.mean(1), HZ, rate)
        n = HZ // 50
        e = np.sqrt(np.mean(x[: len(x) // n * n].reshape(-1, n) ** 2, axis=1))
        on = np.flatnonzero(e > e.max() * 0.08)
        x = x[on[0] * n: (on[-1] + 1) * n]
        x = np.tile(x, int(np.ceil(1.2 * HZ / len(x)))) if len(x) < 1.2 * HZ else x
        f = torchaudio.compliance.kaldi.fbank(torch.tensor(x / np.abs(x).max() * 0.5 * 32768, dtype=torch.float32)[None], num_mel_bins=80, frame_length=25, frame_shift=10, dither=0.0, sample_frequency=HZ, window_type="hamming", use_energy=False)
        v = self.net.run(None, {self.net.get_inputs()[0].name: (f - f.mean(0))[None].numpy()})[0][0]
        return v / np.linalg.norm(v)


def near(x, others):
    """How near one clip is to the middle of the others."""
    m = np.mean(others, 0)
    return float(x @ m / np.linalg.norm(m))


def learn(work):
    import pyarrow.parquet as pq
    ear, men = Same(work), {}
    for f in sorted((pathlib.Path(work) / "calib").glob("*.parquet")):
        for r in pq.read_table(f).to_pylist():
            if r["gender"] == "Man" and r["shout_level"] == "shout" and int(r["phone_position"].split()[-1].split("/")[0]) in (1, 2, 4, 8, 9):
                a, rate = sf.read(io.BytesIO(r["audio"]["bytes"]))
                men.setdefault(r["user_id"], []).append(ear.print(a, rate))
    own, other, one = [], [], []
    for k, v in men.items():
        for i, x in enumerate(v):
            rest = [y for j, y in enumerate(v) if j != i]
            if len(rest) >= 3:
                one += [float(x @ y) for y in rest]
                own.append(near(x, rest))
                other += [near(x, w) for q, w in men.items() if q != k and len(w) >= 3]
    print(f"{sum(map(len, men.values()))} shouts of {len(men)} men. One shout against the rest of the same man: 5, 25, 50 % below {np.percentile(own, [5, 25, 50]).round(2)}; against another man: 50, 95, 99 % below {np.percentile(other, [50, 95, 99]).round(2)}")
    cut = min(np.linspace(0, 1, 101), key=lambda c: abs(np.mean(np.array(own) < c) - np.mean(np.array(other) >= c)))
    print(f"best line between them: {cut:.2f}, wrong in {np.mean(np.array(own) < cut):.0%}")


if __name__ == "__main__":
    if sys.argv[2] == "learn":
        learn(sys.argv[1])
    else:
        ear, mean = Same(sys.argv[1]), {}
        for d in map(pathlib.Path, sys.argv[2:]):
            v = {f.stem: ear.print(*sf.read(f)) for f in sorted(d.glob("*.wav"))}
            own = {k: near(x, [y for q, y in v.items() if q != k]) for k, x in v.items()}
            mean[d.name] = np.mean(list(v.values()), 0)
            print(f"{d.name}: against his other clips {min(own.values()):.2f} to {max(own.values()):.2f}  " + ", ".join(f"{k} {x:.2f}" for k, x in own.items()))
        for k, x in mean.items():
            print(f"{k:8}" + "".join(f"  {q} {x @ y / np.linalg.norm(x) / np.linalg.norm(y):.2f}" for q, y in mean.items() if q != k))
