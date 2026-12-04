// Streamed war territory. One page is an atomic dynamic property; absent cells
// are NOT territory. Distant cells advance only when explicitly revisited.
export const STREAM_SECTOR_SIZE=96,STREAM_PAGE_SIDE=32;
const CELLS=STREAM_PAGE_SIDE*STREAM_PAGE_SIDE,EMPTY='.'.repeat(CELLS),MAX_COORD=30000000;
const DIGITS='0123456789a',STAMP_WIDTH=11,BLANK_STAMP='.'.repeat(STAMP_WIDTH);
export const STREAM_ROUND_TICKS=1200,STREAM_CATCHUP_LIMIT=8;
const PREFIX='hakkai:war_land_v2_';
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.codePointAt(0);h=Math.imul(h,16777619);}return h>>>0;}
function integer(n){return Number.isSafeInteger(n);}
function validId(id){return integer(id)&&id>0;}
function validDimension(n){return integer(n)&&n>=0&&n<9;}
export function streamSectorAt(bell,at){
 if(!bell||!at||![bell.x,bell.z,at.x,at.z].every(Number.isFinite)||Math.abs(at.x)>MAX_COORD||Math.abs(at.z)>MAX_COORD||Math.abs(bell.x)>MAX_COORD||Math.abs(bell.z)>MAX_COORD)throw Error('invalid streamed position');
 const x=Math.floor((at.x-bell.x+48)/STREAM_SECTOR_SIZE),z=Math.floor((at.z-bell.z+48)/STREAM_SECTOR_SIZE);
 // Centers can be up to 60 million blocks apart when a world-origin bell is
 // near an edge, so validate through the same page addressing rules.
 if(!integer(x)||!integer(z))throw Error('invalid streamed sector');return {x,z};
}
export function streamPageAddress(id,dimension,x,z){
 // The relative sector coordinate can span twice the world coordinate limit.
 if(!validId(id)||!validDimension(dimension)||!integer(x)||!integer(z)||Math.abs(x)>625001||Math.abs(z)>625001)throw Error('invalid streamed address');
 const px=Math.floor(x/STREAM_PAGE_SIDE),pz=Math.floor(z/STREAM_PAGE_SIDE),lx=x-px*STREAM_PAGE_SIDE,lz=z-pz*STREAM_PAGE_SIDE;
 return {key:`${PREFIX}${id}_${dimension}_${px}_${pz}`,index:lz*STREAM_PAGE_SIDE+lx,px,pz};
}
export function streamInitialOwner(seed,x,z){
 if(!integer(seed)||seed<0||!integer(x)||!integer(z)||Math.abs(x)>625001||Math.abs(z)>625001)throw Error('invalid streamed seed or sector');
 // Deterministic nearest sites in a 16-sector neighborhood; order of visiting
 // and page boundaries do not affect initial control. It is not a capital.
 const scale=16,bx=Math.floor(x/scale),bz=Math.floor(z/scale);let best=Infinity,owner=0;
 for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
  const gx=bx+dx,gz=bz+dz,h=hash(`${seed}:${gx}:${gz}`),h2=hash(`${seed}:site:${gx}:${gz}`),sx=gx*scale+h%scale,sz=gz*scale+h2%scale,d=(x-sx)**2+(z-sz)**2;
  if(d<best){best=d;owner=hash(`${seed}:owner:${gx}:${gz}`)%11;}
 }
 return owner;
}
function parse(raw){
 if(raw===undefined)return {v:1,cells:EMPTY,last:0};
 if(typeof raw!=='string')throw Error('invalid streamed page');const page=JSON.parse(raw);
 if(!page||page.v!==1||typeof page.cells!=='string'||page.cells.length!==CELLS||!/^[.0-9a]+$/.test(page.cells)||!integer(page.last)||page.last<0)throw Error('invalid streamed page');
 if(page.stamps!==undefined){if(!page.stamps||typeof page.stamps!=='object'||Array.isArray(page.stamps)||Object.keys(page.stamps).length>CELLS)throw Error('invalid streamed timestamps');for(const [k,v] of Object.entries(page.stamps))if(!/^(0|[1-9][0-9]*)$/.test(k)||Number(k)>=CELLS||page.cells[Number(k)]==='.'||typeof v!=='string'||!/^[0-9a-z]{11}$/.test(v)||!Number.isSafeInteger(parseInt(v,36)))throw Error('invalid streamed timestamp');}
 if(page.last===0&&page.op!==undefined||page.last>0&&(!page.op||!integer(page.op.index)||page.op.index<0||page.op.index>=CELLS||!integer(page.op.from)||page.op.from<0||page.op.from>10||!integer(page.op.to)||page.op.to<0||page.op.to>10))throw Error('invalid streamed operation');
 return page;
}
const ownerOf=c=>c==='.'?undefined:DIGITS.indexOf(c);
const replace=(s,index,c)=>s.slice(0,index)+c+s.slice(index+1);
const stampAt=(p,i)=>p.stamps?.[i]??BLANK_STAMP;
const stampFor=n=>{if(!integer(n)||n<0||n.toString(36).length>STAMP_WIDTH)throw Error('invalid streamed time');return n.toString(36).padStart(STAMP_WIDTH,'0');};
const setStamp=(p,i,n)=>({...p.stamps,[i]:stampFor(n)});
export function createStreamedLand(world){
 const address=(id,d,x,z)=>streamPageAddress(id,d,x,z);
 const read=a=>parse(world.getDynamicProperty(a.key));
 const write=(a,p)=>world.setDynamicProperty(a.key,JSON.stringify(p));
 function get(id,d,x,z){const a=address(id,d,x,z);return ownerOf(read(a).cells[a.index]);}
 // A read-only bounded window: read each distinct page once per request. No
 // cache survives this call, so a later map reflects committed changes.
 function getMany(id,d,coordinates){
  if(!validId(id)||!validDimension(d)||!Array.isArray(coordinates)||coordinates.length>64)throw Error('invalid streamed window');
  const addresses=coordinates.map(q=>address(id,d,q?.x,q?.z)),pages=new Map();
  return addresses.map(a=>{if(!pages.has(a.key))pages.set(a.key,read(a));return ownerOf(pages.get(a.key).cells[a.index]);});
 }
 // Call only after a genuine loaded-chunk check. A failed/ambiguous write can
 // be retried safely: existing control is never overwritten on rediscovery.
 function discover(id,d,seed,x,z){const a=address(id,d,x,z),p=read(a),current=ownerOf(p.cells[a.index]);if(current!==undefined)return {owner:current,created:false};const owner=streamInitialOwner(seed,x,z);write(a,{...p,cells:replace(p.cells,a.index,DIGITS[owner])});return {owner,created:true};}
 // Single-page compare-and-set, with a monotonically increasing globally
 // unique operation id. A write-then-throw can be retried without conquest
 // being applied twice. It does not verify a cross-page attacking neighbor.
 function conquer(id,d,x,z,from,to,opId){
  if(!integer(from)||from<0||from>10||!integer(to)||to<0||to>10||!validId(opId))throw Error('invalid conquest');
  const a=address(id,d,x,z),p=read(a);
  if(opId===p.last){if(p.op.index!==a.index||p.op.from!==from||p.op.to!==to)throw Error('operation id reused');return 'already';}
  if(opId<p.last)throw Error('stale conquest');if(ownerOf(p.cells[a.index])!==from)return 'changed';
  write(a,{...p,cells:replace(p.cells,a.index,DIGITS[to]),last:opId,op:{index:a.index,from,to}});return 'applied';
 }
 // A visit advances at most eight abstract turns and discards excess backlog.
 // The current owner's four known neighbors are read, not created or updated.
 // If isolated, a rare counter-invasion represents a force returning from
 // outside the explored ledger. Each page write commits owner AND timestamp.
 function visit(id,d,seed,x,z,activeTicks,neighbor){
  if(!integer(activeTicks)||activeTicks<0||typeof neighbor!=='function')throw Error('invalid streamed visit');
  const a=address(id,d,x,z),p=read(a),epoch=Math.floor(activeTicks/STREAM_ROUND_TICKS),prior=ownerOf(p.cells[a.index]);
  let owner=prior;if(owner===undefined){owner=streamInitialOwner(seed,x,z);write(a,{...p,cells:replace(p.cells,a.index,DIGITS[owner]),stamps:setStamp(p,a.index,epoch)});return {owner,created:true,turns:0};}
  const stamp=stampAt(p,a.index);if(stamp===BLANK_STAMP){write(a,{...p,stamps:setStamp(p,a.index,epoch)});return {owner,created:false,turns:0};}
  if(!/^[0-9a-z]{11}$/.test(stamp))throw Error('invalid sector timestamp');const last=parseInt(stamp,36);if(!integer(last)||last>epoch)throw Error('streamed time went backwards');
  const turns=Math.min(epoch-last,STREAM_CATCHUP_LIMIT);if(!turns)return {owner,created:false,turns:0};
  const neighbors=[[-1,0],[1,0],[0,-1],[0,1]].map(([dx,dz])=>neighbor(x+dx,z+dz)).filter(v=>integer(v)&&v>=0&&v<11);
  for(let k=epoch-turns+1;k<=epoch;k++){
   const attackers=neighbors.filter(v=>v!==owner),h=hash(`${seed}:${x}:${z}:${k}`);
   if(attackers.length){if(hash(`${seed}:win:${x}:${z}:${k}`)%100<60)owner=attackers[h%attackers.length];}
   else if(h%33===0)owner=(owner+1+hash(`${seed}:return:${x}:${z}:${k}`)%10)%11;
  }
  write(a,{...p,cells:replace(p.cells,a.index,DIGITS[owner]),stamps:setStamp(p,a.index,epoch)});return {owner,created:false,turns};
 }
 return {get,getMany,discover,conquer,visit};
}

// Use only after the owning war is stopped and new discovery/writes are
// blocked. The API returns the complete property-id list in one call; deleting
// is budgeted, but obtaining that list itself cannot be made incremental.
// Recreate this cursor after a restart: enumeration makes retries resumable.
export function createStreamedLandPurge(world,id,allowed){
 if(!validId(id)||typeof allowed!=='function')throw Error('invalid purge');
 let keys,index=0;const prefix=`${PREFIX}${id}_`;
 return {step(budget=16){
  if(!Number.isInteger(budget)||budget<1||budget>64)throw Error('invalid purge budget');
  if(!allowed())return {done:false,removed:0,blocked:true};
  if(!keys)keys=world.getDynamicPropertyIds().filter(k=>typeof k==='string'&&k.startsWith(prefix));
  let removed=0;while(index<keys.length&&removed<budget){if(!allowed())return {done:false,removed,blocked:true};world.setDynamicProperty(keys[index],undefined);index++;removed++;}
  return {done:index===keys.length,removed,blocked:false};
 }};
}
