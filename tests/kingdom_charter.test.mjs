import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {GameMode} from '@minecraft/server';
import {KINGDOM_KEY,kingdomName,kingdomOverview,kingdomMenu} from '../addons/hakkai/BehaviorPack/scripts/kingdom_charter.js';
import {withEditionDefaults} from './edition_ctx.mjs';
function fixture(){
 const properties=new Map(),outputs=[],notes=[],errors=[],writes=[],loc={x:0,y:80,z:0},d={id:'minecraft:overworld',getEntities:()=>[]};let can=true,choices=[0,0],name='風見の国',onForm=()=>{},onName=()=>{},fail=false,atlas;
 const world={getDynamicProperty:k=>properties.get(k),setDynamicProperty(k,v){writes.push([k,v]);if(fail)throw Error('save failed');if(v===undefined)properties.delete(k);else properties.set(k,v)}};
 const p={id:'founder',typeId:'minecraft:player',isValid:true,getGameMode:()=>GameMode.Survival},town={l:loc,d,key:'town'};
 const deps={world,form:async(_p,title,body,rows)=>{outputs.push({title,body,rows});onForm(outputs.length);return choices.shift()},nameInput:async()=>{onName();return name},near:()=>can,townRecord:()=>({goods:17,level:2}),townScore:()=>7,war:{load:()=>atlas},notice:(_p,s)=>notes.push(s),report:(...a)=>errors.push(a)};
 return {world,properties,p,town,deps,outputs,notes,errors,writes,setChoices:x=>choices=x,setName:x=>name=x,setNear:x=>can=x,onForm:f=>onForm=f,onName:f=>onName=f,setFail:x=>fail=x,setAtlas:x=>atlas=x};
}
test('name validation is bounded, normalizes text and rejects formatting or directional controls',()=>{
 assert.equal(kingdomName(' 風見の国 '),'風見の国');assert.equal(kingdomName('ＡＢＣ'),'ABC');for(const bad of ['', ' '.repeat(3),'x'.repeat(17),'§c偽物','line\nbreak','x\u202ey',undefined])assert.equal(kingdomName(bad),undefined);assert.equal(kingdomName('界'.repeat(16)),'界'.repeat(16));
});
test('founding requires two confirmations and stores only one name and bell without touching village or war',async()=>{
 const f=fixture();f.properties.set('hakkai:town','existing town');f.properties.set('hakkai:nine_world_war_v1','existing war');await kingdomMenu(f.p,f.town,f.deps);assert.equal(f.outputs.length,2);const c=JSON.parse(f.properties.get(KINGDOM_KEY));assert.deepEqual(c,{v:1,name:'風見の国',owner:'founder',dimension:'minecraft:overworld',bell:{x:0,y:80,z:0}});assert.deepEqual(f.writes.map(x=>x[0]),[KINGDOM_KEY]);assert.equal(f.properties.get('hakkai:town'),'existing town');assert.equal(f.properties.get('hakkai:nine_world_war_v1'),'existing war');assert.match(f.outputs[0].body,/保護/);assert.match(f.outputs[1].body,/土地の保護/);
});
test('closed or invalid name, moving away, gamemode or simultaneous creation never claims a nation',async()=>{
 for(const mode of ['cancel','bad','move','replace','spectator','decline']){const f=fixture();if(mode==='cancel')f.setName(undefined);if(mode==='bad')f.setName('§c偽国');if(mode==='move')f.onName(()=>f.setNear(false));if(mode==='replace')f.onName(()=>f.properties.set(KINGDOM_KEY,'other'));if(mode==='spectator')f.onName(()=>{f.p.getGameMode=()=>GameMode.Spectator});if(mode==='decline')f.setChoices([0,1]);await kingdomMenu(f.p,f.town,f.deps);assert.equal(f.writes.length,0,mode);if(mode==='replace')assert.equal(f.properties.get(KINGDOM_KEY),'other');else assert.equal(f.properties.get(KINGDOM_KEY),undefined,mode);}
});
test('a stale final confirmation cannot overwrite a concurrent charter',async()=>{
 const f=fixture();f.onForm(n=>{if(n===2)f.properties.set(KINGDOM_KEY,'changed')});await kingdomMenu(f.p,f.town,f.deps);assert.equal(f.properties.get(KINGDOM_KEY),'changed');assert.equal(f.writes.length,0);assert.match(f.notes[0],/変わり/);
});
test('live overview distinguishes local loaded villagers from alliance core and ignores a different bell',()=>{
 const f=fixture();const c={dimension:'minecraft:overworld',bell:{x:0,y:80,z:0}};f.town.d.getEntities=()=>[{isValid:true,typeId:'minecraft:villager_v2',dimension:f.town.d,location:{x:1,y:80,z:0}},{isValid:true,typeId:'minecraft:villager_v2',dimension:f.town.d,location:{x:33,y:80,z:0}},{isValid:false,typeId:'minecraft:villager_v2',dimension:f.town.d,location:{x:0,y:80,z:0}}];f.setAtlas({originDimension:'minecraft:overworld',originBell:{x:0,y:80,z:0},enabled:true,worlds:[{factions:['alliance','raiders'],owners:[0,1,0]},{factions:['raiders','alliance'],owners:[1,0]}]});const s=kingdomOverview(c,f.town,f.deps);assert.match(s,/発展 2\/4｜備蓄 17\/200｜守り 7\/12/);assert.match(s,/読込済み村人 1体/);assert.match(s,/同盟の中心戦域 3\/5区画（探索地を除く）/);
 f.setAtlas({originDimension:'minecraft:overworld',originBell:{x:1,y:80,z:0}});assert.match(kingdomOverview(c,f.town,f.deps),/別の鐘/);f.town.d.getEntities=()=>{throw Error('unavailable')};assert.match(kingdomOverview(c,f.town,f.deps),/村人 不明/);
});
test('only the founder may dissolve and dissolution leaves war and village data untouched',async()=>{
 const f=fixture();await kingdomMenu(f.p,f.town,f.deps);const charter=f.properties.get(KINGDOM_KEY);f.properties.set('hakkai:town','saved town');f.properties.set('hakkai:nine_world_war_v1','saved war');f.p.id='visitor';f.setChoices([8]);await kingdomMenu(f.p,f.town,f.deps);assert.equal(f.properties.get(KINGDOM_KEY),charter);assert.deepEqual(f.outputs.at(-1).rows,[['国の経営（住民・資源・建設・領土）'],['物資を寄付して備蓄を増やす'],['集落の発展計画'],['建物の自動再建'],['九世界の戦況と戦争'],['疫禍の定期襲撃'],['生き物博物館'],['珍本の旅商人'],['閉じる']]);f.p.id='founder';f.setChoices([8,0]);await kingdomMenu(f.p,f.town,f.deps);assert.equal(f.properties.has(KINGDOM_KEY),false);assert.equal(f.properties.get('hakkai:town'),'saved town');assert.equal(f.properties.get('hakkai:nine_world_war_v1'),'saved war');
});
test('dissolution rechecks location and raw record after each form',async()=>{
 for(const mode of ['move','change']){const f=fixture();await kingdomMenu(f.p,f.town,f.deps);const original=f.properties.get(KINGDOM_KEY);f.setChoices([8,0]);f.onForm(n=>{if(n!==4)return;if(mode==='move')f.setNear(false);else f.properties.set(KINGDOM_KEY,'new record')});await kingdomMenu(f.p,f.town,f.deps);assert.equal(f.properties.get(KINGDOM_KEY),mode==='move'?original:'new record');assert.equal(f.writes.length,1);}
});
test('corrupt or unavailable charter fails closed and a different bell cannot manage it',async()=>{
 const f=fixture();f.properties.set(KINGDOM_KEY,'broken');await kingdomMenu(f.p,f.town,f.deps);assert.equal(f.writes.length,0);assert.equal(f.errors.length,1);assert.match(f.notes[0],/読み書き/);
 const g=fixture();await kingdomMenu(g.p,g.town,g.deps);g.town.l.x=42;g.setChoices([1]);await kingdomMenu(g.p,g.town,g.deps);assert.equal(g.writes.length,1);assert.match(g.outputs.at(-1).body,/国の本拠/);assert.match(g.outputs.at(-1).body,/まだ国に加わっていません/);assert.deepEqual(g.outputs.at(-1).rows,[['国の経営（住民・資源・建設・領土）'],['閉じる']]);
 let opened;g.deps.openManage=(_p,t,c)=>{opened=[t.l.x,c.name];};g.deps.isMember=()=>true;g.setChoices([0]);await kingdomMenu(g.p,g.town,g.deps);assert.deepEqual(opened,[42,'風見の国']);assert.match(g.outputs.at(-1).body,/加盟村です/);
});
test('real village menu routes nation and war correctly for every optional village row',async()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),start=src.indexOf('async function townMenu('),end=src.indexOf('function freshWarTown(',start);assert.ok(start>0&&end>start);assert.match(src,/import \{ kingdomMenu \}/);
 for(const [dim,factory] of [['minecraft:overworld',false],['minecraft:overworld',true],['hakkai:realm_0',false],['hakkai:realm_0',true]]){
  let chosen=0,called='',rows=[];const d={id:dim,getBlock:()=>({typeId:'minecraft:bell'})},t={d,l:{x:0,y:80,z:0},factoryVillage:factory},p={isValid:true,dimension:d,location:t.l};const ctx={ns:'hakkai:',townNear:()=>t,townScore:()=>0,townRecord:()=>({goods:0,work:0}),seasonDay:()=>0,seasons:[],era:()=>'',townFestival:()=>false,world:{getAbsoluteTime:()=>0},dist:()=>0,refreshTown:()=>true,form:async(_p,_t,_b,r)=>{rows=r;return chosen},townWarMenu:()=>{called='war'},kingdomMenu:()=>{called='kingdom'},kingdomManageOpen:()=>{},kingdomIsMember:()=>false,kingdomNameInput:()=>{},townDevelopment:()=>{},rebuildMenu:()=>{},nineWorldWarMenu:()=>{},villageLifeMenu:()=>{},townTrade:()=>{},space:()=>{},nineWorldWar:{},notice:()=>{},report:()=>{}};vm.createContext(withEditionDefaults(ctx));vm.runInContext(src.slice(start,end),ctx);
  chosen=7+(factory?1:0)+(dim.startsWith('hakkai:realm_')?1:0);await ctx.townMenu(p,t);assert.equal(called,'kingdom');assert.match(rows[chosen][0],/国の台帳/);called='';chosen--;await ctx.townMenu(p,t);assert.equal(called,'war');assert.match(rows[chosen][0],/戦争と復興/);
 }
});

test('village guide explains how to found the shared charter without overstating protection or population',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='国の台帳');assert.ok(page);assert.match(page[1],/ワールドで1つ/);assert.match(page[1],/未読込/);assert.match(page[1],/土地保護/);assert.match(page[1],/戦争は始まりません/);assert.ok(page[1].length<500);
});

test('charter directly opens the existing development, rebuilding, war and realm-village menus',async()=>{
 for(const realm of [false,true])for(const i of (realm?[0,1,2,3,4,6]:[0,1,2,3,4])){
  const f=fixture();if(realm)f.town.d.id='hakkai:realm_0';await kingdomMenu(f.p,f.town,f.deps);let called='';for(const [k,n] of [['openDevelopment','develop'],['openRebuild','rebuild'],['openWar','war'],['openPandemic','pandemic'],['openMuseum','museum'],['openLife','life']])f.deps[k]=(p,t)=>{assert.equal(p,f.p);assert.equal(t,f.town);called=n};f.p.id='visitor';f.setChoices([i+2]);await kingdomMenu(f.p,f.town,f.deps);assert.equal(called,['develop','rebuild','war','pandemic','museum',undefined,'life'][i]);
 }
});
test('country links do not open another screen if the charter or location changes while open',async()=>{
 for(const change of ['charter','near']){const f=fixture();await kingdomMenu(f.p,f.town,f.deps);f.setChoices([2]);let called=false;f.deps.openDevelopment=()=>called=true;f.onForm(n=>{if(n===3){if(change==='near')f.setNear(false);else f.properties.set(KINGDOM_KEY,'changed')}});await kingdomMenu(f.p,f.town,f.deps);assert.equal(called,false,change);}
});
test('national charter opens the merchant visit manager only while home and charter are unchanged',async()=>{
 for(const changed of [false,true]){const f=fixture();await kingdomMenu(f.p,f.town,f.deps);f.setChoices([7]);let called=0;f.deps.openMerchant=(p,t)=>{assert.equal(p,f.p);assert.equal(t,f.town);called++};if(changed)f.onForm(n=>{if(n===3)f.properties.set(KINGDOM_KEY,'changed')});await kingdomMenu(f.p,f.town,f.deps);assert.equal(called,changed?0:1);}
});
