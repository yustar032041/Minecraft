// Generate held 3D models by extruding each existing weapon icon's largest
// connected silhouette. The icon and item/recipe JSON remain untouched.
// Generated sprites are prototypes, not individually sculpted authored models.
import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';
const kinds=['剣','斧','弓','杖','ハンマー','槍','盾','扇'];
const all=[...catalog.filter(g=>kinds.includes(g.kind)),...ULTIMATE_WEAPONS];
if(all.length!==97||new Set(all.map(x=>x.id)).size!==97)throw Error('unexpected weapon list');
const helper=execFileSync('python3',['tools/weapon_icon_masks.py'],{input:JSON.stringify(all.map(x=>x.id)),encoding:'utf8',maxBuffer:5e6});
const masks=JSON.parse(helper),root='addons/hakkai/ResourcePack/';
const atlas=JSON.parse(fs.readFileSync(root+'textures/item_texture.json','utf8')).texture_data;
const template=JSON.parse(fs.readFileSync(root+'attachables/gear_008.json','utf8'));
const geos=[];const files=new Map();
// The source bow icons share the same silhouette. Recreate the thin string
// as two segments (the mask intentionally drops the disconnected icon string).
// Frame 0 is relaxed; subsequent frames pull the nock away from the limbs.
// The native shooter selects the frame, so cancelling/releasing resets it.
const face=(uv,size)=>({uv,uv_size:size});
const swatch=(uv)=>Object.fromEntries(['north','south','east','west','up','down'].map(side=>[side,face(uv,[1,1])]));
function segment(a,b,thickness,uv){
 const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
 return {origin:[a[0]-thickness/2,a[1],-thickness/2],size:[thickness,length,thickness],pivot:[a[0],a[1],0],rotation:[0,0,Math.round(-Math.atan2(dx,dy)*180/Math.PI*100)/100],uv:swatch(uv)};
}
function bowFrame(model,id,frame){
 const geo=structuredClone(model);if(frame)geo.description.identifier=`geometry.hakkai.weapon_3d_${id}_pull_${frame}`;
 const nock=[8+frame*1.35,29.75],upper=[10.25,37],lower=[5.75,22.5];
 // These UVs sample opaque pixels from the existing bow's own texture. No
 // inventory icons, textures, damage, or ammo components are replaced.
 const stringUV=[59,30],arrowUV=[59,30],cubes=[segment(upper,nock,.18,stringUV),segment(lower,nock,.18,stringUV)];
 if(frame){
  const tip=[nock[0]-8.5,nock[1]];
  cubes.push(segment(nock,tip,.23,arrowUV),segment(tip,[tip[0]+1,tip[1]+.5],.3,arrowUV),segment(tip,[tip[0]+1,tip[1]-.5],.3,arrowUV),segment([nock[0]-.65,nock[1]],[nock[0]+.1,nock[1]+.5],.20,arrowUV),segment([nock[0]-.65,nock[1]],[nock[0]+.1,nock[1]-.5],.20,arrowUV));
 }
 geo.bones.push({name:'bow_string',parent:'weapon',pivot:[0,24,0],cubes});return geo;
}
for(const g of all){
 const item=JSON.parse(fs.readFileSync(`addons/hakkai/BehaviorPack/items/${g.id}.json`))['minecraft:item'];
 const icon=item.components['minecraft:icon'],key=typeof icon==='string'?icon:icon.textures?.default;
 const texture=atlas[key]?.textures;if(typeof texture!=='string'||!fs.existsSync(root+texture+'.png'))throw Error(`missing icon ${g.id}`);
 const rows=masks[g.id];if(!rows||rows.length!==32)throw Error(`missing mask ${g.id}`);
 const depth=({'剣':.9,'斧':1.35,'弓':.8,'杖':1,'ハンマー':2,'槍':1,'盾':1.5,'扇':.8})[g.kind];const cubes=[];
 for(let y=0;y<32;y++)for(let x=0;x<32;){
  if(!rows[y][x]){x++;continue;}let end=x+1;while(end<32&&rows[y][end])end++;
  const u=x*4,v=y*4,w=(end-x)*4;
  cubes.push({origin:[(x-4)*.5,24+(27-y)*.5,-depth/2],size:[(end-x)*.5,.5,depth],uv:{north:face([u,v],[w,4]),south:face([u,v],[w,4]),east:face([u,v],[4,4]),west:face([(end-1)*4,v],[4,4]),up:face([u,v],[w,4]),down:face([u,v],[w,4])}});x=end;
 }
 if(!cubes.length)throw Error(`empty icon ${g.id}`);
 const model={description:{identifier:`geometry.hakkai.weapon_3d_${g.id}`,texture_width:128,texture_height:128,visible_bounds_width:4,visible_bounds_height:4,visible_bounds_offset:[0,1,0]},bones:[{name:'prop',binding:'q.item_slot_to_bone_name(c.item_slot)',pivot:[0,24,0]},{name:'weapon',parent:'prop',pivot:[0,24,0],rotation:[0,0,g.kind==='盾'?0:45],cubes}]};
 if(g.kind==='弓')for(let frame=0;frame<4;frame++)geos.push(bowFrame(model,g.id,frame));else geos.push(model);
 const a=structuredClone(template),d=a['minecraft:attachable'].description;d.identifier=`hakkai:${g.id}`;d.textures.default=texture;d.geometry.default=`geometry.hakkai.weapon_3d_${g.id}`;
 // Per-item hand pose solved from this geometry by tools/build_held_poses.py.
 d.animations.first=`animation.hakkai.held.${g.id}.first`;d.animations.third=`animation.hakkai.held.${g.id}.third`;d.scripts.animate=[{first:'context.is_first_person'},{third:'!context.is_first_person'}];
 if(g.kind==='弓'){
  for(let frame=1;frame<4;frame++)d.geometry[`pull_${frame}`]=`geometry.hakkai.weapon_3d_${g.id}_pull_${frame}`;
  d.animations.draw_first='animation.hakkai.bow.draw_first';
  // While drawing, the draw pose replaces the idle first-person pose (poses are not additive).
  d.scripts.animate=[{first:'context.is_first_person && query.main_hand_item_use_duration <= 0.0'},{third:'!context.is_first_person'},{draw_first:'query.main_hand_item_use_duration > 0.0 && context.is_first_person'}];
  d.render_controllers=['controller.render.hakkai_bow'];
 }

 files.set(root+`attachables/${g.id}.json`,JSON.stringify(a,null,2)+'\n');
}
files.set(root+'models/entity/weapon_3d.geo.json',JSON.stringify({format_version:'1.16.0','minecraft:geometry':geos})+'\n');
for(const [path,content] of files){if(process.argv[2]==='--write')fs.writeFileSync(path,content);else if(process.argv[2]==='--check'){if(!fs.existsSync(path)||fs.readFileSync(path,'utf8')!==content)throw Error(`out of date: ${path}`);}else throw Error('use --write or --check');}
console.log(`${all.length} icon-based weapon models, including 12 bows with four draw frames; guardian blades use existing authored geometry`);
