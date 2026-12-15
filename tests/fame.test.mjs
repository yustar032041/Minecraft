import {test} from 'node:test';import assert from 'node:assert/strict';
import {FAME_KINDS,FAME_CAP,FAME_STEPS,FAME_TITLES,fameLevel,readFame,fameTotal,fameLevelOf,addFame,fameCooldown} from '../addons/hakkai/BehaviorPack/scripts/fame.js';
const ns='hakkai:';
function player(){const data=new Map();let broken=false;return {data,
 getDynamicProperty(k){if(broken)return 'not-the-value-we-wrote';return data.get(k);},
 setDynamicProperty(k,v){if(v===undefined)data.delete(k);else data.set(k,v);},
 setBroken(v){broken=v;}};}
test('fame levels rise on the title steps and never exceed the cap',()=>{
 assert.deepEqual([...FAME_TITLES],['流れの旅人','名の知れた旅人','名響く者','語り継がれる者','伝説の名士','天下の名士']);
 assert.deepEqual([...FAME_STEPS],[0,4,10,18,30,45]);
 for(const [total,want] of [[0,0],[3,0],[4,1],[9,1],[10,2],[17,2],[18,3],[29,3],[30,4],[44,4],[45,5],[999,5]])assert.equal(fameLevel(total),want,`total ${total}`);
 assert.equal(fameLevel(-3),0);assert.equal(fameLevel(undefined),0);assert.equal(fameLevel(Number.NaN),0);
});
test('readFame tolerates missing, broken and out-of-range saves',()=>{
 const p=player();
 assert.deepEqual(readFame(p,ns),{war:0,expedition:0,guardian:0});
 p.setDynamicProperty(ns+'fame_v1','broken json');assert.deepEqual(readFame(p,ns),{war:0,expedition:0,guardian:0});
 p.setDynamicProperty(ns+'fame_v1','[1,2]');assert.deepEqual(readFame(p,ns),{war:0,expedition:0,guardian:0});
 p.setDynamicProperty(ns+'fame_v1',JSON.stringify({war:-5,expedition:99,guardian:41,sneaky:7}));
 assert.deepEqual(readFame(p,ns),{war:0,expedition:FAME_CAP,guardian:40},'negative clamps to 0, above cap clamps down, unknown keys ignored');
});
test('addFame raises levels, reports the raise once and confirms its own write',()=>{
 const p=player();
 for(let i=0;i<4;i++){const r=addFame(p,ns,'war');if(i<3)assert.equal(r.raised,false,`raise ${i}`);else{assert.equal(r.raised,true);assert.equal(r.level,1);}}
 assert.equal(readFame(p,ns).war,4);
 const r=addFame(p,ns,'expedition');assert.equal(r.raised,false);assert.equal(readFame(p,ns).expedition,1);
 // Cap: 40 wins of the same kind never exceed the cap.
 for(let i=0;i<45;i++)addFame(p,ns,'guardian');assert.equal(readFame(p,ns).guardian,FAME_CAP);
 assert.equal(addFame(p,ns,'unknown_kind'),undefined);assert.equal(addFame(p,ns,'war',0),undefined);assert.equal(addFame(p,ns,'war',-1),undefined);
 const b=player();b.setBroken(true);assert.equal(addFame(b,ns,'war'),undefined,'an unconfirmed write returns nothing');
 const c=player();c.setDynamicProperty=()=>{throw Error('full')};assert.equal(addFame(c,ns,'war'),undefined,'a throwing save returns nothing');
});
test('fameLevelOf totals every kind; fameCooldown shortens only for 語り継がれる者 and above',()=>{
 const p=player();
 assert.equal(fameLevelOf(p,ns),0);
 addFame(p,ns,'war',10);addFame(p,ns,'expedition',4);
 assert.equal(fameLevelOf(p,ns),fameLevel(14));
 assert.equal(fameTotal(readFame(p,ns)),14);
 for(const [base,want] of [[0,0],[400,400],[600,600],[1,1]])assert.equal(fameCooldown(base,fameLevelOf(p,ns)),want,'below 格3 the wait is unchanged');
 addFame(p,ns,'guardian',1);assert.equal(fameLevelOf(p,ns),fameLevel(15));
 addFame(p,ns,'guardian',3);assert.equal(fameLevelOf(p,ns),3,'18 で語り継がれる者');
 // Push to level 3 (18), cooldown shortens.
 assert.equal(fameCooldown(400,fameLevelOf(p,ns)),320);assert.equal(fameCooldown(600,3),480);assert.equal(fameCooldown(2,4),2);assert.equal(fameCooldown(1,5),1);assert.equal(fameCooldown(0,5),0);
});
