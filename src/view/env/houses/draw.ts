import type { BuildingShape } from '../../../world/structures/types.ts';
import { drawBlock } from './blocks.ts';
import { Face } from './face.ts';
import { fit } from './fit.ts';
import { Floors } from './floors.ts';
import { drawGround, drawHeap } from './ground.ts';
import { Openings } from './openings.ts';
import { Panels } from './panels.ts';
import { Roofs } from './roofs.ts';
import { LOST, type Shell } from './shell.ts';
import { Site, type Detail } from './site.ts';
import { terraces } from './terrace.ts';
import { Walls } from './walls.ts';

function draw(shape: BuildingShape, detail: Detail, step: number, lean: boolean, clean: boolean): Shell {
  const site = new Site(shape, detail, step, lean, clean), { k, cells, closed, fine } = site, panels = new Panels(shape, cells), face = new Face(k, site.jagged), openings = new Openings(site, panels, face), walls = new Walls(site, panels, face, openings), roofs = new Roofs(site), floors = new Floors(site, panels);
  shape.walls.forEach((_, i) => walls.draw(i));
  for (const { id, cell } of cells) {
    if (!lean && (!clean || id === LOST)) drawHeap(site, cell, id);
    const f = cell.form;
    if (id === LOST) { if (f.t === 'roof' && !lean) roofs.stubs(f, shape.planes[f.plane]); continue; }
    if (f.t === 'pane') openings.window(id, shape.walls[f.wall], shape.walls[f.wall].openings[f.opening]);
    else if (f.t === 'leaf') openings.leaf(id, shape.walls[f.wall], shape.walls[f.wall].openings[f.opening], f.part, f.parts);
    else if (f.t === 'roof') roofs.tile(id, f, shape.planes[f.plane]);
    else if (f.t === 'rib') { if (!lean && !closed) roofs.rib(id, f, shape.planes[f.plane]); }
    else if (f.t === 'floor') { if (!lean || f.deck || shape.lost.length > 0) floors.draw(id, cell, f); }
    else if (f.t === 'chimney') roofs.chimney(id, cell, f);
    else if (f.t === 'dormer') { if (!lean) roofs.dormer(id, f, shape.planes[f.plane]); }
    else if (f.t === 'balcony') { if (!lean) openings.balcony(id, shape.walls[f.wall], shape.walls[f.wall].openings[f.opening]); }
    else if (f.t === 'block') { k.pen(id); drawBlock(k, cell, f, fine); }
  }
  if (fine && !lean && shape.style.lived && !shape.lost.length) terraces(site);
  drawGround(site);
  if (!lean) fit(k, shape, detail);
  return k;
}

const MOST_TRIS = 60000;
export function drawShape(shape: BuildingShape, detail: Detail, lean = false, clean = false): Shell {
  let step = shape.cells.length > 150 ? 1.5 : 1, k = draw(shape, detail, step, lean, clean);
  while (detail === 'broken' && k.tris > MOST_TRIS && step < 6) k = draw(shape, detail, (step *= 1.6), lean, clean);
  return k;
}
