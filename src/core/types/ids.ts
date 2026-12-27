export type Team = 'blue' | 'red';
export type Era = 'ww2' | 'modern';
export type Bloc = 'germany' | 'allies' | 'nato' | 'russia';
export type Blocs = Record<Team, Bloc>;
export type MapId = 'valley' | 'desert' | 'snow' | 'city' | 'coast';
export type Climate = 'temperate' | 'arid' | 'snow' | 'coastal';
export type ZoneId = 'A' | 'B' | 'D';
export type V3 = readonly [x: number, y: number, z: number];

export type GroundId =
  | 't34_85' | 'sherman76' | 'tiger1' | 'panther_g' | 'panzer4h' | 'kv2' | 'jagdpanther' | 'm18' | 'puma' | 'wirbelwind' | 'm24' | 'su100' | 'stug3g' | 'is1' | 'm19' | 'brummbar' | 'm26' | 'nkl26' | 'nkl26s' | 'nkl42' | 'nkl42s'
  | 'm1a2' | 'leopard2a7' | 't90m' | 'challenger2' | 'bmp2m' | 'm2a3' | 'centauro' | 'sprutsd' | 'gepard' | 't80bvm' | 't72b3m' | 'tunguska' | 'altay' | 'm901';
export type AirId =
  | 'p51d' | 'bf109k' | 'fw190a8' | 'la7' | 'il2m' | 'hs129' | 'b29' | 'he177'
  | 'f16c' | 'su27' | 'a10c' | 'su25' | 'b2' | 'tu160' | 'ah64d' | 'ka52';
export type VehicleId = GroundId | AirId;
export type VehicleKind = 'ground' | 'air';

export type VehicleClass =
  | 'medium' | 'heavy' | 'mbt' | 'td' | 'ifv' | 'spaa' | 'light' | 'fighter' | 'attacker' | 'bomber' | 'helicopter';
