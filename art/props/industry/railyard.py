import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import quaycrane  # noqa: E402
import steamer  # noqa: E402
from shop import Shop  # noqa: E402

s = Shop('railyard')
for part in (quaycrane, steamer):
    part.build(s)
s.finish()
