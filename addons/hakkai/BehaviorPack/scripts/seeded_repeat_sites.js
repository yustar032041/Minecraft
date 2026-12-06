// Repeat actual existing site structures in seed-selected 256-block cells.
// Separate keys prevent copies from sharing unique visit/founding records.
import {siteBounds,siteIntersects} from './natural_sites.js';
export const REPEAT_SITE_IDS=[
 [9,10,17,21,29,30,31,59], [20,22,32,33], [11,23,34,35], [12,24,36,37],
 [13,25,38,39,60], [14,19,26,40,41,42], [15,18,27,43,44,45], [16,28,46,47,48]
];
// Factory villages stand in every realm with the grass realm's chance (35% of
// non-empty cells). In the seven added realms they use a separate key, and a
// cell whose older copy was already claimed keeps that copy (legacyRepeatAt).
// Copies outside the grass realm repaint the structure's grass with realm ground.
export const FACTORY_REALM_GROUNDS=[undefined,'minecraft:moss_block','minecraft:red_sand','minecraft:packed_ice','hakkai:copper_slate','hakkai:glow_moss','hakkai:cloud_loam','hakkai:epoch_soil'];
export const factoryVariant=(x,z,hash)=>Math.min(3,Math.floor(hash(x,z,0,3131)*4));
export const repeatKey=(r,gx,gz)=>`seed_repeat_${r}_${gx}_${gz}_v1`;
export const factoryRepeatKey=(r,gx,gz)=>`seed_repeat_${r}_${gx}_${gz}_f1`;
// v7.2.10: the four 256-block cells around every realm's centre (the arrival
// point) always hold a factory village, so a village with its gate to the
// next realm (village_gate.js) is never more than ~200 blocks from arrival.
export const GUARANTEED_FACTORY_CELLS=Object.freeze([[-1,-1],[-1,0],[0,-1],[0,0]].map(c=>Object.freeze(c)));
export const guaranteedFactoryCell=(gx,gz)=>GUARANTEED_FACTORY_CELLS.some(([a,b])=>a===gx&&b===gz);
export function repeatSitePlan(places,r,gx,gz,hash,{legacy=false,force=false}={}){
 const ids=REPEAT_SITE_IDS[r];if(!ids||!Number.isInteger(gx)||!Number.isInteger(gz))return undefined;
 if(!force&&hash(gx,gz,r,3101)>=.9)return undefined;
 const q=force?0:hash(gx,gz,r,3107);
 // Factory villages are common in every realm; the other old locations still
 // have equal seed-based opportunities in the remaining cells.
 // The grass realm also lists the village among its eight templates (35% +
 // 65%/8 overall); the added realms get the same total chance.
 const factory=r===0?q<.35:!legacy&&(q<.35||hash(gx,gz,r,3143)<1/8);
 const id=factory?59:ids[Math.min(ids.length-1,Math.floor(hash(gx,gz,r,3113)*ids.length))];
 const template=places.find(s=>s.id===id&&(s.dim===r||id===59&&s.dim===0));if(!template)return undefined;
 const x=gx*256+128+Math.floor(hash(gx,gz,r,3119)*49)-24;
 const z=gz*256+128+Math.floor(hash(gx,gz,r,3121)*49)-24;
 // A guaranteed village that collides at its seed spot moves within its cell
 // (nearest clear spot on an 8-block grid, at most 64 blocks away).
 const spots=[[x,z]];
 if(force){const more=[];for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++)if(i||j)more.push([x+i*8,z+j*8]);more.sort((a,b)=>Math.hypot(a[0]-x,a[1]-z)-Math.hypot(b[0]-x,b[1]-z));spots.push(...more);}
 for(const [px,pz] of spots){
  const site={...template,dim:r,x:px,z:pz,templateId:id,repeatKey:factory&&r>0?factoryRepeatKey(r,gx,gz):repeatKey(r,gx,gz),...(id===59?{factoryVariant:factoryVariant(px,pz,hash)}:{}),...(force?{guaranteed:true}:{})};
  if(repeatSiteClear(places,r,site))return site;
 }
 return undefined;
}
function repeatSiteClear(places,r,site){
 const b=siteBounds(site);
 // Respect all original, unique locations including reserved starting areas.
 if(places.some(s=>s.dim===r&&siteIntersects(s,b.x0-32,b.z0-32,b.x1+32,b.z1+32)))return false;
 // Legacy prepared central and frontier terrain must never become a copy.
 for(const [x0,z0,x1,z1] of [[23,-22,73,22],[288,-64,415,63]])
  if(b.x0<=x1+8&&b.x1>=x0-8&&b.z0<=z1+8&&b.z1>=z0-8)return false;
 return true;
}
// A copy is only attempted in an entirely untouched, unoccupied volume. Claim
// before placement: a crash or partial API failure is never replayed over blocks.
export async function placeRepeatSite({site,world,dimension,num,property,loaded,BlockVolume}){
 const b=siteBounds(site),key=site.repeatKey;
 const marked=()=>{for(let cx=Math.floor(b.x0/16);cx<=Math.floor(b.x1/16);cx++)for(let cz=Math.floor(b.z0/16);cz<=Math.floor(b.z1/16);cz++)if(num(world,`seed_land_${site.dim}_${cx}_${cz}_v1`)||num(world,`seed_land_${site.dim}_${cx}_${cz}_skip_v1`))return true;return false;};
 if(num(world,key))return 'finished';
 if(marked()){property(world,key,2);return 'blocked';}
 const from={x:b.x0,y:72,z:b.z0},to={x:b.x1,y:72+(site.size?46:34)-1,z:b.z1};
 try{return await loaded(dimension,from,to,async()=>{
  if(num(world,key))return 'finished';
  if(marked()){property(world,key,2);return 'blocked';}
  const occupied=dimension.getEntities({location:{x:site.x+.5,y:88,z:site.z+.5},maxDistance:(site.size??45)*1.5});
  if(occupied.some(e=>e?.isValid&&e.location.x>=b.x0-2&&e.location.x<=b.x1+2&&e.location.z>=b.z0-2&&e.location.z<=b.z1+2&&e.location.y>=from.y-3&&e.location.y<=to.y+3))return 'retry';
  if(dimension.getPlayers().some(p=>p.location.x>=b.x0-2&&p.location.x<=b.x1+2&&p.location.z>=b.z0-2&&p.location.z<=b.z1+2))return 'retry';
  if(dimension.containsBlock(new BlockVolume(from,to),{excludeTypes:['minecraft:air']})){property(world,key,2);return 'blocked';}
  property(world,key,2); // failure/partial placement remains blocked forever
  const template=site.templateId===59&&Number.isInteger(site.factoryVariant)?`site_59_village_${site.factoryVariant}`:`site_${site.templateId}`;
  world.structureManager.place(`hakkai:${template}`,dimension,from,{includeEntities:false});
  if(site.templateId===59)repaintFactoryGround(dimension,site,b,BlockVolume);
  property(world,key,1);return 'built';
 });}catch{return 'retry';}
}
// Cosmetic only: a failed repaint keeps the grass and never retries placement.
export function repaintFactoryGround(dimension,site,b,BlockVolume){
 const ground=FACTORY_REALM_GROUNDS[site.dim];if(!ground)return 0;let n=0;
 for(let x=b.x0;x<=b.x1;x+=16)try{
  dimension.fillBlocks(new BlockVolume({x,y:87,z:b.z0},{x:Math.min(b.x1,x+15),y:92,z:b.z1}),ground,{blockFilter:{includeTypes:['minecraft:grass_block']}});n++;
 }catch{}
 return n;
}
// Worlds that already claimed (built or blocked) the pre-factory copy of a
// cell in realms 1-7 keep it; otherwise the current plan applies.
export function claimedRepeatPlan(places,r,gx,gz,hash,claimed){
 const plan=unforcedClaimedPlan(places,r,gx,gz,hash,claimed);
 if(!guaranteedFactoryCell(gx,gz))return plan;
 if(plan?.templateId===59)return {...plan,guaranteed:true};
 // A cell that a world already claimed for another site keeps it.
 try{if(plan&&claimed(plan.repeatKey))return plan;}catch{return plan;}
 return repeatSitePlan(places,r,gx,gz,hash,{force:true})??plan;
}
function unforcedClaimedPlan(places,r,gx,gz,hash,claimed){
 const plan=repeatSitePlan(places,r,gx,gz,hash);
 if(!plan||r===0||plan.templateId!==59)return plan;
 const old=repeatSitePlan(places,r,gx,gz,hash,{legacy:true});
 try{if(old&&claimed(old.repeatKey))return old;}catch{}
 return plan;
}
