// Explicit, bounded snapshots of simple building blocks. Containers, fluids,
// gravity blocks and multiblock mechanisms are never restored or overwritten.
const TYPES=new Set([
 'minecraft:oak_planks','minecraft:spruce_planks','minecraft:birch_planks','minecraft:jungle_planks','minecraft:acacia_planks','minecraft:dark_oak_planks','minecraft:mangrove_planks','minecraft:cherry_planks','minecraft:bamboo_planks',
 'minecraft:oak_log','minecraft:spruce_log','minecraft:birch_log','minecraft:jungle_log','minecraft:acacia_log','minecraft:dark_oak_log','minecraft:mangrove_log','minecraft:cherry_log',
 'minecraft:stone','minecraft:cobblestone','minecraft:stone_bricks','minecraft:brick_block','minecraft:glass',
 'minecraft:oak_fence','minecraft:spruce_fence','minecraft:birch_fence','minecraft:cobblestone_wall','minecraft:stone_brick_wall',
 'minecraft:oak_stairs','minecraft:spruce_stairs','minecraft:birch_stairs','minecraft:stone_brick_stairs','minecraft:stone_stairs',
 'minecraft:oak_slab','minecraft:spruce_slab','minecraft:birch_slab','minecraft:stone_block_slab','minecraft:stone_block_slab2'
]);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const coord=p=>p&&['x','y','z'].every(k=>Number.isSafeInteger(p[k])&&Math.abs(p[k])<30000000);
const same=(a,b)=>a.typeId===b.id&&JSON.stringify(Object.entries(a.permutation.getAllStates()).sort())===JSON.stringify(Object.entries(b.states).sort());
export function setupVillageRebuild({world,read,save,resolve,busy=()=>false,report=()=>{}}){
 const cursors=new Map(),slotValid=slot=>Number.isInteger(slot)&&slot>=0&&slot<3;
 const key=(t,slot)=>'hakkai:rebuild:'+t.key+(slot?':'+slot:'');
 const settings=(data,slot)=>slot===0?data.warRebuild:data.warRebuildMore?.[slot-1];
 function updated(data,slot,value){if(slot===0)return {...data,warRebuild:value};const more=Array.isArray(data.warRebuildMore)?data.warRebuildMore.slice(0,2):[];more[slot-1]=value;return {...data,warRebuildMore:more};}
 function version(t,slot=0){if(!slotValid(slot))throw Error('invalid rebuild slot');return world.getDynamicProperty(key(t,slot))??null;}
 function load(t,slot=0){
  if(!slotValid(slot))throw Error('invalid rebuild slot');const raw=world.getDynamicProperty(key(t,slot));if(raw===undefined)return undefined;
  const j=JSON.parse(String(raw));
  if(j.v!==1||!coord(j.min)||!coord(j.max)||!['x','y','z'].every(k=>j.max[k]>=j.min[k]&&j.max[k]-j.min[k]<(k==='y'?9:11)&&dist(j.min,t.l)<=32&&dist(j.max,t.l)<=32)||!Array.isArray(j.palette)||j.palette.length>729||!Array.isArray(j.blocks)||j.blocks.length<1||j.blocks.length>729||j.skipped!==undefined&&(!Number.isSafeInteger(j.skipped)||j.skipped<0||j.skipped>1089))throw Error('invalid building record');
  for(const p of j.palette)if(!p||!TYPES.has(p.id)||!p.states||typeof p.states!=='object'||Array.isArray(p.states))throw Error('invalid building palette');
  const unique=new Set();for(const b of j.blocks){if(!Array.isArray(b)||b.length!==4||!b.every(Number.isInteger)||b[0]<0||b[1]<0||b[2]<0||b[0]>j.max.x-j.min.x||b[1]>j.max.y-j.min.y||b[2]>j.max.z-j.min.z||b[3]<0||b[3]>=j.palette.length)throw Error('invalid building coordinate');const id=b.slice(0,3).join(',');if(unique.has(id))throw Error('duplicate building coordinate');unique.add(id);}
  return j;
 }
 function capture(t,a,b,slot=0,options={}){
  if(busy()||!slotValid(slot)||!coord(a)||!coord(b)||dist(a,t.l)>32||dist(b,t.l)>32)return 'invalid';
  const min={},max={};for(const k of ['x','y','z']){min[k]=Math.min(a[k],b[k]);max[k]=Math.max(a[k],b[k]);if(max[k]-min[k]>=(k==='y'?9:11))return 'size';}
  try{
   if(Object.hasOwn(options,'expectedSnapshot')&&version(t,slot)!==options.expectedSnapshot)return 'changed';
   for(let i=0;i<3;i++)if(i!==slot){const other=load(t,i);if(other&&['x','y','z'].every(k=>min[k]<=other.max[k]&&max[k]>=other.min[k]))return 'overlap';}
   const palette=[],blocks=[],indices=new Map();let skipped=0;
   for(let y=min.y;y<=max.y;y++)for(let x=min.x;x<=max.x;x++)for(let z=min.z;z<=max.z;z++){
    const at={x,y,z};if(!t.d.isChunkLoaded(at))return 'unloaded';const block=t.d.getBlock(at);if(!block)return 'unloaded';if(block.isAir)continue;
    if(!TYPES.has(block.typeId)){if(!options.partial)return 'unsupported';skipped++;continue;}
    const entry={id:block.typeId,states:block.permutation.getAllStates()},sig=JSON.stringify(entry);let index=indices.get(sig);
    if(index===undefined){index=palette.length;indices.set(sig,index);palette.push(entry);}blocks.push([x-min.x,y-min.y,z-min.z,index]);if(blocks.length>729)return 'size';
   }
   if(!blocks.length)return 'empty';const j={v:1,min,max,palette,blocks,skipped},json=JSON.stringify(j);if(json.length>30000)return 'size';
   // Store the image with reconstruction disabled. Enabling requires a
   // separate, explicit confirmation after the snapshot has been stored.
   const old=read(t),current=settings(old,slot);if(current?.enabled||current?.pending!==undefined)return 'enabled';
   if(Object.hasOwn(options,'expectedSnapshot')&&version(t,slot)!==options.expectedSnapshot)return 'changed';
   world.setDynamicProperty(key(t,slot),json);return 'ok';
  }catch(err){report('建物の記録',err);return 'error';}
 }
 function enable(t,on,slot=0){
  if(!slotValid(slot)||on&&busy())return false;const old=read(t),current=settings(old,slot);if(on&&!load(t,slot))return false;
  // Pausing abandons any reserved unit; never refund an ambiguous write.
  save(t,updated(old,slot,{...current,enabled:Boolean(on),...(on?{}:{pending:undefined})}));return true;
 }
 function clear(t,slot=0,expectedSnapshot){
  if(!slotValid(slot)||busy())return false;const data=read(t),current=settings(data,slot);if(current?.enabled||current?.pending!==undefined)return false;
  if(expectedSnapshot!==undefined&&version(t,slot)!==expectedSnapshot)return false;
  world.setDynamicProperty(key(t,slot),undefined);return true;
 }
 function status(t,slot=0){const data=read(t),image=load(t,slot),s=settings(data,slot);return {enabled:s?.enabled===true,blocks:image?.blocks.length??0,pending:s?.pending!==undefined,skipped:image?.skipped??0};}
 function tick(t){
  try{
   if(busy())return 'busy';const data=read(t);let slot=-1;const next=cursors.get(t.key)??0;
   for(let n=0;n<3;n++){const i=(next+n)%3;if(settings(data,i)?.enabled===true){slot=i;break;}}
   if(slot<0){cursors.delete(t.key);return 'disabled';}
   if(cursors.size>=96&&!cursors.has(t.key))cursors.delete(cursors.keys().next().value);cursors.set(t.key,(slot+1)%3);
   const setting=settings(data,slot),j=load(t,slot);if(!j)return 'invalid';const d=t.d;
   if(!d.isChunkLoaded(t.l)||!['minecraft:bell','hakkai:town_bell'].includes(d.getBlock(t.l)?.typeId))return 'unloaded';
   if(!d.getPlayers({location:t.l,maxDistance:32,closest:1}).some(p=>p.isValid))return 'unattended';
   if(d.getEntities({families:['monster'],location:t.l,maxDistance:28,closest:1}).some(e=>e.isValid))return 'danger';
   // Validate the entire original structure first: any different block or
   // state pauses rebuilding so renovation is never silently overwritten.
   let missing=-1;
   for(let i=0;i<j.blocks.length;i++){
    const [x,y,z,p]=j.blocks[i],at={x:j.min.x+x,y:j.min.y+y,z:j.min.z+z};if(!d.isChunkLoaded(at))return 'unloaded';const block=d.getBlock(at);if(!block)return 'unloaded';
    if(block.isAir){if(missing<0)missing=i;}else if(!same(block,j.palette[p]))return 'modified';
   }
   const pending=setting.pending;let i=missing;
   if(pending!==undefined){if(!Number.isInteger(pending)||pending<0||pending>=j.blocks.length)throw Error('invalid rebuild intent');i=pending;}
   if(i<0)return 'intact';
   const [x,y,z,p]=j.blocks[i],at={x:j.min.x+x,y:j.min.y+y,z:j.min.z+z},block=d.getBlock(at),center={x:at.x+.5,y:at.y+.5,z:at.z+.5};
   if(!block.isAir){if(pending!==undefined){save(t,updated(data,slot,{...setting,pending:undefined}));return 'recovered';}return 'modified';}
   if(d.getEntities({location:center,maxDistance:2}).some(e=>e.isValid&&dist(e.location,center)<1.5)||d.getPlayers({location:center,maxDistance:1.5}).some(e=>e.isValid))return 'occupied';
   if(pending===undefined){
    if(!Number.isFinite(data.goods)||data.goods<1)return 'supplies';
    // Reserve one abstract supply unit before the block write. If interrupted,
    // the reserved index resumes without charging again.
    save(t,updated({...data,goods:data.goods-1},slot,{...setting,pending:i}));
   }
   if(!d.isChunkLoaded(at)||!d.getBlock(at)?.isAir)return 'changed';
   d.getBlock(at).setPermutation(resolve(j.palette[p].id,j.palette[p].states));
   const fresh=read(t),current=settings(fresh,slot);if(current?.pending===i)save(t,updated(fresh,slot,{...current,pending:undefined}));
   return 'repaired';
  }catch(err){report('自動再建',err);return 'error';}
 }
 return {capture,enable,clear,version,status,tick};
}
