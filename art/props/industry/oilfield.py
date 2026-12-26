import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pipe  # noqa: E402
import piperack  # noqa: E402
import valves  # noqa: E402
import vessel  # noqa: E402
from shop import Shop  # noqa: E402

s = Shop('oilfield')
for part in (pipe, valves, piperack, vessel):
    part.build(s)
s.finish(zoom=(('pipe:v0', 30, 14, -1.6, -.4, .7, 3.2), ('valves:v0', 25, 16, -.3, -.3, .8, 2.6), ('vessel:v0', 20, 8, 1.6, -1.2, 1.9, 5.5), ('piperack:v0', 30, -6, 1, 0, .5, 9)))
