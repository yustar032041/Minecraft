// Seeded loot of the eight realms (八界の戦利品).
//
// Every barrel and reward roll draws from weighted pools with a random
// generator that the caller seeds from the world seed and the place (barrels)
// or from the battle (rewards), so each landmark, islet and relic holds its
// own different goods. Pure; exported for the generator, the relic runtime
// and the tests.
import {catalog} from './data.js';

// The realm's elements (shards, crystals, element drops and gear attributes).
export const REALM_ATTRS=Object.freeze([[0,3,18],[10,13,16],[2,12],[1,11,19],[4,17],[6,14],[5,8,15],[7,9]].map(a=>Object.freeze(a)));
// [weight, id, min, max, maxStack]
const COMMON=Object.freeze([
 [6,'minecraft:bread',4,10,64],[4,'minecraft:cooked_beef',3,8,64],[3,'minecraft:golden_carrot',2,6,64],
 [5,'minecraft:torch',8,24,64],[4,'minecraft:arrow',8,24,64],[6,'minecraft:iron_ingot',3,9,64],
 [4,'minecraft:gold_ingot',2,6,64],[4,'minecraft:copper_ingot',6,16,64],[4,'minecraft:coal',6,16,64],
 [3,'minecraft:redstone',6,16,64],[3,'minecraft:lapis_lazuli',4,12,64],[4,'minecraft:emerald',2,6,64],
 [5,'minecraft:experience_bottle',3,8,64],[2,'minecraft:string',3,8,64],[2,'minecraft:leather',2,6,64],
 [2,'minecraft:amethyst_shard',4,12,64],[3,'hakkai:trail_ration',2,4,64],[2,'hakkai:bandage',1,3,64],
 [2,'hakkai:camp_stew',1,2,64],[3,'hakkai:chronicle_fragment',1,2,64]
]);
const FLAVOUR=Object.freeze([
 [[4,'minecraft:honey_bottle',1,3,16],[3,'minecraft:oak_sapling',2,4,64],[3,'minecraft:wheat_seeds',6,16,64]],
 [[4,'minecraft:book',2,5,64],[3,'minecraft:moss_block',4,10,64],[3,'minecraft:spruce_log',8,16,64]],
 [[4,'minecraft:gold_nugget',8,24,64],[3,'minecraft:rabbit_foot',1,2,64],[3,'minecraft:cactus',4,8,64]],
 [[4,'minecraft:blue_ice',2,6,64],[4,'minecraft:cooked_salmon',3,8,64],[2,'minecraft:packed_ice',6,12,64]],
 [[4,'minecraft:raw_copper',6,14,64],[3,'minecraft:lightning_rod',1,3,64],[3,'minecraft:copper_block',1,3,64]],
 [[4,'minecraft:glow_ink_sac',2,6,64],[4,'minecraft:glow_berries',4,10,64],[2,'minecraft:glow_lichen',4,8,64]],
 [[4,'minecraft:feather',6,14,64],[3,'minecraft:phantom_membrane',1,3,64],[3,'minecraft:white_wool',4,8,64]],
 [[4,'minecraft:clock',1,2,64],[3,'minecraft:amethyst_block',2,4,64],[3,'minecraft:copper_ingot',8,16,64]]
]);
const RARE=Object.freeze([
 [6,'minecraft:diamond',1,3,64],[4,'minecraft:golden_apple',1,2,64],[4,'minecraft:ender_pearl',2,4,16],
 [3,'minecraft:name_tag',1,1,64],[2,'minecraft:saddle',1,1,1],[2,'minecraft:netherite_scrap',1,1,64],
 [3,'minecraft:emerald_block',1,2,64]
]);
const EPIC=Object.freeze([[4,'minecraft:netherite_scrap',1,2,64],[2,'minecraft:enchanted_golden_apple',1,1,64],[2,'minecraft:totem_of_undying',1,1,1],[4,'minecraft:diamond',3,6,64]]);
// Loot grades. rolls: [min,max] draws; rare/epic/gear: chance per draw.
// apple: [確率, 最小, 最大] … 金のリンゴ。gapple: 確率 … エンチャントされた金のリンゴ（1個）。
// （v9.1.0 樽ごとに必ず1回ずつ抽選する。レア枠・特上枠の分とは別）
export const LOOT_GRADES=Object.freeze({
 cache:Object.freeze({rolls:[3,5],rare:.05,epic:0,gear:0,crystal:0,apple:[.3,1,2],gapple:.01,name:'浮き小島の物資'}),
 seal:Object.freeze({rolls:[3,4],rare:.12,epic:0,gear:0,crystal:0,apple:[.35,1,2],gapple:.015,name:'封印の報酬'}),
 landmark:Object.freeze({rolls:[7,10],rare:.18,epic:.01,gear:.05,crystal:.08,apple:[.5,1,3],gapple:.02,name:'名所の物資'}),
 relic:Object.freeze({rolls:[12,16],rare:.26,epic:.04,gear:.08,crystal:.12,apple:[.75,2,4],gapple:.03,name:'大遺構の宝物庫'}),
 guardian:Object.freeze({rolls:[5,7],rare:.22,epic:.03,gear:.07,crystal:.12,apple:[.6,1,3],gapple:.02,name:'番人の宝物'})
});
export const BARREL_SLOTS=27;
// 野良の樽（構造物の宝物庫ではない、そこらへんの樽）の中身の等級。
// まれに大遺構級（relic）・よく名所級（landmark）、それ以外はいつもの小さな物資。
export function wildBarrelGrade(u){
 if(!(u>=0&&u<1))return 'cache';
 return u<.12?'relic':u<.45?'landmark':'cache';
}
const realmGear=Object.freeze(REALM_ATTRS.map(a=>Object.freeze({
 low:Object.freeze(catalog.filter(g=>g.rank===1&&a.includes(g.a)).map(g=>`hakkai:${g.id}`)),
 high:Object.freeze(catalog.filter(g=>g.rank===2&&a.includes(g.a)).map(g=>`hakkai:${g.id}`))
})));
export const gearPool=(r,high=false)=>realmGear[r]?.[high?'high':'low']??[];
function pick(pool,u){
 const total=pool.reduce((s,e)=>s+e[0],0);let x=u*total;
 for(const e of pool){x-=e[0];if(x<0)return e;}
 return pool[pool.length-1];
}
// rand(i) -> [0,1). bonus: extra draws (difficulty, hazards). Returns
// [[id,count],...], at most BARREL_SLOTS stacks, each within its stack size.
export function rollLoot(r,grade,rand,bonus=0){
 const G=LOOT_GRADES[grade];if(!G||!Number.isInteger(r)||r<0||r>7)throw Error('invalid loot');
 const attrs=REALM_ATTRS[r],stacks=new Map(),order=[];let k=0;const u=()=>{const v=rand(k++);return Number.isFinite(v)?Math.min(.999999,Math.max(0,v)):0;};
 const add=(id,n,max)=>{if(!stacks.has(id)){stacks.set(id,{n:0,max});order.push(id);}const s=stacks.get(id);s.n=Math.min(s.max*3,s.n+n);};
 const span=(a,b)=>a+Math.floor(u()*(b-a+1));
 const draws=span(G.rolls[0],G.rolls[1])+Math.max(0,Math.floor(bonus));
 // Every grade carries the realm's own shards.
 add(`hakkai:shard_${attrs[Math.floor(u()*attrs.length)]}`,span(3,6),64);
 for(let i=0;i<draws;i++){
  const roll=u();
  if(roll<G.epic){const e=pick(EPIC,u());add(e[1],span(e[2],e[3]),e[4]);continue;}
  if(roll<G.epic+G.gear){const pool=gearPool(r,grade==='relic'&&u()<.35);if(pool.length){add(pool[Math.floor(u()*pool.length)],1,1);continue;}}
  if(roll<G.epic+G.gear+G.crystal){add(`hakkai:crystal_${attrs[Math.floor(u()*attrs.length)]}`,1,64);continue;}
  if(roll<G.epic+G.gear+G.crystal+G.rare){const e=pick(RARE,u());add(e[1],span(e[2],e[3]),e[4]);continue;}
  if(u()<.3){const e=pick(FLAVOUR[r],u());add(e[1],span(e[2],e[3]),e[4]);continue;}
  if(u()<.15){add(`hakkai:drop_element_${attrs[Math.floor(u()*attrs.length)]}`,span(1,3),64);continue;}
  const e=pick(COMMON,u());add(e[1],span(e[2],e[3]),e[4]);
 }
 // 金のリンゴと、低い確率でエンチャントされた金のリンゴ（前の抽選の並びは変えない）
 if(u()<G.apple[0])add('minecraft:golden_apple',span(G.apple[1],G.apple[2]),64);
 if(u()<G.gapple)add('minecraft:enchanted_golden_apple',1,64);
 const out=[];
 for(const id of order){let {n,max}=stacks.get(id);while(n>0&&out.length<BARREL_SLOTS){const c=Math.min(n,max);out.push([id,c]);n-=c;}}
 return out;
}
// Fill a container (setItem(slot, ItemStack)) with a roll, spreading the
// stacks over the slots by the same random generator.
export function barrelSlots(items,rand){
 const slots=Array.from({length:BARREL_SLOTS},(_,i)=>i);
 for(let i=slots.length-1;i>0;i--){const j=Math.floor(Math.min(.999999,Math.max(0,rand(1000+i)))*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]];}
 return items.slice(0,BARREL_SLOTS).map((it,i)=>[slots[i],it[0],it[1]]);
}
// Every item id any roll can produce (for reference audits and tests).
export function lootIds(){
 const ids=new Set();
 for(const pool of [COMMON,RARE,EPIC,...FLAVOUR])for(const e of pool)ids.add(e[1]);
 for(let r=0;r<8;r++){for(const a of REALM_ATTRS[r]){ids.add(`hakkai:shard_${a}`);ids.add(`hakkai:crystal_${a}`);ids.add(`hakkai:drop_element_${a}`);}for(const id of [...gearPool(r),...gearPool(r,true)])ids.add(id);}
 return [...ids].sort();
}
