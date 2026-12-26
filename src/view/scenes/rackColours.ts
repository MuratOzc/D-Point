import type { Rack } from '../../battle/ammo.ts';
import type { ShellType } from '../../core/types/weapons.ts';

export const TIP_COLOUR: Partial<Record<ShellType, string>> = {
  AP: '#93a4ae', APHE: '#d8543f', APCR: '#e8eef0', APDS: '#e8eef0', APFSDS: '#e8eef0', SAP: '#d8543f', HE: '#a3b45c', HESH: '#a3b45c', HEVT: '#a3b45c', HEAT: '#5f9aa8',
};
export const RISK_COLOUR: Record<Rack['risk'], string> = { exposed: '#ff8a3d', vented: '#8fd0d8', low: '#ece6d7' };
