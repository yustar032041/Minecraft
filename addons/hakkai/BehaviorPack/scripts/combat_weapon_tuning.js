// 武器ごとの個別調整（Epic Fight 風の武器性能）。近接69本を1本ずつ手で決める。
// 系列（I・II・III）は動き（アニメ）を共有するので、連撃の構え tick は変えない（隙で速さを付ける）。
// そのかわり威力・隙・間合い・当たる数・衝撃（体幹への効き）・スタミナ・
// 得意技（武器技の速さ・威力・クールタイム）・固有の特徴で個性を付ける。
//
// 項目：
//  impact  衝撃。体幹を削る倍率（0.8〜1.6）。
//  stamina 連撃1段ごとのスタミナ増減（-1〜+2）。
//  s       段ごとの調整 [1段, 2段, 3段]。r=隙 p=威力 R=間合い t=当たる数。
//  fav     得意技（dash 突進／low 構え／rise 昇り）。art で威力 p・構え w・隙 r・
//          クールタイム倍率 c・スタミナ cost を調整。派生技にも威力の半分が乗る。
//  weak    苦手技。クールタイム1.15倍・威力-1。
//  trait   固有の特徴（combat_traits.js の TRAITS）。traitStage の段に足す（既定は3段目）。
//  note    武器の持ち味（情報画面に表示）。
import {catalog} from './data.js';
import {authoredMove} from './combat_weapon_movesets.js';
import {TRAITS} from './combat_traits.js';
const F=Object.freeze;
const W=o=>F({impact:1,stamina:0,s:[{},{},{}],art:{},traitStage:3,...o});
export const WEAPON_TUNING=F({
 // ---- 潮土の斧（水・土）：潮の重みで兜ごと叩き割る ----
 gear_001:W({impact:1.35,stamina:1,s:[{p:1},{R:.2},{p:2}],fav:'low',art:{p:3,w:-2,c:.9},weak:'dash',trait:'sunder',note:'潮の重みで叩き割る。構え技の兜割りが得意'}),
 gear_081:W({impact:1.4,stamina:1,s:[{p:1,r:-1},{R:.2},{p:2}],fav:'low',art:{p:3,w:-2,c:.85},weak:'dash',trait:'sunder',note:'返しが速くなり、兜割りをより早く構える'}),
 gear_161:W({impact:1.45,stamina:1,s:[{p:1,r:-1},{R:.2,t:1},{p:3,t:1}],fav:'low',art:{p:4,w:-3,c:.8},weak:'dash',trait:'sunder',note:'大渦が周りを広く巻き込む。兜割りは最速'}),
 // ---- 雷砂の大槌（雷・砂）：落雷の一撃で守りを砕く ----
 gear_004:W({impact:1.5,stamina:2,s:[{p:1},{},{r:-1}],fav:'rise',art:{p:2,c:.9},weak:'dash',trait:'guardcrush',traitStage:1,note:'一打目から盾とガードを砕く。打ち上げが得意'}),
 gear_084:W({impact:1.55,stamina:2,s:[{p:1},{r:-1},{r:-1}],fav:'rise',art:{p:2,w:-1,c:.85},weak:'dash',trait:'guardcrush',traitStage:1,note:'地鳴り返しの戻りが速い'}),
 gear_164:W({impact:1.6,stamina:2,s:[{p:2},{r:-1},{r:-1,p:1}],fav:'rise',art:{p:3,w:-1,c:.8},weak:'dash',trait:'guardcrush',traitStage:1,note:'轟震二打が重く、守りの上から押し潰す'}),
 // ---- 光空の槍（光・空）：羽のように軽く、遠くを正確に突く ----
 gear_005:W({impact:.9,stamina:-1,s:[{R:.3},{r:-1},{p:1}],fav:'dash',art:{p:1,w:-1,c:.85},weak:'low',trait:'pierce',traitStage:1,note:'最も遠くまで届く突き。流星突きが得意'}),
 gear_085:W({impact:.9,stamina:-1,s:[{R:.4},{r:-1},{p:1,r:-1}],fav:'dash',art:{p:2,w:-1,c:.8},weak:'low',trait:'pierce',traitStage:1,note:'双翼穿ちの戻りが速い'}),
 gear_165:W({impact:.95,stamina:-1,s:[{R:.5},{r:-2},{p:2,r:-1}],fav:'dash',art:{p:2,w:-1,c:.75},weak:'low',trait:'pierce',traitStage:1,note:'流星突きを最も短い間隔で放てる'}),
 // ---- 時水の扇（時・水）：波の間合いで相手の調子を狂わせる ----
 gear_007:W({impact:.85,s:[{r:-1},{r:-1},{t:1}],fav:'low',art:{c:.8,cost:-1},weak:'rise',trait:'refund',traitStage:2,note:'軽い連撃でスタミナを取り戻す。風壁が得意'}),
 gear_087:W({impact:.85,s:[{r:-1},{r:-1},{t:1,p:1}],fav:'low',art:{p:1,c:.75,cost:-1},weak:'rise',trait:'refund',traitStage:2,note:'刻の波環が少し重くなる'}),
 gear_167:W({impact:.9,s:[{r:-2},{r:-1},{t:2,p:1}],fav:'low',art:{p:2,c:.7,cost:-2},weak:'rise',trait:'refund',traitStage:2,note:'波環が広く、風壁をすぐまた張れる'}),
 // ---- 夢星の剣（夢・星）：踏み込みと返しの均整が取れた剣 ----
 gear_016:W({impact:1,s:[{},{},{p:1}],fav:'dash',art:{p:2,c:.9},weak:'low',trait:'crit',note:'均整の取れた剣。怯んだ相手に会心'}),
 gear_096:W({impact:1,s:[{r:-1},{},{p:1}],fav:'dash',art:{p:2,c:.85},weak:'low',trait:'crit',note:'踏み刺しの戻りが速い'}),
 gear_176:W({impact:1.05,s:[{r:-1},{p:1},{p:2}],fav:'dash',art:{p:3,w:-1,c:.8},weak:'low',trait:'crit',note:'交差残光が鋭く、疾風突きが速い'}),
 // ---- 雪音の斧（音・雪）：響きが残る連撃斧 ----
 gear_017:W({impact:1.1,s:[{},{r:-1},{t:1}],fav:'rise',art:{p:2,c:.9},weak:'low',trait:'wind',note:'余韻の輪で敵を押し返す。斬り上げが得意'}),
 gear_097:W({impact:1.15,s:[{p:1},{r:-1},{t:1}],fav:'rise',art:{p:2,w:-1,c:.85},weak:'low',trait:'wind',note:'横響が重くなる'}),
 gear_177:W({impact:1.2,s:[{p:1},{r:-2},{t:2,p:1}],fav:'rise',art:{p:3,w:-1,c:.8},weak:'low',trait:'wind',note:'反響交叉が速く、余韻環が広い'}),
 // ---- 風圧の大槌（風）：突風をまとって突っ込む ----
 gear_020:W({impact:1.25,stamina:1,s:[{r:-1},{},{t:1}],fav:'dash',art:{p:2,w:-1,c:.9},weak:'low',trait:'wind',note:'大槌にしては軽い。突貫が得意'}),
 gear_100:W({impact:1.3,stamina:1,s:[{r:-1},{r:-1},{t:1}],fav:'dash',art:{p:3,w:-1,c:.85},weak:'low',trait:'wind',note:'二打目の戻りが速い'}),
 gear_180:W({impact:1.35,stamina:1,s:[{r:-1,p:3},{r:-1,p:3},{t:2,p:1}],fav:'dash',art:{p:3,w:-1,c:.75},weak:'low',trait:'wind',note:'旋風が周りをまとめて吹き飛ばす'}),
 // ---- 水土の槍（水・土）：重い穂先で足を止める ----
 gear_021:W({impact:1.1,stamina:1,s:[{},{p:1},{p:2}],fav:'low',art:{p:2,c:.85},weak:'rise',trait:'stun',traitStage:2,note:'重い槍。二段目で相手の足を止める'}),
 gear_101:W({impact:1.15,stamina:1,s:[{r:-1},{p:1},{p:2}],fav:'low',art:{p:3,c:.8},weak:'rise',trait:'stun',traitStage:2,note:'足払いの威力が上がる'}),
 gear_181:W({impact:1.2,stamina:1,s:[{r:-1},{p:2},{p:3,R:.3}],fav:'low',art:{p:3,w:-1,c:.75},weak:'rise',trait:'stun',traitStage:2,note:'三段目の突きが長く重い'}),
 // ---- 土虹の扇（土・虹）：地の重さを乗せた扇 ----
 gear_023:W({impact:1.15,stamina:1,s:[{},{},{p:2,R:.3}],fav:'rise',art:{p:2,c:.9},weak:'dash',trait:'launch',note:'扇なのに重い。竜巻上げで浮かせる'}),
 gear_103:W({impact:1.2,stamina:1,s:[{p:1},{r:-1},{p:2,R:.3}],fav:'rise',art:{p:3,c:.85},weak:'dash',trait:'launch',note:'返しの扇が速い'}),
 gear_183:W({impact:1.25,stamina:1,s:[{p:4},{r:-1},{p:3,R:.4,t:1}],fav:'rise',art:{p:3,w:-1,c:.8},weak:'dash',trait:'launch',note:'虹の輪が大きく、多くを浮かせる'}),
 // ---- 砂夢の剣（砂・夢）：重い一太刀で仕留める ----
 gear_032:W({impact:1.2,stamina:1,s:[{r:1},{},{p:1}],fav:'low',art:{p:3,w:-2,c:.9},weak:'rise',trait:'execute',note:'剣の中で最も重い。居合で仕留める'}),
 gear_112:W({impact:1.25,stamina:1,s:[{},{},{p:2}],fav:'low',art:{p:4,w:-2,c:.85},weak:'rise',trait:'execute',note:'踏み込みの隙がなくなり、居合が重い'}),
 // ---- 森湖の斧（森・湖）：湖の命を吸い取る斧 ----
 gear_033:W({impact:1.2,s:[{p:1},{},{}],fav:'dash',art:{p:2,c:.9},weak:'low',trait:'drain',traitStage:2,note:'二段目で体力を吸う。猪突割りが得意'}),
 gear_113:W({impact:1.25,s:[{p:1},{r:-1},{p:1}],fav:'dash',art:{p:3,c:.85},weak:'low',trait:'drain',traitStage:2,note:'吸い取りの返しが速い'}),
 // ---- 夢星の大槌（夢・星）：星を落とす一撃 ----
 gear_036:W({impact:1.4,stamina:2,s:[{},{},{p:2}],fav:'low',art:{p:2,c:.85},weak:'dash',trait:'sunder',note:'最後の一撃が重い。地割れが得意'}),
 gear_116:W({impact:1.45,stamina:2,s:[{r:-1},{},{p:3}],fav:'low',art:{p:3,w:-1,c:.8},weak:'dash',trait:'sunder',note:'地割れを早く構える'}),
 // ---- 雪音の槍（音・雪）：凍る連突き ----
 gear_037:W({impact:.9,s:[{},{r:-1},{t:1}],fav:'low',art:{p:1,c:.85},weak:'dash',trait:'bleed',traitStage:2,note:'連突きで傷を残す。足払い→三段突き'}),
 gear_117:W({impact:.9,s:[{p:1},{r:-1},{t:1}],fav:'low',art:{p:2,c:.8},weak:'dash',trait:'bleed',traitStage:2,note:'一突き目が重くなる'}),
 // ---- 湖音の扇（湖・音）：さざ波で命を吸う ----
 gear_039:W({impact:.85,stamina:-1,s:[{r:-1},{},{}],fav:'dash',art:{c:.85},weak:'low',trait:'drain',note:'軽く速い扇。旋風駆けが得意'}),
 gear_119:W({impact:.85,stamina:-1,s:[{r:-1,p:1},{r:-1},{}],fav:'dash',art:{p:1,c:.8},weak:'low',trait:'drain',note:'さざ波が二段とも速い'}),
 // ---- 星雷の剣（星・雷）：最速の連撃剣 ----
 gear_048:W({impact:.85,stamina:-1,s:[{r:-1},{r:-1},{}],fav:'dash',art:{w:-1,c:.85},weak:'low',trait:'swift',traitStage:1,note:'最も速い剣。当てるたびに足が速くなる'}),
 gear_128:W({impact:.85,stamina:-1,s:[{r:-1},{r:-1},{p:1}],fav:'dash',art:{p:1,w:-1,c:.8},weak:'low',trait:'swift',traitStage:1,note:'稲妻の三段目が少し重い'}),
 // ---- 虹時の斧（虹・時）：浮かせて叩く ----
 gear_049:W({impact:1.15,s:[{},{t:1},{}],fav:'rise',art:{p:2,c:.9},weak:'dash',trait:'chase',note:'斬り上げてから宙の敵を追う'}),
 gear_129:W({impact:1.2,s:[{p:1},{t:1},{p:1}],fav:'rise',art:{p:3,c:.85},weak:'dash',trait:'chase',note:'追い打ちが重い'}),
 // ---- 砂夢の大槌（砂・夢）：守りごと砕く最重量 ----
 gear_052:W({impact:1.55,stamina:2,s:[{p:1,r:1},{},{}],fav:'low',art:{p:2,w:-2,c:.9},weak:'rise',trait:'guardcrush',traitStage:1,note:'最も重い大槌。地割れを早く構える'}),
 gear_132:W({impact:1.6,stamina:2,s:[{p:1},{},{p:1}],fav:'low',art:{p:3,w:-2,c:.85},weak:'rise',trait:'guardcrush',traitStage:1,note:'一打目の隙がなくなる'}),
 // ---- 森湖の槍（森・湖）：天を突く長槍 ----
 gear_053:W({impact:1,s:[{R:.2},{},{}],fav:'rise',art:{p:2,c:.9},weak:'low',trait:'bleed',note:'天突きが得意。最後の突きで傷を残す'}),
 gear_133:W({impact:1,s:[{R:.3},{r:-1},{p:1}],fav:'rise',art:{p:2,w:-1,c:.85},weak:'low',trait:'bleed',note:'二段目の戻りが速い'}),
 // ---- 空光の扇（空・光）：光の刃が遠くまで届く ----
 gear_055:W({impact:.9,s:[{},{},{R:.4}],fav:'rise',art:{p:1,c:.85},weak:'dash',trait:'pierce',note:'光の突きが遠くを貫く'}),
 gear_135:W({impact:.9,s:[{r:-1},{},{R:.5}],fav:'rise',art:{p:2,c:.8},weak:'dash',trait:'pierce',note:'一振り目の戻りが速い'}),
 // ---- 雷砂の剣（雷・砂）：雷で痺れさせる ----
 gear_064:W({impact:1,s:[{},{r:-1},{}],fav:'rise',art:{p:1,w:-1,c:.9},weak:'dash',trait:'stun',note:'最後の一太刀で痺れさせる。昇竜斬りが得意'}),
 gear_144:W({impact:1.05,s:[{p:1},{r:-1},{}],fav:'rise',art:{p:2,w:-1,c:.85},weak:'dash',trait:'stun',note:'踏み込みが重くなる'}),
 // ---- 光空の斧（光・空）：光の刃が奥まで届く斧 ----
 gear_065:W({impact:1.1,s:[{},{},{R:.3}],fav:'dash',art:{p:2,c:.9},weak:'rise',trait:'pierce',note:'斧なのに奥まで届く三段目'}),
 gear_145:W({impact:1.15,s:[{p:1},{},{R:.4}],fav:'dash',art:{p:3,c:.85},weak:'rise',trait:'pierce',note:'猪突割りが重い'}),
 // ---- 星雷の大槌（星・雷）：雷の速さで打ち上げる ----
 gear_068:W({impact:1.4,stamina:1,s:[{r:-1},{},{}],fav:'rise',art:{p:1,c:.85},weak:'low',trait:'chase',note:'大槌の中で一打目が最も速い'}),
 gear_148:W({impact:1.45,stamina:1,s:[{r:-1},{r:-1},{p:1}],fav:'rise',art:{p:2,c:.8},weak:'low',trait:'chase',note:'打ち上げからの追撃が重い'}),
 // ---- 虹時の槍（虹・時）：打たれた直後に返す ----
 gear_069:W({impact:.95,s:[{},{t:1},{}],fav:'dash',art:{p:1,c:.85},weak:'rise',trait:'counter',traitStage:1,note:'攻撃を受けた直後の一突きが強い'}),
 gear_149:W({impact:1,s:[{p:1},{t:1},{r:-1}],fav:'dash',art:{p:2,c:.8},weak:'rise',trait:'counter',traitStage:1,note:'三段目の戻りが速い'}),
 // ---- 雪森の扇（雪・森）：吹雪で広く巻き込む ----
 gear_071:W({impact:.9,s:[{},{},{t:2}],fav:'low',art:{c:.8},weak:'dash',trait:'stun',traitStage:2,note:'吹雪の輪が多くを巻き込む'}),
 gear_151:W({impact:.95,s:[{r:-1},{},{t:2,p:1}],fav:'low',art:{p:1,c:.75},weak:'dash',trait:'stun',traitStage:2,note:'風壁をすぐまた張れる'}),
 // ---- 風の剣（風）：風を纏って身をかわす ----
 gear_080:W({impact:.85,stamina:-1,s:[{r:-1},{},{}],fav:'dash',art:{c:.8},weak:'low',trait:'evade',traitStage:2,note:'二段目の構えで攻撃をすり抜ける'}),
 gear_160:W({impact:.85,stamina:-1,s:[{r:-1},{r:-1},{p:1}],fav:'dash',art:{p:1,c:.75},weak:'low',trait:'evade',traitStage:2,note:'疾風突きを最も短い間隔で出せる'}),
 // ---- 守護獣の剣（8本） ----
 warden_blade_0:W({impact:.9,stamina:-1,s:[{},{r:-1},{}],fav:'dash',art:{p:2,w:-1,c:.75},weak:'low',trait:'swift',traitStage:1,note:'風裂：最速の突進'}),
 warden_blade_1:W({impact:1,s:[{r:-1},{},{t:1}],fav:'low',art:{p:2,c:.8},weak:'rise',trait:'evade',traitStage:2,note:'霧縫い：霧に紛れて攻撃をすり抜ける'}),
 warden_blade_2:W({impact:1.5,stamina:1,s:[{p:1},{},{p:2}],fav:'low',art:{p:4,w:-2,c:.85},weak:'dash',trait:'guardcrush',traitStage:1,note:'砂葬：守りごと叩き潰す'}),
 warden_blade_3:W({impact:1.05,s:[{R:.3},{},{}],fav:'rise',art:{p:2,c:.8},weak:'dash',trait:'stun',note:'氷鏡：凍縛で動きを止める'}),
 warden_blade_4:W({impact:.8,stamina:-1,s:[{},{},{r:-1}],fav:'dash',art:{p:1,w:-1,c:.7},weak:'low',trait:'chase',note:'雷迅：稲妻のように追い詰める'}),
 warden_blade_5:W({impact:1,s:[{},{},{p:1}],fav:'low',art:{p:3,w:-1,c:.8},weak:'rise',trait:'execute',note:'深影：背後と弱った敵を仕留める'}),
 warden_blade_6:W({impact:1,s:[{},{},{t:1}],fav:'rise',art:{p:2,c:.75},weak:'low',trait:'launch',note:'雲翼：空へ舞い上げる'}),
 warden_blade_7:W({impact:1.1,s:[{},{},{t:1}],fav:'low',art:{p:2,c:.8},weak:'dash',trait:'refund',note:'時環：刻を巻き戻してスタミナを戻す'}),
 // ---- 伝説の銘品（v8.0.0） ----
 legend_0:W({impact:.9,stamina:-1,s:[{r:-1},{},{t:1}],fav:'dash',art:{p:3,w:-1,c:.7},weak:'low',trait:'swift',traitStage:1,note:'颯：最速の太刀。旋風三連で囲みを裂く'}),
 legend_1:W({impact:1,s:[{},{r:-1},{t:2}],fav:'low',art:{p:2,c:.75},weak:'dash',trait:'evade',traitStage:2,note:'朧月：月影に紛れて攻撃をすり抜ける扇'}),
 legend_2:W({impact:1.05,s:[{R:.3},{},{p:1}],fav:'dash',art:{p:3,w:-1,c:.75},weak:'low',trait:'bleed',note:'陽炎：焼けた穂先で傷を灼き続ける'}),
 legend_3:W({impact:1.35,stamina:1,s:[{p:1},{},{p:2}],fav:'low',art:{p:4,w:-2,c:.8},weak:'dash',trait:'stun',note:'白鏡：重い大剣。映し斬りで凍りつかせる'}),
 legend_4:W({impact:1.6,stamina:2,s:[{p:2},{},{p:2}],fav:'rise',art:{p:4,w:-1,c:.8},weak:'dash',trait:'guardcrush',traitStage:1,note:'鳴神：雷の大槌。守りの上から叩き砕く'}),
 legend_5:W({impact:1.2,s:[{},{},{p:1}],fav:'low',art:{p:3,c:.8},weak:'rise',trait:'drain',note:'冥灯：魂を刈り取り、体力を吸う'}),
 legend_6:W({impact:1,s:[{R:.3},{},{t:1}],fav:'rise',art:{p:3,c:.75},weak:'low',trait:'launch',note:'天翔：舞い上げて空から突き落とす'}),
 legend_7:W({impact:1.15,s:[{},{},{t:2}],fav:'low',art:{p:3,c:.7},weak:'dash',trait:'refund',note:'刻断：刻を巻き戻し、十二刻で断ち切る'}),
 // ---- 終刻 ----
 ult_sword:W({impact:1.2,s:[{p:1},{},{p:1}],fav:'dash',art:{p:3,w:-1,c:.75},weak:'low',trait:'crit',note:'終刻の剣：全てが鋭い最後の剣'}),
 ult_axe:W({impact:1.6,stamina:2,s:[{p:1},{},{p:2}],fav:'low',art:{p:4,w:-2,c:.8},weak:'dash',trait:'sunder',note:'終刻の斧：大地ごと断ち割る'})
});
// 実戦の基礎ダメージ（連撃1段目）。種類の基本値＋格（I・II・III で+4ずつ）＋★、
// さらに系列ごとの重さの差（DAMAGE_OFFSET）。catalog の damage は番号で循環していて
// 種類や格と無関係なので、連撃・武器技ではこちらを使う。守護獣の剣と終刻は従来値。
export const KIND_DAMAGE=F({剣:12,斧:14,ハンマー:16,槍:12,扇:10});
export const DAMAGE_OFFSET=F({gear_001:1,gear_004:1,gear_005:-1,gear_007:-1,gear_016:0,gear_017:0,gear_020:-2,gear_021:2,gear_023:2,
 gear_032:3,gear_033:0,gear_036:1,gear_037:-1,gear_039:-2,gear_048:-2,gear_049:0,gear_052:3,gear_053:0,gear_055:0,gear_064:0,gear_065:-1,
 gear_068:-1,gear_069:0,gear_071:0,gear_080:-2});
const seriesRoot=g=>{let c=g,guard=0;while(c?.prev&&byId.has(c.prev)&&guard++<5)c=byId.get(c.prev);return c;};
export function weaponBaseDamage(g){
 if(!WEAPON_TUNING[g?.id]||!byId.has(g.id)||!(g.kind in KIND_DAMAGE))return undefined;
 const rank=Math.max(1,Math.min(3,Math.floor(Number(g.rank)||1))),stars=typeof g.stars==='string'?[...g.stars].filter(c=>c==='★').length:0;
 return KIND_DAMAGE[g.kind]+(rank-1)*4+stars+(DAMAGE_OFFSET[seriesRoot(g)?.id]??0);
}
const DEFAULT=W({});
export const weaponTuning=g=>WEAPON_TUNING[g?.id]??DEFAULT;
// 連撃の1段を調整する（authoredMove の最後に通す）。
// 系列の上位（II・III）は、同じ段の前段階より威力・間合いが下がらず、隙が増えない。
const byId=new Map(catalog.map(g=>[g.id,g]));
const memo=new Map();
function tunedNumbers(g,stage){
 const key=g.id+':'+stage;if(memo.has(key))return memo.get(key);
 const m=authoredMove(g,stage);if(!m){memo.set(key,undefined);return undefined;}
 const t=WEAPON_TUNING[g.id],d=t?.s[stage-1]??{};
 const minRecovery=(m.windup??4)+Math.max(...(m.pulses??[0]))+1;
 let power=(m.power??0)+(d.p??0),recovery=Number.isFinite(m.recovery)?Math.max(minRecovery,m.recovery+(d.r??0)):undefined,
  reach=Number.isFinite(m.reach)?Math.round((m.reach+(d.R??0))*100)/100:undefined;
 const prev=g.prev&&byId.get(g.prev),before=prev&&WEAPON_TUNING[prev.id]?tunedNumbers(prev,stage):undefined;
 if(before){
  power=Math.max(power,before.power);
  if(Number.isFinite(recovery)&&Number.isFinite(before.recovery))recovery=Math.max(minRecovery,Math.min(recovery,before.recovery));
  if(Number.isFinite(reach)&&Number.isFinite(before.reach))reach=Math.max(reach,before.reach);
 }
 const out={power,recovery,reach};memo.set(key,out);return out;
}
export function tuneStage(g,stage,move){
 if(!move||!WEAPON_TUNING[g?.id]||!(stage>=1&&stage<=3))return move;
 const t=WEAPON_TUNING[g.id],d=t.s[stage-1]??{};
 const out={...move},n=byId.has(g.id)?tunedNumbers(g,stage):undefined;
 const minRecovery=(move.windup??4)+Math.max(...(move.pulses??[0]))+1;
 if(n){
  if(n.power!==(move.power??0))out.power=n.power;
  if(Number.isFinite(n.recovery))out.recovery=n.recovery;
  if(Number.isFinite(n.reach))out.reach=n.reach;
 }else{
  if(d.r&&Number.isFinite(move.recovery))out.recovery=Math.max(minRecovery,move.recovery+d.r);
  if(d.p)out.power=(move.power??0)+d.p;
  if(d.R&&Number.isFinite(move.reach))out.reach=Math.round((move.reach+d.R)*100)/100;
 }
 if(d.t)out.maxTargets=(move.maxTargets??(stage===3?6:3))+d.t;
 return out;
}
// 固有の特徴を決めた段に入れる（3つまで。入りきらなければ最後の特徴と入れ替える）。
export function tuneTraits(g,stage,traits,art=false){
 const t=WEAPON_TUNING[g?.id];
 if(!t?.trait||art||t.traitStage!==stage||(traits??[]).includes(t.trait))return traits??[];
 const out=[...(traits??[])];
 if(out.length>=3)out[out.length-1]=t.trait;else out.push(t.trait);
 return out;
}
// 武器技を調整する（得意技は速く重く、苦手技は少し重い）。
export function tuneArt(g,slot,art){
 if(!art||!WEAPON_TUNING[g?.id])return art;
 const t=WEAPON_TUNING[g.id];
 if(t.fav===slot){
  const a=t.art,windup=Math.max(1,art.windup+(a.w??0));
  const out={...art,power:(art.power??0)+(a.p??0),windup,recovery:Math.max(windup+Math.max(...(art.pulses??[0]))+1,art.recovery+(a.r??0)),
   cooldown:Math.round(art.cooldown*(a.c??1)),cost:Math.max(4,art.cost+(a.cost??0)),favored:true};
  if(art.follow)out.follow=F({...art.follow,power:(art.follow.power??0)+Math.ceil((a.p??0)/2)});
  return F(out);
 }
 if(t.weak===slot)return F({...art,power:Math.max(0,(art.power??0)-1),cooldown:Math.round(art.cooldown*1.15),weak:true});
 return art;
}
export const weaponImpact=g=>weaponTuning(g).impact;
// 連撃1段のスタミナ（基本 6・8・12 に武器の重さを足す）。
export function actionStageCost(g,stage){
 const base=[0,6,8,12][stage]??0;
 return Math.max(3,base+(WEAPON_TUNING[g?.id]?.stamina??0));
}
// 情報画面：攻撃速度（3段の構えの平均）・衝撃・重さ・得意技・固有の特徴。
const SLOT_NAMES={dash:'突進技',low:'構え技',rise:'昇り技'};
// 速さは3段の「構え＋隙」（1段の長さ）の平均で決める。
export function weaponSpeedLabel(avgCycle){return avgCycle<=15?'速い':avgCycle<=18.5?'普通':'重い';}
export function weaponSheet(g,moves,traitName=x=>x){
 const t=WEAPON_TUNING[g?.id];if(!t)return [];
 const list=(moves??[]).filter(Boolean),avg=list.length?list.reduce((a,m)=>a+(m.recovery??18),0)/list.length:18;
 const impact=t.impact>=1.4?'特大':t.impact>=1.15?'大':t.impact>=.95?'中':'小';
 const weight=t.stamina>=2?'とても重い':t.stamina===1?'重い':t.stamina<0?'軽い':'普通';
 const base=weaponBaseDamage(g)??g?.damage;
 return [`連撃の基礎ダメージ ${base}　`+`攻撃速度 ${weaponSpeedLabel(avg)}（1段${(avg/20).toFixed(2)}秒）　衝撃 ${impact}（体幹×${t.impact}）　重さ ${weight}`,
  `得意技 ${SLOT_NAMES[t.fav]??'―'}　苦手技 ${SLOT_NAMES[t.weak]??'―'}　固有 ${traitName(t.trait)}（${t.traitStage}段目）`,
  t.note??''].filter(Boolean);
}
// 装備の詳細画面用の文章（連撃3段の構え・隙・威力と、武器の性能表）。
export function weaponDetailLines(g){
 if(!WEAPON_TUNING[g?.id])return [];
 const moves=[1,2,3].map(st=>{try{return tuneStage(g,st,authoredMove(g,st));}catch{return undefined;}});
 const lines=weaponSheet(g,moves,t=>TRAITS[t]?.name??t);
 moves.forEach((m,i)=>{if(m)lines.push(`${i+1}段「${m.name??'―'}」構え${((m.windup??0)/20).toFixed(2)}秒・1段${((m.recovery??0)/20).toFixed(2)}秒・威力${(m.power??0)>=0?'+':''}${m.power??0}${m.maxTargets?`・最大${m.maxTargets}体`:''}`);});
 return lines;
}
