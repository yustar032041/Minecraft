// 戦闘中に「消えた」敵の扱い（v7.2.3）。
// Bedrock では、敵が読み込み範囲の外に出ると、生きていても Entity が無効になる。
// 再び読み込まれると world.getEntity(id) で新しい参照が取れる。そこで、すぐに中断せず、
// 参照を取り直しながら MISSING_GRACE ティック待つ。待っても戻らない時だけ true を返す。
export const MISSING_GRACE=600;
const valid=e=>{try{return !!e?.isValid;}catch{return false;}};
export function settleMissing(world,f,t,{unwrap=v=>v,rewrap=(_v,e)=>e,grace=MISSING_GRACE}={}){
 f.missing??=new Map();let expired=false;
 for(const [id,v] of [...f.enemies]){
  if(valid(unwrap(v))){f.missing.delete(id);continue;}
  let fresh;try{fresh=world.getEntity?.(id);}catch{}
  if(valid(fresh)){f.enemies.set(id,rewrap(v,fresh));f.missing.delete(id);continue;}
  const since=f.missing.get(id);
  if(since===undefined){f.missing.set(id,t);continue;}
  if(t-since>=grace)expired=true;
 }
 for(const id of [...f.missing.keys()])if(!f.enemies.has(id))f.missing.delete(id);
 return expired;
}
export const isLive=valid;
