// Powered horizontal item belt. This does not store or create items, carry
// entities, or load chunks; dropped items retain their existing entity data.
const DIRECTIONS=Object.freeze([[1,0,0],[0,0,1],[-1,0,0],[0,0,-1]]);
export const BELT_LABELS=Object.freeze(['東（X+）','南（Z+）','西（X-）','北（Z-）']);
export function conveyorDirection(block){
 try{if(block?.typeId!=='hakkai:conveyor')return undefined;const n=block.permutation.getState('hakkai:direction');return Number.isInteger(n)&&n>=0&&n<4?n:undefined;}catch{return undefined;}
}
export function turnConveyor(block){
 try{const n=conveyorDirection(block);if(n===undefined)return undefined;const next=(n+1)%4;block.setPermutation(block.permutation.withState('hakkai:direction',next));return conveyorDirection(block)===next?next:undefined;}catch{return undefined;}
}
export function conveyorStep(block,{kineticNetwork,report=()=>{}}){
 try{
  const direction=conveyorDirection(block);if(direction===undefined)return 0;
  const d=block.dimension,p={x:block.x,y:block.y,z:block.z};
  const live=()=>{if(!d.isChunkLoaded(p))return false;return conveyorDirection(d.getBlock(p))===direction;};
  if(!live())return 0;
  const network=kineticNetwork(d,p);
  if(network?.status!=='running'||!Number.isFinite(network.rpm)||Math.abs(network.rpm)<4||Math.abs(network.rpm)>128)return 0;
  const sign=Math.sign(network.rpm),v=DIRECTIONS[direction].map(n=>n*sign);
  // Limit impulse and target velocity independently so high RPM doesn't fling
  // dropped items far away. Actual physics varies across engine versions.
  const target=Math.min(.55,.12+.28*Math.abs(network.rpm)/16),push=Math.min(.20,.05+.08*Math.abs(network.rpm)/16);
  const entities=d.getEntities({type:'minecraft:item',location:{x:p.x+.5,y:p.y+1.04,z:p.z+.5},maxDistance:.75,closest:5});let moved=0;
  for(const e of entities){
   if(!e?.isValid||e.typeId!=='minecraft:item')continue;
   const l=e.location,vel=e.getVelocity();
   if(!l||!vel||![l.x,l.y,l.z,vel.x,vel.z].every(Number.isFinite)||l.x<p.x||l.x>=p.x+1||l.z<p.z||l.z>=p.z+1||l.y<p.y+.9||l.y>p.y+1.8)continue;
   const forward=vel.x*v[0]+vel.z*v[2];if(forward>=target)continue;
   // Recheck network and this belt after entity callbacks before acting.
   const check=kineticNetwork(d,p);if(!live()||check?.status!=='running'||check.rpm!==network.rpm)break;
   const impulse=Math.min(push,target-forward);e.applyImpulse({x:v[0]*impulse,y:.018,z:v[2]*impulse});moved++;
  }
  return moved;
 }catch(err){report('動力ベルト',err);return 0;}
}
