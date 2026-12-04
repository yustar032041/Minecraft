import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {KINGDOM_KEY} from '../addons/hakkai/BehaviorPack/scripts/kingdom_charter.js';
import {MUSEUM_KEY,museumBounds,setupKingdomMuseum} from '../addons/hakkai/BehaviorPack/scripts/kingdom_museum.js';
function fixture(){
 const props=new Map(),entities=new Map(),states=new Map(),blocks=new Map(),notes=[],forms=[],reports=[],observed=[],tasks=[],system={currentTick:0};let choices=[],onForm=()=>{},loaded=true;
 const key=p=>`${p.x},${p.y},${p.z}`,bell={x:0,y:80,z:0},desk={x:20,y:80,z:0},corner={x:30,y:86,z:10},town={l:bell,key:'town'};
 blocks.set(key(bell),'minecraft:bell');blocks.set(key(desk),'minecraft:lectern');blocks.set(key(corner),'minecraft:stone');
 const d={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:p=>({typeId:blocks.get(key(p))??'minecraft:air'})};town.d=d;
 const p={id:'founder',typeId:'minecraft:player',isValid:true,dimension:d,location:{...bell},personal:new Map(),getDynamicProperty(k){return this.personal.get(k)},setDynamicProperty(k,v){this.personal.set(k,v)},getGameMode:()=>GameMode.Survival};
 const entity={id:'opaque:animal',typeId:'hakkai:wild_0_0',isValid:true,dimension:d,location:{x:24,y:81,z:2},tags:new Set(),hasTag(tag){return this.tags.has(tag)}};entities.set(entity.id,entity);
 const world={getEntity:id=>entities.get(id),getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){v===undefined?props.delete(k):props.set(k,v)}};props.set(KINGDOM_KEY,JSON.stringify({v:1,owner:p.id,name:'風の国',dimension:d.id,bell}));
 const state=p=>{if(!states.has(p.id))states.set(p.id,{});return states.get(p.id)},form=async(_p,title,body,rows)=>{forms.push({title,body,rows});onForm(title);return choices.shift()},menu=(_p,cb)=>{tasks.push(Promise.resolve().then(cb))};
 const museum=setupKingdomMuseum({world,system,form,menu,state,labels:{'hakkai:wild_0_0':'花角のシカ'},observe:(_p,e)=>observed.push(e.id),notice:(_p,s)=>notes.push(s),report:(...a)=>reports.push(a)});
 const flush=async()=>{while(tasks.length)await tasks.shift()},move=at=>p.location={...at},prepare=async()=>{move(bell);choices=[0,0];await museum.openAtBell(p,town);move(desk);museum.select(p,desk,d.id);move(corner);choices=[0];museum.select(p,corner,d.id);await flush();assert.ok(museum.load())};
 return {props,entities,states,blocks,notes,forms,reports,observed,system,bell,desk,corner,town,d,p,entity,world,state,museum,flush,move,prepare,setChoices:x=>choices=x,onForm:f=>onForm=f,setLoaded:x=>loaded=x};
}
test('museum size bounds are strict and order-independent',()=>{
 assert.deepEqual(museumBounds({x:8,y:4,z:8},{x:0,y:0,z:0}),{min:{x:0,y:0,z:0},max:{x:8,y:4,z:8}});assert.equal(museumBounds({x:0,y:0,z:0},{x:7,y:4,z:8}),undefined);assert.equal(museumBounds({x:0,y:0,z:0},{x:64,y:4,z:8}),undefined);assert.equal(museumBounds({x:0,y:0,z:0},{x:8,y:3,z:8}),undefined);
});
test('founder explicitly registers their own prebuilt space without editing any blocks',async()=>{
 const f=fixture(),before=[...f.blocks];await f.prepare();const c=f.museum.load();assert.deepEqual(c.min,f.desk);assert.deepEqual(c.max,f.corner);assert.equal(c.exhibits.length,0);assert.deepEqual([...f.blocks],before);assert.equal(f.museum.isDesk(f.p,f.desk),true);
});
test('only founder can select, first corner must be a lectern, timeout and races cannot claim an area',async()=>{
 for(const mode of ['visitor','notlectern','timeout','charter','competing']){const f=fixture();if(mode==='visitor')f.p.id='visitor';f.setChoices([0,0]);await f.museum.openAtBell(f.p,f.town);if(mode==='visitor'){assert.equal(f.state(f.p).museumSelection,undefined);continue;}f.move(f.desk);if(mode==='notlectern')f.blocks.set('20,80,0','minecraft:stone');if(mode==='timeout')f.system.currentTick=3601;if(mode==='charter')f.props.delete(KINGDOM_KEY);if(mode==='competing')f.props.set(MUSEUM_KEY,'changed');f.museum.select(f.p,f.desk,f.d.id);assert.equal(f.state(f.p).museumSelection?.first,undefined,mode);}
});
test('selected range is rechecked after final confirmation',async()=>{
 for(const why of ['changed-country','changed-record','removed-desk','moved','decline']){const f=fixture();f.setChoices([0,0]);await f.museum.openAtBell(f.p,f.town);f.move(f.desk);f.museum.select(f.p,f.desk,f.d.id);f.move(f.corner);f.setChoices([why==='decline'?1:0]);f.onForm(title=>{if(!title.includes('範囲を登録'))return;if(why==='changed-country')f.props.delete(KINGDOM_KEY);if(why==='changed-record')f.props.set(MUSEUM_KEY,'other');if(why==='removed-desk')f.blocks.delete('20,80,0');if(why==='moved')f.p.location.x=100});f.museum.select(f.p,f.corner,f.d.id);await f.flush();assert.equal(f.props.get(MUSEUM_KEY),why==='changed-record'?'other':undefined,why);}
});
test('live registered animals are not altered, and visitors observe the actual animal using existing journal',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);assert.deepEqual(f.museum.load().exhibits,[{id:f.entity.id,type:f.entity.typeId}]);assert.deepEqual([...f.entity.tags],[]);assert.equal(f.entity.isValid,true);assert.deepEqual(f.entity.location,{x:24,y:81,z:2});assert.deepEqual(f.observed,[f.entity.id]);f.p.id='visitor';f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);assert.deepEqual(f.observed,[f.entity.id,f.entity.id]);assert.equal(f.museum.load().exhibits.length,1);
});
test('non-founder, unsupported, missing, escaped and tracked combat enemies cannot be registered',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.p.id='visitor';f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);assert.equal(f.museum.load().exhibits.length,0);f.p.id='founder';for(const tag of ['hakkai_village_war_enemy','hakkai_war_outpost_enemy','hakkai_frontline_enemy','hakkai_territory_enemy','hakkai_worldwar_enemy','hakkai_rush_enemy','hakkai_depths_enemy']){f.entity.tags.add(tag);assert.equal(f.museum.canInteract(f.p,f.entity),false,tag);f.entity.tags.clear();}f.entity.typeId='minecraft:player';assert.equal(f.museum.canInteract(f.p,f.entity),false);f.entity.typeId='minecraft:cow';f.entity.location.x=100;assert.equal(f.museum.canInteract(f.p,f.entity),false);f.entity.location.x=24;f.entity.isValid=false;assert.equal(f.museum.canInteract(f.p,f.entity),false);
});
test('an entity moving, despawning or another player changing the record during confirmation cancels registration',async()=>{
 for(const why of ['move','despawn','record','country','range']){const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);f.onForm(title=>{if(!title.includes('展示登録'))return;if(why==='move')f.entity.location.x=50;if(why==='despawn')f.entity.isValid=false;if(why==='record')f.props.set(MUSEUM_KEY,'changed');if(why==='country')f.props.delete(KINGDOM_KEY);if(why==='range')f.p.location.x=40});await f.museum.exhibit(f.p,f.entity);if(why==='record')assert.equal(f.props.get(MUSEUM_KEY),'changed');else assert.equal(JSON.parse(f.props.get(MUSEUM_KEY)).exhibits.length,0,why);}
});
test('desk shows present, outside and unknown separately without falsely declaring death',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);f.move(f.desk);f.setChoices([0,0,0]);await f.museum.visit(f.p,f.desk);assert.match(f.forms.at(-2).rows[0][0],/会場内/);f.entity.location.x=100;f.setChoices([0,1]);await f.museum.visit(f.p,f.desk);assert.match(f.forms.at(-1).rows[0][0],/会場の外/);f.entities.delete(f.entity.id);f.setChoices([0,1]);await f.museum.visit(f.p,f.desk);assert.match(f.forms.at(-1).rows[0][0],/未読込または不在/);assert.equal(f.museum.load().exhibits.length,1);
});
test('founder can remove a record, not the mob; visitors cannot remove or clear the museum',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);f.move(f.desk);f.p.id='visitor';f.setChoices([1,0,0]);await f.museum.visit(f.p,f.desk);assert.equal(f.museum.load().exhibits.length,1);f.p.id='founder';f.setChoices([1,0,0]);await f.museum.visit(f.p,f.desk);assert.equal(f.museum.load().exhibits.length,0);assert.equal(f.entity.isValid,true);f.move(f.bell);f.setChoices([0,0]);await f.museum.openAtBell(f.p,f.town);assert.equal(f.museum.load(),undefined);assert.equal(f.entity.isValid,true);assert.equal(f.blocks.get('20,80,0'),'minecraft:lectern');
});
test('real handlers connect both country and desk, selection precedence and actual entity interaction',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');for(const x of ['setupKingdomMuseum','kingdomMuseum.openAtBell(p,t)','kingdomMuseum.select(p,at,id)','kingdomMuseum.isDesk(p,b.location)','kingdomMuseum.canInteract(p,e.target)','kingdomMuseum.exhibit(p,target)'])assert.ok(s.includes(x),x);assert.ok(s.indexOf('state(p).museumSelection){')<s.indexOf('const pick=state(p).villageBarrelPick'));
});

test('selecting the same lectern twice cancels area selection without editing the world',async()=>{
 const f=fixture();f.setChoices([0,0]);await f.museum.openAtBell(f.p,f.town);f.move(f.desk);f.museum.select(f.p,f.desk,f.d.id);assert.ok(f.state(f.p).museumSelection.first);f.museum.select(f.p,f.desk,f.d.id);assert.equal(f.state(f.p).museumSelection,undefined);assert.equal(f.museum.load(),undefined);assert.match(f.notes.at(-1),/中止/);
});
test('guide explains despawn prevention, protection and holding room without promising death detection',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='生き物博物館');assert.ok(page);assert.ok(page[1].length<500);assert.match(page[1],/デスポーン/);assert.match(page[1],/収容庫/);assert.match(page[1],/未読込と不在/);assert.match(page[1],/未検証/);
});
test('trade linkage counts distinct registered species, not live entity count, and belongs to the same charter',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);const charter=f.props.get(KINGDOM_KEY);assert.equal(f.museum.registeredSpecies(charter),1);
 const c=f.museum.load();c.exhibits.push({id:'second',type:f.entity.typeId},{id:'third',type:'minecraft:cow'});f.props.set(MUSEUM_KEY,JSON.stringify(c));assert.equal(f.museum.registeredSpecies(charter),2);f.entities.clear();assert.equal(f.museum.registeredSpecies(charter),2);assert.equal(f.museum.registeredSpecies('another'),0);f.props.delete(KINGDOM_KEY);assert.equal(f.museum.registeredSpecies(charter),0);
});

test('species summary counts loaded inside, outside and unknown without observing or changing records',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);
 const c=f.museum.load();c.exhibits.push({id:'outside',type:f.entity.typeId},{id:'missing',type:'minecraft:cow'});f.entities.set('outside',{...f.entity,id:'outside',location:{x:100,y:81,z:2}});f.props.set(MUSEUM_KEY,JSON.stringify(c));const before=f.props.get(MUSEUM_KEY);f.move(f.desk);f.setChoices([3,0]);await f.museum.visit(f.p,f.desk);
 const page=f.forms.at(-1);assert.equal(page.title,'種類別の展示状況');assert.match(page.body,/3個体・2種類/);assert.match(page.body,/花角のシカ：会場内1 \/ 会場外1 \/ 未読込または不在0/);assert.match(page.body,/ウシ：会場内0 \/ 会場外0 \/ 未読込または不在1/);assert.match(page.body,/生存数ではありません/);assert.equal(f.props.get(MUSEUM_KEY),before);assert.deepEqual(f.observed,[f.entity.id]);
});
test('species summary cancels when desk, charter, or registry changes during menu',async()=>{
 for(const why of ['desk','charter','record','moved']){const f=fixture();await f.prepare();f.move(f.desk);f.setChoices([3]);f.onForm(title=>{if(!title.includes('生き物博物館'))return;if(why==='desk')f.blocks.delete('20,80,0');if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='record')f.props.set(MUSEUM_KEY,'changed');if(why==='moved')f.move({x:100,y:80,z:0});});await f.museum.visit(f.p,f.desk);assert.ok(!f.forms.some(x=>x.title==='種類別の展示状況'),why);}
});

test('exhibit detail gives a read-only same-dimension position and direction for a loaded individual',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);const before=f.props.get(MUSEUM_KEY);f.move(f.desk);
 for(const [loc,heading,state] of [[{x:24,y:81,z:2},'東','会場内'],[{x:16,y:82,z:4},'南西','会場の外'],[{x:20,y:80,z:0},'足元付近','会場内']]){
  f.entity.location=loc;f.setChoices([0,0,0]);await f.museum.visit(f.p,f.desk);const detail=f.forms.at(-1);assert.match(detail.body,new RegExp(state));assert.match(detail.body,new RegExp(heading));assert.match(detail.body,new RegExp(`X ${loc.x} Y ${loc.y} Z ${loc.z}`));assert.match(detail.body,/表示時の位置/);assert.match(detail.body,/動く場合/);assert.equal(f.props.get(MUSEUM_KEY),before);
 }
 assert.deepEqual(f.observed,[f.entity.id]);assert.deepEqual([...f.entity.tags],[]);
});
test('exhibit location is looked up again after the menu and never guessed for unloaded, wrong-type or other dimensions',async()=>{
 for(const why of ['removed','wrong-type','dimension','invalid-location','changed-during-menu']){
  const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);f.move(f.desk);
  if(why==='removed')f.entities.delete(f.entity.id);if(why==='wrong-type')f.entity.typeId='minecraft:pig';if(why==='dimension')f.entity.dimension={id:'minecraft:nether'};if(why==='invalid-location')f.entity.location.x=NaN;
  if(why==='changed-during-menu')f.onForm(title=>{if(title==='展示一覧')f.entities.delete(f.entity.id)});
  f.setChoices([0,0,0]);await f.museum.visit(f.p,f.desk);const page=f.forms.at(-1);assert.match(page.body,/位置は表示できません/,why);assert.doesNotMatch(page.body,/表示時の位置/,why);assert.match(page.body,why==='dimension'?/会場の外/:/未読込または不在/,why);assert.equal(f.museum.load().exhibits.length,1);
 }
});
test('an entity whose location chunk is unavailable gets no stale position even if a handle exists',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);f.move(f.desk);
 const isLoaded=f.d.isChunkLoaded;f.d.isChunkLoaded=pos=>pos.x===24?false:isLoaded(pos);
 f.setChoices([0,0,0]);await f.museum.visit(f.p,f.desk);assert.match(f.forms.at(-1).body,/未読込または不在/);assert.match(f.forms.at(-1).body,/位置は表示できません/);
});
test('nearest exhibit ranks only loaded same-world known locations and does not change records or entities',async()=>{
 const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);const c=f.museum.load();c.exhibits.push({id:'near',type:'minecraft:cow'},{id:'other-dimension',type:'minecraft:pig'},{id:'unloaded',type:'minecraft:sheep'});f.entities.set('near',{...f.entity,id:'near',typeId:'minecraft:cow',location:{x:21,y:82,z:1}});f.entities.set('other-dimension',{...f.entity,id:'other-dimension',typeId:'minecraft:pig',dimension:{id:'minecraft:nether'},location:{x:20,y:80,z:0}});f.entities.set('unloaded',{...f.entity,id:'unloaded',typeId:'minecraft:sheep',location:{x:25,y:80,z:0}});f.props.set(MUSEUM_KEY,JSON.stringify(c));const before=f.props.get(MUSEUM_KEY),isLoaded=f.d.isChunkLoaded;f.d.isChunkLoaded=pos=>pos.x===25?false:isLoaded(pos);f.move(f.desk);f.setChoices([4,0]);await f.museum.visit(f.p,f.desk);
 const page=f.forms.at(-1);assert.equal(page.title,'近くの登録個体');assert.match(page.body,/ウシ｜会場内/);assert.match(page.body,/X 21 Y 82 Z 1/);assert.match(page.body,/2\/4件/);assert.match(page.body,/生存数や安全な経路ではありません/);assert.equal(f.props.get(MUSEUM_KEY),before);assert.deepEqual(f.observed,[f.entity.id]);
});
test('nearest lookup is refreshed after menu and protects current record, desk and dimension',async()=>{
 for(const why of ['missing','desk','charter','record','moved']){const f=fixture();await f.prepare();f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);f.move(f.desk);f.setChoices([4,0]);f.onForm(title=>{if(!title.includes('生き物博物館'))return;if(why==='missing')f.entities.delete(f.entity.id);if(why==='desk')f.blocks.delete('20,80,0');if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='record')f.props.set(MUSEUM_KEY,'changed');if(why==='moved')f.move({x:100,y:80,z:0});});await f.museum.visit(f.p,f.desk);const page=f.forms.findLast(x=>x.title==='近くの登録個体');if(why==='missing')assert.match(page.body,/位置を確認できる登録個体はありません/);else assert.equal(page,undefined,why);}
});

test('museum lectern opens personal depth illustrations without registering exhibits or touching inventory',async()=>{
 const {DEPTHS_PERSONAL_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/depths_discoveries.js');const f=fixture();await f.prepare();f.move(f.desk);f.p.personal.set(DEPTHS_PERSONAL_KEY,4);const raw=f.props.get(MUSEUM_KEY),blocks=[...f.blocks];f.setChoices([5,2,0]);await f.museum.visit(f.p,f.desk);const list=f.forms.find(x=>x.title==='§b地下遠征・発見資料');assert.equal(list.rows[0][1],undefined);assert.equal(list.rows[2][1],'textures/ui/hakkai_depths_abyss_core');const page=f.forms.find(x=>x.title==='深淵の晶核');assert.match(page.body,/現物アイテム・展示登録ではありません/);assert.equal(f.props.get(MUSEUM_KEY),raw);assert.deepEqual([...f.blocks],blocks);assert.deepEqual(f.observed,[]);assert.equal(f.museum.registeredSpecies(f.props.get(KINGDOM_KEY)),0);
});
test('museum depth gallery rechecks desk, museum, country and personal progress after the asynchronous selection',async()=>{
 const {DEPTHS_PERSONAL_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/depths_discoveries.js');for(const why of ['desk','museum','charter','player','progress']){const f=fixture();await f.prepare();f.move(f.desk);f.p.personal.set(DEPTHS_PERSONAL_KEY,1);f.onForm(title=>{if(title!=='§b地下遠征・発見資料')return;if(why==='desk')f.blocks.delete('20,80,0');if(why==='museum')f.props.set(MUSEUM_KEY,'changed');if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='player')f.move({x:100,y:80,z:0});if(why==='progress')f.p.personal.set(DEPTHS_PERSONAL_KEY,0)});f.setChoices([5,0,0]);await f.museum.visit(f.p,f.desk);assert.ok(!f.forms.some(x=>x.title==='入口の刻板'),why);}
});
test('guide explains the depths gallery is virtual and trades need payment',async()=>{
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const page=VILLAGE_GUIDE_CHAPTERS.find(([title])=>title==='地下遠征の発見資料');assert.ok(page);assert.ok(page[1].length<500);assert.match(page[1],/想像上の資料/);assert.match(page[1],/博物館の演台/);assert.match(page[1],/エメラルド/);assert.match(page[1],/実機未検証/);
});

test('museum opens defense records without registering exhibits and rechecks all async conditions',async()=>{
 const {DEFENSE_PERSONAL_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/village_defense_records.js');for(const why of ['ok','desk','museum','charter','player','progress']){const f=fixture();await f.prepare();f.move(f.desk);f.p.personal.set(DEFENSE_PERSONAL_KEY,2);const initial=f.props.get(MUSEUM_KEY);f.onForm(title=>{if(title!=='§b自分の村防衛記録')return;if(why==='desk')f.blocks.delete('20,80,0');if(why==='museum')f.props.set(MUSEUM_KEY,'changed');if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='player')f.move({x:100,y:80,z:0});if(why==='progress')f.p.personal.set(DEFENSE_PERSONAL_KEY,0)});f.setChoices([6,1,0]);await f.museum.visit(f.p,f.desk);assert.equal(f.forms.some(x=>x.title==='亡者を退けた門'),why==='ok',why);if(why==='ok'){assert.equal(f.props.get(MUSEUM_KEY),initial);assert.equal(f.museum.load().exhibits.length,0);assert.deepEqual(f.observed,[]);}}
});
test('museum displays the real personal dark dungeon reward record without changing exhibits',async()=>{
 const {DARK_BEST_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');const f=fixture();await f.prepare();f.move(f.desk);f.p.personal.set(DARK_BEST_KEY,8);const raw=f.props.get(MUSEUM_KEY);f.setChoices([7,0]);await f.museum.visit(f.p,f.desk);const page=f.forms.find(x=>x.title==='§5闇の地下迷宮の記録');assert.match(page.body,/最高危険度：8/);assert.match(page.body,/戦闘参加を証明しません/);assert.equal(f.props.get(MUSEUM_KEY),raw);assert.equal(f.museum.load().exhibits.length,0);
});
test('a temporary dark dungeon enemy cannot be registered as a museum exhibit',async()=>{
 const f=fixture();await f.prepare();f.entity.typeId='minecraft:zombie';f.entity.tags.add('hakkai_dark_dungeon_enemy');f.move(f.entity.location);f.setChoices([0]);await f.museum.exhibit(f.p,f.entity);assert.equal(f.museum.load().exhibits.length,0);assert.equal(f.entity.isValid,true);
});
test('museum displays the actual discovered cavern landmark types without touching the world',async()=>{
 const {DARK_FINDS_KEY}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');const f=fixture();await f.prepare();f.move(f.desk);f.p.personal.set(DARK_FINDS_KEY,5);const raw=f.props.get(MUSEUM_KEY);f.setChoices([7,0]);await f.museum.visit(f.p,f.desk);const page=f.forms.find(x=>x.title==='§5闇の地下迷宮の記録');assert.match(page.body,/刻まれた遺構・紫晶の祭壇/);assert.doesNotMatch(page.body,/月光の石庭/);assert.equal(f.props.get(MUSEUM_KEY),raw);
});
