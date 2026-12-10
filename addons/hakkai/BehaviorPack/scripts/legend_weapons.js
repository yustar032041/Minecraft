// 伝説の銘品（v8.0.0）：8本の伝説武器そのもの。
//
// v7.3.0 では伝説の銘品はふつうの装備に名前を付けただけだった。v8.0.0 では
// 1本ずつ独立した武器になり、専用の立体モデル（まわりを回る気の飾り付き）、
// 専用の連撃・技・必殺の動き（combat_handcrafted_special.js の legend0〜7）、
// そして武器技を使ったときに重ねて出る「伝説技」を持つ。
//
// 伝説技はこのファイルの castLegend() が出す。ダメージはすべて main.js の hit()
// （味方には当たらない・保護中の相手には当たらない、いつもの判定）を通す。
// 見た目は専用パーティクル hakkai:legend_N（弾ける光）と hakkai:legend_N_trail（尾）。
import {combatEffectAllowed} from './combat_resonance.js';

export const LEGEND_NAMES=Object.freeze(['颯','朧月','陽炎','白鏡','鳴神','冥灯','天翔','刻断']);
const kinds=['剣','扇','槍','剣','ハンマー','斧','槍','剣'];
// 武器の属性（a）は界ごとの守護獣の剣と同じ並び
const attrs=[0,10,12,11,4,6,15,7];
export const LEGEND_ARTS=Object.freeze([
 Object.freeze({name:'千風',text:'前方へ風の刃を5本放つ。刃は最初に当たった敵を切り裂く'}),
 Object.freeze({name:'月隠れ',text:'姿を消して近くの敵の背後へ回り込み、まわりを霧で鈍らせる'}),
 Object.freeze({name:'陽炎走り',text:'前へ駆け抜け、通り道の敵を焼き払う'}),
 Object.freeze({name:'鏡氷陣',text:'氷の鏡の輪で周りの敵を凍らせ、自分は氷の守りをまとう'}),
 Object.freeze({name:'神鳴り',text:'まわりの敵4体に雷を落とす'}),
 Object.freeze({name:'鬼火送り',text:'鬼火3つが敵を追いかけて焼き、当たるたびに体力を吸う'}),
 Object.freeze({name:'天翔け',text:'空高く跳び、降り立つと衝撃で周りを吹き飛ばす'}),
 Object.freeze({name:'刻止め',text:'周りの敵の時を止め、一拍おいてまとめて断ち切る'})
]);
export const LEGEND_WEAPONS=Object.freeze(LEGEND_NAMES.map((name,i)=>Object.freeze({
 id:`legend_${i}`,number:String(210+i),name:`伝説の銘品「${name}」`,label:`伝説「${name}」`,stars:'§6★★★★★★',kind:kinds[i],
 a:attrs[i],modifier:attrs[i],damage:28,defense:0,power:42,cost:18,seconds:13,rank:3,
 skill:`${name}・${LEGEND_ARTS[i].name}`,visualId:`legend_${i}`,legend:i
})));
export const legendIndex=g=>Number.isInteger(g?.legend)&&g.legend>=0&&g.legend<8?g.legend:-1;
export const LEGEND_ITEM=i=>`hakkai:legend_${i}`;

const BOSS=/^(?:hakkai:(?:time_warden|eclipse_colossus|fushi_chief|keeper_[0-9]|titan_lord_(?:[0-9]|1[0-9]|2[0-3])|(?:king_)?guardian_[0-7])|minecraft:(?:wither|ender_dragon|warden))$/;
const fx=(d,id,at)=>{try{d.spawnParticle(id,at);}catch{}};
const sound=(p,id,opts)=>{try{p.dimension.playSound(id,p.location,opts);}catch{try{p.playSound(id,opts);}catch{}}};
const flat=v=>{const n=Math.hypot(v.x,v.z);return n>.001?{x:v.x/n,z:v.z/n}:{x:0,z:1};};
const valid=e=>{try{return Boolean(e?.isValid);}catch{return false;}};
// 伝説技の威力：武器技の強さ str をもとに、技ごとの倍率をかける
export function legendArtPower(i,str){
 const k=[.55,.7,.75,.8,.9,.6,.85,1.1][i]??.6;
 return Math.max(4,Math.round((Number.isFinite(str)?str:10)*k));
}

// ctx: {hit(p,e,damage)->bool, enemies(p,radius,cap)->Entity[], system, along(p,dx,dz,strength,vertical)}
export function castLegend(p,g,str,ctx){
 const i=legendIndex(g);if(i<0)return false;
 const {hit,enemies,system}=ctx,d=p.dimension,l={...p.location},v=flat(p.getViewDirection()),power=legendArtPower(i,str);
 const burst=`hakkai:legend_${i}`,trail=`hakkai:legend_${i}_trail`;
 const later=(fn,t)=>{try{system.runTimeout(()=>{try{if(valid(p))fn();}catch{}},t);}catch{}};
 const hitOnce=(seen,e,dmg)=>{if(!valid(e)||seen.has(e.id))return false;seen.add(e.id);const ok=hit(p,e,dmg);if(ok)fx(d,burst,{...e.location,y:e.location.y+1});return ok;};
 switch(i){
  case 0:{ // 千風：扇状に5本の風の刃。1 tick ごとに 1.2 ブロック進む
   const seen=new Set(),foes=enemies(p,12,12);
   for(let k=0;k<5;k++){
    const a=Math.atan2(v.z,v.x)+(k-2)*.22,dx=Math.cos(a),dz=Math.sin(a);let done=false;
    for(let s=1;s<=9;s++)later(()=>{
     if(done)return;const at={x:l.x+dx*s*1.2,y:l.y+1.1,z:l.z+dz*s*1.2};fx(d,trail,at);if(s%3===0)fx(d,'hakkai:wind_burst',at);
     const e=foes.find(f=>valid(f)&&!seen.has(f.id)&&Math.hypot(f.location.x-at.x,f.location.z-at.z)<1.3&&Math.abs(f.location.y+1-at.y)<2);
     if(e){hitOnce(seen,e,power);done=true;}
    },s);
   }
   try{p.addEffect('speed',60,{amplifier:1,showParticles:false});}catch{}
   sound(p,'item.trident.riptide_1',{volume:.7,pitch:1.4});
   return true;
  }
  case 1:{ // 月隠れ：姿を消し、近い敵の背後へ
   try{p.addEffect('invisibility',60,{amplifier:0,showParticles:false});}catch{}
   const target=enemies(p,9,1)[0];
   for(let k=0;k<16;k++){const a=k*Math.PI/8;fx(d,trail,{x:l.x+Math.cos(a)*1.6,y:l.y+.4+(k%4)*.4,z:l.z+Math.sin(a)*1.6});}
   if(target&&valid(target)){
    try{
     const t=target.location,tv=flat(target.getViewDirection()),to={x:t.x-tv.x*1.6,y:t.y,z:t.z-tv.z*1.6};
     const b=d.getBlock({x:Math.floor(to.x),y:Math.floor(to.y),z:Math.floor(to.z)}),b2=d.getBlock({x:Math.floor(to.x),y:Math.floor(to.y)+1,z:Math.floor(to.z)});
     if(b?.isAir&&b2?.isAir){p.teleport(to,{facingLocation:{x:t.x,y:t.y+1,z:t.z},checkForBlocks:true});fx(d,burst,{...to,y:to.y+1});}
    }catch{}
    later(()=>{const seen=new Set();hitOnce(seen,target,power+4);},3);
   }
   later(()=>{for(const e of enemies(p,4.5,8))if(combatEffectAllowed(p,e)&&!BOSS.test(e.typeId??''))try{e.addEffect('slowness',50,{amplifier:2,showParticles:false});fx(d,trail,{...e.location,y:e.location.y+1});}catch{}},4);
   sound(p,'mob.allay.idle',{volume:.6,pitch:.6});
   return true;
  }
  case 2:{ // 陽炎走り：前へ駆け抜け、通り道を焼く
   try{ctx.along?.(p,v.x,v.z,1.15,.08);}catch{}
   const seen=new Set();
   for(let s=0;s<8;s++)later(()=>{
    const at=p.location;fx(d,trail,{x:at.x,y:at.y+.3,z:at.z});fx(d,'minecraft:basic_flame_particle',{x:at.x,y:at.y+.2,z:at.z});
    for(const e of enemies(p,2.6,6)){if(hitOnce(seen,e,power)&&combatEffectAllowed(p,e))try{e.setOnFire(4,true);}catch{}}
   },s);
   sound(p,'mob.blaze.shoot',{volume:.7,pitch:.8});
   return true;
  }
  case 3:{ // 鏡氷陣：氷の輪で凍らせ、自分は吸収の守り
   for(let k=0;k<24;k++){const a=k*Math.PI/12;fx(d,k%2?burst:'hakkai:shot_frost',{x:l.x+Math.cos(a)*5,y:l.y+.6,z:l.z+Math.sin(a)*5});}
   const seen=new Set();
   for(const e of enemies(p,5.5,8)){
    if(hitOnce(seen,e,power)&&combatEffectAllowed(p,e)&&!BOSS.test(e.typeId??''))try{e.addEffect('slowness',40,{amplifier:4,showParticles:false});e.addEffect('mining_fatigue',40,{amplifier:2,showParticles:false});}catch{}
   }
   try{p.addEffect('absorption',200,{amplifier:1,showParticles:false});}catch{}
   sound(p,'random.glass',{volume:.6,pitch:.7});
   return true;
  }
  case 4:{ // 神鳴り：4体に落雷（見た目は光の柱。本物の雷は使わない＝火事にしない）
   const foes=enemies(p,10,4),seen=new Set();
   foes.forEach((e,k)=>later(()=>{
    if(!valid(e))return;const at=e.location;
    for(let y=0;y<10;y++)fx(d,y%3?trail:'hakkai:storm_spark',{x:at.x+(Math.random()-.5)*.4,y:at.y+y*.8,z:at.z+(Math.random()-.5)*.4});
    fx(d,burst,{...at,y:at.y+.5});hitOnce(seen,e,power);
    try{d.playSound('ambient.weather.thunder',at,{volume:.5,pitch:1.3});}catch{}
   },2+k*4));
   if(!foes.length)for(let k=0;k<8;k++)fx(d,trail,{x:l.x,y:l.y+1+k*.6,z:l.z});
   return true;
  }
  case 5:{ // 鬼火送り：3つの鬼火が追尾。当たるたびに体力を吸う
   const foes=enemies(p,10,3);
   foes.forEach((e,k)=>{
    const pos={x:l.x+Math.cos(k*2.1)*1.2,y:l.y+1.6,z:l.z+Math.sin(k*2.1)*1.2};let done=false;
    for(let s=1;s<=20;s++)later(()=>{
     if(done||!valid(e))return;const t=e.location,dx=t.x-pos.x,dy=t.y+1-pos.y,dz=t.z-pos.z,n=Math.hypot(dx,dy,dz);
     const step=Math.min(n,.9);if(n>.01){pos.x+=dx/n*step;pos.y+=dy/n*step;pos.z+=dz/n*step;}
     fx(d,trail,pos);fx(d,'minecraft:soul_particle',pos);
     if(n<1.1){done=true;const seen=new Set();if(hitOnce(seen,e,power)){try{const h=p.getComponent('minecraft:health');if(h)h.setCurrentValue(Math.min(h.effectiveMax,h.currentValue+2));}catch{}}}
    },s);
   });
   sound(p,'mob.vex.charge',{volume:.6,pitch:.7});
   return true;
  }
  case 6:{ // 天翔け：高く跳び、着地の衝撃
   try{p.applyKnockback({x:v.x*.6,z:v.z*.6},1.05);}catch{}
   try{p.addEffect('slow_falling',30,{amplifier:0,showParticles:false});}catch{}
   for(let k=0;k<12;k++)fx(d,trail,{x:l.x+Math.cos(k)*.8,y:l.y+.2,z:l.z+Math.sin(k)*.8});
   let landed=false;
   for(let s=8;s<=40;s+=2)later(()=>{
    if(landed)return;if(!p.isOnGround&&s<40)return;landed=true;
    const at=p.location;for(let k=0;k<20;k++){const a=k*Math.PI/10;fx(d,k%2?burst:'hakkai:wind_burst',{x:at.x+Math.cos(a)*3.5,y:at.y+.3,z:at.z+Math.sin(a)*3.5});}
    const seen=new Set();for(const e of enemies(p,5,8)){if(hitOnce(seen,e,power)&&combatEffectAllowed(p,e)&&!BOSS.test(e.typeId??''))try{const dx=e.location.x-at.x,dz=e.location.z-at.z,n=Math.hypot(dx,dz)||1;e.applyKnockback({x:dx/n*1.2,z:dz/n*1.2},.45);}catch{}}
    try{d.playSound('mob.irongolem.crack',at,{volume:.7,pitch:.8});}catch{}
   },s);
   return true;
  }
  case 7:{ // 刻止め：時を止め、一拍おいて断つ
   const foes=enemies(p,7,8);
   for(let k=0;k<12;k++){const a=k*Math.PI/6;fx(d,burst,{x:l.x+Math.cos(a)*6.5,y:l.y+1,z:l.z+Math.sin(a)*6.5});}
   for(const e of foes)if(combatEffectAllowed(p,e))try{e.addEffect('slowness',50,{amplifier:BOSS.test(e.typeId??'')?1:6,showParticles:false});e.addEffect('weakness',50,{amplifier:1,showParticles:false});}catch{}
   later(()=>{const seen=new Set();for(const e of foes){if(!valid(e))continue;for(let y=0;y<4;y++)fx(d,trail,{...e.location,y:e.location.y+y*.6});hitOnce(seen,e,power);}try{d.playSound('block.bell.hit',p.location,{volume:.8,pitch:.6});}catch{}},28);
   sound(p,'block.bell.hit',{volume:.8,pitch:1.6});
   return true;
  }
 }
 return false;
}
// 当てたとき：武器の気が弾ける（効果は銘の効果＝discovery.js が受け持つ）
export function legendOnHit(p,target,g,landed){
 const i=legendIndex(g);if(i<0||!landed||!valid(target))return;
 try{target.dimension.spawnParticle(`hakkai:legend_${i}_trail`,{...target.location,y:target.location.y+1.1});}catch{}
}
// 持っている間：足元と手元に気の粒（1秒に1回ほど）
export function legendAmbient(p,g,tick){
 const i=legendIndex(g);if(i<0)return;
 try{
  const l=p.location,a=tick*.37;
  p.dimension.spawnParticle(`hakkai:legend_${i}_trail`,{x:l.x+Math.cos(a)*.7,y:l.y+.9+Math.sin(a*1.7)*.3,z:l.z+Math.sin(a)*.7});
 }catch{}
}
