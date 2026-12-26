"""python design.py <work dir> make [--men old,drill] [--takes 8] [--seed 1]   Builds the men of cast.py from their descriptions: readings to <work>/readings/all/.
python design.py <work dir> judge [--men old] [--seed 1] [--show 4] [--hear 1]   Table of the readings, the hardest first; the first `hear` are transcribed. Copy the chosen one to <work>/readings/<man>.wav for speak.py.
Two steps, so that the graphics card is held only while something is spoken."""
import argparse, pathlib, sys, time
import numpy as np
import soundfile as sf

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from cast import CAST, READING
from shape import RATE, trim

ap = argparse.ArgumentParser()
ap.add_argument("work", type=pathlib.Path)
ap.add_argument("step", choices=("make", "judge"))
ap.add_argument("--men", default=",".join(CAST))
ap.add_argument("--takes", type=int, default=8)
ap.add_argument("--seed", type=int, default=1)
ap.add_argument("--show", type=int, default=4)
ap.add_argument("--hear", type=int, default=0)
o = ap.parse_args()
place, t0 = o.work / "readings/all", time.time()
place.mkdir(parents=True, exist_ok=True)

if o.step == "make":
    import engines
    model = engines.Design(o.work)
    print(f"loaded {time.time() - t0:.0f} s", flush=True)
    for man in o.men.split(","):
        for k, a in enumerate(model.takes(READING, CAST[man], o.takes, o.seed)):
            sf.write(place / f"{man}.yell.{o.seed}.{k}.wav", trim(np.asarray(a, np.float64)), RATE, subtype="FLOAT")
        print(f"{man} {time.time() - t0:.0f} s", flush=True)
else:
    import loud
    from hard import hard, yells
    from hear import Ear, share
    from measure import HEAD, measure, row
    ear, judge = Ear(o.work) if o.hear else None, loud.Loud(o.work)
    print(HEAD + loud.HEAD[36:])
    for man in o.men.split(","):
        rows = []
        for f in place.glob(f"{man}.yell.{o.seed}.*.wav"):
            a, _ = sf.read(f)
            m = measure(a, RATE) if RATE < len(a) < RATE * 9 else None
            if m:
                t = judge.ask(a, RATE)
                rows.append((yells(t), hard(m, t), f.stem, m, t, a))
        rows.sort(key=lambda r: (-r[0], -r[1]))
        for k, (ok, w, name, m, t, a) in enumerate(rows[: o.show]):
            heard = f" heard {share(ear.hear(a, RATE)[0], READING):.0%}" if k < o.hear else ""
            print(row(name, m) + loud.row("", t)[36:] + f"  hard {w:.2f}{'' if ok else ' NO SHOUT'}{heard}", flush=True)
