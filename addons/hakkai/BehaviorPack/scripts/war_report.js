import {WORLD_WAR_NAMES,WORLD_WAR_FACTIONS,WORLD_WAR_FACTION_NAMES,worldWarSummary,industryTier} from './nine_world_war.js';

// The border is relative to the displayed center's owner, not the player's side.
// Unknown cells and an unknown center must never be presented as enemies.
export function localFrontSummary(map){
 if(!Array.isArray(map?.cells)||map.cells.length!==5||map.cells.some(row=>!Array.isArray(row)||row.length!==5)||!Array.isArray(map.factions))throw Error('invalid local map');
 const known=new Set(map.factions),center=known.has(map.cells[2][2])?map.cells[2][2]:undefined;
 const sides=[['北',1,2],['東',2,3],['南',3,2],['西',2,1]];
 return sides.map(([label,z,x])=>{const faction=map.cells[z][x];if(!known.has(faction))return `${label}:未発見`;const name=WORLD_WAR_FACTION_NAMES[faction]??'不明';return `${label}:${center===undefined?'比較不可':center===faction?'同軍':'異軍'}(${name})`;}).join(' / ');
}

// Statistics describe only the 25 displayed cells, not the whole theater.
// Count each internal shared edge once; unknown cells never form a front.
export function localAreaSummary(map){
 if(!Array.isArray(map?.cells)||map.cells.length!==5||map.cells.some(row=>!Array.isArray(row)||row.length!==5)||!Array.isArray(map.factions))throw Error('invalid local map');
 const known=new Set(map.factions),counts=new Map(),cells=map.cells;let unknown=0,edges=0;
 for(let z=0;z<5;z++)for(let x=0;x<5;x++){
  const owner=cells[z][x];if(!known.has(owner)){unknown++;continue;}counts.set(owner,(counts.get(owner)??0)+1);
  for(const [nx,nz] of [[x+1,z],[x,z+1]])if(nx<5&&nz<5&&known.has(cells[nz][nx])&&cells[nz][nx]!==owner)edges++;
 }
 const factions=map.factions.filter(f=>counts.has(f)).map(f=>`${WORLD_WAR_FACTION_NAMES[f]??'不明'} ${counts.get(f)}`).join(' / ');
 return `表示内 ${25-unknown}/25区画｜未発見・範囲外 ${unknown}｜異軍の接する辺 ${edges}\n${factions||'表示内の記録なし'}`;
}

// Read-only remote viewer. It can never create, stop, resume, or clear a war.
// Re-read the validated ledger after every asynchronous selection.
export async function warReportMenu(p,{load,form,simple,notice,report,selected,localSector,localMap}){
 const present=()=>{try{return p.isValid&&selected(p)?.typeId==='hakkai:war_report';}catch{return false;}};
 const read=()=>{try{return load();}catch(err){report('九世界戦況表',err);notice(p,'§e戦況記録を読み取れません');return undefined;}};
 if(!present())return;let atlas=read();if(!atlas)return notice(p,'§e九世界戦争はまだ作成されていません');
 const id=atlas.id,counts={};for(const m of atlas.worlds)for(const owner of m.owners){const f=m.factions[owner];counts[f]=(counts[f]??0)+1;}
 const overall=WORLD_WAR_FACTIONS.map(f=>`${WORLD_WAR_FACTION_NAMES[f]}：${counts[f]??0}`).join(' / ');
 const rows=atlas.worlds.map((m,i)=>{const max=Math.max(...m.factions.map((_,j)=>m.owners.filter(o=>o===j).length));const leaders=m.factions.filter((_,j)=>m.owners.filter(o=>o===j).length===max).map(f=>WORLD_WAR_FACTION_NAMES[f]).join('・');return [`${WORLD_WAR_NAMES[i]}\n最多 ${leaders}（${max}区画）${atlas.phase==='battle'&&atlas.battleDimension===m.dimension?'｜実戦中':''}`];});
 let local='';try{const here=localSector?.(p);if(here)local=`\n現在地 ${here.core?'中心戦域':'探索戦域'} (${here.x}, ${here.z})：${WORLD_WAR_FACTION_NAMES[here.owner]}`;}catch(err){report('現在地区画',err);}
 const n=await form(p,'§4九世界戦況表',`${atlas.enabled?'§c戦争稼働':'§a停止中'}｜${atlas.phase==='battle'?'実戦中':'台帳戦況'}\n中心戦域の支配区画：${overall}${local}\n探索戦域は再訪時に戦況を反映し、集計には含みません。\n同盟工業${industryTier(atlas.industry?.alliance??0)}／侵略者工業${industryTier(atlas.industry?.raiders??0)}\n無人戦は台帳上の抽象戦闘です。地形や領地保護を表すものではありません。`,[...rows,['現在地の周辺戦域'],['閉じる']]);
 if(!present()||!Number.isInteger(n)||n<0||n>9)return;atlas=read();if(!atlas||atlas.id!==id)return notice(p,'§e戦況記録が変更されました');
 if(n===9){try{
  if(typeof localMap!=='function')return notice(p,'§e現在地の戦域を表示できません');
  let offset={x:0,z:0},map=localMap(p,id,offset);if(!map||map.id!==id)return notice(p,'§e現在地の戦域を表示できません');
  const anchor={x:map.anchorX??map.x,z:map.anchorZ??map.z,dimension:map.dimension};
  // Bounded, read-only navigation. Re-read after each asynchronous menu and
  // abandon if the player moves sectors, changes dimension/item or war ID.
  for(let visits=0;visits<64;visits++){
   if(!map||map.id!==id||map.dimension!==anchor.dimension||(map.anchorX??map.x)!==anchor.x||(map.anchorZ??map.z)!==anchor.z||map.x!==anchor.x+offset.x||map.z!==anchor.z+offset.z)return notice(p,'§e位置または戦況が変更されました。開き直してください');
   const front=localFrontSummary(map),area=localAreaSummary(map),symbols=new Map(map.factions.map((f,i)=>[f,String(i+1).padStart(2,'0')]));
   const lines=map.cells.map((row,z)=>row.map((f,x)=>{const v=symbols.get(f)??'・・';return x===2&&z===2?`[${v}]`:` ${v} `;}).join('')).join('\n');
   const choices=[['北へ（5区画）'],['東へ（5区画）'],['南へ（5区画）'],['西へ（5区画）'],['現在地へ戻る'],['閉じる']];
   const choice=await form(p,'現在地の周辺戦域',`表示中央 (${map.x}, ${map.z})｜現在地 (${anchor.x}, ${anchor.z})｜北 ↑ / 東 →\n${lines}\n[ ] は表示中央、・・は未発見または範囲外。1区画96×96。\n${map.factions.map((f,i)=>`${String(i+1).padStart(2,'0')}:${WORLD_WAR_FACTION_NAMES[f]}`).join(' / ')}\n隣接：${front}\n${area}\n同軍・異軍は表示中央との比較で、開戦予告ではありません。閲覧では発見・戦況更新を行いません。`,choices);
   if(!present()||!Number.isInteger(choice)||choice<0||choice>=5)return;
   atlas=read();if(!atlas||atlas.id!==id)return notice(p,'§e戦況記録が変更されました');
   const delta=[[0,-5],[5,0],[0,5],[-5,0]][choice];const next=choice===4?{x:0,z:0}:{x:offset.x+delta[0],z:offset.z+delta[1]};
   if(Math.abs(next.x)>256||Math.abs(next.z)>256)notice(p,'§e一度に表示できる範囲の端です');else offset=next;
   map=localMap(p,id,offset);
  }
  return notice(p,'§e地図を開き直すと続けて閲覧できます');
 }catch(err){report('周辺戦域の表示',err);return notice(p,'§e周辺戦域を読み取れません');}}
 let m=atlas.worlds[n];
 const choice=await form(p,WORLD_WAR_NAMES[n],`${worldWarSummary(m)}\n中心 X=${m.bell.x} Z=${m.bell.z}\nラウンド ${m.round}。実戦と台帳戦を区別します。`,[['最近の戦況'],['戻る']]);
 if(!present()||choice!==0)return;atlas=read();if(!atlas||atlas.id!==id)return notice(p,'§e戦況記録が変更されました');m=atlas.worlds[n];
 const lines=m.history.slice(-15).reverse().map(x=>`${x.mode==='real'?'実戦':x.mode==='return'?'再起':'台帳戦'}：${Number.isInteger(x.sx)?`探索区画(${x.sx}, ${x.sz})`:`区画${x.index+1}`} ${WORLD_WAR_FACTION_NAMES[x.attacker]} 対 ${WORLD_WAR_FACTION_NAMES[x.defender]} → ${WORLD_WAR_FACTION_NAMES[x.winner]}`);
 return simple(p,`${WORLD_WAR_NAMES[n]}の最近の戦況`,lines.join('\n')||'まだ戦況はありません。');
}
