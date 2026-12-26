"""python speak.py <work dir> [--men old,cold] [--lines attackA,fire] [--takes 8] [--rounds 10] [--group 2] [--fresh]
Every man of cast.py speaks his lines after his own reading (<work>/readings/<man>.wav from design.py) with Qwen3-TTS Base in float32. Only what is really yelled (loud.py),
still sounds like the same man and is understood word for word through a copy of the game's radio counts, and of that the hardest takes are kept, as many as lines.py asks for:
<work>/takes/<man>/<line>.<n>.wav, facts in <work>/takes/<man>.json. Lines already there are skipped, so it can be stopped and started again."""
import argparse, json, pathlib, sys, time
import numpy as np
import soundfile as sf

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import engines
import loud
from cast import CAST, READING
from hard import hard, yells
from hear import Ear, plain
from lines import script
from measure import HEAD, measure, row
from same import Same, near
from shape import RATE, on_air, shape, trim

SAME_MAN, SAME_MAN_SHORT, SHORT_S, LONGEST_S, MOST_S = 0.45, 0.35, 0.6, 1.8, 1.45

ap = argparse.ArgumentParser()
ap.add_argument("work", type=pathlib.Path)
ap.add_argument("--men", default="")
ap.add_argument("--lines", default="")
ap.add_argument("--takes", type=int, default=8)
ap.add_argument("--rounds", type=int, default=10)
ap.add_argument("--group", type=int, default=2)
ap.add_argument("--fresh", action="store_true")
o = ap.parse_args()


t0, twin, ear, judge, same = time.time(), engines.Twin(o.work), Ear(o.work), loud.Loud(o.work), Same(o.work)
print(f"loaded {time.time() - t0:.0f} s", HEAD + loud.HEAD[36:], sep="\n", flush=True)
for man in o.men.split(",") if o.men else CAST:
    folder, facts_file = o.work / "takes" / man, o.work / "takes" / f"{man}.json"
    folder.mkdir(parents=True, exist_ok=True)
    facts = json.loads(facts_file.read_text(encoding="utf-8")) if facts_file.exists() else {}
    first = sf.read(o.work / "readings" / f"{man}.wav")[0]
    who, said = twin.learn(first, READING), {"": same.print(first, RATE)}
    if o.fresh:
        facts = {}
    said |= {k: same.print(*sf.read(folder / f"{k}.wav")) for k in facts}
    missed = {}

    def owed():
        """Every wording that still lacks takes, and their keys."""
        out = {}
        for k, t in script(man).items():
            if facts.get(k, {}).get("text") != t and (not o.lines or k.split(".")[0] in o.lines.split(",")):
                out.setdefault((k.rstrip("bc"), t), []).append(k)
        return [(keys, t) for (_, t), keys in out.items()]

    for r in range(o.rounds):
        todo = owed()
        for i in range(0, len(todo), o.group):
            group = todo[i:i + o.group]
            for (keys, text), takes in zip(group, twin.takes([t for _, t in group], who, o.takes, 1000 * r + len(facts), LONGEST_S)):
                rows, others = [], [v for k, v in said.items() if k not in keys]
                for a in takes:
                    a = shape(trim(np.asarray(a, np.float64)), 1, 1)
                    if not RATE * 0.2 < len(a) < RATE * LONGEST_S:
                        continue
                    t = judge.ask(a, RATE)
                    if not yells(t) or t["spoken"] > MOST_S or (alike := near(same.print(a, RATE), others)) < (SAME_MAN_SHORT if t["spoken"] < SHORT_S else SAME_MAN) or not (m := measure(a, RATE)):
                        continue
                    rows.append((hard(m, t) - 1.5 * max(0, t["spoken"] - 0.4 - 0.052 * len(text)), alike, m, t, a))
                for w, alike, m, t, a in sorted(rows, key=lambda x: -x[0] - x[1]):
                    heard, _ = ear.hear(on_air(a), RATE)
                    if plain(heard) != plain(text):
                        missed.setdefault(text, []).append(heard)
                        continue
                    key = keys.pop(0)
                    said[key] = same.print(a, RATE)
                    sf.write(folder / f"{key}.wav", a, RATE, subtype="FLOAT")
                    facts[key] = {"text": text, "alike": round(alike, 2), "hard": round(w, 2), **{k: round(v, 3) for k, v in {**m, **t}.items()}}
                    facts_file.write_text(json.dumps(facts, indent=0, ensure_ascii=False), encoding="utf-8")
                    print(row(f"{man} {text}", m) + loud.row("", t)[36:], f" {key} hard {w:.2f} same man {alike:.2f} of {len(rows)}, round {r + 1}  {time.time() - t0:.0f} s", flush=True)
                    if not keys:
                        break
    for keys, text in owed():
        print(f"{man} {' '.join(keys)} NOTHING GOOD ENOUGH: {text} heard as {missed.get(text)}", flush=True)
