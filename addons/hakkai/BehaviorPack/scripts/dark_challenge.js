// A voluntary encounter setting, not an inference from gear, damage, health
// or player count. The person who starts a fight chooses for the whole fight;
// everyone gets the same progress and rewards regardless of the setting.
export const DARK_CHALLENGE_KEY='hakkai:dark_challenge_v1';
export const DARK_CHALLENGES=Object.freeze([
 Object.freeze({name:'探索',description:'敵の数を抑え、追加強化・特殊攻撃なし。地下で自分が起こす自然の敵湧きを抑制。他の人や既存の敵は別。'}),
 Object.freeze({name:'標準',description:'敵の体力が危険度に応じて少し上昇。光を見て避ける危険な刻印あり。'}),
 Object.freeze({name:'強敵',description:'敵が増え体力と攻撃力が上昇。開始者を狙う予告付き魔法攻撃あり。'}),
 Object.freeze({name:'極限',description:'さらに高い体力・耐性。開始者を狙う予告付き魔法攻撃あり。長期戦向け。'})
]);
export function readDarkChallenge(p){
 const raw=p.getDynamicProperty(DARK_CHALLENGE_KEY);
 // A damaged setting must not silently force the highest challenge.
 return Number.isInteger(raw)&&raw>=0&&raw<DARK_CHALLENGES.length?raw:1;
}
export function darkBattleProfile(level,depth,finale){
 if(!Number.isInteger(level)||level<0||level>=DARK_CHALLENGES.length||!Number.isSafeInteger(depth)||depth<1)throw Error('invalid dark battle profile');
 const base=3+Math.min(3,Math.floor((depth-1)/5))+(finale?1:0);
 if(level===0)return {pending:finale?3:2,health:-1,eliteHealth:-1,strength:-1,resistance:-1,attack:-1};
 // The controlled encounter enemies have exactly 20 base health in their
 // definitions. Health Boost adds four per effect level (amplifier + 1).
 // Keep melee strength capped: Bedrock's scaling is not Java's +3/level.
 const step=Math.min(3,Math.floor((depth-1)/8));
 if(level===1)return {pending:base,health:step?step-1:-1,eliteHealth:4+step,strength:-1,resistance:-1,attack:-1};
 if(level===2)return {pending:Math.min(9,base+1),health:14,eliteHealth:34,strength:0,resistance:-1,attack:1};
 return {pending:Math.min(10,base+2),health:39,eliteHealth:119,strength:1,resistance:1,attack:2};
}
