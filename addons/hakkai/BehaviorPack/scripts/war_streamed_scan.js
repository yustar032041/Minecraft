import {streamSectorAt,STREAM_SECTOR_SIZE} from './war_streamed_land.js';

// Budgeted player-proximate observation, NOT enumeration of loaded chunks.
// Sample one near chunk per nearby sector first (most play areas load around
// players); periodically scan individual chunks so unusual holes / ticking
// areas can still be observed. Only actual loaded checks permit discovery.
const RADIUS=8,MAX_COORD=30000000,OFFSETS=[];
for(let z=-RADIUS;z<=RADIUS;z++)for(let x=-RADIUS;x<=RADIUS;x++)OFFSETS.push({x,z});
OFFSETS.sort((a,b)=>Math.max(Math.abs(a.x),Math.abs(a.z))-Math.max(Math.abs(b.x),Math.abs(b.z))||a.z-b.z||a.x-b.x);
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
function nearbyChunks(bell,loc){
 const pcx=Math.floor(loc.x/16),pcz=Math.floor(loc.z/16),low={x:clamp((pcx-RADIUS)*16,-MAX_COORD,MAX_COORD),z:clamp((pcz-RADIUS)*16,-MAX_COORD,MAX_COORD)},high={x:clamp((pcx+RADIUS)*16+15,-MAX_COORD,MAX_COORD),z:clamp((pcz+RADIUS)*16+15,-MAX_COORD,MAX_COORD)};
 const first=streamSectorAt(bell,low),last=streamSectorAt(bell,high),here=streamSectorAt(bell,loc),result=[];
 for(let z=first.z;z<=last.z;z++)for(let x=first.x;x<=last.x;x++){
  if(x===here.x&&z===here.z)continue;
  const sx=bell.x-STREAM_SECTOR_SIZE/2+x*STREAM_SECTOR_SIZE,sz=bell.z-STREAM_SECTOR_SIZE/2+z*STREAM_SECTOR_SIZE;
  const x0=Math.max(pcx-RADIUS,Math.floor(sx/16)),x1=Math.min(pcx+RADIUS,Math.floor((sx+STREAM_SECTOR_SIZE-1)/16));
  const z0=Math.max(pcz-RADIUS,Math.floor(sz/16)),z1=Math.min(pcz+RADIUS,Math.floor((sz+STREAM_SECTOR_SIZE-1)/16));
  if(x0<=x1&&z0<=z1)result.push({x:clamp(pcx,x0,x1),z:clamp(pcz,z0,z1),distance:Math.max(Math.abs(x-here.x),Math.abs(z-here.z)),sx:x,sz:z});
 }
 result.sort((a,b)=>a.distance-b.distance||a.sz-b.sz||a.sx-b.sx);return result;
}
export function createWarLandScanner({world,land,dimensions,report=()=>{}}){
 if(!Array.isArray(dimensions)||dimensions.length!==9||new Set(dimensions).size!==9)throw Error('invalid dimensions');
 let turn=0;const cursors=new Map();
 function scan(atlas,budget=8){
  if(!atlas?.enabled||!Number.isSafeInteger(atlas.id)||atlas.id<1||!Array.isArray(atlas.worlds)||atlas.worlds.length!==9)return 0;
  if(!Number.isInteger(budget)||budget<0||budget>64)throw Error('invalid scan budget');
  const players=world.getAllPlayers().filter(p=>{try{return p.isValid&&dimensions.includes(p.dimension.id)&&[p.location.x,p.location.y,p.location.z].every(Number.isFinite)&&Math.abs(p.location.x)<=MAX_COORD&&Math.abs(p.location.z)<=MAX_COORD;}catch{return false;}}).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const ids=new Set(players.map(p=>String(p.id)));for(const key of cursors.keys())if(!ids.has(key))cursors.delete(key);
  if(!players.length)return 0;let checked=0;turn%=players.length;
  for(let n=0;n<budget;n++){
   const p=players[(turn+n)%players.length],key=String(p.id),state=cursors.get(key)??{cursor:0,fast:0,samples:0,last:''};cursors.set(key,state);
   try{const d=p.dimension,index=dimensions.indexOf(d.id),m=atlas.worlds[index];if(!m||m.dimension!==d.id)continue;
    const playerSector=streamSectorAt(m.bell,p.location),marker=`${atlas.id}:${index}:${playerSector.x}:${playerSector.z}`,priority=marker!==state.last;
    let cx=Math.floor(p.location.x/16),cz=Math.floor(p.location.z/16);
    if(!priority){const sample=state.samples++;if(sample%2){const fast=nearbyChunks(m.bell,p.location);if(Math.floor(sample/2)%2===0&&fast.length){const candidate=fast[state.fast%fast.length];state.fast++;cx=candidate.x;cz=candidate.z;}else{const offset=OFFSETS[state.cursor];state.cursor=(state.cursor+1)%OFFSETS.length;cx+=offset.x;cz+=offset.z;}}}
    cx*=16;cz*=16;const at={x:priority?Math.floor(p.location.x):clamp(cx+8,-MAX_COORD,MAX_COORD),y:Math.floor(p.location.y),z:priority?Math.floor(p.location.z):clamp(cz+8,-MAX_COORD,MAX_COORD)};checked++;
    if(!d.isChunkLoaded(at)){if(priority){state.last=marker;state.fast=0;state.samples=0;}continue;}
    // A bell need not align with chunks; one loaded chunk can intersect four sectors.
    const sectors=new Map();for(const x of [cx,cx+15])for(const z of [cz,cz+15]){if(Math.abs(x)>MAX_COORD||Math.abs(z)>MAX_COORD)continue;const s=streamSectorAt(m.bell,{x,z});sectors.set(`${s.x}:${s.z}`,s);}
    for(const s of sectors.values())land.discover(atlas.id,index,m.seed,s.x,s.z);if(priority){state.last=marker;state.fast=0;state.samples=0;}
   }catch(e){report('戦域の読み込み確認',e);}
  }
  turn=(turn+budget)%players.length;return checked;
 }
 return {scan};
}
