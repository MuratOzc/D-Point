import * as THREE from 'three';
import type { VehicleId } from '../../core/types/ids.ts';
import { DRAFT_DEFAULTS, Drafting, type DraftOptions } from '../xray/drafting.ts';
import { gpu, present, reserve } from '../xray/gpu.ts';
import type { Overlay } from '../xray/overlay.ts';
import { loadModel } from '../vehicles/index.ts';
import { forgetSubjects, prepareSubject, returnHulls, subject, type Subject } from '../xray/subject.ts';

export const FOV = 26;

const uploaded = new Set<VehicleId>();
let primer: Drafting | null = null;
const primerView = new THREE.PerspectiveCamera(FOV, 1, 0.5, 900);
function upload(id: VehicleId) {
  const s = subject(id), far = Math.max(...s.def.dims) * 4;
  primer ??= new Drafting();
  primer.setSize(16, 16);
  primerView.position.set(far, far * 0.4, far);
  primerView.lookAt(0, 0, 0);
  primer.render(s, primerView, DRAFT_DEFAULTS);
  if (![...drawn.values()].includes(s)) s.returnHull();
}

/** A few at a time: `subject` keeps a limited number, and one that leaves before its upload would be made twice. */
const lanes: Promise<void>[] = Array.from({ length: 3 }, () => Promise.resolve());
async function prepare(id: VehicleId) {
  try {
    await loadModel(id);
    await prepareSubject(id, false, () => { upload(id); });
  } catch { uploaded.delete(id); }
}
export function prepareDrawings(ids: readonly VehicleId[]): void {
  for (const id of ids) if (!uploaded.has(id)) { uploaded.add(id); lanes.push(lanes.shift()!.then(() => prepare(id))); }
}

export interface Picture { subject: Subject; round: THREE.Object3D; overlay: Overlay; camera: THREE.PerspectiveCamera; options: DraftOptions; t: number; alpha: number; w: number; h: number; px: number; fine: number; }
/** All that the views share: whatever a picture sets here must come with every picture, or it shows up in another view. */
export interface Board {
  hold(owner: object, w: number, h: number): void;
  ready(s: Subject, camera: THREE.Camera, overlay: Overlay): Promise<unknown>;
  paint(owner: object, p: Picture): void;
  copy(to: CanvasRenderingContext2D, w: number, h: number, dw: number, dh: number): void;
  release(owner: object): void;
}
let draft: Drafting | null = null;
const drawn = new Map<object, Subject>();
export function forgetDrawings(): void {
  uploaded.clear();
  drawn.clear();
  primer = draft = null;
  forgetSubjects();
}
export const shared: Board = {
  hold: reserve,
  ready(s, camera, overlay) { return (draft ??= new Drafting()).ready(s, camera, overlay.scene); },
  paint(owner, { subject: s, round, overlay, camera, options: o, t, alpha, w, h, px, fine }) {
    const r = gpu();
    draft ??= new Drafting();
    drawn.set(owner, s);
    reserve(owner, w, h);
    r.setRenderTarget(null);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
    r.setScissorTest(true);
    r.clear(true, false, false);
    r.setScissorTest(false);
    s.inner.add(round);
    draft.setSize(w, h, fine);
    overlay.update(t, alpha, camera, w * fine, h * fine, px * fine, { a: o.a, b: o.b, r: o.cut });
    draft.render(s, camera, o, null, overlay.scene);
    round.removeFromParent();
  },
  copy: present,
  release(owner) {
    draft?.setSize(4, 4);
    reserve(owner, 0, 0);
    drawn.delete(owner);
    returnHulls(new Set(drawn.values()));
  },
};
