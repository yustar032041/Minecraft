// A voluntary, personal guide to existing discovery coordinates. It never
// changes progress, loads terrain, teleports, awards items or creates blocks.
export const EXPEDITION_ROUTE_KEY='hakkai:expedition_route_v1';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const realmFor=(id,ns)=>{const prefix=ns+'realm_';if(!id?.startsWith(prefix))return;const suffix=id.slice(prefix.length);return /^[0-7]$/.test(suffix)?Number(suffix):undefined;};
const point=pt=>pt&&['x','z'].every(k=>Number.isFinite(pt[k])&&Math.abs(pt[k])<30000000);
export function readExpeditionRoute(raw){
 if(raw===undefined)return;
 if(typeof raw!=='string'||raw.length>512)throw Error('invalid expedition route');
 const j=JSON.parse(raw);
 if(!j||j.v!==1||!Number.isInteger(j.realm)||j.realm<0||j.realm>7||!Array.isArray(j.ids)||j.ids.length<1||j.ids.length>3||j.ids.some(id=>!Number.isInteger(id)||id<j.realm*9||id>=j.realm*9+9)||new Set(j.ids).size!==j.ids.length)throw Error('invalid expedition route');
 return {v:1,realm:j.realm,ids:j.ids.slice()};
}
export function setupExpeditionRoute({ns,realms,has,coordinates,form,notice=()=>{},report=()=>{}}){
 const cache=new Map();
 const raw=p=>p.getDynamicProperty(EXPEDITION_ROUTE_KEY);
 const alive=p=>p?.isValid!==false&&typeof p?.id==='string'&&p.id.length>0&&p.id.length<=256;
 function makePlan(p){
  const realm=realmFor(p.dimension?.id,ns),loc=p.location;
  if(realm===undefined||!loc||![loc.x,loc.y,loc.z].every(Number.isFinite))return {reason:'八界の現在地を確認してください。'};
  const pool=realms.filter(s=>s.realm===realm&&!has(p,s.id)).map(s=>{let pt;try{pt=coordinates(s);}catch{}return {s,pt};}).filter(x=>point(x.pt));
  if(!pool.length)return {reason:realms.some(s=>s.realm===realm&&!has(p,s.id))?'未発見地点の座標を確認できません。':'この界は全9地点を記録済みです。'};
  let at={x:loc.x,z:loc.z},sum=0;const stops=[];
  while(pool.length&&stops.length<3){
   pool.sort((a,b)=>dist(at,a.pt)-dist(at,b.pt)||a.s.id-b.s.id);
   const item=pool.shift(),distance=dist(at,item.pt);sum+=distance;stops.push({...item,distance});at=item.pt;
  }
  return {realm,stops,total:sum};
 }
 const sameCoords=(a,b)=>a?.x===b?.x&&a?.z===b?.z;
 function titleOf(id){return realms[id]?.name??'不明な地点';}
 function describe(p,route){
  if(!route)return '案内は設定されていません。';
  const current=realmFor(p.dimension?.id,ns),entries=route.ids.map((id,i)=>{
   let pt;try{pt=coordinates(realms[id]);}catch{}
   return `${i+1}. ${titleOf(id)}：${has(p,id)?'記録済み':'未記録'}｜${point(pt)?`X ${pt.x} / Z ${pt.z}`:'座標不明'}`;
  });
  return `案内中：${realms[route.realm*9]?.realmName??`第${route.realm+1}界`}\n${entries.join('\n')}\n${current===route.realm?'':'別の界ではHUD案内を休止します。'}`;
 }
 function hud(p,t){
  try{
   if(!alive(p)||!Number.isFinite(t))return '';
   const old=cache.get(p.id),dim=p.dimension?.id;if(old&&old.until>t&&old.dim===dim)return old.text;
   const route=readExpeditionRoute(raw(p));let text='';
   if(route&&realmFor(dim,ns)===route.realm){
    const next=route.ids.find(id=>!has(p,id));
    if(next!==undefined){
     let pt;try{pt=coordinates(realms[next]);}catch{}const loc=p.location;
     if(point(pt)&&loc&&[loc.x,loc.y,loc.z].every(Number.isFinite)){
      const dx=pt.x-loc.x,dz=pt.z-loc.z,d=Math.hypot(dx,dz),direction=(dz>1?'南':dz< -1?'北':'')+(dx>1?'東':dx< -1?'西':'');
      text=d<=16?`§b巡礼：${titleOf(next)}｜記録範囲付近（高さ24～152）`:`§b巡礼：${titleOf(next)}｜${direction||'中心'}へ水平約${Math.round(d)}ブロック`;
     }else text='§e巡礼：次の地点の座標を確認できません';
    }
   }
   if(cache.size>=128&&!cache.has(p.id))cache.delete(cache.keys().next().value);cache.set(p.id,{until:t+20,dim,text});return text;
  }catch{return '';}
 }
 async function menu(p){
  try{
   if(!alive(p)||typeof form!=='function')return;
   const id=p.id,original=raw(p);let existing,corrupt=false;
   try{existing=readExpeditionRoute(original);}catch{corrupt=true;}
   const text=corrupt?'案内の個人記録が壊れています。案内だけを消去できます。':describe(p,existing);
   const choice=await form(p,'§b八界巡礼ルート',`${text}\n\n今いる界の未記録地点を、現在地から次々と近い順に最大3地点案内します。同じ界のHUDに方角と水平距離を表示します（HUD非表示・ボスや戦闘の一部表示中は休止、更新は約1秒ごと）。安全な道・地形・地点の存在は保証しません。自動移動や追加報酬はありません。`,[['現在の界でルートを作る'],['案内を消去'],['戻る']]);
   if(!alive(p)||p.id!==id||raw(p)!==original)return notice(p,'§e案内の記録が変わりました。開き直してください');
   if(choice===1){
    if(original===undefined)return notice(p,'§e消去する案内はありません');
    const answer=await form(p,'§e巡礼案内を消去？','個人のルート案内だけを消します。発見記録や持ち物は消えません。',[['消去する'],['戻る']]);
    if(answer!==0)return;if(!alive(p)||p.id!==id||raw(p)!==original)return notice(p,'§e案内の記録が変わりました。開き直してください');
    p.setDynamicProperty(EXPEDITION_ROUTE_KEY,undefined);cache.delete(id);
    if(raw(p)!==undefined)throw Error('route clear not confirmed');return notice(p,'§a巡礼案内を消去しました');
   }
   if(choice!==0)return;if(corrupt)return notice(p,'§e破損した案内を先に消去してください。発見記録は消えません');
   const plan=makePlan(p);if(plan.reason)return notice(p,'§e'+plan.reason);
   const origin={...p.location},dimension=p.dimension.id,stops=plan.stops.map(x=>({id:x.s.id,pt:{...x.pt}}));
   const lines=plan.stops.map((x,i)=>`${i+1}. ${x.s.name}｜X ${x.pt.x} / Z ${x.pt.z}｜${i===0?'現在地':'前の地点'}から水平約${Math.round(x.distance)}ブロック`).join('\n');
   const answer=await form(p,'§bこの巡礼案内を設定？',`${lines}\n水平の直線距離合計 約${Math.round(plan.total)}ブロック。既存の個人案内は置き換わります。未記録の目標を順に案内し、記録済みは飛ばします。発見の判定と報酬は従来どおり。高さ24～152が必要で、地形・安全・到達可能性は保証しません。`,[['設定する'],['戻る']]);
   if(answer!==0)return;
   const valid=()=>alive(p)&&p.id===id&&p.dimension?.id===dimension&&raw(p)===original&&p.location&&[p.location.x,p.location.y,p.location.z].every(Number.isFinite)&&Math.hypot(p.location.x-origin.x,p.location.y-origin.y,p.location.z-origin.z)<=2;
   if(!valid())return notice(p,'§e位置や案内が変わりました。開き直してください');
   for(const x of stops){let now;try{now=coordinates(realms[x.id]);}catch{}if(has(p,x.id)||!sameCoords(x.pt,now))return notice(p,'§e発見記録や座標が変わりました。開き直してください');}
   if(!valid())return notice(p,'§e位置や案内が変わりました。開き直してください');
   const value=JSON.stringify({v:1,realm:plan.realm,ids:stops.map(x=>x.id)});p.setDynamicProperty(EXPEDITION_ROUTE_KEY,value);cache.delete(id);
   if(raw(p)!==value)throw Error('route save not confirmed');return notice(p,'§a巡礼案内を設定しました。安全な経路は各自で確認してください');
  }catch(err){report('巡礼ルート',err);notice(p,'§e案内を確認できません。設定状態を開き直してください');}
 }
 return {menu,hud,clear:id=>cache.delete(id),preview:makePlan};
}
