// Walking through the great gates (八界の大門) and the realms they unlock.
//
// Each realm's gates (realm_monuments.js: the main gate near the centre and
// the same gate repeated over the endless realm) lead to the next realm; the gate of
// 時の終着駅 leads back to 風見台. Passing a gate once records it for that
// player, and the next realm then opens in the return stone and the travel
// map. The first realm (始まりの草原) is always open.
import {gateCrossed,gateLocal,gateNext,REALM_NAMES,GATE_HALF,GATE_OPEN} from './realm_monuments.js';
export const GATE_KEY='hakkai:realm_gates_v1', SIGHT=160, PASS_COOLDOWN=100;
// v7.2.5: standing in the opening (on the glowing floor) for DWELL ticks also
// passes the gate, so a player does not have to cross the exact centre line.
export const DWELL=12, HINT_RANGE=16;
// Inside the opening between the pillars, on or just above the gate floor.
export function inOpening(g,l){
 if(!g||!l)return false;const {u,v}=gateLocal(g,l.x-.5,l.z-.5);
 return Math.abs(u)<=GATE_HALF+.3&&Math.abs(v)<=2.5&&l.y>=g.G-.5&&l.y<=g.G+GATE_OPEN;
}
export function readGates(raw){
 try{const v=JSON.parse(typeof raw==='string'?raw:'{}');return {p:Number.isInteger(v?.p)&&v.p>=0&&v.p<256?v.p:0,f:Number.isInteger(v?.f)&&v.f>=0&&v.f<256?v.f:0};}catch{return {p:0,f:0};}
}
export const gatePassed=(rec,r)=>Boolean(rec.p&(1<<r));
// Realm index d (0-7) is open when it is the first realm or the gate of the
// realm before it has been passed.
export const realmOpen=(rec,d)=>d===0||(Number.isInteger(d)&&d>0&&d<8&&gatePassed(rec,d-1));
export const passedCount=rec=>[0,1,2,3,4,5,6,7].filter(r=>gatePassed(rec,r)).length;
const DIRS=['東','南東','南','南西','西','北西','北','北東'];
export const direction=(from,to)=>DIRS[((Math.round(Math.atan2(to.z-from.z,to.x-from.x)/(Math.PI/4))%8)+8)%8];
export const nextName=r=>{const n=gateNext(r);return n<0?'風見台':REALM_NAMES[n];};
// First passage rewards; the last gate completes the round of the realms.
export const GATE_REWARD=Object.freeze([['minecraft:experience_bottle',8],['hakkai:chronicle_fragment',2]]);
export const ROUND_REWARD=Object.freeze([['minecraft:diamond',3],['minecraft:experience_bottle',16]]);

// ctx: gateOf(r,x,z) -> the gate nearest to (x,z), travel(p,next) -> Promise (next = realm index
// or -1 for the hub), give(p,products) -> 'ok'|..., notice(p,msg), report.
export function createRealmGates({gateOf,travel,give=()=> 'error',notice=()=>{},report=()=>{},bar=(p,m)=>{try{p.onScreenDisplay.setActionBar(m);}catch{}},sound=(p,id)=>{try{p.playSound(id,{volume:.8});}catch{}}}){
 const last=new Map(),cool=new Map(),dwell=new Map(),hinted=new Map(),rideWarned=new Map();
 const realmOf=id=>{const m=/^hakkai:realm_([0-7])$/.exec(id??'');return m?Number(m[1]):-1;};
 const read=p=>{try{return readGates(p.getDynamicProperty(GATE_KEY));}catch{return {p:0,f:0};}};
 const write=(p,rec)=>p.setDynamicProperty(GATE_KEY,JSON.stringify(rec));
 function pass(p,r,g,t){
  cool.set(p.id,t+PASS_COOLDOWN);last.delete(p.id);dwell.delete(p.id);sound(p,'mob.endermen.portal');
  const rec=read(p),first=!gatePassed(rec,r),next=gateNext(r);
  write(p,{p:rec.p|(1<<r),f:rec.f|(1<<r)});
  if(first){
   const round=r===7;
   notice(p,round?'§d★ 刻還りの大門をくぐり、八界を一巡しました。すべての界が帰還石と旅の地図から選べます':`§d★ ${g.name}をくぐった！「${nextName(r)}」が帰還石と旅の地図から選べるようになりました`);
   try{const res=give(p,round?[...GATE_REWARD,...ROUND_REWARD]:GATE_REWARD);if(res!=='ok')notice(p,'§e大門の記念品は持ち物がいっぱいで受け取れませんでした');}catch(err){report('大門の記念品',err);}
  }else notice(p,`§b${g.name}をくぐり、「${nextName(r)}」へ`);
  try{p.addEffect('slow_falling',100,{amplifier:0,showParticles:false});p.addEffect('resistance',100,{amplifier:4,showParticles:false});}catch{}
  return Promise.resolve().then(()=>travel(p,next)).catch(err=>report('大門の移動',err));
 }
 function playerTick(p,t){
  try{
   const r=realmOf(p.dimension?.id);if(r<0){last.delete(p.id);return undefined;}
   const l=p.location,g=gateOf(r,l.x,l.z);if(!g)return undefined;
   const d=Math.hypot(l.x-g.x,l.z-g.z);
   if(d<=SIGHT){
    const rec=read(p);
    if(!(rec.f&(1<<r))){write(p,{p:rec.p,f:rec.f|(1<<r)});notice(p,`§6大門「${g.name}」を見つけた。光の柱の下をくぐると「${nextName(r)}」へ渡れます`);}
   }
   if(d<=48&&t%8===0)try{
    for(let i=0;i<4;i++){const u=(Math.random()*2-1)*GATE_HALF,y=g.G+1+Math.random()*(GATE_OPEN-2);p.dimension.spawnParticle(i%2?'minecraft:endrod':'minecraft:basic_portal_particle',g.axis==='x'?{x:g.x+.5,y,z:g.z+.5+u}:{x:g.x+.5+u,y,z:g.z+.5});}
   }catch{}
   const prev=last.get(p.id),cur={x:l.x,y:l.y,z:l.z,r,t};last.set(p.id,cur);
   if(t<(cool.get(p.id)??0)||d>40){dwell.delete(p.id);return undefined;}
   const inside=inOpening(g,l),crossed=prev&&prev.r===r&&t-prev.t<=20&&gateCrossed(g,prev,cur);
   if(inside||crossed){
    let riding=false;try{riding=Boolean(p.getComponent('minecraft:riding')?.entityRidingOn);}catch{}
    if(riding){if(t>=(rideWarned.get(p.id)??0)){rideWarned.set(p.id,t+200);notice(p,'§e大門は乗り物ごとは渡れません。降りて歩いてくぐってください');}dwell.delete(p.id);return undefined;}
   }
   if(crossed){pass(p,r,g,t);return 'passed';}
   if(inside){
    const since=dwell.get(p.id)??t;dwell.set(p.id,since);
    const left=DWELL-(t-since);
    if(left<=0){pass(p,r,g,t);return 'passed';}
    bar(p,`§b大門の光の中… §f「${nextName(r)}」へ渡ります`);
    try{for(let i=0;i<6;i++)p.dimension.spawnParticle('minecraft:basic_portal_particle',{x:l.x+(Math.random()-.5)*1.4,y:l.y+Math.random()*2,z:l.z+(Math.random()-.5)*1.4});}catch{}
    return 'entering';
   }
   dwell.delete(p.id);
   if(d<=HINT_RANGE&&t>=(hinted.get(p.id)??0)){hinted.set(p.id,t+400);notice(p,`§b大門の下の光る床に入ると「${nextName(r)}」へ渡れます`);}
  }catch(err){report('八界の大門',err);}
  return undefined;
 }
 function clear(id){last.delete(id);cool.delete(id);dwell.delete(id);hinted.delete(id);rideWarned.delete(id);}
 return {playerTick,clear,record:read,pass};
}
