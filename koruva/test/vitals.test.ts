import { strict as assert } from "node:assert";
import { addEffect, addExhaustion, applyDamage, applyFood, canAdventureEdit, canSprint, createVitals, tickVitals , normalizeVitals} from "../shared/vitals";
const v=createVitals("survival");assert.equal(v.health,20);assert.equal(v.foodLevel,20);assert.equal(v.foodSaturationLevel,5);
addExhaustion(v,4);tickVitals(v);assert.equal(v.foodSaturationLevel,4);assert.equal(v.foodLevel,20);
v.foodSaturationLevel=0;addExhaustion(v,4);tickVitals(v);assert.equal(v.foodLevel,19);
assert.equal(canSprint(v),true);v.foodLevel=6;assert.equal(canSprint(v),false);v.foodLevel=19;
assert.equal(applyFood(v,"bread",()=>1),true);assert.equal(v.foodLevel,20);
const before=v.health;addEffect(v,"poison",25,0);for(let i=0;i<25;i++)tickVitals(v);assert.ok(v.health<before);
addEffect(v,"speed",100,0);addEffect(v,"speed",40,2);assert.equal(v.activeEffects.find(e=>e.effectId==="speed")?.amplifier,2);
addEffect(v,"speed",200,0);const speed=v.activeEffects.find(e=>e.effectId==="speed");assert.ok(speed?.hiddenEffect);assert.notEqual(speed?.hiddenEffect,speed);
addEffect(v,"resistance",100,0);const hp=v.health;applyDamage(v,5,"generic");assert.ok(v.health>=hp-4);
const shield=createVitals("survival");addEffect(shield,"absorption",100,0);applyDamage(shield,3,"generic");assert.equal(shield.health,20);assert.equal(shield.absorptionAmount,1);
const fire=createVitals("survival");addEffect(fire,"fire_resistance",100,0);assert.equal(applyDamage(fire,4,"lava"),0);
assert.equal(canAdventureEdit(0,1),false);assert.equal(canAdventureEdit(1,0),false);
const heldFood=createVitals("survival");heldFood.foodCounts.apple=0;heldFood.foodLevel=15;
assert.equal(applyFood(heldFood,"apple",()=>1,false),true);
assert.equal(heldFood.foodLevel,19);assert.equal(heldFood.foodCounts.apple,0);
const noFood=createVitals("survival");noFood.foodCounts.apple=0;noFood.foodLevel=15;
assert.equal(applyFood(noFood,"apple",()=>1),false);

const a=createVitals("adventure");a.foodLevel=16;assert.equal(applyFood(a,"apple",()=>1),true);assert.equal(a.foodLevel,20);
const puffer=createVitals("survival");puffer.foodCounts.pufferfish=1;assert.equal(applyFood(puffer,"pufferfish",()=>0),true);assert.ok(puffer.activeEffects.some(e=>e.effectId==="hunger"));
const easy=createVitals("survival");easy.foodLevel=0;easy.foodSaturationLevel=0;easy.health=10;for(let i=0;i<80;i++)tickVitals(easy,"easy");assert.equal(easy.health,10);
const normal=createVitals("survival");normal.foodLevel=0;normal.foodSaturationLevel=0;normal.health=1;for(let i=0;i<80;i++)tickVitals(normal,"normal");assert.equal(normal.health,1);
const hard=createVitals("survival");hard.foodLevel=0;hard.foodSaturationLevel=0;hard.health=1;for(let i=0;i<80;i++)tickVitals(hard,"hard");assert.equal(hard.dead,true);
const respawn=createVitals("survival");addEffect(respawn,"speed",200,0);respawn.airSupply=0;respawn.foodExhaustionLevel=3;respawn.naturalRegenTimer=7;respawn.starvationTimer=9;applyDamage(respawn,20,"generic");assert.equal(respawn.dead,true);for(let i=0;i<60;i++)tickVitals(respawn);assert.equal(respawn.health,20);assert.equal(respawn.foodLevel,20);assert.equal(respawn.foodSaturationLevel,5);assert.equal(respawn.foodExhaustionLevel,0);assert.equal(respawn.airSupply,300);assert.equal(respawn.activeEffects.length,0);assert.equal(respawn.naturalRegenTimer,0);assert.equal(respawn.starvationTimer,0);

const clippedRegen=createVitals("survival");clippedRegen.health=19.8;clippedRegen.foodSaturationLevel=6;for(let i=0;i<10;i++)tickVitals(clippedRegen);assert.equal(clippedRegen.health,20);assert.equal(clippedRegen.foodExhaustionLevel,6,"Java 26.3 spends min(saturation, 6) even when healing to max health");
const slowRegen=createVitals("survival");slowRegen.health=18;slowRegen.foodLevel=18;slowRegen.foodSaturationLevel=0;for(let i=0;i<79;i++)tickVitals(slowRegen);assert.equal(slowRegen.health,18);tickVitals(slowRegen);assert.equal(slowRegen.health,19,"18 food regenerates one health every 80 ticks");
const noRegen=createVitals("survival");noRegen.health=18;noRegen.foodLevel=17;for(let i=0;i<100;i++)tickVitals(noRegen);assert.equal(noRegen.health,18,"natural regeneration requires at least 18 food");

const stacked=createVitals("survival");addEffect(stacked,"speed",240,0);addEffect(stacked,"speed",80,2);
const restored=normalizeVitals(JSON.parse(JSON.stringify(stacked)),"survival");
assert.equal(restored.activeEffects.find(e=>e.effectId==="speed")?.hiddenEffect?.amplifier,0);
restored.eatingFoodId="bread";restored.eatingTicksRemaining=12;
const restoredMeal=normalizeVitals(JSON.parse(JSON.stringify(restored)),"survival");
assert.equal(restoredMeal.eatingFoodId,"bread");assert.equal(restoredMeal.eatingTicksRemaining,12);
const breathing=createVitals("survival");addEffect(breathing,"water_breathing",100,0);assert.equal(applyDamage(breathing,5,"drowning"),0);
const falling=createVitals("survival");addEffect(falling,"slow_falling",100,0);assert.equal(applyDamage(falling,5,"fall"),0);
assert.equal(addEffect(createVitals("survival"),"toString" as any,20,0),false);

console.log("vitals tests passed");

const air = createVitals("survival");
assert.equal(air.airSupply, 300);
const normalizedAir = normalizeVitals({ ...air, airSupply: 90 }, "survival");
assert.equal(normalizedAir.airSupply, 90);
assert.equal(normalizeVitals({ airSupply: 500 }, "survival").airSupply, 300);
