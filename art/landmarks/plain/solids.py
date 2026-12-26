"""python art/landmarks/plain/solids.py   Writes src/world/structures/fitted.ts from the boxes export.py left in solids/. Run it after every export."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
rows = []
for p in sorted((HERE / 'solids').glob('*.json')):
    boxes = json.loads(p.read_text())
    if boxes:
        line = lambda q: ', '.join([str(q['at']), str(q['size'])] + ([repr(q['yaw'] or 0)] if q['yaw'] or q['on'] else []) + ([repr(q['on'])] if q['on'] else []))
        rows.append(''.join(f"  {p.stem}: ['{mat}', [\n" + ''.join(f'    [{line(q)}],\n' for q in boxes) + '  ]],\n' for mat in {q['mat'] for q in boxes}))
        assert len({q['mat'] for q in boxes}) == 1, p.stem
(HERE.parents[2] / 'src/world/structures/fitted.ts').write_text("""import type { V3 } from '../../core/types.ts';
import type { BlockSpec, CellMat } from './types.ts';

/** Written by art/landmarks/plain/solids.py: the solid parts of the models in public/assets/houses/fit, by building. */
const ROWS: Readonly<Record<string, [mat: CellMat, boxes: [at: V3, size: V3, yaw?: number, on?: string][]]>> = {
""" + ''.join(rows) + """};
export const FITTED_SOLIDS: Readonly<Record<string, readonly BlockSpec[]>> = Object.fromEntries(Object.entries(ROWS).map(([name, [mat, boxes]]) => [name, boxes.map(([at, size, yaw, on]) => ({ at, size, yaw, on, look: 'fitted', mat }))]));
""", encoding='utf8', newline='\n')
print(len(rows), 'buildings')
