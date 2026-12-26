"""Listens with a free recogniser (faster-whisper, MIT) and says how much of a line was understood."""
import difflib, pathlib, re
import numpy as np
from faster_whisper import WhisperModel
from scipy import signal

SAME = {"hours": "ours", "toe": "tow", "bee": "b", "be": "b", "dee": "d", "alfa": "alpha", "armour": "armor", "manoeuvre": "maneuver", "ok": "okay", "1": "one", "sabo": "sabot", "sabos": "sabots", "tyre": "tire"}


def words(text):
    t = re.sub(r"[^\w ]", "", text.lower().replace("-", " ").replace("’", "").replace("'", ""))
    return [SAME.get(w, w) for w in t.split()]


def plain(text):
    return "".join(words(text))


def share(heard, text):
    a, b = words(heard), words(text)
    return sum(m.size for m in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks()) / max(len(a), len(b), 1)


class Ear:
    """`device` cuda needs about 3 GB for medium in float32."""

    def __init__(self, work, size="small", device="cpu"):
        self.model = WhisperModel(size, device=device, compute_type="float32", cpu_threads=4, download_root=str(pathlib.Path(work) / "models/whisper"))

    def hear(self, a, rate):
        x = signal.resample_poly(np.asarray(a, np.float64), 16000, rate).astype(np.float32)
        parts = list(self.model.transcribe(np.pad(x, 5600), language="en", beam_size=5, temperature=0, condition_on_previous_text=False, without_timestamps=True)[0])
        return " ".join(p.text.strip() for p in parts), float(np.mean([p.avg_logprob for p in parts])) if parts else -9.0
