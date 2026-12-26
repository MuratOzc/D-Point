"""Several jobs in one Blender, because the queue is long: -- orna clock steeple … plus the arguments of lib.Kit; --views is read from VIEWS here."""
import runpy
import sys
import time
from pathlib import Path

HERE = Path(__file__).parent
VIEWS = {
    'clock': 'all:22,2.5,34>0,18,0,62;top:9,24,16>0,31,0,55',
    'steeple': 'all:12,2.5,24>0,19,0,78',
    'snow_headframe': 'all:26,2.4,26>3,13,0,68',
    'q_minaret': 'all:14,2.4,22>0,14,0,72',
    'q_mosque': 'all:22,2.4,28>0,6,0,62',
    'church0_68x85x145': 'all:16,2.4,24>0,9,0,68',
    'duomo': 'all:9,2.4,26>-2,8,0,62;far:40,6,60>-2,10,0,26',
    'snow_chapel': 'all:9,2.2,15>0,5,2,62',
    'q_citadel': 'all:20,2.4,30>0,7,0,52;gate:3,2.4,21>0,4,10,55',
    'snow_mill': 'all:26,2.4,34>0,8,0,55;side:22,2.4,6>10,6,-4,60',
    'headN': 'all:20,2.4,32>0,7,0,60',
    'headS': 'all:-20,2.4,32>0,7,0,60',
    'faro': 'all:14,2.4,22>2,11,0,66;top:7,26,7>0,25.5,0,50',
    'abbey': 'all:18,2.4,24>3,8,2,60;front:-3,2.4,22>2,5,11,55',
    'crusher': 'all:12,2.4,18>0,7,0,62;stairs:-16,2.4,10>0,7,0,62',
}
at = sys.argv.index('--') + 1
jobs, rest = [a for a in sys.argv[at:] if not a.startswith('--')], []
if '--look' in sys.argv:
    look = sys.argv[sys.argv.index('--look') + 1]
    jobs.remove(look)
    rest = ['--look', look]
rest += ['--dry'] if '--dry' in sys.argv else []
for job in jobs:
    t = time.time()
    name, _, step = job.partition(':')
    sheet = name.startswith('orn')
    sys.argv[at:] = [name] if sheet else rest + ['--views', VIEWS[name]] + (['--step', step] if step else [])
    try:
        runpy.run_path(str(HERE / ('ornaments.py' if sheet else f'{name}.py')), run_name='__main__')
    except Exception:
        import traceback
        traceback.print_exc(file=sys.stdout)
    print(f'[run] {job}: {time.time() - t:.0f} s', flush=True)
