// Helm form for block-built ships and airships. Kept separate from main.js so
// the movement rules stay testable without the UI.
import {HELM,collectVessel,analyzeVessel,vesselStep,helmFacing,turnHelmOnly,helmMotion,vesselReport,VESSEL_ERRORS,FACING_LABELS,CRUISE_LIMIT} from './vessel.js';
import {toggleJointCluster} from './factory_motion.js';

const COMMANDS=[['前進 1ブロック','forward'],['後退 1ブロック','back'],['左舷へ 1ブロック','port'],['右舷へ 1ブロック','starboard'],['上昇 1ブロック（飛行船）','up'],['下降 1ブロック（飛行船）','down'],['右へ90度旋回','turn_right'],['左へ90度旋回','turn_left']];
const AUTO=[['自動で前進 8ブロック',8],[`自動で前進 ${CRUISE_LIMIT}ブロック`,CRUISE_LIMIT]];

export function createVesselUi({form,notice,report,kineticNetwork,resolve,cruise,tick,blocked}){
 const cooldown=new Map();
 const deps={kineticNetwork,resolve,report};
 async function helmMenu(player,block){
  const d=block.dimension,pos={x:block.x,y:block.y,z:block.z},facing=helmFacing(block);if(facing===undefined)return;
  let info,reason;
  try{const sel=collectVessel(d,pos);if(sel.parts)info=analyzeVessel(d,sel.parts,deps);else reason=sel.reason;}catch{reason='unloaded';}
  const body=`船首：${FACING_LABELS[facing]}（前進方向）\n${info?vesselReport(info):`§e${VESSEL_ERRORS[reason]??'船体を確認できません'}§r`}\n\n船体は舵輪とつながった板材・羊毛・ガラス・コンクリート・移動フレーム・軸や歯車などです。甲板の上や船内にいる人・生物・落ちている品物は一緒に運ばれます。自然の石や土は船体に含まれません。`;
  const rows=[...COMMANDS.map(c=>[c[0]]),...AUTO.map(a=>[a[0]]),['自動航行を停止'],['船首の向きだけ変える（船は動かない）'],['閉じる']];
  const choice=await form(player,'§6船の舵輪',body,rows);
  if(choice===undefined||choice===rows.length-1||!player.isValid||player.dimension.id!==d.id||blocked(player))return;
  const l=player.location;if(Math.hypot(l.x-pos.x-.5,l.y-pos.y-.5,l.z-pos.z-.5)>6)return notice(player,'§e舵輪から離れすぎました');
  let now;try{if(!d.isChunkLoaded(pos))return;now=d.getBlock(pos);}catch{return;}
  if(now?.typeId!==HELM||helmFacing(now)!==facing)return notice(player,'§e舵輪の状態が変わりました。もう一度開いてね');
  if(choice===COMMANDS.length+AUTO.length)return notice(player,cruise.stop(player)?'§e自動航行を停止しました':'§7自動航行はしていません');
  if(choice===COMMANDS.length+AUTO.length+1){const n=turnHelmOnly(now);return notice(player,n===undefined?'§e向きを変えられません':`§b船首：${FACING_LABELS[n]}`);}
  if(choice>=COMMANDS.length){
   const [,blocks]=AUTO[choice-COMMANDS.length];
   if(!info?.powered)return notice(player,`§e${VESSEL_ERRORS[info?(info.running?'thrust':'power'):reason]??'航行できません'}`);
   cruise.start(now,player,'forward',blocks);return notice(player,`§a自動航行開始：${FACING_LABELS[facing]}へ最大${blocks}ブロック。船を離れると停止`);
  }
  const k=`${d.id}:${pos.x},${pos.y},${pos.z}`,t=tick();if(t<(cooldown.get(k)??-Infinity))return notice(player,'§e推進器の回転待ちです');
  cruise.stop(player);
  const result=vesselStep(now,helmMotion(facing,COMMANDS[choice][1]),deps);
  if(!result.ok)return notice(player,`§e${VESSEL_ERRORS[result.reason]??'移動できません'}`);
  if(cooldown.size>=4096)cooldown.clear();const h=result.helm;cooldown.set(`${d.id}:${h.x},${h.y},${h.z}`,t+(Number.isFinite(result.info.interval)?result.info.interval:20));
  notice(player,`§a${result.count}ブロックの船体を移動（乗員など${result.carried}）`);
 }
 function jointInteract(player,block){
  if(!player?.isSneaking||blocked(player))return;
  const n=toggleJointCluster(block);if(n===undefined)return;
  notice(player,n?'§a接合器：まとめて接合（つながった対応ブロックを最大32個まで一緒に動かす）':'§e接合器：1ブロックだけ接合');
 }
 return {helmMenu,jointInteract};
}
