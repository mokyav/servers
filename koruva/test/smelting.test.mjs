import test from "node:test";import assert from "node:assert/strict";import{MINECRAFT_ITEM_TO_RUNTIME_ID as ID}from"../shared/minecraft-item-runtime.js";import{advanceFurnaceState,createFurnaceState,fuelBurnTicks,insertFurnaceItems,isSmeltableItem,normalizeFurnaceState,removeFurnaceItems,smeltingRecipe}from"../shared/smelting.js";const id=k=>ID[`minecraft:${k}`];
test("recipes and station classes",()=>{assert.equal(smeltingRecipe(id("raw_iron")).outputItemId,id("iron_ingot"));assert.equal(smeltingRecipe(id("beef"),"smoker").outputItemId,id("cooked_beef"));assert.equal(smeltingRecipe(id("iron_ore"),"smoker"),null);assert.equal(smeltingRecipe(id("raw_iron"),"blast_furnace").outputItemId,id("iron_ingot"));assert.equal(smeltingRecipe(id("potato"),"blast_furnace"),null);assert.equal(smeltingRecipe(id("sand")).outputItemId,id("glass"));assert.equal(isSmeltableItem(id("lapis_ore")),true);});
test("fuel and slot validation/capacity",()=>{assert.equal(fuelBurnTicks(id("coal")),1600);assert.equal(fuelBurnTicks(id("coal_block")),16000);assert.equal(fuelBurnTicks(id("stick")),100);let s=insertFurnaceItems(createFurnaceState(),"input",id("raw_iron"),4).state;assert.equal(insertFurnaceItems(s,"input",id("raw_gold"),1).ok,false);assert.equal(insertFurnaceItems(s,"fuel",id("raw_iron"),1).ok,false);const full=insertFurnaceItems(s,"input",id("raw_iron"),99);assert.equal(full.moved,60);assert.equal(full.state.inputCount,64);});
test("normal smelting consumes fuel and produces an output at 200 ticks",()=>{let s=insertFurnaceItems(createFurnaceState(),"input",id("raw_iron"),2).state;s=insertFurnaceItems(s,"fuel",id("coal"),1).state;const a=advanceFurnaceState(s,199);assert.equal(a.state.outputCount,0);assert.equal(a.state.cookTicks,199);const b=advanceFurnaceState(a.state,1);assert.equal(b.completed,1);assert.equal(b.state.outputItemId,id("iron_ingot"));assert.equal(b.state.inputCount,1);assert.equal(b.state.fuelCount,0);assert.equal(removeFurnaceItems(b.state,"output").itemId,id("iron_ingot"));});
test("blast furnace and smoker use specialized recipes at double speed",()=>{let s=insertFurnaceItems(createFurnaceState(),"input",id("raw_iron"),1).state;s=insertFurnaceItems(s,"fuel",id("coal"),1).state;assert.equal(advanceFurnaceState(s,99,"blast_furnace").state.outputCount,0);assert.equal(advanceFurnaceState(s,100,"blast_furnace").state.outputCount,1);let f=insertFurnaceItems(createFurnaceState(),"input",id("beef"),1).state;f=insertFurnaceItems(f,"fuel",id("coal"),1).state;assert.equal(advanceFurnaceState(f,100,"smoker").state.outputItemId,id("cooked_beef"));});
test("no-fuel, incompatible output and corrupt storage are bounded",()=>{let s=insertFurnaceItems(createFurnaceState(),"input",id("raw_iron"),1).state;assert.equal(advanceFurnaceState(s,500).state.cookTicks,0);const b=normalizeFurnaceState({inputItemId:id("raw_iron"),inputCount:1,fuelItemId:id("coal"),fuelCount:1,burnTicks:10,cookTicks:10,outputItemId:id("cooked_beef"),outputCount:64});assert.equal(advanceFurnaceState(b,50).completed,0);const invalid=normalizeFurnaceState({inputItemId:999999,inputCount:4,fuelItemId:999999,fuelCount:4,outputItemId:999999,outputCount:64,burnTicks:1e9,cookTicks:999});assert.equal(invalid.inputCount,0);assert.equal(invalid.burnTicks,20000);assert.equal(invalid.cookTicks,199);});

test("furnace recipes cover iron ores and common raw meats",()=>{
 for(const [input,output] of [["iron_ore","iron_ingot"],["raw_iron","iron_ingot"],["gold_ore","gold_ingot"],["raw_gold","gold_ingot"],["beef","cooked_beef"],["porkchop","cooked_porkchop"],["chicken","cooked_chicken"],["mutton","cooked_mutton"],["rabbit","cooked_rabbit"],["cod","cooked_cod"],["salmon","cooked_salmon"]]){
  assert.equal(smeltingRecipe(id(input)).outputItemId,id(output),input);
 }
});
test("input validity is station-specific and fuel includes common wood and charcoal",()=>{
 assert.equal(isSmeltableItem(id("beef"),"furnace"),true);
 assert.equal(isSmeltableItem(id("beef"),"smoker"),true);
 assert.equal(isSmeltableItem(id("beef"),"blast_furnace"),false);
 assert.equal(isSmeltableItem(id("raw_iron"),"blast_furnace"),true);
 assert.equal(insertFurnaceItems(createFurnaceState(),"input",id("beef"),1,"blast_furnace").ok,false);
 assert.equal(insertFurnaceItems(createFurnaceState(),"input",id("beef"),1,"furnace").ok,true);
 assert.equal(fuelBurnTicks(id("charcoal")),1600);
 assert.equal(fuelBurnTicks(id("oak_planks")),300);
 assert.equal(fuelBurnTicks(id("oak_log")),300);
 assert.equal(fuelBurnTicks(id("wooden_pickaxe")),200);
});
