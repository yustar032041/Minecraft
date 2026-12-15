// Helm form for block-built ships and airships. Movement is smooth (stand-in
// entities, vessel_voyage.js); if a hull cannot be drawn that way the older
// one-block step is used instead.
import {HELM,collectVessel,analyzeVessel,vesselStep,helmFacing,turnHelmOnly,helmMotion,vesselReport,VESSEL_ERRORS,FACING_LABELS,CRUISE_LIMIT} from './vessel.js';
import {toggleJointCluster} from './factory_motion.js';

const COMMANDS=[['前進 1ブロック','forward'],['後退 1ブロック','back'],['左舷へ 1ブロック','port'],['右舷へ 1ブロック','starboard'],['上昇 1ブロック（飛行船）','up'],['下降 1ブロック（飛行船）','down'],['右へ90度旋回','turn_right'],['左へ90度旋回','turn_left']];
const AUTO=[['自動で前進 8ブロック',8],[`自動で前進 ${CRUISE_LIMIT}ブロック`,CRUISE_LIMIT]];
export const VOYAGE_ERRORS=Object.freeze({...VESSEL_ERRORS,busy:'この船はすでに動いています',pockets:'船内の空間が広すぎます（512マスまで）',record:'船が大きすぎて航行記録を保存できません',sweep:'旋回する範囲に障害物があります',visual:'表示できない船体ブロックがあります'});

export function voyageError(result){
 const base=VOYAGE_ERRORS[result?.reason]??'移動できません';
 return result?.block&&(result.reason==='blocked'||result.reason==='sweep')?`${base}（${result.block}）`:base;
}

export function createVesselUi({form,notice,report,kineticNetwork,resolve,voyage,blocked}){
 const deps={kineticNetwork,resolve,report};
 async function helmMenu(player,block){
  const d=block.dimension,pos={x:block.x,y:block.y,z:block.z},facing=helmFacing(block);if(facing===undefined)return;
  let info,reason;
  try{const sel=collectVessel(d,pos);if(sel.parts)info=analyzeVessel(d,sel.parts,deps);else reason=sel.reason;}catch{reason='unloaded';}
  const body=`船首：${FACING_LABELS[facing]}（前進方向）\n${info?vesselReport(info):`§e${VESSEL_ERRORS[reason]??'船体を確認できません'}§r`}\n\n船体は舵輪とつながった板材・羊毛・ガラス・コンクリート・移動フレーム・軸や歯車などです。動いている間、甲板や船内の人・生物は足元のブロックに座って一緒に移動し、落ちている品物や樽の中身も運ばれます。航行中は船体に触れると停止メニューが開きます。`;
  const rows=[...COMMANDS.map(c=>[c[0]]),...AUTO.map(a=>[a[0]]),['船首の向きだけ変える（船は動かない）'],['閉じる']];
  const choice=await form(player,'§6船の舵輪',body,rows);
  if(choice===undefined||choice===rows.length-1||!player.isValid||player.dimension.id!==d.id||blocked(player))return;
  const l=player.location;if(Math.hypot(l.x-pos.x-.5,l.y-pos.y-.5,l.z-pos.z-.5)>6)return notice(player,'§e舵輪から離れすぎました');
  let now;try{if(!d.isChunkLoaded(pos))return;now=d.getBlock(pos);}catch{return;}
  if(now?.typeId!==HELM||helmFacing(now)!==facing)return notice(player,'§e舵輪の状態が変わりました。もう一度開いてね');
  if(choice===COMMANDS.length+AUTO.length){const n=turnHelmOnly(now);return notice(player,n===undefined?'§e向きを変えられません':`§b船首：${FACING_LABELS[n]}`);}
  const auto=choice>=COMMANDS.length,command=auto?'forward':COMMANDS[choice][1],count=auto?AUTO[choice-COMMANDS.length][1]:1;
  const result=voyage.start(now,player,command,count);
  if(result.ok)return notice(player,auto?`§a出航：${FACING_LABELS[facing]}へ最大${count}ブロック。船を離れると減速して停止`:`§a${result.count}ブロックの船体が動きます`);
  if(result.reason!=='visual'&&result.reason!=='record'&&result.reason!=='pockets')return notice(player,`§e${voyageError(result)}`);
  // Fallback: block-by-block movement for hulls the smooth system cannot draw.
  if(auto)return notice(player,`§e${voyageError(result)}。1ブロックずつ操作してください`);
  const step=vesselStep(now,helmMotion(facing,command),deps);
  notice(player,step.ok?`§a${step.count}ブロックの船体を移動（段階移動）`:`§e${VESSEL_ERRORS[step.reason]??'移動できません'}`);
 }
 async function voyageMenu(player,entity){
  const v=voyage.voyageOf(entity);if(!v||!player?.isValid||blocked(player))return;
  const cruising=Boolean(v.cruise);
  const rows=cruising?[['停止する'],['右へ旋回（航行のまま）'],['左へ旋回（航行のまま）'],['閉じる']]:[['停止する'],['閉じる']];
  const choice=await form(player,'§6航行中',`${v.cruise?'自動航行中':'移動中'}｜残り ${Math.max(0,v.remaining)} 区間\n停止すると減速してからブロックに戻ります。${cruising?'\n旋回は次の区間で弧を描いて向きを変え、そのまま航行を続けます（360 度の進路変更）。':''}`,rows);
  if(!player.isValid)return;
  if(cruising&&(choice===1||choice===2)){
   const dir=choice===1?'right':'left';
   const fresh=voyage.voyageOf(entity);
   return notice(player,voyage.requestTurn(fresh,dir)?`§a${dir==='right'?'右':'左'}へ旋回を予約しました`:'§7旋回は予約できません（すでに予約済みか、旋回区間に入っています）');
  }
  if(choice!==0)return;
  notice(player,voyage.requestStop(voyage.voyageOf(entity))?'§e減速して停止します':'§7すでに停止処理中です');
 }
 function jointInteract(player,block){
  if(!player?.isSneaking||blocked(player))return;
  const n=toggleJointCluster(block);if(n===undefined)return;
  notice(player,n?'§a接合器：まとめて接合（つながった対応ブロックを最大32個まで一緒に動かす）':'§e接合器：1ブロックだけ接合');
 }
 return {helmMenu,voyageMenu,jointInteract};
}
