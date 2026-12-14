// v2.2.3〜v2.2.4: 天蓋の敵の火力は全体の 1/10（ENEMY_DAMAGE_SCALE）。
// v2.2.4 の個別監査: 敵→プレイヤーの全ダメージ経路がスケールを通ることと、
// 「防具を通す傷」が吸収（黄色いハート）を消費する magic になっていることを守る。
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const read=f=>fs.readFileSync(f,'utf8');

test('敵の火力は ENEMY_DAMAGE_SCALE を通る（JSON 攻撃は段階選択で 1/10 になる）',()=>{
 for(const f of ['core/creatures.js','core/bestiary.js','core/ura_core.js','giants.js','pillar_gods.js','island.js']){
  const s=read('addons/tengai/BehaviorPack/scripts/'+f);
  assert.ok(/ENEMY_DAMAGE_SCALE|enemyDamage\(/.test(s),`${f} がスケールを実際に使う`);
 }
 const bestiary=read('addons/tengai/BehaviorPack/scripts/core/bestiary.js');
 assert.match(bestiary,/Math\.sqrt\(cm\) \* ENEMY_DAMAGE_SCALE/,'段階選択の基準値も 1/10');
 const creatures=read('addons/tengai/BehaviorPack/scripts/core/creatures.js');
 assert.match(creatures,/\* ENEMY_DAMAGE_SCALE;/,'attackOf も 1/10');
});

test('JSON の攻撃段階（atk_N）は段階選択で適用されるため生の値を直接使わない',()=>{
 // b_*.json の atk_N の値そのものは大きい（最大 90）が、bestiary がスケール後の値に最も近い段階を選ぶ。
 const dir='addons/tengai/BehaviorPack/entities';
 const files=fs.readdirSync(dir).filter(f=>/^b_.*\.json$/.test(f));
 assert.ok(files.length>40,`敵定義 ${files.length} 体`);
 let maxAtk=0;
 for(const f of files){
  const j=JSON.parse(fs.readFileSync(`${dir}/${f}`,'utf8'));
  const groups=j['minecraft:entity']?.component_groups??{};
  for(const [k,v] of Object.entries(groups)){
   const m=/^tengai:atk_(\d+)$/.exec(k);
   if(m&&v['minecraft:attack'])maxAtk=Math.max(maxAtk,v['minecraft:attack'].damage??0);
  }
 }
 assert.ok(maxAtk>=60,'攻撃段階の表は従来どおり（選択側で 1/10 になる）');
});

test('「防具を通す傷」はすべて吸収を消費する magic（v2.2.4 の個別監査の結果）',()=>{
 for(const [f,fn] of [['monsters.js','function trueDamage('],['ura_self.js','function pierceHit('],['damage_floor.js','function trueDamage(']]){
  const s=read('addons/tengai/BehaviorPack/scripts/'+f);
  const body=s.slice(s.indexOf(fn),s.indexOf(fn)+700);
  assert.match(body,/cause: 'magic'/,`${f} の ${fn.replace('function ','')} は magic`);
 }
});
