// Walkable borders between the eight realms (八界の界境).
//
// The realms are separate dimensions laid side by side along X: walking east
// past X = BORDER_X in one realm continues at X = -BORDER_X in the next one,
// and the ring closes (時の終着駅 → 始まりの草原). Within BORDER_BAND of the
// border both realms blend their heights and surface materials toward the
// same values, so the landscape changes gradually and there is no invisible
// wall. Arrival waits, hovering, until the generator has made the ground.
import {BORDER_X,BORDER_BAND,smoothstep} from './realm_hydrology.js';
export {BORDER_X,BORDER_BAND};
export const REALM_NAMES=Object.freeze(['始まりの草原','霧の森','砂の回廊','氷の鏡湖','雷の断崖','闇の地下庭園','空の浮島','時の終着駅']);
export const eastOf=r=>(r+1)%8, westOf=r=>(r+7)%8;
export const ARRIVAL_INSET=3, HOVER_TICKS=900, MIST=36;

// Blend toward the neighbouring realm: weight 0 (inland) to 0.5 (border).
// mapX is where the same ground lies in the neighbour's coordinates.
export function borderBlend(r,x){
 const d=Math.abs(x)-(BORDER_X-BORDER_BAND);if(d<=0)return undefined;
 const east=x>0,other=east?eastOf(r):westOf(r);
 return {other,w:.5*smoothstep(d/BORDER_BAND),mapX:east?x-2*BORDER_X:x+2*BORDER_X,east};
}
// Heights are not blended with the sky realm (islands over the void); its
// band instead grows denser islands (landBias) so arrivals have ground.
export const blendsHeight=(a,b)=>a!==6&&b!==6;
export function landBias(x){const b=borderBlend(6,x);return b?b.w*.7:0;}
// The underground realm's roof opens toward its borders.
export function roofOpening(x){const b=borderBlend(5,x);return b?b.w*1.6:0;}

// Fog and ambience toward a border: the neighbour's fog in the outer half
// of the band (where the ground is already mixed about half and half), its
// particles mixed in proportion to the blend (roll in [0,1)).
export function borderTheme(r,x,roll=1){
 if(!Number.isInteger(r)||r<0||r>7)return {fog:r,particle:r};
 const b=borderBlend(r,x);if(!b)return {fog:r,particle:r};
 return {fog:b.w>=.25?b.other:r,particle:roll<b.w*2?b.other:r};
}
// Where a player crossing at (x,z) arrives.
export function crossing(r,x){
 if(x>BORDER_X)return {realm:eastOf(r),x:-BORDER_X+ARRIVAL_INSET,east:true};
 if(x< -BORDER_X)return {realm:westOf(r),x:BORDER_X-ARRIVAL_INSET,east:false};
 return undefined;
}

// ctx: world, system, ns, heightAt(r,x,z)->top|-1, ready(r,x,z)->bool
// (terrain generated at that column), canGenerate(r,x,z)->bool, notice,
// report. playerTick(p,t) runs for players in a realm.
export function createRealmBorders(ctx){
 const {world,ns,heightAt,ready,canGenerate=()=>true,notice=()=>{},report=()=>{}}=ctx;
 const hover=new Map(),told=new Map();
 const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
 const dimOf=r=>world.getDimension(`${ns}realm_${r}`);
 function landing(r,x,z){
  // Search outward along the border line for ground the generator can make.
  for(let i=0;i<=40;i++){
   const dz=(i%2?1:-1)*Math.ceil(i/2)*4,zz=Math.round(z+dz);
   for(const dx of [0,4,8]){
    const xx=x+(x<0?dx:-dx);
    if(!canGenerate(r,xx,zz))continue;
    const h=heightAt(r,xx,zz);if(h>0)return {x:xx,z:zz,top:h};
   }
  }
  return undefined;
 }
 function cross(p,r,t){
  const c=crossing(r,p.location.x);if(!c)return false;
  let riding=false;try{riding=Boolean(p.getComponent('minecraft:riding')?.entityRidingOn);}catch{}
  if(riding){notice(p,'§e界境の霧は乗り物ごとは越えられません。降りて歩いて進んでください');try{p.teleport({x:c.east?BORDER_X-1:-BORDER_X+1,y:p.location.y,z:p.location.z},{dimension:p.dimension});}catch{}return true;}
  const land=landing(c.realm,c.x,p.location.z);
  if(!land){notice(p,'§e霧の向こうに足場が見つかりません。少し南北にずれてください');try{p.teleport({x:c.east?BORDER_X-2:-BORDER_X+2,y:p.location.y,z:p.location.z},{dimension:p.dimension});}catch{}return true;}
  const at={x:land.x+.5,y:land.top+3,z:land.z+.5};
  try{p.teleport(at,{dimension:dimOf(c.realm)});}catch(err){report('界境の移動',err);return true;}
  hover.set(p.id,{realm:c.realm,at,until:t+HOVER_TICKS,from:{realm:r,x:c.east?BORDER_X-ARRIVAL_INSET:-BORDER_X+ARRIVAL_INSET,z:p.location.z,y:p.location.y}});
  try{p.addEffect('slow_falling',100,{amplifier:0,showParticles:false});p.addEffect('resistance',100,{amplifier:4,showParticles:false});}catch{}
  notice(p,`§b界境を越えて「${REALM_NAMES[c.realm]}」へ。足元の大地が現れるまで風が支えます`);
  return true;
 }
 function hold(p,h,t){
  const r=realmOf(p.dimension.id);if(r!==h.realm){hover.delete(p.id);return;}
  if(ready(h.realm,h.at.x,h.at.z)){hover.delete(p.id);try{p.addEffect('slow_falling',60,{amplifier:0,showParticles:false});}catch{}return;}
  if(t>h.until){
   hover.delete(p.id);
   try{p.teleport({x:h.from.x+.5,y:h.from.y,z:h.from.z},{dimension:dimOf(h.from.realm)});}catch(err){report('界境の帰還',err);}
   return notice(p,'§e霧の向こうの大地がまだ形になりません。元の界へ戻りました。少し待ってからもう一度どうぞ');
  }
  const l=p.location;
  if(l.y<h.at.y-.6||Math.hypot(l.x-h.at.x,l.z-h.at.z)>1.5)try{p.teleport(h.at,{dimension:p.dimension});}catch{}
  try{p.addEffect('slow_falling',40,{amplifier:0,showParticles:false});}catch{}
 }
 function playerTick(p,t){
  try{
   const h=hover.get(p.id);if(h)return hold(p,h,t);
   const r=realmOf(p.dimension.id);if(r<0)return;
   const x=p.location.x;
   if(cross(p,r,t))return;
   const b=borderBlend(r,x);if(!b)return;
   const gap=BORDER_X-Math.abs(x);
   if(gap<MIST&&t%6===0)try{const e=b.east?1:-1;for(let i=0;i<3;i++)p.dimension.spawnParticle('minecraft:campfire_smoke_particle',{x:e*BORDER_X+(Math.random()-.5)*2,y:p.location.y+Math.random()*3,z:p.location.z+(Math.random()-.5)*10});}catch{}
   const key=`${p.id}:${r}:${b.east?1:0}`;
   if(gap<BORDER_BAND*.6&&!told.has(key)){told.set(key,t);if(told.size>256)told.clear();notice(p,`§b界境が近づいています。${b.east?'東':'西'}へ約${Math.round(gap)}ブロック先で「${REALM_NAMES[b.other]}」へ地続きで渡れます`);}
  }catch(err){report('界境',err);}
 }
 function clear(id){hover.delete(id);}
 return {playerTick,clear,hovering:id=>hover.has(id),landing};
}
