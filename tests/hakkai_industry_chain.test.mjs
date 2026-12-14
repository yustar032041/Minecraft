// できばえの点検：粉砕→洗浄→風力加工機の 3 段は完成している（原鉱 1 → インゴット 2）。
// 洗浄鉱は溶鉱炉でもインゴットになる（加工機をまだ作っていない人・サバイバル初期の救済・1:1）。
// 粉砕鉱は溶鉱炉にかけられない——洗浄せずに 2 倍が得られると 3 段の意味がなくなる。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const RP='addons/hakkai/BehaviorPack/recipes';

test('crushed and washed ores smelt into ingots instead of dead-ending',()=>{
 for(const metal of ['iron','gold','copper']){
  const r=JSON.parse(fs.readFileSync(`${RP}/washed_${metal}_smelt.json`,'utf8'));
  const rec=r['minecraft:recipe_furnace'];
  assert.ok(rec,`washed_${metal}`);
  assert.equal(rec.input,`hakkai:washed_${metal}`);
  assert.equal(rec.output,`minecraft:${metal}_ingot`);
  assert.ok(rec.tags.includes('furnace')&&rec.tags.includes('blast_furnace'));
  assert.ok(!fs.existsSync(`${RP}/crushed_${metal}_smelt.json`),`crushed_${metal} は溶鉱炉不可`);
 }
});

test('the factory chain has no other dead ends: every machine output flows on',()=>{
 // 破砕機は原鉱を粉砕鉱へ、洗浄機は粉砕鉱を洗浄鉱へ、加工機は洗浄鉱をインゴットへ
 // （factory_network.js の mill は washed_ を受理）。溶鉱炉は洗浄鉱の救済受け皿。
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/factory_network.js','utf8');
 assert.match(src,/hakkai:crushed_\$\{ore\[1\]\}/,'破砕機→粉砕鉱');
 assert.match(src,/hakkai:washed_\$\{crushed\[1\]\}/,'洗浄機→洗浄鉱');
 assert.match(src,/minecraft:raw_\|hakkai:washed_\)\(iron\|gold\|copper\)/,'加工機は洗浄鉱を仕上げる');
 for(const metal of ['iron','gold','copper'])assert.ok(fs.existsSync(`${RP}/washed_${metal}_smelt.json`));
});
