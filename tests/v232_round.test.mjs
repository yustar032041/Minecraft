import {test} from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {WORKS,worksBlueprint} from '../addons/hakkai/BehaviorPack/scripts/kingdom_works.js';
import {nearFactoryMachine,protectedIndustry} from '../addons/hakkai/BehaviorPack/scripts/hostile_spawn_rules.js';
import {FAME_TITLES,fameLevel,fameCooldown} from '../addons/hakkai/BehaviorPack/scripts/fame.js';
import {setupVillageWar} from '../addons/hakkai/BehaviorPack/scripts/village_war.js';

const read=p=>fs.readFileSync(p,'utf8');
const main=read('addons/hakkai/BehaviorPack/scripts/main.js');
const guide=read('addons/hakkai/BehaviorPack/scripts/industry_guide.js');

test('名声システム: 戦勝・遠征・守護獣の初討伐で上がり、称号と号令の再使用待ちに効く',()=>{
 assert.deepEqual([...FAME_TITLES].slice(0,6).length,6);
 assert.equal(fameLevel(18),3);
 assert.equal(fameCooldown(400,3),320,'語り継がれる者は再使用待ち 2 割引き');
 assert.match(main,/import \{ addFame, fameLevel, fameLevelOf, fameTotal, readFame, FAME_TITLES \} from '\.\/fame\.js';/);
 assert.match(main,/function grantFame\(p,kind,amount=1\)/,'名声の付与');
 const vw=read('addons/hakkai/BehaviorPack/scripts/village_war.js');
 assert.match(vw,/try\{fame\(p,'war'\);\}catch\(err\)\{report\('名声',err\);\}/,'村の戦争の戦勝');
 assert.match(vw,/fameCooldown\(c\.cooldown,fameLevelOf\(p,'hakkai:'\)\)/,'名士の号令');
 assert.match(main,/fame:\(p,k\)=>grantFame\(p,k\)/,'戦勝の名声フック');
 assert.match(main,/grantFame\(player,'guardian'\)/,'守護獣の初討伐');
 assert.match(main,/grantFame\(q,'expedition',role===2\?2:1\)/,'遠征の任務達成（合流は 2）');
 assert.match(main,/名士の名声を上げる/,'目標帳の行');
 assert.match(main,/あなたの称号/,'村の戦績画面の自分の称号');
});

test('工業の守り: 工場や司令部の機械の周囲も敵が湧かない帯になり、界のエンダーマンも避ける',()=>{
 const d={id:'hakkai:realm_2'},mc={machines:[{x:0,y:88,z:0}],reach:24};
 assert.equal(nearFactoryMachine(d,{x:20.5,y:88,z:0},mc),true,'24 ブロックの帯');
 assert.equal(protectedIndustry(d,{x:20.5,y:88,z:0},mc),true);
 assert.match(main,/machines:d=>industryMachineSpots\(d\)/,'村の台帳が走査した機械の一覧');
 assert.match(main,/function industryMachineSpots\(d\)/);
 assert.match(main,/return protectedIndustry\(d,pos,hostileSpawnContext\(\)\);/,'野生の敵の湧き先から除外');
 assert.match(main,/avoid:\(d,at\)=>protectedIndustry\(d,at,hostileSpawnContext\(\)\)/,'各界のエンダーマンの湧き先から除外');
});

test('革命戦争の司令部: 戦図の台座と机・狼煙。指揮点+2・防備+1・守り評価+2',()=>{
 assert.equal(WORKS.hq.cost,35);assert.equal(WORKS.hq.height,5);
 const b=worksBlueprint('hq');
 assert.ok(b.some(x=>x.type==='minecraft:lodestone'),'戦図の台座');
 assert.ok(b.some(x=>x.type==='minecraft:cartography_table'),'戦図の机');
 assert.ok(b.some(x=>x.type==='minecraft:campfire'),'屋上の狼煙');
 assert.match(main,/id==='minecraft:lodestone'\?'hq'/,'村の走査が司令部を数える');
 assert.match(main,/commandBonus:t=>\{try\{return t\.sites\?\.hq\?\.length\?2:0;\}catch\{return 0;\}\}/,'開戦時の指揮点+2');
 assert.match(main,/t\.sites\?\.hq\?\.length\?1:0/,'防備+1');
 assert.match(main,/sites\.hq\?\.length\?2:0/,'守り評価+2');
 assert.match(guide,/司令部は戦図の台座と机・屋上の狼煙つきで/,'工業ガイドの追記');
});

test('大遠征と国の接続: 任務の達成が国庫の戦果（+20）と名声になる',()=>{
 assert.match(main,/onQuestWin:\(players,role\)=>\{ \/\/ v2.3.2 大遠征と国の接続/);
 assert.match(main,/闇の大遠征の戦果が国庫に収められた（\+20）/);
 assert.match(main,/遠征の戦果：国庫に20が収められました/);
 const dd=read('addons/hakkai/BehaviorPack/scripts/dark_dungeon.js');
 assert.match(dd,/onQuestWin=\(players,role\)=>\{\}/,'フックの既定は何もしない');
 assert.match(dd,/try\{onQuestWin\(present,q\.role\);\}catch\(err\)\{report\('遠征の戦果',err\);\}/,'達成時に必ず一度だけ報せる');
});

test('村の建設計画とガイドに司令部が並ぶ',()=>{
 const km=read('addons/hakkai/BehaviorPack/scripts/kingdom_manage.js');
 assert.match(km,/import \{WORKS,WORKSHOP_STATIONS,ISSUE_TEXT,siteCorner\} from '\.\/kingdom_works\.js';/);
 assert.ok(guide.includes('作業場・共同畑・見張り塔・工場・司令部が完成'));
});
