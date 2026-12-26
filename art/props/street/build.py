"""Bakes sheets one after the other in one run: blender -b -P build.py -- <sheet>+<sheet>... [flags of finish]."""
import importlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import geo  # noqa: E402
import sl  # noqa: E402
from sheets import SHEETS  # noqa: E402

failed = False
for name in sys.argv[sys.argv.index('--') + 1].split('+'):
    print(f'[sheet] {name}', flush=True)
    for left in (geo.CHARTS, geo._soft, sl._nets):
        left.clear()
    try:
        sl.finish(name, *(k for m in SHEETS.get(name, (name,)) for k in importlib.import_module(m).KINDS))
        print(f'[done] {name}', flush=True)
    except SystemExit as e:
        print(f'[failed] {name}: {e}', flush=True)
        failed = True
if failed:
    sys.exit(7)
