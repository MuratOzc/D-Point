import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import barge  # noqa: E402
import conveyor  # noqa: E402
import shovel  # noqa: E402
from shop import Shop  # noqa: E402

s = Shop('works')
for part in (barge, conveyor, shovel):
    part.build(s)
s.finish()
