// Weapon-led movement for the experimental action attack. These are short,
// checked ground steps/hops, NOT actual flight or independently authored 105
// movesets. A held movement direction still overrides the automatic direction.
const special={
 warden_blade_0:['forward','left','right'],warden_blade_1:['left','right','back'],
 warden_blade_2:['forward','back','forward'],warden_blade_3:['forward','left','forward'],
 warden_blade_4:['forward','right','forward'],warden_blade_5:['left','back','right'],
 warden_blade_6:['forward','right','left'],warden_blade_7:['back','left','right'],
 ult_sword:['forward','right','left'],ult_axe:['forward','left','forward'],
 legend_0:['forward','right','left'],legend_1:['left','back','right'],legend_2:['forward','right','forward'],legend_3:['forward','back','forward'],
 legend_4:['forward','left','forward'],legend_5:['left','back','right'],legend_6:['forward','right','forward'],legend_7:['back','left','right'],
 gear_161:['forward','back','forward'],gear_164:['forward','left','right'],
 gear_165:['forward','right','forward'],gear_167:['back','left','right'],gear_176:['left','right','back'],
 gear_177:['left','forward','right'],gear_180:['forward','right','forward'],
 gear_181:['forward','left','forward'],gear_183:['right','left','back'],
 gear_081:['forward','right','forward'],gear_084:['left','forward','right'],
 gear_085:['forward','left','forward'],gear_087:['back','right','left'],
 gear_096:['right','left','forward'],gear_097:['left','right','back'],
 gear_100:['forward','left','forward'],gear_101:['forward','right','forward'],gear_103:['left','right','back'],
 gear_112:['back','forward','right'],gear_113:['forward','left','forward'],gear_116:['forward','left','right'],
 gear_117:['forward','right','forward'],gear_119:['left','right','back'],gear_128:['forward','left','forward'],
 gear_129:['right','forward','left'],gear_132:['forward','back','forward'],gear_133:['forward','left','back'],
 gear_135:['forward','right','forward'],gear_144:['forward','left','right'],gear_145:['forward','right','forward'],
 gear_148:['forward','left','forward'],gear_149:['left','forward','right'],gear_151:['back','right','left'],
 gear_160:['forward','left','right'],
 gear_001:['forward','right','back'],gear_004:['forward','right','left'],gear_005:['forward','left','forward'],
 gear_007:['back','left','right'],gear_016:['left','right','forward'],gear_017:['left','right','back'],
 gear_020:['forward','left','right'],gear_021:['forward','right','forward'],gear_023:['right','left','back'],
 gear_032:['back','forward','right'],gear_033:['forward','left','forward'],gear_036:['left','right','forward'],
 gear_037:['forward','left','forward'],gear_039:['left','right','back'],gear_048:['forward','right','forward'],
 gear_049:['right','forward','left'],gear_052:['forward','back','forward'],gear_053:['forward','left','back'],
 gear_055:['forward','right','forward'],gear_064:['forward','right','left'],gear_065:['forward','left','forward'],
 gear_068:['forward','right','forward'],gear_069:['left','forward','right'],gear_071:['back','left','right'],
 gear_080:['forward','right','left']
};
// Curated tactics by catalog family. Later tiers rotate the first two steps.
const family={
 '剣:16':['left','right','forward'],'剣:12':['back','forward','right'],'剣:8':['forward','left','forward'],'剣:4':['forward','right','left'],'剣:0':['forward','left','right'],
 '斧:1':['forward','right','back'],'斧:17':['left','right','back'],'斧:13':['forward','left','forward'],'斧:9':['right','back','left'],'斧:5':['forward','right','forward'],
 'ハンマー:16':['back','left','forward'],'ハンマー:12':['forward','right','forward'],'ハンマー:8':['forward','back','forward'],'ハンマー:4':['left','right','forward'],'ハンマー:0':['forward','left','right'],
 '槍:5':['forward','left','forward'],'槍:1':['back','right','forward'],'槍:17':['forward','back','forward'],'槍:13':['left','forward','right'],'槍:9':['forward','right','left'],
 '扇:7':['back','left','right'],'扇:3':['right','left','forward'],'扇:19':['left','right','back'],'扇:15':['forward','right','left'],'扇:11':['back','forward','right']
};
export function weaponChoreography(g,stage){
 if(!Number.isInteger(stage)||stage<1||stage>3)return;
 let sequence=special[g?.id];
 if(!sequence&&/^gear_\d{3}$/.test(g?.id??'')&&Number.isInteger(g.rank)&&g.rank>=1&&g.rank<=3)sequence=family[`${g.kind}:${g.a}`];
 if(!sequence)return;
 const rank=special[g.id]?1:g.rank,index=stage===3?2:(stage-1+rank-1)%2,direction=sequence[index];
 const light=g.kind==='剣'||g.kind==='槍'||g.kind==='扇';
 const leap=direction==='forward'&&(stage===3||g.id==='warden_blade_6'||g.a===15);
 return {direction,speed:light?.38:.26,hop:leap?.26:0};
}
