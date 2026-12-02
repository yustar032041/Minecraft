import {GameMode} from '@minecraft/server';
import {KINGDOM_KEY,readKingdomCharter} from './kingdom_charter.js';
import {showDepthsGallery} from './depths_discoveries.js';
import {showDefenseGallery} from './village_defense_records.js';
import {showDarkMuseumRecord} from './dark_progress.js';

// This registry never moves, cages, renames, tags, removes, spawns or modifies
// an entity or block. Players bring living mobs to their own enclosures. IDs
// are stored as opaque values and missing/unloaded is never treated as death.
export const MUSEUM_KEY='hakkai:kingdom_museum_v1';
const EXCLUDED_TAGS=['hakkai_village_war_enemy','hakkai_war_outpost_enemy','hakkai_frontline_enemy','hakkai_territory_enemy','hakkai_worldwar_enemy','hakkai_rush_enemy','hakkai_depths_enemy','hakkai_dark_dungeon_enemy'];
export const VANILLA_EXHIBITS=Object.freeze({
 'minecraft:cow':'ウシ','minecraft:pig':'ブタ','minecraft:sheep':'ヒツジ','minecraft:chicken':'ニワトリ','minecraft:rabbit':'ウサギ','minecraft:fox':'キツネ','minecraft:wolf':'オオカミ','minecraft:cat':'ネコ','minecraft:horse':'ウマ','minecraft:donkey':'ロバ','minecraft:goat':'ヤギ','minecraft:panda':'パンダ','minecraft:parrot':'オウム','minecraft:frog':'カエル','minecraft:turtle':'カメ','minecraft:axolotl':'ウーパールーパー','minecraft:bee':'ミツバチ','minecraft:camel':'ラクダ','minecraft:sniffer':'スニッファー','minecraft:zombie':'ゾンビ','minecraft:husk':'ハスク','minecraft:skeleton':'スケルトン','minecraft:spider':'クモ','minecraft:creeper':'クリーパー','minecraft:enderman':'エンダーマン','minecraft:slime':'スライム'
});
const modes=[GameMode.Survival,GameMode.Adventure,GameMode.Creative];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const coord=p=>p&&['x','y','z'].every(k=>Number.isSafeInteger(p[k])&&Math.abs(p[k])<29999000);
const inside=(p,c)=>['x','y','z'].every(k=>Number.isFinite(p?.[k])&&p[k]>=c.min[k]&&p[k]<c.max[k]+1);
export function museumBounds(a,b){
 if(!coord(a)||!coord(b))return;const min={},max={};for(const k of ['x','y','z']){min[k]=Math.min(a[k],b[k]);max[k]=Math.max(a[k],b[k]);}
 const x=max.x-min.x+1,y=max.y-min.y+1,z=max.z-min.z+1;
 if(x<9||x>64||z<9||z>64||y<5||y>32)return;
 return {min,max};
}
export function setupKingdomMuseum({world,system,form,menu,state,labels={},observe=()=>{},notice=()=>{},report=()=>{}}){
 const names={...VANILLA_EXHIBITS,...labels};
 function load(){
  const raw=world.getDynamicProperty(MUSEUM_KEY);if(raw===undefined)return;
  if(typeof raw!=='string')throw Error('invalid museum record');const c=JSON.parse(raw);
  if(!c||c.v!==1||typeof c.charter!=='string'||c.charter.length>1024||typeof c.owner!=='string'||!c.owner||c.owner.length>256||typeof c.dimension!=='string'||!c.dimension||c.dimension.length>128||!coord(c.bell)||!coord(c.desk)||!coord(c.min)||!coord(c.max)||!Array.isArray(c.exhibits)||c.exhibits.length>24)throw Error('invalid museum');
  const bounds=museumBounds(c.min,c.max);if(!bounds||!['x','y','z'].every(k=>c.min[k]===bounds.min[k]&&c.max[k]===bounds.max[k])||!inside(c.desk,c)||dist(c.desk,c.bell)>256||dist(c.min,c.bell)>256||dist(c.max,c.bell)>256)throw Error('invalid museum area');
  const ids=new Set();for(const x of c.exhibits){if(!x||typeof x.id!=='string'||!x.id||x.id.length>256||typeof x.type!=='string'||!Object.hasOwn(names,x.type)||ids.has(x.id))throw Error('invalid museum exhibit');ids.add(x.id);}
  return c;
 }
 const save=c=>world.setDynamicProperty(MUSEUM_KEY,c===undefined?undefined:JSON.stringify(c));
 const sameCharter=c=>world.getDynamicProperty(KINGDOM_KEY)===c.charter;
 const eligible=p=>{try{return p?.isValid&&p.typeId==='minecraft:player'&&modes.includes(p.getGameMode());}catch{return false;}};
 function atBell(p,t){try{return eligible(p)&&p.dimension.id===t.d.id&&dist(p.location,t.l)<24&&t.d.isChunkLoaded(t.l)&&['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId);}catch{return false;}}
 function founder(p,c){try{const {raw,value}=readKingdomCharter(world);return eligible(p)&&raw===c.charter&&value?.owner===p.id&&c.owner===p.id;}catch{return false;}}
 function atDesk(p,c){try{return eligible(p)&&p.dimension.id===c.dimension&&dist(p.location,c.desk)<=7&&p.dimension.isChunkLoaded(c.desk)&&p.dimension.getBlock(c.desk)?.typeId==='minecraft:lectern';}catch{return false;}}
 function canShow(e,c){try{return e?.isValid&&typeof e.id==='string'&&e.id.length>0&&e.id.length<=256&&Object.hasOwn(names,e.typeId)&&e.dimension.id===c.dimension&&inside(e.location,c)&&!EXCLUDED_TAGS.some(tag=>e.hasTag(tag));}catch{return false;}}
 function status(x,c){try{
  const e=world.getEntity(x.id);if(!e?.isValid||e.typeId!==x.type)return {text:'未読込または不在'};
  if(e.dimension.id!==c.dimension)return {text:'会場の外'};
  const loc=e.location;if(!['x','y','z'].every(k=>Number.isFinite(loc?.[k])&&Math.abs(loc[k])<29999000))return {text:'未読込または不在'};
  const point={x:Math.floor(loc.x),y:Math.floor(loc.y),z:Math.floor(loc.z)};
  if(!e.dimension.isChunkLoaded(point))return {text:'未読込または不在'};
  return inside(loc,c)?{text:'会場内',entity:e,point}:{text:'会場の外',point};
 }catch{return {text:'未読込または不在'};}}
 // A snapshot of a loaded, same-dimension registered individual, not a live
 // tracker. Never move, load, tag or otherwise alter the animal or world.
 function directionTo(from,to){
  if(!from||!to||!['x','y','z'].every(k=>Number.isFinite(from[k])&&Number.isFinite(to[k])))return '';
  const dx=to.x+.5-from.x,dz=to.z+.5-from.z,metres=Math.round(Math.hypot(dx,dz));
  let dir='足元付近';if(metres>=2){const a=Math.atan2(dz,dx);dir=['東','南東','南','南西','西','北西','北','北東'][(Math.round(a/(Math.PI/4))+8)%8];}
  return `\n表示時の位置 X ${to.x} Y ${to.y} Z ${to.z}｜水平約${metres}ブロック ${dir}。動く場合があります。`;
 }
 function label(type){return names[type]??type;}
 function canInteract(p,e){try{const c=load();return !!(c&&sameCharter(c)&&eligible(p)&&p.dimension.id===c.dimension&&inside(p.location,c)&&dist(p.location,e.location)<=6&&canShow(e,c));}catch{return false;}}
 async function exhibit(p,e){try{
  const c=load(),raw=world.getDynamicProperty(MUSEUM_KEY);if(!c||!canInteract(p,e)||!sameCharter(c))return;
  const existing=c.exhibits.find(x=>x.id===e.id);
  if(existing){
   // The old nature journal remains authoritative; only observing the actual
   // nearby entity can award its existing record, not a remote ledger view.
   try{observe(p,e);}catch(err){report('博物館の自然観察',err);}
   await form(p,'§b展示中の生き物',`${label(e.typeId)}\n今、登録した実物を会場内で確認しています。通常の挙動や敵対性は変わりません。`,[['閉じる']]);return;
  }
  if(!founder(p,c))return notice(p,'§e未登録です。展示の登録は国の登録者が行います');
  if(c.exhibits.length>=24)return notice(p,'§e展示記録は24件までです');
  const answer=await form(p,'§b生き物を展示登録？',`${label(e.typeId)}を博物館の展示に記録します。個体は移動・固定・保存されません。逃走、死亡、デスポーンや敵からの被害は防げません。囲いと名札は各自で用意し、他の人の生き物を無断で登録しないでください。`,[['この個体を登録'],['戻る']]);
  if(answer!==0||world.getDynamicProperty(MUSEUM_KEY)!==raw||!founder(p,c)||!canInteract(p,e)||c.exhibits.some(x=>x.id===e.id))return;
  save({...c,exhibits:[...c.exhibits,{id:e.id,type:e.typeId}]});try{observe(p,e);}catch(err){report('博物館の自然観察',err);}notice(p,'§a展示を登録しました。実際の個体はそのままです');
 }catch(err){report('博物館の展示',err);notice(p,'§e展示を登録できません。記録を確認してください');}}
 async function visit(p,desk){try{
  const c=load(),raw=world.getDynamicProperty(MUSEUM_KEY);if(!c||!sameCharter(c)||!atDesk(p,c)||dist(desk,c.desk)!==0)return;
  const rows=c.exhibits.map(x=>status(x,c)),present=rows.filter(x=>x.entity).length;
  const answer=await form(p,'§6生き物博物館',`会場内で確認できる展示 ${present}/${c.exhibits.length}体（最大24件）。未読込と消失は区別できません。展示の生物は固定・保護されません。実物の近くで時渡りの羅針盤を持ってしゃがみ、使うと観察・展示登録ができます。`,[['展示一覧'],['展示記録を外す'],['戻る'],['種類別の展示状況'],['近くの登録個体'],['地下遠征の発見資料'],['自分の防衛記録'],['闇の地下迷宮の記録']]);
  if(!atDesk(p,c)||world.getDynamicProperty(MUSEUM_KEY)!==raw||!sameCharter(c))return;
  if(answer===5)return await showDepthsGallery(p,{form,notice,eligible:()=>atDesk(p,c)&&world.getDynamicProperty(MUSEUM_KEY)===raw&&sameCharter(c)});
  if(answer===6)return await showDefenseGallery(p,{form,notice,report,eligible:()=>atDesk(p,c)&&world.getDynamicProperty(MUSEUM_KEY)===raw&&sameCharter(c)});
  if(answer===7)return await showDarkMuseumRecord(p,{form,notice,eligible:()=>atDesk(p,c)&&world.getDynamicProperty(MUSEUM_KEY)===raw&&sameCharter(c)});
  if(answer===0){const selected=await form(p,'展示一覧','会場内：読み込まれた個体が範囲内。会場外：個体は見えるが範囲外。未読込または不在：死亡とは限りません。',[...c.exhibits.map((x,i)=>[`${i+1}. ${label(x.type)}｜${rows[i].text}`]),['戻る']]);
   if(!atDesk(p,c)||world.getDynamicProperty(MUSEUM_KEY)!==raw||!sameCharter(c)||!Number.isInteger(selected)||selected<0||selected>=c.exhibits.length)return;
   const x=c.exhibits[selected],current=status(x,c);return form(p,label(x.type),`${current.text}。${current.point?directionTo(p.location,current.point):'\n位置は表示できません。'}\n登録個体を自動で動かしたり、保護・復元したりしません。観察記録は、会場内の実物を近くで使った人にだけ記録を試みます。`,[['戻る']]);}
  if(answer===3){
   // On-demand and bounded by the 24 stored IDs; counts describe only the
   // latest lookup, not the number alive or a census of all animals.
   const groups=new Map();for(const x of c.exhibits){const counts=groups.get(x.type)??{inside:0,outside:0,unknown:0};const current=status(x,c);if(current.text==='会場内')counts.inside++;else if(current.text==='会場の外')counts.outside++;else counts.unknown++;groups.set(x.type,counts);}
   const summary=[...groups].map(([type,n])=>`${label(type)}：会場内${n.inside} / 会場外${n.outside} / 未読込または不在${n.unknown}`).join('\n')||'展示記録はまだありません。';
   return form(p,'種類別の展示状況',`登録 ${c.exhibits.length}個体・${groups.size}種類。以下は表示時の確認で、生存数ではありません。未読込と不在は区別できません。\n${summary}`,[['戻る']]);
  }
  if(answer===4){
   // Re-read up to 24 registered IDs after the menu. Only same-dimension,
   // loaded and type-matching individuals with a known location are ranked.
   // Missing IDs and animals in another dimension are deliberately excluded.
   const from=p.location,candidates=c.exhibits.map((x,i)=>{const live=status(x,c),q=live.point;const distance=q&&['x','y','z'].every(k=>Number.isFinite(from?.[k]))?Math.hypot(q.x+.5-from.x,q.z+.5-from.z):Infinity;return {x,i,live,distance};}).filter(x=>Number.isFinite(x.distance)).sort((a,b)=>a.distance-b.distance||a.i-b.i);
   const nearest=candidates[0];
   const body=nearest?`${label(nearest.x.type)}｜${nearest.live.text}${directionTo(from,nearest.live.point)}\n読み込まれた登録個体 ${candidates.length}/${c.exhibits.length}件から水平距離で選びました。`:'同じ界で位置を確認できる登録個体はありません。';
   return form(p,'近くの登録個体',`${body}\n未読込・不在・別の界の個体は対象外で、生存数や安全な経路ではありません。自動で移動・固定・観察せず、位置も変わります。`,[['戻る']]);
  }
  if(answer!==1||!founder(p,c)||!c.exhibits.length)return;
  const selected=await form(p,'展示記録を外す','個体には触れません。',[...c.exhibits.map((x,i)=>[`${i+1}. ${label(x.type)}`]),['戻る']]);
  if(!atDesk(p,c)||!founder(p,c)||world.getDynamicProperty(MUSEUM_KEY)!==raw||!Number.isInteger(selected)||selected<0||selected>=c.exhibits.length)return;
  const confirm=await form(p,'展示記録を外す？',`${label(c.exhibits[selected].type)}の記録だけを外します。生き物は消えません。`,[['記録を外す'],['戻る']]);
  if(confirm===0&&atDesk(p,c)&&founder(p,c)&&world.getDynamicProperty(MUSEUM_KEY)===raw){save({...c,exhibits:c.exhibits.filter((_,i)=>i!==selected)});notice(p,'§a展示記録を外しました');}
 }catch(err){report('博物館の台帳',err);notice(p,'§e博物館の台帳を開けません');}}
 function isDesk(p,b){try{const c=load();return !!(c&&sameCharter(c)&&p.dimension.id===c.dimension&&dist(b,c.desk)===0);}catch{return false;}}
 async function openAtBell(p,t){try{
  if(!atBell(p,t))return;const {raw:charter,value}=readKingdomCharter(world);if(!value||value.dimension!==t.d.id||!['x','y','z'].every(k=>t.l[k]===value.bell[k]))return notice(p,'§e国の本拠で開いてください');
  const c=load(),raw=world.getDynamicProperty(MUSEUM_KEY),isOwner=value.owner===p.id;
  const text=c?`登録済み：${c.dimension} X ${c.desk.x} Y ${c.desk.y} Z ${c.desk.z}。展示記録 ${c.exhibits.length}/24。${c.charter!==charter?'これは以前の国の記録です。':''}`:'博物館は未登録です。自分たちで建物と囲いを用意し、国の登録者が範囲を指定します。';
  const answer=await form(p,'§6国の博物館',`${text}\n9×9×5〜64×64×32ブロックの範囲を選びます。入口の演台と対角の点を指定。建物・囲いの完成や保護は確認せず、ブロックを書き換えません。`,[c?['博物館の登録を解除']:['範囲を選ぶ'],['戻る']]);
  if(answer!==0||!isOwner||!atBell(p,t)||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty(MUSEUM_KEY)!==raw)return;
  if(c){const yes=await form(p,'博物館の登録を解除？','範囲と展示の記録を消します。生き物や建物は消えません。',[['解除する'],['戻る']]);if(yes===0&&atBell(p,t)&&world.getDynamicProperty(KINGDOM_KEY)===charter&&world.getDynamicProperty(MUSEUM_KEY)===raw){save(undefined);notice(p,'§a博物館の記録を解除しました');}return;}
  const yes=await form(p,'範囲を選ぶ','3分以内に演台をしゃがんで使い、次に建物の反対側の上角（または下角）のブロックをしゃがんで使います。両点は本拠から256ブロック以内。範囲は建築の保護にはなりません。',[['場所を選ぶ'],['戻る']]);
  if(yes===0&&atBell(p,t)&&world.getDynamicProperty(KINGDOM_KEY)===charter&&world.getDynamicProperty(MUSEUM_KEY)===raw){const s=state(p);s.warSelection=undefined;s.villageBarrelPick=undefined;s.museumSelection={charter,dimension:t.d.id,bell:{...t.l},owner:p.id,expires:system.currentTick+3600};notice(p,'§b3分以内に建物の角にある演台をしゃがんで使ってください',140);}
 }catch(err){report('国の博物館',err);notice(p,'§e博物館の記録を確認できません');}}
 function select(p,at,dimension){try{
  const s=state(p),pick=s.museumSelection;
  if(!pick||!eligible(p)||p.id!==pick.owner||system.currentTick>pick.expires||dimension!==pick.dimension||p.dimension.id!==dimension||!coord(at)||dist(p.location,at)>7||dist(pick.bell,at)>256||world.getDynamicProperty(KINGDOM_KEY)!==pick.charter||world.getDynamicProperty(MUSEUM_KEY)!==undefined||!p.dimension.isChunkLoaded(at)){s.museumSelection=undefined;return notice(p,'§e範囲選択が無効か時間切れです');}
  if(!pick.first){if(p.dimension.getBlock(at)?.typeId!=='minecraft:lectern')return notice(p,'§e最初に建物の角の演台を選んでください');pick.first={...at};return notice(p,'§b反対側の上角または下角を選択。同じ演台をもう一度選ぶと中止します');}
  s.museumSelection=undefined;if(dist(pick.first,at)===0)return notice(p,'§e博物館の範囲選択を中止しました');const bounds=museumBounds(pick.first,at);if(!bounds||dist(bounds.min,pick.bell)>256||dist(bounds.max,pick.bell)>256)return notice(p,'§e範囲は9×9×5〜64×64×32、本拠から256ブロック以内です');
  menu(p,async()=>{const ready=()=>eligible(p)&&p.id===pick.owner&&p.dimension.id===dimension&&dist(p.location,at)<=7&&p.dimension.isChunkLoaded(pick.first)&&p.dimension.getBlock(pick.first)?.typeId==='minecraft:lectern'&&world.getDynamicProperty(KINGDOM_KEY)===pick.charter&&world.getDynamicProperty(MUSEUM_KEY)===undefined;
   if(!ready())return;const yes=await form(p,'博物館の範囲を登録？',`範囲：${bounds.min.x},${bounds.min.y},${bounds.min.z} ～ ${bounds.max.x},${bounds.max.y},${bounds.max.z}。この範囲を記録するだけで、建物や囲いの完成・土地の保護は確認しません。全員の了承を得てください。`,[['登録する'],['戻る']]);
   if(yes===0&&ready()){save({v:1,charter:pick.charter,owner:pick.owner,dimension,bell:pick.bell,desk:pick.first,...bounds,exhibits:[]});notice(p,'§a博物館を登録しました。演台で展示を管理できます');}
  });
 }catch(err){state(p).museumSelection=undefined;report('博物館の範囲選択',err);notice(p,'§e範囲を登録できません');}}
 // This is registered type diversity, not a live census: missing or unloaded
 // individual IDs are intentionally still records until the founder removes them.
 function registeredSpecies(charter){const c=load();if(!c||c.charter!==charter||!sameCharter(c))return 0;return new Set(c.exhibits.map(x=>x.type)).size;}
 return {load,openAtBell,select,isDesk,canInteract,exhibit,visit,registeredSpecies};
}
