declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type { Camera, Scene, Texture, WebGLRenderTarget, WebGLRenderer } from 'three';
  export const DepthType: { Default: number; Log: number; Reverse: number };
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number);
    configuration: Record<string, unknown>;
    autoDetectTransparency: boolean;
    outputTargetInternal: WebGLRenderTarget;
    setQualityMode(mode: string): void;
    configureDenoisePass(depth: number, ortho: boolean): void;
    setDepthTexture(t: Texture): void;
    render(r: WebGLRenderer, input: WebGLRenderTarget, output: WebGLRenderTarget): void;
  }
}
