import test from "node:test";import assert from "node:assert/strict";import{createMob,MOB_PROFILES,stepMobAI,prepareMobActors,mobIsPushable,mobCollisionOverlaps,entityPushImpulse,MOB_TICK_INTERVAL_MS,MOB_TICK_SECONDS}from"../shared/mob-ai.js";
const ground=(x,y,z)=>y<10;const player=(id,x,y=10,z=0,gameMode="survival")=>({id,p:[x,y,z],gameMode});
test("data-driven defaults and unknown type rejection",()=>{assert.equal(createMob("pig","p",1,10,2).health,MOB_PROFILES.pig.maxHealth);assert.throws(()=>createMob("dragon","x",0,1,0),/unknown mob/);});
test("zombie targets nearest survival player, moves, then attacks with cooldown",()=>{const m=createMob("zombie","z",0,10,0),ps=[player("far",9),player("near",4)];const chase=stepMobAI(m,ps,.2,1000,ground);assert.equal(chase.mob.targetId,"near");assert.equal(chase.mob.state,"chase");assert.ok(chase.mob.x>0);const hit=stepMobAI({...chase.mob,x:0,z:0},[player("near",1)],.2,2000,ground);assert.equal(hit.attacks[0]?.targetId,"near");assert.equal(stepMobAI(hit.mob,[player("near",1)],.2,2500,ground).attacks.length,0);});
test("hostile AI ignores creative, spectator, and dead players",()=>{const r=stepMobAI(createMob("zombie","z",0,10,0),[{...player("c",1,10,0,"creative")},{...player("s",2),dead:true}],.2,1000,ground);assert.equal(r.mob.targetId,undefined);assert.notEqual(r.mob.state,"chase");});
test("prepared actor snapshots are reused across Mob steps without filtering each time",()=>{
 const actors=prepareMobActors([player("survival",2),player("creative",1,10,0,"creative"),{...player("dead",3),dead:true}]);
 assert.deepEqual(actors.map(actor=>actor.id),["survival"]);
 Object.defineProperty(actors,"filter",{value(){throw new Error("prepared actors must not be filtered again");}});
 const first=stepMobAI(createMob("zombie","z1",0,10,0),actors,.2,1000,ground);
 const second=stepMobAI(createMob("zombie","z2",0,10,0),actors,.2,1000,ground);
 assert.equal(first.mob.targetId,"survival");
 assert.equal(second.mob.targetId,"survival");
});
test("skeleton maintains range and emits a physical arrow projectile with cooldown",()=>{const r=stepMobAI(createMob("skeleton","s",0,10,0),[player("p",8)],.2,1000,ground);assert.equal(r.mob.state,"attack");assert.equal(r.attacks.length,0);assert.equal(r.projectiles[0]?.type,"arrow");assert.ok(r.projectiles[0].vx>0);assert.ok(r.projectiles[0].vy>0,"same-height target gets an upward ballistic arc");assert.ok(Math.hypot(r.projectiles[0].vx,r.projectiles[0].vy,r.projectiles[0].vz)>20);assert.equal(stepMobAI(r.mob,[player("p",8)],.2,1500,ground).projectiles.length,0);});
test("creeper fuse starts, cancels after escape, and explodes once",()=>{const m=createMob("creeper","c",0,10,0),near=player("p",2),a=stepMobAI(m,[near],.2,1000,ground);assert.equal(a.mob.state,"fuse");assert.ok(a.mob.fuse>1.2);assert.equal(stepMobAI(a.mob,[player("p",10)],.2,1200,ground).mob.fuse,0);const boom=stepMobAI({...m,fuse:.1},[near],.2,2000,ground);assert.equal(boom.remove,true);assert.ok(boom.attacks.some(x=>x.targetId==="p"&&x.kind==="explosion"));});
test("block collision stops movement and oversized timestep is clamped",()=>{const blocked=(x,y,z)=>y<10||x>=1;const r=stepMobAI({...createMob("zombie","z",.9,10,0)},[player("p",10)],5,1000,blocked);assert.ok(r.mob.x<1);assert.ok(Number.isFinite(r.mob.y));});
test("passive wandering is deterministic for the same saved state and time",()=>{const m=createMob("pig","p",0,10,0),a=stepMobAI(m,[],.2,5000,ground),b=stepMobAI(m,[],.2,5000,ground);assert.deepEqual(a.mob,b.mob);});

test("melee mobs cannot hit through a solid block",()=>{const wall=(x,y,z)=>x===1&&y>=10;const r=stepMobAI(createMob("zombie","z",0,10,0),[player("p",1.4)],.2,1000,wall);assert.deepEqual(r.attacks,[]);assert.equal(r.mob.state,"chase");});
test("skeleton arrows are not spawned through a solid block",()=>{const wall=(x,y,z)=>x===1&&y>=10;const r=stepMobAI(createMob("skeleton","s",0,10,0),[player("p",8)],.2,1000,wall);assert.deepEqual(r.attacks,[]);assert.deepEqual(r.projectiles,[]);assert.equal(r.mob.state,"chase");});
test("creeper fuse cancels when a block occludes its target",()=>{const wall=(x,y,z)=>x===1&&y>=10;const m={...createMob("creeper","c",0,10,0),fuse:.5};const r=stepMobAI(m,[player("p",2)],.2,1000,wall);assert.equal(r.mob.fuse,0);assert.equal(r.mob.state,"chase");assert.deepEqual(r.attacks,[]);});
test("creeper blast damages only players with a clear ray",()=>{const wall=(x,y,z)=>x===1&&y>=10;const m={...createMob("creeper","c",0,10,0),fuse:.1};const ps=[player("blocked",2),player("clear",0,10,1.5)];const r=stepMobAI(m,ps,.2,1000,wall);assert.equal(r.remove,true);assert.deepEqual(r.attacks.map(a=>a.targetId),["clear"]);});

test("passive mobs flee away from the hit direction for a short duration", () => {
  const m = { ...createMob("pig", "pig-flee", 0, 10, 0), state: "flee", fleeYaw: Math.PI / 2, fleeUntil: 5000 };
  const r = stepMobAI(m, [], 0.2, 1000, ground);
  assert.equal(r.mob.state, "flee");
  assert.ok(r.mob.x > m.x);
  assert.equal(r.mob.fleeUntil, 5000);
  assert.deepEqual(r.attacks, []);
});

test("passive flee expires and returns to idle or wandering", () => {
  const m = { ...createMob("pig", "pig-flee-expired", 0, 10, 0), state: "flee", fleeYaw: Math.PI / 2, fleeUntil: 5000 };
  const r = stepMobAI(m, [], 0.2, 5000, ground);
  assert.equal(r.mob.fleeUntil, 0);
  assert.notEqual(r.mob.state, "flee");
});


test("Ender Dragon circles in the air and launches a server projectile",()=>{
  const dragon={...createMob("ender_dragon","dragon-test",0,58,0),dragonPhase:"strafe",nextThinkAt:999999,attackAt:0};
  const result=stepMobAI(dragon,[player("target",8,10,0)],.2,2000,()=>false);
  assert.ok(result.mob.y>20,"dragon remains airborne instead of settling onto the ground");
  assert.equal(result.projectiles[0]?.type,"dragon_fireball");
  assert.equal(result.attacks.length,0);
  assert.ok(Math.hypot(result.projectiles[0].vx,result.projectiles[0].vy,result.projectiles[0].vz)>14);
});

test("Ender Dragon swoop emits melee damage only when it reaches the player",()=>{
  const dragon={...createMob("ender_dragon","dragon-swoop",0,12,0),dragonPhase:"swoop",nextThinkAt:999999,attackAt:0};
  const result=stepMobAI(dragon,[player("target",2,10,0)],.2,2000,()=>false);
  assert.ok(result.attacks.some(a=>a.targetId==="target"&&a.kind==="melee"));
  assert.equal(result.mob.dragonPhase,"circle");
});

test("neutral mobs ignore players until angered, then chase and bite only the attacker", () => {
  const wolf = createMob("wolf", "wolf-1", 0, 10, 0);
  const calm = stepMobAI(wolf, [player("p", 3)], .2, 1000, ground);
  assert.notEqual(calm.mob.state, "chase");
  assert.equal(calm.mob.targetId, undefined);
  const angry = { ...wolf, angryUntil: 20000, angryTargetId: "p" };
  const chase = stepMobAI(angry, [player("p", 6), player("other", 2)], .2, 1000, ground);
  assert.equal(chase.mob.targetId, "p");
  assert.equal(chase.mob.state, "chase");
  const bite = stepMobAI({ ...angry, x: 0 }, [player("p", 1)], .2, 1000, ground);
  assert.equal(bite.attacks[0]?.targetId, "p");
  const expired = stepMobAI({ ...angry, angryUntil: 500 }, [player("p", 3)], .2, 1000, ground);
  assert.equal(expired.mob.targetId, undefined);
});

test("chasing mobs move faster than wandering ones", () => {
  const chase = stepMobAI(createMob("zombie", "z", 0, 10, 0), [player("p", 12)], .2, 1000, ground);
  const wander = stepMobAI({ ...createMob("pig", "p", 0, 10, 0), state: "wander", wanderYaw: Math.PI / 2, nextThinkAt: 99999 }, [], .2, 1000, ground);
  assert.ok(chase.mob.x > wander.mob.x * 1.8);
});

test("wandering mobs turn away from a wall instead of pushing into it", () => {
  const wall = (x, y, z) => y < 10 || x >= 1;
  const pig = { ...createMob("pig", "wall-pig", .95, 10, 0), state: "wander", wanderYaw: Math.PI / 2, nextThinkAt: 99999 };
  const r = stepMobAI(pig, [], .2, 1000, wall);
  assert.notEqual(r.mob.wanderYaw, pig.wanderYaw);
  assert.ok(r.mob.nextThinkAt <= 1400);
});

test("mob AI runs at 20 ticks per second",()=>{
 assert.equal(MOB_TICK_INTERVAL_MS,50);
 assert.equal(MOB_TICK_SECONDS,.05);
});
test("mob and player AABBs only collide when horizontal and vertical bounds overlap",()=>{
 const pig=createMob("pig","pig-collision",0,10,0);
 assert.equal(mobCollisionOverlaps(pig,{type:"player",x:.7,y:10,z:0}),true);
 assert.equal(mobCollisionOverlaps(pig,{type:"player",x:1.1,y:10,z:0}),false);
 assert.equal(mobCollisionOverlaps(pig,{type:"player",x:0,y:12,z:0}),false);
});
test("Java Entity.push impulse sends an entity away from the other entity",()=>{
 const impulse=entityPushImpulse({x:0,z:0},{x:1,z:0});
 assert.ok(impulse.x<0&&Math.abs(impulse.z)<1e-9);
 assert.ok(Math.abs(impulse.x+.05)<1e-9);
 assert.deepEqual(entityPushImpulse({x:0,z:0},{x:0,z:0}),{x:0,z:0});
});
test("living mobs can be pushed but end crystals cannot",()=>{
 assert.equal(mobIsPushable("zombie"),true);
 assert.equal(mobIsPushable("ender_dragon"),true);
 assert.equal(mobIsPushable("end_crystal"),false);
});
test("stored push momentum moves a mob and decays with vanilla-like drag",()=>{
 const pig={...createMob("pig","push-pig",0,10,0),state:"idle",nextThinkAt:999999,pushVx:1,pushVz:0};
 const result=stepMobAI(pig,[],.05,1000,ground);
 assert.ok(result.mob.x>0&&result.mob.x<.06);
 assert.ok(result.mob.pushVx>0&&result.mob.pushVx<1);
 assert.equal(result.changed,true);
});
test("mob push momentum cannot move through a solid wall",()=>{
 const wall=(x,y,z)=>y<10||x>=1;
 const pig={...createMob("pig","push-wall",.98,10,0),state:"idle",nextThinkAt:999999,pushVx:3,pushVz:0};
 const result=stepMobAI(pig,[],.05,1000,wall);
 assert.equal(result.mob.x,.98);
 assert.equal(result.mob.pushVx,0);
});
