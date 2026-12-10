import type { B } from "../../shared/blocks";
export interface WorldgenConfig { blocks: typeof B; blockIds?: Record<string, number>; chunkSize: number; chunkVolume: number; seaLevel: number; worldHeight: number }
export interface WorldgenCore { biomeIds: readonly string[]; rand2(seed:number,x:number,z:number):number; heightAt(seed:number,x:number,z:number):number; biomeAt(seed:number,x:number,z:number,version?:number):string; caveBiomeAt(seed:number,x:number,y:number,z:number,version?:number):string; caveAt(seed:number,x:number,y:number,z:number):boolean; treeAt(seed:number,x:number,z:number,height:number,version?:number):number; generateChunk(seed:number,cx:number,cz:number,version?:number):Uint16Array }
export const LEGACY_WORLDGEN_VERSION: 1;
export const WORLDGEN_VERSION: 12;
export const MINECRAFT_263_LOCAL_Y_MAPPING_V12: Readonly<{ sourceMinY: -64; sourceSeaLevel: 63; sourceMaxY: 319; localSeaLevel: number; localMinY: 0; localMaxY: number }>;
export const MINECRAFT_263_WORLD_BOUNDS: Readonly<{ minY: -64; maxY: 319; height: 384; localMinY: 0; localMaxY: 127; localHeight: 128; verticalScale: 3 }>;
export const MINECRAFT_263_CARVER_SETTINGS: Readonly<Record<string, unknown>>;
export function normalizeWorldgenVersion(v: unknown): 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
export function createWorldgen(config: WorldgenConfig): WorldgenCore;
export function createDimensionWorldgen(options: { blocks: typeof B; blockIds?: Record<string, number>; chunkSize: number; chunkVolume: number; worldHeight: number }): { biomeAt(seed:number,x:number,z:number,dimension:string):string; generateChunk(seed:number,cx:number,cz:number,dimension:string):Uint16Array };
