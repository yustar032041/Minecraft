import {GameMode} from '@minecraft/server';
import {WARDEN_DIMENSION} from './warden_arena.js';
// Called synchronously when starting after the asynchronous menu. A prior
// personal boss clear is required; equipment is recommended, not inspected.
// v2.2.2: 管理者の核の所持も討伐の証として認める（旧版で討伐した世界の記録が無い場合の修理道）。
const WARDEN_CORE='hakkai:warden_core';
export function hasWardenCore(p){
 try{
  const cont=p?.getComponent?.('minecraft:inventory')?.container;
  for(let i=0;i<(cont?.size??0);i++)if(cont.getItem(i)?.typeId===WARDEN_CORE)return true;
 }catch{}
 return false;
}
export function rushEligibility(p){
 try{
  if(!p?.isValid||p.typeId!=='minecraft:player'||p.getGameMode()!==GameMode.Survival)return {ok:false,reason:'サバイバルの参加者のみ挑戦できます'};
  const health=p.getComponent?.('minecraft:health');
  if(health&&Number.isFinite(health.currentValue)&&health.currentValue<=0)return {ok:false,reason:'倒れた状態では挑戦できません'};
  if(p.dimension?.id!==WARDEN_DIMENSION)return {ok:false,reason:'時空の管理者の闘技場内でのみ挑戦できます'};
  const {x,y,z}=p.location;
  // 闘技場の内側判定（rush_arena.js ARENA_HALF=17 と同じ値。壁ぎわでも開始できる）
  if(![x,y,z].every(Number.isFinite)||Math.abs(x)>17||Math.abs(z)>17||y<80||y>=96)return {ok:false,reason:'闘技場の内側に集まってください'};
  if(!(Number(p.getDynamicProperty('hakkai:time_warden_clear'))>=1)){
   // 管理者の核は討伐の対価そのもの。所持していればこの世界の記録として立て直す。
   if(!hasWardenCore(p))return {ok:false,reason:'時空の管理者を討伐した記録が必要です（再戦するか、管理者の核を持って挑んでください）'};
   try{p.setDynamicProperty('hakkai:time_warden_clear',1);}catch{return {ok:false,reason:'討伐記録を保存できませんでした'};}
  }
  return {ok:true};
 }catch{return {ok:false,reason:'挑戦条件を確認できません'};}
}
export function rushPartyEligibility(players){
 if(!Array.isArray(players)||players.length<1||players.length>8)return {ok:false,reason:'参加人数は1〜8人です'};
 const ids=new Set();
 for(const p of players){
  const result=rushEligibility(p);if(!result.ok)return result;
  if(typeof p.id!=='string'||!p.id||ids.has(p.id))return {ok:false,reason:'参加者を確認できません'};
  ids.add(p.id);
 }
 return {ok:true};
}
