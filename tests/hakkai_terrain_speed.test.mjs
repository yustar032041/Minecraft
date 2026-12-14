// 地形生成はもっと速く、もっと遠くまで：視界 8 チャンク（128 ブロック）・先読み 4・
// 走査は 0.3 秒ごと・ブーストは 1tick あたり 30ms。列ごとにプレイヤー位置を問い合わせ
// していた無駄も行ごとにまとめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const BP='addons/hakkai/BehaviorPack';

test('the terrain queue sees farther and scans more often',()=>{
 const src=fs.readFileSync(`${BP}/scripts/seeded_worlds.js`,'utf8');
 assert.match(src,/const CHUNK=16, VIEW=8, MIN_Y=40, MAX_Y=152;/);
 assert.match(src,/const LOOK_AHEAD=4, SCAN_TICKS=6;/);
});

test('the in-game boost budget doubled with the lag guard intact',()=>{
 const main=fs.readFileSync(`${BP}/scripts/main.js`,'utf8');
 assert.match(main,/jobBoostMs:30\}\);/);
 const sw=fs.readFileSync(`${BP}/scripts/seeded_worlds.js`,'utf8');
 assert.match(sw,/lag>75\?Math\.min\(4,jobBoostMs\):jobBoostMs/,'ラグ時は 4ms に絞る');
});

test('each column makes one player query instead of two',()=>{
 const sw=fs.readFileSync(`${BP}/scripts/seeded_worlds.js`,'utf8');
 // 旧: 列ごとに getPlayers().map()（body 用）＋ playerIntersectsColumn（新鮮な再確認）の 2 回。
 // 新: columnGuard が 1 回の問い合わせで両方を決める。仕事の途中に入ってきた
 // プレイヤーも、その列に届く前に必ず見つかる（回帰: seeded_worlds_sim）。
 assert.equal((sw.match(/getPlayers\(\)\.map\(p=>p\.location\)/g)??[]).length,0,'body 用の一括複写は廃止');
 assert.match(sw,/function columnGuard\(d,x,z,bottom,top\)/);
 assert.match(sw,/const pg=columnGuard\(D,x,z,columnMin,realm===5\?MAX_Y:top\);/,'地形の列ループ');
 assert.match(sw,/blocked:columnGuard\(D,x,z,sectorMin,MAX_Y\)\.body/,'深層の追加工事');
 assert.match(sw,/One player query per column instead of two/);
});

test('the guide text matches the new preparation range',()=>{
 const main=fs.readFileSync(`${BP}/scripts/main.js`,'utf8');
 assert.match(main,/周囲8チャンク分（最大17×17チャンク）の地形を先に準備/);
});
