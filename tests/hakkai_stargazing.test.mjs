// 星詠み・季節・流星群・炎の祭（§19.5 S1–S4)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CONSTELLATIONS,CONSTELLATION_ORDER,nightPower,NETHER_SEASONS,END_SEASONS,seasonOf,netherSeason,endSeason,meteorNight,templePuzzle,templeSolved,festivalActive,festivalReward,FESTIVAL_GAMES,STAR_FRAGMENTS} from '../addons/hakkai/BehaviorPack/scripts/stargazing.js';

test('星座は 8 座・刻印の力は流星群の夜に強まる',()=>{
 assert.equal(CONSTELLATION_ORDER.length,8);
 assert.equal(STAR_FRAGMENTS,8);
 const p=nightPower('sword',{meteor:false}),m=nightPower('sword',{meteor:true});
 assert.equal(p.effect,'attack');
 assert.ok(m.strength>p.strength);
 assert.equal(nightPower('bogus'),undefined);
 assert.equal(nightPower('shell',{brandGrade:2}).strength>1,true);
});

test('季節は 8 日で一巡・流星群は星の季節の最終日に必ず来る',()=>{
 assert.equal(seasonOf(0),0);
 assert.equal(seasonOf(7),3);
 assert.equal(netherSeason(0),'静炉');
 assert.equal(endSeason(7),'流星祭');
 assert.equal(meteorNight(7),true);
 assert.equal(typeof meteorNight(1),'boolean');
 for(let d=0;d<8;d++)assert.ok(NETHER_SEASONS.includes(netherSeason(d)));
});

test('星図の神殿の解は 4 つの星座列・解が一致すると開く',()=>{
 const p=templePuzzle(9,2),q=templePuzzle(9,2);
 assert.deepEqual(p,q);
 assert.equal(p.length,4);
 assert.equal(templeSolved(p,p),true);
 assert.equal(templeSolved(p,[...p].reverse()),false);
 assert.equal(templeSolved(p,undefined),false);
});

test('炎の祭は焔祭に開催・競技 3 種の報酬',()=>{
 assert.equal(festivalActive(7),true);
 assert.equal(festivalActive(0),false);
 assert.deepEqual([...FESTIVAL_GAMES].sort(),['討伐祭','射的','陸上競走'].sort());
 const r=festivalReward('射的',5,'journey');
 assert.equal(r.shards,125);
 assert.equal(r.title,'射的の魁');
 assert.ok(festivalReward('射的',5,'finale').shards>r.shards);
});
