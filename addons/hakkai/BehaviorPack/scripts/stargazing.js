// 星詠み（§9.6・§19.5 S1/S3)と季節（S2)・炎の祭（S4)。
// 星座 8 種を夜空に刻むと、その夜だけ星座の力が得られる。流星群の夜は強化。
// エンドの星空の湖に映る星座を真似る神殿の解とも一致する。
export const CONSTELLATIONS=Object.freeze({
 sword:Object.freeze({name:'剣座',effect:'attack',note:'その夜だけ攻撃が鋭くなる'}),
 wing:Object.freeze({name:'羽座',effect:'fall',note:'その夜だけ落下を恐れなくなる'}),
 eye:Object.freeze({name:'目座',effect:'sight',note:'その夜だけ見えないものが見える'}),
 hour:Object.freeze({name:'時座',effect:'time',note:'その夜だけ敵の技が遅くなる'}),
 flame:Object.freeze({name:'焔座',effect:'fire',note:'その夜だけ焔に強くなる'}),
 wave:Object.freeze({name:'波座',effect:'water',note:'その夜だけ水中で強くなる'}),
 shell:Object.freeze({name:'甲座',effect:'guard',note:'その夜だけ守りが硬くなる'}),
 star:Object.freeze({name:'星座',effect:'luck',note:'その夜だけよい品が見つかる'}),
});
export const CONSTELLATION_ORDER=Object.freeze(Object.keys(CONSTELLATIONS));
export const STAR_FRAGMENTS=8;
// 季節（S2): 表層の季節と同期する「炉の季節」（ネザー）と「星の季節」（エンド）。
export const SEASON_CYCLE=8; // 8 ゲーム日で一巡（表層の 4 季節×2）
export const NETHER_SEASONS=Object.freeze(['静炉','燃炉','灰炉','焔祭']);
export const END_SEASONS=Object.freeze(['星雨','星空','星凪','流星祭']);
export const seasonOf=day=>Math.floor(Math.max(0,day|0)/2)%4;
export const netherSeason=day=>NETHER_SEASONS[seasonOf(day)];
export const endSeason=day=>END_SEASONS[seasonOf(day)];
// 流星群の夜（S3): 星の季節の最終日に必ず来る＋まれに追加分。
export function meteorNight(day){
 if(endSeason(day)==='流星祭')return true;
 return unit(day,'meteor')<.08;
}
// 星座の刻印（その夜の力): 流星群の夜は効果が 1.5 倍（銘の等級とも加算）。
export function nightPower(constellation,{meteor=false,brandGrade=0}={}){
 const c=CONSTELLATIONS[constellation];if(!c)return undefined;
 const base=1+brandGrade*.1,mul=meteor?1.5:1;
 return {effect:c.effect,strength:Math.round(base*mul*10)/10,note:c.note};
}
// 星図の神殿の解: 湖面に映る星座列（4 つ）を真似ると開く。
export function templePuzzle(seed,era){
 return [0,1,2,3].map(i=>CONSTELLATION_ORDER[Math.floor(unit(seed,era,i,'tp')*CONSTELLATION_ORDER.length)]);
}
export function templeSolved(puzzle,answer){
 return Array.isArray(answer)&&answer.length===puzzle.length&&puzzle.every((c,i)=>answer[i]===c);
}
// 炎の祭（S4): 炉の季節「焔祭」に開催。競技 3 種の成績から報酬。
export const FESTIVAL_GAMES=Object.freeze(['陸上競走','射的','討伐祭']);
export function festivalActive(day){return netherSeason(day)==='焔祭';}
export function festivalReward(game,score,mode='journey'){
 const mul={journey:1,adept:1.5,finale:2}[mode]??1;
 const base={陸上競走:20,射的:25,討伐祭:40}[game]??10;
 return {shards:Math.round(base*Math.max(0,score|0)*mul),title:(score|0)>=5?`${game}の魁`:undefined};
}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
