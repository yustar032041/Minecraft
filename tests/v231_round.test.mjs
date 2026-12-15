// v2.3.1 ラウンドの試験: 天喰いは浅く・広く・動きながら壊す／工業の流れ図と工場建築／
// 目標帳と各界到着の映画的場面。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {planCrater, planCanyon, planLavaFlow, planSinkhole, planAbyss} from '../addons/tengai/BehaviorPack/scripts/core/destruction_core.js';
import {worksBlueprint, WORKS} from '../addons/hakkai/BehaviorPack/scripts/kingdom_works.js';
import {GUIDE_ENTRIES, GUIDE_ICONS, GUIDE_SECTIONS} from '../addons/hakkai/BehaviorPack/scripts/guide_navigation.js';
import {INDUSTRY_CHAPTERS} from '../addons/hakkai/BehaviorPack/scripts/industry_guide.js';

const read=p=>fs.readFileSync(p,'utf8');
const giants=read('addons/tengai/BehaviorPack/scripts/giants.js');
const main=read('addons/hakkai/BehaviorPack/scripts/main.js');

test('天喰いの一撃は浅く・広く・歩みの先にも通り道を開ける',()=>{
 // 深いクレーター（0.4）はもう使わない
 assert.ok(!/depthRatio:\s*0\.4/.test(giants),'depthRatio 0.4 は廃止');
 assert.match(giants,/depthRatio:\s*0\.18/,'一撃は浅い');
 assert.match(giants,/Math\.round\(body\.r \* 1\.05\)/,'一撃は広い');
 assert.match(giants,/天喰いの通り道/,'歩みの先の通り道');
 assert.match(giants,/depthRatio:\s*0\.12/,'足あとと通り道はさらに浅い');
 assert.match(giants,/ahead\(loc, h, body\.r \+ 9\)/,'通り道は歩みの先');
});

test('天喰いの溝と陥没は浅く広い（奈落は廃止）',()=>{
 assert.ok(!/planAbyss\(/.test(giants),'虚の爪・満ち引きに奈落は使わない');
 assert.match(giants,/planCanyon\(from, to, Math\.min\(ground\.y, y\), 4, 2,/, '地割れ 幅4・深さ2');
 assert.match(giants,/planCanyon\(from, to, Math\.min\(yf, yt\), 4, 3,/, '割れる大地 幅4・深さ3');
 assert.match(giants,/planSinkhole\(p, 9, 2, s\)/,'大渦 浅く広く');
 assert.match(giants,/planSinkhole\(p, 12, 3, b\.steps\)/,'呑み込み 浅く広く');
 assert.match(giants,/planCanyon\(a, z, Math\.min\(ya\.y, yb\.y\), 3, 2,/,'虚の爪は表面の溝');
});

test('クレーターと溝の計算は実際に浅い（純関数で確認）',()=>{
 const ops=planCrater({x:0,y:70,z:0},6,7,{depthRatio:0.18,clearAbove:8});
 const depth=Math.max(...ops.filter(o=>o.k==='col').map(o=>70-o.y0));
 assert.ok(depth<=6*0.18*1.25,`深さ ${depth} は浅い`);
 const wide=ops.filter(o=>o.k==='col').length;
 const narrow=planCrater({x:0,y:70,z:0},3,7,{depthRatio:0.4,clearAbove:8}).filter(o=>o.k==='col').length;
 assert.ok(wide>narrow,`広さ ${wide} > ${narrow}`);
 const canyon=planCanyon({x:0,z:0},{x:20,z:0},70,4,2,3);
 const cDepth=Math.max(...canyon.map(o=>70-o.y0));
 assert.ok(cDepth<=3.1,`溝の深さ ${cDepth} は浅い`);
 const lava=planLavaFlow({x:0,y:70,z:0},8,4);
 assert.ok(!/depthRatio: 0\.6/.test(read('addons/tengai/BehaviorPack/scripts/core/destruction_core.js')),'噴火の火口も浅く');
 assert.ok(lava.length>0);
 // 奈落は他で使う場合も API として残る
 const abyss=planAbyss({x:0,z:0},{x:4,z:0},1,2);
 assert.ok(abyss.every(o=>o.k==='col'));
});

test('工業ガイドに流れ図と完成品例の章がある',()=>{
 const flow=INDUSTRY_CHAPTERS.find(([t])=>t==='流れ図：原鉱から完成品まで');
 assert.ok(flow,'流れ図の章');
 for(const key of ['【鉱石の流れ図】','【動力の流れ図】','【組立までの流れ図】','【完成品の例】','【村での建設の流れ図】','戦役銃 6 種','見張り塔・工場'])assert.ok(flow[1].includes(key),key);
});

test('村の建設に「工場」がある（組立機つきの工場棟・機械の数に数えられる）',()=>{
 assert.equal(WORKS.factory.cost,40);
 assert.equal(WORKS.factory.height,6);
 const b=worksBlueprint('factory');
 assert.ok(b.some(x=>x.type==='hakkai:assembler'),'動力組立機（村の機械の数に数えられる）');
 assert.ok(b.some(x=>x.type==='minecraft:blast_furnace'),'高炉');
 assert.ok(b.filter(x=>x.type==='minecraft:lantern').length>=4,'灯り（周囲の湧き防止にも効く）');
 assert.ok(b.filter(x=>x.type==='minecraft:cut_copper').length>=40,'銅の工場棟');
 assert.ok(b.some(x=>x.type==='minecraft:lightning_rod'),'煙突');
 // 入口（南の中央 z=0 は壁でふさがらない）
 assert.ok(!b.some(x=>x.y===1&&x.z===0&&x.x===2),'入口は開いている');
});

test('目標帳が旅帳にあり、全体の進行を一枚で見せる',()=>{
 assert.equal(GUIDE_ENTRIES[57],'目標帳：進行と次の挑戦');
 assert.equal(GUIDE_ENTRIES.length,GUIDE_ICONS.length);
 const sec=GUIDE_SECTIONS.find(x=>x.title==='目標と挑戦');
 assert.deepEqual(sec.ids,[57]);
 assert.match(main,/if\(ix===57\)return goalBoard\(p\);/,'旅帳の配線');
 assert.match(main,/async function goalBoard\(p\)/,'目標帳の本体');
 for(const key of ['発見した記憶','守護獣を討つ','秘密遺跡を制覇する','探検家の位を上げる','起源の巨構を見つける','村と工業を育てる','季節イベント'])assert.ok(main.includes(key),key);
});

test('各界に初めて渡ると映画的場面が映る',()=>{
 assert.match(main,/const REALM_TAGLINES=\[/,'界の一行');
 const lines=main.match(/const REALM_TAGLINES=\[(.*?)\];/s)?.[1]??'';
 assert.equal(lines.split("','").length,8,'8 界ぶん');
 assert.match(main,/realm_seen/,'初回だけの記録');
 assert.match(main,/scene\.openFor\(p,\{key:'realm'/,'フェードとタイトルの上映');
});
