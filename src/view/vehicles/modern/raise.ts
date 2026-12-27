import { foldedBy } from '../../../core/math.ts';
import { groundMount } from '../../../core/mount.ts';
import type { GroundDef } from '../../../core/types/vehicles.ts';
import { named } from '../made/known.ts';
import type { MovingParts } from '../model.ts';

export const raising = named('raising', ({ def, nodes }: MovingParts) => {
  const { fold } = groundMount(def as GroundDef), arm = nodes.find((n) => n.def.name === 'own')!.obj;
  return (s: { gunPitch: number }) => { arm.rotation.x = foldedBy(fold, s.gunPitch) * fold!.swing; };
});
