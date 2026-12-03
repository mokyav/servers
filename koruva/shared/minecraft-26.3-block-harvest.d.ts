export type MinecraftMiningToolKind = "axe" | "pickaxe" | "shovel" | "hoe" | "shears" | "sword";
export interface MinecraftBlockHarvestMetadata {
  hardness: number;
  requiresCorrectToolForDrops: boolean;
  mineableBy: MinecraftMiningToolKind[];
  minimumToolTier: number;
  shearsSpeed: number;
}
export declare const MINECRAFT_26_3_BLOCK_HARVEST_SOURCE_COUNTS: Readonly<Record<string, number>>;
export declare function minecraft26BlockHarvestMetadata(token: string): MinecraftBlockHarvestMetadata;
export declare function minecraft26HasToolRequirement(token: string): boolean;
