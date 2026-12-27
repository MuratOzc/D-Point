import type * as THREE from 'three';

type Built = { currentProgram?: { isReady(): boolean } };

/** `compileAsync` of three throws and never answers once a material is disposed or a lost card has taken its programs away. */
export async function linked(r: THREE.WebGLRenderer, compiled: Set<THREE.Material>): Promise<void> {
  const left = new Set(compiled);
  for (;;) {
    for (const m of left) if ((r.properties.get(m) as Built).currentProgram?.isReady() !== false) left.delete(m);
    if (!left.size) return;
    await new Promise((f) => { setTimeout(f, 10); });
  }
}
