// 見つける楽しさ（v7.3.0）の計算だけの部分：銘品・徘徊する強敵・宝の地図。
//
// 銘品（めいひん）は、風記の装備（gear_*）に「銘」と特別な効果を刻んだ一点もの。
// 作業台では作れず、徘徊する強敵・大遺構・宝の地図・守護獣からだけ手に入る。
// 効果はアイテムの保存値（hakkai:mei）と説明文に書き、攻撃や被弾のときに働く。
// ゲームの状態には触れない（抽選は rand() を受け取る）ので、試験から直接呼べる。
import {catalog} from './data.js';
import {REALM_ATTRS} from './realm_loot.js';

export const MEI_KEY='hakkai:mei';
export const TREASURE_KEY='hakkai:treasure';
export const NAMED_TAG='hakkai_named';
export const NAMED_KEY='hakkai:named';
export const TREASURE_MAP='hakkai:treasure_map';

export const REALM_LABELS=Object.freeze(['始まりの草原','霧の森','砂の回廊','氷の鏡湖','雷の断崖','闇の地下庭園','空の浮島群','時の終着駅']);

export const RARITIES=Object.freeze([
 Object.freeze({id:'good',name:'良品',color:'§a',affixes:1}),
 Object.freeze({id:'fine',name:'逸品',color:'§9',affixes:2}),
 Object.freeze({id:'treasure',name:'秘宝',color:'§d',affixes:3}),
 Object.freeze({id:'legend',name:'伝説',color:'§6',affixes:3})
]);
// 手に入れた場所ごとの、良品・逸品・秘宝・伝説の割合
export const SOURCES=Object.freeze({
 elite:Object.freeze([.5,.35,.12,.03]),
 guardian:Object.freeze([.3,.45,.2,.05]),
 treasure:Object.freeze([.15,.45,.3,.1]),
 relic:Object.freeze([0,.55,.35,.1]),
 // v8.0.0 地下遺跡の覇者：伝説が出やすい
 lord:Object.freeze([0,.3,.45,.25]),
 // v9.0.0 大建造物の主：何度も戻ってくるので覇者より控えめ
 keeper:Object.freeze([.1,.45,.35,.1]),
 // v9.1.0 探検家の位の褒美：節目ごとに一度きりなので良いものが出やすい
 explorer:Object.freeze([0,.4,.42,.18]),
 // v10.0.0 超大建造物の主：大建造物の主より手ごわいので、伝説が出やすい
 titan:Object.freeze([0,.35,.43,.22])
});
// v8.0.0 伝説の銘品は専用の武器（hakkai:legend_N、legend_weapons.js）になる
export const LEGEND_KINDS=Object.freeze(['剣','扇','槍','剣','ハンマー','斧','槍','剣']);

// 効果。value(t) は界の段階 t（0〜7、伝説は +2）での強さ。
export const WEAPON_AFFIXES=Object.freeze([
 {id:'pursuit',name:'追撃',adj:'追い打ちの',w:5,value:t=>2+Math.floor(t*.6),text:v=>`当てると35%で ${v} の追加ダメージ`},
 {id:'leech',name:'吸命',adj:'血吸いの',w:4,value:t=>1+Math.floor(t/3),text:v=>`当てると30%で体力を ${v} 回復`},
 {id:'crit',name:'会心',adj:'必中の',w:4,value:t=>50+t*5,text:v=>`15%で一撃の ${v}% を上乗せ`},
 {id:'frost',name:'凍て',adj:'霜降りの',w:4,value:t=>2+Math.floor(t/3),text:v=>`当てると25%で相手を ${v} 秒遅くする`},
 {id:'blaze',name:'灼熱',adj:'灼けた',w:4,value:t=>3+Math.floor(t/3),text:v=>`当てると25%で相手を ${v} 秒燃やす`},
 {id:'gale',name:'疾風',adj:'疾風の',w:3,value:t=>3+Math.floor(t/4),text:v=>`当てると ${v} 秒足が速くなる（6秒ごと）`},
 {id:'thunder',name:'雷鳴',adj:'雷鳴の',w:3,value:t=>3+t,text:v=>`当てると10%でまわりの敵に ${v} の雷`},
 {id:'hunter',name:'狩人',adj:'狩人の',w:3,value:t=>20+t*3,text:v=>`強敵・守護獣・番人に ${v}% 増しのダメージ`}
].map(a=>Object.freeze(a)));
export const ARMOR_AFFIXES=Object.freeze([
 {id:'swift',name:'俊足',adj:'韋駄天の',w:4,value:()=>1,text:()=>'身につけている間、足が速い'},
 {id:'guard',name:'堅守',adj:'不動の',w:2,value:()=>1,text:()=>'身につけている間、受けるダメージが減る'},
 {id:'leap',name:'跳躍',adj:'天跳びの',w:4,value:()=>1,text:()=>'身につけている間、高く跳べる'},
 {id:'owl',name:'夜目',adj:'梟の',w:3,value:()=>1,text:()=>'身につけている間、暗くても見える'},
 {id:'mend',name:'再生',adj:'癒やしの',w:4,value:t=>3+Math.floor(t/3),text:v=>`攻撃を受けると25%で ${v} 秒体力が回復`},
 {id:'thorns',name:'反撃',adj:'茨の',w:4,value:t=>2+Math.floor(t/2),text:v=>`近くの敵に殴られると ${v} のダメージを返す`}
].map(a=>Object.freeze(a)));
const AFFIX=new Map([...WEAPON_AFFIXES,...ARMOR_AFFIXES].map(a=>[a.id,a]));
export const affixById=id=>AFFIX.get(id);

// 伝説の銘品：界ごとに1つ、名前と効果の組み合わせが決まっている一点もの。
export const LEGENDS=Object.freeze([
 {realm:0,name:'颯',read:'はやて',affixes:['gale','pursuit','crit'],lore:'草原を渡る風を、そのまま鍛えたという。'},
 {realm:1,name:'朧月',read:'おぼろづき',affixes:['frost','leech','crit'],lore:'霧の夜にしか鍛冶場の火が見えなかった。'},
 {realm:2,name:'陽炎',read:'かげろう',affixes:['blaze','pursuit','hunter'],lore:'砂王の墓守が最後まで手放さなかった。'},
 {realm:3,name:'白鏡',read:'しろかがみ',affixes:['frost','crit','leech'],lore:'鏡湖の氷に映った刃だけが本物だという。'},
 {realm:4,name:'鳴神',read:'なるかみ',affixes:['thunder','pursuit','gale'],lore:'振るうたび、断崖のどこかで雷が鳴る。'},
 {realm:5,name:'冥灯',read:'めいとう',affixes:['leech','hunter','blaze'],lore:'地底宮の主の灯を、柄に封じてある。'},
 {realm:6,name:'天翔',read:'あまかける',affixes:['gale','thunder','crit'],lore:'浮島から浮島へ、持ち主を運んだという。'},
 {realm:7,name:'刻断',read:'ときたち',affixes:['hunter','crit','frost'],lore:'時守の刻を一度だけ断ち切った刃。'}
].map(l=>Object.freeze(l)));

// 徘徊する強敵の二つ名（界ごと）
export const EPITHETS=Object.freeze([
 ['荒れ風','千本棘','嵐呼び','古株','白たてがみ','野分'],
 ['霧喰い','苔むす王','百年杉','迷わせ','青灯','夜霧の主'],
 ['砂嵐','赤い牙','墓荒らし','陽灼け','千年蠍','蜃気楼'],
 ['凍て牙','白銀','鏡割り','吹雪の子','氷河','霜の王'],
 ['雷落とし','鋼の角','百雷','嵐の目','銅の王','稲妻'],
 ['闇喰い','紫晶の王','深淵','灯消し','坑道の主','冥い目'],
 ['雲裂き','天つ風','空の王','竜巻','浮島喰い','白い翼'],
 ['刻喰い','止まり時計','逆さ針','無音','終の番','永劫']
].map(a=>Object.freeze(a)));

const clamp01=v=>Number.isFinite(v)?Math.min(.999999,Math.max(0,v)):0;
function weighted(list,u){
 const total=list.reduce((s,e)=>s+e.w,0);let x=u*total;
 for(const e of list){x-=e.w;if(x<0)return e;}
 return list[list.length-1];
}
export function rollRarity(source,rand){
 const shares=SOURCES[source]??SOURCES.elite;let x=clamp01(rand());
 for(let i=0;i<shares.length;i++){x-=shares[i];if(x<0)return i;}
 return shares.length-1;
}
// v2.3.13: カタログ外の最強装備も銘品になる（全武器・防具の銘品化）。
// 覚醒鎧 9 種は tier1、極・守護継承・統合装と戦役銃 6 種は tier2（最上位）。
// 入手源の門は baseGear の引数 apex で決まる: 覇者=1・超大建造物の主=2。
// さらに秘宝以上でしか混ざらず、混ざる確率自体も低い（tier1 は 5 割・tier2 は 3 割）。
export const APEX_GEAR=Object.freeze([
 ...['夜渡り装・覚醒の鎧','翠嵐の覚醒鎧','霧晶の覚醒鎧','金砂の覚醒鎧','氷華の覚醒鎧','紫電の覚醒鎧','深翠の覚醒鎧','天翼の覚醒鎧','時環の覚醒鎧'].map((name,i)=>Object.freeze({id:`gear_${187+i}`,name,kind:'鎧',tier:1})),
 ...['翠嵐・極の覚醒鎧','霧晶・極の覚醒鎧','金砂・極の覚醒鎧','氷華・極の覚醒鎧','紫電・極の覚醒鎧','深翠・極の覚醒鎧','天翼・極の覚醒鎧','時環・極の覚醒鎧'].map((name,i)=>Object.freeze({id:`gear_${196+i}`,name,kind:'鎧',tier:2})),
 ...['翠嵐・守護継承鎧','霧晶・守護継承鎧','金砂・守護継承鎧','氷華・守護継承鎧','紫電・守護継承鎧','深翠・守護継承鎧','天翼・守護継承鎧','時環・守護継承鎧'].map((name,i)=>Object.freeze({id:`gear_${204+i}`,name,kind:'鎧',tier:2})),
 Object.freeze({id:'gear_212',name:'八界統合装・風記の継承鎧',kind:'鎧',tier:2}),
 Object.freeze({id:'gear_213',name:'八界統合装・風記の永劫鎧',kind:'鎧',tier:2}),
 ...['ピストル','ショットガン','アサルトライフル','機関銃','狙撃銃','携帯砲'].map((name,i)=>Object.freeze({id:`war_${['pistol','shotgun','rifle','machine_gun','sniper','cannon'][i]}`,name:`戦役銃・${name}`,kind:'銃',tier:2})),
].map(g=>Object.freeze(g)));
// 銘品の入手源ごとの最強装備の門。覇者と超大主だけが最強装備の銘品を落とせる。
export const APEX_SOURCES=Object.freeze({lord:1,titan:2});
const ARMOR_KINDS=new Set(['鎧','兜','靴','脛当て']);
export const isArmorKind=kind=>ARMOR_KINDS.has(kind);
// レギンスはカタログに無い（armor_series.js の 4 部位セットの脚）。元の鎧
// （gear_010・026・…・170）の属性と格を引き継ぎ、銘品の対象に加える。
const LEG_NAMES=['霧銀装 I','深影装 I','紅蓮装 I','大地装 I','雷光装 I','霧銀装 II','深影装 II','紅蓮装 II','大地装 II','雷光装 II','霧銀装 III'];
export const LEGGINGS=LEG_NAMES.map((label,i)=>{
 const chest=catalog.find(g=>g.id===`gear_${String(10+16*i).padStart(3,'0')}`);
 return chest&&Object.freeze({id:`series_leggings_${String(i).padStart(2,'0')}`,name:`${label}のレギンス`,label:`${label}のレギンス`,kind:'脛当て',a:chest.a,rank:chest.rank});
}).filter(Boolean);
// 界と銘の格から、もとにする装備を選ぶ。前半の界は I・II、後半は II・III。
// v2.3.13: 引数 apex（入手源の門）が 1 以上で、秘宝以上のときだけ最強装備の
// 銘品（APEX_GEAR）が混ざる。tier1 は 5 割、tier2 は 3 割の確率で池に加わる。
export function baseGear(realm,rarity,rand,{weapon=false,apex=0}={}){
 const attrs=REALM_ATTRS[realm]??REALM_ATTRS[0];
 const rank=realm<4?(rarity>=2?2:1):(rarity>=2?3:2);
 const fits=g=>attrs.includes(g.a)&&(!weapon||!isArmorKind(g.kind));
 const everything=[...catalog,...LEGGINGS];
 let pool=everything.filter(g=>g.rank===rank&&fits(g));
 if(!pool.length)pool=everything.filter(g=>fits(g));
 if(!pool.length)pool=catalog.filter(g=>!isArmorKind(g.kind));
 if(apex>=1&&rarity>=2&&clamp01(rand())<.5)pool=[...pool,...APEX_GEAR.filter(g=>g.tier===1)];
 if(apex>=2&&rarity>=2&&clamp01(rand())<.3)pool=[...pool,...APEX_GEAR.filter(g=>g.tier>=2)];
 return pool[Math.floor(clamp01(rand())*pool.length)];
}
// 銘品を1つ抽選する。返すのはアイテムを作るための情報だけ。
export function rollMei(realm,source,rand){
 const r=Number.isInteger(realm)&&realm>=0&&realm<8?realm:0;
 const rarity=rollRarity(source,rand);
 if(rarity===3){
  const legend=LEGENDS[r],t=Math.min(9,r+2);
  return {realm:r,rarity,legend:r,gear:`legend_${r}`,baseName:`伝説の${LEGEND_KINDS[r]}`,armor:false,affixes:legend.affixes.map(id=>[id,AFFIX.get(id).value(t)])};
 }
 const g=baseGear(r,rarity,rand,{apex:source==='titan'?2:source==='lord'?1:0}),armor=isArmorKind(g.kind),pool=[...(armor?ARMOR_AFFIXES:WEAPON_AFFIXES)];
 const affixes=[];
 for(let i=0;i<RARITIES[rarity].affixes&&pool.length;i++){
  const a=weighted(pool,clamp01(rand()));pool.splice(pool.indexOf(a),1);
  affixes.push([a.id,a.value(r+(rarity>=2?1:0))]);
 }
 return {realm:r,rarity,gear:g.id,baseName:g.name,armor,affixes};
}
// 名前・説明文・保存値
export function meiName(m){
 const R=RARITIES[m.rarity];
 if(m.legend!==undefined){const l=LEGENDS[m.legend];return `${R.color}「${l.name}」§r§7（${m.baseName}）`;}
 return `${R.color}${AFFIX.get(m.affixes[0]?.[0])?.adj??''}${m.baseName}`;
}
export function meiLore(m){
 const R=RARITIES[m.rarity],lines=[`${R.color}【銘品・${R.name}】`];
 for(const [id,v] of m.affixes){const a=AFFIX.get(id);if(a)lines.push(`§b${a.name}§7：${a.text(v)}`);}
 if(m.legend!==undefined){const l=LEGENDS[m.legend];lines.push(`§8${l.read}――${l.lore}`);}
 lines.push(`§8${REALM_LABELS[m.realm]}で見つけた`);
 return lines;
}
export const meiData=m=>JSON.stringify({v:1,r:m.rarity,t:m.realm,a:m.affixes,...(m.legend!==undefined?{l:m.legend}:{})});
// 保存値を読む。壊れていたら undefined（ふつうの装備として扱う）。
export function readMei(raw){
 if(typeof raw!=='string'||raw.length>400)return undefined;
 try{
  const d=JSON.parse(raw);
  if(d?.v!==1||!Array.isArray(d.a))return undefined;
  const affixes=d.a.filter(x=>Array.isArray(x)&&AFFIX.has(x[0])&&Number.isFinite(x[1])).map(([id,v])=>[id,Math.max(0,Math.min(200,v))]);
  return {rarity:Math.max(0,Math.min(3,d.r|0)),realm:Math.max(0,Math.min(7,d.t|0)),affixes,legend:Number.isInteger(d.l)?d.l:undefined};
 }catch{return undefined;}
}
export const affixValue=(mei,id)=>mei?.affixes.find(a=>a[0]===id)?.[1];

// 徘徊する強敵
export function namedProfile(realm,species,rand){
 const r=Number.isInteger(realm)&&realm>=0&&realm<8?realm:0,list=EPITHETS[r];
 const epithet=list[Math.floor(clamp01(rand())*list.length)];
 return {realm:r,epithet,species:species.id,name:`§6〈${epithet}〉${species.name}`,
  // 体力の上乗せ（health_boost の強さ：1段で +4）、攻撃・守りの効果。
  // v8.0.0：体力も攻撃も大きく上げ、後半の界では守りも固い。さらに特技を持つ。
  boost:6+2*r,strength:1+Math.floor(r/2),resistance:r>=4?1:0,
  abilities:pickAbilities(r>=4?2:1,rand)};
}
// v8.0.0 強敵の特技：
//  enrage 怒り … 体力が半分を切ると、力と速さが上がる
//  quake  地揺れ … 近くのプレイヤーを地面ごと揺らして吹き飛ばす（約5秒ごと）
//  summon 呼び声 … 体力が6割を切ると、手下を2体呼ぶ（1回だけ）
//  mend   再生 … 体力が3割を切ると、しばらく再生する（1回だけ）
export const NAMED_ABILITIES=Object.freeze({
 enrage:Object.freeze({name:'怒り'}),quake:Object.freeze({name:'地揺れ'}),summon:Object.freeze({name:'呼び声'}),mend:Object.freeze({name:'再生'})
});
function pickAbilities(n,rand){
 const pool=Object.keys(NAMED_ABILITIES),out=[];
 for(let i=0;i<n&&pool.length;i++)out.push(pool.splice(Math.floor(clamp01(rand())*pool.length),1)[0]);
 return out;
}
// v8.0.0 地下遺跡の覇者：遺跡の奥で目覚める、強敵よりはるかに強いぬし。特技はすべて持つ。
export const LORD_TAG='hakkai_lord';
export function lordProfile(realm,species,ruinName){
 const r=Number.isInteger(realm)&&realm>=0&&realm<8?realm:0;
 return {realm:r,epithet:'覇者',species:species.id,lord:true,ruin:ruinName,name:`§c【${ruinName??'遺跡'}の覇者】${species.name}`,
  boost:14+3*r,strength:2+Math.floor(r/2),resistance:1,abilities:Object.keys(NAMED_ABILITIES)};
}
// 探索中、次に強敵を呼ぶか。dt は前回の判定からの tick。
export const NAMED_COOLDOWN=[3600,6000];
export const NAMED_CHANCE=.045;
export function namedRoll({moved,fromArrival,cooldownLeft,nearbyNamed,peaceful},u){
 if(peaceful||nearbyNamed||cooldownLeft>0)return false;
 if(!(moved>=8)||!(fromArrival>=96))return false;
 return clamp01(u)<NAMED_CHANCE;
}

// 宝の地図
const DIRS=['東','南東','南','南西','西','北西','北','北東'];
// Minecraft の向き：x が東、z が南。
export function direction(from,to){
 const a=Math.atan2(to.z-from.z,to.x-from.x);
 return DIRS[((Math.round(a/(Math.PI/4))%8)+8)%8];
}
export function treasureTarget(realm,from,rand){
 const angle=clamp01(rand())*Math.PI*2,d=160+Math.floor(clamp01(rand())*240);
 return {r:realm,x:Math.round(from.x+Math.cos(angle)*d),z:Math.round(from.z+Math.sin(angle)*d)};
}
export function readTreasure(raw){
 if(typeof raw!=='string'||raw.length>120)return undefined;
 try{const t=JSON.parse(raw);return Number.isInteger(t?.r)&&t.r>=0&&t.r<8&&Number.isFinite(t.x)&&Number.isFinite(t.z)?{r:t.r,x:t.x,z:t.z}:undefined;}catch{return undefined;}
}
export const DIG_RADIUS=4;
export const NEAR_RADIUS=40;
export function treasureHint(target,at){
 const d=Math.hypot(target.x-at.x,target.z-at.z);
 if(d<=DIG_RADIUS)return {dig:true,distance:d};
 if(d<=NEAR_RADIUS)return {dig:false,near:true,distance:d,text:`§6地図が震えている…宝は ${direction(at,target)} に あと約${Math.max(1,Math.round(d))}ブロック`};
 const band=d<100?Math.round(d/10)*10:Math.round(d/25)*25;
 return {dig:false,near:false,distance:d,text:`§e宝は ${direction(at,target)} に 約${band}ブロック`};
}
