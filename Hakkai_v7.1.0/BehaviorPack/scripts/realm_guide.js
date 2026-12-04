// Exploration guide of the endless realms (探索の導き).
//
// A HUD line that points to the nearest great gate (or the nearest relic
// site the player has not conquered yet), with the compass direction, the
// direction relative to where the player is looking and the horizontal
// distance. It never moves the player, loads terrain or changes progress.
//
// Modes (personal, GUIDE_KEY): 0 auto - the gate while this realm's gate has
// not been passed yet; 1 gate - always the nearest gate; 2 relic - the
// nearest unconquered relic site; 3 off. Holding a compass always shows the
// nearest gate, whatever the mode.
export const GUIDE_KEY='hakkai:realm_guide_v1';
export const GUIDE_MODES=Object.freeze(['自動（大門を通過するまで大門を案内）','いつも最寄りの大門','最寄りの未踏破の大遺構','案内を表示しない']);
export const COMPASS_ITEMS=Object.freeze(['minecraft:compass','minecraft:recovery_compass','minecraft:lodestone_compass']);
const DIRS=['東','南東','南','南西','西','北西','北','北東'];
const REL=[['↑','前'],['↗','右前'],['→','右'],['↘','右後ろ'],['↓','後ろ'],['↙','左後ろ'],['←','左'],['↖','左前']];
export const compassDirection=(dx,dz)=>DIRS[((Math.round(Math.atan2(dz,dx)/(Math.PI/4))%8)+8)%8];
// yaw: Minecraft body/head yaw in degrees (0 = facing +Z/south, 90 = -X/west).
export function relativeDirection(yaw,dx,dz){
 const a=(Number(yaw)||0)*Math.PI/180,fx=-Math.sin(a),fz=Math.cos(a),rx=-fz,rz=fx;
 const ahead=dx*fx+dz*fz,right=dx*rx+dz*rz;
 return REL[((Math.round(Math.atan2(right,ahead)/(Math.PI/4))%8)+8)%8];
}
export const readGuideMode=raw=>Number.isInteger(raw)&&raw>=0&&raw<GUIDE_MODES.length?raw:0;
// text for a target {name,x,z} seen from loc with yaw; kind 'gate'|'relic'.
export function guideText(kind,target,loc,yaw){
 const dx=target.x+.5-loc.x,dz=target.z+.5-loc.z,d=Math.hypot(dx,dz);
 const head=kind==='gate'?`§6大門「${target.name}」`:`§d大遺構「${target.name}」`;
 if(d<=20)return `${head}｜すぐそば${kind==='gate'?'：光の柱の下をくぐる':'：封印石にしゃがんで触れる'}`;
 const [arrow,word]=relativeDirection(yaw,dx,dz);
 return `${head}｜${arrow} ${word}・${compassDirection(dx,dz)} 約${Math.round(d)}ブロック`;
}

// ctx: nearestGate(r,x,z), relicsNear(r,x,z) -> [relic], relicDone(p,relic),
// gatePassed(p,r), held(p) -> typeId, form, notice, report.
export function createRealmGuide({ns='hakkai:',nearestGate,relicsNear=()=>[],relicDone=()=>false,gatePassed=()=>false,held=()=>undefined,form,notice=()=>{},report=()=>{}}){
 const cache=new Map(),seen=new Map();
 const realmOf=id=>{const m=new RegExp(`^${ns}realm_([0-7])$`).exec(id??'');return m?Number(m[1]):-1;};
 const mode=p=>{try{return readGuideMode(p.getDynamicProperty(GUIDE_KEY));}catch{return 0;}};
 const yawOf=p=>{try{return p.getRotation().y;}catch{return 0;}};
 function target(p,r,m,compass){
  const l=p.location;
  if(compass||m===1||(m===0&&!gatePassed(p,r))){const g=nearestGate(r,l.x,l.z);return g?['gate',g]:undefined;}
  if(m===2){
   const list=relicsNear(r,l.x,l.z).filter(c=>!relicDone(p,c)).sort((a,b)=>Math.hypot(a.x-l.x,a.z-l.z)-Math.hypot(b.x-l.x,b.z-l.z));
   return list[0]?['relic',list[0]]:undefined;
  }
  return undefined;
 }
 function hud(p,t){
  try{
   if(p?.isValid===false)return '';
   const dim=p.dimension?.id,r=realmOf(dim);if(r<0)return '';
   let compass=false;try{compass=COMPASS_ITEMS.includes(held(p));}catch{}
   const old=cache.get(p.id);if(old&&old.until>t&&old.dim===dim&&old.compass===compass)return old.text;
   const m=mode(p);let text='';
   if(compass||m!==3){const tg=target(p,r,m,compass);if(tg)text=guideText(tg[0],tg[1],p.location,yawOf(p));else if(m===2&&!compass)text='§7大遺構：近くの遺構はすべて踏破済みか、見つかりません';}
   if(cache.size>=128&&!cache.has(p.id))cache.delete(cache.keys().next().value);
   cache.set(p.id,{until:t+10,dim,compass,text});return text;
  }catch(err){report('探索の導き',err);return '';}
 }
 // Once per realm entry: tell where this realm's nearest gate is while it
 // has not been passed yet.
 function playerTick(p){
  try{
   const dim=p.dimension?.id,r=realmOf(dim);
   if(seen.get(p.id)===dim)return;seen.set(p.id,dim);
   if(r<0||gatePassed(p,r))return;
   const l=p.location,g=nearestGate(r,l.x,l.z);if(!g)return;
   const dx=g.x-l.x,dz=g.z-l.z;
   notice(p,`§6この界の大門は${compassDirection(dx,dz)}へ約${Math.round(Math.hypot(dx,dz))}ブロック。くぐると次の界が開きます${mode(p)===3?'（コンパスを持つと方角が出ます）':'（画面に方角を表示中。旅帳の「八界の大門と大遺構」で切り替え）'}`);
  }catch(err){report('探索の導き',err);}
 }
 async function menu(p){
  const m=mode(p);
  const ix=await form(p,'§6探索の導き',`画面に、目標の方角（自分の向きに対する矢印と東西南北）と水平距離を表示します。\n大門は界の中心の近くに1つ（道の幹線が続きます）、さらに約1280ブロック四方ごとに同じ大門が立っています。どの大門をくぐっても次の界へ渡れます。空の浮島群では各地の大門が離れ島に立つこともあり、中心近くの大門へは雲の渡りで歩いて行けます。\nコンパスを手に持つと、設定にかかわらず最寄りの大門を案内します。\n\n現在：${GUIDE_MODES[m]}`,[...GUIDE_MODES.map((x,i)=>[`${i===m?'§a● ':''}${x}`]),['戻る']]);
  if(!Number.isInteger(ix)||ix<0||ix>=GUIDE_MODES.length)return;
  try{p.setDynamicProperty(GUIDE_KEY,ix);cache.delete(p.id);notice(p,`§a探索の導き：${GUIDE_MODES[ix]}`);}catch(err){report('探索の導き',err);}
 }
 function clear(id){cache.delete(id);seen.delete(id);}
 return {hud,playerTick,menu,clear,mode};
}
