// Tests actual HUD serialization with mocked Bedrock, not client rendering.
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {hudTokens} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {withEditionDefaults} from './edition_ctx.mjs';
const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),from=main.indexOf('const bar=n=>'),end=main.indexOf('let cooldownSweep=',from);
function fixture(g={id:'gear_016',kind:'剣',damage:10,cost:7}){
 const p={id:'p',isOnGround:true,isSneaking:false,creative:false},s={s:100,m:100,cd:new Map(),until:0};let prompt='',follow=false,ultWait=0;const gear=new Map([['hakkai:'+g.id,g]]);
 const c={hudTokens,Math,num:()=>0,isCreative:p=>p.creative,gear,selected:()=>({typeId:'hakkai:'+g.id}),isTraceWeapon:x=>!!x&&x.damage>0,mobSystem:undefined,combatResonance:undefined,combatGuard:undefined,customShield:{cooldown:()=>0},combatCharge:undefined,combatUltimate:{cooldown:()=>ultWait,status:()=>""},combatParry:undefined,combatRoll:undefined,airDash:undefined,actionCombat:{prompt:()=>prompt,followup:()=>follow}};
 vm.createContext(withEditionDefaults(c));vm.runInContext(main.slice(from,end),c);
 return {p,s,g,line:t=>c.hudLine(p,s,t),prompt:x=>prompt=x,follow:x=>follow=x,ultWait:x=>ultWait=x};
}
test('short HUD: the combo prompt, the weapon-skill wait and a shortage warning only, no tutorial text',()=>{
 const f=fixture();f.prompt('§a今 攻撃 → 2段目');f.follow(true);let x=f.line(10);assert.match(x,/今 攻撃 → 2段目/);
 for(const word of [/連撃追撃/,/通常技：使う/,/技の費用/,/必殺：使う/])assert.doesNotMatch(x,word);
 f.s.cd.set(f.g.id,70);x=f.line(10);assert.match(x,/武器技 3秒/);
 f.s.cd.clear();f.p.isSneaking=true;x=f.line(10);assert.doesNotMatch(x,/武器技/);f.s.m=9;assert.match(f.line(10),/不足/);f.p.creative=true;assert.doesNotMatch(f.line(10),/不足/);f.p.creative=false;
 f.s.m=100;f.p.isSneaking=false;f.p.isOnGround=false;f.ultWait(41);x=f.line(10);assert.doesNotMatch(x,/必殺|着地/);
 assert.ok(x.split('\n').length<=3,'stamina, mana and at most one more line');
 assert.doesNotMatch(x,/[■□]/,'no symbols the Japanese font draws as boxes');
});
test('bow and staff: no invented melee combo prompts, the same shortage warning',()=>{
 const bow=fixture({id:'gear_002',kind:'弓',damage:10,cost:6});bow.p.isSneaking=true;assert.doesNotMatch(bow.line(0),/今 攻撃|引いて離す/);bow.s.m=5;assert.match(bow.line(0),/不足/);
 const staff=fixture({id:'gear_003',kind:'杖',damage:10,cost:8});staff.p.isSneaking=true;staff.s.m=10;assert.match(staff.line(0),/不足/);staff.s.m=100;assert.doesNotMatch(staff.line(0),/不足/);
});
test('fast HUD refresh uses the same HUD router and is bounded to active combat',()=>{
 assert.match(main,/t%2===0&&t%10!==0/);assert.match(main,/actionCombat\?\.needsHudUpdate\(p,t\)/);assert.match(main,/const hud=hudLine\(p,s,t\);if\(hud!==undefined\)p\.onScreenDisplay\.setActionBar\(hud\)/);
});
