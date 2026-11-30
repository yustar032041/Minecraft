import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {setupExpeditionRoute,readExpeditionRoute,EXPEDITION_ROUTE_KEY} from '../Hakkai_v7.1.0/BehaviorPack/scripts/expedition_route.js';
import {setupExpeditionRecords} from '../Hakkai_v7.1.0/BehaviorPack/scripts/expedition_records.js';
function fixture(){
 const realms=Array.from({length:72},(_,id)=>({id,realm:Math.floor(id/9),name:`地点${id}`,realmName:`界${Math.floor(id/9)}`}));
 const pts=new Map(realms.map(s=>[s.id,{x:500+s.id*10,z:0}]));pts.set(0,{x:10,z:0});pts.set(1,{x:20,z:0});pts.set(2,{x:20,z:10});pts.set(3,{x:0,z:100});
 const found=new Map(),pages=[],notices=[],reports=[];let answers=[],hook=()=>{},failure='';
 const player=id=>{const props=new Map();return {id,isValid:true,dimension:{id:'hakkai:realm_0'},location:{x:0,y:88,z:0},props,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){if(failure==='before'){failure='';throw Error('before')}if(v===undefined)props.delete(k);else props.set(k,v);if(failure==='after'){failure='';throw Error('after')}}}};
 const p=player('p'),q=player('q'),has=(p,id)=>found.get(p.id)?.has(id)??false,coordinates=s=>pts.get(s.id),form=async(_p,title,body,rows)=>{pages.push({title,body,rows});hook(title);return answers.shift()};
 const route=setupExpeditionRoute({ns:'hakkai:',realms,has,coordinates,form,notice:(_p,x)=>notices.push(x),report:(...x)=>reports.push(x)});
 return {p,q,route,pts,found,pages,notices,reports,answers:x=>answers=x,onForm:x=>hook=x,fail:x=>failure=x,mark:(p,id)=>{if(!found.has(p.id))found.set(p.id,new Set());found.get(p.id).add(id)}};
}
async function plan(f,p=f.p){f.answers([0,0]);await f.route.menu(p)}
test('route parser rejects corruption, oversized or cross-realm and duplicate IDs',()=>{
 assert.equal(readExpeditionRoute(undefined),undefined);assert.deepEqual(readExpeditionRoute('{"v":1,"realm":1,"ids":[9,17]}'),{v:1,realm:1,ids:[9,17]});
 for(const raw of [null,123,'bad','x'.repeat(513),JSON.stringify({v:2,realm:0,ids:[0]}),JSON.stringify({v:1,realm:0,ids:[]}),JSON.stringify({v:1,realm:0,ids:[0,0]}),JSON.stringify({v:1,realm:0,ids:[9]}),JSON.stringify({v:1,realm:0,ids:[0,1,2,3]}),JSON.stringify({v:1,realm:0,ids:[1.5]}),JSON.stringify({v:1,realm:9,ids:[81]})])assert.throws(()=>readExpeditionRoute(raw));
});
test('greedy preview chooses up to three unrecorded points in the current realm without world edits',()=>{
 const f=fixture(),v=f.route.preview(f.p);assert.deepEqual(v.stops.map(x=>x.s.id),[0,1,2]);assert.equal(v.total,30);assert.equal(f.p.props.size,0);assert.equal(f.found.size,0);f.mark(f.p,0);assert.equal(f.route.preview(f.p).stops[0].s.id,1);f.pts.delete(1);assert.equal(f.route.preview(f.p).stops[0].s.id,2);
 f.p.dimension.id='minecraft:overworld';assert.match(f.route.preview(f.p).reason,/八界/);f.p.dimension.id='hakkai:realm_00';assert.match(f.route.preview(f.p).reason,/八界/);
});
test('plan confirmation saves only personal route IDs and never creates a discovery',async()=>{
 const f=fixture();await plan(f);assert.deepEqual(readExpeditionRoute(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY)),{v:1,realm:0,ids:[0,1,2]});assert.equal(f.found.size,0);assert.equal(f.q.props.size,0);assert.match(f.pages[1].body,/安全|保証/);assert.match(f.pages[1].body,/水平の直線距離/);assert.match(f.notices.at(-1),/設定しました/);
});
test('one or two remaining targets and unavailable coordinates are handled explicitly',async()=>{
 const f=fixture();for(let i=0;i<8;i++)f.mark(f.p,i);assert.deepEqual(f.route.preview(f.p).stops.map(x=>x.s.id),[8]);await plan(f);assert.deepEqual(readExpeditionRoute(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY)).ids,[8]);f.pts.delete(8);assert.match(f.route.preview(f.p).reason,/座標/);f.mark(f.p,8);assert.match(f.route.preview(f.p).reason,/全9地点/);
});
test('HUD follows already recorded progress without writing or granting rewards and pauses in other dimensions',async()=>{
 const f=fixture();await plan(f);const saved=f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY);assert.match(f.route.hud(f.p,0),/地点0/);f.mark(f.p,0);assert.match(f.route.hud(f.p,10),/地点0/,'cache may lag by one second');assert.match(f.route.hud(f.p,21),/地点1/);f.p.dimension.id='hakkai:realm_1';assert.equal(f.route.hud(f.p,22),'');f.p.dimension.id='hakkai:realm_0';f.p.location.x=20;assert.match(f.route.hud(f.p,23),/記録範囲付近/);f.mark(f.p,1);f.mark(f.p,2);assert.equal(f.route.hud(f.p,44),'');assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),saved);
});
test('coordinates missing or corrupt route suppress HUD and never reset the player property',async()=>{
 const f=fixture();await plan(f);f.pts.delete(0);assert.match(f.route.hud(f.p,25),/座標を確認できません/);f.route.clear(f.p.id);f.p.props.set(EXPEDITION_ROUTE_KEY,'bad');assert.equal(f.route.hud(f.p,50),'');assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),'bad');
});
test('cancellation never writes and replacement requires explicit confirmation',async()=>{
 const f=fixture();f.answers([0,1]);await f.route.menu(f.p);assert.equal(f.p.props.size,0);await plan(f);const old=f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY);f.answers([0,undefined]);await f.route.menu(f.p);assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),old);assert.match(f.pages.at(-1).body,/置き換わり/);
});
test('stale confirmation after movement, progress, coordinate, dimension, identity or existing route change never overwrites',async()=>{
 for(const why of ['move','progress','coordinate','dimension','identity','raw','invalid']){const f=fixture();f.answers([0,0]);f.onForm(title=>{if(!title.includes('この巡礼案内'))return;if(why==='move')f.p.location.x=3;if(why==='progress')f.mark(f.p,0);if(why==='coordinate')f.pts.set(0,{x:99,z:0});if(why==='dimension')f.p.dimension.id='hakkai:realm_1';if(why==='identity')f.p.id='different';if(why==='raw')f.p.props.set(EXPEDITION_ROUTE_KEY,'other');if(why==='invalid')f.p.isValid=false});await f.route.menu(f.p);assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),why==='raw'?'other':undefined,why);assert.ok(!f.notices.some(x=>x.includes('設定しました')),why);}
});
test('clearing valid or corrupt routes needs confirmation and never deletes discoveries',async()=>{
 for(const corrupt of [false,true]){const f=fixture();if(corrupt)f.p.props.set(EXPEDITION_ROUTE_KEY,'broken');else await plan(f);f.mark(f.p,0);const before=f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY);f.answers([1,1]);await f.route.menu(f.p);assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),before);f.answers([1,0]);await f.route.menu(f.p);assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),undefined);assert.equal(f.found.get('p').has(0),true);}
});
test('stale clear and corrupted records are not silently overwritten',async()=>{
 const f=fixture();f.p.props.set(EXPEDITION_ROUTE_KEY,'broken');f.answers([0]);await f.route.menu(f.p);assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),'broken');f.answers([1,0]);f.onForm(title=>{if(title.includes('巡礼案内を消去'))f.p.props.set(EXPEDITION_ROUTE_KEY,'newer')});await f.route.menu(f.p);assert.equal(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY),'newer');
});
test('ambiguous native save failures never produce false success or erase unrelated discoveries',async()=>{
 for(const failure of ['before','after']){const f=fixture();f.mark(f.p,8);f.fail(failure);await plan(f);assert.equal(f.found.get('p').has(8),true);assert.ok(!f.notices.some(x=>x.includes('設定しました')));assert.ok(f.reports.length);assert.equal(Boolean(f.p.getDynamicProperty(EXPEDITION_ROUTE_KEY)),failure==='after');}
});
test('competing confirmations cannot overwrite a newer route',async()=>{
 const f=fixture();let release,waiting=0;const gate=new Promise(r=>release=r);
 const realms=Array.from({length:72},(_,id)=>({id,realm:Math.floor(id/9),name:`地点${id}`,realmName:'界'}));
 const route=setupExpeditionRoute({ns:'hakkai:',realms,has:()=>false,coordinates:s=>f.pts.get(s.id),form:async(_p,title)=>{if(title==='§b八界巡礼ルート')return 0;waiting++;await gate;return 0},notice:(_p,s)=>f.notices.push(s)});
 const a=route.menu(f.p),b=route.menu(f.p);await new Promise(resolve=>setImmediate(resolve));assert.equal(waiting,2);release();await Promise.all([a,b]);assert.equal(f.notices.filter(x=>x.includes('設定しました')).length,1);assert.equal(f.notices.filter(x=>x.includes('変わりました')).length,1);
});
test('expedition journal exposes the route and retains prior journal indices',async()=>{
 const f=fixture(),places=Array.from({length:9},(_,i)=>({name:`界${i}`,x:i*100,z:0}));let calls=0;
 const r=setupExpeditionRecords({ns:'hakkai:',places,num:()=>0,notice:()=>{},paged:async()=>73,simple:()=>assert.fail('not a legacy detail'),form:async()=>{calls++;return 2},frontierWorlds:{siteCoords:()=>[400,0]},claimDiscovery:()=>assert.fail('no discovery')});
 await r.journal(f.p);assert.equal(calls,1);assert.equal(f.p.props.size,0);
});
test('guide and optional HUD integration preserve hidden and combat UI priorities',()=>{
 const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),guide=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/guide_navigation.js','utf8');assert.match(main,/if\(ix===56\)return expeditionRecords\?\.routeMenu/);assert.match(main,/!hidden&&!boss&&!rushHud&&!actionHint&&typeof expeditionRecords/);assert.match(main,/expeditionRecords\?\.clear\(playerId\)/);assert.match(guide,/八界巡礼ルート案内/);
});
test('the route menu shows saved waypoint coordinates and discovery status, including when away',async()=>{
 const f=fixture();await plan(f);f.mark(f.p,0);f.p.dimension.id='minecraft:overworld';f.answers([2]);await f.route.menu(f.p);const body=f.pages.at(-1).body;assert.match(body,/地点0：記録済み｜X 10 \/ Z 0/);assert.match(body,/地点1：未記録｜X 20 \/ Z 0/);assert.match(body,/別の界/);
});
