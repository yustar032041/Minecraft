// These are illustrations and lore unlocked by the player's existing floor
// history, not physical objects, items, blocks, loot or proof of a real find.
export const DEPTHS_PERSONAL_KEY='hakkai:depths_personal_v1';
export function readDepthsPersonal(p){
 const raw=p.getDynamicProperty(DEPTHS_PERSONAL_KEY),n=raw===undefined?0:raw;
 if(!Number.isInteger(n)||n<0||n>7)throw Error('invalid personal depths record');
 return n;
}
// A damaged personal record must not disable unrelated existing merchant
// offers; in that case no depth-specific offer can unlock.
export function depthsForTrading(p,report=()=>{}){
 try{return readDepthsPersonal(p);}catch(err){try{report('地下遠征の取引条件',err);}catch{}return 0;}
}
export const DEPTHS_DISCOVERIES=Object.freeze([
 Object.freeze({name:'入口の刻板',icon:'textures/ui/hakkai_depths_entrance_tablet',description:'風化した石と青銅の模様。旅人を守る入口の印を想像した図です。第一層を記録すると、旅商人の建築資材取引に挑めます。'}),
 Object.freeze({name:'回廊の鍵印',icon:'textures/ui/hakkai_depths_corridor_seal',description:'朽ちた布が揺れる古い鍵印。回廊の歴史を想像した図です。第二層を記録すると、旅商人の調査資材取引に挑めます。'}),
 Object.freeze({name:'深淵の晶核',icon:'textures/ui/hakkai_depths_abyss_core',description:'割れ目に光が走る紫の結晶。深淵の守護者を想像した図です。第三層を記録すると、旅商人の工業資材取引に挑めます。'})
]);

// Read-only presentation shared by the floor lodestone and museum lectern.
// Each caller supplies a fresh location, charter and record check for its UI.
export async function showDepthsGallery(p,{form,eligible,notice=()=>{}}){
 if(!eligible())return;const bits=readDepthsPersonal(p);
 const selected=await form(p,'§b地下遠征・発見資料',`本人の各階の記録に応じて図が開きます。図は想像上の資料で、実物を拾ったり持ち物を受け取ったりしません。対応する記録は旅商人の追加取引条件になります。`,[
  ...DEPTHS_DISCOVERIES.map((entry,i)=>bits&(1<<i)?[`§a${entry.name}`,entry.icon]:[`§7未記録｜第${i+1}層`]),['戻る']]);
 if(!Number.isInteger(selected)||selected<0||selected>=DEPTHS_DISCOVERIES.length||!eligible())return;
 if(!(readDepthsPersonal(p)&(1<<selected)))return notice(p,'§eその階の個人記録が必要です');
 if(!eligible())return;const entry=DEPTHS_DISCOVERIES[selected];
 return form(p,entry.name,`${entry.description}\n\nこれは図鑑の資料で、現物アイテム・展示登録ではありません。`,[['戻る']]);
}
