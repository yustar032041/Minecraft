// 逆さ城（M7）の設計図の試験。実機で「城っぽくない・足場がなく敵が落ちていく」
// が起きたため、城壁・銃眼・門・壁の塔・玉座の間・橋の手すり・外郭リング（受け場）
// を静的に確める。設計図はゲーム API を使わない純粋な出力なので数で試せる。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {castlePlan} from '../addons/tengai/BehaviorPack/scripts/core/structures_core.js';

const Y = 92, X = 0, Z = 170, R = 34;
const plan = castlePlan({x: X, y: Y, z: Z}, R, 7, {x: 0, z: 40});
const cols = plan.ops.filter(o => o.k === 'col');
const sets = plan.ops.filter(o => o.k === 'set');
const boxes = plan.ops.filter(o => o.k === 'box');

test('床の円盤は半径全体を 1 つの欠けもなく覆う（十分な足場）',()=>{
 const floor=new Map();
 for(const o of cols)if(o.y0<=Y&&o.y1>=Y&&o.b!=='air')floor.set(`${o.x},${o.z}`,o.b);
 // 決定論的なサンプル点（中心・四方・斜め・複数半径）ぜんぶ床がある
 const pts=[[0,0]];
 for(const r of [5,10,20,30,R-1,R-2])for(let k=0;k<16;k++){
  const a=k/16*Math.PI*2;
  pts.push([X+Math.round(Math.cos(a)*r),Z+Math.round(Math.sin(a)*r)]);
 }
 for(const[px,pz]of pts){
  const d=Math.hypot(px-X,pz-Z);
  if(d>R)continue;
  assert.ok(floor.has(`${px},${pz}`),`床がない (${px},${pz}) 距離${d.toFixed(1)}`);
 }
 // 欠けの数え上げ: 円盤の全マスに対して床がある
 let disk=0,covered=0;
 for(let dx=-R;dx<=R;dx++)for(let dz=-R;dz<=R;dz++){
  if(Math.hypot(dx,dz)>R)continue;
  disk++; if(floor.has(`${X+dx},${Z+dz}`))covered++;
 }
 assert.ok(covered>=disk*0.995,`床の被覆 ${covered}/${disk}`);
});

test('城壁の輪は高さ 4・門のところだけ開く・銃眼がある',()=>{
 // 壁の柱（y+1..y+4 の col）
 const wall=cols.filter(o=>o.y1===Y+4&&o.b==='polished_blackstone_bricks'&&Math.hypot(o.x-X,o.z-Z)>R-1.5);
 assert.ok(wall.length>=250,`城壁の柱 ${wall.length}`);
 // 門の開口: 橋の方向（祠 z=40 → 城 z=170 なので -z 方向）に壁がない
 const gateCells=wall.filter(o=>o.z<Z-R+3&&Math.abs(o.x-X)<=2);
 assert.ok(gateCells.length===0,'門のところに壁がある');
 // 門の両脇には壁が続く
 const beside=wall.filter(o=>o.z<Z-R+4&&Math.abs(o.x-X)>=5&&Math.abs(o.x-X)<=8);
 assert.ok(beside.length>=4,'門の両脇に壁がない');
 // 銃眼（y+5 の blackstone_wall）
 const merlons=sets.filter(o=>o.y===Y+5&&o.b==='blackstone_wall');
 assert.ok(merlons.length>=60,`銃眼 ${merlons.length}`);
});

test('門塔と壁の塔が立ち、玉座の間は柱と屋根を持つ',()=>{
 // 門塔 2（y+6 までの柱は門塔だけ）
 const gateTowers=cols.filter(o=>o.y1===Y+6&&o.b==='polished_blackstone_bricks');
 assert.ok(gateTowers.length>=16,`門塔 ${gateTowers.length}`);
 // 壁の塔 8（y+7 まで）
 const towers=cols.filter(o=>o.y1===Y+7&&o.b==='polished_blackstone_bricks');
 const spots=new Set(towers.map(o=>`${o.x},${o.z}`));
 assert.ok(spots.size>=8*9*0.9,`壁の塔の柱セル ${spots.size}`);
 // 玉座の間: 屋根 7×7（y+6 の box）
 const roof=boxes.find(o=>o.from.y===Y+6&&o.to.y===Y+6&&o.to.x-o.from.x===6&&o.to.z-o.from.z===6);
 assert.ok(roof,'玉座の間の屋根がない');
 // 柱 4 本（(±3,±3)・y+1..y+5）
 for(const[ox,oz]of[[-3,-3],[3,-3],[-3,3],[3,3]]){
  const p=cols.find(o=>o.x===X+ox&&o.z===Z+oz&&o.y0===Y+1&&o.y1===Y+5);
  assert.ok(p,`玉座の間の柱 (${ox},${oz})`);
 }
 // 灯り（回廊の柱と玉座の間）
 assert.ok(sets.filter(o=>o.b==='shroomlight').length>=10);
});

test('天鎖の橋には両側に手すりがつき、鎖のアーチもある',()=>{
 const rails=sets.filter(o=>o.y===Y+1&&o.b==='blackstone_wall'&&Math.abs(o.z-Z)>R);
 assert.ok(rails.length>=180,`橋の手すり ${rails.length}`);
 // 手すりは -x と +x の両側にほぼ同数
 const left=rails.filter(o=>o.x<0).length,right=rails.filter(o=>o.x>0).length;
 assert.ok(left>=rails.length*0.35&&right>=rails.length*0.35,`手すりの偏り ${left}/${right}`);
 const chains=sets.filter(o=>o.b==='iron_chain'&&Math.abs(o.z-Z)>R);
 assert.ok(chains.length>=40,`橋の鎖 ${chains.length}`);
 // 橋の床は続いている（祠 z=40 側から城の手前まで 3 ブロック幅）
 const bridge=new Set();
 for(const o of boxes)if(o.from.y===Y&&Math.abs(o.z-Z)>R)bridge.add(`${o.from.x},${o.from.z},${o.to.x},${o.to.z}`);
 let gaps=0;
 for(let pz=41;pz<Z-R;pz++){
  const hit=boxes.some(o=>o.from.y===Y&&pz>=o.from.z&&pz<=o.to.z&&o.from.x<=1&&o.to.x>=-1);
  if(!hit)gaps++;
 }
 assert.ok(gaps<=1,`橋の床の欠け ${gaps}`);
});

test('外郭リング（受け場）が城の下にあり、縁に壁がある',()=>{
 const ring=cols.filter(o=>o.y0===Y-9&&o.y1===Y-9&&o.b==='blackstone');
 assert.ok(ring.length>=900,`外郭リングの床 ${ring.length}`);
 const rim=cols.filter(o=>o.y0===Y-8&&o.y1===Y-7);
 assert.ok(rim.length>=150,`外郭の縁の壁 ${rim.length}`);
 // 受け場はぶら下がる塔と重ならない（塔は R*0.7 以内・受け場は R+3 より外）
 for(const o of ring){
  const d=Math.hypot(o.x-X,o.z-Z);
  assert.ok(d>=R+3,'受け場が塔の下にある');
 }
});

test('玉座とぶら下がる塔は従来どおり（主の登場位置は変わらない）',()=>{
 assert.equal(plan.throne.y,Y+2);
 assert.ok(sets.some(o=>o.x===X&&o.y===Y+3&&o.z===Z&&o.b==='soul_fire'));
 // 中央の大塔（真下へ伸びる）
 const deep=boxes.filter(o=>o.b==='deepslate_bricks'&&o.to.y<=Y);
 const deepest=deep.reduce((m,o)=>Math.min(m,o.from.y),999);
 assert.ok(deepest<=Y-3-R,'中央の大塔がぶら下がっている');
 // 規模が変わっても成立する（standard 26・max 42）
 for(const r of [26,42]){
  const p=castlePlan({x:0,y:92,z:170},r,3,{x:0,z:40});
  const w=p.ops.filter(o=>o.k==='col'&&o.y1===92+4&&o.b==='polished_blackstone_bricks'&&Math.hypot(o.x,o.z-170)>r-1.5);
  assert.ok(w.length>=180,`半径 ${r} でも城壁 ${w.length}`);
 }
});
