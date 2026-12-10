// Offline index of the actual data selected at runtime. The local Minecraft
// loader is needed because some existing scripts import @minecraft/server.
import fs from 'node:fs';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {WARDEN_BLADES} from '../addons/hakkai/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';
import {LEGEND_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/legend_weapons.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {authoredUltimate,individualUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate_authored.js';
import {actionManaCost} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_mana.js';
import {catalogSignatureSkill,CATALOG_SIGNATURE_IDS} from '../addons/hakkai/BehaviorPack/scripts/combat_catalog_signatures.js';
import {catalogBowSignature,BOW_SIGNATURE_IDS} from '../addons/hakkai/BehaviorPack/scripts/combat_ranged_signatures.js';
import {catalogStaffShieldSignature,STAFF_SHIELD_SIGNATURE_IDS} from '../addons/hakkai/BehaviorPack/scripts/combat_staff_shield_signatures.js';
import {handcraftedCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted.js';
import {weaponMotionId} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_motion.js';
import {rangedAirStyle} from '../addons/hakkai/BehaviorPack/scripts/combat_ranged_air_styles.js';
import {meleeAirStyle} from '../addons/hakkai/BehaviorPack/scripts/combat_melee_air_styles.js';
const kinds=['剣','斧','弓','杖','ハンマー','槍','盾','扇'],melee=['剣','斧','ハンマー','槍','扇'];
const weapons=[...catalog.filter(g=>kinds.includes(g.kind)),...WARDEN_BLADES,...ULTIMATE_WEAPONS,...LEGEND_WEAPONS];
if(weapons.length!==113)throw Error('weapon count changed');
const airShape={thrust:'突き',cleave:'払い',cross:'交叉',spin:'周囲',ring:'輪'};
const meleeAirDetails=a=>`${a.name}（${airShape[a.shape]}、水平射程${a.reach}、威力+${a.power}、最大${a.maxTargets??3}体${a.inner?`、内側${a.inner}未満は死角`:''}${a.backBonus?`、背後+${a.backBonus}`:''}${a.effect?`、${a.effect} 40tick`:''}${a.push?`、押し出し${a.push}`:''}）`;
const rows=weapons.map(g=>{
 const air=rangedAirStyle(g),meleeAir=meleeAirStyle(g);
 const spec=authoredUltimate(g);if(!spec)throw Error(`missing ultimate ${g.id}`);
 const moves=melee.includes(g.kind)?[1,2,3].map(stage=>authoredMove(g,stage)?.name??'未設定').join(' → ')+(meleeAir?` / 空中 ${meleeAirDetails(meleeAir)}`:''):catalogBowSignature(g)?`振りの射程 ${catalogBowSignature(g).trace.range} / 射撃 ${weaponMotionId(g,'shot').replace('animation.hakkai.','')} / 空中 ${air.name}（射程+${air.range}、威力+${air.bonus}${air.effect?'、'+air.effect+' '+air.duration+'tick':''}） / 光跡 ${catalogBowSignature(g).trail.particle}`:catalogStaffShieldSignature(g)?`${g.kind==='杖'?'弾':'振り'}の射程 ${catalogStaffShieldSignature(g).trace.range} / 動作 ${weaponMotionId(g,'attack').replace('animation.hakkai.','')} / 空中 ${air.name}（射程+${air.range}、威力+${air.bonus}${air.effect?'、'+air.effect+' '+air.duration+'tick':''}） / 粒子 ${catalogStaffShieldSignature(g).trace.particle}`:'既存の軌跡・個別生成モーション';
 const motion=handcraftedCombat(g)?.ultimateAnimation??(individualUltimate(g)?`action_finisher_${g.id.replace('warden_blade_','warden_')}`:weaponMotionId(g,'ultimate').replace('animation.hakkai.',''));
 const desc={fan:'前方扇',cross:'交叉',ring:'周囲・内側死角あり'}[spec.shape];
 return `| ${g.id} | ${g.label} | ${moves} | ${handcraftedCombat(g)?.skill?.name??catalogSignatureSkill(g)?.name??g.skill} | ${spec.name} | ${desc} / ${spec.range} | ${motion} | ${[1,2,3].map(n=>actionManaCost(g,n)).join('/')} |`;
});
// Derive the coverage summary from the same exact-id registry as gameplay.
const handWeapons=weapons.filter(g=>handcraftedCombat(g));
const handSeries=handWeapons.filter(g=>g.rank===1).map(g=>{
 const tiers=handWeapons.filter(x=>handcraftedCombat(x)===handcraftedCombat(g)).map(x=>({1:'I',2:'II',3:'III'})[x.rank]);
 return `${g.label.replace(/\s+I$/,'')}（${tiers.join('・')}）`;
});
const content=`# 武器別の技と動き（開発中・実機未検証）\n\n風記の武器95本＋守護獣8剣・終刻2本・伝説の銘品8本、計113本。通常近接59本は25シリーズ単位の手付け連撃・空中攻撃（同シリーズの段階で共有）と武器別の技・必殺を持ちます。武器ID別の生成アニメも残りますが、これらの近接では実行時に手付け動作を優先します。守護獣・終刻の10本に加え、通常近接${CATALOG_SIGNATURE_IDS.length}本は連撃・武器技・必殺の範囲を個別に設定。${handSeries.join("、")}の計${handWeapons.length-10}本は、シリーズ別に手付けした3段・空中衝撃・通常技・しゃがみ技・必殺・防御開始・パリィを共有します。シリーズ間の動作は別々です。守護獣8剣と終刻2武器は10本それぞれ専用の9動作と技・空中攻撃の判定を持ちます。弓・杖・盾の空中動作と有料の落下中の軌跡も15シリーズ別に設定し、強化段階で共有します。発動・安全確認などの仕組みは共通です。近接の武器技には武器攻撃値（上限40）の60%を加算し、近接連撃は二段目の基礎威力+25%、三段目+50%、三段目の命中後2秒以内の武器技は基礎威力+25%（端数は切上げ／技は丸め）です。固有武器技の範囲は属性色の点で描きますが、壁・味方を越えた命中はしません。弓${BOW_SIGNATURE_IDS.length}本は振りの範囲・装飾光跡・武器技と必殺を個別に設定。5シリーズ別に手付けした振り2種・射撃後・通常技・しゃがみ技・必殺を、同シリーズの段階で共有します。引き絞りの弦と矢は共通の4段階表示で、通常矢の挙動は変更しません。杖・盾${STAFF_SHIELD_SIGNATURE_IDS.length}本も弾・振りの射程、武器技と必殺を個別設定。杖5・盾5シリーズ別の手付け振り2種、通常技・しゃがみ技・必殺を用意し、盾は持つ手別の防御開始動作も追加。盾の防御ルールは変更していません。空中攻撃などは共通の判定基盤を共有し、完全独立の95技ではありません。手付け対象は武器ごとの打撃キーで技と必殺を判定し、中断しても消費は戻りません。その他の必殺ダメージは即時で動きとずれる可能性があります。風記の扇と夢星・星雷の剣、守護獣8剣と終刻の剣は連撃開始時にもマナを消費。その他の通常連撃は追加マナなし（武器技と必殺は別費用）。表示・操作・バランスは未検証。\n\n範囲はブロック。必殺などは3D距離、近接空中は水平距離と上下差2.25以内で判定し、前後入力で射程が変化します。ボス・友軍・壁の保護と各技のコスト制限は別途適用されます。\n\n| ID | 武器 | 通常近接の3段・その他 | 武器技 | 必殺 | 形 / 射程 | 必殺動作ID（接頭辞省略） | 連撃マナ一/二/三段 |\n|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`;
const out='docs/hakkai/武器別技と動き_開発一覧.md';
if(process.argv[2]==='--write')fs.writeFileSync(out,content);
else if(process.argv[2]==='--check'){if(!fs.existsSync(out)||fs.readFileSync(out,'utf8')!==content)throw Error('Weapon index stale');}
else throw Error('Pass --write or --check');
console.log('113 weapon entries; descriptive index, client behavior unverified');
