import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DEFENSE_PERSONAL_KEY,DEFENSE_RECORDS,defenseBit,readDefensePersonal,defenseForTrading,showDefenseGallery,manageDefenseParty} from '../Hakkai_v7.1.0/BehaviorPack/scripts/village_defense_records.js';
function fixture(bits=5){
 const values=new Map([[DEFENSE_PERSONAL_KEY,bits]]),forms=[],notes=[],reports=[];let allowed=true,answers=[],after=()=>{};
 const p={getDynamicProperty:k=>values.get(k)},form=async(_p,title,body,rows)=>{forms.push({title,body,rows});after(title);return answers.shift()};
 return {p,values,forms,notes,reports,form,eligible:()=>allowed,notice:(_p,s)=>notes.push(s),report:(...x)=>reports.push(x),answers:x=>answers=x,allow:x=>allowed=x,after:x=>after=x};
}
test('defense types map to three independent validated personal bits',()=>{
 assert.equal(defenseBit('mixed'),1);assert.equal(defenseBit('realm_7'),1);assert.equal(defenseBit('undead'),2);assert.equal(defenseBit('pandemic'),4);for(const n of [0,1,2,3,4,5,6,7])assert.equal(readDefensePersonal(fixture(n).p),n);
 for(const n of ['3',null,-1,8,NaN]){const f=fixture(n);assert.throws(()=>readDefensePersonal(f.p));assert.equal(defenseForTrading(f.p,f.report),0);assert.equal(f.reports.length,1);}
 assert.equal(new Set(DEFENSE_RECORDS.map(x=>x.icon)).size,3);
});
test('the gallery is read-only, shows unlocked unique illustrations and never grants items',async()=>{
 const f=fixture();f.answers([2,0]);await showDefenseGallery(f.p,f);assert.equal(f.forms[0].rows[0][1],DEFENSE_RECORDS[0].icon);assert.equal(f.forms[0].rows[1][1],undefined);assert.equal(f.forms[0].rows[2][1],DEFENSE_RECORDS[2].icon);assert.equal(f.forms[1].title,'疫禍明けの灯');assert.match(f.forms[1].body,/現物や報酬ではありません/);assert.equal(f.values.get(DEFENSE_PERSONAL_KEY),5);
});
test('locked, stale and damaged personal records cannot open a detail',async()=>{
 for(const why of ['locked','position','changed','bad']){const f=fixture(why==='bad'?'bad':1);f.answers([why==='locked'?1:0,0]);f.after(title=>{if(title!=='§b自分の村防衛記録')return;if(why==='position')f.allow(false);if(why==='changed')f.values.set(DEFENSE_PERSONAL_KEY,0)});await showDefenseGallery(f.p,f);assert.equal(f.forms.length,why==='bad'?0:1,why);if(why==='bad')assert.ok(f.reports.length);}
});
test('participation UI requires confirmation and rechecks battle ID and eligibility in the controller',async()=>{
 for(const scenario of ['join','leave','cancel','stale']){let id=3,joined=scenario==='leave';const notes=[],calls=[],p={},war={partyView:()=>({id,count:1,joined}),changeParty:(_t,_p,next,expected)=>{calls.push({next,expected});return expected===id?(next?'joined':'left'):'invalid'}};const form=async()=>{if(scenario==='stale')id=4;return scenario==='cancel'?1:0};await manageDefenseParty(p,{}, {war,form,notice:(_p,s)=>notes.push(s)});if(scenario==='cancel')assert.equal(calls.length,0);else{assert.deepEqual(calls,[{next:scenario!=='leave',expected:3}]);assert.match(notes[0],scenario==='stale'?/変わった/:scenario==='leave'?/辞退/:/参加しました/);}}
});
test('main, logout and museum expose the controller without inventing personal victories',()=>{
 const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),museum=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_museum.js','utf8');for(const s of ['manageDefenseParty','showDefenseGallery','villageWar.leave(playerId)','defense:defenseForTrading(p,report)'])assert.ok(main.includes(s),s);assert.ok(museum.includes('showDefenseGallery'));
});

test('battle briefing opens only from a valid current snapshot',async()=>{
 const {showDefenseBrief}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/village_defense_records.js');for(const why of ['normal','notThere','stale']){const pages=[],notes=[],war={partyView:()=>why==='notThere'?undefined:{id:12},battleBrief:(_t,_p,id)=>why==='stale'?undefined:`battle ${id}`};await showDefenseBrief({}, {},{war,form:async(_p,title,body)=>pages.push({title,body}),notice:(_p,s)=>notes.push(s)});assert.equal(pages.length,why==='normal'?1:0);if(why==='normal')assert.equal(pages[0].body,'battle 12');else assert.equal(notes.length,1);}
});
