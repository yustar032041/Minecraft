import {EntityDamageCause,GameMode,Difficulty} from '@minecraft/server';
import {planRollSegment} from './combat_roll.js';
import {setHint,peekHint,hasTrait} from './combat_hints.js';

// 武人（hakkai:war_duelist）：プレイヤーと同じ骨格・同じ action/art の動きで
// 武器を振るう人型の敵。移動はネイティブ AI、攻撃・構え・怯み・足さばきは
// このスクリプトが担当する（ネイティブの攻撃力は 0）。
// 階級 rank：0 兵 / 1 隊長 / 2 将軍。武器 arms：0 剣 / 1 斧 / 2 槍 / 3 大槌 / 4 扇。
//
// 「本物のプレイヤーのように」戦う：
// ・スタミナを使って攻撃・ロール・盾受けをし、切れると下がって息を整える。
// ・こちらの振りかぶりを見てロールで避ける／盾を構える／ガードする。連撃を受け続けるとロールで抜ける。
// ・持ち物（装備一式 kit）：主武器と副武器を間合いで持ち替え、遠ければ弓を射る。
//   煙玉・焙烙玉を投げ、体力が減ると下がって回復薬を飲む（打たれると中断）。将軍は身代わりの護符を1回使う。
// ・こちらが体勢崩れ（player_poise）なら、すかさず致命の一撃（1.5倍）を狙う。
// ・技ごとに特徴（combat_traits.js の FOE_TRAITS）：危（ガード不可）・溜め外し・追尾・突き・下段・強靭など。
export const DUELIST_TYPE='hakkai:war_duelist';
export const DUELIST_ARMS=Object.freeze(['剣','斧','槍','大槌','扇']);
export const DUELIST_RANKS=Object.freeze(['兵','隊長','将軍']);
export const DUELIST_ALLY_TAG='hakkai_duelist_war'; // 村の戦争の兵（村人も狙う）
const KIT_TAG='hakkai_kit_';
const BASE=[9,14,19],POISE=[18,45,110],GUARD=[.15,.3,.35],INTERRUPT=[7,13,22],ROLL=[.35,.5,.65];
export const DUELIST_STAMINA=Object.freeze({max:100,regen:.6,roll:25,attack:10,heavy:18,block:12});
const F=Object.freeze;
const st=(o)=>F({shape:'arc',reach:3.2,cone:.4,damage:1,...o});
// 技：min〜max の間合いで選ぶ。windup は最初の命中までの tick（構えを見せる時間）。
// steps[].at は最初の命中からの相対 tick。dash は命中2tick前の踏み込み。traits は技の特徴。
export const DUELIST_PATTERNS=F({
 0:F([
  F({id:'sword_triple',name:'三連斬',min:0,max:3.4,windup:10,pose:'duelist_windup_sweep',cooldown:50,traits:F(['combo','tracking']),steps:[st({anim:'action_cut_a'}),st({at:8,anim:'action_cut_b',dash:{f:.35}}),st({at:16,anim:'action_spin',shape:'ring',reach:3.4,damage:1.3,rank:1})]}),
  F({id:'sword_lunge',name:'踏み込み突き',min:3,max:7.5,windup:14,pose:'duelist_windup_thrust',cooldown:70,traits:F(['thrust','quick']),steps:[st({anim:'art_dash_thrust',shape:'thrust',reach:3.2,cone:.8,damage:1.3,dash:{f:1}})]}),
  F({id:'sword_iai',name:'居合',min:0,max:4.6,windup:22,pose:'duelist_windup_sweep',heavy:true,rank:1,cooldown:120,traits:F(['unblockable','feint']),steps:[st({anim:'art_iai',reach:4.6,cone:.2,damage:2})]}),
  F({id:'sword_swallow',name:'燕返し',min:0,max:3.6,windup:8,pose:'duelist_windup_sweep',rank:2,cooldown:90,traits:F(['quick','bleed','tracking']),steps:[st({anim:'art_follow_x',cone:.1}),st({at:6,anim:'art_follow_x',cone:.1,damage:1.2}),st({at:14,anim:'art_spin_2',shape:'ring',reach:3.8,damage:1.4})]}),
  F({id:'sword_stance',name:'見切り構え',min:0,max:3.2,windup:30,pose:'duelist_guard',rank:1,cooldown:160,stance:true,traits:F(['riposte']),steps:[st({anim:'art_iai',reach:3.6,cone:.3,damage:1.2})]})
 ]),
 1:F([
  F({id:'axe_split',name:'叩き割り',min:0,max:3.2,windup:18,pose:'duelist_windup_heavy',heavy:true,cooldown:80,traits:F(['heavy','guardbreak']),steps:[st({anim:'art_overhead',reach:3,cone:.5,damage:1.8}),st({at:2,anim:'art_overhead',shape:'ring',reach:2.6,damage:.6})]}),
  F({id:'axe_wheel',name:'回転斬り',min:0,max:3.4,windup:12,pose:'duelist_windup_sweep',cooldown:70,traits:F(['armor','combo']),steps:[st({anim:'art_spin_2',shape:'ring',reach:3.2}),st({at:8,anim:'art_spin_2',shape:'ring',reach:3.2,rank:1})]}),
  F({id:'axe_charge',name:'突撃割り',min:3,max:8,windup:14,pose:'duelist_windup_heavy',cooldown:90,traits:F(['armor','knock']),steps:[st({anim:'art_dash_cleave',reach:3.4,damage:1.5,dash:{f:1},knock:1})]}),
  F({id:'axe_feint',name:'偽り斬り',min:0,max:3.4,windup:12,pose:'duelist_windup_heavy',heavy:true,rank:1,cooldown:110,traits:F(['feint','guardbreak']),steps:[st({anim:'art_overhead',reach:3.2,cone:.4,damage:1.6})]})
 ]),
 2:F([
  F({id:'spear_triple',name:'三段突き',min:1.5,max:5.2,windup:12,pose:'duelist_windup_thrust',cooldown:60,traits:F(['thrust','tracking']),steps:[0,6,12].map((at,i)=>st({at,anim:'action_lunge',shape:'thrust',reach:5,cone:.85,damage:i===2?1.3:.9,rank:i===2?1:0}))}),
  F({id:'spear_meteor',name:'流星突き',min:4,max:9.5,windup:16,pose:'duelist_windup_thrust',cooldown:80,traits:F(['thrust','quick']),steps:[st({anim:'art_dash_thrust',shape:'thrust',reach:4.5,cone:.8,damage:1.5,dash:{f:1.15}})]}),
  F({id:'spear_sweep',name:'足払い',min:0,max:4,windup:10,pose:'duelist_windup_sweep',cooldown:70,traits:F(['low','stagger']),steps:[st({anim:'art_sweep_low',shape:'ring',reach:4,damage:.8,effect:'slowness'})]}),
  F({id:'spear_vault',name:'跳び突き',min:3.5,max:7.5,windup:14,pose:'duelist_jump',rank:1,cooldown:120,leap:true,leapY:.5,traits:F(['thrust','crit']),steps:[st({anim:'art_dash_thrust',shape:'thrust',reach:4,cone:.75,damage:1.4})]})
 ]),
 3:F([
  F({id:'hammer_quake',name:'地割れ',min:0,max:4.5,windup:20,pose:'duelist_windup_heavy',heavy:true,cooldown:110,traits:F(['unblockable','low']),steps:[st({anim:'art_overhead',shape:'ring',reach:2.6,damage:1.6}),st({at:4,shape:'ring',inner:2,reach:4.2,damage:1}),st({at:8,shape:'ring',inner:3.6,reach:5.8,damage:.8,rank:1})]}),
  F({id:'hammer_leap',name:'跳躍叩きつけ',min:4,max:10,windup:12,pose:'duelist_windup_heavy',heavy:true,cooldown:120,leap:true,traits:F(['heavy','armor']),steps:[st({at:0,anim:'art_overhead',shape:'ring',reach:3.2,damage:1.8})]}),
  F({id:'hammer_sweep',name:'薙ぎ払い',min:0,max:3.6,windup:12,pose:'duelist_windup_sweep',cooldown:60,traits:F(['guardbreak','knock']),steps:[st({anim:'art_dash_cleave',reach:3.6,cone:.2,damage:1.2,knock:1.4})]}),
  F({id:'hammer_spin',name:'大回転',min:0,max:3.8,windup:16,pose:'duelist_windup_sweep',heavy:true,rank:1,cooldown:130,traits:F(['armor','combo','knock']),steps:[0,7,14].map((at,i)=>st({at,anim:'art_spin_2',shape:'ring',reach:3.6,damage:i===2?1.3:.8,knock:i===2?1.2:0}))})
 ]),
 4:F([
  F({id:'fan_blade',name:'風刃',min:3,max:10,windup:14,pose:'duelist_windup_thrust',cooldown:70,traits:F(['quick','ranged']),steps:[st({anim:'art_fan_gale',shape:'thrust',reach:9.5,cone:.93,damage:1.1})]}),
  F({id:'fan_gale',name:'旋風',min:0,max:4.5,windup:10,pose:'duelist_windup_sweep',cooldown:80,traits:F(['knock','stagger']),steps:[st({anim:'art_spin_2',shape:'ring',reach:4.5,damage:.8,knock:1.6})]}),
  F({id:'fan_sickle',name:'鎌鼬',min:0,max:5,windup:10,pose:'duelist_windup_sweep',rank:1,cooldown:80,traits:F(['bleed','combo']),steps:[st({anim:'art_follow_x',reach:5,cone:.3}),st({at:6,anim:'art_follow_x',reach:5,cone:.3,damage:1.2})]}),
  F({id:'fan_mirage',name:'陽炎返し',min:0,max:5.5,windup:12,pose:'duelist_windup_sweep',rank:1,cooldown:120,traits:F(['quick','stagger','tracking']),steps:[st({anim:'art_fan_gale',shape:'thrust',reach:5.5,cone:.8,damage:.9,effect:'slowness'}),st({at:8,anim:'art_spin_2',shape:'ring',reach:4,damage:1})]})
 ])
});
// どの武器でも使う技（プレイヤーの跳び攻撃と同じ「会心」）。
export const COMMON_PATTERNS=F([
 F({id:'jump_slash',name:'跳び斬り',min:1.8,max:4.2,windup:14,pose:'duelist_jump',cooldown:100,leap:true,leapY:.45,traits:F(['crit','heavy']),steps:[st({anim:'art_overhead',reach:3.2,cone:.3,damage:1.2})]})
]);
// 将軍だけの技（武器を問わない）。
export const GENERAL_PATTERNS=F([
 F({id:'general_roar',name:'号令',min:0,max:12,windup:16,pose:'duelist_roar',cooldown:400,roar:true,traits:F(['buff']),steps:[]}),
 F({id:'general_five',name:'五連撃',min:0,max:3.8,windup:10,pose:'duelist_windup_sweep',cooldown:140,traits:F(['armor','combo','tracking']),steps:[st({anim:'action_cut_a'}),st({at:7,anim:'action_cut_b',dash:{f:.4}}),st({at:14,anim:'action_lunge',shape:'thrust',reach:4.2,cone:.8}),st({at:22,anim:'art_spin_2',shape:'ring',reach:3.6}),st({at:32,anim:'art_overhead',shape:'ring',reach:3.8,damage:1.8})]}),
 F({id:'general_leap',name:'跳躍斬り',min:4.5,max:12,windup:12,pose:'duelist_windup_heavy',heavy:true,cooldown:160,leap:true,traits:F(['heavy','unblockable']),steps:[st({anim:'art_overhead',shape:'ring',reach:3.6,damage:2})]})
]);
export function duelistPatterns(arms,rank){
 const own=(DUELIST_PATTERNS[arms]??DUELIST_PATTERNS[0]).filter(p=>(p.rank??0)<=rank);
 return rank>=2?[...own,...COMMON_PATTERNS,...GENERAL_PATTERNS]:[...own,...COMMON_PATTERNS];
}
// 間合い・クールタイム・乱数から技を選ぶ純関数。
export function chooseDuelistPattern(arms,rank,range,ready,t,roll){
 const list=duelistPatterns(arms,rank).filter(p=>range>=p.min&&range<=p.max&&t>=(ready?.[p.id]??0));
 if(!list.length)return undefined;
 return list[Math.min(list.length-1,Math.floor(Math.max(0,Math.min(.9999,roll))*list.length))];
}
export function duelistDamage(rank,step,phase2=false){return Math.max(1,Math.round(BASE[rank]*(step.damage??1)*(phase2?1.15:1)));}
// 特徴による構えの長さ：速攻は短く、溜め外しは長く溜める。
export function patternWindup(pattern,phase2=false){
 let w=pattern.windup*(phase2?.75:1);
 if(pattern.traits?.includes('quick'))w*=.6;
 if(pattern.traits?.includes('feint'))w+=8;
 return Math.max(4,Math.round(w));
}
// 命中判定（純関数）。facing は正規化済みの水平向き。
export function inStrike(step,origin,facing,pos){
 const dx=pos.x-origin.x,dz=pos.z-origin.z,r=Math.hypot(dx,dz);
 if(Math.abs(pos.y-origin.y)>2.4||r>step.reach+.4||r<(step.inner??0))return false;
 if(step.shape==='ring'||r<.4)return true;
 return (dx*facing.x+dz*facing.z)/r>=(step.shape==='thrust'?Math.max(step.cone,.75):step.cone);
}
// 装備一式（純関数）。seed は個体ごとの数。主武器と副武器・弓・盾・薬・投げ物・護符。
export function duelistKit(arms,rank,seed=0){
 const a=((Math.floor(arms)%5)+5)%5,r=Math.max(0,Math.min(2,Math.floor(rank)||0)),n=Math.abs(Math.floor(seed))||0;
 return F({arms:F([a,(a+1+(n%4))%5]),bow:r===2||(r===1?n%2===0:n%3===0),arrows:[8,12,16][r],
  shield:[0,1,2].includes(a)&&(r>=1||n%2===1),potions:[1,1,2][r],bombs:r,smoke:r>=1||n%2===0?1:0,totem:r===2});
}
// 間合いに合う武器（純関数）。長物（槍・扇）は離れて、他は近くで。
export function bestArms(kit,range,current){
 const owned=kit?.arms??[current];
 const long=owned.find(a=>a===2||a===4),close=owned.find(a=>a===0||a===1||a===3);
 if(range>=4.5&&long!==undefined&&current!==2&&current!==4)return long;
 if(range<2.8&&close!==undefined&&(current===2||current===4))return close;
 return current;
}
function hashId(id){let h=7;for(const ch of String(id))h=(h*31+ch.codePointAt(0))>>>0;return h%1000;}

export function setupWarDuelists({world,system,report=()=>{},isEvading=()=>false,tryParry=()=>false,findFloor,random=Math.random,interval=2,threatened=()=>false,playerBroken=()=>false}){
 const tracked=new Map(),states=new Map();
 const prop=(e,k,max)=>{try{const v=e.getProperty(k);return Number.isInteger(v)?Math.max(0,Math.min(max,v)):0;}catch{return 0;}};
 const rankOf=e=>prop(e,'hakkai:rank',2),armsOf=e=>prop(e,'hakkai:arms',4);
 function kitOf(e){
  let seed,primary=armsOf(e);
  try{for(const tag of e.getTags?.()??[])if(tag.startsWith(KIT_TAG)){const [a,n]=tag.slice(KIT_TAG.length).split('_').map(Number);if(Number.isInteger(a)&&Number.isInteger(n)){primary=a;seed=n;}}}catch{}
  return duelistKit(primary,rankOf(e),seed??hashId(e.id));
 }
 function state(e){
  let s=states.get(e.id);
  if(!s){
   const kit=kitOf(e);
   s={mode:'idle',until:0,ready:{},next:system.currentTick+20,poise:POISE[rankOf(e)],lastHurt:0,token:0,stepAt:system.currentTick+30,roared:false,
    stamina:DUELIST_STAMINA.max,lastThink:system.currentTick,kit,cur:armsOf(e),tool:0,potions:kit.potions,arrows:kit.bow?kit.arrows:0,bombs:kit.bombs,smoke:kit.smoke,totemUsed:false,
    evadeUntil:0,rollReady:0,reactReady:0,switchReady:0,bowReady:0,throwReady:system.currentTick+60,drinkReady:0,armorUntil:0,hits:[],stance:false};
   states.set(e.id,s);
   try{e.setProperty('hakkai:shield',!!kit.shield);}catch{}
  }
  return s;
 }
 function adopt(e){try{if(e?.isValid&&e.typeId===DUELIST_TYPE&&!tracked.has(e.id)&&tracked.size<48){tracked.set(e.id,e);state(e);}}catch{}}
 function forget(id){tracked.delete(id);states.delete(id);}
 const alive=e=>{try{if(!e?.isValid)return false;const h=e.getComponent('minecraft:health');return !h||h.currentValue>0;}catch{return false;}};
 function validTarget(e,x){
  try{
   if(!alive(x)||x.id===e.id||x.dimension.id!==e.dimension.id)return false;
   if(x.typeId==='minecraft:player')return [GameMode.Survival,GameMode.Adventure].includes(x.getGameMode());
   if(!e.hasTag(DUELIST_ALLY_TAG))return false;
   return ['minecraft:villager','minecraft:villager_v2','minecraft:iron_golem','hakkai:village_watch','hakkai:village_archer','hakkai:village_mage'].includes(x.typeId);
  }catch{return false;}
 }
 function findTarget(e){
  try{
   const d=e.dimension,l=e.location;let best,bd=Infinity;
   for(const p of d.getPlayers({location:l,maxDistance:18}))if(validTarget(e,p)){const r=Math.hypot(p.location.x-l.x,p.location.z-l.z);if(r<bd){bd=r;best=p;}}
   if(best&&bd<=10||!e.hasTag(DUELIST_ALLY_TAG))return best;
   for(const x of d.getEntities({location:l,maxDistance:14,closest:8}))if(x.typeId!=='minecraft:player'&&validTarget(e,x)){const r=Math.hypot(x.location.x-l.x,x.location.z-l.z);if(r<bd){bd=r;best=x;}}
   return best;
  }catch{return undefined;}
 }
 const toward=(e,target)=>{const dx=target.location.x-e.location.x,dz=target.location.z-e.location.z,n=Math.hypot(dx,dz)||1;return {x:dx/n,z:dz/n};};
 function facingOf(e,target){
  try{const v=e.getViewDirection(),n=Math.hypot(v.x,v.z);if(n>.05)return {x:v.x/n,z:v.z/n};}catch{}
  if(target)return toward(e,target);
  return {x:0,z:1};
 }
 const anim=(e,name)=>{try{e.playAnimation(`animation.hakkai.${name}`,{blendOutTime:.15});}catch{}};
 const fx=(e,id,dy=1)=>{try{e.dimension.spawnParticle(id,{x:e.location.x,y:e.location.y+dy,z:e.location.z});}catch{}};
 const sound=(e,id,pitch=1)=>{try{e.dimension.playSound(id,e.location,{volume:.9,pitch});}catch{}};
 const root=(e,ticks)=>{try{e.addEffect('slowness',Math.max(1,ticks),{amplifier:5,showParticles:false});}catch{}};
 const unroot=e=>{try{e.removeEffect('slowness');}catch{}};
 const tell=(e,text,r=16)=>{try{for(const p of e.dimension.getPlayers({location:e.location,maxDistance:r}))p.onScreenDisplay?.setActionBar(text);}catch{}};
 const setTool=(e,s,v)=>{s.tool=v;try{e.setProperty('hakkai:tool',v);}catch{}};
 const nameOf=(e,s)=>{try{e.nameTag=`${DUELIST_RANKS[rankOf(e)]}・${s.tool===1?'弓':DUELIST_ARMS[s.cur]}`;}catch{}};
 function clearPath(e,target){
  try{
   const a={x:e.location.x,y:e.location.y+1.5,z:e.location.z},b={x:target.location.x,y:target.location.y+1,z:target.location.z};
   const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,n=Math.hypot(dx,dy,dz);if(n<.5)return true;
   const hit=e.dimension.getBlockFromRay(a,{x:dx/n,y:dy/n,z:dz/n},{maxDistance:n,includeLiquidBlocks:false,includePassableBlocks:false});
   return !hit;
  }catch{return false;}
 }
 // 追加ダメージ（出血）：3回、1秒ごと。
 function bleed(e,x,rank){
  for(const at of [20,40,60])system.runTimeout(()=>{try{if(!alive(x)||!e?.isValid||x.dimension.id!==e.dimension.id)return;x.applyDamage(1+rank,{cause:EntityDamageCause.magic,damagingEntity:e});try{x.dimension.spawnParticle('minecraft:redstone_ore_dust_particle',{x:x.location.x,y:x.location.y+1.2,z:x.location.z});}catch{}}catch{}},at);
 }
 function strike(e,s,pattern,step,token,scale=1){
  if(!alive(e)||s.token!==token||s.mode!=='attack')return 0;
  const rank=rankOf(e),target=s.target,traits=pattern.traits??[];
  // 追尾：一撃ごとに相手へ向き直る。
  const facing=traits.includes('tracking')&&target?.isValid?toward(e,target):facingOf(e,target);
  if(step.anim)anim(e,step.anim);
  sound(e,step.shape==='ring'?'random.explode':'game.player.attack.sweep',step.shape==='ring'?1.4:.9+random()*.2);
  // 太刀筋の粒子
  try{const sp=step.shape==='ring'?Math.PI:Math.acos(Math.max(-1,Math.min(1,step.cone)));const base=Math.atan2(facing.z,facing.x);
   for(let i=0;i<10;i++){const a=base-sp+2*sp*i/9,r=((step.inner??0)+step.reach)/2+.4;e.dimension.spawnParticle(i%3?'minecraft:critical_hit_emitter':'hakkai:wind_burst',{x:e.location.x+Math.cos(a)*r,y:e.location.y+1,z:e.location.z+Math.sin(a)*r});}}catch{}
  let hits=0;const seen=new Set();
  const candidates=[];try{for(const x of e.dimension.getEntities({location:e.location,maxDistance:step.reach+1.5,closest:12}))candidates.push(x);}catch{}
  for(const x of candidates){
   if(seen.has(x.id)||!validTarget(e,x)||!inStrike(step,e.location,facing,x.location)||!clearPath(e,x))continue;
   seen.add(x.id);if(!alive(e)||s.token!==token)break;
   try{
    const isPlayer=x.typeId==='minecraft:player';
    if(isPlayer&&isEvading(x))continue;
    // 下段：跳んでいればかわせる。
    if(traits.includes('low')&&x.isOnGround===false){if(isPlayer)try{x.onScreenDisplay?.setActionBar('§a跳んでかわした！');}catch{}continue;}
    // 弾き（パリィ）に成功すると武人の体勢が崩れる。突きを弾くと「見切り」で長く崩れる。危（ガード不可）は弾けない。
    if(isPlayer&&!traits.includes('unblockable')&&tryParry(x,e)===true){
     const thrust=traits.includes('thrust');
     stagger(e,s,system.currentTick,thrust?[50,42,32][rank]:[30,24,18][rank],thrust?'見切り！ 突きを弾いて大きく崩した':'弾いた！ 武人の体勢が崩れた');break;
    }
    let k=scale;
    if(traits.includes('crit'))k*=1.5;
    let broken=false;if(isPlayer)try{broken=playerBroken(x)===true;}catch{}
    if(broken)k*=1.5;
    const damage=Math.max(1,Math.round(duelistDamage(rank,step,s.phase2)*k));
    if(isPlayer)setHint(x.id,{attackerId:e.id,traits:[...traits],source:'duelist'},system.currentTick);
    if(x.applyDamage(damage,{cause:EntityDamageCause.entityAttack,damagingEntity:e})){
     hits++;
     if(broken&&isPlayer)try{x.onScreenDisplay?.setActionBar('§c致命の一撃を受けた！');}catch{}
     const dx=x.location.x-e.location.x,dz=x.location.z-e.location.z,n=Math.hypot(dx,dz)||1;
     const knock=(step.knock??0)+(traits.includes('knock')&&!step.knock?.8:0);
     if(knock)try{x.applyKnockback({x:dx/n*knock,z:dz/n*knock},.25);}catch{}
     if(step.effect)try{x.addEffect(step.effect,40,{amplifier:0,showParticles:false});}catch{}
     if(traits.includes('stagger'))try{x.addEffect('slowness',30,{amplifier:2,showParticles:false});}catch{}
     if(traits.includes('bleed'))bleed(e,x,rank);
    }
   }catch{}
  }
  return hits;
 }
 function begin(e,s,pattern,t){
  const rank=rankOf(e),windup=patternWindup(pattern,s.phase2),token=++s.token,traits=pattern.traits??[];
  const last=pattern.steps.reduce((m,x)=>Math.max(m,x.at??0),0),total=windup+last+(pattern.heavy?24:16);
  s.mode='attack';s.until=t+total;s.firstHit=t+windup;s.ready[pattern.id]=t+total+pattern.cooldown;s.pattern=pattern;
  s.stamina=Math.max(0,s.stamina-(pattern.heavy?DUELIST_STAMINA.heavy:DUELIST_STAMINA.attack));
  s.armorUntil=traits.includes('armor')?t+total:0;s.stance=!!pattern.stance;
  anim(e,pattern.pose);root(e,windup+last+4);
  if(pattern.heavy){fx(e,'minecraft:villager_angry',2.3);sound(e,'mob.ravager.roar',1.3);}else sound(e,'item.trident.throw',.7);
  // 危：赤い光と鐘の音で知らせる。ガード・盾・弾きでは防げない。
  if(traits.includes('unblockable')){
   sound(e,'block.bell.hit',.5);tell(e,`§c危！ ${pattern.name}（ガード不可・回避せよ）`);
   for(let i=0;i<12;i++)try{const a=i*Math.PI/6;e.dimension.spawnParticle('minecraft:redstone_ore_dust_particle',{x:e.location.x+Math.cos(a)*1.2,y:e.location.y+2.2,z:e.location.z+Math.sin(a)*1.2});}catch{}
  }
  if(pattern.stance)tell(e,'§e武人が見切りの構え…（打ち込むと斬り返される）',12);
  // 溜め外し：本来の間合いで一度「ちらつかせ」、実際は遅れて振る。
  if(traits.includes('feint'))system.runTimeout(()=>{try{if(alive(e)&&s.token===token){sound(e,'random.click',.6);fx(e,'minecraft:critical_hit_emitter',1.8);}}catch{}},Math.max(1,windup-8));
  if(pattern.roar){
   system.runTimeout(()=>{try{
    if(!alive(e)||s.token!==token)return;
    fx(e,'minecraft:knockback_roar_particle',1);sound(e,'mob.ravager.roar',.8);
    for(const x of e.dimension.getEntities({type:DUELIST_TYPE,location:e.location,maxDistance:16}))try{x.addEffect('strength',300,{amplifier:0});x.addEffect('speed',300,{amplifier:0});}catch{}
    try{e.addEffect('resistance',200,{amplifier:0});}catch{}
   }catch(err){report('武人の号令',err);}},windup);
  }
  if(pattern.leap)system.runTimeout(()=>{try{
   if(!alive(e)||s.token!==token)return;const tg=s.target;if(!tg?.isValid)return;
   const dx=tg.location.x-e.location.x,dz=tg.location.z-e.location.z,n=Math.hypot(dx,dz)||1,k=Math.min(1.4,n*.13);
   unroot(e);e.applyImpulse({x:dx/n*k,y:pattern.leapY??.62,z:dz/n*k});anim(e,'art_rising');
  }catch{}},windup-10>0?windup-10:1);
  for(const step of pattern.steps){
   if((step.rank??0)>rank)continue;
   const at=windup+(step.at??0);
   if(step.dash)system.runTimeout(()=>{try{
    if(!alive(e)||s.token!==token)return;const f=traits.includes('tracking')&&s.target?.isValid?toward(e,s.target):facingOf(e,s.target);
    const path=planRollSegment(e.dimension,e.location,f,Math.max(1,step.dash.f*2.2),true);
    if(path&&path.travel>=1&&Math.abs(path.pos.y-e.location.y)<.05){unroot(e);e.applyImpulse({x:f.x*step.dash.f,y:.06,z:f.z*step.dash.f});}
   }catch{}},Math.max(1,at-3));
   system.runTimeout(()=>{try{if(s.token===token)s.stance=false;strike(e,s,pattern,step,token);}catch(err){report('武人の攻撃',err);}},at);
  }
 }
 function stagger(e,s,t,ticks,label){
  s.token++;s.mode='stagger';s.until=t+ticks;s.poise=POISE[rankOf(e)];s.stance=false;s.armorUntil=0;
  if(s.tool===2)setTool(e,s,0);
  anim(e,'duelist_stagger');root(e,ticks);fx(e,'minecraft:critical_hit_emitter',1.6);sound(e,'random.anvil_land',1.6);
  tell(e,`§e${label}`);
 }
 function guard(e,s,t){
  s.token++;s.mode='guard';s.until=t+30;anim(e,'duelist_guard');root(e,30);
  try{e.addEffect('resistance',30,{amplifier:2,showParticles:false});}catch{}
  sound(e,'random.anvil_land',1.9);
 }
 const oneHanded=s=>s.cur!==3&&s.cur!==4&&s.tool===0;
 function raiseShield(e,s,t){
  s.token++;s.mode='shield';s.until=t+24;anim(e,'duelist_shield');
  try{e.addEffect('slowness',24,{amplifier:1,showParticles:false});}catch{}
  sound(e,'item.shield.block',1.4);
 }
 // ロール：横か後ろへ転がる。転がっている間は攻撃がすり抜ける。
 function roll(e,s,target,t,away=false){
  if(s.stamina<DUELIST_STAMINA.roll||t<s.rollReady)return false;
  try{if(e.isOnGround===false)return false;}catch{}
  const f=target?toward(e,target):facingOf(e);
  const side=random()<.5?1:-1;
  const options=away?[{d:{x:-f.x,z:-f.z},a:'duelist_roll_back'}]:[{d:{x:-f.z*side,z:f.x*side},a:'duelist_roll_side'},{d:{x:f.z*side,z:-f.x*side},a:'duelist_roll_side'},{d:{x:-f.x,z:-f.z},a:'duelist_roll_back'}];
  for(const o of options){
   let path;try{path=planRollSegment(e.dimension,e.location,o.d,2.6,true);}catch{}
   if(!path||path.travel<2||Math.abs(path.pos.y-e.location.y)>.05)continue;
   s.token++;s.mode='roll';s.until=t+11;s.evadeUntil=t+9;s.rollReady=t+36;s.stamina-=DUELIST_STAMINA.roll;s.stance=false;
   unroot(e);try{e.applyImpulse({x:o.d.x*.8,y:.14,z:o.d.z*.8});}catch{}
   anim(e,o.a);sound(e,'armor.equip_leather',.8);fx(e,'hakkai:wind_trace',.3);
   return true;
  }
  return false;
 }
 // こちらの振りかぶりへの反応：ロール → 盾 → ガード。
 function react(e,s,target,t){
  const rank=rankOf(e);
  if(random()<ROLL[rank]&&roll(e,s,target,t))return true;
  if(s.kit.shield&&oneHanded(s)&&s.stamina>=DUELIST_STAMINA.block){raiseShield(e,s,t);return true;}
  if(random()<GUARD[rank]){guard(e,s,t);return true;}
  return false;
 }
 function switchTo(e,s,want,t){
  s.token++;s.mode='switch';s.until=t+10;s.switchReady=t+80;
  anim(e,'duelist_switch');sound(e,'armor.equip_iron',1.1);
  if(want==='bow'){setTool(e,s,1);}else{s.cur=want;try{e.setProperty('hakkai:arms',want);}catch{}setTool(e,s,0);}
  nameOf(e,s);
 }
 function shoot(e,s,target,t){
  const rank=rankOf(e),token=++s.token;
  s.mode='bow';s.until=t+26;s.bowReady=t+[50,40,30][rank];anim(e,'duelist_bow_draw');root(e,22);sound(e,'random.bow',.6);
  system.runTimeout(()=>{try{
   if(!alive(e)||s.token!==token||!target?.isValid||s.arrows<=0)return;
   anim(e,'duelist_bow_release');s.arrows--;
   const f=toward(e,target),from={x:e.location.x+f.x*.8,y:e.location.y+1.5,z:e.location.z+f.z*.8};
   const to={x:target.location.x,y:target.location.y+1.2,z:target.location.z},dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,n=Math.hypot(dx,dy,dz)||1,speed=2.4;
   const v={x:dx/n*speed,y:dy/n*speed+n*.018,z:dz/n*speed};
   const arrow=e.dimension.spawnEntity('minecraft:arrow',from);
   const proj=arrow.getComponent?.('minecraft:projectile');
   if(proj){try{proj.owner=e;}catch{}proj.shoot(v);}else arrow.applyImpulse(v);
   sound(e,'random.bow',1.1);
  }catch(err){report('武人の弓',err);}},18);
 }
 // 投げ物：焙烙玉（2.6ブロックの爆発、赤い輪で予告）か煙玉（目くらまし）。
 function throwItem(e,s,target,t){
  const rank=rankOf(e),bomb=s.bombs>0&&(s.smoke<=0||random()<.6);s.token++;
  if(bomb)s.bombs--;else s.smoke--;
  s.mode='throw';s.until=t+12;s.throwReady=t+160;anim(e,'duelist_throw');sound(e,'random.bow',.4);
  const spot={...target.location},from={x:e.location.x,y:e.location.y+1.8,z:e.location.z};
  for(let i=1;i<=6;i++)system.runTimeout(()=>{try{const k=i/6;e.dimension.spawnParticle(bomb?'minecraft:basic_flame_particle':'minecraft:basic_smoke_particle',{x:from.x+(spot.x-from.x)*k,y:from.y+(spot.y+.5-from.y)*k+Math.sin(k*Math.PI)*1.5,z:from.z+(spot.z-from.z)*k});}catch{}},4+i*2);
  system.runTimeout(()=>{try{
   if(!e?.isValid)return;
   if(bomb){
    for(let i=0;i<16;i++)try{const a=i*Math.PI/8;e.dimension.spawnParticle('minecraft:basic_flame_particle',{x:spot.x+Math.cos(a)*2.6,y:spot.y+.2,z:spot.z+Math.sin(a)*2.6});}catch{}
    tell(e,'§c焙烙玉！ 赤い輪から離れろ',14);
    system.runTimeout(()=>{try{
     if(!e?.isValid)return;
     try{e.dimension.spawnParticle('minecraft:huge_explosion_emitter',{...spot,y:spot.y+.5});}catch{}
     try{e.dimension.playSound('random.explode',spot,{volume:1,pitch:1});}catch{}
     for(const x of e.dimension.getEntities({location:spot,maxDistance:2.6,closest:12}))try{
      if(!validTarget(e,x)||x.typeId==='minecraft:player'&&isEvading(x))continue;
      x.applyDamage([6,8,10][rank],{cause:EntityDamageCause.entityExplosion,damagingEntity:e});
     }catch{}
    }catch(err){report('焙烙玉',err);}},20);
   }else{
    for(let i=0;i<10;i++)try{e.dimension.spawnParticle('minecraft:large_explosion',{x:spot.x+(i%3-1)*1.2,y:spot.y+1,z:spot.z+(Math.floor(i/3)%3-1)*1.2});}catch{}
    try{e.dimension.playSound('random.fizz',spot,{volume:1,pitch:.6});}catch{}
    for(const x of e.dimension.getPlayers({location:spot,maxDistance:3.2}))try{if(validTarget(e,x)&&!isEvading(x)){x.addEffect('blindness',50,{amplifier:0});x.addEffect('slowness',40,{amplifier:1,showParticles:false});}}catch{}
   }
  }catch(err){report('武人の投げ物',err);}},16);
 }
 function drink(e,s,t){
  const token=++s.token;s.mode='drink';s.until=t+34;s.drinkReady=t+100;
  setTool(e,s,2);anim(e,'duelist_drink');try{e.addEffect('slowness',34,{amplifier:2,showParticles:false});}catch{}
  sound(e,'random.drink',1);
  system.runTimeout(()=>{try{
   if(!alive(e)||s.token!==token||s.mode!=='drink')return;
   s.potions--;setTool(e,s,0);
   const h=e.getComponent('minecraft:health');if(h)h.setCurrentValue(Math.min(h.effectiveMax,h.currentValue+h.effectiveMax*.35));
   fx(e,'minecraft:heart_particle',2.2);sound(e,'random.burp',1);tell(e,'§e武人が回復薬を飲んだ',12);
  }catch(err){report('武人の回復薬',err);}},32);
 }
 function footwork(e,s,target,t,range){
  if(t<s.stepAt)return;s.stepAt=t+(s.stamina<30?14:22)+Math.floor(random()*24);
  try{if(!e.isOnGround)return;}catch{return;}
  const f=toward(e,target);
  let dir,name;const side=random()<.5?1:-1;
  // スタミナが少ないときは下がって息を整える。
  if(range<1.8||s.stamina<30&&range<5){dir={x:-f.x,z:-f.z};name='duelist_backstep';}
  else if(range<6.5&&random()<.7){dir={x:-f.z*side,z:f.x*side};name=side>0?'action_sidestep_left':'action_sidestep_right';}
  else return;
  const path=planRollSegment(e.dimension,e.location,dir,1.6,true);
  if(!path||path.travel<1.55||Math.abs(path.pos.y-e.location.y)>.05)return;
  try{e.applyImpulse({x:dir.x*.55,y:.12,z:dir.z*.55});anim(e,name);}catch{}
 }
 function think(e,t){
  const s=state(e);
  s.stamina=Math.min(DUELIST_STAMINA.max,s.stamina+Math.max(0,t-s.lastThink)*DUELIST_STAMINA.regen);s.lastThink=t;
  if(s.mode!=='idle'&&t<s.until)return;
  if(s.mode==='attack')unroot(e);
  if(s.mode==='drink'&&s.tool===2)setTool(e,s,0);
  const counter=s.mode==='guard'||s.mode==='shield'||s.mode==='roll';
  if(s.mode!=='idle'){s.mode='idle';s.next=t+(counter?0:8+Math.floor(random()*14));}
  s.stance=false;
  if(t-s.lastHurt>80)s.poise=POISE[rankOf(e)];
  const rank=rankOf(e),target=findTarget(e);s.target=target;if(!target)return;
  const range=Math.hypot(target.location.x-e.location.x,target.location.z-e.location.z),isPlayer=target.typeId==='minecraft:player';
  let hp=1;try{const h=e.getComponent('minecraft:health');hp=h.currentValue/h.effectiveMax;if(rank===2&&!s.phase2&&h&&h.currentValue<=h.effectiveMax*.5){s.phase2=true;s.ready.general_roar=0;fx(e,'minecraft:knockback_roar_particle',1);}}catch{}
  let broken=false;if(isPlayer)try{broken=playerBroken(target)===true;}catch{}
  // こちらの振りかぶりを見て避ける・受ける。
  if(isPlayer&&!broken&&range<5.5&&t>=s.reactReady){
   let danger=false;try{danger=threatened(target)===true;}catch{}
   if(danger){s.reactReady=t+14;if(react(e,s,target,t))return;}
  }
  // 体力が減ったら下がって回復薬。
  if(hp<.35&&s.potions>0&&t>=s.drinkReady&&!broken){
   if(range>=4){drink(e,s,t);return;}
   if(roll(e,s,target,t,true))return;
  }
  // 遠ければ弓に持ち替えて射る。近づかれたら近接武器へ。
  if(s.arrows>0&&range>8.5&&clearPath(e,target)){
   if(s.tool!==1){if(t>=s.switchReady||s.switchReady-t<60){switchTo(e,s,'bow',t);return;}}
   else if(t>=s.bowReady){shoot(e,s,target,t);return;}
  }else if(s.tool===1&&range<=8.5){switchTo(e,s,bestArms(s.kit,range,s.cur),t);return;}
  if(s.tool===1)return;
  // 投げ物。
  if(range>=4.5&&range<=10&&t>=s.throwReady&&(s.bombs>0||s.smoke>0)&&clearPath(e,target)&&random()<.3){throwItem(e,s,target,t);return;}
  // 間合いに合わせて主武器と副武器を持ち替える。
  const want=bestArms(s.kit,range,s.cur);
  if(want!==s.cur&&t>=s.switchReady){switchTo(e,s,want,t);return;}
  if((t>=s.next||broken)&&s.stamina>=DUELIST_STAMINA.attack){
   const pattern=chooseDuelistPattern(s.cur,rank,range,s.ready,t,random());
   if(pattern&&clearPath(e,target)){begin(e,s,counter?{...pattern,windup:Math.ceil(pattern.windup/2)}:pattern,t);return;}
  }
  footwork(e,s,target,t,range);
 }
 function tick(t=system.currentTick){
  for(const [id,e] of tracked){
   if(!alive(e)){forget(id);continue;}
   try{think(e,t);}catch(err){report('武人の行動',err);}
  }
 }
 // 被弾：構え中の強打で中断、体幹が尽きると怯む、まれに防御姿勢へ。
 // 連撃を受け続けるとロールで抜け、薬を飲んでいる途中なら中断する。
 function onHurt({hurtEntity:e,damage}){
  try{
   if(e?.typeId!==DUELIST_TYPE||!alive(e))return;adopt(e);
   const s=state(e),t=system.currentTick,rank=rankOf(e),amount=Number.isFinite(damage)?damage:0;s.lastHurt=t;
   if(s.mode==='stagger')return;
   const armored=t<s.armorUntil;
   s.poise-=amount*(s.mode==='guard'?.5:1)*(armored?.4:1);
   if(s.mode==='drink'&&amount>=3){s.token++;s.mode='idle';s.next=t+6;setTool(e,s,0);unroot(e);tell(e,'§a回復薬を飲むのを止めた！',12);}
   const windingUp=s.mode==='attack'&&t<(s.firstHit??0);
   if(s.poise<=0){stagger(e,s,t,[34,28,44][rank],rank===2?'将軍の体勢が崩れた！ 今が好機':'武人が怯んだ！');return;}
   if(windingUp&&!armored&&amount>=INTERRUPT[rank]){stagger(e,s,t,20,'構えを崩した！');return;}
   s.hits=s.hits.filter(x=>t-x<=30);s.hits.push(t);
   if(s.hits.length>=3&&s.mode!=='attack'){s.hits=[];if(roll(e,s,findTarget(e),t,true))return;}
   if(s.mode==='idle'&&random()<GUARD[rank])guard(e,s,t);
  }catch(err){report('武人の被弾',err);}
 }
 // ---- before-event（main.js の entityHurt 前）から呼ぶ判定。状態だけを変え、演出は後で行う。----
 // ロール中は攻撃がすり抜ける。
 function evading(e,t=system.currentTick){const s=states.get(e?.id);return !!s&&t<s.evadeUntil;}
 function front(e,source){
  try{
   const a=source?.damagingEntity??source?.damagingProjectile;if(!a?.isValid)return false;
   const v=e.getViewDirection(),dx=a.location.x-e.location.x,dz=a.location.z-e.location.z,n=Math.hypot(dx,dz),m=Math.hypot(v.x,v.z);
   return n<.2||m>.05&&(dx*v.x+dz*v.z)/(n*m)>.2;
  }catch{return false;}
 }
 // 盾受け・見切り構え。戻り値：'block'（防いだ）・'riposte'（受け流して斬り返す）・'break'（崩された。ダメージは通る）・false。
 function blocks(e,source,t=system.currentTick){
  try{
   const s=states.get(e?.id);if(!s||e.typeId!==DUELIST_TYPE)return false;
   const hint=peekHint(e.id,t,source?.damagingEntity?.id);
   const crush=hasTrait(hint,'guardcrush')||hasTrait(hint,'heavy');
   if(s.mode==='attack'&&s.stance&&t<(s.firstHit??0)&&front(e,source)){
    if(crush){system.run(()=>{try{if(alive(e))stagger(e,s,system.currentTick,36,'見切り構えを崩した！');}catch{}});return 'break';}
    // 予定していた一撃は取り消し（token を進める）、受け流しからの斬り返しだけを出す。
    const token=++s.token,pattern=s.pattern;s.stance=false;s.firstHit=t;s.until=t+24;
    system.run(()=>{try{
     if(!alive(e)||s.token!==token)return;
     sound(e,'random.anvil_use',1.6);fx(e,'minecraft:critical_hit_emitter',1.5);tell(e,'§c受け流された！ 斬り返しが来る',12);
     const step=pattern?.steps?.[0];if(step)system.runTimeout(()=>{try{strike(e,s,pattern,{...step,damage:(step.damage??1)*1.6},token);}catch{}},3);
    }catch{}});
    return 'riposte';
   }
   if(s.mode!=='shield'||t>=s.until||!s.kit.shield||!front(e,source))return false;
   if(hasTrait(hint,'pierce'))return false;
   if(crush||s.stamina<DUELIST_STAMINA.block){s.mode='idle';system.run(()=>{try{if(alive(e)){sound(e,'item.shield.break',1);stagger(e,s,system.currentTick,34,'盾を崩した！');}}catch{}});return 'break';}
   s.stamina-=DUELIST_STAMINA.block;s.until=Math.max(s.until,t+8);
   system.run(()=>{try{sound(e,'item.shield.block',1);fx(e,'minecraft:critical_hit_emitter',1.2);}catch{}});
   return 'block';
  }catch{return false;}
 }
 // 身代わりの護符（将軍）：倒れる一撃を1度だけ防ぎ、体力4割で立ち上がる。
 function totem(e,damage,t=system.currentTick){
  try{
   const s=states.get(e?.id);if(!s||!s.kit.totem||s.totemUsed||e.typeId!==DUELIST_TYPE)return false;
   const h=e.getComponent('minecraft:health');if(!h||!(Number.isFinite(damage)&&damage>=h.currentValue))return false;
   s.totemUsed=true;
   system.run(()=>{try{
    if(!e?.isValid)return;
    h.setCurrentValue(Math.max(1,h.effectiveMax*.4));
    fx(e,'minecraft:totem_particle',1.2);sound(e,'random.totem',1);
    try{e.addEffect('regeneration',100,{amplifier:1});e.addEffect('absorption',200,{amplifier:1});}catch{}
    stagger(e,s,system.currentTick,24,'将軍が身代わりの護符で踏みとどまった！');
   }catch(err){report('身代わりの護符',err);}});
   return true;
  }catch{return false;}
 }
 // 武芸者の辻斬り：夜の通常世界・八界で、まれに一人の武人が現れる。
 function wander(p,t){
  try{
   if(!p?.isValid||!findFloor||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))return undefined;
   const d=p.dimension;if(d.id!=='minecraft:overworld'&&!/^hakkai:realm_[0-7]$/.test(d.id))return undefined;
   if(world.getDifficulty?.()===Difficulty.Peaceful||world.gameRules?.doMobSpawning===false)return undefined;
   const time=world.getTimeOfDay?.()??0;if(d.id==='minecraft:overworld'&&(time<13000||time>23000))return undefined;
   if(random()>=.12)return undefined;
   if(d.getEntities({type:DUELIST_TYPE,location:p.location,maxDistance:48}).length>=2)return undefined;
   const a=random()*Math.PI*2,r=16+random()*8,spot=findFloor(d,{x:p.location.x+Math.cos(a)*r,y:p.location.y,z:p.location.z+Math.sin(a)*r},4);
   if(!spot)return undefined;
   const rank=random()<.15?1:0,e=spawnDuelist(d,spot,{arms:Math.floor(random()*5),rank,seed:Math.floor(random()*1000)});adopt(e);
   try{p.sendMessage(`§c武芸者が勝負を挑んできた（${DUELIST_RANKS[rank]}）。ロール・盾・持ち替え・薬も使う。構えと「危」を見極めろ。`);}catch{}
   return e;
  }catch(err){report('武芸者の出現',err);return undefined;}
 }
 let handle;
 try{if(typeof system.runInterval==='function')handle=system.runInterval(()=>tick(system.currentTick),interval);}catch{}
 return {adopt,forget,tick,onHurt,wander,evading,blocks,totem,state:id=>states.get(id),tracked:()=>tracked.size,stop(){try{if(handle!==undefined)system.clearRun?.(handle);}catch{}}};
}
// 武人を出す。rank 1/2 はイベントで体力などを上げる。seed は装備一式（kit）を決める。
export function spawnDuelist(dimension,location,{arms=0,rank=0,tags=[],seed}={}){
 const e=dimension.spawnEntity(DUELIST_TYPE,location);
 const a=Math.max(0,Math.min(4,Math.floor(arms))),r=Math.max(0,Math.min(2,rank));
 try{e.setProperty('hakkai:arms',a);}catch{}
 if(rank>=1)try{e.triggerEvent(rank>=2?'hakkai:become_general':'hakkai:become_captain');}catch{}
 for(const tag of tags)try{e.addTag(tag);}catch{}
 if(Number.isInteger(seed))try{e.addTag(`${KIT_TAG}${a}_${Math.abs(seed)%1000}`);try{e.setProperty('hakkai:shield',!!duelistKit(a,r,seed).shield);}catch{}}catch{}
 try{e.nameTag=`${DUELIST_RANKS[r]}・${DUELIST_ARMS[a]}`;}catch{}
 return e;
}
