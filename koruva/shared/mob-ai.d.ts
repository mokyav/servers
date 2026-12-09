import type { MobInfo, MobType } from "./entities";
export type MobVisual = "pig" | "cow" | "chicken" | "creeper" | "zombie" | "skeleton";
export type MobBehavior = "passive" | "melee" | "ranged" | "fuse";
export interface MobProfile { maxHealth:number; speed:number; kind:MobBehavior; height:number; damage?:number; attackRange?:number; visual:MobVisual; neutral?:boolean }
export interface MobActor { id:string; p:[number,number,number]; dead?:boolean; gameMode?:"survival"|"creative"|"adventure"|"spectator" }
export interface MobAttack { targetId:string; damage:number; kind:"melee"|"ranged"|"explosion" }

export interface MobProjectile { type:"arrow"|"dragon_fireball"; ownerId:string; targetId?:string; x:number; y:number; z:number; vx:number; vy:number; vz:number; damage:number }
export interface MobCollisionEntity { type?: MobType | "player"; x:number; y:number; z:number }
export interface PushImpulse { x:number; z:number }
export const MOB_TICK_INTERVAL_MS:number;
export const MOB_TICK_SECONDS:number;
export const MOB_PROFILES: Readonly<Record<MobType,MobProfile>>;
export function mobIsPushable(type:MobType):boolean;
export function mobCollisionOverlaps(a:MobCollisionEntity,b:MobCollisionEntity):boolean;
/** Horizontal impulse from Java 26.3 Entity.push(Entity), in blocks per tick. */
export function entityPushImpulse(entity:MobCollisionEntity,other:MobCollisionEntity):PushImpulse;
export function createMob(type:MobType,id:string,x:number,y:number,z:number,yaw?:number):MobInfo;
export function prepareMobActors(players:MobActor[]):MobActor[];
export function stepMobAI(mob:MobInfo,players:MobActor[],dtSeconds:number,nowMs:number,isSolid?:(x:number,y:number,z:number)=>boolean):{mob:MobInfo;attacks:MobAttack[];projectiles:MobProjectile[];remove:boolean;changed:boolean};
/** Voxel-ray visibility test used by player and mob combat. */
export function hasClearLine(
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  solidAt: (x: number, y: number, z: number) => boolean,
): boolean;
