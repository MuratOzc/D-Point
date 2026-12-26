import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import container  # noqa: E402
import quay  # noqa: E402
from shop import Shop  # noqa: E402

s = Shop('harbour')
for part in (container, quay):
    part.build(s)
s.finish(zoom=(('container:v1', 40, 10, 1.6, -1.2, 1.4, 3.4), ('container:v5', 65, 12, 2.4, 0, 1.2, 5.5), ('quayside:v1', 20, 25, 0, -1.6, -.3, 5), ('bollard:v0', 30, 25, 0, 0, .3, 1.4)))
