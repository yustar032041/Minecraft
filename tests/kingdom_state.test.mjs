import {test} from 'node:test';import assert from 'node:assert/strict';
import {readKingdomState,writeKingdomState,STATE_KEY,addMember,removeMember,memberOf,makeCensus,production,settleDays,transfer,kingdomIndustryTier,preferredRole,recordCensus,censusText,economyText,jobGroup,memberKey,MEMBER_MAX,TREASURY_MAX,POLICIES} from '../addons/hakkai/BehaviorPack/scripts/kingdom_state.js';

const charter={v:1,name:'風見の国',owner:'founder',dimension:'minecraft:overworld',bell:{x:0,y:80,z:0}};
function world(){const props=new Map();return {props,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v)};}
const town=(dim,x,z)=>({d:{id:dim},l:{x,y:70,z}});
const people=(spec)=>{const out=[];for(const [variant,n,extra] of spec)for(let i=0;i<n;i++)out.push({variant,...extra});return out;};

test('the kingdom ledger starts at the home bell, keeps up to 12 villages across worlds and resets with the charter',()=>{
 const w=world();let s=readKingdomState(w,charter);
 assert.equal(s.members.length,1);assert.equal(s.members[0].key,memberKey('minecraft:overworld',{x:0,y:80,z:0}));assert.equal(s.treasury,0);assert.equal(s.policy,'balanced');
 assert.equal(addMember(s,town('hakkai:realm_2',300,-40),'港村'),'ok');assert.equal(addMember(s,town('hakkai:realm_2',300,-40),'港村'),'exists');
 for(let i=0;i<MEMBER_MAX;i++)addMember(s,town('minecraft:overworld',1000+i*100,0),`村${i}`);
 assert.equal(s.members.length,MEMBER_MAX);assert.equal(addMember(s,town('minecraft:overworld',9999,0),'x'),'full');
 writeKingdomState(w,s);s=readKingdomState(w,charter);assert.equal(s.members.length,MEMBER_MAX);assert.equal(s.members[1].name,'港村');
 assert.equal(removeMember(s,s.members[0].key),'home');
 s.orders.push({id:1,town:s.members[1].key});assert.equal(removeMember(s,s.members[1].key),'orders');s.orders=[];
 assert.equal(removeMember(s,s.members[1].key),'ok');assert.equal(memberOf(s,memberKey('hakkai:realm_2',{x:300,y:70,z:-40})),undefined);
 writeKingdomState(w,s);
 const other=readKingdomState(w,{...charter,name:'別の国'});assert.equal(other.members.length,1,'a new charter starts a new ledger');
 w.props.set(STATE_KEY,'{broken');assert.equal(readKingdomState(w,charter).members.length,1);
});

test('census groups real jobs; production follows jobs, buildings and policy; food shortage is flagged',()=>{
 assert.deepEqual([1,2,3,11].map(v=>jobGroup(v)),['food','food','food','food']);
 assert.deepEqual([4,8,9,10,12,13].map(v=>jobGroup(v)),Array(6).fill('craft'));
 assert.deepEqual([5,6,7].map(v=>jobGroup(v)),['lore','lore','lore']);
 assert.equal(jobGroup(0),'idle');assert.equal(jobGroup(14),'idle');assert.equal(jobGroup(0,'artisan'),'craft');assert.equal(jobGroup(1,'guard'),'guard');
 const c=makeCensus({villagers:people([[1,3],[13,2],[5,1],[0,2],[0,1,{baby:true}],[0,1,{role:'guard'}]]),beds:12,crops:10,machines:4,level:2,goods:50,day:5});
 assert.deepEqual([c.pop,c.adults,c.babies,c.food,c.craft,c.lore,c.guard,c.idle],[10,9,1,3,2,1,1,2]);
 assert.equal(c.jobs['1'],3);assert.equal(c.jobs['role:guard'],1);
 const b=production(c,'balanced');
 // food 3+10/8=4.25, craft 2+4*.25=3, lore .5
 assert.equal(b.food,4.25);assert.equal(b.craft,3);assert.equal(b.lore,.5);assert.equal(b.total,7.75);assert.equal(b.upkeep,4);assert.equal(b.shortage,false);
 const f=production(c,'farming'),i=production(c,'industry'),d=production(c,'defense');
 assert.ok(f.food>b.food&&f.craft<b.craft);assert.ok(i.craft>b.craft&&i.food<b.food);assert.equal(i.craft,2*1.5+4*.25*2);assert.equal(d.food,b.food*.85);assert.equal(d.craft,2*.85+1);assert.ok(d.total<b.total);
 const hungry=makeCensus({villagers:people([[13,6],[0,3]])});assert.equal(production(hungry).shortage,true);
 // Balance: every policy keeps a mixed village above its own upkeep.
 for(const k of Object.keys(POLICIES))assert.ok(production(c,k).total>production(c,k).upkeep,k);
});

test('daily settlement pays each fresh village, taxes into the treasury, spills overflow, catches up 7 days at most and invites migrants',()=>{
 const w=world(),s=readKingdomState(w,charter);addMember(s,town('hakkai:realm_1',500,0),'森村');
 const home=s.members[0].key,forest=s.members[1].key;
 const ledgers=new Map([[home,{goods:190,level:1}],[forest,{goods:10,level:0}]]);
 const io={readLedger:m=>ledgers.get(m.key),writeLedger:(m,d)=>ledgers.set(m.key,d)};
 const rich=day=>makeCensus({villagers:people([[1,4],[13,4]]),beds:12,crops:16,day});
 recordCensus(s,home,rich(10));
 assert.equal(settleDays(s,10,io).days,0,'the first day only starts the clock');
 const r=settleDays(s,11,io);
 // food 4+16/8=6, craft 4 -> 10/day; tax 10% =1; keep 9: 190->199
 assert.equal(r.days,1);assert.equal(ledgers.get(home).goods,199);assert.equal(s.treasury,1);
 assert.equal(ledgers.get(forest).goods,10,'no census, no production');
 settleDays(s,12,io);
 // keep 9: room 1 -> 200, overflow 8 + tax 1 -> treasury 10
 assert.equal(ledgers.get(home).goods,200);assert.equal(s.treasury,10);
 assert.equal(ledgers.get(home).kingdomMigrants,1,'free beds, food enough, an even day');
 recordCensus(s,home,rich(13));settleDays(s,13,io);assert.equal(ledgers.get(home).kingdomMigrants,1,'every other day');
 settleDays(s,14,io);assert.equal(ledgers.get(home).kingdomMigrants,2);
 settleDays(s,15,io);recordCensus(s,home,rich(16));settleDays(s,16,io);assert.equal(ledgers.get(home).kingdomMigrants,2,'at most 2 waiting');
 assert.equal(s.yesterday[home].day,16);
 // Census older than 2 days: production stops (day 19+).
 let before=s.treasury;settleDays(s,18,io);assert.equal(s.treasury-before,10+10,'days 17 and 18 still count');
 before=s.treasury;settleDays(s,30,io);assert.equal(s.treasury,before,'no production from a census older than 2 days');
 // Tax 25% and the fractional carry: lore 3*.5=1.5/day -> 1,2,1.
 s.tax=25;ledgers.set(home,{goods:0,level:1});recordCensus(s,home,makeCensus({villagers:people([[5,3]]),beds:3,day:31}));
 const t0=s.treasury;settleDays(s,31,io);settleDays(s,32,io);settleDays(s,33,io);
 assert.equal(ledgers.get(home).goods,4);assert.equal(s.treasury,t0,'floor(1*25%)=0, floor(2*25%)=0');
 // Hungry villages draw no migrants.
 ledgers.set(home,{goods:50,level:2});recordCensus(s,home,makeCensus({villagers:people([[13,6]]),beds:20,day:34}));settleDays(s,34,io);assert.equal(ledgers.get(home).kingdomMigrants,undefined);
 assert.ok(s.treasury<=TREASURY_MAX);
});

test('catch-up is bounded and a ledger write failure loses the day instead of duplicating it',()=>{
 const w=world(),s=readKingdomState(w,charter);let goods=0,writes=0,fail=false;
 const io={readLedger:()=>({goods,level:1}),writeLedger:(_m,d)=>{writes++;if(fail)throw Error('save failed');goods=d.goods;},report:()=>{}};
 s.day=0;recordCensus(s,s.members[0].key,makeCensus({villagers:people([[13,10]]),day:100}));
 settleDays(s,100,io);assert.ok(writes<=7,'at most 7 days processed');
 const t=s.treasury;fail=true;recordCensus(s,s.members[0].key,makeCensus({villagers:people([[13,10]]),day:101}));settleDays(s,101,io);assert.equal(s.treasury,t,'no treasury credit without the village write');
});

test('distribution moves stock both ways with limits; other worlds lose 10% in transport',()=>{
 const w=world(),s=readKingdomState(w,charter);addMember(s,town('hakkai:realm_3',0,0),'遠村');s.treasury=100;
 const ledgers=new Map(s.members.map(m=>[m.key,{goods:190}]));const io={readLedger:m=>ledgers.get(m.key),writeLedger:(m,d)=>ledgers.set(m.key,d),homeDim:'minecraft:overworld'};
 assert.equal(transfer(s,s.members[0],25,io).result,'full');
 assert.deepEqual(transfer(s,s.members[0],10,io),{result:'ok',arrive:10,lost:0});assert.equal(ledgers.get(s.members[0].key).goods,200);assert.equal(s.treasury,90);
 assert.deepEqual(transfer(s,s.members[1],-50,io),{result:'ok',arrive:45,lost:5});assert.equal(s.treasury,135);assert.equal(ledgers.get(s.members[1].key).goods,140);
 assert.equal(transfer(s,s.members[1],500,io).result,'treasury');assert.equal(transfer(s,s.members[1],-500,io).result,'goods');
 assert.equal(transfer(s,{key:'nope'},10,io).result,'invalid');
});

test('kingdom industry for war ships, policy roles, and readable census/economy screens',()=>{
 const w=world(),s=readKingdomState(w,charter);
 assert.equal(kingdomIndustryTier(s,5),0);
 recordCensus(s,s.members[0].key,makeCensus({villagers:[],machines:5,day:5}));assert.equal(kingdomIndustryTier(s,5),2);
 s.policy='industry';assert.equal(kingdomIndustryTier(s,5),3);assert.equal(kingdomIndustryTier(s,9),0,'stale census');
 recordCensus(s,s.members[0].key,makeCensus({villagers:[],machines:12,day:9}));assert.equal(kingdomIndustryTier(s,9),4);
 assert.equal(preferredRole({policy:'defense'}),'guard');assert.equal(preferredRole({policy:'farming'}),'artisan');assert.equal(preferredRole({policy:'balanced'}),undefined);
 addMember(s,town('hakkai:realm_0',9,9),'空村');
 recordCensus(s,s.members[0].key,makeCensus({villagers:people([[1,2],[5,1],[0,1,{baby:true}]]),beds:6,day:9}));
 const text=censusText(s,10);assert.match(text,/記録上の総人口 4人/);assert.match(text,/農民2/);assert.match(text,/空村：未調査/);assert.match(text,/空き2/);
 const eco=economyText(s,10);assert.match(eco,/国庫 0\/1000/);assert.match(eco,/工業重視/);
});
