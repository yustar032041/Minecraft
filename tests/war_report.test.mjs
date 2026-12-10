import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import {initialWorldTheater,WORLD_WAR_DIMENSIONS,WORLD_WAR_NAMES} from '../addons/hakkai/BehaviorPack/scripts/nine_world_war.js';
import {warReportMenu} from '../addons/hakkai/BehaviorPack/scripts/war_report.js';
function fixture(){
 const worlds=WORLD_WAR_DIMENSIONS.map((d,i)=>initialWorldTheater(100+i,d,{x:0,y:80,z:0}));worlds[1].history=[{mode:'sim',index:1,attacker:'alliance',defender:'raiders',winner:'alliance'},{mode:'real',index:2,attacker:'undead',defender:'alliance',winner:'undead'}];
 let atlas={id:1,enabled:true,phase:'ready',worlds,industry:{alliance:8,raiders:25}},held='hakkai:war_report',choices=[1,0],onForm=()=>{};const outputs=[],notes=[],errors=[];const p={isValid:true};
 const deps={load:()=>atlas,selected:()=>({typeId:held}),form:async(_p,title,body,rows)=>{outputs.push({title,body,rows});onForm(outputs.length);return choices.shift()},simple:async(_p,title,body)=>outputs.push({title,body}),notice:(_p,m)=>notes.push(m),report:(...v)=>errors.push(v)};
 return {p,deps,outputs,notes,errors,setAtlas:x=>atlas=x,setHeld:x=>held=x,setChoices:x=>choices=x,onForm:f=>onForm=f};
}
test('remote report shows all nine worlds, aggregate industry, map and distinct history types without mutation',async()=>{
 const f=fixture(),before=JSON.stringify(f.deps.load());await warReportMenu(f.p,f.deps);assert.equal(f.outputs.length,3);assert.equal(f.outputs[0].rows.length,11);for(const n of WORLD_WAR_NAMES)assert.ok(f.outputs[0].rows.some(r=>r[0].includes(n)));assert.match(f.outputs[0].body,/同盟工業1／侵略者工業2/);assert.match(f.outputs[1].body,/1区画96×96/);assert.match(f.outputs[2].body,/実戦/);assert.match(f.outputs[2].body,/台帳戦/);assert.equal(JSON.stringify(f.deps.load()),before);
});
test('missing, corrupt, changed war or item swap fail closed',async()=>{
 let f=fixture();f.setAtlas(undefined);await warReportMenu(f.p,f.deps);assert.match(f.notes[0],/未|まだ/);
 f=fixture();f.deps.load=()=>{throw Error('broken')};await warReportMenu(f.p,f.deps);assert.equal(f.errors.length,1);
 f=fixture();f.onForm(()=>f.setHeld('minecraft:stick'));await warReportMenu(f.p,f.deps);assert.equal(f.outputs.length,1);
 f=fixture();f.onForm(()=>f.setAtlas({...f.deps.load(),id:2}));await warReportMenu(f.p,f.deps);assert.match(f.notes[0],/変更/);assert.equal(f.outputs.length,1);
});
test('report item, recipe, atlas and actual use dispatch are connected',()=>{
 const b='addons/hakkai/BehaviorPack/',r='addons/hakkai/ResourcePack/';const item=JSON.parse(fs.readFileSync(b+'items/war_report.json'))['minecraft:item'],recipe=JSON.parse(fs.readFileSync(b+'recipes/war_report.json'))['minecraft:recipe_shapeless'],atlas=JSON.parse(fs.readFileSync(r+'textures/item_texture.json')).texture_data;
 assert.equal(item.description.identifier,'hakkai:war_report');assert.ok(item.components['hakkai:use']);assert.equal(recipe.result.item,item.description.identifier);assert.ok(fs.existsSync(r+atlas.hakkai_war_report.textures+'.png'));
 const src=fs.readFileSync(b+'scripts/main.js','utf8'),begin=src.indexOf('function use(e){'),end=src.indexOf(" if(id===ns+'warden_sigil')",begin);let called=false;const p={isValid:true,typeId:'minecraft:player',getGameMode:()=> 'survival'};const ctx={GameMode:{Spectator:'spectator'},ns:'hakkai:',isRecoveryFood:()=>false,state:()=>({useTick:0}),system:{currentTick:100},gear:new Map(),menu:(_,fn)=>fn(p),warReportMenu:()=>{called=true},nineWorldWar:{load:()=>{}},form:()=>{},simple:()=>{},notice:()=>{},report:()=>{},selected:()=>{}};vm.createContext(ctx);vm.runInContext(src.slice(begin,end)+'\n}',ctx);ctx.use({source:p,itemStack:{typeId:'hakkai:war_report'}});assert.equal(called,true);
});

test('local map is read-only, shows unknown cells and uses the current location after the menu choice',async()=>{
 const f=fixture();let calls=0;f.setChoices([9]);f.deps.localMap=(p,id)=>{calls++;assert.equal(id,1);return {id,dimension:'minecraft:overworld',x:81,z:-20,factions:['alliance','raiders'],cells:[[undefined,undefined,undefined,undefined,undefined],[undefined,'raiders',undefined,undefined,undefined],[undefined,undefined,'alliance',undefined,undefined],[undefined,undefined,undefined,undefined,undefined],[undefined,undefined,undefined,undefined,undefined]]};};const before=JSON.stringify(f.deps.load());await warReportMenu(f.p,f.deps);assert.equal(calls,1);assert.match(f.outputs[1].body,/\[01\]/);assert.match(f.outputs[1].body,/・・/);assert.match(f.outputs[1].body,/北 ↑/);assert.match(f.outputs[1].body,/81, -20/);assert.equal(JSON.stringify(f.deps.load()),before);
});
test('closing or changing the war before the local-map choice never reads the map',async()=>{
 for(const n of [9,10]){const f=fixture();let called=0;f.setChoices([n]);f.deps.localMap=()=>{called++};if(n===9)f.onForm(()=>f.setAtlas({...f.deps.load(),id:2}));await warReportMenu(f.p,f.deps);assert.equal(called,0);}
});

test('cardinal front summary distinguishes same, different, unknown, and unknown center without changing state',async()=>{
 const {localFrontSummary}=await import('../addons/hakkai/BehaviorPack/scripts/war_report.js'),cells=Array.from({length:5},()=>Array(5));cells[2][2]='alliance';cells[1][2]='alliance';cells[2][3]='raiders';cells[3][2]='undead';const map={factions:['alliance','raiders','undead'],cells},snapshot=JSON.stringify(map),text=localFrontSummary(map);assert.match(text,/北:同軍/);assert.match(text,/東:異軍/);assert.match(text,/南:異軍/);assert.match(text,/西:未発見/);assert.equal(JSON.stringify(map),snapshot);cells[2][2]=undefined;assert.match(localFrontSummary(map),/北:比較不可/);assert.match(localFrontSummary(map),/東:比較不可/);cells[2][3]='not-a-faction';assert.match(localFrontSummary(map),/東:未発見/);assert.throws(()=>localFrontSummary({cells:[[]],factions:[]}));
});
test('actual local report includes cardinal comparison and clarifies it is not a battle warning',async()=>{
 const f=fixture();f.setChoices([9]);const cells=Array.from({length:5},()=>Array(5));cells[2][2]='alliance';cells[2][3]='raiders';f.deps.localMap=(_p,id)=>({id,x:0,z:0,factions:['alliance','raiders'],cells});await warReportMenu(f.p,f.deps);assert.match(f.outputs[1].body,/隣接：北:未発見 \/ 東:異軍/);assert.match(f.outputs[1].body,/開戦予告ではありません/);
});

test('map scrolls five sectors, reads fresh windows and returns to the player without mutating the ledger',async()=>{
 const f=fixture(),calls=[];f.setChoices([9,1,2,4,5]);f.deps.localMap=(_p,id,offset)=>{calls.push({...offset});const cells=Array.from({length:5},()=>Array(5).fill(undefined));cells[2][2]=offset.x===0&&offset.z===0?'alliance':'raiders';return {id,dimension:'minecraft:overworld',anchorX:100,anchorZ:-10,x:100+offset.x,z:-10+offset.z,factions:['alliance','raiders'],cells};};const before=JSON.stringify(f.deps.load());await warReportMenu(f.p,f.deps);assert.deepEqual(calls,[{x:0,z:0},{x:5,z:0},{x:5,z:5},{x:0,z:0}]);assert.match(f.outputs[1].body,/表示中央 \(100, -10\).*現在地 \(100, -10\)/);assert.match(f.outputs[2].body,/表示中央 \(105, -10\)/);assert.match(f.outputs[3].body,/表示中央 \(105, -5\)/);assert.match(f.outputs[4].body,/表示中央 \(100, -10\)/);assert.equal(JSON.stringify(f.deps.load()),before);
});
test('map navigation aborts when the item, war, player sector or dimension changes while a screen is open',async()=>{
 for(const kind of ['item','war','sector','dimension']){const f=fixture();f.setChoices([9,0]);let x=0,dim='minecraft:overworld',calls=0;f.deps.localMap=(_p,id,off)=>{calls++;return {id,dimension:dim,anchorX:x,anchorZ:0,x:x+off.x,z:off.z,factions:['alliance'],cells:Array.from({length:5},()=>Array(5).fill('alliance'))}};f.onForm(n=>{if(n!==2)return;if(kind==='item')f.setHeld('minecraft:stick');if(kind==='war')f.setAtlas({...f.deps.load(),id:2});if(kind==='sector')x=1;if(kind==='dimension')dim='hakkai:realm_0';});await warReportMenu(f.p,f.deps);assert.equal(f.outputs.length,2,kind);assert.equal(calls,kind==='sector'||kind==='dimension'?2:1,kind);if(kind!=='item')assert.ok(f.notes.some(n=>/変更/.test(n)),kind);}
});
test('scrolling is bounded per session and cannot turn an invalid selection into a read',async()=>{
 const f=fixture(),calls=[];f.setChoices([9,...Array(53).fill(1),5]);f.deps.localMap=(_p,id,off)=>{calls.push({...off});return {id,dimension:'minecraft:overworld',anchorX:0,anchorZ:0,x:off.x,z:off.z,factions:['alliance'],cells:Array.from({length:5},()=>Array(5).fill(undefined))}};await warReportMenu(f.p,f.deps);assert.equal(Math.max(...calls.map(x=>Math.abs(x.x))),255);assert.ok(f.notes.some(n=>/範囲の端/.test(n)));
 const g=fixture();g.setChoices([9,90]);let n=0;g.deps.localMap=(_p,id)=>{n++;return {id,x:0,z:0,factions:[],cells:Array.from({length:5},()=>Array(5).fill(undefined))}};await warReportMenu(g.p,g.deps);assert.equal(n,1);
});

test('local area statistics count only visible known cells and each distinct internal border once',async()=>{
 const {localAreaSummary}=await import('../addons/hakkai/BehaviorPack/scripts/war_report.js');const cells=Array.from({length:5},()=>Array(5).fill(undefined));cells[0][0]='alliance';cells[0][1]='raiders';cells[1][0]='raiders';cells[1][1]='undead';cells[4][4]='unknown';const map={factions:['alliance','raiders','undead'],cells},before=JSON.stringify(map),text=localAreaSummary(map);assert.match(text,/表示内 4\/25区画/);assert.match(text,/未発見・範囲外 21/);assert.match(text,/異軍の接する辺 4/);assert.match(text,/侵略者.*2/);assert.equal(JSON.stringify(map),before);assert.throws(()=>localAreaSummary({factions:[],cells:[]}));
});
test('area summary in the actual map describes only the displayed window',async()=>{
 const f=fixture();f.setChoices([9]);const cells=Array.from({length:5},()=>Array(5).fill(undefined));cells[2][2]='alliance';cells[2][3]='raiders';f.deps.localMap=(_p,id)=>({id,x:0,z:0,factions:['alliance','raiders'],cells});await warReportMenu(f.p,f.deps);assert.match(f.outputs[1].body,/表示内 2\/25区画.*未発見・範囲外 23.*異軍の接する辺 1/);
});
