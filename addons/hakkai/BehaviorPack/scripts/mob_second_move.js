// 一般MOBの二の手（設計書 §7「一般MOBは最低2技と予備動作が必須」）。
// Every hostile wildlife creature keeps its individual ranged/body technique
// and gains this close-range follow-up, chosen by its talent. It always has
// a visible 0.7 s windup (body animation + warning particles + sound) and is
// resolved only against a player still inside the shown arc/ring, with a
// clear line, who is not evading and did not parry.
export const SECOND_WINDUP=14,SECOND_REACH=3.2,SECOND_COOLDOWN=90;
export const SECOND_MOVES=Object.freeze({
 thorns:{name:'棘払い',shape:'arc',effect:'slowness',push:.5},
 leap:{name:'後ろ蹴り',shape:'arc',push:1.1},
 armor:{name:'盾打ち',shape:'arc',effect:'weakness',push:.9},
 frost:{name:'氷爪薙ぎ',shape:'arc',effect:'slowness',push:.4},
 charge:{name:'肩当て',shape:'thrust',reach:3.8,push:1.2},
 web:{name:'糸払い',shape:'ring',reach:2.6,effect:'slowness',push:.3},
 gust:{name:'風尾払い',shape:'ring',reach:3,push:1.3},
 time:{name:'刻打ち',shape:'arc',effect:'slowness',push:.4},
 spore:{name:'胞子噛み',shape:'arc',effect:'poison',push:.3},
 shock:{name:'放電掌',shape:'ring',reach:2.6,effect:'weakness',push:.6},
 leech:{name:'吸い噛み',shape:'arc',heal:2,push:.3},
 mark:{name:'印爪',shape:'arc',effect:'weakness',push:.4},
 burst:{name:'踏み付け',shape:'ring',reach:2.8,push:1},
 ward:{name:'守り打ち',shape:'arc',self:'resistance',push:.7}
});
export function secondMove(profile){return profile?.temper==='hostile'?SECOND_MOVES[profile.talent]:undefined;}
export function secondDamage(profile){return 4+(profile?.variant??0)*1.5;}
// Same test for the warning outline and the hit: arc = 100° cone, thrust =
// narrow 30° lane, ring = all around.
export function insideSecond(move,origin,facing,point){
 const dx=point.x-origin.x,dz=point.z-origin.z,r=Math.hypot(dx,dz),reach=move.reach??SECOND_REACH;
 if(!Number.isFinite(r)||r>reach||Math.abs(point.y-origin.y)>2.2)return false;
 if(move.shape==='ring'||r<.4)return true;
 const c=(dx*facing.x+dz*facing.z)/r;
 return c>=(move.shape==='thrust'?Math.cos(Math.PI/12):Math.cos(Math.PI*50/180));
}
export function secondOutline(move,origin,facing){
 const reach=move.reach??SECOND_REACH,points=[];
 if(move.shape==='ring'){for(let i=0;i<14;i++){const a=i*Math.PI/7;points.push({x:origin.x+Math.cos(a)*reach,y:origin.y+.15,z:origin.z+Math.sin(a)*reach});}return points;}
 const spread=move.shape==='thrust'?Math.PI/12:Math.PI*50/180,base=Math.atan2(facing.z,facing.x);
 for(let i=0;i<=8;i++){const a=base-spread+2*spread*i/8;points.push({x:origin.x+Math.cos(a)*reach,y:origin.y+.15,z:origin.z+Math.sin(a)*reach});}
 for(const a of [base-spread,base+spread])for(let k=1;k<3;k++)points.push({x:origin.x+Math.cos(a)*reach*k/3,y:origin.y+.15,z:origin.z+Math.sin(a)*reach*k/3});
 return points;
}
