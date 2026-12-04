import {test} from 'node:test';import assert from 'node:assert/strict';
import {REGION,SKY_MIN,SEA_LEVEL,DEEP_Y,FRONTIER_KINDS,regionCandidates,siteCode,cellAction,isNatural,skyPlan,seaPlan,deepPlan,sitePlan,FRONTIER_CHALLENGES,FRONTIER_FOES,boostAmp,waveHealth,hash32} from '../addons/hakkai/BehaviorPack/scripts/surface_frontier_plan.js';
import {createSurfaceFrontier,SITES_KEY,PERSONAL_KEY,FRONTIER_TAG,REWARDS,MILESTONE,KINGDOM_BONUS,readSites,readPersonal,direction} from '../addons/hakkai/BehaviorPack/scripts/surface_frontier.js';

const SEED=hash32(12345);
// Fake overworld: terrain(x,y,z) gives natural blocks; `set` overrides.
function fakeWorld({terrain,biome=()=> 'minecraft:plains'}={}){
 const blocks=new Map(),props=new Map(),k=(x,y,z)=>`${x},${y},${z}`,entities=[],players=[],messages=[];let tick=0,serial=0;
 const ground=terrain??((x,y,z)=>y<=64?(y<=0?'minecraft:deepslate':y===64?'minecraft:grass_block':'minecraft:stone'):'minecraft:air');
 const typeOf=(x,y,z)=>blocks.get(k(x,y,z))??ground(x,y,z);
 const d={id:'minecraft:overworld',isChunkLoaded:()=>true,
  getBlock:p=>({get typeId(){return typeOf(p.x,p.y,p.z);},x:p.x,y:p.y,z:p.z,setPermutation(v){blocks.set(k(p.x,p.y,p.z),v.id);}}),
  getTopmostBlock:({x,z})=>{for(let y=319;y>-64;y--){const t=typeOf(x,y,z);if(t!=='minecraft:air')return {y,typeId:t};}},
  getBiome:p=>({id:biome(p.x,p.z)}),
  getPlayers:({location,maxDistance}={})=>players.filter(p=>p.isValid&&(!location||Math.hypot(p.location.x-location.x,p.location.y-location.y,p.location.z-location.z)<=maxDistance)),
  spawnEntity(type,at){const e={id:'e'+(++serial),typeId:type,isValid:true,location:{...at},tags:new Set(),effects:[],addTag(t){this.tags.add(t)},hasTag(t){return this.tags.has(t)},addEffect(id,dur,o){this.effects.push([id,o.amplifier])},getComponent:()=>({effectiveMax:20,setCurrentValue(){}}),remove(){this.isValid=false}};entities.push(e);return e;},
  spawnParticle(){},playSound(){}};
 const world={getDimension:()=>d,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 const system={get currentTick(){return tick;}};
 const player=(x,y,z,id='P1')=>{const pp=new Map();const p={id,isValid:true,dimension:d,location:{x,y,z},isSneaking:false,isInWater:false,effects:[],velocity:{x:0,y:0,z:0},knock:[],teleports:[],
  getDynamicProperty:k=>pp.get(k),setDynamicProperty:(k,v)=>pp.set(k,v),addEffect(id,dur,o){this.effects.push([id,o?.amplifier??0])},removeEffect(){},getVelocity(){return this.velocity},applyKnockback(v,y){this.knock.push([v,y])},teleport(to){this.teleports.push(to);this.location={...to}},playSound(){},getGameMode:()=>'survival',getComponent:()=>({currentValue:20})};players.push(p);return p;};
 return {d,world,system,blocks,props,typeOf,entities,players,player,messages,set:(x,y,z,t)=>blocks.set(k(x,y,z),t),advance:n=>tick+=n,setTick:n=>tick=n};
}
function frontier(w,extra={}){
 const forms=[],answers=[];const notes=[],tells=[],gifts=[],bonuses=[];
 const f=createSurfaceFrontier({world:w.world,system:w.system,seed:SEED,resolve:id=>({id}),form:async(_p,title,body,rows)=>{forms.push({title,body,rows});return answers.shift();},
  notice:(_p,m)=>notes.push(m),tell:(_d,_l,m)=>tells.push(m),report:(...a)=>{throw a[1]??Error(a[0]);},
  give:(p,products,updates)=>{if(extra.full)return 'full';gifts.push(products);for(const [k,v] of Object.entries(updates))p.setDynamicProperty('hakkai:'+k,v);return 'ok';},
  kingdomReward:(site,name)=>{bonuses.push(name);return true;},blockedNear:extra.blockedNear??(()=>false),budget:extra.budget??5000});
 return {f,forms,answers,notes,tells,gifts,bonuses,answer:(...a)=>answers.push(...a)};
}
const run=(w,f,n,players=w.players)=>{for(let i=0;i<n;i++){w.advance(1);f.tick(w.system.currentTick);for(const p of players)f.playerTick(p,w.system.currentTick);}};

test('every 512-block region has one sky and one deep candidate, sea probes, and a three-mark code from six symbols',()=>{
 const seen=new Set();
 for(let gx=-3;gx<=3;gx++)for(let gz=-3;gz<=3;gz++){
  const c=regionCandidates(SEED,gx,gz);
  for(const s of [c.sky,c.deep,...c.sea]){assert.ok(s.x>=gx*REGION&&s.x<(gx+1)*REGION&&s.z>=gz*REGION&&s.z<(gz+1)*REGION,s.id);}
  assert.ok(Math.hypot(c.sky.x-c.deep.x,c.sky.z-c.deep.z)>=60);assert.equal(c.sea.length,5);
  seen.add(`${c.sky.x},${c.sky.z}`);
  const code=siteCode(SEED,c.sky.id);assert.equal(new Set(code).size,3);assert.ok(code.every(n=>n>=0&&n<6));
 }
 assert.ok(seen.size>40,'positions vary by region');
 assert.deepEqual(regionCandidates(SEED,2,-1),regionCandidates(SEED,2,-1),'deterministic');
 assert.notDeepEqual(regionCandidates(SEED,2,-1).sky,regionCandidates(hash32(999),2,-1).sky,'depends on the world seed');
});

test('only natural terrain may be replaced: builds, dungeons, coral, sculk, chests and bedrock are protected',()=>{
 for(const id of ['minecraft:stone','minecraft:deepslate','minecraft:diamond_ore','minecraft:deepslate_iron_ore','minecraft:sand','minecraft:gravel','minecraft:seagrass','minecraft:kelp','minecraft:tuff','minecraft:glow_lichen','minecraft:white_terracotta','minecraft:amethyst_cluster'])assert.ok(isNatural(id),id);
 for(const id of ['minecraft:cobblestone','minecraft:mossy_cobblestone','minecraft:oak_planks','minecraft:chest','minecraft:spawner','minecraft:brain_coral_block','minecraft:sculk','minecraft:sculk_shrieker','minecraft:bedrock','minecraft:deepslate_bricks','minecraft:rail','minecraft:torch','minecraft:white_wool','hakkai:watch_post',undefined])assert.ok(!isNatural(id),String(id));
 assert.equal(cellAction('sky','minecraft:air'),'place');assert.equal(cellAction('sky','minecraft:stone'),'protected');
 assert.equal(cellAction('seal','minecraft:water'),'place');assert.equal(cellAction('seal','minecraft:stone'),'keep');assert.equal(cellAction('seal','minecraft:oak_planks'),'protected');
 assert.equal(cellAction('carve','minecraft:lava'),'place');assert.equal(cellAction('carve','minecraft:air'),'keep');assert.equal(cellAction('carve','minecraft:rail'),'protected');
 assert.equal(cellAction('flood','minecraft:water'),'keep');assert.equal(cellAction('flood','minecraft:sand'),'place');assert.equal(cellAction('flood','minecraft:fire_coral'),'protected');
 assert.equal(cellAction('solid',undefined),'unloaded');
});

test('plans: sky islands with three records, two-way wind pads and a wind column; sea temple stays flooded; deep cavern is sealed',()=>{
 const sky=skyPlan(SEED,'sky:0:0',{x:100,y:200,z:100});
 assert.equal(sky.records.length,3);assert.equal(sky.pads.length,6);assert.ok(sky.cells.every(c=>c.mode==='sky'));
 for(const r of sky.records)assert.ok(sky.cells.some(c=>c.x===r.x&&c.y===r.y&&c.z===r.z&&c.type==='minecraft:lodestone'));
 for(const p of sky.pads)assert.ok(sky.cells.some(c=>c.x===p.at.x&&c.y===p.at.y&&c.z===p.at.z&&c.type==='minecraft:light_blue_stained_glass'),'pad block');
 assert.ok(!sky.cells.some(c=>c.x===sky.column.x&&c.z===sky.column.z),'the wind column is clear of island blocks');
 assert.equal(new Set(sky.cells.map(c=>`${c.x},${c.y},${c.z}`)).size,sky.cells.length);
 const sea=seaPlan(SEED,'sea:0:0',{x:0,y:40,z:0},(dx,dz)=>dx===0&&dz===0?3:0);
 assert.equal(sea.records.length,3);assert.ok(sea.cells.some(c=>c.mode==='flood'&&c.type==='minecraft:water'),'the interior is water, not air');
 assert.ok(!sea.cells.some(c=>c.type==='minecraft:air'));assert.equal(sea.cells.filter(c=>c.x===0&&c.z===0&&c.y<40).length,3,'foundation to the seabed');
 assert.ok(Math.max(...sea.cells.map(c=>c.y))<=47,'towers stay below the sea');
 const deep=deepPlan(SEED,'deep:0:0',{x:0,y:DEEP_Y,z:0},{x:12,y:64,z:0});
 const key=c=>`${c.x},${c.y},${c.z}`,carve=new Set(deep.cells.filter(c=>c.mode==='carve').map(key)),solid=new Set(deep.cells.filter(c=>c.mode!=='carve').map(key));
 // Every carved cell is enclosed: each neighbour is carved or a planned solid/seal.
 for(const c of deep.cells.filter(c=>c.mode==='carve'))for(const [ox,oy,oz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const n=`${c.x+ox},${c.y+oy},${c.z+oz}`;assert.ok(carve.has(n)||solid.has(n),`open at ${n}`);}
 assert.ok(deep.cells.filter(c=>c.mode==='seal').length>1000);assert.equal(deep.records.length,3);
 assert.deepEqual(deep.lift.surface,{x:12,y:64,z:0});assert.ok(deep.lift.arrival.y>DEEP_Y-8&&deep.lift.arrival.y<DEEP_Y);
 assert.ok(Math.min(...deep.cells.filter(c=>c.mode!=='surface').map(c=>c.y))>=-64+10,'well above bedrock');
});

test('challenge settings ask for about the same damage in every layer and scale from starter gear to the strongest gear',()=>{
 for(let level=0;level<4;level++){const hp=['sky','sea','deep'].map(k=>waveHealth(k,level));assert.ok(Math.max(...hp)-Math.min(...hp)<=10,`${level}: ${hp}`);}
 assert.deepEqual(['sky','sea','deep'].map(k=>[0,1,2,3].map(l=>waveHealth(k,l))),[[87,150,285,550],[88,150,284,549],[84,148,284,549]]);
 // Bedrock melee: ~2 hits/s per target. Iron sword 7 -> 14 DPS; netherite
 // Sharpness V ~15 -> 30 DPS; top Hakkai weapons ~50 -> 100 DPS.
 const seconds=(hp,dps)=>hp/dps;
 assert.ok(seconds(waveHealth('sky',0),14)<8,'starter: under 8 s of hitting');
 assert.ok(seconds(waveHealth('sky',1),14)<12);
 assert.ok(seconds(waveHealth('sky',3),100)>=5,'strongest gear still needs a real fight at 極限');
 assert.ok(seconds(waveHealth('sky',3),14)<45,'and 極限 is possible, slowly, with iron');
 assert.equal(boostAmp('sky',0,false),-1);assert.equal(boostAmp('deep',0,false),3);assert.equal(boostAmp('sea',3,true),42);
 assert.equal(FRONTIER_CHALLENGES.length,4);for(const k of ['sky','sea','deep'])assert.ok(FRONTIER_FOES[k].normal.length>=2);
});

test('approaching a sky candidate surveys only air, builds the islands in batches, then announces and indexes them',()=>{
 const w=fakeWorld(),{f,tells}=frontier(w,{budget:400});
 const c=regionCandidates(SEED,0,0).sky,p=w.player(c.x+30,65,c.z);
 run(w,f,40);
 const s=f.sites()['sky:0:0'];assert.ok(s,'the candidate is recorded');
 run(w,f,600);
 assert.equal(s.s,'ready');assert.equal(s.y,Math.max(SKY_MIN,64+60));
 const plan=sitePlan(SEED,s);for(const cell of plan.cells)assert.equal(w.typeOf(cell.x,cell.y,cell.z),cell.type);
 assert.ok(tells.some(m=>m.includes('風の浮島群が見つかりました')));
 assert.ok(f.isAnchor('minecraft:overworld',plan.altar));assert.ok(plan.records.every(r=>f.isAnchor('minecraft:overworld',r)));
 assert.ok(!f.isAnchor('minecraft:nether',plan.altar));
 assert.ok(readSites(w.props.get(SITES_KEY)).sites['sky:0:0'].s==='ready','saved');
});

test('a player build or village in the way moves the site; after four tries the place is skipped, never overwritten',()=>{
 const w=fakeWorld(),{f}=frontier(w);const c=regionCandidates(SEED,0,0).deep;w.player(c.x,65,c.z);
 // Someone's rail line crosses the whole deep layer at every position.
 const rails=(x,y,z)=>y===DEEP_Y-3&&Math.abs(x-c.x)<200?'minecraft:rail':undefined;
 const base=fakeWorld().typeOf;
 const v=fakeWorld({terrain:(x,y,z)=>rails(x,y,z)??base(x,y,z)});const g=frontier(v);v.player(c.x,65,c.z);
 run(v,g.f,400);const s=g.f.sites()['deep:0:0'];
 assert.equal(s.s,'skip');assert.equal(s.why,'protected');assert.equal(s.a,4);
 for(let x=c.x-80;x<c.x+80;x++)assert.equal(v.typeOf(x,DEEP_Y-3,c.z),'minecraft:rail','nothing replaced');
 const u=fakeWorld(),h=frontier(u,{blockedNear:()=>true});u.player(c.x,65,c.z);run(u,h.f,200);assert.equal(h.f.sites()['deep:0:0'].why,'village');
});

test('sea temples appear only in real open ocean, on the seabed, flooded inside, with a buoy and the tide blessing',()=>{
 const c=regionCandidates(SEED,0,0).sea;const target=c[0];
 const ocean=(x,z)=>Math.hypot(x-target.x,z-target.z)<60?'minecraft:deep_ocean':'minecraft:plains';
 const terrain=(x,y,z)=>{const o=Math.hypot(x-target.x,z-target.z)<60;if(o){if(y<=30)return y<=0?'minecraft:deepslate':y===30?'minecraft:sand':'minecraft:stone';return y<=SEA_LEVEL?'minecraft:water':'minecraft:air';}return y<=64?'minecraft:stone':'minecraft:air';};
 const w=fakeWorld({terrain,biome:ocean}),{f,tells}=frontier(w);const p=w.player(target.x,60,target.z);
 run(w,f,800);
 const s=f.sites()['sea:0:0'];assert.ok(s,`site for probe ${target.probe}`);assert.equal(s.s,'ready');assert.equal(s.y,31);
 const plan=sitePlan(SEED,s);
 assert.equal(w.typeOf(s.x,SEA_LEVEL,s.z),'minecraft:sea_lantern','buoy on the surface');
 assert.equal(w.typeOf(s.x+2,s.y+2,s.z+2),'minecraft:water','the hall stays water');
 assert.equal(w.typeOf(plan.altar.x,plan.altar.y,plan.altar.z),'minecraft:lodestone');
 p.isInWater=true;p.location={x:s.x+1,y:s.y+3,z:s.z+1};run(w,f,40);
 assert.ok(p.effects.some(e=>e[0]==='water_breathing')&&p.effects.some(e=>e[0]==='night_vision'));
 assert.ok(tells.some(m=>m.includes('潮騒の海底神殿')));
 // Plains probes are checked and remembered; a frozen ocean never gets one.
 const fw=fakeWorld({biome:()=> 'minecraft:frozen_ocean'}),g=frontier(fw);fw.player(target.x,60,target.z);run(fw,g.f,200);assert.equal(g.f.sites()['sea:0:0'],undefined);
});

test('deep caverns get a surface lift pad; the lifts move the player down and back up',async()=>{
 const w=fakeWorld(),{f,notes}=frontier(w);const c=regionCandidates(SEED,0,0).deep;const p=w.player(c.x,65,c.z);
 run(w,f,1200);const s=f.sites()['deep:0:0'];assert.equal(s.s,'ready');assert.ok(s.lift);
 const plan=sitePlan(SEED,s);
 assert.equal(w.typeOf(s.lift.x,s.lift.y,s.lift.z),'minecraft:lodestone');assert.equal(w.typeOf(s.x,DEEP_Y,s.z),'minecraft:air','carved');
 assert.match(w.typeOf(s.x+3,DEEP_Y-7,s.z+2),/deepslate_tiles/,'tiled floor');assert.equal(w.typeOf(s.x,DEEP_Y+8,s.z),'minecraft:deepslate','the ceiling rock is kept');
 await f.interact(p,s.lift);assert.deepEqual(p.teleports.at(-1),plan.lift.arrival);
 await f.interact(p,plan.lift.down);assert.deepEqual(p.teleports.at(-1),plan.lift.top);assert.match(notes.at(-1),/地表/);
});

test('records are personal; the altar needs all three marks in order, starts the chosen fight, and victory is shared',async()=>{
 const w=fakeWorld(),F=frontier(w);const {f}=F;const c=regionCandidates(SEED,0,0).sky;const p=w.player(c.x,65,c.z),q=w.player(c.x,65,c.z,'P2');
 run(w,f,800);const s=f.sites()['sky:0:0'],plan=sitePlan(SEED,s),code=siteCode(SEED,s.id);
 p.location={...plan.altar,y:plan.altar.y+1};q.location={...plan.altar,x:plan.altar.x+2,y:plan.altar.y+1};
 F.answer(0);await f.interact(p,plan.records[0]);assert.match(F.forms.at(-1).body,new RegExp(FRONTIER_KINDS.sky.symbols[code[0]]));
 F.answer(0);await f.interact(p,plan.altar);assert.ok(!F.forms.at(-1).rows.some(r=>/番人を呼ぶ/.test(r[0])),'needs three records');
 for(const i of [1,2]){F.answer(0);await f.interact(p,plan.records[i]);}
 assert.equal(readPersonal(p.getDynamicProperty('hakkai:'+PERSONAL_KEY)).sites[s.id].r,7);assert.equal(q.getDynamicProperty('hakkai:'+PERSONAL_KEY),undefined,'personal');
 // Wrong order.
 F.answer(0,code[1],code[0],code[2]);await f.interact(p,plan.altar);assert.match(F.notes.at(-1),/合いません/);assert.equal(f.battle(),undefined);
 F.answer(0,code[0],code[1],code[2],1);await f.interact(p,plan.altar);
 const b=f.battle();assert.ok(b);assert.equal(b.level,1);assert.equal(b.pending.length,3);
 run(w,f,200);assert.equal(w.entities.length,3);assert.ok(w.entities.every(e=>e.hasTag(FRONTIER_TAG)));
 const elite=w.entities.find(e=>e.typeId===FRONTIER_FOES.sky.elite&&/風の番人/.test(e.nameTag));assert.ok(elite);assert.deepEqual(elite.effects,[['health_boost',9]]);
 for(const e of w.entities){f.onDeath(e);e.isValid=false;}
 run(w,f,2);
 assert.equal(f.battle(),undefined);assert.equal(s.cl,1);assert.deepEqual(F.bonuses,['風の浮島群'],'first clear reports to the kingdom');
 assert.ok(F.tells.some(m=>m.includes(`国庫に届きました（+${KINGDOM_BONUS}）`)));
 assert.equal(readPersonal(q.getDynamicProperty('hakkai:'+PERSONAL_KEY)).sites[s.id].c,1,'a participant without records is credited');
 // Rewards: once each.
 F.answer(3);await f.interact(p,plan.altar);assert.deepEqual(F.forms.at(-1).rows.map(r=>r[0]),['刻印を合わせて番人を呼ぶ','§a宝物を受け取る','地上の三層探検（手帳）','閉じる']);
 f.claim(p,s);assert.deepEqual(F.gifts.at(-1),[...REWARDS.sky]);f.claim(p,s);assert.equal(F.gifts.length,1);assert.match(F.notes.at(-1),/ありません/);
});

test('a lost or abandoned fight stops and removes its creatures; a full inventory keeps the reward for later; all three layers give the milestone',async()=>{
 const w=fakeWorld(),F=frontier(w);const {f}=F;const c=regionCandidates(SEED,0,0).sky;const p=w.player(c.x,65,c.z);
 run(w,f,800);const s=f.sites()['sky:0:0'],plan=sitePlan(SEED,s);p.location={...plan.altar,y:plan.altar.y+1};
 f.start(p,s,plan,0);run(w,f,100);assert.equal(w.entities.length,2);
 w.entities[0].isValid=false;run(w,f,2);assert.equal(f.battle(),undefined);assert.ok(w.entities.every(e=>!e.isValid));assert.match(F.tells.at(-1),/見失った/);
 f.start(p,s,plan,0);run(w,f,80);p.location={x:0,y:65,z:0};run(w,f,700);assert.equal(f.battle(),undefined);assert.match(F.tells.at(-1),/いなくなった/);
 // Stray tagged creature after a reload is removed.
 const stray={isValid:true,id:'z',hasTag:t=>t===FRONTIER_TAG,remove(){this.isValid=false}};f.onLoad(stray);assert.equal(stray.isValid,false);
 // Milestone.
 const full=frontier(w,{full:true});
 const v={v:1,m:0,sites:{'sea:9:9':{r:7,c:1,w:1},'deep:9:9':{r:7,c:1,w:1},[s.id]:{r:7,c:1}}};p.setDynamicProperty('hakkai:'+PERSONAL_KEY,JSON.stringify(v));
 full.f.claim(p,s);assert.match(full.notes.at(-1),/空き/);assert.equal(readPersonal(p.getDynamicProperty('hakkai:'+PERSONAL_KEY)).sites[s.id].w,undefined);
 F.f.claim(p,s);assert.deepEqual(F.gifts.at(-1),[...REWARDS.sky,...MILESTONE]);assert.match(F.notes.at(-1),/三層の探検家/);assert.equal(readPersonal(p.getDynamicProperty('hakkai:'+PERSONAL_KEY)).m,1);
});

test('wind column lifts, pads carry to the next island, and falling under the islands is always caught',()=>{
 const w=fakeWorld(),{f}=frontier(w);const c=regionCandidates(SEED,0,0).sky;const p=w.player(c.x,65,c.z);
 run(w,f,800);const s=f.sites()['sky:0:0'],plan=sitePlan(SEED,s);
 p.location={x:plan.column.x+.5,y:66,z:plan.column.z+.5};p.effects=[];run(w,f,4);
 assert.ok(p.effects.some(([id,amp])=>id==='levitation'&&amp===14));
 p.location={x:plan.column.x+.5,y:plan.column.top+1,z:plan.column.z+.5};p.effects=[];run(w,f,4);
 assert.ok(p.effects.some(([id])=>id==='slow_falling'));assert.ok(p.knock.length>0,'pushed onto the island');
 const pad=plan.pads[0];p.knock=[];p.location={x:pad.at.x+.5,y:pad.at.y+1,z:pad.at.z+.5};run(w,f,60);
 assert.ok(p.knock.length>3,'carried by the wind');const [v]=p.knock.at(-1);
 assert.ok(Math.sign(v.x)===Math.sign(pad.to.x-p.location.x)||Math.abs(pad.to.x-p.location.x)<1);
 p.effects=[];p.location={x:s.x+5,y:150,z:s.z};p.velocity={x:0,y:-1.2,z:0};run(w,f,2);assert.ok(p.effects.some(([id])=>id==='slow_falling'));
 assert.equal(direction({x:0,z:0},{x:10,z:0}),'東');assert.equal(direction({x:0,z:0},{x:0,z:-10}),'北');
});

test('the journal lists nearby sites with direction, distance, state and personal progress',async()=>{
 const w=fakeWorld(),F=frontier(w);const c=regionCandidates(SEED,0,0).sky;const p=w.player(c.x+100,65,c.z);
 F.answer(0,0);await F.f.journal(p);
 assert.match(F.forms[0].body,/踏破した層：なし/);assert.ok(F.forms[0].rows.length>=10);assert.match(F.forms[0].rows[0][0],/予定地|調査中/);
 assert.match(F.forms[1].body,/場所：X/);
 const n=fakeWorld(),G=frontier(n);const q=n.player(0,65,0);q.dimension={id:'minecraft:nether'};G.answer(0);await G.f.journal(q);assert.match(G.forms[0].body,/オーバーワールド/);
});

test('main wires the three-layer exploration into ticks, block use, spawn and load guards, deaths, the guide book and the kingdom',async()=>{
 const fs=await import('node:fs');const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 for(const s of ['surfaceFrontierCache?.isAnchor(b.dimension.id,b.location)','surfaceFrontierCache.interact(p,at)','!surfaceFrontierCache?.isEnemy(e.entity)&&!darkDungeon.isSpawning()','!surfaceFrontierCache?.isEnemy(entity))kingdomDepths.onLoad(entity)','surfaceFrontierCache?.onLoad(entity)','surfaceFrontierCache?.onDeath(e.deadEntity)','surfaceFrontierSystem();','surfaceFrontierCache.journal(p)','§3地上の三層探検','kingdomReward:frontierReward','blockedNear:frontierBlocked','s.treasury=Math.min(TREASURY_MAX,s.treasury+KINGDOM_BONUS)'])assert.ok(src.includes(s),s);
 const {VILLAGE_GUIDE_CHAPTERS}=await import('../addons/hakkai/BehaviorPack/scripts/village_guide.js');const g=VILLAGE_GUIDE_CHAPTERS.find(([t])=>t==='地上の三層探検');assert.ok(g&&g[1].length<500);
});

test('the sky realm catches players who fall into the void and returns them to the last island they stood on',async()=>{
 const {createSkySafety,SKY_REALM,CATCH_Y}=await import('../addons/hakkai/BehaviorPack/scripts/sky_realm_safety.js');
 const notes=[],s=createSkySafety({notice:(_p,m)=>notes.push(m)});
 const p={id:'a',dimension:{id:SKY_REALM},location:{x:5,y:90,z:5},isOnGround:true,effects:[],teleports:[],teleport(to){this.teleports.push(to);this.location={...to};},addEffect(id){this.effects.push(id);}};
 s.tick(p,10);p.isOnGround=false;p.location={x:20,y:60,z:5};s.tick(p,12);assert.equal(p.teleports.length,0,'island-to-island falls are free');
 p.location={x:20,y:CATCH_Y-1,z:5};s.tick(p,14);assert.deepEqual(p.teleports[0],{x:5,y:90.2,z:5});assert.ok(p.effects.includes('slow_falling'));assert.match(notes[0],/受け止め/);
 p.isOnGround=false;p.location={x:20,y:10,z:5};s.tick(p,20);assert.equal(p.teleports.length,1,'cooldown');
 const o={...p,id:'b',dimension:{id:'minecraft:overworld'},teleports:[]};o.teleport=p.teleport;o.location={x:0,y:-100,z:0};s.tick(o,30);assert.equal(o.teleports.length,0,'other dimensions untouched');
 const src=(await import('node:fs')).readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');assert.ok(src.includes('else if(id===SKY_REALM)skySafety.tick(p,t)'));
});
