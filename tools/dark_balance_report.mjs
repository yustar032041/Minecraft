// Reproducible, deliberately simplified design model; not an engine simulator.
// Run: node --experimental-default-type=module tools/dark_balance_report.mjs
import fs from 'node:fs';
import {darkBattleProfile} from '../Hakkai_v7.1.0/BehaviorPack/scripts/dark_challenge.js';
const base='Hakkai_v7.1.0/BehaviorPack',items=[];
for(const name of fs.readdirSync(`${base}/items`).filter(n=>n.endsWith('.json'))){
 const data=JSON.parse(fs.readFileSync(`${base}/items/${name}`,'utf8').replace(/^\uFEFF/,''))['minecraft:item'];if(!data)continue;
 const c=data.components??{};items.push({id:data.description.identifier,damage:c['minecraft:damage'],slot:c['minecraft:wearable']?.slot,protection:c['minecraft:wearable']?.protection});
}
const damages=items.filter(x=>Number.isFinite(x.damage)),armor=items.filter(x=>Number.isFinite(x.protection));
const strongest=damages.reduce((a,b)=>a.damage>=b.damage?a:b),weakest=damages.reduce((a,b)=>a.damage<=b.damage?a:b);
const slots=['slot.armor.head','slot.armor.chest','slot.armor.legs','slot.armor.feet'];
const maxima=slots.map(slot=>armor.filter(x=>x.slot===slot).reduce((a,b)=>a.protection>=b.protection?a:b));
const mobs=['depths_entrance_warden','depths_corridor_stalker','depths_abyss_guardian'].map(name=>{
 const e=JSON.parse(fs.readFileSync(`${base}/entities/${name}.json`,'utf8'))['minecraft:entity'];return {name,health:e.components['minecraft:health'].value,damage:e.components['minecraft:attack'].damage};
});
if(mobs.some(x=>x.health!==20)||mobs[0].damage!==3||mobs[1].damage!==3||mobs[2].damage!==4)throw Error('base stats changed: recalculate dark balance');
const hp=a=>20+(a<0?0:(a+1)*4), remaining=r=>r<0?1:1-.2*(r+1), hits=(health,damage,protection=1)=>Math.ceil(health/(damage*protection));
console.log(`# 闇の地下戦闘：計算表\n\n再生成：\`node --experimental-default-type=module tools/dark_balance_report.mjs > 地下戦闘バランス計算.md\`。HP・ダメージはハートではなく1HP＝半ハート。定義値から計算したモデルで、Bedrockの挙動を測定した結果ではない。`);
console.log(`\n## 装備と敵の入力\n\n- カスタム品の直接攻撃値 ${damages.length}件：最小 ${weakest.id}=${weakest.damage}、最大 ${strongest.id}=${strongest.damage}。素手1、代表的な入力5、最大33を使用。数値は装備定義の \`minecraft:damage\` であり、すべてのアクションや魔法の実ダメージではない。`);
console.log(`- 防具 ${armor.length}部位：各スロット最大は ${maxima.map(x=>`${x.id}=${x.protection}`).join('、')}、組合せ計${maxima.reduce((n,x)=>n+x.protection,0)}。装備条件、表示上限、20超の計算方法は未検証。`);
console.log(`- 敵定義：通常2種はHP20／近接3、番人はHP20／近接4。装備や飛び道具を持つバニラ敵は使わない。スポーンは最大同時3体、最大360秒で中断。`);
console.log('\n## 敵の体力と理想必要命中数\n\n仮定：Health Boostは1レベル4HP、Resistanceは1レベル20%軽減。防具なし・回復なし・攻撃が全て当たり、各攻撃が固定値で適用される場合。番人は合流または危険度5の倍数の最終1体。');
console.log('\n| 挑戦度／危険度 | 通常HP | 番人HP | 番人の実効HP | 番人を1／5／33／60ダメージで倒す回数 | 敵数（通常／合流） |\n|---|---:|---:|---:|---:|---:|');
for(const [level,name] of ['探索','標準','強敵','極限'].entries())for(const depth of [1,40]){
 const p=darkBattleProfile(level,depth,false),final=darkBattleProfile(level,depth,true),h=hp(p.eliteHealth),r=remaining(p.resistance);
 console.log(`| ${name}／${depth} | ${hp(p.health)} | ${h} | ${(h/r).toFixed(r===1?0:1)} | ${[1,5,33,60].map(d=>hits(h,d,r)).join(' / ')} | ${p.pending} / ${final.pending} |`);
}
console.log('\n60は高威力技の**比較用仮定**であり最強武器の確定ダメージではない。実効HP・回数は耐性や魔法ダメージの扱い、命中間隔、複数人、エンチャント、スキル、回復、敵の無敵時間で変化する。高速武器・範囲攻撃・魔法を含む全装備での公平性や時間は保証できない。');
console.log('\n## プレイヤー被害の比較用モデル\n\n仮にBedrockの近接強化を `base × 1.3^level + (1.3^level - 1)/0.3`、防具を1点4%軽減（0／8／20点）として計算。丸め・防具上限・魔法／独自防具・難易度倍率・耐性・エンチャント・他スクリプトは除外する。実際の数値ではない。');
console.log('\n| 効果 | 通常3の強化後 | 番人4の強化後 | 番人の被害例 防具0／8／20 |\n|---|---:|---:|---:|');
for(const [label,l] of [['なし',0],['強さI',1],['強さII',2]]){const value=b=>b*1.3**l+(1.3**l-1)/.3,v=value(4);console.log(`| ${label} | ${value(3).toFixed(2)} | ${v.toFixed(2)} | ${[0,8,20].map(a=>(v*(1-.04*a)).toFixed(2)).join(' / ')} |`);}
console.log('\n探索・標準は強さなし、強敵はI、極限はII。強敵の予告は魔法6、極限は魔法8（どちらも発動前2秒以上の視覚警告、開始者のみ、壁・第三者で遮断）。魔法は防具を貫通する可能性があり、他の軽減処理は未確定。通常敵は誰でも攻撃する。予告を回避すれば特殊攻撃は0で、全員に同じ挑戦度・同じ報酬を適用する。');
console.log('\n黒紫の刻印は探索では発動せず、標準2・強敵3・極限4の魔法ダメージ。本人が踏んでから2秒の視覚予告があり、外へ移動すると中止。他人への範囲攻撃はない。');
console.log('\n目標は極限の番人が高火力でも複数回の命中と回避を要し、探索は低火力でも追加体力や予告攻撃なしで進めること。設定値の計算検証と実機の楽しさ・妥当性は別。');
