import {MolangVariableMap} from '@minecraft/server';
// Client-facing presentation for the war guns: synced rig state (player
// property read by the attachable controller), modification bits, world
// particles, positional sounds and a short camera shake. Every call is
// cosmetic and fails silently; ammunition and damage never depend on it.
export const GUN_ANIM_PROPERTY='hakkai:gun_anim',GUN_MODS_PROPERTY='hakkai:gun_mods';
export const GUN_ANIM=Object.freeze({idle:0,fireA:1,fireB:2,out:3,in:4,rack:5,empty:6});
// hold: ticks the fire state stays set so the part animation can finish
// (the bolt rifle cycles its bolt, the shotgun pumps). Reload sounds follow
// the three reload stages: open/remove, handle ammunition, close/chamber.
export const GUN_FX=Object.freeze({
 'hakkai:war_pistol':Object.freeze({fire:'hakkai.gun.pistol_fire',hold:6,shake:[1,.08],casing:'hakkai:gun_casing',casingDelay:0,reload:['mag_out','mag_in','slide_rack'],mag:true}),
 'hakkai:war_shotgun':Object.freeze({fire:'hakkai.gun.shotgun_fire',hold:9,shake:[3,.16],casing:'hakkai:gun_hull',casingDelay:4,after:[[3,'pump']],reload:['shell_in','shell_in','pump'],feedRepeat:3,mag:false}),
 'hakkai:war_rifle':Object.freeze({fire:'hakkai.gun.rifle_fire',hold:4,shake:[1,.06],casing:'hakkai:gun_casing',casingDelay:0,reload:['mag_out','mag_in','charge'],mag:true}),
 'hakkai:war_machine_gun':Object.freeze({fire:'hakkai.gun.machine_gun_fire',hold:4,shake:[1,.05],casing:'hakkai:gun_casing',casingDelay:0,reload:['cover_open','mag_in','cover_close'],mag:true}),
 'hakkai:war_cannon':Object.freeze({fire:'hakkai.gun.cannon_fire',hold:18,shake:[4,.35],backblast:true,reload:['breech_open','shell_load','breech_close'],mag:false}),
 'hakkai:war_sniper':Object.freeze({fire:'hakkai.gun.sniper_fire',hold:32,shake:[3,.2],casing:'hakkai:gun_casing',casingDelay:14,after:[[8,'bolt_open'],[19,'bolt_close']],reload:['bolt_open','mag_in','bolt_close'],mag:true})
});
export function gunModsMask(mods){
 if(!mods)return 0;
 return (mods.optic?1:0)|(mods.stabilizer?2:0)|(mods.magazine?4:0)|(mods.cycle?8:0)|(mods.efficiency?16:0)|(mods.rank>0?32:0);
}
// Write only on change; unsupported or failing property APIs are ignored.
export function setGunProperty(p,key,value){
 try{
  if(!p?.isValid||typeof p.setProperty!=='function')return false;
  let current;try{current=p.getProperty?.(key);}catch{}
  if(current===value)return true;
  p.setProperty(key,value);return true;
 }catch{return false;}
}
// Approximate gun position: in front of the eyes, slightly right and down.
export function gunFrame(p,forward=.95){
 try{
  const eye=p.getHeadLocation(),v=p.getViewDirection(),n=Math.hypot(v.x,v.y,v.z);
  if(!(n>.01)||![eye.x,eye.y,eye.z].every(Number.isFinite))return undefined;
  const dir={x:v.x/n,y:v.y/n,z:v.z/n},h=Math.hypot(dir.x,dir.z)||1,right={x:-dir.z/h,y:0,z:dir.x/h};
  const at=(f,r,u)=>({x:eye.x+dir.x*f+right.x*r,y:eye.y+dir.y*f+u,z:eye.z+dir.z*f+right.z*r});
  return {eye,dir,right,muzzle:at(forward,.3,-.2),port:at(.45,.32,-.22),hand:at(.4,.12,-.55),rear:at(-.6,.32,-.15),at};
 }catch{return undefined;}
}
function vars(values){
 try{
  if(typeof MolangVariableMap!=='function')return undefined;
  const m=new MolangVariableMap();
  for(const [k,v] of Object.entries(values)){if(typeof v==='number')m.setFloat(k,v);else m.setVector3(k,v);}
  return m;
 }catch{return undefined;}
}
function particle(d,id,at,values){try{const m=values&&vars(values);if(m)d.spawnParticle(id,at,m);else d.spawnParticle(id,at);return true;}catch{return false;}}
function sound(p,id,at,volume=1,pitch=1){
 try{p.dimension.playSound(id,at??p.location,{volume,pitch});return true;}catch{}
 try{p.playSound(id,{volume,pitch});return true;}catch{return false;}
}
export function createGunEffects({system}={}){
 const later=(ticks,fn)=>{try{if(ticks<=0)fn();else system?.runTimeout?.(fn,ticks);}catch{}};
 function fire(p,id,beams=[]){
  const fx=GUN_FX[id];if(!fx||!p?.isValid)return false;
  const frame=gunFrame(p),d=p.dimension;if(!frame)return false;
  particle(d,'hakkai:gun_muzzle_flash',frame.muzzle);particle(d,'hakkai:gun_smoke',frame.muzzle);
  sound(p,fx.fire,frame.muzzle,1.6,1);
  if(fx.backblast)particle(d,'hakkai:gun_backblast',frame.rear,{'variable.dir':{x:-frame.dir.x,y:-frame.dir.y,z:-frame.dir.z}});
  for(const beam of beams)try{
   const end={x:beam.origin.x+beam.direction.x*beam.distance,y:beam.origin.y+beam.direction.y*beam.distance,z:beam.origin.z+beam.direction.z*beam.distance};
   const dx=end.x-frame.muzzle.x,dy=end.y-frame.muzzle.y,dz=end.z-frame.muzzle.z,len=Math.hypot(dx,dy,dz);
   if(len>.5)particle(d,'hakkai:gun_tracer',frame.muzzle,{'variable.dir':{x:dx/len,y:dy/len,z:dz/len},'variable.life':len/140});
   if(beam.target)particle(d,'hakkai:gun_hit',end);else if(beam.blocked)particle(d,'hakkai:gun_impact',end);
  }catch{}
  if(fx.casing){
   const eject=()=>{try{if(!p.isValid)return;const f=gunFrame(p);if(!f)return;particle(p.dimension,fx.casing,f.port,{'variable.dir':{x:f.right.x*.8-f.dir.x*.2,y:.55,z:f.right.z*.8-f.dir.z*.2}});later(9,()=>{try{if(p.isValid)sound(p,'hakkai.gun.casing',p.location,.35,.9+Math.random()*.25);}catch{}});}catch{}};
   later(fx.casingDelay??0,eject);
  }
  for(const [delay,name] of fx.after??[])later(delay,()=>{try{if(p.isValid)sound(p,`hakkai.gun.${name}`,p.location,.8,1);}catch{}});
  try{p.runCommand?.(`camerashake add @s ${Math.min(4,fx.shake[0])*.1} ${fx.shake[1]} rotational`);}catch{}
  return true;
 }
 function reload(p,id,stage){
  const fx=GUN_FX[id];if(!fx||!p?.isValid)return false;
  const frame=gunFrame(p),name=fx.reload[stage];
  if(name)sound(p,`hakkai.gun.${name}`,p.location,.9,1);
  if(stage===0&&fx.mag&&frame)later(4,()=>{try{if(p.isValid){const f=gunFrame(p);if(f)particle(p.dimension,'hakkai:gun_mag_drop',f.hand);}}catch{}});
  if(stage===1&&fx.feedRepeat>1)for(let i=1;i<fx.feedRepeat;i++)later(i*Math.max(3,Math.floor(10/fx.feedRepeat)*2),()=>{try{if(p.isValid)sound(p,`hakkai.gun.${name}`,p.location,.9,1+i*.04);}catch{}});
  return true;
 }
 function empty(p){return sound(p,'hakkai.gun.empty',p?.location,.8,1);}
 return {fire,reload,empty};
}
// World-side shot presentation for soldiers, sentries and machines. `ray`
// is a prepareCombatRay result; the sound is positional so nearby players
// hear distant firefights. Purely cosmetic and failure tolerant.
export function worldShotFx(d,id,ray,{volume=1.2,pitch=1,offset=.6}={}){
 try{
  const fx=GUN_FX[id];if(!fx||!d||!ray?.origin||!ray?.direction)return false;
  const o=ray.origin,v=ray.direction,n=Math.hypot(v.x,v.y,v.z);if(!(n>.01)||![o.x,o.y,o.z].every(Number.isFinite))return false;
  const dir={x:v.x/n,y:v.y/n,z:v.z/n},muzzle={x:o.x+dir.x*offset,y:o.y+dir.y*offset-.15,z:o.z+dir.z*offset};
  particle(d,'hakkai:gun_muzzle_flash',muzzle);particle(d,'hakkai:gun_smoke',muzzle);
  try{d.playSound(fx.fire,muzzle,{volume,pitch});}catch{}
  if(fx.backblast)particle(d,'hakkai:gun_backblast',{x:o.x-dir.x*.6,y:o.y-.15,z:o.z-dir.z*.6},{'variable.dir':{x:-dir.x,y:-dir.y,z:-dir.z}});
  const len=Math.max(0,(Number(ray.distance)||0)-offset),end={x:o.x+dir.x*(Number(ray.distance)||0),y:o.y+dir.y*(Number(ray.distance)||0),z:o.z+dir.z*(Number(ray.distance)||0)};
  if(len>.5)particle(d,'hakkai:gun_tracer',muzzle,{'variable.dir':dir,'variable.life':len/140});
  if(ray.target)particle(d,'hakkai:gun_hit',end);else if(ray.blocked)particle(d,'hakkai:gun_impact',end);
  if(fx.casing)particle(d,fx.casing,muzzle,{'variable.dir':{x:-dir.z*.8,y:.55,z:dir.x*.8}});
  return true;
 }catch{return false;}
}
