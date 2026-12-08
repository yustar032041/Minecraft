// v10.0.0 地形帯ごとの生き物。どの地形帯（古いものも含む）にも、その土地に湧く既存の生き物の
// 一覧（3〜9種）を持たせる。絶景の地形帯は life（生き物の型：bird・fox など）から選び、
// 古い地形帯は代表種・希少種に、地形帯の名前から決まる2〜3種を足す（いつも同じ答え）。
// denizens は超大建造物の配下（hakkai:titan_guard_N）。その地形帯でだけ、まれに野に湧く。
import {wildlife} from './data.js';

const byRealm=new Map();
for(const m of wildlife){if(!byRealm.has(m.dim))byRealm.set(m.dim,[]);byRealm.get(m.dim).push(m);}
const cache=new Map();
function strHash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
export function biomeRealm(profile,fallback){return Number.isInteger(profile?.realm)?profile.realm:fallback;}
// その地形帯に湧く既存の生き物の id（'wild_0_1' など）。
export function biomeSpawnPool(profile,realm){
 if(!profile)return [];
 const r=biomeRealm(profile,realm),key=`${profile.id??profile.key??profile.name}|${r}`;
 if(cache.has(key))return cache.get(key);
 const list=byRealm.get(r)??[],out=[];
 const add=id=>{if(id&&!out.includes(id)&&list.some(m=>m.id===id))out.push(id);};
 add(profile.species);add(profile.rareSpecies);
 if(Array.isArray(profile.life)){
  for(const m of list)if(profile.life.includes(m.model))add(m.id);
  add(`wild_${r}_0`);add(`wild_${r}_1`);
 }else{
  const foes=list.filter(m=>m.id.startsWith('foe_')),h=strHash(key);
  for(let k=0;k<3&&foes.length;k++)add(foes[(h>>>(k*5))%foes.length].id);
  add(`wild_${r}_${h%3}`);
 }
 const v=Object.freeze(out.slice(0,9));cache.set(key,v);return v;
}
// 超大建造物の配下：界ごとに3種（titan_guard_{r*3..r*3+2}）。絶景の地形帯は番号で1種を選ぶ
export function biomeDenizens(profile,realm){
 if(!profile?.vista)return [];
 const r=biomeRealm(profile,realm),i=Number(/_(\d+)$/.exec(profile.id??'')?.[1]??0);
 return [`hakkai:titan_guard_${r*3+i%3}`];
}
