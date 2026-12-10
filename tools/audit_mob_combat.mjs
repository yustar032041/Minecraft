// Static inventory only: an animation alias or AI component does not prove
// runtime visibility, timing, geometry rendering, or multiplayer behavior.
import fs from 'node:fs';
import path from 'node:path';
import {mobContent} from '../addons/hakkai/BehaviorPack/scripts/mob_content.js';
const root=path.resolve('addons/hakkai'),bp=path.join(root,'BehaviorPack'),rp=path.join(root,'ResourcePack');
const out='docs/hakkai/追加MOB攻撃演出の棚卸し.md';
const langs=new Map(fs.readFileSync(path.join(rp,'texts/ja_JP.lang'),'utf8').split(/\r?\n/).flatMap(line=>{
 const m=/^entity\.(hakkai:[^=]+)\.name=(.*)$/.exec(line);return m?[[m[1],m[2]]]:[];
}));
// Eight non-living warden blades are inventoried in their dedicated tests.
const skip=new Set(['hakkai:time_train','hakkai:shore_ferry','hakkai:water_skiff','hakkai:war_mech','hakkai:war_sentry','hakkai:kinetic_visual','hakkai:vessel_block',...Array.from({length:8},(_,i)=>`hakkai:warden_sword_${i}`)]);
const animationIds=new Set();for(const f of fs.readdirSync(path.join(rp,'animations')).filter(x=>x.endsWith('.json'))){
 const j=JSON.parse(fs.readFileSync(path.join(rp,'animations',f),'utf8'));for(const id of Object.keys(j.animations??{}))animationIds.add(id);
}
const visualKeys=new Set(['keeper_cast_windup','keeper_cast_strike','creature_windup','creature_strike','native_contact','talent_windup','talent_strike','chief_impact_windup','chief_impact_strike','chief_moon_windup','chief_moon_strike','chief_mist_windup','chief_mist_strike','guardian_brace_windup','guardian_brace_strike','guardian_lunge_windup','guardian_lunge_strike','guardian_cast_windup','guardian_cast_strike','patrol_strike','patrol_cast','patrol_shot','eclipse_cleave_windup','eclipse_cleave_strike','eclipse_cleave_contact','eclipse_cast_windup','eclipse_cast_strike','eclipse_wave_windup','eclipse_wave_strike','warning','slash','sky_cast','slam','thunder_cast','moon_cast']);
function scriptRoute(id,profile){
 if(profile){const kind=profile.temper==='hostile'?'敵対：固有技':profile.temper==='neutral'?'中立：支援行動':'受動：逃走行動';return `${kind} ${profile.talent}・型${profile.variant}（mob_system）`;}
 if(/^hakkai:king_guardian_[0-7]$/.test(id))return '八界王の特別守護獣・固有技（guardian_boss）';
 if(/^hakkai:guardian_[0-7]$/.test(id))return '守護獣の固有技（guardian_boss）';
 if(/^hakkai:ender_[0-7]$/.test(id))return '界渡りの固有技（realm_ender）';
 if(/^hakkai:depths_(entrance_warden|corridor_stalker|abyss_guardian)$/.test(id))return '地下遠征の専用近接AI・予告付き単体攻撃（kingdom_depths）';
 if(['hakkai:plague_revenant','hakkai:ash_stalker','hakkai:blight_captain'].includes(id))return '疫禍・亡者軍の近接AI、毒は疫禍のみ（village_war）';
 if(id==='hakkai:fushi_chief')return 'チーフの固有技・突進／月光の弾（fushi_system／fushi_chief_charge／fushi_moon_projectile）';
 if(id==='hakkai:eclipse_colossus')return '八界王の固有技（mob_system）';
 if(/^hakkai:keeper_[0-9]$/.test(id))return '大建造物の主・予兆付きの特技2つと怒り（structure_bosses）';
 if(/^hakkai:titan_lord_\d+$/.test(id))return '超大建造物の主・予兆付きの特技3つと怒り・最後の力（titan_bosses）';
 if(/^hakkai:titan_guard_\d+$/.test(id))return '超大建造物の配下・近接（titan_bosses）';
 if(id==='hakkai:time_warden')return '管理者の固有技（warden_boss 他）';
 if(id==='hakkai:village_mage')return '見回り魔法（main）';
 if(id==='hakkai:kingdom_merchant')return '非戦闘の期間限定商人（kingdom_merchant_visit）';
 if(id==='hakkai:fushi')return '個別攻撃コードを未確認';
 if(id==='hakkai:war_duelist')return '武人の型・構え／中断／弾き／体幹／防御／足さばき（war_duelist）';
 if(id==='hakkai:village_watch')return '接触後演出（mob_attack_visuals）';
 if(id==='hakkai:village_archer')return 'バニラ矢・衝突後演出（mob_attack_visuals）';
 throw Error(`Unclassified entity ${id}`);
}
const rows=[],stats={entities:0,melee:0,ranged:0,profiles:0,hostile:0,neutral:0,passive:0,aliasesMissing:0};
for(const f of fs.readdirSync(path.join(bp,'entities')).filter(x=>x.endsWith('.json')).sort()){
 const e=JSON.parse(fs.readFileSync(path.join(bp,'entities',f),'utf8'))['minecraft:entity'],id=e.description.identifier;
 if(skip.has(id))continue;
 const componentSets=[e.components??{},...Object.values(e.component_groups??{})],keys=new Set(componentSets.flatMap(o=>Object.keys(o)));
 const melee=keys.has('minecraft:behavior.melee_attack')||keys.has('minecraft:behavior.delayed_attack');
 const ranged=keys.has('minecraft:behavior.ranged_attack')||keys.has('minecraft:behavior.fire_at_target');
 const native=[melee?'近接':'',ranged?'遠隔':''].filter(Boolean).join('・')||'定義なし';
 if(id==='minecraft:player')continue; // vanilla player override (gun state properties)
 const clientPath=path.join(rp,'entity',f.replace(/\.json$/,'.entity.json'));
 const client=JSON.parse(fs.readFileSync(clientPath,'utf8'))['minecraft:client_entity'].description;
 const aliases=Object.entries(client.animations??{}).filter(([k])=>visualKeys.has(k));
 const missing=aliases.filter(([,v])=>!animationIds.has(v));
 const profile=mobContent.get(id);stats.entities++;stats.melee+=Number(melee);stats.ranged+=Number(ranged);stats.aliasesMissing+=missing.length;
 if(profile){stats.profiles++;stats[profile.temper]++;}
 rows.push(`| ${id} | ${(langs.get(id)??profile?.name??'名称未確認').replaceAll('|','／')} | ${native} | ${scriptRoute(id,profile)} | ${aliases.map(([k])=>k).join('、')||'該当別名なし'}${missing.length?'（参照先未発見）':''} |`);
}
if(stats.entities!==217||stats.profiles!==120||stats.aliasesMissing)throw Error(`Unexpected audit input: ${JSON.stringify(stats)}`);
const text=`# 追加MOBの攻撃経路・演出の静的棚卸し\n\n生成：\`node --experimental-default-type=module tools/audit_mob_combat.mjs\`（\`--check\`で再照合）。JSON、プロフィール、既知のスクリプト分類とクライアントの**別名の存在**を列挙したものです。攻撃可能・発生条件・警告と実ダメージの一致、アニメーションが動くこと、ビジュアル品質や端末・マルチ負荷を証明しません。別名なしも演出なしとは限らず、属性の動的参照・別アニメ・パーティクルや内部挙動は個別確認が必要です。バニラMOB・乗り物3種・支援ロボット1種・描画専用1種・管理者の非生物8剣は除外。8剣は専用検査を参照。\n\n対象 ${stats.entities} 種。定義内に近接AI ${stats.melee} 種、遠隔AI ${stats.ranged} 種（条件付きコンポーネントを含み、両方あり得る）。120種プロフィールの内訳：敵対 ${stats.hostile}、中立 ${stats.neutral}、受動 ${stats.passive}。\n\n- 敵対104種の固有技に構えと系統別の粒子を追加。敵96種の補助関節または胴・頭の仮動作と八界王3系統の専用動作も追加し、見回り2種の近接命中に粒子を追加。近接、波動、移動弾はそれぞれ別の命中検査を使う。実機の見え方は未確認。\n- 八界王の大きな予告輪は半径ごと16〜48点にし、途中で生成に失敗した攻撃は中止。点線の見え方や粒子負荷は実機未確認。\n- 敵対104プロフィールは足元予告を使わない。32種は近接／防御、7種は個体別の移動する波、残り65種は遮蔽物で止まる移動弾。通常／特殊守護獣は界ごとの扇・双閃・直線・十字などの移動波。界渡り8種は界別ワープと軌道の異なる移動弾。FUSHIチーフは足場を検査した体当たり、月光の弾、自身中心の霧を使用。八界王本体の既存技には旧予告が残る。通常近接は被接触位置に小粒子、八界王の通常近接はエンジン近接を外し、予告輪と2秒の構えを持つスクリプト攻撃に変更。ほかの接触後演出は事前予告ではなく、すべて実機未確認。\n- 120種のうち敵対種の固有技はスクリプトの構え・発動。敵対104種の攻撃・構えは突進・防御・放出の3系統と体の形4系統を組み合わせた動作を試作（補助関節を含む動作）、近接は接触後の演出。中立／受動の支援・逃走は攻撃を追加しない。エンジン近接の**事前予告**にはなっていない。\n- 見回りの見張り・魔法使いは近接接触後、魔法使いは構えの後に遮断可能な移動弾を使う。弓兵は遠隔AIの\`swing\`と\`variable.attack_time\`で発射に連動する動作と、発射元が確認できるバニラ矢の衝突後粒子を試作。いずれも描画・同期・予告は実機未検証。\n- 通常守護獣8種と八界王の特別守護獣8種の3技には防御・突進・放出の構えと、界ごと・通常／特殊ごとに異なる形で広がる移動波を使用。界渡りには界別の発動粒子も試作。空の守護獣は翼、残りは4本脚を動かす。界渡り8種の歩行・構え・反撃も各個体の骨に移植。FUSHIチーフ、八界王、時空の管理者の技は別実装。各種・各技・表示・命中範囲・妨害や遮蔽物・複数人などの条件は模擬検査済みで、実機では未確認。\n- 参照：Microsoft公式 [遠隔攻撃AIの swing](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/entityreference/examples/entitygoals/minecraftbehavior_ranged_attack?view=minecraft-bedrock-stable) は射撃時の振り動作、[Molang解説](https://learn.microsoft.com/en-us/minecraft/creator/documents/molang/practical-molang?view=minecraft-bedrock-stable) は variable.attack_time を使った攻撃アニメを説明。バージョン・実描画は実機確認が必要。\n- MOB高画質化の対象判断や画像そのものを個別確認した証明ではない。承認済みのテクスチャは維持し、FUSHI関連も作業対象。管理者の攻撃動作は別の検査も参照。\n\n| ID | 名称 | エンジンAIの定義 | 既知のスクリプト経路 | クライアント別名（存在のみ） |\n|---|---|---|---|---|\n${rows.join('\n')}\n`;
if(process.argv.includes('--check')){
 if(!fs.existsSync(out)||fs.readFileSync(out,'utf8')!==text){console.error(`${out} is out of date`);process.exit(1)}
 console.log(`Combat inventory matches: ${stats.entities} entities; static evidence only`);
}else{fs.writeFileSync(out,text);console.log(`Wrote ${out}: ${JSON.stringify(stats)}`);}
