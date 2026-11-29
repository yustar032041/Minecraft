import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import {setupRushMusic,RUSH_MUSIC} from '../Hakkai_v7.1.0/BehaviorPack/scripts/rush_music.js';
import {WARDEN_DIMENSION} from '../Hakkai_v7.1.0/BehaviorPack/scripts/warden_arena.js';
const p=id=>({id,isValid:true,dimension:{id:WARDEN_DIMENSION},events:[],playMusic(name,opts){this.events.push(['play',name,opts]);},stopMusic(){this.events.push(['stop']);}});
test('the imported exact Ogg Vorbis has a streamed music definition',()=>{
 const bytes=fs.readFileSync('Hakkai_v7.1.0/ResourcePack/sounds/hakkai/rush_theme.ogg');
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'9401c830260fa4577434afca3a04fa53ee2513e301115766a46a1feffad0bf06');
 assert.equal(bytes.subarray(0,4).toString(),'OggS');assert.equal(bytes.subarray(28,35).toString(),'\x01vorbis');
 const def=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/sounds/sound_definitions.json')).sound_definitions[RUSH_MUSIC];
 assert.equal(def.category,'music');assert.equal(def.sounds[0].name,'sounds/hakkai/rush_theme');assert.equal(def.sounds[0].stream,true);
});
test('independent listeners loop once, stop on finish/exit, and respect mute',()=>{
 const muted=new Set(),cleared=[];const c=setupRushMusic({isMuted:p=>muted.has(p.id),beforeStart:p=>cleared.push(p.id)}),a=p('a'),b=p('b');
 assert.equal(c.update(a,true,1),true);assert.equal(c.update(a,true,2),true);assert.equal(c.update(b,true,2),true);
 assert.deepEqual(a.events,[['play',RUSH_MUSIC,{loop:true,volume:.8,fade:0}]]);assert.deepEqual(cleared,['a','b']);
 muted.add('a');c.update(a,true,3);assert.equal(c.active('a'),false);assert.equal(c.active('b'),true);assert.deepEqual(a.events.at(-1),['stop']);
 muted.clear();c.update(a,true,4);assert.equal(a.events.filter(e=>e[0]==='play').length,2);
 b.dimension={id:'minecraft:overworld'};c.update(b,true,5);assert.deepEqual(b.events.at(-1),['stop']);
 c.update(a,false,6);assert.deepEqual(a.events.at(-1),['stop']);c.update(a,false,7);assert.equal(a.events.filter(e=>e[0]==='stop').length,2);
});
test('play and stop failures retry without spamming; disconnect forgets only that player',()=>{
 const c=setupRushMusic(),a=p('a'),b=p('b');let tries=0;a.playMusic=()=>{if(++tries===1)throw Error('temporary')};
 assert.equal(c.update(a,true,10),false);c.update(a,true,109);assert.equal(tries,1);assert.equal(c.update(a,true,110),true);c.update(b,true,110);
 a.stopMusic=()=>{throw Error('temporary')};c.update(a,false,111);assert.equal(c.active('a'),true,'retry failed stop');
 a.stopMusic=()=>{};c.update(a,false,112);assert.equal(c.active('a'),false);assert.equal(c.active('b'),true);
 c.clear('b');assert.equal(c.active('b'),false);
});
