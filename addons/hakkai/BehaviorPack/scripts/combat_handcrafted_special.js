// Eighteen independent endgame weapon profiles (ten v7 + eight v8.0.0 legends). Attack resolution, stamina,
// collision and friendly-fire checks are shared infrastructure; timings,
// footprints, animation ids, movement and skills are authored per weapon.
const definitions=[
 {id:'warden_blade_0',kind:'剣',a:0,modifier:0,index:0,key:'gale',skillImpact:4,chargedImpact:7,ultimateImpact:9,skill:{name:'風裂・疾風',shape:'fan',range:6.8,cone:.78,targets:3,particle:'hakkai:shot_wind'},steps:[
  {name:'風駆け',shape:'thrust',reach:4.5,windup:3,recovery:10,pulses:[0],stepDirection:'forward',move:.46,hop:.10},
  {name:'横風',shape:'cleave',reach:4,angle:-.5,windup:4,recovery:12,pulses:[0],stepDirection:'left',move:.40,hop:0},
  {name:'疾風連旋',shape:'spin',reach:4.1,windup:4,recovery:19,pulses:[0,7],stepDirection:'right',move:.44,hop:.14,power:-2}]},
 {id:'warden_blade_1',kind:'剣',a:10,modifier:10,index:1,key:'mist',skillImpact:5,chargedImpact:8,ultimateImpact:10,skill:{name:'霧縫い・幻惑',shape:'cross',range:5.5,cone:.65,angle:.5,targets:4,particle:'hakkai:shot_spore'},steps:[
  {name:'霞返し',shape:'cleave',reach:3.8,angle:-.48,windup:4,recovery:11,pulses:[0],stepDirection:'left',move:.35,hop:0},
  {name:'霧渡り',shape:'thrust',reach:4.1,windup:4,recovery:12,pulses:[0],stepDirection:'right',move:.40,hop:.10,backBonus:4},
  {name:'幻惑の交差',shape:'cross',reach:4,windup:4,recovery:20,pulses:[0,7],stepDirection:'back',move:.34,hop:0,effect:'weakness'}]},
 {id:'warden_blade_2',kind:'剣',a:12,modifier:12,index:2,key:'burial',skillImpact:7,chargedImpact:10,ultimateImpact:12,skill:{name:'砂葬・重圧',shape:'ring',range:5,inner:.6,targets:5,particle:'hakkai:shot_sand'},steps:[
  {name:'砂断ち',shape:'cleave',reach:3.5,angle:-.3,windup:6,recovery:15,pulses:[0],stepDirection:'forward',move:.23,hop:0,power:4},
  {name:'砂払い',shape:'cleave',reach:3.8,angle:.48,windup:6,recovery:15,pulses:[0],stepDirection:'back',move:.22,hop:0,push:.7},
  {name:'砂葬の衝撃',shape:'spin',reach:4,windup:8,recovery:23,pulses:[0],stepDirection:'forward',move:.24,hop:.12,power:7,effect:'slowness',push:1.05}]},
 {id:'warden_blade_3',kind:'剣',a:11,modifier:11,index:3,key:'mirror',skillImpact:5,chargedImpact:8,ultimateImpact:10,skill:{name:'氷鏡・凍縛',shape:'fan',range:6.6,cone:.88,targets:2,particle:'hakkai:shot_frost'},steps:[
  {name:'氷突き',shape:'thrust',reach:4.7,windup:4,recovery:11,pulses:[0],stepDirection:'forward',move:.30,hop:0},
  {name:'鏡返し',shape:'cleave',reach:3.9,angle:.42,windup:5,recovery:13,pulses:[0],stepDirection:'back',move:.28,hop:0,effect:'slowness'},
  {name:'凍縛の連突',shape:'thrust',reach:5,windup:5,recovery:21,pulses:[0,8],stepDirection:'forward',move:.30,hop:0,effect:'slowness',secondPulseBonus:3}]},
 {id:'warden_blade_4',kind:'剣',a:4,modifier:4,index:4,key:'lightning',skillImpact:3,chargedImpact:6,ultimateImpact:8,skill:{name:'雷迅・閃撃',shape:'fan',range:7.2,cone:.9,targets:3,particle:'hakkai:shot_spark'},steps:[
  {name:'雷踏み',shape:'thrust',reach:4.3,windup:3,recovery:10,pulses:[0],stepDirection:'forward',move:.50,hop:.10},
  {name:'返し閃',shape:'cleave',reach:3.9,angle:.5,windup:3,recovery:10,pulses:[0],stepDirection:'right',move:.44,hop:0},
  {name:'閃撃二連',shape:'thrust',reach:4.8,windup:3,recovery:18,pulses:[0,7],stepDirection:'forward',move:.48,hop:.10,power:-2,secondPulseBonus:3}]},
 {id:'warden_blade_5',kind:'剣',a:6,modifier:6,index:5,key:'shadow',skillImpact:5,chargedImpact:8,ultimateImpact:10,skill:{name:'深影・衰弱',shape:'fan',range:5.6,cone:.4,targets:3,particle:'hakkai:shot_shadow'},steps:[
  {name:'影刺し',shape:'thrust',reach:4.1,windup:4,recovery:11,pulses:[0],stepDirection:'left',move:.32,hop:0,backBonus:5},
  {name:'影払い',shape:'cleave',reach:3.9,angle:.5,windup:5,recovery:13,pulses:[0],stepDirection:'back',move:.35,hop:0,backBonus:5},
  {name:'背影の裂断',shape:'cross',reach:4.2,windup:5,recovery:21,pulses:[0,7],stepDirection:'right',move:.38,hop:0,backBonus:8,effect:'weakness'}]},
 {id:'warden_blade_6',kind:'剣',a:15,modifier:15,index:6,key:'cloud',skillImpact:5,chargedImpact:8,ultimateImpact:10,skill:{name:'雲翼・浮遊',shape:'ring',range:6,inner:1.1,targets:4,particle:'hakkai:shot_wind'},steps:[
  {name:'翼駆け',shape:'thrust',reach:4.3,windup:4,recovery:11,pulses:[0],stepDirection:'forward',move:.42,hop:.20},
  {name:'雲払い',shape:'cleave',reach:4.1,angle:.5,windup:5,recovery:13,pulses:[0],stepDirection:'right',move:.38,hop:.16},
  {name:'雲翼の輪',shape:'ring',inner:1.25,reach:4.6,windup:6,recovery:22,pulses:[0],stepDirection:'left',move:.40,hop:.20,power:3}]},
 {id:'warden_blade_7',kind:'剣',a:7,modifier:7,index:7,key:'time',skillImpact:6,chargedImpact:9,ultimateImpact:11,skill:{name:'時環・遅刻',shape:'ring',range:5.6,inner:1,targets:4,particle:'hakkai:shot_time'},steps:[
  {name:'刻み斬り',shape:'cleave',reach:3.9,angle:-.42,windup:5,recovery:13,pulses:[0],stepDirection:'back',move:.27,hop:0},
  {name:'時返し',shape:'thrust',reach:4.3,windup:5,recovery:13,pulses:[0],stepDirection:'left',move:.27,hop:0},
  {name:'時環・残響',shape:'ring',inner:1,reach:4.5,windup:5,recovery:22,pulses:[0,9],stepDirection:'right',move:.28,hop:0,effect:'slowness'}]},
 {id:'ult_sword',kind:'剣',a:7,modifier:9,key:'endsword',skillImpact:6,chargedImpact:9,ultimateImpact:12,skill:{name:'終刻・斬風',shape:'cross',range:6.8,cone:.62,angle:.5,targets:5,particle:'hakkai:shot_time'},steps:[
  {name:'終刻の踏み',shape:'thrust',reach:4.5,windup:4,recovery:11,pulses:[0],stepDirection:'forward',move:.42,hop:.12},
  {name:'終刻の交差',shape:'cross',reach:4.2,windup:5,recovery:19,pulses:[0,7],stepDirection:'right',move:.34,hop:0},
  {name:'終刻の大旋風',shape:'spin',reach:4.5,windup:6,recovery:23,pulses:[0,8],stepDirection:'left',move:.38,hop:.15,power:1}]},
 {id:'ult_axe',kind:'斧',a:7,modifier:9,key:'endaxe',skillImpact:8,chargedImpact:11,ultimateImpact:14,skill:{name:'終刻・断風',shape:'ring',range:6,inner:.8,targets:6,particle:'hakkai:shot_time'},steps:[
  {name:'終刻の叩き',shape:'cleave',reach:3.8,angle:-.25,windup:7,recovery:16,pulses:[0],stepDirection:'forward',move:.28,hop:0,power:4},
  {name:'終刻の払い',shape:'cleave',reach:4,angle:.45,windup:6,recovery:15,pulses:[0],stepDirection:'left',move:.30,hop:0,power:2},
  {name:'終刻の断環',shape:'ring',inner:.8,reach:4.8,windup:9,recovery:26,pulses:[0],stepDirection:'forward',move:.25,hop:.14,power:8,push:1.2}]} ,
 // v8.0.0 伝説の銘品 8本（legend_weapons.js）。種類は剣・扇・槍・ハンマー・斧に分かれる。
 {id:'legend_0',kind:'剣',a:0,modifier:0,legend:0,key:'legend0',skillImpact:4,chargedImpact:6,ultimateImpact:8,skill:{name:'颯・千風',shape:'fan',range:8,cone:.7,targets:4,particle:'hakkai:legend_0'},steps:[
  {name:'颯・抜き風',shape:'thrust',reach:4.6,windup:3,recovery:9,pulses:[0],stepDirection:'forward',move:.5,hop:.1},
  {name:'颯・返し颪',shape:'cleave',reach:4.1,angle:.5,windup:3,recovery:11,pulses:[0],stepDirection:'right',move:.42,hop:0},
  {name:'颯・旋風三連',shape:'spin',reach:4.3,windup:4,recovery:20,pulses:[0,5,10],stepDirection:'left',move:.46,hop:.16,power:-3}]},
 {id:'legend_1',kind:'扇',a:10,modifier:10,legend:1,key:'legend1',skillImpact:5,chargedImpact:8,ultimateImpact:10,skill:{name:'朧月・月隠れ',shape:'ring',range:6,inner:.8,targets:5,particle:'hakkai:legend_1'},steps:[
  {name:'朧月・霞扇',shape:'cleave',reach:4.6,angle:-.5,windup:4,recovery:11,pulses:[0],stepDirection:'left',move:.32,hop:0},
  {name:'朧月・月影返し',shape:'cross',reach:4.8,windup:5,recovery:17,pulses:[0,6],stepDirection:'back',move:.3,hop:.1,power:-2,backBonus:4},
  {name:'朧月・満ち欠け',shape:'ring',inner:1.2,reach:5.3,windup:6,recovery:22,pulses:[0,8],stepDirection:'right',move:.26,hop:.12,power:-1,effect:'slowness'}]},
 {id:'legend_2',kind:'槍',a:12,modifier:12,legend:2,key:'legend2',skillImpact:5,chargedImpact:8,ultimateImpact:10,skill:{name:'陽炎・陽炎走り',shape:'fan',range:8.5,cone:.86,targets:4,particle:'hakkai:legend_2'},steps:[
  {name:'陽炎・焔突き',shape:'thrust',reach:6,windup:4,recovery:11,pulses:[0],stepDirection:'forward',move:.42,hop:0},
  {name:'陽炎・揺らぎ二突',shape:'thrust',reach:6.1,windup:4,recovery:17,pulses:[0,6],stepDirection:'right',move:.34,hop:0,power:-2},
  {name:'陽炎・灼穿ち',shape:'thrust',reach:6.6,windup:6,recovery:22,pulses:[0,8],pulseGeometry:[{shape:'thrust',reach:6.6,inner:.25},{shape:'ring',inner:1.2,reach:4.6}],stepDirection:'forward',move:.4,hop:.12,power:0,secondPulseBonus:3}]},
 {id:'legend_3',kind:'剣',a:11,modifier:11,legend:3,key:'legend3',skillImpact:6,chargedImpact:9,ultimateImpact:11,skill:{name:'白鏡・鏡氷陣',shape:'ring',range:5.5,inner:.6,targets:6,particle:'hakkai:legend_3'},steps:[
  {name:'白鏡・氷割り',shape:'cleave',reach:4,angle:-.25,windup:5,recovery:14,pulses:[0],stepDirection:'forward',move:.26,hop:0,power:3},
  {name:'白鏡・鏡払い',shape:'cleave',reach:4.2,angle:.48,windup:5,recovery:14,pulses:[0],stepDirection:'back',move:.24,hop:0,effect:'slowness'},
  {name:'白鏡・映し斬り',shape:'cross',reach:4.5,windup:7,recovery:23,pulses:[0,8],stepDirection:'forward',move:.28,hop:.1,power:4,secondPulseBonus:3,effect:'slowness'}]},
 {id:'legend_4',kind:'ハンマー',a:4,modifier:4,legend:4,key:'legend4',skillImpact:8,chargedImpact:11,ultimateImpact:13,skill:{name:'鳴神・神鳴り',shape:'ring',range:7,inner:.6,targets:6,particle:'hakkai:legend_4'},steps:[
  {name:'鳴神・雷鎚',shape:'cleave',reach:3.8,angle:0,windup:7,recovery:16,pulses:[0],stepDirection:'forward',move:.24,hop:0,power:4},
  {name:'鳴神・太鼓返し',shape:'cleave',reach:4,angle:-.42,windup:6,recovery:15,pulses:[0],stepDirection:'left',move:.22,hop:0,push:.8},
  {name:'鳴神・天鼓轟震',shape:'ring',inner:.6,reach:4.8,windup:9,recovery:26,pulses:[0,9],stepDirection:'forward',move:.24,hop:.2,power:4,effect:'slowness'}]},
 {id:'legend_5',kind:'斧',a:6,modifier:6,legend:5,key:'legend5',skillImpact:6,chargedImpact:9,ultimateImpact:11,skill:{name:'冥灯・鬼火送り',shape:'fan',range:7,cone:.5,targets:4,particle:'hakkai:legend_5'},steps:[
  {name:'冥灯・刈り取り',shape:'cleave',reach:4.2,angle:.5,windup:5,recovery:13,pulses:[0],stepDirection:'left',move:.3,hop:0,backBonus:4},
  {name:'冥灯・灯揺らし',shape:'cross',reach:4.3,windup:5,recovery:18,pulses:[0,7],stepDirection:'back',move:.3,hop:0,power:-1,effect:'weakness'},
  {name:'冥灯・魂狩り',shape:'spin',reach:4.6,windup:7,recovery:23,pulses:[0,8],stepDirection:'right',move:.34,hop:.1,power:3,backBonus:6}]},
 {id:'legend_6',kind:'槍',a:15,modifier:15,legend:6,key:'legend6',skillImpact:6,chargedImpact:9,ultimateImpact:11,skill:{name:'天翔・天翔け',shape:'ring',range:6.5,inner:1.2,targets:6,particle:'hakkai:legend_6'},steps:[
  {name:'天翔・翔け突き',shape:'thrust',reach:6.2,windup:4,recovery:11,pulses:[0],stepDirection:'forward',move:.44,hop:.2},
  {name:'天翔・翼払い',shape:'cleave',reach:5,angle:-.48,windup:5,recovery:13,pulses:[0],stepDirection:'right',move:.36,hop:.16},
  {name:'天翔・急降下',shape:'thrust',reach:6.4,windup:6,recovery:22,pulses:[0,8],pulseGeometry:[{shape:'thrust',reach:6.4,inner:.25},{shape:'ring',inner:1,reach:4.6}],stepDirection:'forward',move:.4,hop:.24,power:1,push:.6}]},
 {id:'legend_7',kind:'剣',a:7,modifier:7,legend:7,key:'legend7',skillImpact:6,chargedImpact:9,ultimateImpact:12,skill:{name:'刻断・刻止め',shape:'ring',range:6.5,inner:1,targets:6,particle:'hakkai:legend_7'},steps:[
  {name:'刻断・秒針',shape:'thrust',reach:4.5,windup:4,recovery:11,pulses:[0],stepDirection:'back',move:.3,hop:0},
  {name:'刻断・分針',shape:'cleave',reach:4.2,angle:-.45,windup:5,recovery:13,pulses:[0],stepDirection:'left',move:.3,hop:0,secondPulseBonus:2},
  {name:'刻断・十二刻',shape:'ring',inner:1,reach:4.8,windup:6,recovery:24,pulses:[0,6,12],stepDirection:'right',move:.28,hop:0,power:-2,effect:'slowness'}]}
];
const profiles=definitions.map(s=>Object.freeze({...s,steps:s.steps.map((m,i)=>Object.freeze({...m,handAnimation:`hand_special_${s.key}_${i+1}`})),
 airAnimation:`hand_special_${s.key}_air`,guardAnimation:`hand_special_${s.key}_guard`,parryAnimation:`hand_special_${s.key}_parry`,skillAnimation:`hand_special_${s.key}_skill`,chargedAnimation:`hand_special_${s.key}_charged`,ultimateAnimation:`hand_special_${s.key}_ultimate`,
 guide:`専用技の命中：${s.skillImpact}・しゃがみ ${s.chargedImpact}・必殺 ${s.ultimateImpact} tick。中断しても消費は戻りません。`}));
export function specialHandcraftedCombat(g){return profiles.find(p=>g?.id===p.id&&g.kind===p.kind&&g.a===p.a&&g.modifier===p.modifier&&g.rank===3&&(p.legend!==undefined?g.legend===p.legend:g.legend===undefined&&(p.index===undefined?g.wardenBlade===undefined:g.wardenBlade===p.index)));}
