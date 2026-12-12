// 八界の敵の全面強化（§14.2): 守護獣 8 体の行動追加・管理者/巨像の多形態・
// 強敵 foe の種個性行動。火力は「学べば勝てる」の範囲で引き上げる。
// 純粋モジュール: 形態・行動の選択と倍率（ランタイムがエフェクトと攻撃に適用）。
export const GUARDIAN_ACTIONS=Object.freeze({
 0:Object.freeze({element:'wind',actions:Object.freeze(['wind_updraft','feather_barrage','twin_gust'])}),
 1:Object.freeze({element:'mist',actions:Object.freeze(['mistveil','tide_pulse','drown_choir'])}),
 2:Object.freeze({element:'sand',actions:Object.freeze(['sandshroud','dune_surge','glass_storm'])}),
 3:Object.freeze({element:'frost',actions:Object.freeze(['frost_ring','mirror_ice','avalanche_step'])}),
 4:Object.freeze({element:'thunder',actions:Object.freeze(['magnet_pull','chain_arc','thunder_step'])}),
 5:Object.freeze({element:'dark',actions:Object.freeze(['shadow_drain','crystal_cage','echo_wave'])}),
 6:Object.freeze({element:'sky',actions:Object.freeze(['cloud_dive','gust_shear','float_burst'])}),
 7:Object.freeze({element:'time',actions:Object.freeze(['tick_delay','reverse_step','second_hand'])}),
});
export const GUARDIAN_HP=Object.freeze({old:800,new:1500});
export const GUARDIAN_ATK=Object.freeze({old:3,new:5});
export const WARDEN_STAGES=3,COLOSSUS_STAGES=2;
export const WARDEN_HP=Object.freeze({old:5000,new:6800}),COLOSSUS_HP=Object.freeze({old:1800,new:2600});
// 守護獣の新行動: 属性連携（近くの同属性 foe を呼ぶ）＋フェーズ（HP 3 段階）。
export function guardianPlan(index,hpFrac,seed){
 const set=GUARDIAN_ACTIONS[Math.max(0,Math.min(7,index|0))]??GUARDIAN_ACTIONS[0];
 const stage=hpFrac>2/3?0:hpFrac>1/3?1:2;
 const action=set.actions[(stage+Math.floor(unit(seed,index,stage)*set.actions.length))%set.actions.length];
 return {stage,action,element:set.element,callAllies:stage>=1,stageName:['序','怒','終'][stage]};
}
// 管理者・巨像の形態（§19.1 のボスバーと接続）。
export function bossPlan(hpFrac,stages){
 const f=Math.max(0,Math.min(1,hpFrac));
 let stage=0;const step=1/Math.max(1,stages);
 while(stage<stages-1&&f<=1-step*(stage+1))stage++;
 return {stage:stage,stages:stages,stageName:['第一形態','第二形態','第三形態'][stage]??'最終形態'};
}
// 強敵 foe の種個性行動（既存 talent の拡張): model ごとの追加手。
export const FOE_EXTRA=Object.freeze({
 brute:Object.freeze({extra:'ground_slam',note:'踏み込んだ後、地面を叩き割る'}),
 bug:Object.freeze({extra:'shell_burrow',note:'殻に潜って傷を 1 回だけ受ける'}),
 fox:Object.freeze({extra:'flank_dart',note:'横に跳んで背後を取る'}),
 bird:Object.freeze({extra:'sky_dive',note:'上昇してから急降下する'}),
 spider:Object.freeze({extra:'web_anchor',note:'糸で足場を固定して引く'}),
 hare:Object.freeze({extra:'echo_hop',note:'小さく跳ねて弾を避ける'}),
});
export function foePlan(model,talented,seed){
 const f=FOE_EXTRA[model];if(!f)return undefined;
 const use=f.talented??true;
 return {...f,use,roll:unit(seed,model,'roll')};
}
// 学べば勝てる範囲の上限監査（§10.11): 敵の火力が上限を超えたら壊れる。
export const FOE_DAMAGE_CAP=8;
export function auditFoeDamage(dmg){return Math.min(FOE_DAMAGE_CAP,Math.max(1,dmg|0));}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
