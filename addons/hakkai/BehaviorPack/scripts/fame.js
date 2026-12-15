// 名声システム（v2.3.2）: 村の戦争の勝利・闇の大遠征の任務・守護獣の初討伐で
// 個人の名声が上がり、称号が付く。称号「語り継がれる者」以上は号令の再使用待ちが短い。
// 保存は持ち物の動的プロパティ 1 件（ns+'fame_v1'）。壊れた値は 0 扱い、書き込みは読み返して確認する。
export const FAME_KINDS=Object.freeze(['war','expedition','guardian']);
export const FAME_CAP=40;
export const FAME_STEPS=Object.freeze([0,4,10,18,30,45]);
export const FAME_TITLES=Object.freeze(['流れの旅人','名の知れた旅人','名響く者','語り継がれる者','伝説の名士','天下の名士']);
export function fameLevel(total){
 const v=Number.isSafeInteger(total)&&total>0?total:0;
 let l=0;for(let i=0;i<FAME_STEPS.length;i++)if(v>=FAME_STEPS[i])l=i;
 return l;
}
export function readFame(p,ns){
 const out={war:0,expedition:0,guardian:0};
 let raw;try{raw=p?.getDynamicProperty?.(ns+'fame_v1');}catch{return out;}
 let v;
 if(typeof raw==='string'){try{v=JSON.parse(raw);}catch{return out;}}
 else if(raw&&typeof raw==='object')v=raw;
 if(!v||typeof v!=='object'||Array.isArray(v))return out;
 for(const k of FAME_KINDS){const n=v[k];out[k]=Number.isSafeInteger(n)&&n>0?Math.min(FAME_CAP,n):0;}
 return out;
}
export const fameTotal=f=>f?FAME_KINDS.reduce((s,k)=>s+(Number.isSafeInteger(f[k])&&f[k]>0?f[k]:0),0):0;
export function fameLevelOf(p,ns){return fameLevel(fameTotal(readFame(p,ns)));}
export function addFame(p,ns,kind,amount=1){
 if(!FAME_KINDS.includes(kind)||!Number.isSafeInteger(amount)||amount<1)return undefined;
 const before=readFame(p,ns),fame={...before,[kind]:Math.min(FAME_CAP,before[kind]+amount)};
 const levelBefore=fameLevel(fameTotal(before)),level=fameLevel(fameTotal(fame));
 let raw;try{
  raw=JSON.stringify(fame);p.setDynamicProperty(ns+'fame_v1',raw);
  if(p.getDynamicProperty(ns+'fame_v1')!==raw)return undefined;
 }catch{return undefined;}
 return {fame,total:fameTotal(fame),levelBefore,level,raised:level>levelBefore};
}
// 名士の号令: 称号「語り継がれる者」（格 3）以上は再使用待ちが 2 割短い（最低 1）。
export function fameCooldown(base,level){
 const b=Number.isSafeInteger(base)&&base>0?base:0;
 if(!b)return 0;
 return level>=3?Math.max(1,Math.round(b*.8)):b;
}
