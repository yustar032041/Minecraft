// Small bounded world-level leaderboard. One JSON write commits a whole result;
// storage errors must be surfaced instead of claiming that a record was saved.
const KEY='hakkai:rush_records_v1';
const TOP_PLAYERS=50,TOP_TEAMS=30,MAX_SCORE=Number.MAX_SAFE_INTEGER;
const validScore=n=>Number.isSafeInteger(n)&&n>=0;
const cleanName=s=>String(s??'').replace(/[§\r\n]/g,'').slice(0,40)||'旅人';
export function newRushRecords(){return {version:1,players:[],teams:[],completedRuns:[]};}
export function readRushRecords(world){
 const raw=world.getDynamicProperty(KEY);if(raw===undefined)return newRushRecords();
 const r=JSON.parse(raw);
 if(r?.version!==1||!Array.isArray(r.players)||!Array.isArray(r.teams)||r.players.length>TOP_PLAYERS||r.teams.length>TOP_TEAMS||(r.completedRuns!==undefined&&(!Array.isArray(r.completedRuns)||r.completedRuns.length>100||!r.completedRuns.every(x=>typeof x==='string'&&x.length<=100))))throw Error('Invalid rush leaderboard');
 if(!r.players.every(x=>x&&typeof x.id==='string'&&x.id.length>0&&x.id.length<=100&&typeof x.name==='string'&&x.name.length<=40&&validScore(x.score)&&(x.cleared===undefined||validScore(x.cleared)))||new Set(r.players.map(x=>x.id)).size!==r.players.length||!r.teams.every(x=>x&&Array.isArray(x.members)&&x.members.length>=2&&x.members.length<=8&&x.members.every(n=>typeof n==='string'&&n.length<=40)&&validScore(x.score)&&Number.isSafeInteger(x.wave)&&x.wave>=1))throw Error('Invalid rush records');
 r.completedRuns??=[];return r;
}
// Personal scores are earned by the last participant to deal the killing hit;
// team total is the sum, so it is not inflated by the number of participants.
export function buildRushResult(records,participants,wave,runId){
 if(runId!==undefined&&(typeof runId!=='string'||!runId||runId.length>100))throw Error('Invalid run identity');
 if(runId&&(records.completedRuns??[]).includes(runId))return records;
 if(!Array.isArray(participants)||participants.length<1||participants.length>8||!Number.isSafeInteger(wave)||wave<1)throw Error('Invalid rush result');
 const ids=new Set();let total=0;
 const result=participants.map(x=>{
  if(typeof x.id!=='string'||!x.id||x.id.length>100||ids.has(x.id)||!validScore(x.score)||(x.cleared!==undefined&&(!validScore(x.cleared)||x.cleared>wave)))throw Error('Invalid rush player');
  ids.add(x.id);if(total>MAX_SCORE-x.score)throw Error('Rush score overflow');total+=x.score;
  return {id:x.id,name:cleanName(x.name),score:x.score,...(x.cleared===undefined?{}:{cleared:x.cleared})};
 });
 const players=records.players.map(x=>({...x})),teams=records.teams.map(x=>({...x,members:[...x.members]}));
 for(const p of result){
  const i=players.findIndex(x=>x.id===p.id);
  if(i<0)players.push(p);else{const previous=players[i],cleared=previous.cleared===undefined?p.cleared:p.cleared===undefined?previous.cleared:Math.max(previous.cleared,p.cleared);players[i]={...previous,name:p.name,score:Math.max(previous.score,p.score),...(cleared===undefined?{}:{cleared})};}
 }
 players.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 if(result.length>1&&total>0)teams.push({members:result.map(p=>p.name),score:total,wave});
 teams.sort((a,b)=>b.score-a.score||b.wave-a.wave||a.members.join(',').localeCompare(b.members.join(',')));
 return {version:1,players:players.slice(0,TOP_PLAYERS),teams:teams.slice(0,TOP_TEAMS),completedRuns:runId?[...(records.completedRuns??[]),runId].slice(-100):(records.completedRuns??[])};
}
export function saveRushResult(world,participants,wave,runId){
 const records=buildRushResult(readRushRecords(world),participants,wave,runId),value=JSON.stringify(records);
 // Bedrock dynamic-property strings have a finite storage limit.
 if([...value].reduce((n,c)=>{const k=c.codePointAt(0);return n+(k<128?1:k<2048?2:k<65536?3:4);},0)>32767)throw Error('Rush leaderboard too large');
 world.setDynamicProperty(KEY,value);return records;
}
export function describeRushRecords(records){
 const players=records.players.length?records.players.map((p,i)=>`${i+1}. ${p.name}：${p.score}${p.cleared===undefined?'':`（突破W${p.cleared}）`}`).join('\n'):'まだ記録なし';
 const teams=records.teams.length?records.teams.map((t,i)=>`${i+1}. ${t.members.join('・')}：${t.score}（W${t.wave}）`).join('\n'):'まだ記録なし';
 return `§e個人トップ${TOP_PLAYERS}\n${players}\n\n§bチームトップ${TOP_TEAMS}\n${teams}`;
}

// A fixed snapshot is paged to keep the item menu usable on small screens.
export function rushScorePage(records,kind,page=0){
 const teams=kind==='teams',entries=teams?records.teams:records.players,size=3;
 const pages=Math.max(1,Math.ceil(entries.length/size));page=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));
 const lines=entries.slice(page*size,(page+1)*size).map((x,i)=>teams?
  `${page*size+i+1}位  ${x.members.map(cleanName).join('・')}\n  ${x.score}点 / 到達W${x.wave}`:
  `${page*size+i+1}位  ${cleanName(x.name)}\n  ${x.score}点${x.cleared===undefined?'':` / 最高突破W${x.cleared}`}`);
 const description=teams?'チーム合計点の上位30試合（到達波）':'個人最高点の上位50人（突破波は別記録）';
 return {page,pages,body:`§7${description}\n${page+1}/${pages}ページ\n\n${lines.length?lines.join('\n\n'):'まだ記録はありません'}\n\n§7順位はスコア順。挑戦中の結果は終了・保存後に反映されます。`};
}
