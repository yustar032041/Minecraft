import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {kingdomManage} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_manage.js';
import {readKingdomState,addMember,makeCensus,recordCensus} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_state.js';
import {createKingdomWorks} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_works.js';

const charter={v:1,name:'風見の国',owner:'founder',dimension:'minecraft:overworld',bell:{x:0,y:65,z:0}};
function fixture({player='founder',at={x:10,y:65,z:0}}={}){
 let state=readKingdomState({getDynamicProperty:()=>undefined},charter);
 const d={id:'minecraft:overworld',isChunkLoaded:()=>true,getBlock:p=>({typeId:p.y<=64?'minecraft:grass_block':'minecraft:air'}),getEntities:()=>[]};
 const t={key:state.members[0].key,d,l:{x:0,y:65,z:0}},ledgers=new Map([[t.key,{goods:100}]]),outputs=[],notes=[];let choices=[],near=true,name='東の港村';
 const works=createKingdomWorks({now:()=>0,getState:()=>state,saveState:()=>{},townOf:()=>t,citizens:()=>[],walk:()=>{},resolve:()=>({})});
 const ctx={charter,form:async(_p,title,body,rows)=>{outputs.push({title,body,rows});return choices.shift()},nameInput:async()=>name,
  getState:()=>JSON.parse(JSON.stringify(state)),saveState:s=>{state=s},near:()=>near,readLedger:m=>ledgers.get(m.key)??{goods:0},writeLedger:(m,v)=>ledgers.set(m.key,v),
  today:()=>5,works,territoryText:()=>'領土戦：未設定',warText:()=>'九世界戦争：未開始',notice:(_p,s)=>notes.push(s),report:()=>{}};
 const p={id:player,location:at};
 return {get state(){return state},set state(v){state=v},t,ledgers,outputs,notes,ctx,p,choose:(...c)=>choices=c,setNear:v=>near=v,setName:v=>name=v};
}

test('the kingdom screen shows treasury, policy, members and recorded population; census and war screens are reachable',async()=>{
 const f=fixture();recordCensus(f.state,f.t.key,makeCensus({villagers:[{variant:1},{variant:13}],beds:4,day:5}));f.state.treasury=77;
 f.choose(0,0,5,0,6);await kingdomManage(f.p,f.t,f.ctx);
 assert.match(f.outputs[0].body,/加盟村 1\/12｜記録上の人口 2人/);assert.match(f.outputs[0].body,/国庫 77\/1000/);
 assert.match(f.outputs[1].body,/農民1/);assert.match(f.outputs[3].body,/九世界戦争/);assert.match(f.outputs[3].body,/土地の保護ではありません/);
});

test('only the founder sets policy and tax; the treasury moves goods with loss for other worlds',async()=>{
 const f=fixture();f.choose(1,1,2,1,2,2,6);await kingdomManage(f.p,f.t,f.ctx);
 assert.equal(f.state.policy,'industry');assert.equal(f.state.tax,25);
 const v=fixture({player:'visitor'});v.choose(1,1,6);await kingdomManage(v.p,v.t,v.ctx);assert.equal(v.state.policy,'balanced');assert.deepEqual(v.outputs[1].rows,[['戻る']]);
 const g=fixture();g.state.treasury=60;addMember(g.state,{d:{id:'hakkai:realm_1'},l:{x:5,y:70,z:5}},'森村');g.ledgers.set(g.state.members[1].key,{goods:20});
 g.choose(2,1,2,6);await kingdomManage(g.p,g.t,g.ctx);
 assert.equal(g.state.treasury,10);assert.equal(g.ledgers.get(g.state.members[1].key).goods,65);assert.match(g.notes.at(-1),/輸送で5減/);
 g.choose(2,0,3,6);await kingdomManage(g.p,g.t,g.ctx);assert.equal(g.state.treasury,20);assert.equal(g.ledgers.get(g.t.key).goods,90);
});

test('construction orders are placed at the player and cancelled for a refund; joining and leaving are founder-only',async()=>{
 const f=fixture();f.state.treasury=100;
 f.choose(3,3,0,6);await kingdomManage(f.p,f.t,f.ctx);
 assert.equal(f.state.orders.length,1);assert.equal(f.state.orders[0].kind,'farm');assert.equal(f.state.treasury,80);assert.match(f.notes.at(-1),/発注/);
 f.choose(3,4,0,6);await kingdomManage(f.p,f.t,f.ctx);assert.equal(f.state.orders.length,0);assert.equal(f.state.treasury,100);
 const bad=fixture({at:{x:1,y:65,z:1}});bad.state.treasury=100;bad.choose(3,0,0,6);await kingdomManage(bad.p,bad.t,bad.ctx);assert.equal(bad.state.orders.length,0);assert.match(bad.notes.at(-1),/鐘のすぐそば/);
 // A village that has not joined: founder adds it with a name.
 const j=fixture();const other={key:'town:minecraft:overworld:500:65:0',d:j.t.d,l:{x:500,y:65,z:0}};
 j.choose(4,0,6);await kingdomManage(j.p,other,j.ctx);assert.equal(j.state.members.length,2);assert.equal(j.state.members[1].name,'東の港村');
 j.choose(4,0,0,6);await kingdomManage(j.p,other,j.ctx);assert.equal(j.state.members.length,1);
 const v=fixture({player:'visitor'});v.choose(4,0,6);await kingdomManage(v.p,other,v.ctx);assert.equal(v.state.members.length,1);
 // Moving away during a form never writes.
 const m=fixture();m.state.treasury=100;m.choose(3,3,0,6);const form=m.ctx.form;m.ctx.form=async(...a)=>{const r=await form(...a);if(m.outputs.length===3)m.setNear(false);return r;};await kingdomManage(m.p,m.t,m.ctx);assert.equal(m.state.orders.length,0);
});

test('main wires the kingdom to bells, daily settlement, construction ticks, war defences, fleet industry and migrants',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');
 for(const s of ['openManage:kingdomManageOpen','isMember:kingdomIsMember','settleDays(s,seasonDay()','works.tick()','fortBonus:t=>','kingdomIndustryTier(s,seasonDay())','preferRole:t=>','claimed:()=>kingdomWorksCache','claimed:()=>villageResettleCache','kingdomSystem();','d.kingdomMigrants>0'])assert.ok(src.includes(s),s);
});
