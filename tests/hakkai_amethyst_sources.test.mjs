// v2.2.4: アメジストの欠片の入手増強——欠片の店の包み・紫晶の地底聖域の結晶と芽生えたアメジスト・
// 紫晶バイオームの尖りの頂・八界の樽の量。
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {PRICES} from '../addons/hakkai/BehaviorPack/scripts/shards.js';
import {pilgrimDesign} from '../addons/hakkai/BehaviorPack/scripts/pilgrim_designs.js';

test('欠片の店に「アメジストの欠片の包み」（属性の欠片 10 → アメジストの欠片 10）がある',()=>{
 assert.deepEqual(PRICES.amethyst_pack,{shards:10});
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/amethyst_pack:'アメジストの欠片の包み'/);
 assert.match(main,/key==='amethyst_pack'\)\{give\(p,'minecraft:amethyst_shard',10\)/);
});

test('紫晶の地底聖域は結晶 20 本以上・中央は芽生えたアメジスト（くり返し収穫できる）',()=>{
 const P={brick:'minecraft:deepslate_tiles',trim:'minecraft:polished_blackstone_bricks',pillar:'minecraft:polished_deepslate',accent:'hakkai:moonstone',light:'minecraft:pearlescent_froglight',roof:'minecraft:amethyst_block',base:'minecraft:deepslate'};
 const ops=pilgrimDesign(5,6,P).ops;
 const count=(block)=>ops.filter(o=>o.block===block).length;
 assert.ok(count('minecraft:amethyst_cluster')>=20,`結晶は ${count('minecraft:amethyst_cluster')} 本`);
 assert.ok(count('minecraft:budding_amethyst')>=1,'芽生えたアメジストがある');
});

test('紫晶バイオームの尖りと晶群の頂は本物のクラスター（掘ると欠片）',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/extra_biomes.js','utf8');
 assert.match(s,/if\(f\.block==='minecraft:amethyst_block'\)put\(0,h\+1,0,'minecraft:amethyst_cluster'\)/,'spike の頂');
 assert.match(s,/const capOf=\(\)=>f\.block==='minecraft:amethyst_block'\?'minecraft:amethyst_cluster':f\.alt;/,'crystals の頂');
});

test('八界の樽のアメジストは 4〜12 個に増量',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/realm_loot.js','utf8');
 assert.match(s,/\[2,'minecraft:amethyst_shard',4,12,64\]/);
});
