// Block-grid route finding for villagers moved by script (rebuilders and war
// newcomers). Villager AI has no script navigation target, so the script
// plans a walkable route and pushes the villager from waypoint to waypoint.
//
// A node is a feet cell {x,y,z}: the block below stands, the feet and head
// cells are passable. Moves: four directions, one block up (with head room
// over the start) or down by up to three blocks. The search is incremental
// (step(budget)) so a long route is spread over several ticks.

const AIR=new Set(['minecraft:air','minecraft:cave_air','minecraft:void_air','minecraft:light_block']);
// Thin or open blocks a villager walks through. Wooden doors open for
// villagers; iron doors and fence gates do not.
const THIN=/(short_grass|tall_grass|^minecraft:grass$|fern|flower|tulip|dandelion|poppy|orchid|allium|bluet|daisy|cornflower|lily_of_the_valley|wither_rose|torch|carpet|snow_layer|sapling|rail|button|lever|pressure_plate|_sign|banner|vine|wheat|carrots|potatoes|beetroot|deadbush|seagrass|redstone_wire|tripwire|moss_carpet|pink_petals|leaf_litter|mushroom$)/;
const DANGER=/(lava|fire|magma|cactus|sweet_berry|campfire|powder_snow|wither_rose|pointed_dripstone)/;
const LIQUID=/(water|lava|bubble_column)/;
// Collision taller than one block or too thin to stand on safely.
const NO_FLOOR=/(fence|_wall$|cobblestone_wall|border_block|_door$|trapdoor|scaffolding|ladder|chain$|end_rod|lantern|pane$|iron_bars|_bed$|^minecraft:bed$)/;

export function passable(id){
 if(id===undefined)return false;
 if(AIR.has(id))return true;
 if(DANGER.test(id)||LIQUID.test(id))return false;
 if(/_door$/.test(id))return !/iron_door/.test(id);
 return THIN.test(id);
}
export function standable(id){
 if(id===undefined||AIR.has(id)||passable(id))return false;
 return !DANGER.test(id)&&!LIQUID.test(id)&&!NO_FLOOR.test(id);
}
const k=(x,y,z)=>`${x},${y},${z}`;
const DIRS=[[1,0],[-1,0],[0,1],[0,-1]];

// typeAt(x,y,z): block type id, or undefined when unloaded/unreadable.
// goal(node): true when the node is an acceptable destination.
// options: {maxNodes, radius (from start, horizontal), heuristic target {x,y,z}}.
export function createPathSearch(typeAt,start,goal,{maxNodes=900,radius=40,toward}={}){
 const cache=new Map();
 const type=(x,y,z)=>{const key=k(x,y,z);if(cache.has(key))return cache.get(key);let id;try{id=typeAt(x,y,z);}catch{id=undefined;}cache.set(key,id);return id;};
 const node=(x,y,z)=>passable(type(x,y,z))&&passable(type(x,y+1,z))&&standable(type(x,y-1,z));
 const s={x:Math.floor(start.x),y:Math.floor(start.y),z:Math.floor(start.z)};
 // A villager may stand on a slab, path block or farmland: settle the start
 // onto the nearest valid node in its column.
 for(const dy of [0,1,-1]){if(node(s.x,s.y+dy,s.z)){s.y+=dy;break;}}
 const h=n=>toward?Math.abs(n.x-toward.x)+Math.abs(n.z-toward.z)+Math.abs(n.y-toward.y):0;
 const open=[{...s,g:0,f:h(s)}],came=new Map([[k(s.x,s.y,s.z),null]]),cost=new Map([[k(s.x,s.y,s.z),0]]);
 let expanded=0,state='searching',path;
 function finish(n){const out=[];let key=k(n.x,n.y,n.z),cur=n;while(cur){out.push({x:cur.x,y:cur.y,z:cur.z});const prev=came.get(key);if(!prev)break;cur=prev;key=k(cur.x,cur.y,cur.z);}path=out.reverse();state='found';}
 function neighbours(n){
  const out=[];
  for(const [dx,dz] of DIRS){
   const x=n.x+dx,z=n.z+dz;
   if(Math.abs(x-s.x)>radius||Math.abs(z-s.z)>radius)continue;
   if(node(x,n.y,z)){out.push({x,y:n.y,z,c:1});continue;}
   // Step up: head room above the current node.
   if(node(x,n.y+1,z)&&passable(type(n.x,n.y+2,n.z))){out.push({x,y:n.y+1,z,c:2});continue;}
   // Drop: the column in front must be open down to the landing node.
   if(!passable(type(x,n.y,z))||!passable(type(x,n.y+1,z)))continue;
   for(let dy=1;dy<=3;dy++){const y=n.y-dy;if(node(x,y,z)){out.push({x,y,z,c:1+dy*.5});break;}if(!passable(type(x,y,z)))break;}
  }
  return out;
 }
 function step(budget=150){
  if(state!=='searching')return state;
  for(let i=0;i<budget;i++){
   if(!open.length){state='none';return state;}
   let bi=0;for(let j=1;j<open.length;j++)if(open[j].f<open[bi].f)bi=j;
   const n=open[bi];open[bi]=open[open.length-1];open.pop();
   if(goal(n)){finish(n);return state;}
   if(++expanded>maxNodes){state='none';return state;}
   for(const m of neighbours(n)){
    const key=k(m.x,m.y,m.z),g=n.g+m.c;
    if(cost.has(key)&&cost.get(key)<=g)continue;
    cost.set(key,g);came.set(key,n);open.push({x:m.x,y:m.y,z:m.z,g,f:g+h(m)});
   }
  }
  return state;
 }
 return {step,get state(){return state;},get path(){return path;},get expanded(){return expanded;},start:s};
}

// Run a search to completion (tests and short routes).
export function findPath(typeAt,start,goal,options={}){const s=createPathSearch(typeAt,start,goal,options);while(s.step(500)==='searching');return s.path;}

// Follow a route: returns the push direction {dx,dz,up} toward the next
// waypoint, advancing past reached ones; undefined at the end.
export function routeStep(route,at){
 if(!route?.path?.length)return undefined;
 while(route.i<route.path.length){
  const w=route.path[route.i],dx=w.x+.5-at.x,dz=w.z+.5-at.z;
  if(Math.hypot(dx,dz)<.45&&Math.abs(at.y-w.y)<1.2){route.i++;continue;}
  // Skip a waypoint already passed: the following one is closer.
  const next=route.path[route.i+1];
  if(next&&next.y===w.y&&Math.hypot(next.x+.5-at.x,next.z+.5-at.z)<Math.hypot(next.x-w.x,next.z-w.z)&&Math.abs(at.y-w.y)<.6){route.i++;continue;}
  return {dx,dz,up:w.y>at.y+.5};
 }
 return undefined;
}
