import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import column  # noqa: E402
import derrick  # noqa: E402
import flare  # noqa: E402
import pumpjack  # noqa: E402
import watertank  # noqa: E402
from shop import Shop  # noqa: E402

s = Shop('oiltowers')
for part in (pumpjack, watertank, derrick, column, flare):
    part.build(s)
s.finish(zoom=(('pumpjack:v0', 30, 10, -2.4, 0, 1.6, 6.5), ('watertank:v0', 30, 4, 0, 0, 7, 9), ('derrick:v0', 25, 12, 0, 0, 3.4, 14), ('column:v0', 20, 5, 0, 0, 6, 12), ('flare:v0', 25, 5, 0, 0, 3, 11)))
