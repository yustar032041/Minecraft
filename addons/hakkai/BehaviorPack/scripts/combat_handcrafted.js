import {specialHandcraftedCombat} from './combat_handcrafted_special.js';
// First independently keyed weapon study. Explicit timing here matches the
// handwritten resource animation; it does not claim Bedrock rendering works.
// Shared hit safety, costs and cooldowns still apply to every phase.
const DREAM_STAR_I=Object.freeze({
 id:'gear_016',kind:'剣',a:16,rank:1,
 steps:[
  {name:'夢星・踏み刺し',shape:'thrust',reach:4.2,windup:4,recovery:12,pulses:[0],move:.42,power:0,handAnimation:'hand_dreamstar_1'},
  {name:'夢星・返り星',shape:'cleave',reach:3.8,angle:-.45,windup:5,recovery:14,pulses:[0],move:.32,power:1,handAnimation:'hand_dreamstar_2'},
  {name:'夢星・交差残光',shape:'cross',reach:4,windup:4,recovery:19,pulses:[0,7],move:.36,power:-1,secondPulseBonus:3,backBonus:3,handAnimation:'hand_dreamstar_3'}
 ],
 airAnimation:'hand_dreamstar_air',guardAnimation:'hand_dreamstar_guard',parryAnimation:'hand_dreamstar_parry',skillAnimation:'hand_dreamstar_skill',skillImpact:5,chargedAnimation:'hand_dreamstar_charged',chargedImpact:8,ultimateAnimation:'hand_dreamstar_ultimate',ultimateImpact:9,guide:'夢星：通常技は5、溜め技は8、必殺は9 tick後に判定。持ち替え・攻撃などで中断すると費用は戻りません。'
});
export function handcraftedCombat(g){
 if(!g)return undefined;
 const special=specialHandcraftedCombat(g);if(special)return special;
 if(g.kind==='剣'&&g.a===16&&g.modifier===8&&((g.id==='gear_016'&&g.rank===1)||(g.id==='gear_096'&&g.rank===2)||(g.id==='gear_176'&&g.rank===3)))return DREAM_STAR_I;
 return PROFILES.find(p=>p.kind===g.kind&&p.a===g.a&&p.modifier===g.modifier&&p.ids[g.rank-1]===g.id);
}

// Each series has its own choreography and timings; available I/II/III tiers
// share motion, while their catalog stats, skill and ultimate profiles remain
// tier-specific. IDs and metadata are matched explicitly, never by rank alone.
const SERIES=[
 {ids:['gear_001','gear_081','gear_161'],kind:'斧',a:1,modifier:3,key:'tideaxe',skillImpact:7,chargedImpact:10,ultimateImpact:12,steps:[
  {name:'潮土・兜割り',shape:'cleave',reach:3.7,angle:-.24,windup:7,recovery:16,pulses:[0],move:.22,power:3},
  {name:'潮土・引き波',shape:'cleave',reach:4,angle:.48,windup:6,recovery:15,pulses:[0],move:.26,push:.65},
  {name:'潮土・大渦砕き',shape:'spin',reach:4.1,windup:8,recovery:24,pulses:[0],move:.25,power:6,push:1.05}]},
 {ids:['gear_004','gear_084','gear_164'],kind:'ハンマー',a:4,modifier:12,key:'thunderhammer',skillImpact:9,chargedImpact:12,ultimateImpact:14,steps:[
  {name:'雷砂・落雷打',shape:'cleave',reach:3.5,angle:0,windup:8,recovery:18,pulses:[0],move:.18,power:4},
  {name:'雷砂・地鳴り返し',shape:'cleave',reach:3.8,angle:.38,windup:7,recovery:17,pulses:[0],move:.19,push:.8},
  {name:'雷砂・轟震二打',shape:'thrust',reach:4.2,windup:8,recovery:27,pulses:[0,9],move:.20,power:0,secondPulseBonus:4,effect:'slowness'}]},
 {ids:['gear_005','gear_085','gear_165'],kind:'槍',a:5,modifier:15,key:'skyspear',skillImpact:5,chargedImpact:8,ultimateImpact:10,steps:[
  {name:'光空・羽先突き',shape:'thrust',reach:5.6,windup:4,recovery:11,pulses:[0],move:.40},
  {name:'光空・翼払い',shape:'cleave',reach:4.8,angle:-.5,windup:5,recovery:13,pulses:[0],move:.32},
  {name:'光空・双翼穿ち',shape:'thrust',reach:6.3,windup:4,recovery:20,pulses:[0,7],move:.42,power:-1,secondPulseBonus:3}]},
 {ids:['gear_007','gear_087','gear_167'],kind:'扇',a:7,modifier:1,key:'timefan',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'時水・さざ波',shape:'cleave',reach:4.5,angle:.42,windup:4,recovery:12,pulses:[0],move:.26},
  {name:'時水・逆波',shape:'cleave',reach:4.7,angle:-.5,windup:5,recovery:13,pulses:[0],move:.26,effect:'slowness'},
  {name:'時水・刻の波環',shape:'ring',inner:1.2,reach:5,windup:6,recovery:22,pulses:[0,8],move:.22,power:-2,effect:'slowness'}]},
 {ids:['gear_017','gear_097','gear_177'],kind:'斧',a:17,modifier:11,key:'echoaxe',skillImpact:7,chargedImpact:10,ultimateImpact:12,steps:[
  {name:'雪音・横響',shape:'cleave',reach:3.9,angle:-.48,windup:5,recovery:14,pulses:[0],stepDirection:'left',move:.27,hop:0},
  {name:'雪音・反響交叉',shape:'cross',reach:4,windup:5,recovery:19,pulses:[0,6],stepDirection:'right',move:.25,hop:0,power:-2,secondPulseBonus:2},
  {name:'雪音・余韻環',shape:'ring',inner:1,reach:4.5,windup:7,recovery:24,pulses:[0,8],stepDirection:'back',move:.20,hop:0,power:-1,effect:'slowness'}]},
 {ids:['gear_020','gear_100','gear_180'],kind:'ハンマー',a:0,modifier:0,key:'galemallet',skillImpact:7,chargedImpact:10,ultimateImpact:12,steps:[
  {name:'風圧・駆け打ち',shape:'thrust',reach:4.2,windup:6,recovery:15,pulses:[0],stepDirection:'forward',move:.38,hop:0,push:.65},
  {name:'風圧・跳ね返し',shape:'cleave',reach:4,angle:.45,windup:5,recovery:14,pulses:[0],stepDirection:'left',move:.30,hop:.12},
  {name:'風圧・跳旋',shape:'spin',reach:4.4,windup:7,recovery:23,pulses:[0,8],stepDirection:'right',move:.30,hop:.18,power:-2,push:.7}]},
 {ids:['gear_021','gear_101','gear_181'],kind:'槍',a:1,modifier:3,key:'tidespear',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'水土・退き潮突き',shape:'thrust',reach:5.5,windup:5,recovery:12,pulses:[0],stepDirection:'back',move:.27,hop:0},
  {name:'水土・横波払い',shape:'cleave',reach:4.8,angle:.5,windup:6,recovery:15,pulses:[0],stepDirection:'right',move:.30,hop:0,push:.65},
  {name:'水土・寄せ波二穿',shape:'thrust',reach:6,windup:7,recovery:23,pulses:[0,7],stepDirection:'forward',move:.35,hop:0,power:-1,secondPulseBonus:4}]},
 {ids:['gear_023','gear_103','gear_183'],kind:'扇',a:3,modifier:9,key:'prismfan',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'土虹・扇返し',shape:'cleave',reach:4.3,angle:.5,windup:4,recovery:12,pulses:[0],stepDirection:'right',move:.30,hop:0},
  {name:'土虹・交風',shape:'cross',reach:4.6,windup:5,recovery:18,pulses:[0,6],stepDirection:'left',move:.28,hop:0,power:-2},
  {name:'土虹・虹の輪',shape:'ring',inner:1.35,reach:5.1,windup:7,recovery:22,pulses:[0],stepDirection:'back',move:.24,hop:0,push:.8}]},
 {ids:['gear_048','gear_128'],kind:'剣',a:8,modifier:4,key:'starsword',skillImpact:4,chargedImpact:7,ultimateImpact:9,steps:[
  {name:'星雷・閃き',shape:'thrust',reach:4.3,windup:3,recovery:10,pulses:[0],stepDirection:'forward',move:.45,hop:0},
  {name:'星雷・雷返し',shape:'cleave',reach:3.9,angle:-.48,windup:4,recovery:13,pulses:[0],stepDirection:'right',move:.40,hop:0},
  {name:'星雷・双閃交叉',shape:'cross',reach:4.4,windup:4,recovery:20,pulses:[0,7],stepDirection:'left',move:.40,hop:0,power:-2,secondPulseBonus:3}]},
 {ids:['gear_033','gear_113'],kind:'斧',a:13,modifier:19,key:'groveaxe',skillImpact:7,chargedImpact:10,ultimateImpact:12,steps:[
  {name:'森湖・踏み割り',shape:'cleave',reach:3.8,angle:-.45,windup:6,recovery:15,pulses:[0],stepDirection:'forward',move:.30,hop:0,power:2},
  {name:'森湖・梢返し',shape:'cross',reach:4.1,windup:6,recovery:20,pulses:[0,7],stepDirection:'left',move:.25,hop:0,power:-1},
  {name:'森湖・跳び大薙ぎ',shape:'ring',inner:.6,reach:4.3,windup:8,recovery:24,pulses:[0],stepDirection:'forward',move:.28,hop:.14,power:5,push:.9}]},
 {ids:['gear_036','gear_116'],kind:'ハンマー',a:16,modifier:8,key:'dreamhammer',skillImpact:8,chargedImpact:11,ultimateImpact:13,steps:[
  {name:'夢星・跳ね落とし',shape:'cleave',reach:3.8,angle:0,windup:7,recovery:17,pulses:[0],stepDirection:'forward',move:.27,hop:.16,power:3},
  {name:'夢星・星退き',shape:'cleave',reach:4,angle:-.40,windup:6,recovery:16,pulses:[0],stepDirection:'back',move:.23,hop:0,push:.65},
  {name:'夢星・星落ち震環',shape:'ring',inner:.65,reach:4.4,windup:9,recovery:26,pulses:[0],stepDirection:'forward',move:.25,hop:.20,power:6,effect:'slowness'}]},
 {ids:['gear_037','gear_117'],kind:'槍',a:17,modifier:11,key:'echospear',skillImpact:5,chargedImpact:8,ultimateImpact:10,steps:[
  {name:'雪音・細突き',shape:'thrust',reach:5.6,windup:4,recovery:12,pulses:[0],stepDirection:'forward',move:.34,hop:0},
  {name:'雪音・返響二突',shape:'thrust',reach:5.7,windup:5,recovery:19,pulses:[0,6],stepDirection:'back',move:.26,hop:0,power:-2},
  {name:'雪音・跳び連穿',shape:'thrust',reach:6.1,windup:5,recovery:22,pulses:[0,7],stepDirection:'forward',move:.38,hop:.12,power:-1,secondPulseBonus:3}]},
 {ids:['gear_039','gear_119'],kind:'扇',a:19,modifier:17,key:'lakefan',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'湖音・左波',shape:'cleave',reach:4.5,angle:-.48,windup:4,recovery:12,pulses:[0],stepDirection:'left',move:.30,hop:0},
  {name:'湖音・水面交響',shape:'cross',reach:4.7,windup:5,recovery:19,pulses:[0,7],stepDirection:'right',move:.28,hop:.12,power:-2},
  {name:'湖音・跳び波環',shape:'ring',inner:1.1,reach:5,windup:6,recovery:22,pulses:[0,8],stepDirection:'back',move:.22,hop:.14,power:-2,effect:'slowness'}]},
 {ids:['gear_064','gear_144'],kind:'剣',a:4,modifier:12,key:'stormsword',skillImpact:5,chargedImpact:8,ultimateImpact:10,steps:[
  {name:'雷砂・跳び踏突',shape:'thrust',reach:4.2,windup:4,recovery:11,pulses:[0],stepDirection:'forward',move:.38,hop:.12},
  {name:'雷砂・横跳ね返し',shape:'cleave',reach:4,angle:-.45,windup:5,recovery:14,pulses:[0],stepDirection:'left',move:.32,hop:.14},
  {name:'雷砂・閃砂交叉',shape:'cross',reach:4.1,windup:5,recovery:21,pulses:[0,7],stepDirection:'forward',move:.36,hop:0,power:-1,secondPulseBonus:2}]},
 {ids:['gear_049','gear_129'],kind:'斧',a:9,modifier:7,key:'rainbowaxe',skillImpact:7,chargedImpact:10,ultimateImpact:12,steps:[
  {name:'虹時・片翼割り',shape:'cleave',reach:3.8,angle:.5,windup:6,recovery:15,pulses:[0],stepDirection:'right',move:.27,hop:0,power:2},
  {name:'虹時・交刻',shape:'cross',reach:4,windup:5,recovery:18,pulses:[0,7],stepDirection:'left',move:.26,hop:0,power:-2},
  {name:'虹時・残刻環',shape:'ring',inner:1.1,reach:4.5,windup:7,recovery:24,pulses:[0,9],stepDirection:'back',move:.22,hop:0,power:-1,effect:'slowness'}]},
 {ids:['gear_052','gear_132'],kind:'ハンマー',a:12,modifier:16,key:'dunehammer',skillImpact:9,chargedImpact:12,ultimateImpact:14,steps:[
  {name:'砂夢・重落とし',shape:'cleave',reach:3.6,angle:0,windup:8,recovery:18,pulses:[0],stepDirection:'forward',move:.18,hop:0,power:4},
  {name:'砂夢・掬い返し',shape:'cleave',reach:3.9,angle:-.4,windup:7,recovery:17,pulses:[0],stepDirection:'back',move:.20,hop:0,push:.8},
  {name:'砂夢・跳震二重環',shape:'ring',inner:.6,reach:4.4,windup:9,recovery:27,pulses:[0,8],stepDirection:'forward',move:.22,hop:.15,power:-1,effect:'slowness'}]},
 {ids:['gear_053','gear_133'],kind:'槍',a:13,modifier:19,key:'grovespear',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'森湖・守り突き',shape:'thrust',reach:5.5,windup:5,recovery:12,pulses:[0],stepDirection:'back',move:.25,hop:0},
  {name:'森湖・枝払い',shape:'cross',reach:4.8,windup:5,recovery:14,pulses:[0],stepDirection:'left',move:.29,hop:0},
  {name:'森湖・穿ち守輪',shape:'thrust',reach:6,windup:6,recovery:23,pulses:[0,8],pulseGeometry:[{shape:'thrust',reach:6,inner:.25},{shape:'ring',inner:1.7,reach:4.8}],stepDirection:'forward',move:.34,hop:.12,power:-1,push:.6,effect:'slowness'}]},
 {ids:['gear_055','gear_135'],kind:'扇',a:15,modifier:5,key:'skyfan',skillImpact:5,chargedImpact:8,ultimateImpact:10,steps:[
  {name:'空光・翼駆け',shape:'cleave',reach:4.5,angle:.45,windup:4,recovery:12,pulses:[0],stepDirection:'forward',move:.34,hop:.12},
  {name:'空光・翼返し',shape:'cross',reach:4.7,windup:5,recovery:18,pulses:[0,7],stepDirection:'right',move:.30,hop:.12,power:-2},
  {name:'空光・翔風から翼環',shape:'thrust',reach:5.2,windup:6,recovery:23,pulses:[0,8],pulseGeometry:[{shape:'thrust',reach:5.2,inner:.25},{shape:'ring',inner:1.4,reach:5}],stepDirection:'left',move:.28,hop:.16,power:-1,push:.6}]},
 {ids:['gear_065','gear_145'],kind:'斧',a:5,modifier:15,key:'wingaxe',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'光空・跳び断ち',shape:'cleave',reach:3.8,angle:-.4,windup:5,recovery:14,pulses:[0],stepDirection:'forward',move:.32,hop:.14,power:1},
  {name:'光空・横翼返し',shape:'cleave',reach:4,angle:.5,windup:6,recovery:15,pulses:[0],stepDirection:'right',move:.27,hop:0,push:.6},
  {name:'光空・穿ち翼薙ぎ',shape:'thrust',reach:4.6,windup:7,recovery:23,pulses:[0,8],pulseGeometry:[{shape:'thrust',reach:4.6,inner:.25},{shape:'cleave',reach:4.2,inner:.25,angle:-.42}],stepDirection:'forward',move:.30,hop:.12,power:-1,push:.45,secondPulseBonus:3}]},
 {ids:['gear_068','gear_148'],kind:'ハンマー',a:8,modifier:4,key:'starhammer',skillImpact:8,chargedImpact:11,ultimateImpact:13,steps:[
  {name:'星雷・駆け穿ち',shape:'thrust',reach:4.4,windup:7,recovery:16,pulses:[0],stepDirection:'forward',move:.32,hop:0,power:3},
  {name:'星雷・引き返し',shape:'cleave',reach:4,angle:.38,windup:6,recovery:15,pulses:[0],stepDirection:'back',move:.22,hop:0,push:.7},
  {name:'星雷・穿ち星環',shape:'thrust',reach:4.8,windup:8,recovery:26,pulses:[0,8],pulseGeometry:[{shape:'thrust',reach:4.8,inner:.25},{shape:'ring',reach:4.5,inner:1}],stepDirection:'forward',move:.28,hop:.12,power:-1,push:.7,secondPulseBonus:4}]},
 {ids:['gear_069','gear_149'],kind:'槍',a:9,modifier:7,key:'rainbowspear',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'虹時・退き刺し',shape:'thrust',reach:5.5,windup:5,recovery:12,pulses:[0],stepDirection:'back',move:.27,hop:0},
  {name:'虹時・跳び交穿',shape:'cross',reach:5,windup:5,recovery:18,pulses:[0,7],stepDirection:'right',move:.30,hop:.12,power:-2},
  {name:'虹時・閃穿り返し',shape:'thrust',reach:6,windup:6,recovery:23,pulses:[0,8],pulseGeometry:[{shape:'thrust',reach:6,inner:.25},{shape:'cleave',reach:4.9,inner:.25,angle:-.44}],stepDirection:'left',move:.30,hop:.14,power:-1,secondPulseBonus:3}]},
 {ids:['gear_071','gear_151'],kind:'扇',a:11,modifier:13,key:'snowfan',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'雪森・左霜',shape:'cleave',reach:4.5,angle:-.5,windup:4,recovery:12,pulses:[0],stepDirection:'left',move:.28,hop:0},
  {name:'雪森・霜交舞',shape:'cross',reach:4.6,windup:5,recovery:18,pulses:[0,7],stepDirection:'right',move:.27,hop:.12,power:-2},
  {name:'雪森・凍輪から雪払い',shape:'ring',inner:1.2,reach:4.9,windup:7,recovery:24,pulses:[0,8],pulseGeometry:[{shape:'ring',reach:4.9,inner:1.2},{shape:'cleave',reach:4.7,inner:.25,angle:.44}],stepDirection:'back',move:.23,hop:.14,power:-1,effect:'slowness'}]},
 {ids:['gear_080','gear_160'],kind:'剣',a:0,modifier:0,key:'windsword',skillImpact:4,chargedImpact:7,ultimateImpact:9,steps:[
  {name:'風・跳び駆け',shape:'thrust',reach:4.2,windup:3,recovery:10,pulses:[0],stepDirection:'forward',move:.44,hop:.10},
  {name:'風・横流し',shape:'cleave',reach:3.9,angle:.45,windup:4,recovery:13,pulses:[0],stepDirection:'right',move:.38,hop:0},
  {name:'風・跳旋二閃',shape:'spin',reach:4.1,windup:5,recovery:21,pulses:[0,7],stepDirection:'left',move:.36,hop:.16,power:-2,push:.6}]},
 {ids:['gear_032','gear_112'],kind:'剣',a:12,modifier:16,key:'sandsword',skillImpact:6,chargedImpact:9,ultimateImpact:11,steps:[
  {name:'砂夢・地走り',shape:'cleave',reach:3.6,angle:-.48,windup:5,recovery:13,pulses:[0],move:.30},
  {name:'砂夢・砂潜り突き',shape:'thrust',reach:4.3,windup:4,recovery:12,pulses:[0],move:.37,backBonus:3},
  {name:'砂夢・封断',shape:'cleave',reach:4.2,angle:.12,windup:8,recovery:22,pulses:[0],move:.24,power:7,effect:'slowness'}]}
];
const PROFILES=SERIES.map(s=>Object.freeze({...s,
 steps:s.steps.map((step,i)=>Object.freeze({...step,handAnimation:`hand_${s.key}_${i+1}`})),
 airAnimation:`hand_${s.key}_air`,guardAnimation:`hand_${s.key}_guard`,parryAnimation:`hand_${s.key}_parry`,skillAnimation:`hand_${s.key}_skill`,chargedAnimation:`hand_${s.key}_charged`,ultimateAnimation:`hand_${s.key}_ultimate`,
 guide:`専用動作：通常技 ${s.skillImpact}・しゃがみ技 ${s.chargedImpact}・必殺 ${s.ultimateImpact} tick後に判定。中断しても消費は戻りません。`
}));
