import type * as THREE from 'three';

export function patchMaterial(m: THREE.Material, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void): void {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); f(s); };
  m.customProgramCacheKey = () => prevKey.call(m) + key;
}
export const after = (src: string, chunk: string, code: string): string => src.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
