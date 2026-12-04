// Per-item animation tracks composed from nine shared hand-authored poses.
// The 25 family-specific adjustments and tier accents are curated, not a
// claim that every animation is independently hand-keyed. Bedrock untested.
import fs from 'node:fs';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {assignments,poses,base} from './build_family_action_animations.mjs';
const out='addons/hakkai/ResourcePack/animations/action_individual.animation.json';
// torso twist, weapon yaw, weapon lift: deliberately composed by theme.
const accents={
 '剣:16':[8,7,-4], '剣:12':[-7,-5,8], '剣:8':[4,11,-8], '剣:4':[-4,8,-11], '剣:0':[12,-4,-5],
 '斧:1':[5,3,11], '斧:17':[-9,10,2], '斧:13':[9,-9,13], '斧:9':[-12,4,5], '斧:5':[3,12,-6],
 '槍:5':[6,10,-3], '槍:1':[-8,4,4], '槍:17':[2,13,-7], '槍:13':[10,-7,5], '槍:9':[-6,9,-2],
 'ハンマー:16':[7,-4,15], 'ハンマー:12':[-10,5,18], 'ハンマー:8':[3,12,9], 'ハンマー:4':[-5,9,12], 'ハンマー:0':[13,-3,6],
 '扇:7':[-8,12,-5], '扇:3':[6,-8,8], '扇:19':[11,5,1], '扇:15':[-12,-5,-9], '扇:11':[4,10,3]
};
const t=n=>String(Number((n/20).toFixed(3)));
function adjusted(v,bone,accent,rank,impact,stage){
 const a=[...v], [twist,yaw,lift]=accent;
 // Accents affect only the in-flight frames, never neutral endpoints.
 if(bone==='body')a[1]+=twist*(impact?1:-.6);
 if(bone==='rightarm'){a[1]+=yaw*(impact?1:-.5)+(stage-1)*(impact?3:-3);a[0]+=lift*(impact?1:-.5)+(rank-1)*(impact?-5:3);}
 if(bone==='rightitem'){a[1]+=yaw*.35*(impact?1:-.5);a[2]+=(rank-1)*(impact?-4:4);}
 if(bone==='rightleg'||bone==='leftleg')a[0]*=1+(rank-1)*.08;
 return a.map(x=>Number(x.toFixed(2)));
}
function build(){
 const result={},weapons=catalog.filter(g=>Object.hasOwn(base,g.kind));
 if(weapons.length!==59)throw Error('Melee catalog coverage changed; review assignments');
 for(const g of weapons)for(let stage=1;stage<=3;stage++){
  const family=`${g.kind}:${g.a}`,move=authoredMove(g,stage),accent=accents[family];
  let name=assignments[family]?.[stage-1];
  if(!move||!name||!accent||!move.individualAnimation)throw Error(`Missing ${g.id} stage ${stage}`);
  // If a tier changes the geometry, change the pose with it.
  if(move.shape==='cross')name='cross';
  else if(move.shape==='thrust'&&g.rank>1)name='double_thrust';
  else if(move.shape==='ring')name='ring';
  else if(move.shape==='spin')name='spin';
  const pose=poses[name],windup=move.windup??base[g.kind][0],pulses=move.pulses??[0];
  const recovery=Math.max(move.recovery??(base[g.kind][1]+(stage===3?5:0)),windup+Math.max(...pulses)+1),bones={};
  for(const [bone,[wind,impact]] of Object.entries(pose)){
   const w=adjusted(wind,bone,accent,g.rank,false,stage),hit=adjusted(impact,bone,accent,g.rank,true,stage);
   const frames={'0.0':[0,0,0]};frames[t(Math.max(1,Math.floor(windup/2)))]=w;frames[t(windup)]=hit;
   if(pulses.length>1){const second=windup+pulses[1],recoil=windup+Math.max(1,Math.floor(pulses[1]/2));
    if(recoil<second)frames[t(recoil)]=w;
    frames[t(second)]=name==='cross'?hit.map((v,i)=>i===0?v:-v):hit;
   }
   frames[t(recovery)]=bone==='root'&&['spin','ring'].includes(name)?[0,360,0]:[0,0,0];bones[bone]={rotation:frames};
  }
  result[`animation.hakkai.${move.individualAnimation}`]={loop:false,animation_length:recovery/20,bones};
 }
 return JSON.stringify({format_version:'1.8.0',animations:result},null,2)+'\n';
}
const content=build();
if(process.argv[2]==='--write')fs.writeFileSync(out,content);
else if(process.argv[2]==='--check'){if(!fs.existsSync(out)||fs.readFileSync(out,'utf8')!==content)throw Error('Individual action animations are stale');}
else throw Error('Pass --write or --check');
console.log('59 melee weapons, 177 composed individual-stage tracks; Bedrock rendering unverified');
