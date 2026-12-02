// Appearance of a hull block drawn by the moving stand-in entity.
// Faces are in world directions (up, down, north, south, east, west).
import {VESSEL_VISUALS,VESSEL_TEXTURES} from './vessel_visual_table.js';
export const FACE_ORDER=Object.freeze(['up','down','north','south','east','west']);
export const FACE_KEYS=Object.freeze(['u','d','n','s','e','w']);
const NORMALS=[[0,1,0],[0,-1,0],[0,0,-1],[0,0,1],[1,0,0],[-1,0,0]];
// Bedrock barrel facing_direction: 0 down, 1 up, 2 north, 3 south, 4 west, 5 east.
const FACING_FACE=[1,0,2,3,5,4];
const OPPOSITE=[1,0,3,2,5,4];
export {VESSEL_TEXTURES};

function statesOf(permutation){try{return permutation?.getAllStates?.()??{};}catch{return {};}}
// Turn a texture so its "up" runs along the given pillar axis. Best-effort
// orientation (barrel hoops, quartz pillar); symmetric textures are unaffected.
function axisRotation(axis){
 if(axis==='x')return [1,1,1,1,0,0];
 if(axis==='z')return [0,0,0,0,1,1];
 return [0,0,0,0,0,0];
}
export function blockVisual(id,permutation){
 const entry=VESSEL_VISUALS[id];if(!entry)return undefined;
 const states=statesOf(permutation);
 let faces=[...entry.f],light=entry.light??0,rot=[0,0,0,0,0,0];
 for(const [when,over] of entry.perms??[])if(Object.entries(when).every(([k,v])=>states[k]===v)){if(over.f)faces=[...over.f];if(over.light!==undefined)light=over.light;}
 if(entry.barrel){
  const facing=Number.isInteger(states.facing_direction)&&states.facing_direction>=0&&states.facing_direction<6?states.facing_direction:1;
  const top=FACING_FACE[facing],b=entry.barrel;faces=faces.map(()=>b.side);
  faces[top]=states.open_bit?b.open:b.top;faces[OPPOSITE[top]]=b.bottom;
  rot=axisRotation(facing<2?'y':facing<4?'z':'x');
 }else if(typeof states.pillar_axis==='string')rot=axisRotation(states.pillar_axis);
 return {faces,rot,mat:entry.m??0,shape:entry.shape??0,strip:entry.strip??0,light};
}
export function isOpaqueCube(visual){return !!visual&&visual.shape===0&&visual.mat===0;}
// Hide faces between neighbouring hull blocks exactly like blocks do: behind
// an opaque cube, or between two identical see-through blocks (glass panes).
export function cullHiddenFaces(parts){
 const at=new Map(parts.map(p=>[`${p.cell.x},${p.cell.y},${p.cell.z}`,p]));
 for(const part of parts){
  const v=part.visual;if(!v||v.shape!==0)continue;
  NORMALS.forEach((n,i)=>{
   const other=at.get(`${part.cell.x+n[0]},${part.cell.y+n[1]},${part.cell.z+n[2]}`);
   if(!other?.visual)return;
   if(isOpaqueCube(other.visual)||(other.id===part.id&&other.visual.mat!==0&&other.visual.shape===0))v.faces[i]=0;
  });
 }
 return parts;
}
export function visualProperties(visual){
 const out={'hakkai:mat':visual.mat,'hakkai:shape':visual.shape,'hakkai:strip':visual.strip};
 FACE_KEYS.forEach((k,i)=>{out[`hakkai:tex_${k}`]=visual.faces[i];out[`hakkai:rot_${k}`]=visual.rot[i];});
 // The slab-shaped kinetic base model uses the north texture slot.
 if(visual.shape===1)out['hakkai:tex_n']=visual.faces[2];
 return out;
}
