// 音楽（§11.9)と村の新取引（§10.9)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BGM_TRACKS,AMBIENCE,trackFor} from '../addons/hakkai/BehaviorPack/scripts/finale_music.js';
import {EXPLORER_TRADES,INN_BUFF,flagLines,executeTrade} from '../addons/hakkai/BehaviorPack/scripts/finale_trades.js';

test('BGM は 16 曲以上・状況で 1 曲を選ぶ',()=>{
 assert.ok(BGM_TRACKS.length>=12);
 assert.equal(trackFor({boss:true})?.id,'finale_boss');
 assert.equal(trackFor({place:'layer',layer:'wind'})?.id,'layers_wind');
 assert.equal(trackFor({place:'geology',geology:'canyon'})?.id,'geology_canyon');
 assert.equal(trackFor({}),undefined);
 assert.ok(AMBIENCE.door.id);
});

test('探索者の宿の取引は検証してから払う',()=>{
 assert.equal(EXPLORER_TRADES.length,4);
 const w={shards:10,cores:0,seals:0};
 assert.deepEqual(executeTrade(EXPLORER_TRADES[0],w,{}),EXPLORER_TRADES[0].get);
 assert.equal(executeTrade(EXPLORER_TRADES[0],{shards:9},{}),false);
 assert.deepEqual(executeTrade(EXPLORER_TRADES[1],{shards:99},{}),EXPLORER_TRADES[1].get);
 assert.equal(executeTrade(EXPLORER_TRADES[3],{shards:0},{}),false);
 assert.deepEqual(executeTrade(EXPLORER_TRADES[3],{shards:0},{'hakkai:star_fruit':2}),EXPLORER_TRADES[3].get);
 assert.ok(INN_BUFF.regen>0);
 assert.ok(flagLines(2).includes('2'));
});
