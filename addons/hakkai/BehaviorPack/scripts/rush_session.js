// Wave rules and score accounting. The experimental arena adapter handles
// spawning, damage events, cleanup and persistence separately.
const MAX=Number.MAX_SAFE_INTEGER;
export function rushWavePlan(wave){
 if(!Number.isSafeInteger(wave)||wave<1)throw Error('invalid wave');
 const realm=(wave-1)%8,amount=Math.min(8,3+Math.floor((wave-1)/3));
 // Reuse existing hostile profiles; no bonus projectiles or added enemies.
 // Milestone waves keep their original composition before the solo boss.
 const kind=wave===1||wave%5===0?'normal':wave%4===2?'charge':wave%4===3?'barrage':wave%4===0?'mixed':'normal';
 const labels={normal:'界の試練',charge:'突撃と装甲',barrage:'胞子と刻の弾',mixed:'八界混成'};
 const enemies=Array.from({length:amount},(_,i)=>{
  const area=kind==='mixed'?(realm+1+Math.floor(i/2))%8:realm;
  const index=kind==='charge'?(i%3===2?3:2):kind==='barrage'?(i%2?7:5):2+(wave+i)%10;
  return {type:`hakkai:foe_${area}_${index}`,boss:false};
 });
 // One milestone boss at a time: every twentieth wave is the warden,
 // the other tenth waves the king, and remaining fifth waves a guardian.
 if(wave%20===0)enemies.push({type:'hakkai:time_warden',boss:true});
 else if(wave%10===0)enemies.push({type:'hakkai:eclipse_colossus',boss:true});
 else if(wave%5===0)enemies.push({type:`hakkai:guardian_${realm}`,boss:true});
 // The adapter applies these to supported before-hurt events; direct health
 // changes and unattributed damage are not guaranteed to follow them.
 // Start near the previous trial but increase gradually toward separate caps.
 // Boss attacks already have high base damage and may hit more than once.
 const steps=Math.max(0,Math.floor((wave-5)/5));
 const mobDamageMultiplier=Math.min(8,1.35+(wave-1)*.05);
 const guardianDamageMultiplier=Math.min(4,1.05+steps*.075);
 const bossDamageMultiplier=Math.min(2,1.05+steps*.025);
 // Increasing effective durability rather than changing the entity's armor or
 // health component preserves the existing damage gate and healing treatment.
 const healthMultiplier=1.1*(20+wave*1.5),majorHealthMultiplier=1.1*(3+wave*.2);
 return {wave,kind,label:labels[kind],enemies,healthMultiplier,majorHealthMultiplier,mobDamageMultiplier,guardianDamageMultiplier,bossDamageMultiplier};
}
export function setupRushSession(participants){
 if(!Array.isArray(participants)||participants.length<1||participants.length>8)throw Error('invalid party');
 const scores=new Map();
 for(const p of participants){
  if(typeof p?.id!=='string'||!p.id||scores.has(p.id))throw Error('invalid or duplicate participant');
  scores.set(p.id,{id:p.id,name:String(p.name??'旅人'),score:0,cleared:0,active:true});
 }
 let wave=1,pending=rushWavePlan(wave).enemies.slice(),live=new Map(),finished=false;
 function spawnNext(id){
  if(finished||typeof id!=='string'||!id||live.has(id)||!pending.length)return false;
  live.set(id,pending.shift());return true;
 }
 function enemyDied(id,killerId){
  if(finished||!live.has(id))return false;
  const enemy=live.get(id),p=scores.get(killerId),points=(enemy.boss?1000:100)*wave;
  if(!Number.isSafeInteger(points)||p?.active&&p.score>MAX-points)throw Error('score limit reached');
  live.delete(id);if(p?.active)p.score+=points;
  if(!pending.length&&!live.size)for(const member of scores.values())if(member.active)member.cleared=wave;
  return true;
 }
 function nextWave(){
  if(finished||pending.length||live.size||wave===MAX)return false;
  wave++;pending=rushWavePlan(wave).enemies.slice();return true;
 }
 function leave(id){const p=scores.get(id);if(!p||!p.active||finished)return false;p.active=false;return true;}
 function snapshot(){return {wave,finished,pending:pending.length,live:live.size,participants:[...scores.values()].map(p=>({...p}))};}
 function finish(){if(finished)return;finished=true;return snapshot();}
 return {plan:()=>rushWavePlan(wave),peek:()=>pending[0],hasEnemy:id=>live.has(id),spawnNext,enemyDied,nextWave,leave,snapshot,finish};
}
