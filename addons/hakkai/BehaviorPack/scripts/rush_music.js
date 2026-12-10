import {WARDEN_DIMENSION} from './warden_arena.js';
// Per-player music uses the stable MusicOptions loop flag. The arena adapter
// supplies the participant/active state and clears tracking on disconnect.
export const RUSH_MUSIC='hakkai.rush_theme';
export function setupRushMusic({isMuted=()=>false,beforeStart=()=>{}}={}){
 const entries=new Map();
 function update(p,active,t){
  const id=p?.id;if(typeof id!=='string'||!id)return false;
  let entry=entries.get(id);
  if(!p.isValid){entries.delete(id);return false;}
  let muted=true,inside=false;
  try{muted=Boolean(isMuted(p));inside=p.dimension.id===WARDEN_DIMENSION;}catch{}
  const shouldPlay=active===true&&inside&&!muted;
  if(!shouldPlay){
   if(!entry)return false;
   if(entry.playing){try{p.stopMusic();}catch{return false;}}
   entries.delete(id);return false;
  }
  if(entry?.playing)return true;
  if(entry&&Number.isFinite(t)&&t<entry.retryAt)return false;
  try{
   beforeStart(p);
   p.playMusic(RUSH_MUSIC,{loop:true,volume:.8,fade:0});
   entries.set(id,{playing:true});return true;
  }catch{
   entries.set(id,{playing:false,retryAt:(Number.isFinite(t)?t:0)+100});return false;
  }
 }
 function clear(id){entries.delete(id);}
 return {update,clear,active:id=>entries.get(id)?.playing===true};
}
