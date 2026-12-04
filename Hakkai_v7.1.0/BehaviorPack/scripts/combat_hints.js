// 直後の applyDamage に添える「命中の性質」の受け渡し。
// 攻撃側（combat_action・war_duelist）が applyDamage の直前に書き、
// before/after の entityHurt（main.js）が同じ tick の間だけ読む。
// 読むだけで世界は変えない。古い印は2tickで消える。
const hints=new Map();
const LIFE=2;
export function setHint(targetId,data,tick){
 if(typeof targetId!=='string'||!data)return;
 hints.set(targetId,{...data,tick});
 if(hints.size>256){for(const [k,v] of hints)if(!(tick-v.tick<=LIFE))hints.delete(k);}
}
export function peekHint(targetId,tick,attackerId){
 const h=hints.get(targetId);if(!h)return undefined;
 if(!(tick-h.tick<=LIFE&&tick>=h.tick)){hints.delete(targetId);return undefined;}
 if(attackerId!==undefined&&h.attackerId!==undefined&&h.attackerId!==attackerId)return undefined;
 return h;
}
export function takeHint(targetId,tick,attackerId){const h=peekHint(targetId,tick,attackerId);if(h)hints.delete(targetId);return h;}
export function hasTrait(h,id){return !!h&&Array.isArray(h.traits)&&h.traits.includes(id);}
export function clearHints(){hints.clear();}
