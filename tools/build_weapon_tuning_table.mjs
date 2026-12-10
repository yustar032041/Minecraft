// 武器ごとの個別調整（combat_weapon_tuning.js）から一覧表 `docs/hakkai/武器ごとの個別調整表.md` を作る。
// 使い方：node --experimental-loader ./tests/minecraft_stub_loader.mjs tools/build_weapon_tuning_table.mjs --write|--check
import fs from 'node:fs';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {WEAPON_TUNING,tuneStage,weaponBaseDamage,actionStageCost,weaponSpeedLabel} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_tuning.js';
import {artMove,artCooldown,ART_SLOT_NAMES} from '../addons/hakkai/BehaviorPack/scripts/combat_arts.js';
import {TRAITS} from '../addons/hakkai/BehaviorPack/scripts/combat_traits.js';
import {WARDEN_BLADES} from '../addons/hakkai/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';
import {LEGEND_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/legend_weapons.js';
const OUT=new URL('../docs/hakkai/武器ごとの個別調整表.md',import.meta.url);
const list=v=>Array.isArray(v)?v:Object.values(v??{});
const special=[...list(WARDEN_BLADES),...list(ULTIMATE_WEAPONS),...list(LEGEND_WEAPONS)].filter(g=>g&&WEAPON_TUNING[g.id]);
const weapons=[...catalog.filter(g=>WEAPON_TUNING[g.id]),...special];
const sec=t=>(t/20).toFixed(2);
const rows=weapons.map(g=>{
 const t=WEAPON_TUNING[g.id],moves=[1,2,3].map(s=>tuneStage(g,s,authoredMove(g,s)));
 const avg=moves.reduce((a,m)=>a+(m?.recovery??18),0)/3;
 const stages=moves.map(m=>m?`${m.name}（${sec(m.windup)}/${sec(m.recovery)}秒・${(m.power??0)>=0?'+':''}${m.power??0}）`:'—').join('<br>');
 const fav=artMove(g,t.fav),weak=artMove(g,t.weak);
 const cell=x=>String(x).replace(/\|/g,'\\|');
 return `| \`${g.id}\` | ${cell(g.name??g.label??g.id)} | ${g.kind} | ${weaponBaseDamage(g)??g.damage} | ${weaponSpeedLabel(avg)} ${sec(avg)}秒 | ×${t.impact} | ${[1,2,3].map(s=>actionStageCost(g,s)).join('/')} | ${stages} | ${ART_SLOT_NAMES[t.fav]}「${fav?.name}」+${fav?.power}・${(artCooldown(g,t.fav)/20).toFixed(1)}秒 | ${ART_SLOT_NAMES[t.weak]}「${weak?.name}」${(artCooldown(g,t.weak)/20).toFixed(1)}秒 | ${TRAITS[t.trait]?.name}（${t.traitStage}段） | ${cell(t.note)} |`;
});
const text=['# 武器ごとの個別調整表（自動生成）','',
 '`combat_weapon_tuning.js` から生成。再生成：`node --no-warnings --experimental-loader ./tests/minecraft_stub_loader.mjs --experimental-default-type=module tools/build_weapon_tuning_table.mjs --write`。',
 '数値は制作環境での設計値で、Bedrock 実機での手触り・強さは未確認。',
 '',
 '- 連撃の基礎ダメージ：連撃1段目の基礎（2段目+3、3段目+6、さらに段の威力・連撃加算・芯当て・特徴の倍率）。守護獣の剣と終刻は従来の値。図鑑の「攻撃力」は素の攻撃と技の強さに使う別の値。',
 '- 速さ：連撃3段の「1段の長さ（構え＋隙）」の平均。連撃の構え tick はアニメと共有するので変えず、隙・威力・間合い・当たる数で個性を付けた。',
 '- 衝撃：敵の体幹を削る倍率。スタミナ：1・2・3段目の消費。',
 '- 各段：技名（構え／1段の長さ・威力）。得意技は威力・構え・再使用が良くなり、派生技にも威力の半分が乗る。苦手技は再使用1.15倍・威力-1。',
 '- 系列の II・III は、同じ段で威力・間合いが前段階以上、隙が前段階以下になるよう自動で下限をかける（試験 `combat_weapon_tuning`）。',
 '',
 `対象：${weapons.length}本`,'',
 '| ID | 名前 | 種類 | 連撃の基礎 | 速さ | 衝撃 | スタミナ | 連撃3段 | 得意技 | 苦手技 | 固有の特徴 | 持ち味 |',
 '|---|---|---|---|---|---|---|---|---|---|---|---|',...rows,''].join('\n');
const mode=process.argv[2];
if(mode==='--write'){fs.writeFileSync(OUT,text);console.log(`weapon tuning table: ${weapons.length} weapons written`);}
else if(mode==='--check'){if(!fs.existsSync(OUT)||fs.readFileSync(OUT,'utf8')!==text){console.error('weapon tuning table is stale');process.exit(1);}console.log(`weapon tuning table: ${weapons.length} weapons up to date`);}
else{console.error('use --write or --check');process.exit(2);}
