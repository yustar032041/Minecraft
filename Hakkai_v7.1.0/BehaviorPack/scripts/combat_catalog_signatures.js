import {catalogBowSignature} from './combat_ranged_signatures.js';
import {catalogStaffShieldSignature} from './combat_staff_shield_signatures.js';
import {isCombatTarget} from './combat_resonance.js';
// Explicit melee, bow, staff and shield skill/ultimate profiles.
// Shared systems execute these profiles. All ranges are bounded;
// line of sight, friendly-fire and boss protections remain the caller's job.
const SIGNATURES=Object.freeze({
 gear_001:{kind:'斧',a:1,rank:1,steps:[
  {name:'水土の砕き',shape:'cleave',reach:3.4,power:2},
  {name:'潮返し',shape:'cleave',reach:3.6,angle:.3},
  {name:'水土の旋砕',shape:'spin',reach:3.5,push:.6}],
  skill:{name:'水土の波打ち',shape:'fan',range:5.1,cone:.4,targets:4},
  ultimate:{name:'極式・水土の初震',shape:'fan',range:5.5,cone:.25,push:1}},
 gear_004:{kind:'ハンマー',a:4,rank:1,steps:[
  {name:'雷砂の叩き',shape:'cleave',reach:3.5},
  {name:'砂雷の返し',shape:'cleave',reach:3.7,angle:.35},
  {name:'雷砂の連打',shape:'spin',reach:3.8,push:.6}],
  skill:{name:'雷砂の打線',shape:'fan',range:5.7,cone:.65,targets:3},
  ultimate:{name:'極式・雷砂の一震',shape:'fan',range:6.5,cone:.6,push:.9}},
 gear_005:{kind:'槍',a:5,rank:1,steps:[
  {name:'光空の刺し',shape:'thrust',reach:5.5,move:.4},
  {name:'空羽の払い',shape:'cleave',reach:4.7},
  {name:'光空の一穿',shape:'thrust',reach:6.2,power:3}],
  skill:{name:'光空の直槍',shape:'fan',range:6.8,cone:.85,targets:2},
  ultimate:{name:'極式・光空の直穿',shape:'fan',range:12,cone:.88,bonus:'far',push:.4}},
 gear_007:{kind:'扇',a:7,rank:1,steps:[
  {name:'時水のひと風',shape:'cleave',reach:4.5},
  {name:'水面返し',shape:'cleave',reach:4.6,angle:.3},
  {name:'時水の波輪',shape:'ring',inner:1.2,reach:4.8}],
  skill:{name:'時水の小波',shape:'ring',range:6.2,inner:1.3,targets:4},
  ultimate:{name:'極式・時水の波輪',shape:'ring',range:7,inner:1.4,effect:'slowness',push:.5}},
 gear_016:{kind:'剣',a:16,rank:1,steps:[
  {name:'夢星の踏み',shape:'thrust',reach:4,move:.4},
  {name:'星明かり返し',shape:'cleave',reach:3.8,angle:.3},
  {name:'夢星の小交差',shape:'cross',reach:3.8,backBonus:2}],
  skill:{name:'夢星・瞬星交叉',shape:'cross',range:4.8,cone:.68,angle:.38,targets:3},
  ultimate:{name:'極式・夢星の星交界',shape:'cross',range:7.3,cone:.74,angle:.42,bonus:'behind',push:.45}},
 gear_017:{kind:'斧',a:17,rank:1,steps:[
  {name:'音雪の断ち',shape:'cleave',reach:3.6},
  {name:'雪音の返斬',shape:'cross',reach:3.5},
  {name:'音雪の余輪',shape:'ring',inner:.8,reach:4.1}],
  skill:{name:'音雪の小響',shape:'ring',range:5,inner:1,targets:4},
  ultimate:{name:'極式・音雪の響輪',shape:'ring',range:6,inner:1.1,effect:'slowness',push:.6}},
 gear_020:{kind:'ハンマー',a:0,rank:1,steps:[
  {name:'風圧の一打',shape:'cleave',reach:3.7,move:.34},
  {name:'風圧の一突',shape:'thrust',reach:4.2,move:.36},
  {name:'風圧の小旋',shape:'spin',reach:4,push:.7}],
  skill:{name:'風圧の押風',shape:'fan',range:5.8,cone:.2,targets:4},
  ultimate:{name:'極式・風圧の旋風',shape:'ring',range:7,inner:.7,push:1}},
 gear_021:{kind:'槍',a:1,rank:1,steps:[
  {name:'水土の水刺し',shape:'thrust',reach:5.2},
  {name:'土波払い',shape:'cleave',reach:4.5,push:.6},
  {name:'水土の一押し',shape:'cleave',reach:5,push:.8}],
  skill:{name:'水土の一筋',shape:'fan',range:7,cone:.8,targets:2},
  ultimate:{name:'極式・水土の一穿',shape:'fan',range:8,cone:.8,push:.6}},
 gear_023:{kind:'扇',a:3,rank:1,steps:[
  {name:'土虹のひと風',shape:'cleave',reach:4.2},
  {name:'虹返しの交風',shape:'cross',reach:4.3},
  {name:'土虹の押し風',shape:'cleave',reach:4.6,push:.8}],
  skill:{name:'土虹の小風',shape:'fan',range:6.8,cone:.2,targets:4},
  ultimate:{name:'極式・土虹の押波',shape:'fan',range:8,cone:.2,push:.9}},
 gear_032:{kind:'剣',a:12,rank:1,steps:[
  {name:'砂夢の低斬',shape:'cleave',reach:3.5,angle:-.2},
  {name:'砂夢の突き',shape:'thrust',reach:4},
  {name:'砂夢の一断',shape:'cleave',reach:4,power:4}],
  skill:{name:'砂夢の一線',shape:'fan',range:5,cone:.7,targets:3},
  ultimate:{name:'極式・砂夢の封斬',shape:'fan',range:6.5,cone:.68,effect:'slowness',push:.6}},
 gear_033:{kind:'斧',a:13,rank:1,steps:[
  {name:'森湖の割り',shape:'cleave',reach:3.3,power:3},
  {name:'湖面払い',shape:'cleave',reach:3.7,angle:-.3},
  {name:'森湖の大薙',shape:'cleave',reach:4.1,power:5}],
  skill:{name:'森湖の翠風',shape:'fan',range:5.6,cone:.35,targets:4},
  ultimate:{name:'極式・森湖の翠波',shape:'cross',range:7,cone:.65,angle:.35,effect:'weakness',push:.7}},
 gear_036:{kind:'ハンマー',a:16,rank:1,steps:[
  {name:'夢星の落とし',shape:'cleave',reach:3.4,power:3},
  {name:'星の払い',shape:'cleave',reach:3.8},
  {name:'夢星の小震輪',shape:'ring',inner:.8,reach:4,power:5}],
  skill:{name:'夢星の小砕',shape:'ring',range:5.1,inner:1,targets:4},
  ultimate:{name:'極式・夢星の震月',shape:'ring',range:6,inner:.9,effect:'weakness',push:.9}},
 gear_037:{kind:'槍',a:17,rank:1,steps:[
  {name:'音雪の刺し',shape:'thrust',reach:5.4},
  {name:'雪音の二突',shape:'thrust',reach:5.2},
  {name:'音雪の連突き',shape:'thrust',reach:5.5,effect:'slowness'}],
  skill:{name:'音雪の細穿',shape:'fan',range:7.1,cone:.87,targets:2},
  ultimate:{name:'極式・音雪の長穿',shape:'fan',range:11,cone:.9,bonus:'far',effect:'slowness',push:.4}},
 gear_039:{kind:'扇',a:19,rank:1,steps:[
  {name:'湖音の一風',shape:'cleave',reach:4.5,angle:-.3},
  {name:'湖音の返風',shape:'cleave',reach:4.5,angle:.3},
  {name:'湖音の交風',shape:'cross',reach:4.8,effect:'weakness'}],
  skill:{name:'湖音の一波',shape:'cross',range:6.8,cone:.65,angle:.35,targets:4},
  ultimate:{name:'極式・湖音の一響',shape:'cross',range:8,cone:.68,angle:.4,effect:'weakness',push:.55}},
 gear_048:{kind:'剣',a:8,rank:1,steps:[
  {name:'星雷の一突',shape:'thrust',reach:4.4},
  {name:'星雷の返刃',shape:'cleave',reach:3.7,angle:-.35},
  {name:'星雷の二閃',shape:'thrust',reach:4.5}],
  skill:{name:'星雷の一閃',shape:'fan',range:5.6,cone:.82,targets:2},
  ultimate:{name:'極式・星雷の初閃',shape:'fan',range:8.5,cone:.9,bonus:'far',push:.4}},
 gear_049:{kind:'斧',a:9,rank:1,steps:[
  {name:'虹時の一斬',shape:'cleave',reach:3.5},
  {name:'時虹の突き',shape:'thrust',reach:4},
  {name:'虹時の小断環',shape:'ring',inner:1,reach:4.3}],
  skill:{name:'虹時の初交叉',shape:'cross',range:5.3,cone:.65,angle:.4,targets:4},
  ultimate:{name:'極式・虹時の小環',shape:'ring',range:6.5,inner:1,effect:'slowness',push:.7}},
 gear_052:{kind:'ハンマー',a:12,rank:1,steps:[
  {name:'砂夢の初砕',shape:'cleave',reach:3.3,power:4},
  {name:'砂夢の払打',shape:'cleave',reach:3.5,angle:-.3},
  {name:'砂夢の旋震',shape:'spin',reach:3.8,power:7,push:1}],
  skill:{name:'砂夢の小震',shape:'fan',range:5.2,cone:.2,targets:4},
  ultimate:{name:'極式・砂夢の初震',shape:'ring',range:5.5,inner:.7,effect:'slowness',push:1.2}},
 gear_053:{kind:'槍',a:13,rank:1,steps:[
  {name:'森湖の一刺',shape:'thrust',reach:5.1},
  {name:'湖森の小薙',shape:'cleave',reach:4.7},
  {name:'森湖の小守輪',shape:'ring',inner:1.4,reach:4.8}],
  skill:{name:'森湖の小護輪',shape:'ring',range:6.2,inner:1.3,targets:4},
  ultimate:{name:'極式・森湖の小守界',shape:'ring',range:9,inner:1.3,effect:'weakness',push:.6}},
 gear_055:{kind:'扇',a:15,rank:1,steps:[
  {name:'空光の踏み',shape:'thrust',reach:4.8,move:.42},
  {name:'空光の払い',shape:'cleave',reach:4.6},
  {name:'空光の小旋舞',shape:'spin',reach:4.5,push:.5}],
  skill:{name:'空光の小翼',shape:'ring',range:6.4,inner:1.2,targets:4},
  ultimate:{name:'極式・空光の小翼環',shape:'ring',range:7.5,inner:1,push:.8}},
 gear_064:{kind:'剣',a:4,rank:1,steps:[
  {name:'雷砂の踏突',shape:'thrust',reach:4,move:.46},
  {name:'砂雷の払い',shape:'cleave',reach:3.7,angle:.35},
  {name:'雷砂の小旋',shape:'spin',reach:3.6,power:1}],
  skill:{name:'雷砂の一線',shape:'fan',range:5.2,cone:.6,targets:3},
  ultimate:{name:'極式・雷砂の小旋',shape:'fan',range:6,cone:.45,push:.8}},
 gear_065:{kind:'斧',a:5,rank:1,steps:[
  {name:'光空の踏突',shape:'thrust',reach:3.8,move:.4},
  {name:'光空の払い',shape:'cleave',reach:4},
  {name:'光空の小落輪',shape:'ring',inner:.75,reach:4,push:.6}],
  skill:{name:'光空の小翼刃',shape:'cross',range:6,cone:.7,angle:.35,targets:3},
  ultimate:{name:'極式・光空の小翼',shape:'fan',range:7.5,cone:.4,push:1}},
 gear_068:{kind:'ハンマー',a:8,rank:1,steps:[
  {name:'星雷の一打',shape:'cleave',reach:3.7},
  {name:'雷星の一突',shape:'thrust',reach:4.3},
  {name:'星雷の初直砕',shape:'thrust',reach:4.6,power:6}],
  skill:{name:'星雷の打線',shape:'fan',range:6.2,cone:.75,targets:2},
  ultimate:{name:'極式・星雷の初直撃',shape:'fan',range:7,cone:.8,bonus:'far',push:1}},
 gear_069:{kind:'槍',a:9,rank:1,steps:[
  {name:'虹時の一突',shape:'thrust',reach:5.4},
  {name:'時虹の小払い',shape:'cleave',reach:4.5,angle:.35},
  {name:'虹時の小交差',shape:'cross',reach:5}],
  skill:{name:'虹時の二筋',shape:'cross',range:7.4,cone:.85,angle:.35,targets:2},
  ultimate:{name:'極式・虹時の初交穿',shape:'cross',range:10,cone:.88,angle:.35,bonus:'far',push:.45}},
 gear_071:{kind:'扇',a:11,rank:1,steps:[
  {name:'雪森の一風',shape:'thrust',reach:5},
  {name:'雪森の返風',shape:'cleave',reach:4.5},
  {name:'雪森の凍ぎ',shape:'cleave',reach:5,effect:'slowness'}],
  skill:{name:'雪森の小凍波',shape:'fan',range:7.6,cone:.35,targets:4},
  ultimate:{name:'極式・雪森の小氷輪',shape:'ring',range:9,inner:1.2,effect:'slowness',push:.6}},
 gear_080:{kind:'剣',a:0,rank:1,steps:[
  {name:'風の一踏',shape:'thrust',reach:4.2,move:.44},
  {name:'風の返刃',shape:'cleave',reach:3.8,angle:-.3},
  {name:'風の小旋',shape:'spin',reach:3.8,push:.5}],
  skill:{name:'風の一駆',shape:'fan',range:5.2,cone:.6,targets:3},
  ultimate:{name:'極式・風の初駆',shape:'fan',range:8,cone:.55,bonus:'far',push:.7}},
 gear_081:{kind:'斧',a:1,rank:2,steps:[
  {name:'潮砕の踏み',shape:'cleave',reach:3.6,power:2},
  {name:'土波の突き',shape:'thrust',reach:3.9,push:.7},
  {name:'潮土の旋撃',shape:'spin',reach:3.8,push:.9}],
  skill:{name:'潮土の押流',shape:'fan',range:5.8,cone:.35,targets:4},
  ultimate:{name:'極式・潮土の震流',shape:'ring',range:6.3,inner:.7,push:1.25}},
 gear_084:{kind:'ハンマー',a:4,rank:2,steps:[
  {name:'雷石の二打',shape:'thrust',reach:3.8},
  {name:'砂打ち返し',shape:'cleave',reach:3.7,angle:-.35},
  {name:'砂雷の重連',shape:'spin',reach:4,push:.9}],
  skill:{name:'雷砂の裂打',shape:'fan',range:6.2,cone:.7,targets:4},
  ultimate:{name:'極式・雷砂の重裂',shape:'fan',range:7.4,cone:.65,effect:'slowness',push:1}},
 gear_085:{kind:'槍',a:5,rank:2,steps:[
  {name:'光羽の突き',shape:'thrust',reach:5.9,move:.42},
  {name:'空羽の交差',shape:'cross',reach:5},
  {name:'光翼の穿ち',shape:'thrust',reach:6.4,power:4}],
  skill:{name:'光翼の二筋',shape:'cross',range:7.3,cone:.82,angle:.35,targets:2},
  ultimate:{name:'極式・光翼二穿',shape:'cross',range:12.8,cone:.9,angle:.28,bonus:'far',push:.5}},
 gear_087:{kind:'扇',a:7,rank:2,steps:[
  {name:'時雨のひと振り',shape:'cleave',reach:4.6,angle:-.25},
  {name:'水面の返舞',shape:'thrust',reach:4.9},
  {name:'時雨の波環',shape:'ring',inner:1.2,reach:5,effect:'slowness'}],
  skill:{name:'時雨の波紋',shape:'ring',range:6.8,inner:1.2,targets:5},
  ultimate:{name:'極式・時雨波環',shape:'ring',range:7.8,inner:1.3,effect:'slowness',push:.65}},
 gear_096:{kind:'剣',a:16,rank:2,steps:[
  {name:'夢星の渡り',shape:'cross',reach:4.1,backBonus:3},
  {name:'星影返し',shape:'cross',reach:4,backBonus:3},
  {name:'夢星の残光',shape:'cross',reach:4.2,backBonus:4,effect:'weakness'}],
  skill:{name:'夢星の二叉',shape:'cross',range:5,cone:.6,angle:.4,targets:3},
  ultimate:{name:'極式・夢星の幻叉',shape:'cross',range:7.6,cone:.7,angle:.48,bonus:'behind',effect:'weakness',push:.5}},
 gear_097:{kind:'斧',a:17,rank:2,steps:[
  {name:'雪音の交打',shape:'cross',reach:3.8},
  {name:'凍響の返し',shape:'cross',reach:3.9,effect:'slowness'},
  {name:'雪音の余環',shape:'ring',inner:.9,reach:4.2,effect:'slowness'}],
  skill:{name:'凍響の波',shape:'ring',range:5.5,inner:1,targets:5},
  ultimate:{name:'極式・凍響の円舞',shape:'ring',range:6.7,inner:1,effect:'slowness',push:.7}},
 gear_100:{kind:'ハンマー',a:0,rank:2,steps:[
  {name:'風圧の打ち',shape:'cleave',reach:4,push:.8},
  {name:'風貫き',shape:'thrust',reach:4.5},
  {name:'風圧回し',shape:'spin',reach:4.3,push:1.1}],
  skill:{name:'風圧の吹返し',shape:'fan',range:6.3,cone:.15,targets:5},
  ultimate:{name:'極式・風圧の大旋',shape:'ring',range:7.7,inner:.5,push:1.3}},
 gear_101:{kind:'槍',a:1,rank:2,steps:[
  {name:'水脈の突き',shape:'thrust',reach:5.5},
  {name:'土脈払い',shape:'cleave',reach:4.9,push:.8},
  {name:'水土の押突',shape:'thrust',reach:5.7,push:1}],
  skill:{name:'水土の直流',shape:'fan',range:7.6,cone:.82,targets:3},
  ultimate:{name:'極式・水土の穿流',shape:'fan',range:8.7,cone:.83,effect:'slowness',push:.8}},
 gear_103:{kind:'扇',a:3,rank:2,steps:[
  {name:'土虹の風',shape:'cleave',reach:4.5,push:.6},
  {name:'虹土の交風',shape:'cross',reach:4.5},
  {name:'土虹の環舞',shape:'ring',inner:.8,reach:4.7,push:1}],
  skill:{name:'土虹の開風',shape:'fan',range:7.4,cone:.15,targets:5},
  ultimate:{name:'極式・土虹の返環',shape:'ring',range:8.7,inner:1,push:1}},
 gear_112:{kind:'剣',a:12,rank:2,steps:[
  {name:'砂潜りの踏斬',shape:'cleave',reach:3.7,angle:-.3},
  {name:'夢砂の刺し返し',shape:'thrust',reach:4.3,backBonus:3},
  {name:'砂夢の封断',shape:'cleave',reach:4.3,effect:'slowness',push:.8}],
  skill:{name:'砂夢の封線',shape:'fan',range:5.5,cone:.7,targets:3},
  ultimate:{name:'極式・砂夢封線',shape:'fan',range:7.1,cone:.65,effect:'slowness',push:.75}},
 gear_113:{kind:'斧',a:13,rank:2,steps:[
  {name:'森湖の割り込み',shape:'cleave',reach:3.6,power:3},
  {name:'湖面の交刃',shape:'cross',reach:4,effect:'weakness'},
  {name:'森湖の大払い',shape:'cleave',reach:4.5,power:5,push:1}],
  skill:{name:'森湖の翠波',shape:'cross',range:6.1,cone:.55,angle:.4,targets:5},
  ultimate:{name:'極式・森湖の翠刃',shape:'cross',range:7.6,cone:.62,angle:.45,effect:'weakness',push:.9}},
 gear_116:{kind:'ハンマー',a:16,rank:2,steps:[
  {name:'夢星の落打',shape:'thrust',reach:3.8,power:3},
  {name:'星影の薙ぎ',shape:'cleave',reach:4,backBonus:4},
  {name:'夢星の衝環',shape:'ring',inner:.7,reach:4.3,power:5,effect:'weakness'}],
  skill:{name:'夢星の砕環',shape:'ring',range:5.6,inner:.8,targets:5},
  ultimate:{name:'極式・夢星の砕月',shape:'ring',range:6.6,inner:.7,effect:'weakness',push:1.1}},
 gear_117:{kind:'槍',a:17,rank:2,steps:[
  {name:'雪音の双突',shape:'thrust',reach:5.7},
  {name:'凍響の返突',shape:'thrust',reach:5.5,effect:'slowness'},
  {name:'雪音の連穿',shape:'thrust',reach:6,effect:'slowness'}],
  skill:{name:'雪音の狭穿',shape:'fan',range:7.7,cone:.9,targets:2},
  ultimate:{name:'極式・雪音の凍穿',shape:'fan',range:11.7,cone:.92,bonus:'far',effect:'slowness',push:.5}},
 gear_119:{kind:'扇',a:19,rank:2,steps:[
  {name:'湖音の一波',shape:'cross',reach:4.8},
  {name:'水響の二波',shape:'cross',reach:4.9},
  {name:'湖音の交響',shape:'cross',reach:5.1,effect:'weakness',backBonus:3}],
  skill:{name:'湖音の二重波',shape:'cross',range:7.4,cone:.6,angle:.4,targets:5},
  ultimate:{name:'極式・湖音の共鳴',shape:'cross',range:8.6,cone:.65,angle:.5,effect:'weakness',push:.7}},
 gear_128:{kind:'剣',a:8,rank:2,steps:[
  {name:'星雷の双突',shape:'thrust',reach:4.8,move:.44},
  {name:'雷閃の返し',shape:'cleave',reach:4.1,angle:-.3},
  {name:'星雷の連閃',shape:'thrust',reach:5,power:0,backBonus:3}],
  skill:{name:'星雷の貫閃',shape:'fan',range:6.2,cone:.85,targets:3},
  ultimate:{name:'極式・星雷の閃穿',shape:'fan',range:9.1,cone:.91,bonus:'far',push:.5}},
 gear_129:{kind:'斧',a:9,rank:2,steps:[
  {name:'虹時の双斬',shape:'cross',reach:3.8},
  {name:'時彩の返突',shape:'thrust',reach:4.2},
  {name:'虹時の二重環',shape:'ring',inner:1,reach:4.6,effect:'slowness'}],
  skill:{name:'虹時の交叉',shape:'cross',range:5.9,cone:.6,angle:.5,targets:5},
  ultimate:{name:'極式・虹時の断環',shape:'ring',range:7.1,inner:.8,effect:'slowness',push:.9}},
 gear_132:{kind:'ハンマー',a:12,rank:2,steps:[
  {name:'砂夢の砕打',shape:'cleave',reach:3.6,power:5},
  {name:'砂陣の払い',shape:'cleave',reach:3.9,angle:.3,push:1},
  {name:'砂夢の重震',shape:'spin',reach:4.1,power:7,push:1.2,effect:'slowness'}],
  skill:{name:'砂夢の陥震',shape:'fan',range:5.7,cone:.1,targets:5},
  ultimate:{name:'極式・砂夢の陥界',shape:'ring',range:6.2,inner:.5,effect:'slowness',push:1.5}},
 gear_133:{kind:'槍',a:13,rank:2,steps:[
  {name:'森湖の刺し',shape:'thrust',reach:5.5,backBonus:3},
  {name:'湖森の交薙',shape:'cross',reach:5,effect:'weakness'},
  {name:'森湖の護輪',shape:'ring',inner:1.2,reach:5.2,effect:'weakness',push:.8}],
  skill:{name:'森湖の護水輪',shape:'ring',range:6.8,inner:1.2,targets:5},
  ultimate:{name:'極式・森湖の守界',shape:'ring',range:9.6,inner:1.2,effect:'weakness',push:.8}},
 gear_135:{kind:'扇',a:15,rank:2,steps:[
  {name:'空光の飛び踏み',shape:'thrust',reach:5.5,move:.45},
  {name:'光翼の払い',shape:'cleave',reach:5.2,angle:-.35},
  {name:'空光の舞環',shape:'spin',reach:5,push:.8}],
  skill:{name:'空光の旋翼',shape:'ring',range:7,inner:1,targets:5},
  ultimate:{name:'極式・空光の翼環',shape:'ring',range:8.2,inner:.9,push:1}},
 gear_144:{kind:'剣',a:4,rank:2,steps:[
  {name:'雷砂の走突',shape:'thrust',reach:4.6,move:.46},
  {name:'砂雷の斜返し',shape:'cleave',reach:4.3,angle:.4},
  {name:'雷砂の旋断',shape:'spin',reach:4,push:.9}],
  skill:{name:'雷砂の旋線',shape:'fan',range:5.8,cone:.55,targets:4},
  ultimate:{name:'極式・雷砂の閃旋',shape:'ring',range:6.7,inner:.5,effect:'slowness',push:1}},
 gear_145:{kind:'斧',a:5,rank:2,steps:[
  {name:'光翼の踏突',shape:'thrust',reach:4.4,move:.42},
  {name:'空翼の横薙',shape:'cleave',reach:4.6,angle:-.3},
  {name:'光空の落環',shape:'ring',inner:.7,reach:4.5,push:1}],
  skill:{name:'光空の翼刃',shape:'cross',range:6.6,cone:.65,angle:.4,targets:4},
  ultimate:{name:'極式・光空の翼環',shape:'ring',range:8.2,inner:.6,push:1.2}},
 gear_148:{kind:'ハンマー',a:8,rank:2,steps:[
  {name:'星雷の打ち',shape:'cleave',reach:4.3,power:2},
  {name:'雷星の貫打',shape:'thrust',reach:5,power:2},
  {name:'星雷の直砕',shape:'thrust',reach:5.2,power:6,push:1}],
  skill:{name:'星雷の落線',shape:'fan',range:6.8,cone:.8,targets:3},
  ultimate:{name:'極式・星雷の直撃',shape:'fan',range:7.7,cone:.82,bonus:'far',push:1.2}},
 gear_149:{kind:'槍',a:9,rank:2,steps:[
  {name:'虹時の交突',shape:'cross',reach:5.6},
  {name:'刻虹の返突',shape:'thrust',reach:5.5},
  {name:'虹時の交穿',shape:'cross',reach:5.5,effect:'slowness'}],
  skill:{name:'虹時の双路',shape:'cross',range:8,cone:.82,angle:.4,targets:3},
  ultimate:{name:'極式・虹時の双穿',shape:'cross',range:10.7,cone:.86,angle:.38,bonus:'far',effect:'slowness',push:.6}},
 gear_151:{kind:'扇',a:11,rank:2,steps:[
  {name:'雪森の凍突',shape:'thrust',reach:5.3,effect:'slowness'},
  {name:'森雪の返風',shape:'cleave',reach:4.9,angle:.3,effect:'slowness'},
  {name:'雪森の凍環',shape:'ring',inner:.9,reach:5.2,effect:'slowness'}],
  skill:{name:'雪森の凍波',shape:'fan',range:8.2,cone:.3,targets:5},
  ultimate:{name:'極式・雪森の氷輪',shape:'ring',range:9.6,inner:1,effect:'slowness',push:.8}},
 gear_160:{kind:'剣',a:0,rank:2,steps:[
  {name:'疾風の双踏',shape:'thrust',reach:4.5,move:.46},
  {name:'風返しの双刃',shape:'cross',reach:4.1},
  {name:'疾風の二重旋',shape:'spin',reach:4.2,push:.8}],
  skill:{name:'疾風の交駆',shape:'cross',range:5.8,cone:.65,angle:.45,targets:4},
  ultimate:{name:'極式・疾風の旋界',shape:'ring',range:8.7,inner:.6,push:1.1}},
 gear_161:{kind:'斧',a:1,steps:[
  {name:'潮砕き',shape:'cleave',reach:3.8,power:3,push:.8},
  {name:'大地返し',shape:'thrust',reach:4.2,power:2,push:1},
  {name:'潮土・震環',shape:'ring',inner:.5,reach:4.5,power:5,push:1.2}],
  skill:{name:'潮土の奔流',shape:'fan',range:6.5,cone:.25,targets:5},
  ultimate:{name:'極式・潮土の大崩流',shape:'ring',range:7,inner:.4,effect:'slowness',push:1.5}},
 gear_164:{kind:'ハンマー',a:4,steps:[
  {name:'雷礫叩き',shape:'thrust',reach:4,power:2},
  {name:'砂雷返し',shape:'cleave',reach:4,angle:-.4,push:.9},
  {name:'雷砂・二重震環',shape:'ring',inner:.7,reach:4.5,push:1.1,effect:'slowness'}],
  skill:{name:'雷砂の破線',shape:'fan',range:7,cone:.72,targets:4},
  ultimate:{name:'極式・雷砂の連崩',shape:'fan',range:8,cone:.55,effect:'slowness',push:1.4}},
 gear_165:{kind:'槍',a:5,steps:[
  {name:'光翼二突',shape:'thrust',reach:6.2,move:.46},
  {name:'空翼交叉',shape:'cross',reach:5.4,move:.4},
  {name:'天光の穿墜',shape:'thrust',reach:6.9,power:5,backBonus:5}],
  skill:{name:'天光の双翼',shape:'cross',range:8,cone:.8,angle:.45,targets:3},
  ultimate:{name:'極式・天光双翼穿',shape:'cross',range:13.2,cone:.9,angle:.35,bonus:'far',push:.65}},
 gear_167:{kind:'扇',a:7,steps:[
  {name:'時雨の返舞',shape:'cross',reach:5},
  {name:'水鏡の舞',shape:'thrust',reach:5.2,effect:'slowness'},
  {name:'時雨・二重環',shape:'ring',inner:1,reach:5.4,effect:'slowness'}],
  skill:{name:'時雨の封環',shape:'ring',range:7.5,inner:1,targets:6},
  ultimate:{name:'極式・時雨の封刻環',shape:'ring',range:8.5,inner:.8,effect:'slowness',push:.8}},
 gear_176:{kind:'剣',a:16,steps:[
  {name:'夢星の裏渡り',shape:'thrust',reach:4.4,move:.45,backBonus:5},
  {name:'星影の交差',shape:'cross',reach:4.2,backBonus:5},
  {name:'夢星の残月',shape:'ring',inner:.6,reach:4.3,backBonus:7,effect:'weakness'}],
  skill:{name:'夢星の幻交叉',shape:'cross',range:5.5,cone:.55,angle:.5,targets:4},
  ultimate:{name:'極式・夢星の幻月',shape:'ring',range:8.3,inner:1.2,bonus:'behind',effect:'weakness',push:.65}},
 gear_177:{kind:'斧',a:17,steps:[
  {name:'凍響の踏斬',shape:'thrust',reach:4.1,effect:'slowness'},
  {name:'雪音の交刃',shape:'cross',reach:4.3,effect:'slowness'},
  {name:'凍響・二重残環',shape:'ring',inner:.8,reach:4.7,push:1,effect:'slowness'}],
  skill:{name:'雪音の残響環',shape:'ring',range:6.3,inner:.8,targets:6},
  ultimate:{name:'極式・凍響の大円舞',shape:'ring',range:7.2,inner:.6,effect:'slowness',push:1.1}},
 gear_180:{kind:'ハンマー',a:0,steps:[
  {name:'風砕の交打',shape:'cross',reach:4.2,push:.8},
  {name:'旋風の返突',shape:'thrust',reach:4.8,push:1},
  {name:'暴風の大旋打',shape:'spin',reach:4.7,power:4,push:1.4}],
  skill:{name:'暴風の吹返し',shape:'fan',range:7,cone:0,targets:6},
  ultimate:{name:'極式・暴風の大回廊',shape:'ring',range:8.2,inner:.4,push:1.7}},
 gear_181:{kind:'槍',a:1,steps:[
  {name:'水脈の疾突',shape:'thrust',reach:5.9,move:.42},
  {name:'土波の大薙ぎ',shape:'cleave',reach:5.2,push:1},
  {name:'水土の貫流',shape:'thrust',reach:6.3,power:3,push:1.2,effect:'slowness'}],
  skill:{name:'水土の奔流穿ち',shape:'fan',range:8.4,cone:.84,targets:3},
  ultimate:{name:'極式・水土の大奔流',shape:'fan',range:9.3,cone:.8,effect:'slowness',push:1.2}},
 gear_183:{kind:'扇',a:3,steps:[
  {name:'虹土の双風',shape:'cross',reach:4.9,push:.8},
  {name:'七彩の返風',shape:'thrust',reach:5.1,push:.8},
  {name:'土虹の大環舞',shape:'ring',inner:.7,reach:5.1,push:1.3,effect:'weakness'}],
  skill:{name:'虹土の七彩風',shape:'fan',range:8.1,cone:0,targets:6},
  ultimate:{name:'極式・七彩の崩環',shape:'ring',range:9.3,inner:.7,effect:'weakness',push:1.4}}
});
function signature(g){const s=SIGNATURES[g?.id];return s&&g.rank===(s.rank??3)&&g.kind===s.kind&&g.a===s.a?s:undefined;}
export const CATALOG_SIGNATURE_IDS=Object.freeze(Object.keys(SIGNATURES));
export function catalogSignatureStep(g,stage){return Number.isInteger(stage)&&stage>=1&&stage<=3?signature(g)?.steps[stage-1]:undefined;}
const signatureParticles={0:'shot_wind',1:'shot_wind',3:'shot_sand',4:'shot_spark',5:'shot_frost',7:'shot_time',8:'shot_frost',9:'shot_time',11:'shot_frost',12:'shot_sand',13:'shot_spore',15:'shot_wind',16:'shot_shadow',17:'shot_spark',19:'shot_frost'};
export function catalogSignatureParticle(g){return signature(g)?`hakkai:${signatureParticles[g.a]??'wind_trace'}`:catalogBowSignature(g)?.trail.particle??catalogStaffShieldSignature(g)?.trace.particle;}
export function catalogSignatureSkill(g){const s=signature(g)?.skill??catalogBowSignature(g)?.skill??catalogStaffShieldSignature(g)?.skill;return s?{...s,particle:catalogSignatureParticle(g)}:undefined;}
export function catalogSignatureUltimate(g){return signature(g)?.ultimate??catalogBowSignature(g)?.ultimate??catalogStaffShieldSignature(g)?.ultimate;}
export function catalogSignatureDescription(g){
 const s=catalogSignatureSkill(g);if(!s)return;
 const shape={fan:'前方扇',cross:'二方向の交叉',ring:'周囲の環'}[s.shape];
 return `${s.name}（通常時：${shape} / 射程${s.range} / 最大${s.targets}体${s.inner?` / 内側${s.inner}は死角`:''}）`;
}
// Fail closed if a path cannot be inspected. A friendly entity in the ray is
// an obstruction, even though it is excluded from the target list itself.
export function signatureSkillLineClear(p,target,visibleFrom){
 try{
  if(!p?.isValid||!target?.isValid||p.dimension.id!==target.dimension.id||!isCombatTarget(target,p))return false;
  const a=p.getHeadLocation(),b=target.getHeadLocation(),dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,n=Math.hypot(dx,dy,dz);
  if(!Number.isFinite(n)||n<.01||!visibleFrom(p,b))return false;
  const d=p.dimension,dir={x:dx/n,y:dy/n,z:dz/n};
  for(let i=0;i<=Math.ceil(n);i++){const k=Math.min(i,n);if(!d.isChunkLoaded({x:a.x+dir.x*k,y:a.y+dir.y*k,z:a.z+dir.z*k}))return false;}
  return !d.getEntitiesFromRay(a,dir,{maxDistance:n,ignoreBlockCollision:false}).some(h=>h.entity?.isValid&&h.entity.id!==p.id&&h.entity.id!==target.id&&!isCombatTarget(h.entity,p)&&(!Number.isFinite(h.distance)||h.distance<0||h.distance<=n+1e-6));
 }catch{return false;}
}
export function signatureSkillContains(spec,origin,view,pos,extra=0){
 const dx=pos.x-origin.x,dy=pos.y-origin.y,dz=pos.z-origin.z,r=Math.hypot(dx,dz),n=Math.hypot(view?.x??0,view?.z??0),range=spec.range+extra;
 if(![dx,dy,dz,r,n,range].every(Number.isFinite)||n<.01||r<(spec.inner??.25)||r>range||Math.hypot(r,dy)>range||Math.abs(dy)>3)return false;
 if(spec.shape==='ring')return true;
 const dot=(dx*view.x+dz*view.z)/(r*n);
 if(spec.shape==='cross'){
  const side=(dz*view.x-dx*view.z)/(r*n),c=Math.cos(spec.angle),s=Math.sin(spec.angle);
  return Math.max(dot*c+side*s,dot*c-side*s)>=spec.cone;
 }
 return dot>=spec.cone;
}
// A bounded cosmetic outline of the selected skill's area at cast time.
// It has no hitbox of its own; the caller still checks all actual targets.
export function showSignatureSkill(p,spec,view,extra=0){
 const pos=p?.location,n=Math.hypot(view?.x??0,view?.z??0),radius=spec?.range+extra;
 if(!pos||![pos.x,pos.y,pos.z,n,radius].every(Number.isFinite)||n<.01||radius<=0)return;
 const facing=Math.atan2(view.z,view.x),emit=(a,r,i)=>{
  try{p.dimension.spawnParticle(i%4===0?'hakkai:wind_burst':(spec.particle??'hakkai:wind_trace'),{x:pos.x+Math.cos(a)*r,y:pos.y+.7+(i%3)*.12,z:pos.z+Math.sin(a)*r});}catch{}
 };
 if(spec.shape==='ring'){
  for(let i=0;i<24;i++){const a=i*Math.PI/12;emit(a,radius*.96,i);}
  if(spec.inner>0)for(let i=0;i<12;i++)emit(i*Math.PI/6,spec.inner,i);
  return;
 }
 const half=Math.acos(Math.max(-1,Math.min(1,spec.cone)))*.995,centres=spec.shape==='cross'?[facing-spec.angle,facing+spec.angle]:[facing];
 for(const centre of centres)for(let i=0;i<18;i++)emit(centre-half+2*half*i/17,radius*.96,i);
}
