// 天蓋戦争との橋渡し（§10.5・§10.7): 単体版（combat など）では天蓋戦争の
// スクリプトを同梱しないため、八界側で使う純粋計算だけをここに置く。
// 内容は addons/tengai/BehaviorPack/scripts/crack.js・mutant.js と同じ式——
// 片方を変えたらもう片方も変えること（tools/eol_edit.py 対象外・純粋関数）。
export const CRACK_LAWS=Object.freeze({
 ember:Object.freeze({name:'焔の層',note:'地面が熔ける。足場が減っていく'}),
 ash:Object.freeze({name:'灰の層',note:'灰の煙で視界が消える'}),
 star:Object.freeze({name:'星の層',note:'星屑が降る。光るもので読む'}),
 void:Object.freeze({name:'虚の層',note:'重力が薄い。落ちると表層へ'}),
 echo:Object.freeze({name:'残響の層',note:'敵の技が 0.5 秒遅れて再来する'}),
});
export const CRACK_ORDER=Object.freeze(['ember','ash','star','void','echo']);
export const CRACK_MAX_DEPTH=9;
export function crackFloor(seed,depth){
 const d=Math.max(0,Math.min(CRACK_MAX_DEPTH,depth|0));
 const law=CRACK_ORDER[d%CRACK_ORDER.length];
 const foes=3+Math.floor(unit(seed,'foes',d)*4)+d;
 const shards=6+d*5+Math.floor(unit(seed,'shard',d)*6);
 const boss=d>=CRACK_MAX_DEPTH;
 return {depth:d,law,foes,shards,boss,endsAtVoid:boss};
}
export const MUTANT_PREFIX=Object.freeze(['紅蓮','黒蝕','星哭','凍て甲','雷爪','虚渡','焔骨','月影','翠鱗','灰燼','氷牙','時縫']);
export const MUTANT_SUFFIX=Object.freeze(['の変異体','の残響','の歪み','の狂い','の影']);
export const MUTANT_TRAITS=Object.freeze(['三腕','鉄殻','霧鞘','焔息','時止め','吸命','分身','硬鱗','跳梁','群れ呼び']);
export const MUTANT_GIMMICKS=Object.freeze(['足場を壊す','視界を奪う','傷を癒やす','仲間を呼ぶ','技を写す','守りを砕く']);
export const MUTANT_HP_MUL=Object.freeze({min:6,max:8});
export function composeMutant(seed,baseId,serial){
 const name=`${MUTANT_PREFIX[Math.floor(unit(seed,baseId,serial,'p')*MUTANT_PREFIX.length)]}${MUTANT_SUFFIX[Math.floor(unit(seed,baseId,serial,'s')*MUTANT_SUFFIX.length)]}`;
 const trait=MUTANT_TRAITS[Math.floor(unit(seed,baseId,serial,'t')*MUTANT_TRAITS.length)];
 const gimmick=MUTANT_GIMMICKS[Math.floor(unit(seed,baseId,serial,'g')*MUTANT_GIMMICKS.length)];
 const hpMul=MUTANT_HP_MUL.min+Math.floor(unit(seed,baseId,serial,'hp')*(MUTANT_HP_MUL.max-MUTANT_HP_MUL.min+1));
 const element=['wind','mist','sand','frost','thunder','dark','sky','time','flame','star','void'][Math.floor(unit(seed,baseId,serial,'e')*11)];
 const weaknesses=[0,1,2].map(i=>['head','body','limbs'][Math.floor(unit(seed,baseId,serial,'w',i)*3)]);
 return {baseId,serial,name,trait,gimmick,hpMul,element,weaknesses,id:`mut:${baseId}:${serial}`};
}
export function mutantReward(hpMul,mode='journey'){
 const mul={journey:1,adept:1.5,finale:2}[mode]??1;
 return {shards:Math.round((60+hpMul*10)*mul),cores:1+Math.floor(hpMul/8),label:'変異の核'};
}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
