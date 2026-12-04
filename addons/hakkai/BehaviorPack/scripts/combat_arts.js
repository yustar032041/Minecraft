import {tuneArt} from './combat_weapon_tuning.js';
// 武器技（Epic Fight 風の入力派生）。
// ・ダッシュ中に攻撃 → 突進技（dash）
// ・構え（しゃがみ）中に攻撃 → 構え技（low）
// ・ジャンプの上昇中に攻撃 → 昇り技（rise）
// ・技の隙が終わった直後（0.5秒以内）にもう一度攻撃 → 派生技（follow）
// 技ごとに独立したクールタイムを持つ。派生技はクールタイムなし。
// 各 move のフィールドは combat_action.js の move と同じ意味。
// 追加フィールド：cost（スタミナ）、cooldown（tick）、stage（威力計算の段）、
// chain（技の後に通常連撃を何段目から続けるか。3なら連撃終了）、lift（打ち上げ）。
const F=Object.freeze;
const art=(o)=>F({stepDirection:'forward',maxTargets:4,...o,follow:o.follow?F({maxTargets:5,cost:8,...o.follow}):undefined});
export const ART_SLOTS=F(['dash','low','rise']);
export const ART_SLOT_NAMES=F({dash:'突進技',low:'構え技',rise:'昇り技',follow:'派生技'});
export const ARTS=F({
 '剣':F({
  dash:art({name:'疾風突き',shape:'thrust',reach:5.6,windup:3,recovery:16,pulses:[0,3],power:4,move:.8,hop:.05,push:.6,cost:10,cooldown:60,stage:2,chain:1,handAnimation:'art_dash_thrust',
   follow:{name:'返し十字',shape:'cross',reach:4,windup:3,recovery:14,pulses:[0,3],power:5,stage:3,chain:2,handAnimation:'art_follow_x'}}),
  low:art({name:'居合・抜き打ち',shape:'cleave',reach:4.6,windup:9,recovery:17,power:10,backBonus:6,cost:12,cooldown:100,stage:3,chain:1,move:.3,handAnimation:'art_iai',
   follow:{name:'燕返し',shape:'spin',reach:4,windup:4,recovery:16,pulses:[0,4],power:6,stage:3,chain:3,handAnimation:'art_spin_2'}}),
  rise:art({name:'昇竜斬り',shape:'cleave',reach:3.8,windup:2,recovery:14,power:4,lift:.55,cost:9,cooldown:70,stage:2,chain:1,stepDirection:undefined,handAnimation:'art_rising',
   follow:{name:'落鳳',shape:'ring',reach:3.6,windup:5,recovery:16,power:6,effect:'slowness',stage:3,chain:3,handAnimation:'art_overhead'}})
 }),
 '斧':F({
  dash:art({name:'猪突割り',shape:'cleave',reach:4.2,windup:5,recovery:18,power:6,move:.75,push:1,cost:12,cooldown:80,stage:2,chain:1,handAnimation:'art_dash_cleave',
   follow:{name:'大車輪',shape:'spin',reach:4,windup:5,recovery:21,pulses:[0,4,8],power:3,stage:3,chain:3,handAnimation:'art_spin_2'}}),
  low:art({name:'兜割り',shape:'cleave',reach:3.8,windup:12,recovery:20,pulses:[0,2],power:14,effect:'slowness',push:.2,cost:14,cooldown:120,stage:3,chain:3,move:.25,handAnimation:'art_overhead',
   pulseGeometry:[{shape:'cleave'},{shape:'ring',reach:3.2,inner:0}],
   follow:{name:'追い打ち',shape:'thrust',reach:3.4,windup:3,recovery:13,power:6,stage:2,chain:2,handAnimation:'art_dash_thrust'}}),
  rise:art({name:'斬り上げ',shape:'cleave',reach:3.6,windup:3,recovery:16,power:5,lift:.7,cost:10,cooldown:80,stage:2,chain:1,stepDirection:undefined,handAnimation:'art_rising',
   follow:{name:'叩き落とし',shape:'ring',reach:3.4,windup:5,recovery:18,power:8,push:.9,stage:3,chain:3,handAnimation:'art_overhead'}})
 }),
 '槍':F({
  dash:art({name:'流星突き',shape:'thrust',reach:7,windup:3,recovery:16,pulses:[0,2,4],power:2,move:.9,cost:10,cooldown:70,stage:2,chain:1,handAnimation:'art_dash_thrust',
   follow:{name:'石突き返し',shape:'cleave',reach:3,angle:Math.PI,windup:2,recovery:12,power:5,push:.8,stage:2,chain:2,stepDirection:'back',move:.3,handAnimation:'action_retreat'}}),
  low:art({name:'足払い',shape:'ring',reach:4.8,inner:.5,windup:6,recovery:16,power:3,effect:'slowness',push:.3,cost:10,cooldown:90,stage:2,chain:1,stepDirection:undefined,handAnimation:'art_sweep_low',
   follow:{name:'三段突き',shape:'thrust',reach:6,windup:3,recovery:17,pulses:[0,3,6],power:2,stage:3,chain:3,handAnimation:'action_lunge'}}),
  rise:art({name:'天突き',shape:'thrust',reach:5,windup:2,recovery:14,power:4,lift:.6,cost:9,cooldown:70,stage:2,chain:1,stepDirection:undefined,handAnimation:'art_rising',
   follow:{name:'槍雨',shape:'ring',reach:4,windup:4,recovery:17,pulses:[0,3],power:3,effect:'slowness',stage:3,chain:3,handAnimation:'art_overhead'}})
 }),
 'ハンマー':F({
  dash:art({name:'突貫',shape:'thrust',reach:3.2,windup:2,recovery:18,power:4,move:1,push:1.6,effect:'slowness',cost:12,cooldown:90,stage:2,chain:1,handAnimation:'art_charge_shoulder',
   follow:{name:'振り抜き',shape:'cleave',reach:4,windup:4,recovery:18,power:10,push:1.2,stage:3,chain:3,handAnimation:'art_dash_cleave'}}),
  low:art({name:'地割れ',shape:'ring',reach:2.5,windup:12,recovery:24,pulses:[0,3,6],power:8,cost:15,cooldown:140,stage:3,chain:3,stepDirection:undefined,maxTargets:8,handAnimation:'art_overhead',
   pulseGeometry:[{shape:'ring',reach:2.5,inner:0},{shape:'ring',reach:4,inner:2},{shape:'ring',reach:5.5,inner:3.5}],
   follow:{name:'余震',shape:'ring',reach:3.5,windup:4,recovery:16,power:6,stage:2,chain:3,handAnimation:'action_spin'}}),
  rise:art({name:'打ち上げ',shape:'cleave',reach:3.4,windup:3,recovery:17,power:6,lift:.9,cost:11,cooldown:90,stage:2,chain:1,stepDirection:undefined,handAnimation:'art_rising',
   follow:{name:'隕石落とし',shape:'ring',reach:4.2,windup:6,recovery:20,power:12,push:.8,stage:3,chain:3,handAnimation:'art_overhead'}})
 }),
 '扇':F({
  dash:art({name:'旋風駆け',shape:'spin',reach:4,windup:3,recovery:16,pulses:[0,3],power:2,move:.85,push:.8,cost:9,cooldown:60,stage:2,chain:1,handAnimation:'art_spin_2',
   follow:{name:'風刃',shape:'thrust',reach:7,windup:3,recovery:14,power:6,stage:3,chain:2,handAnimation:'art_fan_gale'}}),
  low:art({name:'風壁',shape:'ring',reach:4.5,windup:5,recovery:16,power:2,push:1.8,effect:'weakness',cost:10,cooldown:100,stage:2,chain:1,stepDirection:undefined,maxTargets:8,handAnimation:'art_fan_gale',
   follow:{name:'鎌鼬',shape:'cross',reach:5,windup:3,recovery:15,pulses:[0,3],power:5,stage:3,chain:3,handAnimation:'art_follow_x'}}),
  rise:art({name:'竜巻上げ',shape:'spin',reach:3.6,windup:3,recovery:15,power:3,lift:.8,cost:9,cooldown:70,stage:2,chain:1,stepDirection:undefined,handAnimation:'art_rising',
   follow:{name:'下降気流',shape:'ring',reach:4,windup:4,recovery:16,power:7,push:1,stage:3,chain:3,handAnimation:'art_overhead'}})
 })
});
// 位階の高い武器ほど技の回転が速い（位階2で1割、3で2割短縮）。
export function artCooldown(g,slot){
 const a=artMove(g,slot);if(!a)return 0;
 const rank=Number.isFinite(g?.rank)?Math.max(1,Math.min(3,Math.floor(g.rank))):1;
 return Math.round(a.cooldown*(1-(rank-1)*.1));
}
// 武器ごとの個別調整（得意技・苦手技）を通した技。
export const artMove=(g,slot)=>tuneArt(g,slot,ARTS[g?.kind]?.[slot]);
// 入力状態から技の種類を選ぶ。純関数（テスト用）。
export function chooseArtSlot({onGround,sprinting,sneaking,velocityY,aerial,hoppingChain}){
 if(aerial||hoppingChain)return undefined;
 if(onGround&&sprinting&&!sneaking)return 'dash';
 if(onGround&&sneaking)return 'low';
 if(!onGround&&Number.isFinite(velocityY)&&velocityY>.05)return 'rise';
 return undefined;
}
// クールタイム表示（HUD）。ready は slot→準備完了 tick。
export function artCooldownText(ready,t){
 if(!ready)return '';
 const parts=[];
 for(const slot of ART_SLOTS){const at=ready[slot];if(Number.isFinite(at)&&at>t)parts.push(`${ART_SLOT_NAMES[slot]}${((at-t)/20).toFixed(1)}秒`);}
 return parts.length?`§7技の再使用：${parts.join('・')}`:'';
}
// ガイド用の一覧。
export function artGuideLines(){
 const lines=[];
 for(const [kind,set] of Object.entries(ARTS)){
  lines.push(`§6${kind}§r`);
  for(const slot of ART_SLOTS){const a=set[slot];lines.push(` ${ART_SLOT_NAMES[slot]}「${a.name}」→ 派生「${a.follow.name}」 §7(再使用${(a.cooldown/20).toFixed(1)}秒・スタミナ${a.cost})§r`);}
 }
 return lines;
}
// 装備の詳細画面：この武器で出せる3つの技（得意技は速く重い・苦手技は少し重い）。
export function weaponArtLines(g){
 if(!ARTS[g?.kind])return [];
 return ART_SLOTS.map(slot=>{const a=artMove(g,slot);if(!a)return '';
  const tag=a.favored?'§a得意§r ':a.weak?'§7苦手§r ':'';
  return `${tag}${ART_SLOT_NAMES[slot]}「${a.name}」威力${(a.power??0)>=0?'+':''}${a.power??0}・構え${(a.windup/20).toFixed(2)}秒・再使用${(artCooldown(g,slot)/20).toFixed(1)}秒・スタミナ${a.cost} → 派生「${a.follow?.name??'—'}」`;}).filter(Boolean);
}
