"""The speech models, all in float32. `Design` builds a man from words, `Twin` lets the same man speak every line."""
import types
import numpy as np
import torch
import torch.nn.functional as F

RATE = 24000
torch.cuda.set_per_process_memory_fraction(min(1.0, 6.7 * 2**30 / torch.cuda.get_device_properties(0).total_memory))


def full(model):
    """Computes everything in float32. The weights are published in bfloat16; the matrices stay stored like that and are widened, which loses nothing, when they are used."""
    model.talker.code_predictor.float()
    for m in model.modules():
        if isinstance(m, torch.nn.Linear) and m.weight.dtype == torch.bfloat16:
            m.forward = types.MethodType(lambda s, x: F.linear(x.float(), s.weight.float(), None if s.bias is None else s.bias.float()), m)
            continue
        if isinstance(m, torch.nn.Embedding) and m.weight.dtype == torch.bfloat16:
            m.forward = types.MethodType(lambda s, x: F.embedding(x, s.weight).float(), m)
            continue
        for k, p in m.named_parameters(recurse=False):
            if p.is_floating_point():
                p.data = p.data.float()
    return model


def load(folder, most=2):
    """A Qwen3-TTS in float32, and its sound decoder too: the loader would squeeze that to bfloat16 although it is published in float32."""
    from qwen_tts import Qwen3TTSModel, Qwen3TTSTokenizer
    where = {"device_map": "cuda:0", "attn_implementation": "sdpa"}
    m = Qwen3TTSModel.from_pretrained(str(folder), dtype=torch.bfloat16, **where)
    full(m.model)
    sound = Qwen3TTSTokenizer.from_pretrained(str(folder / "speech_tokenizer"), dtype=torch.float32, **where)
    m.model.load_speech_tokenizer(sound)
    torch.cuda.empty_cache()
    decode = sound.decode

    def in_parts(items):
        """Turning many takes into sound at once would need more memory than speaking them."""
        torch.cuda.empty_cache()
        out = []
        for i in range(0, len(items), most):
            w, rate = decode(items[i:i + most])
            out += w
            torch.cuda.empty_cache()
        return out, rate
    sound.decode = in_parts
    return m


class Design:
    """Qwen3-TTS 1.7B VoiceDesign (Apache 2.0)."""

    def __init__(self, work):
        self.m = load(work / "models/qwen-design")

    def takes(self, text, man, n, seed, heat=0.95):
        torch.manual_seed(seed)
        w, r = self.m.generate_voice_design(text=[text] * n, language=["English"] * n, instruct=[man["design"]] * n, temperature=heat, subtalker_temperature=heat, max_new_tokens=110)
        assert r == RATE
        torch.cuda.empty_cache()
        return w


class Twin:
    """Qwen3-TTS 1.7B Base (Apache 2.0): speaks as the man of a reading that Design made."""

    def __init__(self, work):
        self.m = load(work / "models/qwen-base")
        ear = self.m.model.speaker_encoder
        ear.forward = (lambda hear: lambda x: hear(x.float()))(ear.forward)

    def learn(self, audio, text):
        return self.m.create_voice_clone_prompt(ref_audio=(np.asarray(audio, np.float32), RATE), ref_text=text)

    def takes(self, texts, man, n, seed, longest, heat=0.9):
        """`n` takes of each text, all in one go; whoever is not finished after `longest` seconds is cut off there."""
        torch.manual_seed(seed)
        flat = [t for t in texts for _ in range(n)]
        w, r = self.m.generate_voice_clone(text=flat, language=["English"] * len(flat), voice_clone_prompt=man * len(flat), temperature=heat, subtalker_temperature=heat, max_new_tokens=int(12.5 * longest) + 3)
        assert r == RATE
        torch.cuda.empty_cache()
        return [w[i:i + n] for i in range(0, len(flat), n)]
