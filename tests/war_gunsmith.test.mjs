import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {GameMode} from '@minecraft/server';
import {GUN_MOD_KEYS,WAR_MAGAZINE,gunMods,gunSnapshot} from '../addons/hakkai/BehaviorPack/scripts/war_firearms.js';
import {upgradeGunOnce,gunsmithMenu,GUNSMITH_PARTS} from '../addons/hakkai/BehaviorPack/scripts/war_gunsmith.js';
class Stack{constructor(typeId,amount=1,props={}){this.typeId=typeId;this.amount=amount;this.props={...props}}clone(){return new Stack(this.typeId,this.amount,this.props)}getDynamicProperty(k){return this.props[k]}getDynamicPropertyIds(){return Object.keys(this.props)}setDynamicProperty(k,v){this.props[k]=v}}
const snapshot=gunSnapshot;
function fixture(kind='rank'){
 const errors=[],notes=[],forms=[],id='hakkai:war_rifle';let fail=-1,permitted=true,choices=[0,0,0],onForm=()=>{},tier=4,cleared=true;
 const c={size:3,items:[new Stack(id,1,{[WAR_MAGAZINE]:5,unrelated:42}),new Stack(GUNSMITH_PARTS[kind],2),undefined],getItem(i){return this.items[i]?.clone()},setItem(i,v){this.items[i]=v?.clone();if(i===fail)throw Error('after write')}};
 const d={id:'world',isChunkLoaded:()=>true,getBlock:()=>({typeId:'hakkai:gun_workbench'})},block={location:{x:0,y:80,z:0},dimension:d},p={isValid:true,dimension:d,location:{x:1,y:80,z:1},getGameMode:()=>GameMode.Survival};
 const deps={space:()=>c,form:async(_p,title,body,rows)=>{forms.push({title,body,rows});onForm(forms.length);return choices.shift()},notice:(_p,n)=>notes.push(n),report:(...x)=>errors.push(x),unlocked:()=>cleared,tier:()=>tier};
 return {c,p,block,deps,forms,notes,errors,setFail:x=>fail=x,setPermitted:x=>permitted=x,allowed:()=>permitted,setChoices:x=>choices=x,onForm:f=>onForm=f,setTier:x=>tier=x,setCleared:x=>cleared=x};
}
test('four module types upgrade individual gun once while preserving magazine and other properties',()=>{
 for(const kind of Object.keys(GUNSMITH_PARTS)){const f=fixture(kind),old=snapshot(f.c.getItem(0));assert.equal(upgradeGunOnce({container:f.c,slot:0,kind,expected:old,allowed:f.allowed}), 'ok');assert.equal(f.c.items[1].amount,1);assert.equal(f.c.items[0].getDynamicProperty(GUN_MOD_KEYS[kind]),1);assert.equal(f.c.items[0].getDynamicProperty(WAR_MAGAZINE),5);assert.equal(f.c.items[0].getDynamicProperty('unrelated'),42);}
});
test('rank limit, duplicate attachment, insufficient parts and stale snapshot never spend materials',()=>{
 for(const [kind,value,expected] of [['rank',5,'max'],['optic',1,'max']]){const f=fixture(kind);f.c.items[0].setDynamicProperty(GUN_MOD_KEYS[kind],value);assert.equal(upgradeGunOnce({container:f.c,slot:0,kind,expected:snapshot(f.c.getItem(0)),allowed:f.allowed}),expected);assert.equal(f.c.items[1].amount,2);}
 const f=fixture();f.c.items[1]=undefined;assert.equal(upgradeGunOnce({container:f.c,slot:0,kind:'rank',expected:snapshot(f.c.getItem(0)),allowed:f.allowed}),'missing');f.c.items[1]=new Stack(GUNSMITH_PARTS.rank,2);const old=snapshot(f.c.getItem(0));f.c.items[0].setDynamicProperty(WAR_MAGAZINE,4);assert.equal(upgradeGunOnce({container:f.c,slot:0,kind:'rank',expected:old,allowed:f.allowed}),'changed');assert.equal(f.c.items[1].amount,2);
});
test('ambiguous engine exceptions never restore part or give a free upgrade',()=>{
 for(const slot of [0,1]){const f=fixture(),old=snapshot(f.c.getItem(0));f.setFail(slot);assert.equal(upgradeGunOnce({container:f.c,slot:0,kind:'rank',expected:old,allowed:f.allowed,report:f.deps.report}),'error');assert.equal(f.c.items[1].amount,1);assert.equal(f.c.items[0].getDynamicProperty(GUN_MOD_KEYS.rank)??0,slot===0?1:0);assert.equal(f.errors.length,1);}
});
test('material debit never overwrites an item replaced during the write',()=>{
 const f=fixture(),old=snapshot(f.c.getItem(0)),original=f.c.setItem;f.c.setItem=function(i,v){original.call(this,i,v);if(i===1)this.items[0]=new Stack('minecraft:stick')};assert.equal(upgradeGunOnce({container:f.c,slot:0,kind:'rank',expected:old,allowed:f.allowed}),'changed');assert.equal(f.c.items[0].typeId,'minecraft:stick');assert.equal(f.c.items[1].amount,1);
});
test('actual menu gates and confirms upgrade, revalidating after every selection',async()=>{
 let f=fixture();await gunsmithMenu(f.p,f.block,f.deps);assert.equal(f.forms.length,3);assert.equal(f.c.items[0].getDynamicProperty(GUN_MOD_KEYS.rank),1);assert.match(f.notes.at(-1),/改造しました/);
 f=fixture();f.setTier(3);await gunsmithMenu(f.p,f.block,f.deps);assert.equal(f.forms.length,0);assert.equal(f.c.items[1].amount,2);
 f=fixture();f.setCleared(false);await gunsmithMenu(f.p,f.block,f.deps);assert.equal(f.forms.length,0);
 f=fixture();f.onForm(n=>{if(n===2)f.c.items[0]=new Stack('minecraft:stick')});await gunsmithMenu(f.p,f.block,f.deps);assert.equal(f.c.items[1].amount,2);assert.match(f.notes.at(-1),/変化/);
 f=fixture();f.onForm(n=>{if(n===3)f.p.location.x=100});await gunsmithMenu(f.p,f.block,f.deps);assert.equal(f.c.items[1].amount,2);
});
test('workbench block, component, model, crafting recipe and module assets are connected',()=>{
 const bp='addons/hakkai/BehaviorPack/',rp='addons/hakkai/ResourcePack/',block=JSON.parse(fs.readFileSync(bp+'blocks/gun_workbench.json'))['minecraft:block'];assert.ok(block.components['hakkai:gun_workbench']);assert.equal(block.components['minecraft:geometry'],'geometry.hakkai.gun_workbench');assert.equal(JSON.parse(fs.readFileSync(bp+'recipes/gun_workbench.json'))['minecraft:recipe_shapeless'].result.item,'hakkai:gun_workbench');assert.ok(fs.readFileSync(bp+'scripts/main.js','utf8').includes("ns+'gun_workbench',{onPlayerInteract"));assert.ok(fs.existsSync(rp+'models/blocks/gun_workbench.geo.json'));for(const id of Object.values(GUNSMITH_PARTS))assert.ok(fs.existsSync(bp+'items/'+id.slice(7)+'.json'));
});

test('upgrade rejects changes to other observable custom data before or during the debit',()=>{
 for(const when of ['before','during']){const f=fixture(),old=snapshot(f.c.getItem(0));if(when==='before')f.c.items[0].setDynamicProperty('unrelated',44);else{const base=f.c.setItem;f.c.setItem=function(i,v){base.call(this,i,v);if(i===1)this.items[0].setDynamicProperty('unrelated',44);};}assert.equal(upgradeGunOnce({container:f.c,slot:0,kind:'rank',expected:old,allowed:f.allowed}),'changed');assert.equal(f.c.items[0].getDynamicProperty('unrelated'),44);assert.equal(f.c.items[0].getDynamicProperty(GUN_MOD_KEYS.rank)??0,0);assert.equal(f.c.items[1].amount,when==='before'?2:1);}
});

test('inventory list selection rejects a gun replaced while the first menu was open',async()=>{
 const f=fixture();f.onForm(n=>{if(n===1)f.c.items[0]=new Stack('hakkai:war_rifle',1,{[WAR_MAGAZINE]:5,unrelated:99});});await gunsmithMenu(f.p,f.block,f.deps);assert.equal(f.forms.length,1);assert.match(f.notes.at(-1),/変わりました/);assert.equal(f.c.items[1].amount,2);assert.equal(f.c.items[0].getDynamicProperty('unrelated'),99);
});

test('new mechanisms are selected and installed in the actual menu with duplicate and stale checks',async()=>{
 for(const [kind,index] of [['cycle',4],['efficiency',5]]){const f=fixture(kind);f.setChoices([0,index,0]);await gunsmithMenu(f.p,f.block,f.deps);assert.equal(f.forms.length,3);assert.equal(f.c.items[0].getDynamicProperty(GUN_MOD_KEYS[kind]),1);assert.equal(f.c.items[0].getDynamicProperty(WAR_MAGAZINE),5);assert.equal(f.c.items[1].amount,1);assert.match(f.forms[1].body,/反動増加25%/);assert.match(f.forms[1].body,/スタミナ消費-1/);assert.equal(upgradeGunOnce({container:f.c,slot:0,kind,expected:snapshot(f.c.getItem(0)),allowed:f.allowed}),'max');assert.equal(f.c.items[1].amount,1);
  const stale=fixture(kind);stale.setChoices([0,index,0]);stale.onForm(n=>{if(n===2)stale.c.items[0].setDynamicProperty('unrelated',99)});await gunsmithMenu(stale.p,stale.block,stale.deps);assert.equal(stale.c.items[1].amount,2);assert.equal(stale.c.items[0].getDynamicProperty(GUN_MOD_KEYS[kind]),undefined);
 }
});
test('new module items and icons are linked to tier-four machine recipes and localized',async()=>{
 const {LINE_RECIPES}=await import('../addons/hakkai/BehaviorPack/scripts/factory_line_recipes.js'),bp='addons/hakkai/BehaviorPack/',rp='addons/hakkai/ResourcePack/',atlas=JSON.parse(fs.readFileSync(rp+'textures/item_texture.json')).texture_data;
 for(const key of ['cycle','efficiency']){const id=GUNSMITH_PARTS[key],name=id.slice(7),item=JSON.parse(fs.readFileSync(bp+'items/'+name+'.json'))['minecraft:item'];assert.equal(item.description.identifier,id);assert.equal(item.components['minecraft:max_stack_size'],64);assert.equal(item.components['hakkai:use'],undefined);assert.equal(LINE_RECIPES.assembler.find(x=>x.output===id).industryTier,4);assert.ok(fs.existsSync(rp+atlas['hakkai_'+name].textures+'.png'));for(const lang of ['ja_JP','en_US'])assert.match(fs.readFileSync(rp+'texts/'+lang+'.lang','utf8'),new RegExp(`item.hakkai:${name}.name=`));}
});

test('workbench previews actual modified stats, including pellet count and aimed range',async()=>{
 const {WAR_GUNS}=await import('../addons/hakkai/BehaviorPack/scripts/war_firearms.js'),{gunStats}=await import('../addons/hakkai/BehaviorPack/scripts/war_gunsmith.js');const gun=WAR_GUNS['hakkai:war_shotgun'];assert.match(gunStats(gun,{rank:0}),/基本威力 11×4｜射程 10｜間隔 24tick｜スタミナ 5｜弾倉 6/);assert.match(gunStats(gun,{rank:2,optic:1,cycle:1,efficiency:1,magazine:1}),/基本威力 16.5×4｜射程 10（しゃがみ 11.5）｜間隔 18tick｜スタミナ 4｜弾倉 9/);
 const f=fixture('cycle');f.c.items[0].setDynamicProperty(GUN_MOD_KEYS.cycle,1);f.c.items[0].setDynamicProperty(GUN_MOD_KEYS.efficiency,1);f.setChoices([0,0,1]);await gunsmithMenu(f.p,f.block,f.deps);assert.match(f.forms[0].rows[0][0],/高速1 省力1/);assert.match(f.forms[1].body,/間隔 4tick｜スタミナ 1/);assert.equal(f.c.items[1].amount,2);
});
