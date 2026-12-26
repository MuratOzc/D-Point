export interface OccluderBox {
  cx: number;
  cz: number;
  y0: number;
  y1: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  r: number;
  alive: boolean;
}

export interface OccluderWall {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  cx: number;
  cz: number;
  y0: number;
  y1: number;
  r: number;
  alive: boolean;
}

export interface TerrainGrid {
  coreData: Float32Array;
  coreN: number;
  coreHalf: number;
  coreInvCell: number;
  coarseData: Float32Array;
  coarseN: number;
  coarseHalf: number;
  coarseInvCell: number;
  bores: readonly { x: number; z: number; r2: number }[];
}
