// 技の「特徴」（Epic Fight 風の細かな個性）。
// プレイヤーの近接技（通常の3段連撃105種・武器技30種）のひとつひとつに2〜3個の特徴を付ける。
// 武器技は手で指定し、通常連撃は形・溜め・効果などの性質と武器の系統から決める（同じ技名なら同じ特徴）。
// ここは純関数だけ。効果を世界に及ぼすのは combat_action.js。
const F=Object.freeze;
export const TRAITS=F({
 swift:F({name:'迅速',desc:'当てると1秒間、足が速くなる'}),
 heavy:F({name:'重撃',desc:'体幹を1.6倍削る'}),
 armor:F({name:'強靭',desc:'技の間は自分の体幹が削れにくく、受けるダメージ2割減'}),
 pierce:F({name:'貫通',desc:'当たる数+4。武人の盾を貫く'}),
 guardcrush:F({name:'崩し',desc:'体幹を1.3倍削り、構えた盾やガードを崩す'}),
 bleed:F({name:'出血',desc:'当てた後、1秒ごとに3回追加ダメージ'}),
 stun:F({name:'昏倒',desc:'当てた敵を1.2秒ほぼ動けなくする（大ボス以外）'}),
 execute:F({name:'介錯',desc:'体力35%未満の敵に1.5倍'}),
 counter:F({name:'返し',desc:'2秒以内に攻撃を受けていたら1.4倍'}),
 evade:F({name:'見切り',desc:'構えの間、攻撃をすり抜ける'}),
 drain:F({name:'吸精',desc:'与えたダメージの1割を回復（1回最大3）'}),
 sunder:F({name:'鎧砕き',desc:'5秒間、その敵への全ダメージ+15%'}),
 wind:F({name:'風圧',desc:'敵を大きく押し出す（大ボス以外）'}),
 crit:F({name:'会心',desc:'怯んだ・鈍った・体勢の崩れた敵に1.3倍'}),
 refund:F({name:'呼吸',desc:'当てるとスタミナが4戻る'}),
 launch:F({name:'打ち上げ',desc:'敵を宙に浮かせる'}),
 sweep:F({name:'薙ぎ',desc:'当たる数+2'}),
 chase:F({name:'追撃',desc:'宙に浮いた敵に1.35倍'})
});
// 武人（敵）の技の特徴。プレイヤー側の対処が変わる。
export const FOE_TRAITS=F({
 unblockable:F({name:'危',desc:'ガード・盾・弾き不可。回避するしかない'}),
 feint:F({name:'溜め外し',desc:'構えを長く溜めて、タイミングをずらす'}),
 tracking:F({name:'追尾',desc:'一撃ごとにこちらへ向き直る'}),
 thrust:F({name:'突き',desc:'弾くと「見切り」で長く崩れる'}),
 low:F({name:'下段',desc:'跳べばかわせる'}),
 quick:F({name:'速攻',desc:'構えが短い'}),
 heavy:F({name:'重撃',desc:'こちらの体幹を2倍削る'}),
 guardbreak:F({name:'崩し',desc:'ガードの上から体幹を3倍削る'}),
 armor:F({name:'強靭',desc:'技の途中で怯まない'}),
 bleed:F({name:'出血',desc:'当たると追加ダメージが続く'}),
 stagger:F({name:'足止め',desc:'当たると動きが鈍る'}),
 knock:F({name:'吹き飛ばし',desc:'大きく押し飛ばされる'}),
 crit:F({name:'会心',desc:'1.5倍の一撃'}),
 buff:F({name:'鼓舞',desc:'周りの武人を強くする'}),
 combo:F({name:'連撃',desc:'続けて何度も斬りつける'}),
 ranged:F({name:'遠間',desc:'離れていても届く'}),
 riposte:F({name:'見切り構え',desc:'構えに打ち込むと受け流して斬り返す。待つか、崩しで破る'})
});
// 武器技は名前ごとに手で決める（combat_arts.js の30技）。
export const ART_TRAITS=F({
 '疾風突き':['pierce','swift','evade'],'返し十字':['bleed','counter'],
 '居合・抜き打ち':['counter','crit','evade'],'燕返し':['swift','bleed'],
 '昇竜斬り':['launch','evade'],'落鳳':['chase','stun'],
 '猪突割り':['armor','guardcrush'],'大車輪':['sweep','armor','sunder'],
 '兜割り':['heavy','guardcrush','sunder'],'追い打ち':['execute','swift'],
 '斬り上げ':['launch','sunder'],'叩き落とし':['chase','heavy'],
 '流星突き':['pierce','swift'],'石突き返し':['evade','wind'],
 '足払い':['stun','sweep'],'三段突き':['pierce','bleed'],
 '天突き':['launch','pierce'],'槍雨':['chase','sweep'],
 '突貫':['armor','wind','stun'],'振り抜き':['heavy','guardcrush'],
 '地割れ':['armor','stun','sweep'],'余震':['stun','refund'],
 '打ち上げ':['launch','heavy'],'隕石落とし':['chase','execute','guardcrush'],
 '旋風駆け':['evade','wind'],'風刃':['pierce','crit'],
 '風壁':['wind','sunder','evade'],'鎌鼬':['bleed','drain'],
 '竜巻上げ':['launch','drain'],'下降気流':['chase','wind']
});
// 武器の系統ごとの持ち味（通常連撃の3つ目の特徴を名前から選ぶ候補）。
export const KIND_POOL=F({
 '剣':F(['bleed','counter','evade','crit','swift']),
 '斧':F(['sunder','guardcrush','heavy','execute','armor']),
 '槍':F(['pierce','chase','swift','evade','counter']),
 'ハンマー':F(['stun','armor','heavy','guardcrush','wind']),
 '扇':F(['wind','drain','swift','bleed','evade'])
});
function hash(text){let h=2166136261;for(const ch of String(text)){h^=ch.codePointAt(0);h=Math.imul(h,16777619)>>>0;}return h;}
// 技の性質から読み取れる特徴（優先順）。
function featureTraits(move,kind,stage){
 const out=[];const add=t=>{if(!out.includes(t))out.push(t);};
 if(move.lift)add('launch');
 if(move.shape==='thrust')add('pierce');
 if(move.shape==='cross')add('bleed');
 if(move.effect==='slowness')add('stun');
 if(move.effect==='weakness')add('sunder');
 if(Number.isFinite(move.push)&&move.push>=1)add('wind');
 if(move.backBonus)add('crit');
 if(Number.isFinite(move.hop)&&move.hop>=.2)add('chase');
 if(Number.isFinite(move.windup)&&move.windup<=3)add('swift');
 if(Number.isFinite(move.windup)&&move.windup>=7)add('heavy');
 if(Number.isFinite(move.power)&&move.power>=5)add('guardcrush');
 if(stage===3&&['斧','ハンマー'].includes(kind))add('armor');
 if(Array.isArray(move.pulses)&&move.pulses.length>=2)add('refund');
 if(move.shape==='spin'||move.shape==='ring')add('sweep');
 return out;
}
// 技の特徴（2〜3個）。art は武器技か（名前で表を引く）。
export function moveTraits(move,g,stage,art=false){
 if(!move)return [];
 if(art||ART_TRAITS[move.name])return [...(ART_TRAITS[move.name]??featureTraits(move,g?.kind,stage).slice(0,2))];
 const out=featureTraits(move,g?.kind,stage).slice(0,2);
 const pool=KIND_POOL[g?.kind]??KIND_POOL['剣'];
 // 同じ系列（「潮土・」など）の3段は、候補を1つずつずらして選ぶので段ごとに違う特徴になりやすい。
 const series=typeof move.name==='string'&&move.name.includes('・')?move.name.split('・')[0]:(g?.id??move.name??'');
 let i=(hash(series)+(stage||1)-1)%pool.length;
 while(out.length<3){const t=pool[i%pool.length];if(!out.includes(t))out.push(t);i++;}
 return out;
}
export const traitNames=traits=>(traits??[]).map(t=>TRAITS[t]?.name??FOE_TRAITS[t]?.name??t);
export const traitLabel=traits=>traits?.length?`§7［${traitNames(traits).join('・')}］`:'';
// 構えと隙は各技の手付けの値をそのまま使う（特徴では変えない）。
export function traitTiming({windup,recovery}){return {windup,recovery};}
// 1回の命中のダメージ倍率と、出た効果の名前。
export function traitDamageScale(traits,{hpRatio=1,airborne=false,staggered=false,recentlyHurt=false,sundered=false}={}){
 let k=1;const tags=[];
 if(traits.includes('execute')&&hpRatio<.35){k*=1.5;tags.push('介錯');}
 if(traits.includes('chase')&&airborne){k*=1.35;tags.push('追撃');}
 if(traits.includes('crit')&&staggered){k*=1.3;tags.push('会心');}
 if(traits.includes('counter')&&recentlyHurt){k*=1.4;tags.push('返し');}
 if(sundered){k*=1.15;tags.push('鎧砕き');}
 return {scale:Math.min(2.2,k),tags};
}
export function traitPoiseScale(traits){
 let k=1;if(traits.includes('heavy'))k*=1.6;if(traits.includes('guardcrush'))k*=1.3;if(traits.includes('stun'))k*=1.2;
 return k;
}
export function traitTargetBonus(traits){return (traits.includes('pierce')?4:0)+(traits.includes('sweep')?2:0);}
// ガイド用：特徴の一覧（1行ずつ）。
export function traitGuideLines(){return Object.values(TRAITS).map(t=>`${t.name}：${t.desc}`);}
export function foeTraitGuideLines(){return Object.values(FOE_TRAITS).map(t=>`${t.name}：${t.desc}`);}
