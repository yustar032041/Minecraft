// v2.0.0 残りのランタイム配線を 1 か所に（§13 の 14–21 段階の実体）。
// 属性武器 48 種・敵の全面強化・ネザー/エンドの地形と主・星詠みと季節・
// レイド・連合・自動工房・BGM・弱点の看取り・エンディング後。
// 純粋基盤（attr_weapons/enemy_boost/…）の計算はそのまま使う。表示の失敗は
// 状態を壊さない（すべて検査してから書く）。
import {hasFeature} from './edition.js';
import {ATTR_ELEMENTS,ATTR_FORMS,ELEMENT_NAMES,FORM_NAMES,ATTR_RARITY,ELEMENT_EFFECTS,ELEMENT_LAW,lawSynergy,weaponStats,weaponName} from './attr_weapons.js';
import {GUARDIAN_HP,WARDEN_HP,COLOSSUS_HP,WARDEN_STAGES,COLOSSUS_STAGES,guardianPlan,bossPlan,FOE_DAMAGE_CAP} from './enemy_boost.js';
import {netherCandidates,endCandidates,NETHER_GEO,END_GEO,bossAt,seasonBoost,seasonNote,seasonGift,seasonPrey,festivalBigGame,meteorGiftOdds} from './nether_end_geology.js';
import {buildGeo} from './nether_end_build.js';
import {ORIGIN_FACILITIES} from './realm_spectacles.js';
import {CONSTELLATIONS,CONSTELLATION_ORDER,nightPower,meteorNight,netherSeason,endSeason,templePuzzle,templeSolved,festivalActive,festivalReward} from './stargazing.js';
import {raidPlan,raidOpen,raidReward,canStartRaid} from './raid.js';
import {allianceTier,nextTierGoal,canFound} from './alliance.js';
import {AUTO_WORKSHOP_NEED,planHub,autoRuns,autoHarvest,autoUnlocked} from './auto_workshop.js';
import {trackFor} from './finale_music.js';
import {chapterProgress} from './finale.js';
import {modeOf} from './difficulty.js';
import {walletOf,saveWallet,bumpCounter,countersOf,checkAchievements,awardShards,payFor} from './progress.js';
import {gain as gainWallet,brandGrade,BRAND_GRADES} from './shards.js';
import {addWorkshopPoint,workshopOf} from './workshop.js';
import {galleryItems} from './records.js';
import {composeMutant} from './tengai_bridge.js';
import {EntityDamageCause,EquipmentSlot} from '@minecraft/server';
import {catalog} from './data.js';

// 属性武器の土台（既存カタログの同一形）: アニメはカタログの物を使い、
// 属性の特殊性能と法則相性が上乗せされる（「アニメ＋特殊性能必須」）。
export const ATTR_BASE_GEAR=Object.freeze({sword:'hakkai:gear_016',axe:'hakkai:gear_001',spear:'hakkai:gear_005',twin:'hakkai:gear_007',hammer:'hakkai:gear_004',staff:'hakkai:gear_003'});
export const ATTR_KEY='hakkai:attr_v1';
// 16 曲の割り当て（BGM_TRACKS の id → バニラの演奏 id）。
export const TRACK_SOUND=Object.freeze({
 layers_wind:'music.game.overworld.grove',layers_mist:'music.game.overworld.swamp',layers_sand:'music.game.overworld.jagged_peaks',
 layers_frost:'music.game.overworld.frozen_peaks',layers_thunder:'music.game.nether.wastes',layers_dark:'music.game.overworld.deep_dark',
 layers_sky:'music.game.creative',layers_time:'music.disc.relic',geology_canyon:'music.game.nether',geology_crystal:'music.game.overworld.lush_caves',
 geology_trench:'music.disc.5',nether_forge:'music.game.nether',end_finale:'music.game.end',finale_boss:'music.game.endboss',
 campaign_echo:'music.game.credits',gallery_rest:'music.menu',
});
// 武器の刻印: 名前・説明・錬磨の段階を道具に持たせる（ItemStack の動的プロパティ）。
export function markAttrWeapon(item,element,form,rarity){
 const s=weaponStats(element,form,rarity);
 item.nameTag=`§b${s.name} §7［${s.rarity}］`;
 item.setLore?.([`§7属性: ${ELEMENT_NAMES[element]}・${ELEMENT_EFFECTS[element].name}`,`§7${ELEMENT_EFFECTS[element].note}`,`§7法則相性: ${ELEMENT_LAW[element]} で 1.25 倍`,`§d錬磨 ${(rarity|0)}/3`]);
 item.setDynamicProperty(ATTR_KEY,JSON.stringify({e:element,f:form,r:rarity|0}));
 return s;
}
export function readAttr(item){
 try{
  const raw=item?.getDynamicProperty?.(ATTR_KEY);if(!raw)return undefined;
  const v=JSON.parse(String(raw));
  if(!ATTR_ELEMENTS.includes(v.e)||!ATTR_FORMS.includes(v.f))return undefined;
  return {e:v.e,f:v.f,r:Math.max(0,Math.min(3,v.r|0))};
 }catch{return undefined;}
}
// 一撃の上乗せ（§16・属性の特殊性能）: 純粋関数なので試験で直接叩ける。
export function attrStrike(element,currentLaw,{hitIndex=0,airborne=false}={}){
 const eff=ELEMENT_EFFECTS[element];if(!eff)return undefined;
 const syn=lawSynergy(element,currentLaw);
 const out={syn,extra:0,heal:0,target:null,self:null,force:false};
 if(element==='thunder')out.extra=Math.round(3*syn),out.target='chain';
 if(element==='frost')out.target='slow';
 if(element==='time')out.target='slow2';
 if(element==='dark')out.heal=1;
 if(element==='wind')out.force=true;
 if(element==='sand'&&hitIndex%3===2)out.extra+=Math.round(2*syn);
 if(element==='sky'&&airborne)out.extra+=Math.round(2*syn);
 if(element==='mist')out.self='resist';
 return out;
}
// ボスの上乗せ HP（health_boost は 1 段で 4）。
export function bossExtraHp(kind){return {guardian:GUARDIAN_HP.new-GUARDIAN_HP.old,warden:WARDEN_HP.new-WARDEN_HP.old,colossus:COLOSSUS_HP.new-COLOSSUS_HP.old}[kind]??0;}
// ── 銘の刻印（§16・既存銘品の延長線): 討伐した敵の銘を武器に刻む ──
// 銘は敵の種類と世界の種で決まる（同じ敵を回せば同じ銘が集まる＝周回の動機）。
// 同じ銘を重ねて刻むほど等級が上がる: 青（+8%）→朱（+16%）→金（+24%）→虹（+32%）。
export const BRAND_NAMES=Object.freeze(['鳴神','星読','焔骨','氷華','霧渡','砂塵','風変','虚歩','時蝕','翠鱗','月影','灰燼','雷爪','黒蝕','紅蓮','翠雨']);
export const BRAND_ELEMENT=Object.freeze({鳴神:'thunder',星読:'sky',焔骨:'thunder',氷華:'frost',霧渡:'mist',砂塵:'sand',風変:'wind',虚歩:'dark',時蝕:'time',翠鱗:'wind',月影:'dark',灰燼:'mist',雷爪:'thunder',黒蝕:'dark',紅蓮:'thunder',翠雨:'mist'});
const BRAND_SEED=Object.freeze({'brute':'灰燼','bug':'翠鱗','fox':'霧渡','bird':'風変','spider':'月影','hare':'砂塵'});
export function brandNameFor(typeId,seed){
 const m=foeModelOf(typeId);
 if(m)return BRAND_SEED[m]??BRAND_NAMES[0];
 const pool=/guardian|warden|colossus|chief|ender_/.test(String(typeId))?BRAND_NAMES.slice(0,8):BRAND_NAMES;
 let h=(seed>>>0)>>>0;const s=String(typeId);
 for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
 return pool[h%pool.length];
}
export const brandGradeIdx=count=>Math.min(3,Math.max(0,(count|0)-1));
export const brandGradeName=count=>BRAND_GRADES[brandGradeIdx(count)];
// 刻んだ銘と同銘の敵への小効果: 等級ごとに +8% ずつ。
export function brandDamageBonus(damage,count){return Math.round((damage|0)*0.08*(brandGradeIdx(count)+1)*100)/100;}
// 防具の銘（§23.2): 同銘の敵からの被ダメージを 6%×等級 軽減（最良の 1 枚が効く）。
export function brandGuardBonus(damage,count){return Math.round((damage|0)*0.06*(brandGradeIdx(count)+1)*100)/100;}
// 錬磨の再抽選（§16): trait と数字（+1〜3）が出る。目当てが出るまで回す＝周回の動機。
export const TRAIT_POOL=Object.freeze(['swift','heavy','armor','pierce','guardcrush','bleed','crit','drain','execute','sweep']);
export const TRAIT_LABEL=Object.freeze({swift:'迅速',heavy:'重撃',armor:'強靭',pierce:'貫通',guardcrush:'崩し',bleed:'出血',crit:'会心',drain:'吸命',execute:'討ち取る',sweep:'薙ぎ'});
export function traitRollOf(seed,serial){
 let h=(seed>>>0)^(serial>>>0);h=Math.imul(h^h>>>15,2246822519)>>>0;h=Math.imul(h^h>>>13,3266489909)>>>0;
 const trait=TRAIT_POOL[h%TRAIT_POOL.length];
 const bonus=1+(h>>>8)%3;
 return {trait,bonus,label:TRAIT_LABEL[trait]??trait};
}
// 継承（§16): 同型の 2 本を合成し、良い数字と銘を残す。
export function inheritPlan(keeper,donor){
 if(!keeper||!donor)return undefined;
 if(keeper.typeId!==donor.typeId)return undefined;
 const brand=(keeper.brand?.count??0)>=(donor.brand?.count??0)?keeper.brand:donor.brand;
 const refine=(keeper.refine?.bonus??0)>=(donor.refine?.bonus??0)?keeper.refine:donor.refine;
 return {typeId:keeper.typeId,brand,refine,consumed:donor};
}
// ── 敵の全面強化（§14)の純粋部: 雑魚敵の一撃の上乗せ ──
// raiseFoeHit は main.js の entityHurt ハンドラ（hostilePressure の格別係数の後）から呼ぶ。
export function raiseFoeHitCalc(damage,{isFoe=false,exempt=false}={}){
 if(!isFoe||exempt)return Math.min(FOE_DAMAGE_CAP,damage|0);
 return Math.min(FOE_DAMAGE_CAP,Math.round(damage*1.25*100)/100);
}
export function foeModelOf(typeId){
 const m=/^hakkai:(?:foe|wild)_(\d+)_(\d+)$/.exec(String(typeId));if(!m)return undefined;
 return ['brute','bug','fox','bird','spider','hare'][(Number(m[1])*7+Number(m[2]))%6];
}
export const FOE_FX=Object.freeze({brute:'weakness',bug:'resistance_self',fox:'weakness',bird:'levitation',spider:'slowness',hare:'speed_self'});
export const alliancePointsPerMinute=tierName=>({前哨:0,宿営:2,城塞:3,大本営:5}[tierName]??0);
const HOSTILE=/^hakkai:(foe_|wild_|guardian_|ender_)|^minecraft:(zombie|husk|drowned|skeleton|stray|bogged|spider|cave_spider|creeper|witch|pillager|vindicator|ravager|wither_skeleton|blaze|ghast|hoglin|zoglin|enderman)/;
const isHostile=id=>HOSTILE.test(String(id));
const seedHash=world=>{try{const s=String(world.seed??'8kai');let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h;}catch{return 123456789;}};
const dayOf=world=>Math.floor(world.getAbsoluteTime()/24000);
const eraOf=world=>Math.floor(dayOf(world)/3);
const readList=(world,key)=>{try{const v=JSON.parse(String(world.getDynamicProperty(key)??'[]'));return Array.isArray(v)?v:[];}catch{return [];}};
const writeList=(world,key,v)=>{try{world.setDynamicProperty(key,JSON.stringify(v));}catch{}};
const announce=(world,m)=>{try{for(const p of world.getAllPlayers())if(p?.isValid)try{p.sendMessage(m);}catch{}}catch{}};
const pname=p=>{try{return p.name??p.nameTag??'冒険者';}catch{return '冒険者';}};
const cmd=(dimension,c)=>{try{dimension.runCommand?.(c);}catch{/* 地形の一手だけ */}};
const playersNear=(world,loc,d)=>{try{return world.getAllPlayers().filter(p=>p?.isValid&&p.dimension?.id===loc.dim&&Math.abs(p.location.x-loc.x)<=d&&Math.abs(p.location.z-loc.z)<=d);}catch{return [];}};
const spaceOf=p=>p?.getComponent?.('minecraft:inventory')?.container;
const countItem=(p,id)=>{try{const c=spaceOf(p);let n=0;for(let i=0;i<c.size;i++){const it=c.getItem(i);if(it?.typeId===id)n+=it.amount;}return n;}catch{return 0;}};
const takeItem=(p,id,n)=>{try{const c=spaceOf(p);let left=n;for(let i=0;i<c.size&&left>0;i++){const it=c.getItem(i);if(it?.typeId===id){const take=Math.min(left,it.amount);if(take>=it.amount)c.setItem(i,undefined);else{it.amount-=take;c.setItem(i,it);}left-=take;}}return left===0;}catch{return false;}};

export function installContent(deps){
 const {world,system,ns,report,notice,form,menu,ItemStack,give,scene,exemptRush,meiBonus}=deps;
 const safeSub=(root,when,name,fn)=>deps.safeSub(root,when,name,fn);
 const dim=id=>world.getDimension(id);
 const play=(p,id)=>{try{p.playSound?.(id,{volume:.35});}catch{}};
 const mode=()=>{try{return modeOf(world);}catch{return 'journey';}};

 // ── BGM（§16 の 16 曲）: 舞台転換で 1 曲だけ鳴らす ──
 try{
  const openFor=scene.openFor.bind(scene);
  scene.openFor=(p,opt)=>{
   try{
    const layer=/§b([a-z]+)の層/.exec(String(opt?.title??''))?.[1];
    const t=opt?.key==='finale'?'finale_boss':opt?.key==='layer'?`layers_${layer??'wind'}`:opt?.key==='crack'?'nether_forge':undefined;
    if(t&&TRACK_SOUND[t])play(p,TRACK_SOUND[t]);
    else{const m=trackFor({place:opt?.key==='layer'?'layer':undefined,layer});if(m?.id&&TRACK_SOUND[m.id])play(p,TRACK_SOUND[m.id]);}
   }catch{}
   return openFor(p,opt);
  };
 }catch(err){report('BGM の配線',err);}

 // ── 属性武器 48 種（§16）: 鍛造・錬磨・所持効果・一撃の特殊性能 ──
 const forgeMenu=(p,upgrade)=>menu(p,p=>{(async()=>{
  if(!upgrade){
   const e=await form(p,'§d属性武器の鍛造','§7属性を選ぶ（8 属性×6 形の 48 種）',ATTR_ELEMENTS.map(x=>`§b${ELEMENT_NAMES[x]}の武器 §7— ${ELEMENT_EFFECTS[x].name}`));
   if(!Number.isInteger(e))return;
   const f=await form(p,'§d属性武器の鍛造',`§7${ELEMENT_NAMES[ATTR_ELEMENTS[e]]}の形を選ぶ`,ATTR_FORMS.map(x=>`§e${FORM_NAMES[x]} §7— ${x==='sword'?'標準':x==='axe'?'衝撃':x==='spear'?'間合い':x==='twin'?'速い':x==='hammer'?'一撃重':'技重視'}`));
   if(!Number.isInteger(f))return;
   const el=ATTR_ELEMENTS[e],fm=ATTR_FORMS[f],base=ATTR_BASE_GEAR[fm];
   give(p,base,1);
   try{
    const c=spaceOf(p);
    for(let i=0;i<c.size;i++){
     const held=c.getItem(i);
     if(held?.typeId===base&&!readAttr(held)){markAttrWeapon(held,el,fm,0);c.setItem(i,held);break;}
    }
   }catch{}
   notice(p,`§b${weaponName(el,fm)} を鍛えた——${ELEMENT_EFFECTS[el].name}`);
  }else{
   const held=spaceOf(p)?.getItem(p.selectedSlotIndex);
   const a=readAttr(held);
   if(!a)return notice(p,'§c錬磨する属性武器を手に持って');
   if(a.r>=3)return notice(p,'§d虹鍛——これ以上は鍛えられない');
   const r=a.r+1;
   markAttrWeapon(held,a.e,a.f,r);
   try{spaceOf(p).setItem(p.selectedSlotIndex,held);}catch{}
   notice(p,`§d錬磨した——${ATTR_RARITY[r].name}（法則相性は 1.25 倍のまま）`);
  }
 })().catch(err=>report('属性武器',err));});

 // ── 銘の刻印（§16): 討伐で銘トークンを得て、手持ちの武器に刻む ──
 const readBrands=p=>{try{const v=JSON.parse(String(p.getDynamicProperty(ns+'brands_v1')??'{}'));return v&&typeof v==='object'?v:{};}catch{return {};}};
 const grantBrand=(p,name)=>{
  const b=readBrands(p),before=b[name]??0;
  b[name]=before+1;
  try{p.setDynamicProperty(ns+'brands_v1',JSON.stringify(b));}catch{}
  if(before===0)notice(p,`§d銘「${name}」を得た——星の祭壇で武器に刻める`);
  else if(before+1<=4)notice(p,`§d銘「${name}」×${before+1}——刻めば${brandGradeName(before+1)}になる`);
  return b[name];
 };
 const isWeapon=id=>/^hakkai:(gear_|warden_blade|ult_|legend_)/.test(String(id));
 // 防具にも刻める（§23.2): カタログの鎧・兜・靴と、4 部位セットのレギンス（錬磨と継承は武器専用のまま）
 const ARMOR_KINDS=new Set(['鎧','兜','靴','脛当て']);
 const isArmor=id=>{const s=String(id);const g=catalog.find(x=>`hakkai:${x.id}`===s);if(g)return ARMOR_KINDS.has(g.kind);return /^hakkai:series_leggings_\d\d$/.test(s);};
 const isEngravable=id=>isWeapon(id)||isArmor(id);
 const readItemBrand=item=>{try{const raw=item?.getDynamicProperty?.(ns+'brand_v1');if(!raw)return undefined;const v=JSON.parse(String(raw));return {name:String(v.name),count:Math.max(1,v.count|0)};}catch{return undefined;}};
 const readItemRefine=item=>{try{const raw=item?.getDynamicProperty?.(ns+'refine_v1');if(!raw)return undefined;const v=JSON.parse(String(raw));return {trait:String(v.trait),bonus:Math.max(0,v.bonus|0)};}catch{return undefined;}};
 const writeItemRefine=(item,refine)=>{item.setDynamicProperty?.(ns+'refine_v1',JSON.stringify(refine));};
 const itemLoreWith=(item,brand,refine)=>{
  const old=(item.getLore?.()??[]).filter(l=>!l.startsWith('§d銘:')&&!l.startsWith('§d錬磨:'));
  const lines=[...old];
  if(brand)lines.push(`§d銘: §r${brand.name}［${brandGradeName(brand.count)}］同銘の敵に +${Math.round(8*(brandGradeIdx(brand.count)+1))}%`);
  if(refine)lines.push(`§d錬磨: ${TRAIT_LABEL[refine.trait]??refine.trait}＋${refine.bonus}`);
  item.setLore?.(lines);
 };
 const brandMenu=p=>menu(p,p=>{(async()=>{
  const held=spaceOf(p)?.getItem(p.selectedSlotIndex);
  if(!held||!isEngravable(held.typeId))return notice(p,'§c武器か防具を手に持って（カタログ装備・属性武器など）');
  const brands=readBrands(p);
  const entries=Object.entries(brands).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const ib=readItemBrand(held),ir=readItemRefine(held);
  const rows=entries.map(([name,n])=>{const cnt=(ib?.name===name?ib.count:0)+1;return `§d銘「${name}」×${n} §7— 刻むと ${brandGradeName(cnt)}（同銘の敵へ +${Math.round(8*(brandGradeIdx(cnt)+1))}%）`;});
  const info=`§7手持ち: ${String(held.typeId).split(':').pop()}${ib?`｜銘 ${ib.name}［${brandGradeName(ib.count)}］`:''}${ir?`｜錬磨 ${TRAIT_LABEL[ir.trait]??ir.trait}＋${ir.bonus}`:''}`;
  const pick=await form(p,'§d銘の刻印',`${info}\n§7討伐で集めた銘を刻む。重ねて刻むほど等級が上がる（青→朱→金→虹）`,[...rows,'§e錬磨する（欠片 80・核 1・性質を再抽選）','§a継承する（同型の武器 1 本を素材に）','§7閉じる']);
  if(!Number.isInteger(pick))return;
  if(pick<entries.length){
   const [name]=entries[pick],count=(ib?.name===name?ib.count:0)+1;
   const brand={name,count};
   held.setDynamicProperty?.(ns+'brand_v1',JSON.stringify(brand));
   itemLoreWith(held,brand,ir);
   try{spaceOf(p).setItem(p.selectedSlotIndex,held);}catch{}
   bumpCounter(world,p,'brands_engraved',1);
   if(isArmor(held.typeId))bumpCounter(world,p,'armor_brands_engraved',1);
   if(brandGradeIdx(count)===3){bumpCounter(world,p,'rainbow_engraved',1);announce(world,`§d${pname(p)} が虹銘「${name}」を刻んだ——周回の証`);}
   checkAchievements(world,p);
   notice(p,`§d刻印した——${name}［${brandGradeName(count)}］`);
   return;
  }
  if(pick===entries.length){
   if(!isWeapon(held.typeId))return notice(p,'§c錬磨は武器へ（防具は刻印のみ）');
   if(!payFor(world,p,'refine'))return notice(p,'§c欠片 80・核 1 が足りない');
   const serial=1+Number(world.getDynamicProperty(ns+'refine_serial_v1')??0);
   world.setDynamicProperty(ns+'refine_serial_v1',serial);
   const r=traitRollOf(seedHash(world),serial);
   const refine={trait:r.trait,bonus:r.bonus},bb=readItemBrand(held);
   writeItemRefine(held,refine);
   itemLoreWith(held,bb,refine);
   try{spaceOf(p).setItem(p.selectedSlotIndex,held);}catch{}
   checkAchievements(world,p);
   notice(p,`§d錬磨——${r.label}＋${r.bonus}（気に入らなければもう一度回せる）`);
   return;
  }
  if(pick===entries.length+1){
   if(!isWeapon(held.typeId))return notice(p,'§c継承は武器へ（防具は刻印のみ）');
   const c=spaceOf(p);
   let donor=-1;
   for(let i=0;i<c.size;i++){if(i!==p.selectedSlotIndex&&c.getItem(i)?.typeId===held.typeId){donor=i;break;}}
   if(donor<0)return notice(p,'§c同型の武器が持ち物にない');
   const donorItem=c.getItem(donor);
   const plan=inheritPlan({typeId:held.typeId,brand:readItemBrand(held),refine:readItemRefine(held)},{typeId:donorItem.typeId,brand:readItemBrand(donorItem),refine:readItemRefine(donorItem)});
   if(!plan)return notice(p,'§c継承できなかった');
   if(plan.brand)held.setDynamicProperty?.(ns+'brand_v1',JSON.stringify(plan.brand));
   if(plan.refine)writeItemRefine(held,plan.refine);
   itemLoreWith(held,plan.brand,plan.refine);
   c.setItem(donor,undefined);
   try{c.setItem(p.selectedSlotIndex,held);}catch{}
   checkAchievements(world,p);
   notice(p,'§a継承した——良い数字と銘を残した');
  }
 })().catch(err=>report('銘の刻印',err));});
 // 討伐で銘トークンを得る（§16 の再戦制度の全面化——銘の供給源）。
 safeSub('world','after','entityDie',e=>{
  try{
   const p=e.damageSource?.damagingEntity,dead=e.deadEntity;
   if(!p?.isValid||p.typeId!=='minecraft:player'||!dead?.isValid)return;
   const t=dead.typeId;
   if(!/^hakkai:(foe|wild)_|^hakkai:guardian_|tengai_mutant|time_warden|eclipse_colossus|fushi_chief/.test(t))return;
   grantBrand(p,brandNameFor(t,seedHash(world)));
  }catch{}
 });

 // ── 星の祭壇（§20 の 21 段階）: 星図の謎・連合・転送網・画廊・自動工房 ──
 const starPuzzle=p=>menu(p,p=>{(async()=>{
  const seed=seedHash(world),era=eraOf(world);
  const done=readList(world,ns+'puzzle_done_v1');
  if(done.includes(era))return notice(p,'§7この時代の星図はもう解かれている');
  const puzzle=templePuzzle(seed,era),answer=[];
  for(let i=0;i<4;i++){
   const pick=await form(p,`§b星図の謎 ${i+1}/4`,'§7湖面に映っていた星座を選ぶ',CONSTELLATION_ORDER.map(c=>`§9${CONSTELLATIONS[c].name}`));
   if(!Number.isInteger(pick))return;
   answer.push(CONSTELLATION_ORDER[pick]);
  }
  if(templeSolved(puzzle,answer)){
   const w=walletOf(world,p);gainWallet(w,{shards:50});saveWallet(world,p,w);
   done.push(era);writeList(world,ns+'puzzle_done_v1',done);
   bumpCounter(world,p,'puzzles',1);checkAchievements(world,p);
   announce(world,`§9${pname(p)} が星図を解いた——星詠みの欠片 +50`);
  }else notice(p,'§c星の並びが違う……湖面をもう一度見よう');
 })().catch(err=>report('星図の謎',err));});

 const allianceMenu=p=>menu(p,p=>{(async()=>{
  const donated=Number(world.getDynamicProperty(ns+'alliance_donated_v1')??0),tier=allianceTier(donated),goal=nextTierGoal(donated);
  const prog=chapterProgress(countersOf(world,p));
  const rows=['§a100 欠片を納付',goal?'§e500 欠片を納付':'§8最高位に到達済み'];
  const pick=await form(p,'§a冒険者連合',`§7現在: §a${tier.name}§7（納付計 ${donated}）\n§7工房値の還元: +${Math.round(tier.workshopBonus*100)}%｜守り: ${tier.guard}｜次の位: ${goal??'—'}\n§7第五章を終えると大本営に登れる`,rows.concat(['§7閉じる']));
  if(!Number.isInteger(pick)||pick>=rows.length)return;
  const amount=pick===0?100:500,would=donated+amount;
  if(would>=1200&&!canFound(prog.done.length))return notice(p,'§c大本営には第五章の完結が必要');
  const w=walletOf(world,p);
  if(w.shards<amount)return notice(p,'§c欠片が足りない');
  w.shards-=amount;saveWallet(world,p,w);
  world.setDynamicProperty(ns+'alliance_donated_v1',would);
  checkAchievements(world,p);
  notice(p,`§a納付した——連合: ${allianceTier(would).name}（次 ${nextTierGoal(would)??'—'}）`);
 })().catch(err=>report('連合',err));});

 const portalMenu=p=>menu(p,p=>{(async()=>{
  const doors=readList(world,ns+'portal_net_v1');
  if(!doors.length)return notice(p,'§7まだ終幕の扉がどこにも置かれていない');
  const pick=await form(p,'§5転送網','§7終幕の扉の跡へ飛ぶ（エンディング後）',doors.map(d=>`§d${d.dim?.includes('nether')?'ネザー':d.dim?.includes('end')?'エンド':'表層'} (${d.x}, ${d.y}, ${d.z})`).concat(['§7閉じる']));
  if(!Number.isInteger(pick)||pick>=doors.length)return;
  const d=doors[pick];
  try{p.teleport({x:d.x+.5,y:d.y+1,z:d.z+.5},{dimension:dim(d.dim)});}catch(err){report('転送網',err);}
 })().catch(err=>report('転送網',err));});

 const galleryMenu=p=>menu(p,p=>{(async()=>{
  const counters=countersOf(world,p);
  const items=galleryItems(counters);
  const top=Object.entries(readBrands(p)).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([n,c])=>`${n}×${c}`).join('・')||'まだ集めていない';
  const text=`§7${items.length?items.join('\n'):'§8まだ描かれた物語はない——冒険を続けよう'}\n\n§d銘の収集: ${top}\n§d刻んだ銘 ${counters.brands_engraved??0} 回（うち防具 ${counters.armor_brands_engraved??0}）・虹銘 ${counters.rainbow_engraved??0} 本（§16 銘品図鑑・§23 防具への刻印）`;
  await form(p,'§d終幕の画廊',text,['§7閉じる']);
 })().catch(err=>report('画廊',err));});

 const altarMenu=p=>menu(p,p=>{(async()=>{
  const cleared=Number(world.getDynamicProperty(ns+'finale_cleared_v1')??0)===1;
  const rows=['§b星図の謎（星詠みの欠片）','§a冒険者連合への納付','§d銘の刻印（討伐の証を武器・防具へ）'];
  if(cleared)rows.push('§5転送網（エンディング後）','§d終幕の画廊');
  const pick=await form(p,'§9星の祭壇','§7星座が夜空に刻まれている。',rows.concat(['§7閉じる']));
  if(!Number.isInteger(pick))return;
  if(rows[pick]==='§b星図の謎（星詠みの欠片）')return starPuzzle(p);
  if(rows[pick]==='§a冒険者連合への納付')return allianceMenu(p);
  if(rows[pick]==='§d銘の刻印（討伐の証を武器・防具へ）')return brandMenu(p);
  if(rows[pick]==='§5転送網（エンディング後）')return portalMenu(p);
  if(rows[pick]==='§d終幕の画廊')return galleryMenu(p);
 })().catch(err=>report('星の祭壇',err));});

 safeSub('world','before','playerInteractWithBlock',e=>{
  try{
   if(e.block?.typeId!==ns+'star_altar'||!e.player?.isValid||e.player.isSneaking)return;
   e.cancel=true;
   menu(e.player,p=>altarMenu(p));
  }catch(err){report('星の祭壇',err);}
 });

 // ── 敵の全面強化（§14）: 出現時に HP を引き上げ・段階で行動 ──
 const bossKind=typeId=>typeId===ns+'time_warden'?'warden':typeId===ns+'eclipse_colossus'?'colossus':(/^hakkai:guardian_([0-7])$/.exec(typeId)?'guardian':undefined);
 const bosses=new Map();
 const boostBoss=b=>{
  try{
   const kind=bossKind(b.typeId);
   // 実体ファイルに §14 の数値（HP 1500/6800/2600・守護獣攻 5）を反映済みのため、
   // ここは段階追跡の登録だけを行う（二重の強化はしない）。
   if(!kind||b.getDynamicProperty?.(ns+'boosted_v1'))return;
   b.setDynamicProperty?.(ns+'boosted_v1',1);
   b.setDynamicProperty?.(ns+'boss_stage_v1',0);
   bosses.set(b.id,b);
  }catch(err){report('ボスの出現',err);}
 };
 safeSub('world','after','entitySpawn',e=>{
  try{
   if(!hasFeature('realms')||!e.entity?.isValid)return;
   if(bossKind(e.entity.typeId))return boostBoss(e.entity);
   // 雑魚敵の強化（§14): foe/wild の HP を 1.4 倍に（rushArena の敵は別調整）。
   if(/^hakkai:(foe|wild)_/.test(e.entity.typeId)&&!exemptRush?.(e.entity.id)&&!e.entity.getDynamicProperty?.(ns+'foe_boosted_v1')){
    try{e.entity.addEffect?.('health_boost',20*1800,{amplifier:2,showParticles:false});}catch(err){report('雑魚の強化',err);}
    e.entity.setDynamicProperty?.(ns+'foe_boosted_v1',1);
   }
  }catch{}
 });

 system.runInterval(()=>{
  try{
   if(!hasFeature('realms'))return;
   for(const [id,b] of bosses){
    if(!b.isValid){bosses.delete(id);continue;}
    const hc=b.getComponent?.('minecraft:health');if(!hc)continue;
    const frac=(hc.currentValue??1)/Math.max(1,hc.effectiveMax??1);
    const gm=/^hakkai:guardian_([0-7])$/.exec(b.typeId);
    if(gm){
     const plan=guardianPlan(Number(gm[1]),frac,seedHash(world));
     b.setDynamicProperty?.(ns+'boss_stage_v1',plan.stage);
     // 守護獣のボスバー: 属性色・段階ゲージ・§19 の格
     for(const p of playersNear(world,{dim:b.dimension.id,x:b.location.x,z:b.location.z},32)){
      try{scene.bossBar(p,b,{name:(b.nameTag||'守護獣').replace(/§./g,''),stage:plan.stage,stages:3,element:plan.element});}catch{}
     }
     const near=playersNear(world,{dim:b.dimension.id,x:b.location.x,z:b.location.z},12);
     if(near.length&&plan.stage>=1){
      const fx={wind:['levitation',20],mist:['darkness',40],sand:['mining_fatigue',40],frost:['slowness',40],dark:['wither',40],time:['slowness',30]}[plan.element];
      for(const p of near.slice(0,3)){
       try{
        if(plan.element==='thunder')p.applyDamage?.(2,{cause:EntityDamageCause.entityAttack,damagingEntity:b});
        else if(plan.element==='sky'){try{p.applyKnockback?.({x:0,z:1},0.5);}catch{p.applyKnockback?.(0,1,0.4,0.5);}}
        else if(fx)p.addEffect?.(fx[0],fx[1],{amplifier:0,showParticles:false});
       }catch{}
      }
      if(plan.callAllies&&Math.random()<.3){
       const foes=(b.dimension.getEntities?.({location:b.location,maxDistance:16})??[]).filter(e=>/^hakkai:foe_/.test(e.typeId)).length;
       if(foes<2)try{for(let i=0;i<2;i++)b.dimension.spawnEntity?.('hakkai:foe_0_3',{x:b.location.x+(i?3:-3),y:b.location.y+1,z:b.location.z});}catch{}
      }
     }
    }else{
     const stages=b.typeId===ns+'time_warden'?WARDEN_STAGES:COLOSSUS_STAGES;
     const plan=bossPlan(frac,stages),prev=Number(b.getDynamicProperty?.(ns+'boss_stage_v1')??0);
     // ボスバーの格（§19): 名前・段階ゲージ・属性色を近くの挑戦者へ
     for(const p of playersNear(world,{dim:b.dimension.id,x:b.location.x,z:b.location.z},32)){
      try{scene.bossBar(p,b,{name:(b.nameTag||'ボス').replace(/§./g,''),stage:plan.stage,stages,element:b.typeId===ns+'eclipse_colossus'?'void':'finale'});}catch{}
     }
     if(plan.stage>prev){
      b.setDynamicProperty?.(ns+'boss_stage_v1',plan.stage);
      try{b.addEffect?.('strength',20*30,{amplifier:plan.stage,showParticles:false});}catch{}
      announce(world,`§5${b.nameTag||'ボス'}——${plan.stageName}へ`);
      try{for(let i=0;i<2;i++)b.dimension.spawnEntity?.('hakkai:foe_0_3',{x:b.location.x+(i?3:-3),y:b.location.y+1,z:b.location.z});}catch{}
     }
    }
   }
  }catch(err){report('ボスの行動',err);}
 },80);

 // 敵の全面強化（§14): 雑魚敵の一撃は ×1.25・上限 8。main.js の entityHurt ハンドラが
 // hostilePressure の格別係数を適用した後に呼ぶ（単独の購読はしない——倍率の二重掛けを避ける）。
 const raiseFoeHit=e=>{
  try{
   const src=e?.damageSource?.damagingEntity;
   if(!src||!/^hakkai:(foe|wild)_/.test(src.typeId))return;
   if(exemptRush?.(src.id))return;
   if(Number.isFinite(e.damage)&&e.damage>0)e.damage=raiseFoeHitCalc(e.damage,{isFoe:true});
  }catch{}
 };
 // 強敵の種個性（§14): 命中の 4 分の 1 で属性の一手
 safeSub('world','after','entityHurt',e=>{
  try{
   const src=e.damageSource?.damagingEntity,vic=e.hurtEntity;
   if(!src||!vic?.isValid)return;
   const model=foeModelOf(src.typeId);
   if(model&&Math.random()<.25){
    const fx=FOE_FX[model];
    try{
     if(fx==='weakness')vic.addEffect?.('weakness',60,{amplifier:0,showParticles:false});
     else if(fx==='resistance_self')src.addEffect?.('resistance',60,{amplifier:0,showParticles:false});
     else if(fx==='levitation')vic.addEffect?.('levitation',10,{amplifier:0,showParticles:false});
     else if(fx==='slowness')vic.addEffect?.('slowness',40,{amplifier:1,showParticles:false});
     else if(fx==='speed_self')src.addEffect?.('speed',40,{amplifier:1,showParticles:false});
    }catch{}
   }
  }catch{}
 });

 // 属性武器の所持の呼吸（10 秒ごと）
 system.runInterval(()=>{
  try{
   for(const p of world.getAllPlayers()){
    if(!p.isValid)continue;
    const a=readAttr(spaceOf(p)?.getItem(p.selectedSlotIndex));
    if(!a)continue;
    try{
     if(a.e==='wind')p.addEffect?.('jump_boost',80,{amplifier:1,showParticles:false});
     if(a.e==='mist')p.addEffect?.('speed',80,{amplifier:0,showParticles:false});
     if(a.e==='sand')p.addEffect?.('haste',80,{amplifier:0,showParticles:false});
     if(a.e==='sky'&&p.isFalling)p.addEffect?.('slow_falling',80,{amplifier:0,showParticles:false});
     if(a.e==='frost'&&Math.random()<.5)cmd(p.dimension,`setblock ${Math.floor(p.location.x)} ${Math.floor(p.location.y-1)} ${Math.floor(p.location.z)} frosted_ice`);
    }catch{}
   }
  }catch{/* 武器の呼吸だけ */}
 },200);

 safeSub('world','after','entityHurt',e=>{
  try{
   const p=e.damageSource?.damagingEntity,vic=e.hurtEntity;
   if(!p||p.typeId!=='minecraft:player'||e.cause!==EntityDamageCause.entityAttack||!vic?.isValid)return;
   const a=readAttr(spaceOf(p)?.getItem(p.selectedSlotIndex));
   if(!a)return;
   const law=p.getDynamicProperty?.(ns+'cur_law_v1');
   const hit=Number(p.getDynamicProperty(ns+'attr_hit_v1')??0)+1;
   p.setDynamicProperty(ns+'attr_hit_v1',hit);
   const st=attrStrike(a.e,law,{hitIndex:hit,airborne:!p.isOnGround});
   if(!st)return;
   if(st.extra>0)try{vic.applyDamage?.(st.extra,{cause:EntityDamageCause.entityAttack,damagingEntity:p});}catch{}
   if(st.heal>0)try{const hc=p.getComponent?.('minecraft:health');hc.setCurrentValue?.(Math.min(hc.effectiveMax??hc.defaultValue??20,(hc.currentValue??20)+st.heal));}catch{}
   if(st.target==='chain'){
    try{
     const near=(vic.dimension.getEntities?.({location:vic.location,maxDistance:6})??[]).filter(x=>x!==vic&&x!==p&&isHostile(x.typeId));
     if(near.length)near[0].applyDamage?.(Math.round(3*st.syn),{cause:EntityDamageCause.entityAttack,damagingEntity:p});
    }catch{}
   }
   if(st.target==='slow')try{vic.addEffect?.('slowness',40,{amplifier:2,showParticles:false});}catch{}
   if(st.target==='slow2')try{vic.addEffect?.('slowness',30,{amplifier:0,showParticles:false});vic.addEffect?.('weakness',30,{amplifier:0,showParticles:false});}catch{}
   if(st.force)try{
    const dx=vic.location.x-p.location.x,dz=vic.location.z-p.location.z,l=Math.max(.1,Math.hypot(dx,dz));
    try{vic.applyKnockback?.({x:dx/l,z:dz/l},0.45);}catch{try{vic.applyKnockback?.(dx/l,dz/l,0.45,0.35);}catch{}}
   }catch{}
   if(st.self)try{p.addEffect?.('resistance',40,{amplifier:0,showParticles:false});}catch{}
  }catch{}
 });

 // ── 銘と錬磨の小効果（§16): どの武器でも効く——同銘の敵への +8%×等級・錬磨の数字と trait ──
 safeSub('world','after','entityHurt',e=>{
  try{
   const p=e.damageSource?.damagingEntity,vic=e.hurtEntity;
   if(!p||p.typeId!=='minecraft:player'||e.cause!==EntityDamageCause.entityAttack||!vic?.isValid)return;
   const held=spaceOf(p)?.getItem(p.selectedSlotIndex);
   if(!held)return;
   const ib=readItemBrand(held),ir=readItemRefine(held);
   if(ib&&brandNameFor(vic.typeId,seedHash(world))===ib.name){
    const bonus=brandDamageBonus(e.damage??0,ib.count);
    if(bonus>=.5)try{vic.applyDamage?.(Math.max(1,Math.round(bonus)),{cause:EntityDamageCause.entityAttack,damagingEntity:p});}catch{}
   }
   if(ir&&ir.bonus>0)try{vic.applyDamage?.(ir.bonus,{cause:EntityDamageCause.entityAttack,damagingEntity:p});}catch{}
   if(ir)try{
    if(ir.trait==='crit'&&Math.random()<.1)vic.applyDamage?.(Math.ceil((e.damage??0)*.5),{cause:EntityDamageCause.entityAttack,damagingEntity:p});
    else if(ir.trait==='drain'){try{const hc=p.getComponent?.('minecraft:health');hc.setCurrentValue?.(Math.min(hc.effectiveMax??hc.defaultValue??20,(hc.currentValue??20)+1));}catch{}}
    else if(ir.trait==='bleed')vic.applyDamage?.(2,{cause:EntityDamageCause.entityAttack,damagingEntity:p});
    else if(ir.trait==='heavy'){const dx=vic.location.x-p.location.x,dz=vic.location.z-p.location.z,l=Math.max(.1,Math.hypot(dx,dz));try{vic.applyKnockback?.({x:dx/l,z:dz/l},0.6);}catch{try{vic.applyKnockback?.(dx/l,dz/l,0.6,0.3);}catch{}}}
    else if(ir.trait==='swift')p.addEffect?.('speed',60,{amplifier:0,showParticles:false});
   }catch{}
  }catch{}
 });

 // ── 防具の銘の小効果（§23.2): 同銘の敵からの被ダメージを最良の 1 枚が軽減 ──
 safeSub('world','after','entityHurt',e=>{
  try{
   const vic=e.hurtEntity,src=e.damageSource?.damagingEntity;
   if(vic?.typeId!=='minecraft:player'||!src?.isValid)return;
   if(e.cause!==EntityDamageCause.entityAttack)return;
   const name=brandNameFor(src.typeId,seedHash(world));
   const eq=vic.getComponent?.('minecraft:equippable');
   let best=0;
   if(eq)for(const s of [EquipmentSlot.Head,EquipmentSlot.Chest,EquipmentSlot.Legs,EquipmentSlot.Feet]){
    const b=readItemBrand(eq.getEquipment?.(s));
    if(b&&b.name===name)best=Math.max(best,brandGuardBonus(e.damage??0,b.count));
   }
   if(best>=.5)try{
    const hc=vic.getComponent?.('minecraft:health');
    hc.setCurrentValue?.(Math.min(hc.effectiveMax??hc.defaultValue??20,(hc.currentValue??20)+Math.min(e.damage??0,best)));
   }catch{}
  }catch{}
 });

 // ── ネザー・エンドの地形と主（§20 の 19–20 段階) ──
 let geoBuilt=false;
 const bossName={canyon:'§c火炉の主',leviathan:'§b星獣'};
 const bossEntity={canyon:'hakkai:fushi_chief',leviathan:'hakkai:ender_7'};

 // v2.3.4 実生成の確認: probe の座標を読み、石が一致した地形だけ「確認済み」。
 // チャンクが読めていない所は後の間隔で確かめる（最大 20 回）。
 let confirmTimer=null;
 const startConfirm=()=>{
  if(confirmTimer!==null)return;
  let attempts=0;
  confirmTimer=system.runInterval(()=>{
   try{
    const record=readList(world,ns+'geo_built_v1');
    let ok=0,unread=0,bad=0;
    for(const r of record){
     if(!r.probe||r.ok===true||r.ok===false)continue;
     let blk;try{blk=dim(r.dim).getBlock({x:r.x+r.probe[0],y:r.probe[1],z:r.z+r.probe[2]});}catch{blk=undefined;}
     if(blk===undefined||blk===null){unread++;continue;}
     r.ok=blk.typeId===r.probe[3];
     if(r.ok)ok++;else bad++;
    }
    if(ok+bad>0)writeList(world,ns+'geo_built_v1',record);
    if(ok+bad>0&&unread===0)announce(world,`§6地形の実生成を確認した: §a${ok}§6 / 未確認 ${unread} / 不一致 §c${bad}§6（ネザーとエンドの地形）`);
    attempts++;
    if(unread===0||attempts>=20){system.clearRun(confirmTimer);confirmTimer=null;}
   }catch(err){report('実生成の確認',err);}
  },100);
 };
 // v2.3.9: 地形の掃引は最初のプレイヤー出現のあとで始める。ロード時間帯には
 // 余計な処理を一切走らせない（挙動は変わらない: 掃引はその界にいる人の近くで刻む）。
 let geoSweepStarted=false;
 safeSub('world','after','playerSpawn',()=>{
  if(geoSweepStarted)return; geoSweepStarted=true;
  system.runInterval(()=>{
  try{
   if(geoBuilt||!hasFeature('realms'))return;
   const seed=seedHash(world);
   const record=readList(world,ns+'geo_built_v1');
   // v2.3.12 修正: 実機のシミュレーション距離（約 4 チャンク＝64 ブロック）を
   // 超える場所では fill が静かに失敗するため、「チャットだけ出て地形が無い」
   // 状態になっていた。今は 64 内に絞り、造る前にチャンクを読めることを確かめ、
   // probe の石が一致したときだけ台帳に残す（一致しないあいだは最大 5 回やり直す）。
   // 掃引の対象はプレイヤーのいる四分区の周囲 3×3 なので、どこを歩いても地形が
   // 刻まれるようになり、頻度も大きく上がる。
   let built=0;
   const before=record.length;
   for(const [dimId,fn,tag] of [['minecraft:the_nether',netherCandidates,'nether'],['minecraft:the_end',endCandidates,'end']]){
    if(built>=2)break;
    let dimension;try{dimension=dim(dimId);}catch{continue;}
    let here;try{here=dimension.getPlayers?.().filter(p=>p?.isValid)??[];}catch{here=[];}
    if(!here.length)continue;
    const quads=new Set();
    for(const p of here)try{quads.add(`${Math.floor(p.location.x/512)},${Math.floor(p.location.z/512)}`);}catch{}
    const areas=[...quads].flatMap(q=>{const [qx,qz]=q.split(',').map(Number);return [[qx,qz],[qx-1,qz],[qx+1,qz],[qx,qz-1],[qx,qz+1],[qx-1,qz-1],[qx+1,qz-1],[qx-1,qz+1],[qx+1,qz+1]];});
    const pending=areas.flatMap(([qx,qz])=>fn(seed,qx,qz)).filter(g=>!record.some(r=>r.id===g.id));
    pending.sort((a,b)=>Math.hypot(a.x-here[0].location.x,a.z-here[0].location.z)-Math.hypot(b.x-here[0].location.x,b.z-here[0].location.z));
    for(const g of pending){
     const near=here.some(p=>{try{return Math.abs(p.location.x-g.x)<64&&Math.abs(p.location.z-g.z)<64;}catch{return false;}});
     if(!near)continue;
     let loaded;try{loaded=dimension.isChunkLoaded?.({x:g.x,y:40,z:g.z});}catch{loaded=false;}
     if(loaded===false)continue;
     try{
      const tpl=buildGeo(dimension,g,tag,cmd);
      let confirmed=true;
      if(tpl.probe){
       let blk;try{blk=dimension.getBlock({x:g.x+tpl.probe.dx,y:tpl.probe.y,z:g.z+tpl.probe.dz});}catch{blk=undefined;}
       if(blk?.typeId===tpl.probe.b)confirmed=true;
       else{
        const attempts=Number(world.getDynamicProperty(ns+'geo_try_'+g.id)??0)+1;
        world.setDynamicProperty(ns+'geo_try_'+g.id,attempts);
        if(attempts>=5){world.setDynamicProperty(ns+'geo_try_'+g.id,undefined);record.push({id:g.id,kind:g.kind,x:g.x,z:g.z,dim:dimId,name:tpl.name,ok:false});continue;}
        break;
       }
      }
      world.setDynamicProperty(ns+'geo_try_'+g.id,undefined);
      record.push({id:g.id,kind:g.kind,x:g.x,z:g.z,dim:dimId,name:tpl.name,...(tpl.probe?{probe:[tpl.probe.dx,tpl.probe.y,tpl.probe.dz,tpl.probe.b],ok:true}:{})});
      built++;
      const boss=bossAt(g.kind);
      if(boss&&bossEntity[g.kind]&&!record.some(r=>r.boss===g.id)){
       try{
        const b=dimension.spawnEntity?.(bossEntity[g.kind],{x:g.x+3,y:({leviathan:64,canyon:48})[g.kind]??35,z:g.z+3});
        if(b){b.nameTag=bossName[g.kind];record.push({boss:g.id});}
       }catch{/* 主の体は版によっていない */}
      }
      if(confirmed)announce(world,`§6${tpl.name}が刻まれた——${tag==='nether'?'ネザー':'エンド'}の地形`);
      break;
     }catch(err){report('地形の生成',err);}
    }
   }
   if(built||record.length!==before)writeList(world,ns+'geo_built_v1',record);
   if(built)startConfirm();
  }catch(err){report('ネザーエンド地形',err);}
  },120);
 });

 // 資源の採取（焔晶・虚核）: 決まった石を掘ると原石が出る。季節で露出が動く
 // （炉の季節＝ネザー 2 倍・星の季節＝エンド 2 倍）。三層の特別な心臓
 // （ジオード・地表の晶洞・吊り庭・起源の心臓）からは、界と層の難易度に応じた
 // 褒賞＋銘品が出る（§25.6）。
 const regenKey=ns+'strata_regen_v1';
 let regenCache={t:0,list:[]};
 const regenFind=(x,y,z)=>{
  const now=Date.now();
  if(now-regenCache.t>10000)regenCache={t:now,list:readList(world,regenKey)};
  return regenCache.list.find(en=>en.x===x&&en.y===y&&en.z===z);
 };
 const STRATA_HEARTS=new Set(['minecraft:budding_amethyst','hakkai:glow_moss','hakkai:sky_crystal','hakkai:red_dune_stone','hakkai:mirror_ice','hakkai:storm_crystal','hakkai:moonstone','hakkai:cloudstone','hakkai:timeglass']);
 safeSub('world','after','playerBreakBlock',e=>{
  try{
   const p=e.player,b=e.brokenBlockPermutation?.type?.id;
   if(!p?.isValid||!b)return;
   const dimId=p.dimension?.id,day=dayOf(world),boost=seasonBoost(dimId,day);
   const drop=(id,odds)=>{if(Math.random()<Math.min(.9,odds*boost))try{give(p,id,1);}catch{}};
   if(dimId==='minecraft:the_nether'){
    if(b==='minecraft:magma')drop(ns+'flamecrystal_raw',.3);
    if(b==='minecraft:gilded_blackstone')drop(ns+'flamecrystal',.5);
   }
   if(dimId==='minecraft:the_end'){
    if(b==='minecraft:purpur_block')drop(ns+'star_shard',.2);
    if(b==='minecraft:obsidian')drop(ns+'voidcore_raw',.2);
    if(b==='minecraft:chorus_flower'||b==='minecraft:chorus_plant')drop(ns+'star_fruit',.4);
   }
   // 三層の心臓の褒賞: 台帳に登録された位置だけ。深い層ほど・後の界ほど豪華で銘品も出る
   const loc=e.block?.location;
   if(loc&&STRATA_HEARTS.has(b)){
    const hit=regenFind(loc.x,loc.y,loc.z);
    if(hit){
     const realm=Number((hit.dim||'').match(/realm_(\d+)/)?.[1]??0);
     const weight={surface:1,hanging:2,under:3,origin:2.5}[hit.layer]??1;
     const diff=realm+weight;
     const attrs=[0,3,18,10,2,1,4,6,5,7,9,12,14];
     const n=Math.min(12,2+Math.floor(diff/2)+(boost-1)+(Math.random()<.4?2:0));
     try{give(p,ns+`shard_${attrs[Math.min(attrs.length-1,realm)]}`,n);}catch{}
     // v2.3.4: 表面・吊りの心臓からもアメジストの欠片 1〜2 個（従来は地下と起源のみ 2〜4 個）
     if(hit.layer==='under'||hit.layer==='origin')try{give(p,'minecraft:amethyst_shard',2+Math.floor(Math.random()*3));}catch{}
     else try{give(p,'minecraft:amethyst_shard',1+Math.floor(Math.random()*2));}catch{}
     const label={surface:'地表の晶洞',hanging:'吊り庭の心臓',under:'地下の晶洞',origin:'起源の心臓'}[hit.layer]??'晶洞';
     notice(p,`§d${label}§7（難易度 ${Math.round(diff)}）——欠片 ${n} 個と追加の褒賞`);
     if(Math.random()<Math.min(.4,.03+.02*diff))try{meiBonus?.(p,Math.min(7,realm),`§6${{surface:'晶洞の番人',hanging:'苔の精',under:'晶洞の主',origin:'起源の守り'}[hit.layer]}の銘品`);}catch{}
    }
   }
  }catch{/* 採掘の一品だけ */}
 });
 // 三層の心臓の定期復活: 掘られて空いた台帳の位置に、時間で特別なブロックが戻る
 // （芽生えたアメジスト・吊り苔・起源の心臓）。誰も近くにいなければ次の巡回へ。
 let regenCursor=0;
 system.runInterval(()=>{
  try{
   const list=readList(world,regenKey);
   if(!list.length)return;
   const now=Date.now(),batch=64;
   let changed=false;
   for(let i=0;i<batch;i++){
    const en=list[(regenCursor+i)%list.length];
    if(!en?.dim)continue;
    if(en.at&&now-en.at<360000)continue; // 同じ心臓は 6 分に 1 度まで
    let d2;try{d2=dim(en.dim);}catch{continue;}
    const loc={x:en.x,y:en.y,z:en.z};
    let near;try{near=d2.getPlayers({location:loc,maxDistance:48});}catch{continue;}
    if(!near?.length)continue;
    try{
     if(d2.getBlock(loc)?.isAir){
      d2.setBlockType(loc,en.b);en.at=now;changed=true;
      for(const pl of near)try{pl.playSound?.('block.amethyst_block.resonate',{volume:.4});}catch{}
     }else en.at=now;
    }catch{/* まだ読めない位置は次へ */}
   }
   regenCursor=(regenCursor+batch)%list.length;
   if(changed)writeList(world,regenKey,list);
  }catch(err){report('心臓の復活',err);}
 },100);
 // ── 起源の巨大施設の上映（§25.5): 心臓に初めて近づくと「この世界ができた理由」が浮かぶ ──
 let originSeen=null; // 世界の読み込み後に遅延で読む（初期実行の規則）
 const originSeenSet=()=>originSeen??=new Set(readList(world,ns+'origin_seen_v1'));
 system.runInterval(()=>{
  try{
   if(!hasFeature('realms'))return;
   const hearts=readList(world,regenKey).filter(e=>e.layer==='origin');
   if(!hearts.length)return;
   for(const p of world.getAllPlayers()){
    if(!p?.isValid)continue;
    const near=hearts.find(e=>e.dim===p.dimension?.id&&Math.hypot(e.x-p.location.x,e.z-p.location.z)<18&&Math.abs(e.y-p.location.y)<24);
    if(!near)continue;
    const seen=originSeenSet(),k=near.dim+':'+near.k;
    if(seen.has(k))continue;
    seen.add(k);
    if(seen.size<=800)writeList(world,ns+'origin_seen_v1',[...seen]);
    const rm=Number((near.dim||'').match(/realm_(\d+)/)?.[1]??0),spec=ORIGIN_FACILITIES[rm];
    if(!spec)continue;
    try{scene.openFor(p,{key:'origin',title:`§d${spec.name}`,subtitle:`§7${spec.lore}`,color:{red:.25,green:.1,blue:.4,alpha:.6},hold:6});}catch{}
    try{play(p,'random.orb');}catch{}
    break; // 1 人ずつ上映する
   }
  }catch(err){report('起源の上映',err);}
 },40);

 // ── 星詠み（§20 の 21 段階): 夜の星座・流星群・季節・炎の祭 ──
 let lastDay=-1,lastSeason='';
 system.runInterval(()=>{
  try{
   if(!hasFeature('realms'))return;
   const day=dayOf(world),phase=world.getAbsoluteTime()%24000;
   if(day!==lastDay){
    lastDay=day;
    const s1=netherSeason(day),s2=endSeason(day);
    if(`${s1}/${s2}`!==lastSeason){
     lastSeason=`${s1}/${s2}`;
     announce(world,`§6季節が変わった——ネザー「${s1}」・エンド「${s2}」`);
     if(seasonBoost('minecraft:the_nether',day)>1)announce(world,'§c炉が盛ん——焔晶の露出が良い（ネザーの採掘 2 倍）');
     if(seasonBoost('minecraft:the_end',day)>1)announce(world,'§5星が降る——虚核・星屑の露出が良い（エンドの採掘 2 倍）');
     if(festivalActive(day))announce(world,'§c炎の祭が始まった——討伐祭に挑もう（敵 5 体）');
    }
   }
   if(phase<13000||phase>23000)return;
   const meteor=meteorNight(day);
   const con=CONSTELLATION_ORDER[day%8],power=nightPower(con,{meteor});
   if(!power)return;
   for(const p of world.getAllPlayers()){
    if(!p.isValid||p.dimension?.id!=='minecraft:overworld')continue;
    const amp=Math.max(0,Math.round(power.strength)-1);
    try{
     const eff={attack:['strength',amp],fall:['slow_falling',amp],sight:['night_vision',0],time:['speed',amp],fire:['fire_resistance',0],water:['water_breathing',0],guard:['resistance',amp],luck:['haste',amp]}[power.effect];
     if(eff)p.addEffect?.(eff[0],20*30,{amplifier:Math.min(4,eff[1])+(meteor?1:0),showParticles:false});
    }catch{}
   }
   if(meteor&&phase>13000&&phase<13060)announce(world,'§9流星群の夜——星座の力が 1.5 倍');
  }catch{/* 星詠みだけ */}
 },200);
 // 炎の祭・討伐祭: 祭の期間に敵 5 体で報酬（v2.3.4: ガストとマグマキューブは 2 体分の大物）
 safeSub('world','after','entityDie',e=>{
  try{
   const day=dayOf(world);
   if(!festivalActive(day))return;
   const p=e.damageSource?.damagingEntity;
   if(!p?.isValid||p.typeId!=='minecraft:player'||!isHostile(e.deadEntity?.typeId))return;
   const key=ns+'festival_kills_v1',big=festivalBigGame(e.deadEntity?.typeId),n=Number(p.getDynamicProperty(key)??0)+big;
   if(big>1)notice(p,'§c祭の大物——討伐は 2 体分！');
   p.setDynamicProperty(key,n);
   if(n>=5){
    p.setDynamicProperty(key,0);
    const rw=festivalReward('討伐祭',2,mode());
    const g=awardShards(world,p,{shards:rw.shards});
    if(rw.title)notice(p,`§c${rw.title}——炎の祭の魁！`);
    notice(p,`§c炎の祭——欠片 +${g.shards}`);
    checkAchievements(world,p);
   }
  }catch{}
 });
 // ── 炉と星の季節の特徴（v2.3.4）: どの季節にも加護と小さな贈り物がある ──
 // 到着の季節の案内（seasonNote）・季節の加護の更新・余韻の粒・流星群の夜の星屑
 const seasonDim=new Map();
 system.runInterval(()=>{
  try{
   if(!hasFeature('realms'))return;
   const day=dayOf(world);
   for(const p of world.getAllPlayers()){
    if(!p?.isValid)continue;
    const dim=p.dimension?.id,nether=dim==='minecraft:the_nether',end=dim==='minecraft:the_end';
    if(!nether&&!end){seasonDim.delete(p.id);continue;}
    if(seasonDim.get(p.id)!==dim){
     seasonDim.set(p.id,dim);
     const note=seasonNote(dim,day),name=nether?netherSeason(day):endSeason(day);
     if(note)notice(p,`${note}（${name}）`);
    }
    const gift=seasonGift(dim,day);
    if(gift)try{p.addEffect?.(gift,20*12,{amplifier:0,showParticles:false});}catch{}
    try{
     const at={x:p.location.x,y:p.location.y+1.2,z:p.location.z};
     if(nether&&netherSeason(day)==='燃炉')p.dimension.spawnParticle('minecraft:basic_flame_particle',{x:at.x+(Math.random()-.5)*1.6,y:at.y+.8,z:at.z+(Math.random()-.5)*1.6});
     if(end&&endSeason(day)==='流星祭')p.dimension.spawnParticle('minecraft:endrod',{x:at.x+(Math.random()-.5)*2.4,y:at.y+1.6+Math.random()*1.6,z:at.z+(Math.random()-.5)*2.4});
    }catch{/* 余韻の粒だけ */}
    if(end&&Math.random()<meteorGiftOdds(day)){
     try{if(give(p,ns+'star_shard',1))notice(p,'§5流れ星のかけらが足もとに落ちた！');}catch{}
    }
   }
  }catch{/* 季節の余韻だけ */}
 },120);
 // 季節の獲物: 盛んの界の魔物は季節の素材を落とす（ネザーの炎の一族・エンドの虚の一族）
 safeSub('world','after','entityDie',e=>{
  try{
   const p=e.damageSource?.damagingEntity;
   if(!p?.isValid||p.typeId!=='minecraft:player'||!e.deadEntity?.isValid)return;
   const day=dayOf(world),dim=e.deadEntity.dimension?.id;
   const prey=seasonPrey(dim,e.deadEntity.typeId,day);
   if(prey&&Math.random()<Math.min(.9,prey.odds)){
    if(give(p,ns+prey.id,1))notice(p,prey.note);
   }
  }catch{/* 季節の獲物だけ */}
 });

 // ── レイド（§13 の段階 13): 3 日周期・波状の巣敵・最後に巣の主 ──
 const raidState=()=>{try{return JSON.parse(String(world.getDynamicProperty(ns+'raid_v1')??'null'));}catch{return null;}};
 const writeRaid=s=>{try{world.setDynamicProperty(ns+'raid_v1',JSON.stringify(s));}catch{}};
 system.runInterval(()=>{
  try{
   if(!hasFeature('realms'))return;
   const era=raidOpen(dayOf(world));
   const s=raidState();
   const enders=world.getAllPlayers().filter(p=>p?.isValid&&p.dimension?.id==='minecraft:the_end');
   const force=Number(world.getDynamicProperty(ns+'raid_force_v1')??0)===1;
   if(!s||(s.era!==era&&force)){
    if(enders.length&&(canStartRaid(enders)||force)){
     if(force)world.setDynamicProperty(ns+'raid_force_v1',0);
     const plan=raidPlan(seedHash(world),era);
     writeRaid({era,wave:1,waves:plan.waves,remaining:plan.foesPerWave,plan});
     announce(world,`§c異変——「${plan.bossName}」の群れがエンドに湧いた（全 ${plan.waves} 波）`);
     for(const p of enders.slice(0,4))try{
      for(let i=0;i<plan.foesPerWave;i++){
       const b=p.dimension.spawnEntity?.(i%2?'hakkai:foe_0_3':'hakkai:foe_1_2',{x:p.location.x+(Math.random()*10-5),y:p.location.y+2,z:p.location.z+(Math.random()*10-5)});
       b?.addTag?.('hakkai_raid');
      }
     }catch{}
    }
   }else if(s.remaining<=0&&s.wave<s.waves){
    s.wave++;s.remaining=s.plan.foesPerWave+s.wave;writeRaid(s);
    announce(world,`§c第 ${s.wave} 波——もつれるように湧く`);
    for(const p of enders)try{
     for(let i=0;i<s.remaining;i++){
      const b=p.dimension.spawnEntity?.('hakkai:foe_2_1',{x:p.location.x+(Math.random()*12-6),y:p.location.y+2,z:p.location.z+(Math.random()*12-6)});
      b?.addTag?.('hakkai_raid');
     }
    }catch{}
   }else if(s.remaining<=0&&s.wave>=s.waves&&!s.boss){
    s.boss=1;writeRaid(s);
    try{
     const p=enders[0]??world.getAllPlayers()[0];
     const b=p.dimension.spawnEntity?.('hakkai:eclipse_colossus',{x:p.location.x+6,y:p.location.y,z:p.location.z+6});
     if(b)b.nameTag='§c巣の主';
    }catch{}
    announce(world,'§c巣の主が姿を現した——');
   }
  }catch(err){report('レイド',err);}
 },120);
 safeSub('world','after','entityDie',e=>{
  try{
   const s=raidState();
   if(s&&e.deadEntity?.hasTag?.('hakkai_raid')){s.remaining--;writeRaid(s);}
   if(s&&s.boss&&e.deadEntity?.typeId===ns+'eclipse_colossus'){
    writeRaid(null);
    const rw=raidReward(s.plan,mode());
    const near=playersNear(world,{dim:e.deadEntity.dimension.id,x:e.deadEntity.location.x,z:e.deadEntity.location.z},32);
    for(const p of near){
     const g=awardShards(world,p,{shards:rw.shards,cores:rw.cores,seals:rw.seals});
     notice(p,`§cレイド制圧——欠片 +${g.shards}・核 +${g.cores}${rw.seals?`・印 +${rw.seals}`:''}`);
     if(rw.title)notice(p,`§e称号: ${rw.title}`);
     bumpCounter(world,p,'raids',1);checkAchievements(world,p);
    }
   }
  }catch{}
 });

 // ── 自動工房（§13 の段階 13): 工房値 400 で解放・素材を預けて無人運転 ──
 const hubKey=ns+'auto_hub_v1';
 const readHub=()=>{try{return JSON.parse(String(world.getDynamicProperty(hubKey)??'null'))||{built:false,in:0,out:0,machines:1};}catch{return {built:false,in:0,out:0,machines:1};}};
 const writeHub=h=>{try{world.setDynamicProperty(hubKey,JSON.stringify(h));}catch{}};
 system.runInterval(()=>{
  try{
   if(!hasFeature('town'))return;
   const h=readHub();if(!h.built)return;
   const recipe=hasFeature('war')?{costs:[{id:'minecraft:iron_ingot',count:1}],output:ns+'war_ammo',amount:4}:{costs:[{id:'minecraft:iron_ingot',count:1}],output:'minecraft:iron_ingot',amount:1};
   const runs=Math.min(4,autoRuns(recipe,{'minecraft:iron_ingot':h.in}));
   if(!runs)return;
   const r=autoHarvest(recipe,runs);
   h.in-=runs*recipe.costs[0].count;h.out+=r.amount;
   writeHub(h);
   for(let i=0;i<r.workshopPoints;i++)try{addWorkshopPoint(world,report);}catch{break;}
  }catch{/* 無人運転だけ */}
 },1200);
 const autoMenu=p=>menu(p,p=>{(async()=>{
  const ws=workshopOf(world),h=readHub();
  if(!autoUnlocked(ws))return notice(p,`§c自動工房は工房値 ${AUTO_WORKSHOP_NEED} から（現在 ${ws}）`);
  if(!h.built){
   const machines=1+Math.min(2,Math.floor(countItem(p,'minecraft:copper_ingot')/8));
   const plan=planHub({machines:[...Array(machines)].map(()=>({kind:'press'})),powerSu:machines*180});
   const pick=await form(p,'§e自動工房の建設',`§7機械 ${machines} 台（銅インゴット ${machines*8} を動力の心臓に）\n§7鉄 1 を預けるごとに 1 分で加工。工房値も積み上がる`,['§a建てる','§7閉じる']);
   if(pick!==0)return;
   if(!plan.ok)return notice(p,'§c'+plan.why);
   if(!takeItem(p,'minecraft:copper_ingot',machines*8))return notice(p,'§c銅インゴットが足りない');
   h.built=true;h.machines=machines;h.in=0;h.out=0;writeHub(h);
   notice(p,'§e自動工房が動き出した——鉄を預けると勝手に加工する');
  }else{
   const pick=await form(p,'§e自動工房',`§7機械 ${h.machines} 台｜素材の鉄 ${h.in}｜出来た分 ${h.out}`,['§e鉄インゴットを 8 預ける',h.out>0?'§a出来た分を受け取る':'§8出来た分なし','§7閉じる']);
   if(pick===0){if(takeItem(p,'minecraft:iron_ingot',8)){h.in+=8;writeHub(h);notice(p,'§e預けた——1 分ごとに加工する');}else notice(p,'§c鉄が足りない');}
   else if(pick===1&&h.out>0){
    const out=hasFeature('war')?ns+'war_ammo':'minecraft:iron_ingot';
    give(p,out,h.out);h.out=0;writeHub(h);notice(p,`§a受け取った（${out.split(':').pop()} ×）`);
   }
  }
 })().catch(err=>report('自動工房',err));});

 // ── 終幕の扉の位置を記録（転送網の節）＋エンディング後の実体 ──
 safeSub('world','before','playerInteractWithBlock',e=>{
  try{
   if(e.block?.typeId!==ns+'finale_door')return;
   const list=readList(world,ns+'portal_net_v1');
   const at={x:e.block.x,y:e.block.y,z:e.block.z,dim:e.dimension?.id??'minecraft:overworld'};
   if(!list.some(d=>d.x===at.x&&d.y===at.y&&d.z===at.z&&d.dim===at.dim)){
    list.push(at);writeList(world,ns+'portal_net_v1',list.slice(-24));
   }
  }catch{}
 });
 // 弱点の看取り（§10.7): 変異体を倒すたびに 1 つ分かる（全部で 3）
 safeSub('world','after','entityDie',e=>{
  try{
   const p=e.damageSource?.damagingEntity;
   if(!p?.isValid||p.typeId!=='minecraft:player'||!e.deadEntity?.hasTag?.('tengai_mutant'))return;
   const found=Math.min(3,Number(p.getDynamicProperty(ns+'weak_found_v1')??0)+1);
   p.setDynamicProperty(ns+'weak_found_v1',found);
   notice(p,`§d弱点を看取った: ${['頭','体','四肢'][found-1]??'—'}（${found}/3）`);
   bumpCounter(world,p,'weaknesses',1);
  }catch{}
 });
 // エンディング後（§11.3): 記念碑と残響の変異体の常在
 safeSub('world','after','entityDie',e=>{
  try{
   if(e.deadEntity?.typeId!==ns+'eclipse_colossus'||Number(world.getDynamicProperty(ns+'finale_active_v1')??0)!==1)return;
   world.setDynamicProperty(ns+'finale_cleared_v1',1);
   try{
    const at=e.deadEntity.location,b=e.deadEntity.dimension;
    cmd(b,`setblock ${Math.floor(at.x)} ${Math.floor(at.y)} ${Math.floor(at.z)} minecraft:beacon`);
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])cmd(b,`setblock ${Math.floor(at.x)+dx} ${Math.floor(at.y)} ${Math.floor(at.z)+dz} minecraft:gold_block`);
   }catch{}
   announce(world,'§d記念碑が立った——世界は静かに続いていく');
  }catch{}
 });
 system.runInterval(()=>{
  try{
   if(Number(world.getDynamicProperty(ns+'finale_cleared_v1')??0)!==1)return;
   const at=world.getAbsoluteTime(),phase=at%24000;
   if(phase<13000||phase>23000)return;
   const day=Math.floor(at/24000);
   if(world.getDynamicProperty(ns+'echo_mut_day_v1')===day)return;
   const players=world.getAllPlayers().filter(p=>p?.isValid);
   if(!players.length)return;
   const p=players[Math.floor(Math.random()*players.length)];
   const list=(p.dimension.getEntities?.({location:p.location,maxDistance:32})??[]).filter(x=>x!==p&&/^hakkai:(foe|wild)_/.test(x.typeId)&&!x.hasTag?.('tengai_mutant'));
   if(list.length){
    world.setDynamicProperty(ns+'echo_mut_day_v1',day);
    const foe=list[Math.floor(Math.random()*list.length)];
    const serial=1+Number(world.getDynamicProperty(ns+'mutant_serial_v1')??0);
    world.setDynamicProperty(ns+'mutant_serial_v1',serial);
    const m=composeMutant(seedHash(world),foe.typeId,serial);
    foe.addTag?.('tengai_mutant');
    foe.setDynamicProperty?.('tengai_mutant_hpmul',m.hpMul??7);
    try{foe.nameTag=`§d${m.name}・残響`;}catch{}
    announce(world,`§d残響——${m.name} が姿を現した`);
   }
  }catch{/* 残響だけ */}
 },600);

 // ── 連合の工房値還元（1 分ごと) ──
 system.runInterval(()=>{
  try{
   const donated=Number(world.getDynamicProperty(ns+'alliance_donated_v1')??0),tier=allianceTier(donated);
   const pts=alliancePointsPerMinute(tier.name);
   if(pts>0)for(let i=0;i<pts;i++)try{addWorkshopPoint(world,report);}catch{break;}
  }catch{/* 還元だけ */}
 },1200);

 return {forgeMenu,altarMenu,autoMenu,raiseFoeHit};
}
