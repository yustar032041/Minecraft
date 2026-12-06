import {GameMode} from '@minecraft/server';
import {KINGDOM_KEY,readKingdomCharter} from './kingdom_charter.js';
import {showDepthsGallery} from './depths_discoveries.js';
import {showDefenseGallery} from './village_defense_records.js';
import {showDarkMuseumRecord} from './dark_progress.js';

// The registry never writes blocks. Registered individuals inside the venue are
// kept from despawning (wild mobs lose their despawn group, vanilla hostiles
// get a name tag only when unnamed) and, while protection is on, receive
// short damage/fire immunity effects and are walked back if they wander just
// outside. The founder can also take a living mob into the museum's holding
// room: the single entity is saved to a world structure (all its data), the
// record is written, and only then the original is removed; releasing places
// it back exactly once. Unloaded is never treated as death.
export const MUSEUM_KEY='hakkai:kingdom_museum_v1';
export const VAULT_MAX=12,EXHIBIT_MAX=24,GUARD_RANGE=32,MUSEUM_INCOME_MAX=30;
const VAULT_ID=/^hakkai:mv_\d{1,9}$/;
export const DESPAWNING=Object.freeze(new Set(['minecraft:zombie','minecraft:husk','minecraft:skeleton','minecraft:spider','minecraft:creeper','minecraft:enderman','minecraft:slime']));
export const EXHIBIT_HINTS=Object.freeze({
 'minecraft:cow':'草原','minecraft:pig':'草原','minecraft:sheep':'草原','minecraft:chicken':'草原','minecraft:rabbit':'砂漠・雪原','minecraft:fox':'タイガ','minecraft:wolf':'森・タイガ','minecraft:cat':'村・沼地の小屋','minecraft:horse':'平原・サバンナ','minecraft:donkey':'平原','minecraft:goat':'山の斜面','minecraft:panda':'竹林のジャングル','minecraft:parrot':'ジャングル','minecraft:frog':'沼地','minecraft:turtle':'砂浜','minecraft:axolotl':'繁茂した洞窟の水','minecraft:bee':'花の森','minecraft:camel':'砂漠の村','minecraft:sniffer':'海底遺跡の卵から','minecraft:zombie':'夜の地上','minecraft:husk':'夜の砂漠','minecraft:skeleton':'夜の地上','minecraft:spider':'夜の地上','minecraft:creeper':'夜の地上','minecraft:enderman':'夜の地上・ジ・エンド','minecraft:slime':'沼地・スライムチャンク'
});
const EXCLUDED_TAGS=['hakkai_village_war_enemy','hakkai_war_outpost_enemy','hakkai_frontline_enemy','hakkai_territory_enemy','hakkai_worldwar_enemy','hakkai_rush_enemy','hakkai_depths_enemy','hakkai_dark_dungeon_enemy'];
export const VANILLA_EXHIBITS=Object.freeze({
 'minecraft:cow':'ウシ','minecraft:pig':'ブタ','minecraft:sheep':'ヒツジ','minecraft:chicken':'ニワトリ','minecraft:rabbit':'ウサギ','minecraft:fox':'キツネ','minecraft:wolf':'オオカミ','minecraft:cat':'ネコ','minecraft:horse':'ウマ','minecraft:donkey':'ロバ','minecraft:goat':'ヤギ','minecraft:panda':'パンダ','minecraft:parrot':'オウム','minecraft:frog':'カエル','minecraft:turtle':'カメ','minecraft:axolotl':'ウーパールーパー','minecraft:bee':'ミツバチ','minecraft:camel':'ラクダ','minecraft:sniffer':'スニッファー','minecraft:zombie':'ゾンビ','minecraft:husk':'ハスク','minecraft:skeleton':'スケルトン','minecraft:spider':'クモ','minecraft:creeper':'クリーパー','minecraft:enderman':'エンダーマン','minecraft:slime':'スライム'
});
// 博物館の使い方（演台・鐘の画面から開く）。
export const MUSEUM_HOWTO='§e(1) 会場を作る：§r国の本拠の鐘→国の台帳→生き物博物館。演台を置いた建物の中で「かんたん登録」を選ぶと、近くの演台のまわり（横25×25・高さ14）が会場になります。自分で範囲を決めたい時は「範囲を選ぶ」。\n§e(2) 生き物を連れてくる：§rリードや餌で会場に連れて来て、囲いに入れます。\n§e(3) 展示する：§r演台をしゃがんで使い「会場内の生き物をまとめて展示登録」。1体ずつなら、素手か時渡りの羅針盤で生き物をしゃがんで使います（最大24体）。\n§e(4) 遠くの生き物：§r会場の外の生き物に羅針盤を持ってしゃがんで使うと、リード1本で収容庫（12体）へ送れます。演台の「収容庫から放す」で会場に出すと自動で展示されます。\n展示が会場にいる日は、入館料が国庫に入ります。展示の保護をオンにすると、展示は会場内で傷を受けません。登録や収容は国を登録した人が行います。';
export const EASY_HALF=12,EASY_DOWN=1,EASY_UP=12;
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
export function setupKingdomMuseum({world,system,form,menu,state,labels={},observe=()=>{},notice=()=>{},report=()=>{},structures:structureSource,space=p=>p.getComponent?.('minecraft:inventory')?.container,credit=()=>false,records=()=>undefined,realmNames=[]}){
 // world.structureManager cannot be read while scripts are still loading
 // (early execution in @minecraft/server 2.x); read it only when used.
 const structures=structureSource??{delete:(...a)=>world.structureManager.delete(...a),createFromWorld:(...a)=>world.structureManager.createFromWorld(...a),get:(...a)=>world.structureManager.get(...a),place:(...a)=>world.structureManager.place(...a)};
 const names={...VANILLA_EXHIBITS,...labels},lastInside=new Map();
 function load(){
  const raw=world.getDynamicProperty(MUSEUM_KEY);if(raw===undefined)return;
  if(typeof raw!=='string')throw Error('invalid museum record');const c=JSON.parse(raw);
  if(!c||c.v!==1||typeof c.charter!=='string'||c.charter.length>1024||typeof c.owner!=='string'||!c.owner||c.owner.length>256||typeof c.dimension!=='string'||!c.dimension||c.dimension.length>128||!coord(c.bell)||!coord(c.desk)||!coord(c.min)||!coord(c.max)||!Array.isArray(c.exhibits)||c.exhibits.length>24)throw Error('invalid museum');
  const bounds=museumBounds(c.min,c.max);if(!bounds||!['x','y','z'].every(k=>c.min[k]===bounds.min[k]&&c.max[k]===bounds.max[k])||!inside(c.desk,c)||dist(c.desk,c.bell)>256||dist(c.min,c.bell)>256||dist(c.max,c.bell)>256)throw Error('invalid museum area');
  const ids=new Set();for(const x of c.exhibits){if(!x||typeof x.id!=='string'||!x.id||x.id.length>256||typeof x.type!=='string'||!Object.hasOwn(names,x.type)||ids.has(x.id))throw Error('invalid museum exhibit');ids.add(x.id);}
  if(c.guard!==undefined&&typeof c.guard!=='boolean')throw Error('invalid museum guard');
  for(const k of ['paid','seq'])if(c[k]!==undefined&&(!Number.isSafeInteger(c[k])||c[k]<0))throw Error('invalid museum '+k);
  if(c.vault!==undefined){if(!Array.isArray(c.vault)||c.vault.length>VAULT_MAX)throw Error('invalid museum vault');const keys=new Set();for(const x of c.vault){if(!x||typeof x.s!=='string'||!VAULT_ID.test(x.s)||keys.has(x.s)||typeof x.type!=='string'||!Object.hasOwn(names,x.type))throw Error('invalid museum vault item');keys.add(x.s);}}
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
   persist(e);await form(p,'§b展示中の生き物',`${label(e.typeId)}\n今、登録した実物を会場内で確認しています。通常の挙動や敵対性は変わりません。`,[['閉じる']]);return;
  }
  if(!founder(p,c))return notice(p,'§e未登録です。展示の登録は国の登録者が行います');
  if(c.exhibits.length>=EXHIBIT_MAX)return notice(p,'§e展示記録は24件までです');
  const answer=await form(p,'§b生き物を展示登録？',`${label(e.typeId)}を博物館の展示に記録します。登録した個体はデスポーンしなくなります（野生の敵は名札が付く場合があります）。展示の保護がオンなら、会場内では傷や炎を受けず、会場のすぐ外（${GUARD_RANGE}ブロック以内）へ出ると最後にいた会場内へ戻ります。囲いは各自で用意し、他の人の生き物を無断で登録しないでください。`,[['この個体を登録'],['戻る']]);
  if(answer!==0||world.getDynamicProperty(MUSEUM_KEY)!==raw||!founder(p,c)||!canInteract(p,e)||c.exhibits.some(x=>x.id===e.id))return;
  save({...c,exhibits:[...c.exhibits,{id:e.id,type:e.typeId}]});persist(e);try{observe(p,e);}catch(err){report('博物館の自然観察',err);}notice(p,'§a展示を登録しました。実際の個体はそのままです');
 }catch(err){report('博物館の展示',err);notice(p,'§e展示を登録できません。記録を確認してください');}}
 async function visit(p,desk){try{
  const c=load(),raw=world.getDynamicProperty(MUSEUM_KEY);if(!c||!sameCharter(c)||!atDesk(p,c)||dist(desk,c.desk)!==0)return;
  const rows=c.exhibits.map(x=>status(x,c)),present=rows.filter(x=>x.entity).length;
  const vault=c.vault??[],w=wanted(c);
  const answer=await form(p,'§6生き物博物館',`会場内で確認できる展示 ${present}/${c.exhibits.length}体（最大${EXHIBIT_MAX}件）・展示した種類 ${w.have}/${w.total}。未読込と消失は区別できません。\n展示の保護：${guardOn(c)?'オン（会場内で無敵・すぐ外から連れ戻す）':'オフ'}｜収容庫 ${vault.length}/${VAULT_MAX}\n「まとめて展示登録」で会場内の生き物を一度に展示できます。1体ずつなら、素手か時渡りの羅針盤で生き物をしゃがんで使います。会場の外の生き物は、時渡りの羅針盤を持ってしゃがんで使うと、リード1本で収容庫へ送れます（国の登録者）。展示が会場内にいると、1日1回入館料が国庫に入ります（最大${MUSEUM_INCOME_MAX}）。`,[['展示一覧'],['展示記録を外す'],['戻る'],['種類別の展示状況'],['近くの登録個体'],['地下遠征の発見資料'],['自分の防衛記録'],['闇の地下迷宮の記録'],[`収容庫から放す（${vault.length}/${VAULT_MAX}）`],[guardOn(c)?'展示の保護をオフにする':'展示の保護をオンにする'],['八界の発見展示'],['次に展示したい生き物'],['§a会場内の生き物をまとめて展示登録'],['博物館の使い方']]);
  if(!atDesk(p,c)||world.getDynamicProperty(MUSEUM_KEY)!==raw||!sameCharter(c))return;
  if(answer===8){if(!founder(p,c))return notice(p,'§e収容庫は国の登録者が扱います');return await release(p,c,raw);}
  if(answer===9){if(!founder(p,c))return notice(p,'§e保護の切り替えは国の登録者が行います');save({...c,guard:!guardOn(c)});return notice(p,guardOn(c)?'§a展示の保護をオフにしました':'§a展示の保護をオンにしました');}
  if(answer===10)return form(p,'§6八界の発見展示',`${p.name??'あなた'}の旅の記録\n${discoveryText(p)}\n\n記録は旅商人の「探索と展示の取引」「豪華な品」の条件にもなります。`,[['戻る']]);
  if(answer===13)return form(p,'博物館の使い方',MUSEUM_HOWTO,[['戻る']]);
  if(answer===12)return await registerAll(p,c,raw);
  if(answer===11)return form(p,'次に展示したい生き物',`展示した種類 ${w.have}/${w.total}。まだ展示していない生き物と、見つかりやすい場所です。\n${w.rows.join('\n')||'すべての種類を展示しました！'}`,[['戻る']]);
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
 // Keep a registered individual from despawning. Wild realm animals lose
 // their natural-spawn despawn group; vanilla hostiles get a name tag only
 // when they have none (a named mob does not despawn). Others are untouched.
 function persist(e){try{
  if(!e?.isValid)return;
  if(/^hakkai:wild_[0-7]_[0-2]$/.test(e.typeId))e.triggerEvent('hakkai:exhibit');
  else if(DESPAWNING.has(e.typeId)&&!e.nameTag)e.nameTag=`展示・${label(e.typeId)}`;
 }catch(err){report('展示の消失防止',err);}}
 const guardOn=c=>c.guard!==false;
 // Owner checks for a mob the founder wants to take in. Pets of someone
 // else, ridden, riding or leashed animals and combat enemies are refused.
 function captureIssue(p,e){try{
  if(!e?.isValid||typeof e.id!=='string'||!Object.hasOwn(names,e.typeId))return '博物館で扱えない生き物です';
  if(EXCLUDED_TAGS.some(tag=>e.hasTag(tag)))return '戦闘中の敵は収容できません';
  const tame=e.getComponent?.('minecraft:tameable');if(tame?.isTamed&&tame.tamedToPlayerId&&tame.tamedToPlayerId!==p.id)return 'ほかの人のペットは収容できません';
  if(e.getComponent?.('minecraft:rideable')?.getRiders?.().length||e.getComponent?.('minecraft:riding'))return '騎乗中の生き物は収容できません';
  if(e.getComponent?.('minecraft:leashable')?.isLeashed)return 'リードを外してから収容してください';
  if(e.dimension.id!==p.dimension.id||dist(p.location,e.location)>6)return '生き物に近づいてください';
  return '';
 }catch{return '生き物を確認できません';}}
 function canCapture(p,e){try{const c=load();return !!(c&&sameCharter(c)&&founder(p,c)&&!(e.dimension.id===c.dimension&&inside(e.location,c))&&Object.hasOwn(names,e?.typeId));}catch{return false;}}
 const cellOf=l=>({x:Math.floor(l.x),y:Math.floor(l.y),z:Math.floor(l.z)});
 function countLeads(p){try{const inv=space(p);let n=0;for(let i=0;i<inv.size;i++){const it=inv.getItem(i);if(it?.typeId==='minecraft:lead')n+=it.amount;}return n;}catch{return 0;}}
 function takeLead(p){const inv=space(p);for(let i=0;i<inv.size;i++){const it=inv.getItem(i);if(it?.typeId!=='minecraft:lead')continue;if(it.amount>1){it.amount-=1;inv.setItem(i,it);}else inv.setItem(i,undefined);return true;}return false;}
 async function capture(p,e){try{
  const c=load(),raw=world.getDynamicProperty(MUSEUM_KEY);if(!c||!sameCharter(c)||!canCapture(p,e))return;
  const issue=captureIssue(p,e);if(issue)return notice(p,`§e${issue}`);
  const vault=c.vault??[];if(vault.length>=VAULT_MAX)return notice(p,`§e博物館の収容庫がいっぱいです（${VAULT_MAX}体）。演台で放してください`);
  if(countLeads(p)<1)return notice(p,'§e収容にはリード1本が必要です');
  const type=e.typeId,answer=await form(p,'§b博物館へ収容？',`${label(type)}を博物館の収容庫へ送ります（${vault.length}/${VAULT_MAX}）。リード1本を使います。\\n個体のデータ（色・名前・持ち物など）はそのまま保存され、博物館の演台の「収容庫から放す」で会場に出せます。ほかの人の生き物は了承を得てから収容してください。`,[['収容する'],['やめる']]);
  if(answer!==0)return;
  const ready=()=>world.getDynamicProperty(MUSEUM_KEY)===raw&&sameCharter(c)&&canCapture(p,e)&&!captureIssue(p,e)&&e.typeId===type&&countLeads(p)>0;
  if(!ready())return notice(p,'§e状況が変わったため収容を中止しました');
  // The saved cell must hold this entity alone, so nothing else is copied.
  const d=e.dimension,cell=cellOf(e.location);
  const others=d.getEntities({location:cell,volume:{x:1,y:1,z:1}}).filter(x=>x.id!==e.id&&x.typeId!=='minecraft:player');
  if(others.length)return notice(p,'§eほかの生き物や物が重なっています。少し離してから収容してください');
  const seq=(c.seq??0)+1,sid=`hakkai:mv_${seq}`;
  try{structures.delete(sid);}catch{}
  structures.createFromWorld(sid,d,cell,cell,{includeBlocks:false,includeEntities:true,saveMode:'World'});
  if(!structures.get(sid))throw Error('holding structure unavailable');
  if(!ready()){try{structures.delete(sid);}catch{}return notice(p,'§e状況が変わったため収容を中止しました');}
  const next=JSON.stringify({...c,seq,vault:[...vault,{s:sid,type}]});
  world.setDynamicProperty(MUSEUM_KEY,next);
  try{if(world.getDynamicProperty(MUSEUM_KEY)!==next)throw Error('museum record changed');e.remove();if(e.isValid)throw Error('mob still present');}
  catch(err){try{if(world.getDynamicProperty(MUSEUM_KEY)===next)world.setDynamicProperty(MUSEUM_KEY,raw);}catch{}try{structures.delete(sid);}catch{}throw err;}
  try{takeLead(p);}catch(err){report('収容のリード',err);}
  notice(p,`§a${label(type)}を博物館の収容庫へ送りました（${vault.length+1}/${VAULT_MAX}）`);
 }catch(err){report('博物館への収容',err);notice(p,'§e収容できませんでした。生き物はそのままです');}}
 async function release(p,c,raw){
  const vault=c.vault??[];if(!vault.length)return form(p,'収容庫','収容庫は空です。会場の外の生き物に時渡りの羅針盤を持ってしゃがんで使うと、リード1本で収容できます（国の登録者のみ）。',[['戻る']]);
  const pick=await form(p,`収容庫（${vault.length}/${VAULT_MAX}）`,'選んだ生き物を、いま立っている場所に放します。会場の中に立ってください。空きがあれば自動で展示登録します。',[...vault.map((x,i)=>[`${i+1}. ${label(x.type)}`]),['戻る']]);
  if(!Number.isInteger(pick)||pick<0||pick>=vault.length||!atDesk(p,c)||!founder(p,c)||world.getDynamicProperty(MUSEUM_KEY)!==raw)return;
  if(!inside(p.location,c))return notice(p,'§e会場の中に立ってから放してください');
  const x=vault[pick],d=p.dimension,cell=cellOf(p.location),near=()=>d.getEntities({type:x.type,location:{x:cell.x+.5,y:cell.y,z:cell.z+.5},maxDistance:4});
  const before=new Set(near().map(e=>e.id));
  // Remove the capsule from the record first: a structure that was placed is
  // never offered again, so a failure can lose a release but cannot copy it.
  const rest={...c,vault:vault.filter((_,i)=>i!==pick)},restRaw=JSON.stringify(rest);
  world.setDynamicProperty(MUSEUM_KEY,restRaw);if(world.getDynamicProperty(MUSEUM_KEY)!==restRaw)return;
  try{structures.place(x.s,d,cell,{includeBlocks:false,includeEntities:true});}
  catch(err){if(world.getDynamicProperty(MUSEUM_KEY)===restRaw)world.setDynamicProperty(MUSEUM_KEY,raw);report('収容庫から放す',err);return notice(p,'§e放せませんでした。収容庫に残っています');}
  try{structures.delete(x.s);}catch(err){report('収容庫の整理',err);}
  const e=near().find(e=>!before.has(e.id));
  if(!e)return notice(p,`§e${label(x.type)}を放しましたが、個体を確認できませんでした`);
  persist(e);
  const now=load();if(now&&now.exhibits.length<EXHIBIT_MAX&&canShow(e,now)&&!now.exhibits.some(y=>y.id===e.id)){save({...now,exhibits:[...now.exhibits,{id:e.id,type:e.typeId}]});lastInside.set(e.id,{x:e.location.x,y:e.location.y,z:e.location.z});return notice(p,`§a${label(x.type)}を放し、展示に登録しました`);}
  notice(p,`§a${label(x.type)}を放しました${now&&now.exhibits.length>=EXHIBIT_MAX?'（展示記録が満員のため未登録）':''}`);
 }
 // 会場の中にいる、まだ展示していない生き物をまとめて登録する（国の登録者のみ）。
 function candidatesInside(c){
  const center={x:(c.min.x+c.max.x+1)/2,y:(c.min.y+c.max.y+1)/2,z:(c.min.z+c.max.z+1)/2};
  const radius=Math.hypot(c.max.x-c.min.x+1,c.max.y-c.min.y+1,c.max.z-c.min.z+1)/2+1;
  const have=new Set(c.exhibits.map(x=>x.id)),out=[];
  let list=[];try{list=world.getDimension(c.dimension).getEntities({location:center,maxDistance:radius});}catch{return out;}
  for(const e of list){if(out.length>=EXHIBIT_MAX)break;if(e?.typeId==='minecraft:player'||have.has(e?.id)||!canShow(e,c))continue;out.push(e);}
  return out;
 }
 async function registerAll(p,c,raw){
  if(!founder(p,c))return notice(p,'§e展示の登録は国を登録した人が行います');
  const room=EXHIBIT_MAX-c.exhibits.length;if(room<=0)return notice(p,`§e展示記録は${EXHIBIT_MAX}件までです。「展示記録を外す」で空けてください`);
  const found=candidatesInside(c).slice(0,room);
  if(!found.length)return form(p,'まとめて展示登録','会場の中に、まだ展示していない生き物が見つかりません。\n生き物を会場の範囲に連れて来てから、もう一度選んでください。展示できるのは動物・八界の野生の生き物・一部の敵です。',[['戻る']]);
  const counts=new Map();for(const e of found)counts.set(label(e.typeId),(counts.get(label(e.typeId))??0)+1);
  const yes=await form(p,'§bまとめて展示登録？',`会場の中の${found.length}体を展示に登録します（空き ${room}件）。\n${[...counts].map(([n,k])=>`・${n} ×${k}`).join('\n')}\n登録した個体はデスポーンしなくなります（野生の敵には名札が付く場合があります）。ほかの人の生き物は了承を得てから登録してください。`,[['登録する'],['戻る']]);
  if(yes!==0||!atDesk(p,c)||!founder(p,c)||world.getDynamicProperty(MUSEUM_KEY)!==raw)return;
  const now=load();if(!now)return;
  const have=new Set(now.exhibits.map(x=>x.id)),add=[];
  for(const e of found){if(now.exhibits.length+add.length>=EXHIBIT_MAX)break;if(have.has(e.id)||!canShow(e,now))continue;add.push(e);have.add(e.id);}
  if(!add.length)return notice(p,'§e生き物が会場から出たため、登録できませんでした');
  save({...now,exhibits:[...now.exhibits,...add.map(e=>({id:e.id,type:e.typeId}))]});
  for(const e of add){try{persist(e);lastInside.set(e.id,{x:e.location.x,y:e.location.y,z:e.location.z});}catch{}try{observe(p,e);}catch(err){report('博物館の自然観察',err);}}
  notice(p,`§a${add.length}体を展示に登録しました`);
 }
 // かんたん登録：プレイヤーの近く（8ブロック以内）でいちばん近い演台を探す。
 function nearestLectern(p){
  const d=p.dimension,o={x:Math.floor(p.location.x),y:Math.floor(p.location.y),z:Math.floor(p.location.z)};let best,bestD=Infinity;
  for(let dy=-3;dy<=4;dy++)for(let dx=-8;dx<=8;dx++)for(let dz=-8;dz<=8;dz++){
   const q={x:o.x+dx,y:o.y+dy,z:o.z+dz};let b;try{b=d.getBlock(q);}catch{continue;}
   if(b?.typeId!=='minecraft:lectern')continue;const n=dist(q,o);if(n<bestD){bestD=n;best=q;}
  }
  return best;
 }
 async function easyRegister(p,t,charter){
  const desk=nearestLectern(p);
  if(!desk)return form(p,'かんたん登録','近くに演台が見つかりません。\n博物館にする建物の中に演台を置き、その近く（8ブロック以内）でもう一度選んでください。演台は作業台で板材のハーフブロック4個と本棚1個から作れます。',[['戻る']]);
  const a={x:desk.x-EASY_HALF,y:desk.y-EASY_DOWN,z:desk.z-EASY_HALF},b={x:desk.x+EASY_HALF,y:desk.y+EASY_UP,z:desk.z+EASY_HALF},bounds=museumBounds(a,b);
  if(!bounds||dist(bounds.min,t.l)>256||dist(bounds.max,t.l)>256)return notice(p,'§e演台が国の本拠の鐘から遠すぎます（256ブロック以内）');
  const raw=world.getDynamicProperty(MUSEUM_KEY);
  const yes=await form(p,'§6この演台で博物館を登録？',`演台：X ${desk.x} Y ${desk.y} Z ${desk.z}\n会場：演台を中心に横${EASY_HALF*2+1}×${EASY_HALF*2+1}、高さ${EASY_DOWN+EASY_UP+1}ブロック（${bounds.min.x},${bounds.min.y},${bounds.min.z} ～ ${bounds.max.x},${bounds.max.y},${bounds.max.z}）。\nブロックは書き換えません。囲いは自分たちで用意してください。範囲は土地の保護にはなりません。`,[['登録する'],['戻る']]);
  if(yes!==0||!atBell(p,t))return;
  const {raw:now,value}=readKingdomCharter(world);
  if(now!==charter||value?.owner!==p.id||world.getDynamicProperty(MUSEUM_KEY)!==raw||raw!==undefined)return notice(p,'§e国や博物館の登録が変わりました。開き直してください');
  try{if(p.dimension.getBlock(desk)?.typeId!=='minecraft:lectern')return notice(p,'§e演台がなくなりました');}catch{return;}
  save({v:1,charter,owner:p.id,dimension:t.d.id,bell:{...t.l},desk:{...desk},...bounds,exhibits:[]});
  notice(p,'§a博物館を登録しました。演台をしゃがんで使うと展示を管理できます',160);
 }
 function wanted(c){
  const have=new Set(c.exhibits.map(x=>x.type));const rows=[];
  for(const type of Object.keys(names)){if(have.has(type))continue;const m=type.match(/^hakkai:wild_([0-7])_/);rows.push(`・${label(type)}｜${m?`${realmNames[+m[1]]??'八界'}の野生`:EXHIBIT_HINTS[type]??'各地'}`);}
  return {have:have.size,total:Object.keys(names).length,rows};
 }
 function discoveryText(p){
  const r=records(p);if(!r)return '記録を読めません。';
  const line=(name,n,max)=>`${name}：${n}${max?`/${max}`:''}`;
  return [line('八界巡礼帳の地点',r.discoveries??0,72),line('八界の名所',r.landmarks??0),line('三層探検（浮島・海底・大空洞）',r.frontier??0,3),line('到達した界',r.gates??0,8),line('大遺構を踏破した界',r.relics??0,8),line('地下遠征の階',r.depthFloors??0,3),line('闇の地下迷宮の最高危険度',r.dark??0)].join('\n');
 }
 // Every 100 ticks from main. Only acts near players (venue loaded), only on
 // registered individuals of this charter's museum.
 function tick(day){try{
  const c=load();if(!c||!sameCharter(c))return;
  if(!world.getAllPlayers().some(p=>{try{return p.dimension.id===c.dimension&&dist(p.location,c.desk)<128;}catch{return false;}}))return;
  const species=new Set();let present=0;
  for(const x of c.exhibits){let e;try{e=world.getEntity(x.id);}catch{continue;}
   if(!e?.isValid||e.typeId!==x.type||e.dimension.id!==c.dimension)continue;
   const l=e.location;
   if(inside(l,c)){present++;species.add(x.type);lastInside.set(x.id,{x:l.x,y:l.y,z:l.z});
    if(guardOn(c))try{e.addEffect('resistance',140,{amplifier:4,showParticles:false});e.addEffect('fire_resistance',140,{amplifier:0,showParticles:false});}catch{}
    continue;}
   const back=lastInside.get(x.id);
   if(guardOn(c)&&back&&['x','y','z'].every(k=>l[k]>=c.min[k]-GUARD_RANGE&&l[k]<c.max[k]+1+GUARD_RANGE))try{e.teleport(back);}catch{}
  }
  if(Number.isSafeInteger(day)&&day>=0&&present&&(c.paid===undefined||day>c.paid)){
   const amount=Math.min(MUSEUM_INCOME_MAX,species.size*3+present);
   const fresh=world.getDynamicProperty(MUSEUM_KEY);save({...c,paid:day});
   if(world.getDynamicProperty(MUSEUM_KEY)!==fresh)try{credit(amount,species.size,present);}catch(err){report('博物館の入館料',err);}
  }
 }catch(err){report('博物館の見回り',err);}}
 function isDesk(p,b){try{const c=load();return !!(c&&sameCharter(c)&&p.dimension.id===c.dimension&&dist(b,c.desk)===0);}catch{return false;}}
 async function openAtBell(p,t){try{
  if(!atBell(p,t))return;const {raw:charter,value}=readKingdomCharter(world);if(!value||value.dimension!==t.d.id||!['x','y','z'].every(k=>t.l[k]===value.bell[k]))return notice(p,'§e国の本拠で開いてください');
  const c=load(),raw=world.getDynamicProperty(MUSEUM_KEY),isOwner=value.owner===p.id;
  const text=c?`登録済み：${c.dimension} X ${c.desk.x} Y ${c.desk.y} Z ${c.desk.z}。展示記録 ${c.exhibits.length}/24。${c.charter!==charter?'これは以前の国の記録です。':''}`:'博物館は未登録です。建物の中に演台を置き、その近くで「かんたん登録」を選ぶのがいちばん簡単です（国を登録した人が操作）。';
  const answer=await form(p,'§6国の博物館',`${text}\n9×9×5〜64×64×32ブロックの範囲を選びます。入口の演台と対角の点を指定。建物・囲いの完成や保護は確認せず、ブロックを書き換えません。`,[c?['博物館の登録を解除']:['範囲を選ぶ'],['戻る'],...(c?[]:[['§aかんたん登録（近くの演台のまわりを会場にする）']]),['博物館の使い方']]);
  if(answer===(c?2:3))return form(p,'博物館の使い方',MUSEUM_HOWTO,[['戻る']]);
  if(!c&&answer===2){if(!isOwner)return notice(p,'§e博物館の登録は国を登録した人が行います');if(!atBell(p,t)||world.getDynamicProperty(KINGDOM_KEY)!==charter||world.getDynamicProperty(MUSEUM_KEY)!==raw)return;return await easyRegister(p,t,charter);}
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
 return {load,openAtBell,select,isDesk,canInteract,exhibit,visit,registeredSpecies,canCapture,capture,tick};
}
