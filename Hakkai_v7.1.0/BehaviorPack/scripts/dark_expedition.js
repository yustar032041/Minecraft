// Shared, persistent expedition objectives for each chosen entrance. This is a
// logical progression, not an unbreakable physical wall. Two branches may be
// completed in either order. Each cycle advances diagonally through the cavern.
export const DARK_ROUTE_LIMIT=29998000;
const coord=n=>Number.isSafeInteger(n)&&Math.abs(n)<=DARK_ROUTE_LIMIT&&n%64===0;
const bit=n=>n===0||n===1?1<<n:0;
const PUZZLES=Object.freeze([
 [
  {clue:'刻板の数字：1 → 2 → 4 → 8 → ？',answers:['12','16','10'],correct:1},
  {clue:'刻板の数字：2 → 4 → 6 → 8 → ？',answers:['12','10','9'],correct:1},
  {clue:'刻板の数字：20 → 17 → 14 → 11 → ？',answers:['9','8','7'],correct:1},
  {clue:'刻板の数字：3 → 6 → 12 → 24 → ？',answers:['48','36','42'],correct:0},
  {clue:'刻板の数字：1 → 3 → 6 → 10 → ？',answers:['14','16','15'],correct:2},
  {clue:'刻板の数字：25 → 20 → 15 → 10 → ？',answers:['0','5','6'],correct:1},
  {clue:'刻板の数字：4 → 7 → 10 → 13 → ？',answers:['16','15','17'],correct:0},
  {clue:'刻板の数字：2 → 5 → 9 → 14 → ？',answers:['18','21','20'],correct:2},
  {clue:'刻板の数字：30 → 24 → 18 → 12 → ？',answers:['4','6','8'],correct:1}
 ],
 [
  {clue:'石庭の紋章：○ → ● → ○ → ● → ？',answers:['●','○','◆'],correct:1},
  {clue:'石庭の紋章：◆ → ◆ → ○ → ◆ → ◆ → ？',answers:['◆','○','●'],correct:1},
  {clue:'石庭の紋章：△ → ○ → □ → △ → ○ → ？',answers:['△','□','○'],correct:1},
  {clue:'石庭の紋章：◆ → ○ → ○ → ◆ → ○ → ○ → ？',answers:['◆','○','□'],correct:0},
  {clue:'石庭の紋章：▲ → △ → △ → ▲ → △ → ？',answers:['▲','○','△'],correct:2},
  {clue:'石庭の紋章：□ → △ → ○ → □ → △ → ？',answers:['△','○','□'],correct:1},
  {clue:'石庭の紋章：● → ◆ → ● → ◆ → ？',answers:['●','◆','○'],correct:0},
  {clue:'石庭の紋章：○ → △ → △ → ○ → △ → ？',answers:['○','□','△'],correct:2},
  {clue:'石庭の紋章：□ → ◆ → ○ → □ → ◆ → ？',answers:['□','○','◆'],correct:1}
 ],
 [
  {clue:'紫晶の数字：3 → 6 → 9 → ？',answers:['12','10','15'],correct:0},
  {clue:'紫晶の数字：5 → 10 → 15 → ？',answers:['20','18','25'],correct:0},
  {clue:'紫晶の数字：1 → 4 → 9 → ？',answers:['16','12','18'],correct:0},
  {clue:'紫晶の数字：2 → 4 → 8 → ？',answers:['12','16','14'],correct:1},
  {clue:'紫晶の数字：1 → 2 → 3 → 5 → ？',answers:['6','7','8'],correct:2},
  {clue:'紫晶の数字：4 → 9 → 16 → ？',answers:['25','20','24'],correct:0},
  {clue:'紫晶の数字：6 → 12 → 18 → ？',answers:['30','24','22'],correct:1},
  {clue:'紫晶の数字：2 → 3 → 5 → 8 → ？',answers:['11','12','13'],correct:2},
  {clue:'紫晶の数字：8 → 16 → 24 → ？',answers:['32','30','36'],correct:0}
 ]
]);
export function routePuzzle(type,stage){
 if(!Number.isInteger(type)||type<0||type>=PUZZLES.length||!Number.isSafeInteger(stage)||stage<0)throw Error('invalid expedition puzzle');
 const variants=PUZZLES[type];return variants[stage%variants.length];
}
export function routeKey(origin){
 if(!Array.isArray(origin)||origin.length!==2||!origin.every(coord))throw Error('invalid expedition origin');
 return `hakkai:dark_route_${origin[0]}_${origin[1]}_v1`;
}
export function routeTargets(origin,stage){
 routeKey(origin);if(!Number.isSafeInteger(stage)||stage<0)throw Error('invalid expedition stage');
 const x=origin[0]+stage*64,z=origin[1]+stage*64;
 if(!coord(x)||!coord(z)||!coord(x+64)||!coord(z+64))return undefined;
 const candidates=groups=>groups.map(group=>group.map(([dx,dz])=>({x:x+dx*64,z:z+dz*64})).filter(p=>coord(p.x)&&coord(p.z)));
 return {hub:{x,z},branches:[{x:x+64,z},{x,z:z+64}],final:{x:x+64,z:z+64},alternatives:candidates([[[2,0],[1,-1]],[[0,2],[-1,1]],[[2,1],[1,2]]])};
}
export function readDarkRoute(world,origin){
 const key=routeKey(origin),raw=world.getDynamicProperty(key);if(raw===undefined)return {key,raw,value:{v:1,stage:0,scans:0,wins:0}};
 if(typeof raw!=='string'||raw.length>256)throw Error('invalid expedition record');
 const v=JSON.parse(raw);
 if(!v||v.v!==1||!Number.isSafeInteger(v.stage)||v.stage<0||!Number.isInteger(v.scans)||v.scans<0||v.scans>3||!Number.isInteger(v.wins)||v.wins<0||v.wins>3||(v.wins&~v.scans)!==0)throw Error('invalid expedition record');
 // The last completed stage may end at the coordinate limit; in that case
 // routeTargets returns undefined and no further cycle is offered.
 return {key,raw,value:v};
}
export function routeScanIndex(origin,stage,x,z){
 const targets=routeTargets(origin,stage);if(!targets)return -1;
 return targets.branches.findIndex((p,i)=>[p,...targets.alternatives[i]].some(q=>q.x+18===x&&q.z+18===z));
}
export function routeBattleRole(origin,stage,x,z){
 const targets=routeTargets(origin,stage);if(!targets)return -1;
 const index=targets.branches.findIndex((p,i)=>[p,...targets.alternatives[i]].some(q=>q.x===x&&q.z===z));if(index>=0)return index;
 return [targets.final,...targets.alternatives[2]].some(q=>q.x===x&&q.z===z)?2:-1;
}
export function canRouteBattle(value,role){
 if(role===2)return value.scans===3&&value.wins===3;
 const b=bit(role);return Boolean(b&&(value.scans&b)&&!(value.wins&b));
}
export function completedRouteStage(origin,x,z){
 if(!coord(x)||!coord(z))return -1;routeKey(origin);
 const dx=(x-origin[0])/64,dz=(z-origin[1])/64;
 // A completed convergence may have been fought at its primary marker or
 // either of two detours. These shapes map unambiguously to the same stage.
 return Number.isSafeInteger(dx)&&Number.isSafeInteger(dz)&&dx>=1&&dz>=1&&Math.abs(dx-dz)<=1?Math.min(dx,dz)-1:-1;
}
// The caller rechecks the player, target block and session just before commit.
// A record write is followed by a read-back; concurrent changes are not reset.
export function updateDarkRoute(world,origin,expectedRaw,update,guard=()=>true){
 const current=readDarkRoute(world,origin);if(current.raw!==expectedRaw||!guard())return false;
 const next=update({...current.value});if(!next||!guard()||world.getDynamicProperty(current.key)!==expectedRaw)return false;
 const encoded=JSON.stringify(next);
 let failed;try{world.setDynamicProperty(current.key,encoded);}catch(err){failed=err;}
 // Writes may throw after applying. Never restore over another writer; if our
 // exact write is present but its interaction became stale, try to undo it.
 if(world.getDynamicProperty(current.key)!==encoded){if(failed)throw failed;return false;}
 if(!guard()){
  if(world.getDynamicProperty(current.key)===encoded)world.setDynamicProperty(current.key,expectedRaw);
  return false;
 }
 return true;
}
