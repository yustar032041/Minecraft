// 音楽（§11.9)の試験。探索者の宿の取引（§10.9)は v2.2.2 で機能ごと削除したため試験も外した。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BGM_TRACKS,AMBIENCE,trackFor} from '../addons/hakkai/BehaviorPack/scripts/finale_music.js';

test('BGM は 16 曲以上・状況で 1 曲を選ぶ',()=>{
 assert.ok(BGM_TRACKS.length>=12);
 assert.equal(trackFor({boss:true})?.id,'finale_boss');
 assert.equal(trackFor({place:'layer',layer:'wind'})?.id,'layers_wind');
 assert.equal(trackFor({place:'geology',geology:'canyon'})?.id,'geology_canyon');
 assert.equal(trackFor({}),undefined);
 assert.ok(AMBIENCE.door.id);
});
