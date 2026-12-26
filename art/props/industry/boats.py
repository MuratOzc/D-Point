import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lander  # noqa: E402
import trawler  # noqa: E402
from shop import Shop  # noqa: E402

s = Shop('boats')
for part in (trawler, lander):
    part.build(s)
s.finish(zoom=(('trawler:v0', 35, 10, -2, -.6, 2.6, 7), ('lander:v0', 40, 22, 1, 0, 1, 7)))
