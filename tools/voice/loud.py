"""Does he really shout, and is he a grown man? Three free listeners in one pass, none of which knows our lines:
the AudioSet tagger MIT/ast-finetuned-audioset-10-10-0.4593 (BSD-3) for its tags; the age and sex heads of audeering/wav2vec2-large-robust-6-ft-age-gender (CC BY-NC-SA 4.0, only
measures, nothing of it reaches the game); and a detector on top of both, learned from BERSt (98 actors, half of the lines shouted; Rosie-Lab/BERSt, CC BY 4.0).
python loud.py <work dir> learn       reads <work>/calib/*.parquet, writes <work>/models/shout.npz and says how often it is right about actors it has never heard
python loud.py <work dir> <wav ...>   prints the table"""
import io, pathlib, sys
import numpy as np
import soundfile as sf
import torch
from safetensors.torch import load_file
from scipy import signal
from transformers import ASTFeatureExtractor, ASTForAudioClassification, Wav2Vec2Config, Wav2Vec2Model

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from shape import db, level

HZ = 16000
YELL = ("Shout", "Yell", "Bellow", "Battle cry", "Screaming")
HEAD = f"{'':36}{'sec':>5}{'shout':>7}{'male':>6}{'years':>7}{'tag yell':>10}{'tag speech':>12}{'whisper':>9}"


def ready(a, rate):
    """Mono, 16 kHz, without silence at the ends, all equally loud: loudness itself must not give the answer away."""
    a = np.asarray(a, np.float64)
    a = signal.resample_poly(a if a.ndim == 1 else a.mean(1), HZ, rate)
    n = HZ // 50
    e = np.sqrt(np.mean(a[: len(a) // n * n].reshape(-1, n) ** 2, axis=1))
    on = np.flatnonzero(e > e.max() * 0.08)
    a = a[on[0] * n: (on[-1] + 1) * n]
    return (a * db(-20 - level(a, HZ))).astype(np.float32)


class Loud:
    def __init__(self, work, device="cuda"):
        work, self.device = pathlib.Path(work), device
        d = str(work / "models/ast")
        self.fbank, self.ast = ASTFeatureExtractor.from_pretrained(d), ASTForAudioClassification.from_pretrained(d).eval().to(device)
        at = {v: k for k, v in self.ast.config.id2label.items()}
        self.yell, self.speech, self.whisper = [at[x] for x in YELL], at["Speech"], at["Whispering"]
        d = work / "models/age"
        w = load_file(str(d / "model.safetensors"))
        self.w = {k: v.to(device) for k, v in w.items() if not k.startswith("wav2vec2.")}
        self.w2v = Wav2Vec2Model(Wav2Vec2Config.from_pretrained(str(d))).eval().to(device)
        self.w2v.load_state_dict({k[9:]: v for k, v in w.items() if k.startswith("wav2vec2.")})
        f = work / "models/shout.npz"
        self.line = dict(np.load(f)) if f.exists() else None

    def head(self, name, x):
        w = self.w
        return torch.tanh(x @ w[f"{name}.dense.weight"].T + w[f"{name}.dense.bias"]) @ w[f"{name}.out_proj.weight"].T + w[f"{name}.out_proj.bias"]

    @torch.inference_mode()
    def traits(self, x):
        h = self.ast.audio_spectrogram_transformer(**{k: v.to(self.device) for k, v in self.fbank(x, sampling_rate=HZ, return_tensors="pt").items()}).pooler_output
        w = self.w2v(torch.tensor((x - x.mean()) / (x.std() + 1e-5), device=self.device)[None]).last_hidden_state.mean(1)
        return h, w, torch.cat([h[0], w[0]]).float().cpu().numpy()

    @torch.inference_mode()
    def ask(self, a, rate):
        """shout: 0 talks .. 1 shouts; male: 0..1; years; yell, speech, whisper: the tagger's own words for it."""
        x = ready(a, rate)
        h, w, t = self.traits(x)
        z, p = (t - self.line["mean"]) / self.line["std"], torch.sigmoid(self.ast.classifier(h))[0].cpu().numpy()
        return {"spoken": len(x) / HZ, "shout": float(1 / (1 + np.exp(-(z @ self.line["w"] + self.line["b"])))), "male": float(torch.softmax(self.head("gender", w)[0], 0)[1]),
                "years": 100 * float(self.head("age", w)[0, 0]), "yell": float(p[self.yell].max()), "speech": float(p[self.speech]), "whisper": float(p[self.whisper])}


def row(name, t):
    return f"{name[:35]:36}{t['spoken']:5.1f}{t['shout']:7.2f}{t['male']:6.2f}{t['years']:7.0f}{t['yell']:10.3f}{t['speech']:12.2f}{t['whisper']:9.4f}"


def learn(work):
    import pyarrow.parquet as pq
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import GroupKFold, cross_val_predict
    ear, X, y, who, man = Loud(work), [], [], [], []
    for f in sorted((pathlib.Path(work) / "calib").glob("*.parquet")):
        for r in pq.read_table(f).to_pylist():
            if int(r["phone_position"].split()[-1].split("/")[0]) not in (1, 2, 4, 8, 9):
                continue
            a, rate = sf.read(io.BytesIO(r["audio"]["bytes"]))
            if np.abs(a).max() < 0.004:
                continue
            X.append(ear.traits(ready(a, rate))[2]); y.append(r["shout_level"] == "shout"); who.append(r["user_id"]); man.append(r["gender"] == "Man")
    X, y, who, man = np.array(X), np.array(y), np.array(who), np.array(man)
    mean, std = X.mean(0), X.std(0) + 1e-6
    Z, model = (X - mean) / std, LogisticRegression(C=0.003, max_iter=3000)
    p = cross_val_predict(model, Z, y, groups=who, cv=GroupKFold(8), method="predict_proba")[:, 1]
    print(f"{len(y)} recordings of {len(set(who))} actors, {y.sum()} shouted. Right for actors it does not know: {np.mean((p > 0.5) == y):.0%}, for men {np.mean((p > 0.5)[man] == y[man]):.0%}")
    for n, m in (("shouted, men", y & man), ("talked, men", ~y & man)):
        print(f"{n}: 10, 25, 50, 75, 90 % are below {np.percentile(p[m], [10, 25, 50, 75, 90]).round(2)}")
    model.fit(Z, y)
    np.savez(pathlib.Path(work) / "models/shout.npz", mean=mean, std=std, w=model.coef_[0], b=model.intercept_[0])


if __name__ == "__main__":
    if sys.argv[2] == "learn":
        learn(sys.argv[1])
    else:
        ear = Loud(sys.argv[1])
        print(HEAD)
        for f in sys.argv[2:]:
            print(row(pathlib.Path(f).stem, ear.ask(*sf.read(f))), flush=True)
