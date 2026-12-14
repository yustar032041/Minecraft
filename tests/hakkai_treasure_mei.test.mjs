// 宝の地図で掘り当てた「宝の山」にも銘品が混ざる（40%）。まわり 12 ブロックの
// 仲間へのひとりひとつの銘品は従来どおり必ず配る。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('digging up a treasure can reveal a 銘品 in the pile itself',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/discovery.js','utf8');
 // 物資の抽選の直後に、山に混ざる銘品の抽選がある
 const i=src.indexOf("rollLoot(t.r,'landmark'");
 assert.ok(i>0,'宝の中身の抽選');
 const seg=src.slice(i,i+700);
 assert.match(seg,/Math\.random\(\)<\.4/);
 assert.match(seg,/makeMei\(t\.r,'treasure'\)/);
 assert.match(seg,/d\.spawnItem\(made\.item,at\)/,'銘品は宝の山に落ちる');
 assert.match(seg,/宝の中から銘品が！/);
});

test('the personal share to nearby friends is unchanged',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/discovery.js','utf8');
 assert.match(src,/for\(const q of d\.getPlayers\(\{location:at,maxDistance:12\}\)\)if\(playing\(q\)\|\|q\.id===p\.id\)giveMei\(q,t\.r,'treasure'/);
});

test('the map lore and the feature header tell the new rule',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/discovery.js','utf8');
 assert.match(src,/宝の山にも銘品が混ざることがある/);
});
