// 戦争で兵が実際に銃を撃つ（v7.2.3）。
// 村の戦争・九世界戦争・領土戦の部隊（battleInfo().units()）を使う。
// 侵略者・各軍の兵、村人、軍船の乗組員が、射程内で見えている敵に向けて撃つ。
// 銃声・発射炎・弾道はプレイヤーの銃と同じ演出（worldShotFx）。
// ・味方は撃たない。村人と同盟側はプレイヤーを撃たない。
// ・壁の向こうは撃たない（ブロックで視線が切れていれば撃たない）。
// ・兵の銃は演出用で、アイテムは持たせない（倒しても銃は落ちない）。
import {WAR_GUNS} from './war_firearms.js';

export const GUNNER_INTERVAL=5;
// 兵の銃は、プレイヤーの銃より弱く・遅く・少し外れる。
export const NPC_DAMAGE_SCALE=Object.freeze({player:.35,unit:.55});
export const NPC_HIT_CHANCE=.72,NPC_MAX_RANGE=24,NPC_SHOOTERS_PER_ROUND=10;

const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0)/4294967296;};
// 兵の種類と陣営から銃を決める（同じ兵はいつも同じ銃）。
export function npcGun(entity,side,faction){
 const id=String(entity?.id??''),type=String(entity?.typeId??''),r=hash(id+type);
 if(type==='minecraft:villager'||type==='minecraft:villager_v2')return r<.6?'hakkai:war_pistol':r<.9?'hakkai:war_rifle':'hakkai:war_shotgun';
 if(type==='hakkai:war_duelist'){let rank=0;try{rank=entity.getProperty?.('hakkai:rank')??0;}catch{}return rank>=2?(r<.5?'hakkai:war_sniper':'hakkai:war_cannon'):rank===1?'hakkai:war_machine_gun':'hakkai:war_rifle';}
 if(faction==='raiders'||type==='minecraft:pillager'||type==='minecraft:vindicator'||type==='minecraft:evoker')return r<.4?'hakkai:war_rifle':r<.7?'hakkai:war_shotgun':r<.9?'hakkai:war_pistol':'hakkai:war_machine_gun';
 if(faction==='alliance'||side==='b')return r<.5?'hakkai:war_rifle':r<.85?'hakkai:war_pistol':'hakkai:war_shotgun';
 return r<.45?'hakkai:war_rifle':r<.75?'hakkai:war_pistol':r<.92?'hakkai:war_shotgun':'hakkai:war_machine_gun';
}
const valid=e=>{try{return !!e?.isValid;}catch{return false;}};
const eye=e=>{try{return e.getHeadLocation();}catch{const l=e.location;return {x:l.x,y:l.y+1.5,z:l.z};}};
const chest=e=>{const l=e.location;return {x:l.x,y:l.y+(e.typeId==='minecraft:player'?1.2:1),z:l.z};};

export function setupWarGunners({system,battles=()=>[],shotFx=()=>{},random=Math.random,report=()=>{}}){
 const ready=new Map();let round=0;
 function sight(d,from,to,dist){
  try{const v={x:to.x-from.x,y:to.y-from.y,z:to.z-from.z},n=Math.hypot(v.x,v.y,v.z)||1;
   const hit=d.getBlockFromRay(from,{x:v.x/n,y:v.y/n,z:v.z/n},{maxDistance:Math.max(.5,dist-.6),includeLiquidBlocks:false,includePassableBlocks:false});
   return !hit;}catch{return false;}
 }
 function fire(d,shooter,target,gunId,gun,isPlayer,t){
  const from=eye(shooter),to=chest(target),dist=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
  const hit=random()<NPC_HIT_CHANCE;
  // 外れたときは少しずれた所へ撃つ。
  const aim=hit?to:{x:to.x+(random()-.5)*2.4,y:to.y+(random()-.3)*1.6,z:to.z+(random()-.5)*2.4};
  const v={x:aim.x-from.x,y:aim.y-from.y,z:aim.z-from.z};
  try{shooter.lookAt?.(to);}catch{}
  shotFx(d,gunId,{origin:from,direction:v,distance:dist,target:hit?target:undefined,blocked:!hit});
  if(!hit)return false;
  const pellets=Math.max(1,gun.pellets),scale=isPlayer?NPC_DAMAGE_SCALE.player:NPC_DAMAGE_SCALE.unit;
  const amount=Math.max(1,Math.round(gun.damage*pellets*scale*(gun.pellets>1?.7:1)));
  try{target.applyDamage(amount,{cause:'projectile',damagingEntity:shooter});}catch{try{target.applyDamage(amount);}catch{}}
  return true;
 }
 function tick(t){
  let list;try{list=battles();}catch(err){report('兵の射撃',err);return;}
  if(!Array.isArray(list)||!list.length){if(ready.size>256)ready.clear();return;}
  round++;let shots=0;
  for(const info of list){
   let units=[];try{units=(info.units?.()??[]).filter(u=>valid(u.entity));}catch{continue;}
   if(!units.length)continue;
   const d=units[0].entity.dimension;
   // 毎回同じ兵から撃たないよう、順番をずらす。
   const order=units.map((u,i)=>units[(i+round)%units.length]);
   for(const u of order){
    if(shots>=NPC_SHOOTERS_PER_ROUND)return;
    const e=u.entity,gunId=npcGun(e,u.side,u.faction),gun=WAR_GUNS[gunId];if(!gun)continue;
    if(t<(ready.get(e.id)??0))continue;
    const range=Math.min(NPC_MAX_RANGE,gun.range),from=e.location;
    let best,bestD=Infinity,bestPlayer=false;
    for(const o of units){if(o.side===u.side||!valid(o.entity)||o.entity.dimension?.id!==e.dimension?.id)continue;const l=o.entity.location,dd=Math.hypot(l.x-from.x,l.y-from.y,l.z-from.z);if(dd<bestD&&dd<=range){best=o.entity;bestD=dd;bestPlayer=false;}}
    // 攻める側（a）は、敵対しているプレイヤーも狙う。同盟側・村人はプレイヤーを撃たない。
    if(u.side==='a')try{for(const p of info.hostilePlayers?.(u.faction)??[]){if(!valid(p)||p.dimension?.id!==e.dimension?.id)continue;const l=p.location,dd=Math.hypot(l.x-from.x,l.y-from.y,l.z-from.z);if(dd<bestD&&dd<=range){best=p;bestD=dd;bestPlayer=true;}}}catch{}
    if(!best||bestD<2.2)continue; // 目の前の相手は殴り合いにまかせる
    if(!sight(d,eye(e),chest(best),bestD)){ready.set(e.id,t+20);continue;}
    try{fire(d,e,best,gunId,gun,bestPlayer,t);}catch(err){report('兵の射撃',err);}
    shots++;
    // 次に撃てるまで：銃の連射間隔の約3倍＋ばらつき（撃ちっぱなしにしない）。
    ready.set(e.id,t+Math.max(20,gun.delay*3)+Math.floor(random()*20));
   }
  }
 }
 return {tick,clear:()=>ready.clear()};
}
