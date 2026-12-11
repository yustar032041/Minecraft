// 難易度モード（v2.0.0 §11.4): 旅路（標準）／練達／終幕の 3 段階。
// ワールド共有の設定。敵の強さと報酬の倍率を返し、終幕では変異体が常在する。
// 旧セーブは未設定＝旅路。いつでも切替できる（専用画面から）。
export const DIFFICULTY_KEY='hakkai:difficulty_mode_v1';
export const DIFFICULTY_MODES=Object.freeze({
 journey:Object.freeze({name:'旅路',enemy:1,reward:1,mutantsAlways:false,note:'標準の難しさ。初めての旅にも。'}),
 adept:Object.freeze({name:'練達',enemy:1.3,reward:1.5,mutantsAlways:false,note:'敵は 3 割強く、報酬は 5 割多い。'}),
 finale:Object.freeze({name:'終幕',enemy:2,reward:2,mutantsAlways:true,note:'敵は倍・変異体が常在。報酬は最高級。'}),
});
export const MODE_ORDER=Object.freeze(['journey','adept','finale']);
export function readMode(raw){
 if(typeof raw==='string'&&DIFFICULTY_MODES[raw])return raw;
 return 'journey';
}
export function modeOf(world){try{return readMode(world.getDynamicProperty(DIFFICULTY_KEY));}catch{return 'journey';}}
export function setMode(world,mode){
 if(!DIFFICULTY_MODES[mode])return false;
 try{world.setDynamicProperty(DIFFICULTY_KEY,mode);return true;}catch{return false;}
}
// 倍率の受け取りはモード文字列でもワールドでもよい（呼び出し側の利便のため）。
const modeArg=x=>typeof x==='string'?readMode(x):modeOf(x);
export const enemyScale=mode=>DIFFICULTY_MODES[modeArg(mode)].enemy;
export const rewardScale=mode=>DIFFICULTY_MODES[modeArg(mode)].reward;
export const mutantsAlways=mode=>DIFFICULTY_MODES[modeArg(mode)].mutantsAlways;
// 敵に乗せる強さ（HP・火力の係数）。誤設定や未指定は 1 に落ちる。
export function scaleEnemy(mode,n){return Math.round(Math.max(1,n)*enemyScale(mode)*10)/10;}
export function scaleReward(mode,n){return Math.max(1,Math.round(Math.max(0,n)*rewardScale(mode)));}
