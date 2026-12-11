// 舞台転換（scene)ui_kit の試験: 表示の組み立ては純粋に、実行時は偽の画面で。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bossBarName,stageGauge,weaknessText,tensionMeter,elementName,SCENE_COLORS,createScene} from '../addons/hakkai/BehaviorPack/scripts/scene.js';

test('ボスバーの名前は段階と称号を織り込み、色は段階で濃くなる',()=>{
 assert.equal(bossBarName('終幕の主'),'§7終幕の主§r');
 assert.equal(bossBarName('終幕の主',1,3),'§b終幕の主§r §b・第二形態');
 assert.equal(bossBarName('終幕の主',2,3),'§d終幕の主§r §d・第三形態');
 assert.ok(bossBarName('火炉の主',0,1,['炎の銘']).includes('[炎の銘]'));
 assert.equal(stageGauge(2,4),'◆◆◇◇');
 assert.equal(stageGauge(0,3),'◇◇◇');
 assert.equal(stageGauge(4,1),'◇');
 assert.equal(weaknessText(2,3),'弱点 2/3');
 assert.equal(elementName('flame'),'炎');
 assert.equal(elementName('unknown'),'');
 assert.ok(tensionMeter(50).startsWith('＊＊＊＊'));
});

test('scene は同時に 1 画面だけ・閉じると元に戻る・画面 API がなくても壊れない',()=>{
 const shows=[];
 const player={id:'p1',isValid:true,onScreenDisplay:{setTitle:t=>shows.push(['title',t]),setActionBar:t=>shows.push(['bar',t])}};
 const s=createScene({system:{currentTick:0},players:()=>[],report:()=>{}});
 assert.equal(s.isOpen(player),false);
 assert.equal(s.openFor(player,{key:'workshop',title:'工房卓',color:SCENE_COLORS.workshop}),true);
 assert.equal(s.isOpen(player),true);
 assert.equal(s.openFor(player,{key:'gunlab',title:'銃工房'}),true);
 assert.ok(shows.some(x=>x[0]==='title'&&x[1]==='銃工房'));
 assert.equal(s.closeFor(player),true);
 assert.equal(s.isOpen(player),false);
 assert.equal(s.closeFor(player),false);
 // 演出なしの個体（onScreenDisplay も camera もない）でも開閉は成功する。
 const bare={id:'p2',isValid:true};
 assert.equal(s.openFor(bare,{key:'layer',title:'層の扉'}),true);
 assert.equal(s.closeFor(bare),true);
 // ボスバーの格: bossbar API がなくても fallback を返し、名前とバー表示を出す。
 assert.equal(s.bossBar(player,{id:'b1',isValid:true},{name:'終幕の主',element:'finale',stage:1,stages:3,weakFound:1,weakTotal:3,tension:40}),'fallback');
 assert.ok(shows.some(x=>x[0]==='bar'&&x[1].includes('◆')));
 assert.ok(shows.some(x=>x[0]==='bar'&&x[1].includes('弱点 1/3')));
 assert.equal(s.addTension(player,30),30);
 assert.equal(s.addTension(player,90),100);
 assert.equal(s.useTension(player),true);
 assert.equal(s.useTension(player),undefined);
 s.leave(player.id);
 assert.equal(s.isOpen(player),false);
});
