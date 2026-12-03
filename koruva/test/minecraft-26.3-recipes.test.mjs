import test from "node:test";
import assert from "node:assert/strict";
import { createCraftRecipes, craftFromGrid, craftGridForRecipe } from "../shared/gameplay.js";
import { MINECRAFT_BLOCK_TO_RUNTIME_ID } from "../shared/minecraft-block-runtime.js";
import { MINECRAFT_ITEM_RUNTIME_ID_END, MINECRAFT_ITEM_TO_RUNTIME_ID } from "../shared/minecraft-item-runtime.js";
import { MINECRAFT_26_3_CRAFTING_SHAPED_SOURCE } from "../shared/minecraft-26.3-crafting-shaped-source.js";
import { MINECRAFT_26_3_CRAFTING_RECIPES } from "../shared/minecraft-26.3-recipe-catalog.js";
const recipes=createCraftRecipes({}); const imported=recipes.filter(r=>r.id.startsWith("minecraft:")&&r.shapeless!==true); const byId=new Map(recipes.map(r=>[r.id,r]));
test("imports supported Java 26.3 shaped item recipes",()=>{
 assert.ok(imported.length>=400); assert.equal(imported.length,MINECRAFT_26_3_CRAFTING_RECIPES.filter(r=>r.shapeless!==true).length + Object.keys(MINECRAFT_ITEM_TO_RUNTIME_ID).filter(key=>key.endsWith("_planks")).length); assert.equal(byId.size,recipes.length);
 for(const r of imported){assert.ok(r.ingredients.length>0,r.id);assert.ok(Number.isInteger(r.output.itemId)&&r.output.itemId>0&&r.output.itemId<=MINECRAFT_ITEM_RUNTIME_ID_END,r.id);assert.ok(r.ingredients.every(x=>Number.isInteger(x.itemId)&&x.itemId>0&&x.itemId<=MINECRAFT_ITEM_RUNTIME_ID_END&&x.count>0),r.id);assert.equal(craftGridForRecipe(r).length,9,r.id);}
});
test("includes all 64 wool/concrete stair and slab recipes",()=>{
 const colors=["white","orange","magenta","light_blue","yellow","lime","pink","gray","light_gray","cyan","purple","blue","brown","green","red","black"];let count=0;
 for(const c of colors)for(const m of ["wool","concrete"])for(const shape of ["stairs","slab"]){const id=`minecraft:${c}_${m}_${shape}`;const r=byId.get(id);assert.ok(r,id);assert.equal(r.output.itemId,MINECRAFT_BLOCK_TO_RUNTIME_ID[id]);assert.equal(r.output.count,shape==="stairs"?4:6);assert.deepEqual(r.pattern,shape==="stairs"?["#  ","## ","###"]:["###"]);assert.deepEqual(r.ingredients,[{itemId:MINECRAFT_BLOCK_TO_RUNTIME_ID[`minecraft:${c}_${m}`],count:shape==="stairs"?6:3}]);count++;}
 assert.equal(count,64);
});
test("wool stair crafting consumes six wool blocks and grants four stairs",()=>{
 const r=byId.get("minecraft:white_wool_stairs");const input=MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:white_wool"];const output=MINECRAFT_BLOCK_TO_RUNTIME_ID["minecraft:white_wool_stairs"];const counts=Array(MINECRAFT_ITEM_RUNTIME_ID_END+1).fill(0);counts[input]=6;
 const made=craftFromGrid(counts,r.id,craftGridForRecipe(r),recipes);assert.equal(made.ok,true);assert.equal(made.counts[input],0);assert.equal(made.counts[output],4);
});
test("poplar slab and straw bed recipes are included from the attached data",()=>{assert.ok(byId.has("minecraft:poplar_slab"));assert.ok(byId.has("minecraft:straw_bed"));});

test("stick recipe accepts all tagged wood plank alternatives and consumes the actual input",()=>{
 const r=byId.get("minecraft:stick");assert.ok(r);
 const alternatives=r.keyedChoices["#"];assert.ok(alternatives.length>=10);
 for(const plankId of alternatives){
  const counts=Array(MINECRAFT_ITEM_RUNTIME_ID_END+1).fill(0);counts[plankId]=2;
  const grid=craftGridForRecipe(r,{counts});
  const made=craftFromGrid(counts,r.id,grid,recipes);
  assert.equal(made.ok,true,"wood plank item "+plankId);
  assert.equal(made.counts[plankId],0,"wood plank item "+plankId);
  assert.equal(made.counts[r.output.itemId],4,"wood plank item "+plankId);
 }
});
test("wooden tool recipes accept wood alternatives; other material pickaxes craft too",()=>{
 const woodenIds=["minecraft:wooden_pickaxe","minecraft:wooden_axe","minecraft:wooden_shovel","minecraft:wooden_hoe","minecraft:wooden_sword"];
 for(const id of woodenIds){
  const r=byId.get(id);assert.ok(r,id);
  const alternatives=r.keyedChoices.X;assert.ok(alternatives.length>=10,id);
  for(const plankId of alternatives){
   const counts=Array(MINECRAFT_ITEM_RUNTIME_ID_END+1).fill(0);
   const stickId = r.keyedChoices["#"][0];
   assert.equal(MINECRAFT_ITEM_TO_RUNTIME_ID["minecraft:stick"], stickId, "recipe stick ingredient uses the registered stick runtime ID");
   counts[plankId]=r.pattern.join("").split("X").length-1;
   counts[stickId]=r.pattern.join("").split("#").length-1;
   const grid=craftGridForRecipe(r,{counts});
   assert.equal(grid.length,9,id);
   const made=craftFromGrid(counts,r.id,grid,recipes);
   assert.equal(made.ok,true,id+" with wood item "+plankId);
   assert.equal(made.counts[plankId],0,id+" with wood item "+plankId);
  }
 }
 for(const material of ["stone","copper","iron","golden","diamond"]){
  const r=byId.get("minecraft:"+material+"_pickaxe");assert.ok(r,material);
  const materialId=r.keyedChoices.X[0];
  const counts=Array(MINECRAFT_ITEM_RUNTIME_ID_END+1).fill(0);
  counts[materialId]=3;counts[MINECRAFT_ITEM_TO_RUNTIME_ID["minecraft:stick"]]=2;
  const made=craftFromGrid(counts,r.id,craftGridForRecipe(r,{counts}),recipes);
  assert.equal(made.ok,true,material);
  assert.equal(made.counts[materialId],0,material);
 }
});
