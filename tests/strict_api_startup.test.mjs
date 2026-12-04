// Load the behavior pack scripts against a fake @minecraft/server generated
// from the official type definitions of the exact versions in the manifest
// (tools/extract_script_api.py -> tests/stubs/script_api.json). Unlike the
// hand-written stubs it enforces the game's early-execution rules: until the
// world has loaded, only APIs marked early-execution-allowed/-readable work.
// v7.2.1 read world.structureManager while loading; the game threw, main.js
// stopped half way and the guide book, the HUD and the combat system never
// started. This test makes that class of bug fail locally.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';

function run(pack){
 const r=spawnSync(process.execPath,['--no-warnings','--experimental-loader','./tests/strict_api_loader.mjs','tests/strict_api_runner.mjs',pack],{encoding:'utf8',timeout:600000,env:{...process.env,STRICT_ALL_EVENTS:'1'}});
 assert.equal(r.status,0,r.stderr);
 return JSON.parse(r.stdout.trim().split('\n').at(-1));
}
function clean(result,pack){
 assert.equal(result.fatal,null,`${pack}: script stopped while loading: ${result.fatal}`);
 assert.deepEqual(result.denied,[],`${pack}: API used before the world loaded`);
 for(const phase of ['startup','worldLoad','spawn','ticks','events'])assert.deepEqual(result[phase],[],`${pack}: errors during ${phase}`);
 assert.deepEqual(result.console,[],`${pack}: errors reported by the scripts`);
 assert.deepEqual(result.missing,[],`${pack}: members that do not exist in the pinned API version`);
}

test('source behavior pack starts cleanly under the real early-execution rules',()=>{
 const pack='addons/hakkai/BehaviorPack',r=run(pack);clean(r,pack);
 // The systems the v7.2.1 failure took down are actually set up.
 assert.ok(r.listeners.PlayerSpawnAfterEventSignal>=1,'join handler (guide book / return stone)');
 assert.ok(r.listeners.EntityHurtAfterEventSignal>=1&&r.listeners.EntityHitEntityAfterEventSignal>=1,'combat handlers');
 assert.ok(r.calls['ScreenDisplay.setActionBar']>0,'stamina HUD is drawn');
 assert.ok(r.calls['Player.sendMessage']>0,'first-join message');
 assert.ok(r.intervals>=10,'tick loops');
});

test('every built edition starts cleanly too',{skip:!fs.existsSync('build/editions')},()=>{
 for(const name of fs.readdirSync('build/editions')){
  const pack=`build/editions/${name}/BehaviorPack`;
  if(!fs.existsSync(`${pack}/manifest.json`))continue;
  const r=run(pack);clean(r,pack);
  assert.ok(r.listeners.PlayerSpawnAfterEventSignal>=1,`${pack}: join handler`);
 }
});

test('the stub data matches the API versions the manifest depends on',()=>{
 const api=JSON.parse(fs.readFileSync('tests/stubs/script_api.json','utf8'));
 const manifest=JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/manifest.json','utf8'));
 for(const dep of manifest.dependencies.filter(d=>d.module_name))assert.equal(api[dep.module_name]?.version,dep.version,`${dep.module_name}: run tools/extract_script_api.py`);
});
