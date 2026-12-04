import {at,collectStructure,inspectMotionSpace,captureMotionSnapshot,matchesMotionSnapshot,JOINTS} from './factory_motion.js';
import {gantryAxis,gantryState} from './factory_gantry.js';

// A read-only survey of the *existing* gantry assembly, not a free-built ship,
// registration, ownership system or permission check. It does not move blocks,
// carry entities, reserve the space, or validate the mobile harvester operation.
export function surveyGantry(block,{kineticNetwork,maxBlocks=32,report=()=>{}}){
 try{
  const state=gantryState(block),axis=gantryAxis(block?.typeId),controlId=block?.typeId,controlPermutation=block?.permutation;if(!state||!axis||!Number.isInteger(maxBlocks)||maxBlocks<1||maxBlocks>32)return {ok:false,reason:'invalid'};
  const d=block.dimension,control={x:block.x,y:block.y,z:block.z},anchor=at(control,axis,state.offset+1),selection=collectStructure(d,anchor,maxBlocks);
  if(!selection.parts)return {ok:false,reason:selection.reason};
  const parts=selection.parts,expected=captureMotionSnapshot(parts,{p:control,id:controlId,old:controlPermutation}),points=parts.map(x=>x.p);
  const min={x:Math.min(...points.map(p=>p.x)),y:Math.min(...points.map(p=>p.y)),z:Math.min(...points.map(p=>p.z))};
  const max={x:Math.max(...points.map(p=>p.x)),y:Math.max(...points.map(p=>p.y)),z:Math.max(...points.map(p=>p.z))};
  const joints=parts.filter(x=>Object.hasOwn(JOINTS,x.id)).length;
  const frames=parts.filter(x=>x.id==='hakkai:gantry_frame'||x.id==='hakkai:gantry_panel').length;
  const harvesters=parts.filter(x=>x.id==='hakkai:gantry_harvester').length;
  const payloads=parts.length-frames-joints-harvesters;
  const power=kineticNetwork(d,control);
  // Probe every translated position against the *current* world. Original
  // source cells are exempt because a successful move would vacate them. The
  // union-sized entity envelope is intentionally conservative. It is not a
  // simulation: future frames/joints, harvesting, power and changes to the
  // world can alter what an actual later step does.
  const directions=[1,-1].map(step=>{
   const limit=step===1?8-state.offset:state.offset;
   let first,clear=0,stop;
   for(let n=1;n<=limit;n++){
    let probe;
    try{
     const dest=parts.map(x=>({p:at(x.p,axis,step*n),permutation:x.permutation}));
     probe=inspectMotionSpace({d,parts,dest,control:{p:control}});
    }catch{probe={ok:false,reason:'unloaded'};}
    if(n===1)first={step,...probe};
    if(!probe.ok){stop={...probe,atStep:n,offset:state.offset+step*n};break;}
    clear=n;
   }
   first??={step,ok:false,reason:'limit'};
   return {...first,clear,limit,stop};
  });
  if(!matchesMotionSnapshot(d,expected))return {ok:false,reason:'changed'};
  return {ok:true,count:parts.length,frames,joints,harvesters,payloads,min,max,axis,offset:state.offset,mode:state.mode,power:power?.status??'unknown',directions};
 }catch(err){report('移動構造の調査',err);return {ok:false,reason:'unloaded'};}
}
const reasons={anchor:'装置の先にフレームがありません',unsupported:'接合器の先に対応外のブロックがあります',size:'32ブロックを超えています',invalid:'装置の状態を読み取れません',changed:'調査中に構造や装置が変わりました。再度調査してください',unloaded:'周囲が未読込か調査できません'};
const powerLabels={running:'稼働',no_source:'動力源なし',incomplete:'未読込または規模上限',conflict:'回路の矛盾',overload:'容量不足',speed_limit:'回転数の範囲外',unloaded:'未読込'};
function directionText(x){
 if(!x.limit)return '移動範囲の端';
 let detail;
 if(!x.stop)detail='範囲端まで障害なし';
 else if(x.stop.reason==='entity')detail='実体あり（操作者自身を含む）';
 else if(x.stop.reason==='blocked'){
  const p=x.stop.at,where=p?` ${p.x},${p.y},${p.z}`:'';
  detail=`障害${where}${x.stop.block?` ${x.stop.block}`:''}`;
 }else detail='未読込または確認不可';
 return `現在の構造で ${x.clear}/${x.limit}マス仮確認｜${x.stop?`${x.stop.atStep}マス先：`:''}${detail}`;
}
export function surveyText(result){
 if(!result.ok)return `${reasons[result.reason]??'調査できません'}。接合器は向いた先の1個だけを取り込みます。チェストや対応外のブロックは接合できません。`;
 const {min,max,axis}=result,extent=`${max.x-min.x+1}×${max.y-min.y+1}×${max.z-min.z+1}`;
 return `検出 ${result.count}/32ブロック（外接 ${extent}）\nフレーム・パネル ${result.frames}、接合器 ${result.joints}、収穫ヘッド ${result.harvesters}、接合先 ${result.payloads}\n動力：${powerLabels[result.power]??'確認不可'}｜位置 ${result.offset}/8｜軸 ${axis.join(',')}\n前進：${directionText(result.directions[0])}\n後退：${directionText(result.directions[1])}\n\n現在の部品だけで範囲端まで仮調査。動いた先で新たにつながる部品や収穫処理は未考慮。実体は広めに判定し、状況も変わるため移動可能の保証ではありません。空気以外（水を含む）は障害。権限・完全な安全は判定しません。船体全体の自動認識、自由航行、船・乗員・チェストの輸送は未実装。`;
}
