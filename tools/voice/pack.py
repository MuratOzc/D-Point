"""python pack.py <work dir> <man ...>   Packs the takes of these men for the game: public/assets/audio/voice/<part>-<man>-<hash>.ogg and src/sound/radio/clips.ts.
A pack is a chain of small Ogg Opus files, 48 kbit/s mono; the game decodes the one it needs. """
import hashlib, json, pathlib, re, subprocess, sys
import numpy as np
import soundfile as sf
from scipy import signal

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from lines import PARTS, SETS, script
from shape import LEVEL, RATE, db, level

GAME = pathlib.Path(__file__).resolve().parents[2]
OUT, CLIPS = GAME / "public/assets/audio/voice", GAME / "src/sound/radio/clips.ts"
work, men = pathlib.Path(sys.argv[1]), sys.argv[2:]
OUT.mkdir(parents=True, exist_ok=True)


def ogg(a):
    a = signal.resample_poly(a * db(LEVEL - level(a)), 2, 1).astype(np.float32)
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", "48000", "-ac", "1", "-i", "-", "-c:a", "libopus", "-b:a", "48k", "-vbr", "on", "-application", "audio", "-map_metadata", "-1", "-f", "ogg", "-"], input=a.tobytes(), capture_output=True, check=True).stdout


packs, total = [], 0
for man in men:
    facts, owed = json.loads((work / "takes" / f"{man}.json").read_text(encoding="utf-8")), script(man)
    for part in PARTS[man]:
        body, lines = b"", {}
        for line in SETS[part]:
            for key, text in ((k, t) for k, t in owed.items() if k.split(".")[0] == line):
                if facts.get(key, {}).get("text") != text:
                    print(f"{man} has no {key}: {text}")
                    continue
                a, rate = sf.read(work / "takes" / man / f"{key}.wav")
                assert rate == RATE
                clip = ogg(a)
                lines.setdefault(line, []).append((len(body), len(body) + len(clip)))
                body += clip
            assert line in lines, f"{man} cannot say {line}"
        file = f"{part}-{man}-{hashlib.sha256(body).hexdigest()[:10]}.ogg"
        (OUT / file).write_bytes(body)
        total += len(body)
        packs.append((f"{part}-{man}", file, lines))
        print(f"{file}: {sum(map(len, lines.values()))} clips, {len(body) / 1024:.0f} KB")
for f in OUT.glob("*.ogg"):
    if f.name not in [p[1] for p in packs]:
        f.unlink()
rows = "".join(f"  '{k}': {{ file: '{f}', lines: {{ " + ", ".join(f"{line}: [{', '.join(f'[{a}, {b}]' for a, b in v)}]" for line, v in lines.items()) + " } },\n" for k, f, lines in packs)
text = CLIPS.read_text(encoding="utf-8")
CLIPS.write_text(re.sub(r"^// .*?\n", "// Written by tools/voice/pack.py.\n", text[: text.index("export const PACKS")], count=1) + "export const PACKS: Partial<Record<PackId, Pack>> = {" + (f"\n{rows}" if rows else "") + "};\n", encoding="utf-8", newline="\n")
print(f"{len(packs)} packs, {total / 1024 / 1024:.1f} MB")
