// Kingdom construction: buildings ordered from the kingdom ledger and paid
// from the treasury, built block by block by a resident of the member
// village who walks to the site (village_path.js routes).
//
// A site is a 5x5 footprint on solid ground beside the ordering player,
// within the village. Only air and wild plants (grass, flowers, snow layer)
// may occupy the build volume; plants are cut when a block goes there.
// Anything else placed later pauses the work at that block until cleared;
// it is never overwritten. Cancelling refunds the unbuilt share.
import {createPathSearch,routeStep,standable} from './village_path.js';

export const WORKS=Object.freeze({
 house:{name:'住居',cost:40,height:4,desc:'板材の家。ベッド2台と灯り付き。村のベッドが2増え、住民が増やせます。'},
 workshop:{name:'作業場',cost:25,height:4,desc:'屋根付きの作業場に、選んだ職業ブロックを1つ置きます。空きの職場になり、新しい住民がその職業に就きます。'},
 tower:{name:'見張り塔',cost:30,height:7,desc:'石の塔と頂上の見張り台。村の守り評価+2（見張り台は鐘より3段以上高いとき）。'},
 farm:{name:'共同畑',cost:20,height:2,desc:'水路付きの畑8マスに小麦と灯り。村の畑が増え、食糧の生産が上がります。'},
 factory:{name:'工場',cost:40,height:6,desc:'鉄と銅の工場棟。動力組立機・高炉・燻製器・樽2個・煙突つき。村の機械の数に数えられ、工業の生産が上がります。'},
 hq:{name:'司令部',cost:35,height:5,desc:'石の司令部。戦図の台座（ロードストーン）と戦図の机、屋上の狼煙つき。村の守り評価+2、村の戦争は指揮点+2・防備+1。工場と同じく周囲24ブロックの敵の湧きを抑えます。'}
});
export const WORKSHOP_STATIONS=Object.freeze([
 ['minecraft:composter','コンポスター（農民）'],['minecraft:lectern','書見台（司書）'],['minecraft:smithing_table','鍛冶台（道具鍛冶）'],
 ['minecraft:blast_furnace','溶鉱炉（防具鍛冶）'],['minecraft:grindstone','砥石（武器鍛冶）'],['minecraft:stonecutter_block','石切台（石工）'],
 ['minecraft:fletching_table','矢細工台（矢師）'],['minecraft:barrel','樽（釣り人）'],['minecraft:smoker','燻製器（肉屋）'],['minecraft:loom','機織り機（羊飼い）'],
 ['minecraft:cartography_table','製図台（製図家）'],['minecraft:brewing_stand','醸造台（聖職者）'],['minecraft:cauldron','大釜（革細工師）']
]);
export const WORKS_PER_TOWN=1,WORKS_TOTAL=4,BUILD_INTERVAL=8,BUILD_REACH=6.5,WORK_STUCK=240,WORK_RETRY=600;
const AIRS=new Set(['minecraft:air','minecraft:cave_air','minecraft:void_air']);
const PLANT=/(short_grass|tall_grass|^minecraft:grass$|fern|dandelion|poppy|tulip|orchid|allium|bluet|daisy|cornflower|lily_of_the_valley|snow_layer|deadbush|pink_petals|leaf_litter)/;
export const clearable=id=>id!==undefined&&(AIRS.has(id)||PLANT.test(id));
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const adult=e=>{try{return !e.getComponent?.('minecraft:is_baby');}catch{return true;}};

export function worksBlueprint(kind,station='minecraft:composter'){
 const out=[],add=(x,y,z,type,states)=>out.push(states?{x,y,z,type,states}:{x,y,z,type});
 const ring=(y,type,skip=()=>false)=>{for(let x=0;x<5;x++)for(let z=0;z<5;z++)if((x===0||x===4||z===0||z===4)&&!skip(x,z))add(x,y,z,type);};
 const fill=(y,type)=>{for(let x=0;x<5;x++)for(let z=0;z<5;z++)add(x,y,z,type);};
 if(kind==='house'){
  fill(0,'minecraft:oak_planks');
  ring(1,'minecraft:oak_planks',(x,z)=>x===2&&z===0);
  // Beds face south (+z): foot at z=2, head at z=3.
  for(const x of [1,3]){add(x,1,2,'minecraft:bed',{direction:0,head_piece_bit:false});add(x,1,3,'minecraft:bed',{direction:0,head_piece_bit:true});}
  add(2,1,3,'minecraft:lantern');
  for(let x=0;x<5;x++)for(let z=0;z<5;z++)if((x===0||x===4||z===0||z===4)&&!(x===2&&z===0))add(x,2,z,(x===0||x===4)&&z===2||x===2&&z===4?'minecraft:glass':'minecraft:oak_planks');
  fill(3,'minecraft:oak_planks');
 }else if(kind==='workshop'){
  if(!WORKSHOP_STATIONS.some(([id])=>id===station))throw Error('invalid workstation');
  fill(0,'minecraft:stone_bricks');
  for(const y of [1,2])for(const [x,z] of [[0,0],[0,4],[4,0],[4,4]])add(x,y,z,'minecraft:oak_log');
  add(2,1,2,station);
  fill(3,'minecraft:oak_planks');
 }else if(kind==='tower'){
  for(let y=0;y<5;y++)for(let x=1;x<=3;x++)for(let z=1;z<=3;z++)if(!(x===2&&z===2))add(x,y,z,'minecraft:stone_bricks');
  for(let x=1;x<=3;x++)for(let z=1;z<=3;z++)add(x,5,z,'minecraft:stone_bricks');
  add(2,6,2,'hakkai:watch_post');
 }else if(kind==='farm'){
  ring(0,'minecraft:cobblestone');
  for(let x=1;x<=3;x++)for(let z=1;z<=3;z++)add(x,0,z,x===2&&z===2?'minecraft:water':'minecraft:farmland');
  for(let x=1;x<=3;x++)for(let z=1;z<=3;z++)if(!(x===2&&z===2))add(x,1,z,'minecraft:wheat');
  for(const [x,z] of [[0,0],[0,4],[4,0],[4,4]])add(x,1,z,'minecraft:lantern');
 }else if(kind==='factory'){
  // vNext 実物工場: 銅の壁と鉄の屋根。南（z=0）の中央が入口。内部に組立機・高炉・燻製器・樽。
  fill(0,'minecraft:polished_deepslate');
  for(let y=1;y<=3;y++)ring(y,'minecraft:cut_copper',(x,z)=>y<=2&&x===2&&z===0);
  add(2,1,1,'hakkai:assembler');add(1,1,1,'minecraft:blast_furnace');add(3,1,1,'minecraft:smoker');
  add(1,1,3,'minecraft:barrel');add(3,1,3,'minecraft:barrel');
  for(const [x,z] of [[1,1],[3,1],[1,3],[3,3]])add(x,3,z,'minecraft:lantern');
  for(let x=0;x<5;x++)for(let z=0;z<5;z++)add(x,4,z,'minecraft:iron_block');
  add(2,5,2,'minecraft:lightning_rod');
 }else if(kind==='hq'){
  // v2.3.2 革命戦争の司令部: 石の棟・戦図の台座（ロードストーン）と戦図の机・屋上の狼煙。南の中央が入口。
  for(let x=0;x<5;x++)for(let z=0;z<5;z++)if(!(x===2&&z===2))add(x,0,z,'minecraft:stone_bricks');
  add(2,0,2,'minecraft:lodestone');
  for(let y=1;y<=2;y++)ring(y,'minecraft:stone_bricks',(x,z)=>y<=2&&x===2&&z===0);
  add(2,1,2,'minecraft:cartography_table');
  for(const [x,z] of [[1,1],[3,1],[1,3],[3,3]])add(x,1,z,'minecraft:lantern');
  fill(3,'minecraft:smooth_stone');
  add(2,4,2,'minecraft:campfire');
 }else throw Error('invalid work');
 return out;
}
// The site corner for a player standing at `at` (the footprint is centred).
export const siteCorner=at=>({x:Math.floor(at.x)-2,y:Math.floor(at.y),z:Math.floor(at.z)-2});
export const siteCenter=c=>({x:c.x+2.5,y:c.y,z:c.z+2.5});
// typeAt(x,y,z)->id|undefined. Returns undefined when buildable, else a code.
export function siteIssue(typeAt,corner,kind,{bell,reach=24,orders=[]}={}){
 const w=WORKS[kind];if(!w)return 'kind';
 if(bell&&flat(siteCenter(corner),bell)>reach-3)return 'far';
 for(const o of orders)if(o.at&&Math.abs(o.at.x-corner.x)<7&&Math.abs(o.at.z-corner.z)<7&&Math.abs(o.at.y-corner.y)<8)return 'overlap';
 if(bell&&Math.abs(corner.x+2-bell.x)<=3&&Math.abs(corner.z+2-bell.z)<=3)return 'bell';
 for(let x=0;x<5;x++)for(let z=0;z<5;z++){
  const ground=typeAt(corner.x+x,corner.y-1,corner.z+z);if(ground===undefined)return 'unloaded';if(!standable(ground))return 'ground';
  for(let y=0;y<w.height;y++){const id=typeAt(corner.x+x,corner.y+y,corner.z+z);if(id===undefined)return 'unloaded';if(!clearable(id))return 'occupied';}
 }
}
export const ISSUE_TEXT={kind:'建物の種類が不明です',far:'村の鐘から離れすぎています',overlap:'別の建設予定地と重なっています',bell:'鐘のすぐそばには建てられません',unloaded:'予定地が読み込まれていません',ground:'5×5の足元すべてが固い地面である必要があります（水・溶岩・フェンス等は不可）',occupied:'予定地の空間に草花以外のブロックがあります'};

// getState()/saveState(state): kingdom ledger. townOf(member): loaded village
// object {key,d,l} or undefined. citizens(t), walk(e,dx,dz,up), resolve(id,states).
// claimed(): entity ids busy elsewhere (village rebuilding).
export function createKingdomWorks({now,getState,saveState,townOf,citizens,walk,resolve,tell=()=>{},report=()=>{},claimed=()=>new Set(),typeAt}){
 const workers=new Map(),notes=new Map();
 const blockType=typeAt??((d,x,y,z)=>{const p={x,y,z};if(!d.isChunkLoaded(p))return undefined;return d.getBlock(p)?.typeId;});
 function order(state,member,t,at,kind,station){
  if(!state.members.some(m=>m.key===member?.key))return {result:'member'};
  if(!WORKS[kind])return {result:'kind'};
  if(state.orders.filter(o=>o.town===member.key).length>=WORKS_PER_TOWN)return {result:'busy'};
  if(state.orders.length>=WORKS_TOTAL)return {result:'total'};
  const cost=WORKS[kind].cost;if(state.treasury<cost)return {result:'treasury',cost};
  const corner=siteCorner(at);
  const issue=siteIssue((x,y,z)=>blockType(t.d,x,y,z),corner,kind,{bell:t.l,reach:t.factoryVillage?60:24,orders:state.orders});
  if(issue)return {result:'site',issue};
  let blocks;try{blocks=worksBlueprint(kind,station).length;}catch{return {result:'kind'};}
  const o={id:state.nextOrder++,town:member.key,kind,station:kind==='workshop'?station:undefined,at:corner,i:0,total:blocks,paid:cost,state:'active'};
  state.treasury-=cost;state.orders.push(o);
  return {result:'ok',order:o};
 }
 function cancel(state,id){
  const i=state.orders.findIndex(o=>o.id===id);if(i<0)return {result:'missing'};
  const [o]=state.orders.splice(i,1);workers.delete(o.id);notes.delete(o.id);
  const refund=Math.floor(o.paid*(o.total-o.i)/o.total);state.treasury=Math.min(1000,state.treasury+refund);
  return {result:'ok',refund,order:o};
 }
 const goal=o=>{const c=siteCenter(o.at);return n=>{const d=flat({x:n.x+.5,z:n.z+.5},c);const inside=n.x>=o.at.x&&n.x<=o.at.x+4&&n.z>=o.at.z&&n.z<=o.at.z+4;return !inside&&d>=3.2&&d<=BUILD_REACH-.5&&Math.abs(n.y-o.at.y)<=3;};};
 function pickWorker(o,t,tried){
  const c=siteCenter(o.at),busy=claimed();for(const w of workers.values())if(w.entity)busy.add(w.entity.id);
  const list=(citizens(t)??[]).filter(e=>e?.isValid&&adult(e)&&!busy.has(e.id)&&!tried.has(e.id)&&flat(e.location,c)<48).sort((a,b)=>flat(a.location,c)-flat(b.location,c));
  const e=list[0];if(!e)return undefined;tried.add(e.id);
  return {entity:e,tried,since:now(),best:flat(e.location,c),progress:0,repaths:0,search:createPathSearch((x,y,z)=>blockType(t.d,x,y,z),e.location,goal(o),{maxNodes:1500,radius:48,toward:{x:o.at.x+2,y:o.at.y,z:o.at.z+2}})};
 }
 const once=(o,key,t,msg)=>{if(notes.get(o.id)===key)return;notes.set(o.id,key);tell(t,msg);};
 // Place the next block if possible. Returns a short status.
 function build(state,o,t){
  const plan=worksBlueprint(o.kind,o.station);
  if(o.i>=plan.length)return 'complete';
  const b=plan[o.i],pos={x:o.at.x+b.x,y:o.at.y+b.y,z:o.at.z+b.z},d=t.d;
  if(!d.isChunkLoaded(pos))return 'unloaded';
  const block=d.getBlock(pos);if(!block)return 'unloaded';
  if(block.typeId===b.type){o.i++;saveState(state);return 'recovered';}
  if(!clearable(block.typeId)){o.state='blocked';once(o,'blocked',t,`§e${WORKS[o.kind].name}の建設予定地にブロックがあり中断中（${pos.x}, ${pos.y}, ${pos.z}）。取り除くと再開します`);return 'blocked';}
  try{if(d.getEntities({location:{x:pos.x+.5,y:pos.y+.5,z:pos.z+.5},maxDistance:.9}).some(e=>e.isValid&&e.typeId!=='minecraft:item'))return 'occupied';}catch{return 'occupied';}
  o.state='active';
  o.i++;saveState(state);
  try{block.setPermutation(resolve(b.type,b.states));if(d.getBlock(pos)?.typeId!==b.type)throw Error('construction not confirmed');}
  catch(err){o.i--;saveState(state);report('国の建設',err);return 'failed';}
  try{d.spawnParticle('minecraft:villager_happy',{x:pos.x+.5,y:pos.y+1,z:pos.z+.5});}catch{}
  try{d.playSound(/glass/.test(b.type)?'dig.glass':/plank|log|bed/.test(b.type)?'dig.wood':'dig.stone',pos,{volume:.6});}catch{}
  return o.i>=plan.length?'complete':'placed';
 }
 function finish(state,o,t){
  const i=state.orders.findIndex(x=>x.id===o.id);if(i>=0)state.orders.splice(i,1);
  const member=state.members.find(m=>m.key===o.town);
  state.history.push(`${member?.name??'村'}に${WORKS[o.kind].name}が完成`);state.history=state.history.slice(-12);
  saveState(state);workers.delete(o.id);notes.delete(o.id);
  tell(t,`§a${WORKS[o.kind].name}が完成しました！（${member?.name??'村'}）`);
 }
 function tick(){
  const t=now();
  // Walking along routes every other tick.
  if(t%2===0)for(const w of workers.values()){if(!w.entity?.isValid||!w.route)continue;const dir=routeStep(w.route,w.entity.location);if(dir)try{walk(w.entity,dir.dx,dir.dz,dir.up);}catch{}}
  if(t%BUILD_INTERVAL)return;
  let state;try{state=getState();}catch(err){report('国の建設',err);return;}
  if(!state?.orders?.length){workers.clear();return;}
  for(const id of workers.keys())if(!state.orders.some(o=>o.id===id))workers.delete(id);
  for(const o of state.orders.slice()){
   try{
    const member=state.members.find(m=>m.key===o.town);if(!member)continue;
    const town=townOf(member);if(!town||!town.d.isChunkLoaded(o.at))continue;
    if(o.waitUntil&&t<o.waitUntil)continue;
    let w=workers.get(o.id);
    if(w&&!w.entity?.isValid)w=undefined;
    if(!w){w=pickWorker(o,town,new Set());if(!w){once(o,'nobody',town,`§e${WORKS[o.kind].name}を建てる村人が近くにいません`);continue;}workers.set(o.id,w);
     if(o.i===0&&notes.get(o.id)!=='started'){notes.set(o.id,'started');tell(town,`§a${member.name}で${WORKS[o.kind].name}の建設が始まりました（村人が建てます）`);}}
    const c=siteCenter(o.at),n=flat(w.entity.location,c),there=n<=BUILD_REACH&&Math.abs(w.entity.location.y-o.at.y)<=4;
    if(!there){
     if(w.search){const st=w.search.step(250);if(st==='found'){w.route={path:w.search.path,i:0};w.search=undefined;}else if(st==='none'){w.search=undefined;const next=pickWorker(o,town,w.tried);if(next)workers.set(o.id,next);else{workers.delete(o.id);o.waitUntil=t+WORK_RETRY;once(o,'unreachable',town,`§e${WORKS[o.kind].name}の予定地まで村人が歩いて行けません。道を作ると再開します`);}continue;}else continue;}
     if(!w.route){workers.delete(o.id);continue;}
     if(w.route.i>w.progress||n<w.best-.5){w.progress=w.route.i;w.best=Math.min(w.best,n);w.since=t;}
     else if(t-w.since>WORK_STUCK){if(w.repaths<1){w.repaths++;w.route=undefined;w.progress=0;w.since=t;w.search=createPathSearch((x,y,z)=>blockType(town.d,x,y,z),w.entity.location,goal(o),{maxNodes:1500,radius:48,toward:{x:o.at.x+2,y:o.at.y,z:o.at.z+2}});}else{const next=pickWorker(o,town,w.tried);if(next)workers.set(o.id,next);else{workers.delete(o.id);o.waitUntil=t+WORK_RETRY;}}}
     continue;
    }
    const res=build(state,o,town);
    if(res==='complete')finish(state,o,town);
    else if(res==='blocked')o.waitUntil=t+200;
   }catch(err){report('国の建設',err);}
  }
 }
 const claimedIds=()=>new Set([...workers.values()].map(w=>w.entity?.id).filter(Boolean));
 return {order,cancel,tick,claimed:claimedIds,workers};
}
