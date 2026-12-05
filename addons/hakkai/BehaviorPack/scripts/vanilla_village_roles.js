import { JOBS, villagerJob, assignSettlementRole } from './villager_jobs.js';
import { vanillaHomeId } from './resident_spawn.js';
// v7.2.6: ordinary (vanilla) overworld villages get the same additive roles
// as the realm villages: a builder, a guard, a healer, a guide and a
// supplier. Existing adult villagers take the role on top of their vanilla
// profession (trades stay unchanged); nobody is spawned, renamed or removed.
// Each role is given once per village (bell); a role that is already present
// in the village (for example from a workstation block) counts as given.
export const VANILLA_ROLES=Object.freeze(['builder','guard','healer','guide','artisan']);
export const VANILLA_ROLE_RANGE=32;
const ROLE='hakkai:work_role_v1',GUIDE_PREFIX='§d風記の案内人§r｜';
const villager=e=>e?.isValid&&(e.typeId==='minecraft:villager_v2'||e.typeId==='minecraft:villager');
export const vanillaRolesKey=l=>`vanilla_roles_${vanillaHomeId(l)}`;
function eligible(e,world){
 try{
  if(!villager(e)||e.getComponent?.('minecraft:is_baby'))return false;
  if(String(e.nameTag??'').startsWith(GUIDE_PREFIX))return false;
  return !villagerJob(e,world)&&e.getDynamicProperty(ROLE)===undefined;
 }catch{return false;}
}
export function foundVanillaRoles({town,world,num,property,tell=()=>{},report=()=>{}}){
 try{
  if(!town?.d||town.d.id!=='minecraft:overworld'||!town.l||!world.gameRules.doMobSpawning)return 0;
  const home=vanillaHomeId(town.l),key=vanillaRolesKey(town.l),all=(1<<VANILLA_ROLES.length)-1;
  let mask=num(world,key);if(!Number.isInteger(mask)||mask<0||mask>all)mask=0;
  if(mask===all)return 0;
  const near=town.d.getEntities({families:['villager'],location:town.l,maxDistance:VANILLA_ROLE_RANGE,closest:32}).filter(villager);
  const present=new Set();for(const e of near){const r=villagerJob(e,world);if(r)present.add(r);}
  const free=near.filter(e=>eligible(e,world)),added=[];
  const before=mask;
  for(let i=0;i<VANILLA_ROLES.length;i++){
   if(mask&(1<<i))continue;
   const role=VANILLA_ROLES[i];
   if(present.has(role)){mask|=1<<i;continue;}
   const e=free.shift();if(!e)break;
   if(assignSettlementRole(e,role,role==='builder'?home:undefined)){mask|=1<<i;added.push(JOBS[role]);}
  }
  if(mask!==before)property(world,key,mask);
  if(added.length)tell(`§aこの村の村人が新しい役目につきました：${added.join('・')}（いつもの仕事と交易はそのまま）`);
  return added.length;
 }catch(err){report('村の役目',err);return 0;}
}
