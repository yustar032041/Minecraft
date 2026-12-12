// 層の扉と無限手続き部屋（§10.5)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ROOM_KINDS,ROOM_SIZE,LAWS,LAW_KINDS,ERA_DAYS,eraOf,roomSequence,roomLinks,lawOf,shardReward,doorLines} from '../addons/hakkai/BehaviorPack/scripts/layer_doors.js';

test('部屋テンプレは 24 種・法則は 5 種（灯なしの決定に沿う）',()=>{
 assert.equal(ROOM_KINDS.length,24);
 assert.equal(LAW_KINDS.length,5);
 for(const k of LAW_KINDS)assert.ok(LAWS[k].name&&LAWS[k].note);
 assert.equal(ROOM_SIZE.x,16);
 assert.equal(eraOf(0),0);
 assert.equal(eraOf(2),0);
 assert.equal(eraOf(3),1);
});

test('同じ（層×時代×深さ)なら同じ部屋列・5 層ごとに主',()=>{
 const a=roomSequence(7,'wind',2,3),b=roomSequence(7,'wind',2,3);
 assert.deepEqual(a,b);
 assert.equal(a.rooms[0],'hall');
 assert.equal(a.rooms.at(-1),'altar');
 assert.equal(roomSequence(7,'wind',2,9).boss,true);
 assert.equal(roomSequence(7,'wind',2,4).boss,false);
 assert.ok(roomSequence(7,'wind',2,3).rooms.length>=8);
 assert.ok(LAW_KINDS.includes(roomSequence(7,'mist',0,0).law));
});

test('部屋は必ず入口と出口がつながる（4 隅接続の整合）',()=>{
 for(let seed=0;seed<20;seed++)for(let depth=0;depth<8;depth++){
  const seq=roomSequence(seed,'time',1,depth),links=roomLinks(seq);
  assert.equal(links.length,seq.rooms.length);
  assert.match(links[0][1],/^(東|西)$/);
  assert.equal(links.at(-1).includes('北'),true);
  for(const l of links)assert.ok(l.length>=2);
 }
});

test('深く潜るほど報酬が増え・難易度倍率が乗る',()=>{
 const d0=shardReward(roomSequence(3,'sand',0,0)),d5=shardReward(roomSequence(3,'sand',0,5));
 assert.ok(d5>d0);
 assert.equal(shardReward(roomSequence(3,'sand',0,0),'finale'),Math.round(d0*2));
 assert.ok(lawOf(roomSequence(1,'frost',0,0)).name);
 const lines=doorLines(5,'mist',3,'journey');
 assert.ok(lines[0].includes('時代 2'));
 const late=doorLines(5,'mist',18,'journey');
 assert.ok(late.some(l=>l.includes('主あり')));
});
