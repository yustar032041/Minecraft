// Ten independent endgame weapon profiles. Attack resolution, stamina,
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
  {name:'終刻の断環',shape:'ring',inner:.8,reach:4.8,windup:9,recovery:26,pulses:[0],stepDirection:'forward',move:.25,hop:.14,power:8,push:1.2}]}
];
const profiles=definitions.map(s=>Object.freeze({...s,steps:s.steps.map((m,i)=>Object.freeze({...m,handAnimation:`hand_special_${s.key}_${i+1}`})),
 airAnimation:`hand_special_${s.key}_air`,guardAnimation:`hand_special_${s.key}_guard`,parryAnimation:`hand_special_${s.key}_parry`,skillAnimation:`hand_special_${s.key}_skill`,chargedAnimation:`hand_special_${s.key}_charged`,ultimateAnimation:`hand_special_${s.key}_ultimate`,
 guide:`専用技の命中：${s.skillImpact}・しゃがみ ${s.chargedImpact}・必殺 ${s.ultimateImpact} tick。中断しても消費は戻りません。`}));
export function specialHandcraftedCombat(g){return profiles.find(p=>g?.id===p.id&&g.kind===p.kind&&g.a===p.a&&g.modifier===p.modifier&&g.rank===3&&(p.index===undefined?g.wardenBlade===undefined:g.wardenBlade===p.index));}
