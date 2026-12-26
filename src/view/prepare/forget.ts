import type * as THREE from 'three';
import { forgetPlants } from '../env/plants/treeGeom.ts';
import { forgetPropAssets } from '../env/props/assets.ts';
import { forgetBaked } from '../env/props/baked.ts';
import { forgetSoil } from '../env/terrain/textures.ts';
import { forgetBooks } from '../fx/bake.ts';
import { forgetAssets } from '../gpu/assets.ts';
import { renew } from '../gpu/lent.ts';
import { forgetDrawings } from '../scenes/drawingBoard.ts';
import { forgetStudio } from '../scenes/hangar.ts';
import { forgetCabins } from '../vehicles/air/interior.ts';
import { forgetSunMaps } from '../vehicles/air/sunmap.ts';
import { forgetModels } from '../vehicles/index.ts';
import { forgetBuilt } from './ahead.ts';
import { forgetPrograms } from './programs.ts';

/** All that lived only on the card of the battle. The stage must be gone; what comes next reads the files again. */
export function forgetCard(r: THREE.WebGLRenderer): void {
  for (const f of [forgetPrograms, forgetPropAssets, forgetBaked, forgetPlants, forgetSoil, forgetCabins, forgetSunMaps, forgetModels, forgetBuilt]) f();
  forgetBooks(r);
  forgetAssets();
  void renew(r);
}
/** The same for the card that the hangar and the X-ray share. */
export function forgetWorkshop(): void { forgetStudio(); forgetDrawings(); }
