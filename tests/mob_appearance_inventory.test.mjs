import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
test('appearance inventory covers all creatures without claiming visual quality',()=>{
 const out=execFileSync(process.execPath,['--experimental-default-type=module','tools/audit_mob_appearance.mjs','--check'],{encoding:'utf8'});
 assert.match(out,/169 entities; 168 review candidates; 1 protected/);
 const rows=fs.readFileSync('docs/hakkai/追加MOB見た目の棚卸し.md','utf8').split('\n').filter(s=>s.startsWith('| hakkai:'));
 assert.equal(rows.length,169);
 for(let i=0;i<8;i++)assert.match(rows.find(s=>s.startsWith(`| hakkai:king_guardian_${i} |`)),/要現物確認/);
 for(const id of ['hakkai:time_warden'])assert.match(rows.find(s=>s.startsWith(`| ${id} |`)),/管理者（別工程）/);
 for(const id of ['hakkai:fushi','hakkai:fushi_chief','hakkai:eclipse_colossus','hakkai:guardian_0','hakkai:ender_0','hakkai:foe_0_0','hakkai:wild_0_0','hakkai:village_archer','hakkai:kingdom_merchant','hakkai:depths_entrance_warden','hakkai:depths_corridor_stalker','hakkai:depths_abyss_guardian','hakkai:plague_revenant','hakkai:ash_stalker','hakkai:blight_captain'])assert.match(rows.find(s=>s.startsWith(`| ${id} |`)),/要現物確認/);
 for(const id of ['hakkai:time_train','hakkai:shore_ferry','hakkai:water_skiff','hakkai:war_mech','hakkai:war_sentry','hakkai:kinetic_visual'])assert.ok(!rows.some(s=>s.startsWith(`| ${id} |`)));
 assert.match(rows.find(s=>s.startsWith('| hakkai:time_warden |')),/form0:.*form4:/);
});
