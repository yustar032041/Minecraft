// Kingdom management: member villages, census, daily economy, treasury,
// policy and construction orders. The charter (kingdom_charter.js) stays the
// name/home record; this ledger is reset whenever the charter changes.
//
// Economy uses the existing village stock (備蓄, 0..200 per village) as its one
// unit; the treasury (国庫, max 1000) is a kingdom-wide pool of the same unit.
// Every game day, each member village whose census is at most 2 days old
// produces stock from its residents' actual jobs (vanilla professions and
// village roles) and buildings, shaped by the national policy. A tax share and
// any overflow above 200 go to the treasury. The existing daily upkeep
// (1 stock per 3 villagers, charged by the village itself) is unchanged and
// shown as the food need: a village whose food output is below it is short of
// food and attracts no migrants. Villages with free beds and enough food draw
// migrants (handled by village_resettle.js).
//
// Writes are not transactional: a village ledger is written before the
// kingdom ledger, so a crash can lose a day's output, never duplicate it.

export const STATE_KEY='hakkai:kingdom_state_v1';
export const MEMBER_MAX=12,TREASURY_MAX=1000,TOWN_MAX=200,CENSUS_FRESH=2,CATCH_UP=7,MIGRANT_MAX=2,TRANSFER_LOSS=.1;
export const POLICIES=Object.freeze({
 balanced:{name:'均衡',food:1,craft:1,lore:1,machine:1,desc:'すべての仕事を同じに扱います。'},
 farming:{name:'農業重視',food:1.5,craft:.75,lore:1,machine:1,desc:'食糧の仕事×1.5、職人×0.75。新しい住民は空き職場が無いと物資係に。'},
 industry:{name:'工業重視',food:.75,craft:1.5,lore:1,machine:2,desc:'職人×1.5、加工機の生産×2、食糧×0.75。加盟村の軍船の工業段階+1。'},
 defense:{name:'防衛重視',food:.85,craft:.85,lore:.85,machine:1,desc:'生産×0.85。村の戦争で守り（防備）+1、新しい住民は空き職場が無いと守り手に。'}
});
export const TAX_RATES=Object.freeze([0,10,25]);
// Vanilla villager_v2 variants -> job group.
const FOOD=new Set([1,2,3,11]),CRAFT=new Set([4,8,9,10,12,13]),LORE=new Set([5,6,7]);
const ROLE_GROUP={artisan:'craft',builder:'craft',healer:'lore',guide:'lore',guard:'guard'};
export const PROFESSION_NAMES=['無職','農民','釣り人','羊飼い','矢師','司書','製図家','聖職者','防具鍛冶','武器鍛冶','道具鍛冶','肉屋','革細工師','石工','ニート'];
const int=(v,min,max)=>Number.isSafeInteger(v)?Math.max(min,Math.min(max,v)):min;
const num=(v,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):min;
export const memberKey=(dim,l)=>`town:${dim}:${Math.floor(l.x)}:${Math.floor(l.y)}:${Math.floor(l.z)}`;
export const charterSignature=c=>c?`${c.name}|${c.owner}|${c.dimension}|${c.bell.x},${c.bell.y},${c.bell.z}`:'';

export function jobGroup(variant,role){
 if(role&&ROLE_GROUP[role])return ROLE_GROUP[role];
 if(FOOD.has(variant))return 'food';if(CRAFT.has(variant))return 'craft';if(LORE.has(variant))return 'lore';
 return 'idle';
}
// villagers: [{variant, role, baby}] observed near the bell.
export function makeCensus({villagers=[],beds=0,works=0,machines=0,crops=0,level=0,goods=0,day=0,tick=0}){
 const c={day:int(day,0,1e9),tick:int(tick,0,Number.MAX_SAFE_INTEGER),pop:0,adults:0,babies:0,food:0,craft:0,lore:0,guard:0,idle:0,jobs:{},beds:int(beds,0,999),works:int(works,0,999),machines:int(machines,0,999),crops:int(crops,0,999),level:int(level,0,4),goods:int(Math.floor(goods),0,TOWN_MAX)};
 for(const v of villagers){
  c.pop++;if(v.baby){c.babies++;continue;}c.adults++;
  const g=jobGroup(v.variant,v.role);c[g]++;
  const name=v.role?`role:${v.role}`:String(int(v.variant,0,14));c.jobs[name]=(c.jobs[name]??0)+1;
 }
 return c;
}
// One day's output of a village (goods units, fractional).
export function production(c,policy='balanced'){
 const p=POLICIES[policy]??POLICIES.balanced;
 const food=(c.food+Math.min(16,c.crops)/8)*p.food;
 const craft=c.craft*p.craft+Math.min(8,c.machines)*.25*p.machine;
 const lore=c.lore*.5*p.lore;
 const upkeep=Math.max(1,Math.ceil(c.pop/3));
 return {food,craft,lore,total:food+craft+lore,upkeep,shortage:food<upkeep};
}

function fresh(charter){
 const home=charter?{key:memberKey(charter.dimension,charter.bell),dim:charter.dimension,x:charter.bell.x,y:charter.bell.y,z:charter.bell.z,name:'本拠',joined:0}:undefined;
 return {v:1,charter:charterSignature(charter),members:home?[home]:[],treasury:0,tax:10,policy:'balanced',day:-1,census:{},carry:{},yesterday:{},history:[],orders:[],nextOrder:1};
}
function validMember(m){return m&&typeof m.key==='string'&&typeof m.dim==='string'&&['x','y','z'].every(k=>Number.isSafeInteger(m[k]))&&m.key===memberKey(m.dim,m)&&typeof m.name==='string';}
export function readKingdomState(world,charter){
 if(!charter)return fresh(undefined);
 let s;try{const raw=world.getDynamicProperty(STATE_KEY);s=raw===undefined?undefined:JSON.parse(String(raw));}catch{s=undefined;}
 if(!s||s.v!==1||s.charter!==charterSignature(charter)||!Array.isArray(s.members))return fresh(charter);
 const f=fresh(charter),home=f.members[0];
 const members=[home,...s.members.filter(m=>validMember(m)&&m.key!==home.key)].slice(0,MEMBER_MAX);
 return {v:1,charter:f.charter,members,treasury:int(Math.floor(num(s.treasury,0,TREASURY_MAX)),0,TREASURY_MAX),tax:TAX_RATES.includes(s.tax)?s.tax:10,policy:POLICIES[s.policy]?s.policy:'balanced',day:Number.isSafeInteger(s.day)?s.day:-1,
  census:s.census&&typeof s.census==='object'?s.census:{},carry:s.carry&&typeof s.carry==='object'?s.carry:{},yesterday:s.yesterday&&typeof s.yesterday==='object'?s.yesterday:{},
  history:Array.isArray(s.history)?s.history.filter(x=>typeof x==='string').slice(-12):[],orders:Array.isArray(s.orders)?s.orders.filter(o=>o&&Number.isSafeInteger(o.id)&&typeof o.town==='string'):[],nextOrder:int(s.nextOrder,1,Number.MAX_SAFE_INTEGER)};
}
export function writeKingdomState(world,state){world.setDynamicProperty(STATE_KEY,JSON.stringify(state));}
export const memberOf=(state,key)=>state.members.find(m=>m.key===key);
export function addMember(state,town,name){
 const key=memberKey(town.d.id,town.l);if(memberOf(state,key))return 'exists';if(state.members.length>=MEMBER_MAX)return 'full';
 state.members.push({key,dim:town.d.id,x:Math.floor(town.l.x),y:Math.floor(town.l.y),z:Math.floor(town.l.z),name:String(name||`村${state.members.length}`).slice(0,16),joined:state.day});
 state.history.push(`${name||'村'}が国に加わった`);state.history=state.history.slice(-12);return 'ok';
}
export function removeMember(state,key){
 const i=state.members.findIndex(m=>m.key===key);if(i<=0)return i===0?'home':'missing';
 if(state.orders.some(o=>o.town===key))return 'orders';
 const [m]=state.members.splice(i,1);delete state.census[key];delete state.carry[key];delete state.yesterday[key];
 state.history.push(`${m.name}が国から離れた`);state.history=state.history.slice(-12);return 'ok';
}
export function recordCensus(state,key,census){if(memberOf(state,key))state.census[key]=census;}

// Advance the kingdom to `today`. readLedger(member)->data|undefined,
// writeLedger(member,data). Returns {days, report:[{key,total,tax,migrant}]}.
export function settleDays(state,today,{readLedger,writeLedger,report=()=>{}}){
 if(state.day<0){state.day=today;return {days:0,report:[]};}
 if(today<=state.day)return {days:0,report:[]};
 const from=Math.max(state.day+1,today-CATCH_UP+1),out=[];
 for(let day=from;day<=today;day++){
  const rows=[];
  for(const m of state.members){
   const c=state.census[m.key];
   if(!c)continue;
   // vNext 放置発展: 誰も訪れていない日でも、国勢が 7 日以内なら生産が 4 割で続く
   // （新鮮な国勢なら全生産。CATCH_UP の窓と同じ 7 日が期限）。
   const stale=day-c.day>CENSUS_FRESH,decay=stale?.4:1;
   if(day-c.day>CATCH_UP)continue;
   let data;try{data=readLedger(m);}catch(err){report('国の経済',err);continue;}if(!data||!Number.isFinite(data.goods))continue;
   const full=production(c,state.policy),pr={...full,food:full.food*decay,craft:full.craft*decay,lore:full.lore*decay,total:full.total*decay,upkeep:full.upkeep,shortage:full.shortage},carry=num(state.carry[m.key],0,1)+pr.total,whole=Math.floor(carry);
   const tax=Math.floor(whole*state.tax/100),keep=whole-tax,goods=Math.max(0,Math.floor(data.goods)),room=Math.max(0,TOWN_MAX-goods);
   const toTown=Math.min(room,keep),overflow=keep-toTown;
   // Migrants: free beds, food enough, every other day, at most 2 waiting.
   const waiting=int(data.kingdomMigrants,0,MIGRANT_MAX);
   const migrant=day%2===0&&c.beds>c.pop&&!pr.shortage&&(c.level>=1||goods>=20)&&waiting<MIGRANT_MAX?1:0;
   const next={...data,goods:goods+toTown,...(migrant?{kingdomMigrants:waiting+1}:{})};
   try{writeLedger(m,next);}catch(err){report('国の経済',err);continue;}
   state.carry[m.key]=carry-whole;
   state.treasury=Math.min(TREASURY_MAX,state.treasury+tax+overflow);
   state.yesterday[m.key]={day,food:+pr.food.toFixed(2),craft:+pr.craft.toFixed(2),lore:+pr.lore.toFixed(2),total:whole,tax,overflow,upkeep:pr.upkeep,shortage:pr.shortage,migrant};
   rows.push({key:m.key,total:whole,tax:tax+overflow,migrant});
  }
  out.push(...rows);
 }
 const days=today-state.day;state.day=today;
 for(const k of Object.keys(state.carry))if(!memberOf(state,k))delete state.carry[k];
 return {days,report:out};
}
// Move stock between the treasury and a member village. amount>0: treasury
// -> village; amount<0: village -> treasury. Other dimensions lose 10%.
export function transfer(state,member,amount,{readLedger,writeLedger,homeDim}){
 if(!memberOf(state,member?.key)||!Number.isSafeInteger(amount)||!amount)return {result:'invalid'};
 const data=readLedger(member);if(!data||!Number.isFinite(data.goods))return {result:'ledger'};
 const goods=Math.max(0,Math.floor(data.goods)),far=member.dim!==homeDim,loss=n=>far?Math.ceil(n*TRANSFER_LOSS):0;
 if(amount>0){
  if(state.treasury<amount)return {result:'treasury'};const arrive=amount-loss(amount);if(goods+arrive>TOWN_MAX)return {result:'full'};
  writeLedger(member,{...data,goods:goods+arrive});state.treasury-=amount;return {result:'ok',arrive,lost:amount-arrive};
 }
 const n=-amount;if(goods<n)return {result:'goods'};const arrive=n-loss(n);if(state.treasury+arrive>TREASURY_MAX)return {result:'full'};
 writeLedger(member,{...data,goods:goods-n});state.treasury+=arrive;return {result:'ok',arrive,lost:n-arrive};
}
// Kingdom industry for war ships: machines across fresh censuses.
export function kingdomIndustryTier(state,today){
 let machines=0;for(const m of state.members){const c=state.census[m.key];if(c&&today-c.day<=CENSUS_FRESH)machines+=c.machines;}
 const tier=machines>=12?3:machines>=4?2:0;
 return state.policy==='industry'&&tier?Math.min(4,tier+1):tier;
}
export function preferredRole(state){return state.policy==='defense'?'guard':state.policy==='farming'?'artisan':undefined;}

const jobText=c=>{const rows=Object.entries(c.jobs).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${k.startsWith('role:')?{guide:'案内人',healer:'手当て係',artisan:'物資係',guard:'守り手',builder:'建築係'}[k.slice(5)]??k:PROFESSION_NAMES[Number(k)]??k}${n}`);return rows.length?rows.join('・'):'なし';};
export function censusText(state,today,names=new Map()){
 const rows=[];let pop=0,seen=0,beds=0,stale=0;
 for(const m of state.members){
  const c=state.census[m.key],label=names.get(m.key)??m.name;
  if(!c){rows.push(`§7${label}：未調査（鐘の近くに行くと調べます）`);continue;}
  const age=Math.max(0,today-c.day);pop+=c.pop;beds+=c.beds;if(age<=CENSUS_FRESH)seen+=c.pop;else stale++;
  const pr=production(c,state.policy);
  rows.push(`§f${label}§r：住民${c.pop}（大人${c.adults}・子${c.babies}）ベッド${c.beds}${c.beds>c.pop?`（空き${c.beds-c.pop}）`:''}\n  仕事 ${jobText(c)}\n  食糧${c.food}・職人${c.craft}・学び${c.lore}・守り${c.guard}・無職${c.idle}｜加工機${c.machines}・畑${c.crops}${pr.shortage?'｜§c食糧不足§r':''}｜${age?`${age}日前の調査`:'今日の調査'}${age>CENSUS_FRESH?'§c（古いので生産なし）§r':''}`);
 }
 return `記録上の総人口 ${pop}人（${CENSUS_FRESH}日以内に確認 ${seen}人${stale?`・古い記録${stale}村`:''}）｜ベッド${beds}\n人口は各村の最後の調査の合計で、未読込の村の今の人数ではありません。\n\n${rows.join('\n')}`;
}
export function economyText(state,today,names=new Map()){
 const p=POLICIES[state.policy],rows=[];let total=0,tax=0;
 for(const m of state.members){
  const c=state.census[m.key],y=state.yesterday[m.key],label=names.get(m.key)??m.name;
  if(!c){rows.push(`§7${label}：未調査`);continue;}
  const pr=production(c,state.policy),fresh=today-c.day<=CENSUS_FRESH;
  if(fresh){total+=pr.total;tax+=pr.total*state.tax/100;}
  rows.push(`§f${label}§r：1日 +${pr.total.toFixed(1)}（食糧${pr.food.toFixed(1)}・職人${pr.craft.toFixed(1)}・学び${pr.lore.toFixed(1)}）消費${pr.upkeep}${pr.shortage?' §c食糧不足§r':''}${fresh?'':' §7（調査が古く停止中）§r'}${y?`\n  前回(${y.day}日目)：+${y.total}・国庫へ${y.tax+y.overflow}${y.migrant?'・移住者+1':''}`:''}`);
 }
 return `国庫 ${state.treasury}/${TREASURY_MAX}｜方針：${p.name}｜税 ${state.tax}%\n国全体の生産 1日約${total.toFixed(1)}（うち税${tax.toFixed(1)}）\n${p.desc}\n生産は毎日、各村の備蓄に入り（上限200、あふれた分と税は国庫へ）。村の消費（3人につき1）はこれまでどおり村で引かれます。\n\n${rows.join('\n')}`;
}
