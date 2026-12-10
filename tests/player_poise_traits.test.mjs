// プレイヤーの体幹・技の特徴・命中の性質の受け渡し。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {setupPlayerPoise,playerPoiseDamage,playerPoiseRegen,PLAYER_POISE} from '../addons/hakkai/BehaviorPack/scripts/player_poise.js';
import {setHint,peekHint,takeHint,hasTrait,clearHints} from '../addons/hakkai/BehaviorPack/scripts/combat_hints.js';
import {TRAITS,FOE_TRAITS,ART_TRAITS,KIND_POOL,moveTraits,traitDamageScale,traitPoiseScale,traitTargetBonus,traitLabel,traitGuideLines,foeTraitGuideLines} from '../addons/hakkai/BehaviorPack/scripts/combat_traits.js';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {DUELIST_PATTERNS,GENERAL_PATTERNS,COMMON_PATTERNS} from '../addons/hakkai/BehaviorPack/scripts/war_duelist.js';

function poiseFixture(){
 const queue=[],notes=[],system={currentTick:100,run:fn=>queue.push(fn)};let guarding=false,hp=20,mode=GameMode.Survival;
 const effects=[],p={id:'p',typeId:'minecraft:player',isValid:true,location:{x:0,y:64,z:0},dimension:{spawnParticle(){}},
  getComponent:id=>id==='minecraft:health'?{currentValue:hp,effectiveMax:20}:id==='minecraft:equippable'?{getEquipment:()=>undefined}:undefined,
  getGameMode:()=>mode,addEffect:(id,n)=>effects.push([id,n]),playSound(){},onScreenDisplay:{setTitle(){}}};
 const poise=setupPlayerPoise({system,notice:(_p,m)=>notes.push(m),isGuarding:()=>guarding});
 return {p,poise,system,queue,effects,notes,setGuard:v=>guarding=v,setHp:v=>hp=v,setMode:v=>mode=v};
}

test('被弾の削れ量：ガード中・重撃・崩し・強靭・飛び道具で変わる',()=>{
 assert.equal(playerPoiseDamage(4),20);
 assert.equal(playerPoiseDamage(4,{guarded:true}),32,'ガードの上からでも削れる（1.6倍）');
 assert.equal(playerPoiseDamage(4,{guarded:true,guardbreak:true}),61,'崩しはガードをさらに削る');
 assert.equal(playerPoiseDamage(4,{heavy:true}),40);
 assert.equal(playerPoiseDamage(4,{armored:true}),6,'強靭の技の最中は削れにくい');
 assert.equal(playerPoiseDamage(4,{cause:'projectile'}),12);
 assert.equal(playerPoiseDamage(0),0);assert.equal(playerPoiseDamage(NaN),0);
 assert.ok(playerPoiseRegen(1,false)>playerPoiseRegen(.2,false),'体力が少ないほど回復が遅い');
 assert.equal(playerPoiseRegen(1,true),playerPoiseRegen(1,false)/2,'ガード中は回復が半分');
});

test('体幹が尽きると体勢崩れ：2秒続き、その後は半分まで戻って猶予が付く',()=>{
 const f=poiseFixture();
 assert.equal(f.poise.hud(f.p),'','満タンでは表示しない');
 assert.equal(f.poise.absorb(f.p,10),false);assert.equal(f.poise.value(f.p).value,50);
 assert.match(f.poise.hud(f.p),/体幹 \|{5}§8\|{5}/);
 assert.equal(f.poise.absorb(f.p,10),true,'崩れた');assert.equal(f.queue.length,1,'演出は before-event の外で');
 f.queue.shift()();assert.ok(f.effects.some(([id])=>id==='slowness'));
 assert.equal(f.poise.broken(f.p),true);assert.match(f.poise.hud(f.p),/体勢崩れ 2\.0秒/);
 assert.equal(f.poise.absorb(f.p,10),false,'崩れ中にさらに崩れることはない');
 f.system.currentTick+=PLAYER_POISE.breakTicks;f.poise.tick();
 assert.equal(f.poise.broken(f.p),false);assert.ok(f.poise.value(f.p).value>=50&&f.poise.value(f.p).value<60,'半分まで戻り、すぐ回復が始まる');
 assert.equal(f.poise.absorb(f.p,40),false,'猶予中は崩れず1で踏みとどまる');assert.equal(f.poise.value(f.p).value,1);
});

test('回復：被弾から少し経つと戻る。弾き・ジャスト回避で戻る。崩れ中は戻らない',()=>{
 const f=poiseFixture();f.poise.absorb(f.p,10);
 f.system.currentTick+=10;f.poise.tick();assert.equal(f.poise.value(f.p).value,50,'被弾直後は戻らない');
 f.system.currentTick+=PLAYER_POISE.regenDelay;f.poise.tick();assert.ok(f.poise.value(f.p).value>50);
 const before=f.poise.value(f.p).value;f.poise.restore(f.p,20);assert.equal(f.poise.value(f.p).value,Math.min(100,before+20));
 assert.equal(f.poise.recentlyHurt(f.p),false);f.poise.absorb(f.p,1);assert.equal(f.poise.recentlyHurt(f.p),true);
 const g=poiseFixture();g.poise.absorb(g.p,20);g.poise.restore(g.p,50);assert.equal(g.poise.value(g.p).value,0,'崩れ中は弾いても戻らない');
 g.poise.clear('p');assert.equal(g.poise.broken(g.p),false);
});

test('命中の性質は同じ相手・2tickの間だけ読める',()=>{
 clearHints();
 setHint('t',{attackerId:'a',traits:['unblockable','heavy']},10);
 assert.equal(hasTrait(peekHint('t',11,'a'),'unblockable'),true);
 assert.equal(peekHint('t',11,'b'),undefined,'別の攻撃者には付かない');
 assert.equal(peekHint('t',13,'a'),undefined,'古い印は消える');
 setHint('t',{attackerId:'a',traits:['heavy']},20);assert.ok(takeHint('t',20));assert.equal(peekHint('t',20),undefined);
 assert.equal(hasTrait(undefined,'heavy'),false);
});

test('全ての技に特徴が付き、同じ武器の3段はなるべく別の特徴になる',()=>{
 const melee=catalog.filter(g=>['剣','斧','槍','ハンマー','扇'].includes(g.kind)&&authoredMove(g,1));
 assert.ok(melee.length>=50);
 const combos=new Set();let repeated=0;
 for(const g of melee){
  const sets=[1,2,3].map(st=>moveTraits(authoredMove(g,st),g,st));
  for(const s of sets){assert.ok(s.length>=1&&s.length<=3,g.id);for(const t of s)assert.ok(TRAITS[t],`${g.id}:${t}`);combos.add(s.join(','));}
  if(new Set(sets.map(s=>s.join(','))).size<3)repeated++;
 }
 assert.ok(combos.size>=40,`特徴の組み合わせ ${combos.size}`);assert.ok(repeated<=melee.length*.1,`段が重複する武器 ${repeated}`);
 for(const [name,traits] of Object.entries(ART_TRAITS)){for(const t of traits)assert.ok(TRAITS[t],name+':'+t);assert.deepEqual(moveTraits({name},{kind:'剣'},1,true),[...traits]);}
 for(const pool of Object.values(KIND_POOL))for(const t of pool)assert.ok(TRAITS[t]);
 assert.deepEqual(moveTraits(undefined,{kind:'剣'},1),[]);
});

test('特徴の効果：介錯・追撃・会心・返し・鎧砕き、体幹倍率、対象数、表示',()=>{
 assert.equal(traitDamageScale(['execute'],{hpRatio:.2}).scale,1.5);assert.equal(traitDamageScale(['execute'],{hpRatio:.9}).scale,1);
 assert.deepEqual(traitDamageScale(['chase'],{airborne:true}).tags,['追撃']);
 assert.equal(traitDamageScale(['crit'],{staggered:true}).scale,1.3);
 assert.equal(traitDamageScale(['counter'],{recentlyHurt:true}).scale,1.4);
 assert.equal(traitDamageScale([],{sundered:true}).scale,1.15);
 assert.ok(traitDamageScale(['execute','chase','crit','counter'],{hpRatio:.1,airborne:true,staggered:true,recentlyHurt:true,sundered:true}).scale<=2.2,'倍率には上限');
 assert.ok(Math.abs(traitPoiseScale(['heavy','guardcrush'])-2.08)<1e-9);assert.equal(traitPoiseScale([]),1);
 assert.equal(traitTargetBonus(['pierce']),4);assert.equal(traitTargetBonus(['sweep']),2);
 assert.match(traitLabel(['heavy','bleed']),/重撃・出血/);assert.equal(traitLabel([]),'');
 assert.equal(traitGuideLines().length,Object.keys(TRAITS).length);assert.equal(foeTraitGuideLines().length,Object.keys(FOE_TRAITS).length);
});

test('武人の技の段にはすべて敵の特徴が付く（危・偽り・追尾・突き など）',()=>{
 const all=[...Object.values(DUELIST_PATTERNS).flat(),...GENERAL_PATTERNS,...COMMON_PATTERNS];
 const used=new Set();
 for(const p of all){assert.ok(Array.isArray(p.traits),p.id);for(const t of p.traits){assert.ok(FOE_TRAITS[t],p.id+':'+t);used.add(t);}}
 for(const t of ['unblockable','feint','thrust','low','heavy','guardbreak','riposte'])assert.ok(used.has(t),t);
});

test('main.js：体幹と武人の判定が被弾処理・HUD・行動制限につながっている',()=>{
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 for(const s of ["import { setupPlayerPoise, PLAYER_POISE } from './player_poise.js';","playerPoise=gate('combat',()=>setupPlayerPoise(",'playerPoise?.absorb(victim,rawDamage,',
  "playerPoise?.hud?.(p,t)",'warDuelists.evading(victim)','warDuelists.blocks(victim,e.damageSource)','warDuelists?.totem(victim,e.damage)','const attackHit=',
  "const guardless=hintHas('unblockable')||poiseBroken;",'customShield.blocks(victim,e.damageSource,system.currentTick)','!guardless&&(typeof shieldHasStamina','!guardless&&victim?.typeId===\'minecraft:player\'&&combatParry?.tryHit(',
  'stunned:p=>','recentlyHurt:(p,t)=>','targetEvading:e=>','threatened:p=>actionCombat?.threat?.(p,system.currentTick)===true','playerBroken:p=>',
  'playerPoise?.restore(p,25)','playerPoise?.restore(p,20)','playerPoise?.clear(playerId)','actionCombat?.evading?.(p,system.currentTick)'])
  assert.ok(main.includes(s),s);
 assert.ok(main.indexOf('warDuelists.evading(victim)')<main.indexOf('combatParry?.isStaggered')||!main.includes('combatParry?.isStaggered'),'武人の判定は早い段階で');
});
