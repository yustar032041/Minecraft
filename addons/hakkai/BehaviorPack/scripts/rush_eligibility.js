import {GameMode} from '@minecraft/server';
import {WARDEN_DIMENSION} from './warden_arena.js';
// Called synchronously when starting after the asynchronous menu. A prior
// personal boss clear is required; equipment is recommended, not inspected.
export function rushEligibility(p){
 try{
  if(!p?.isValid||p.typeId!=='minecraft:player'||p.getGameMode()!==GameMode.Survival)return {ok:false,reason:'サバイバルの参加者のみ挑戦できます'};
  const health=p.getComponent?.('minecraft:health');
  if(health&&Number.isFinite(health.currentValue)&&health.currentValue<=0)return {ok:false,reason:'倒れた状態では挑戦できません'};
  if(p.dimension?.id!==WARDEN_DIMENSION)return {ok:false,reason:'時空の管理者の闘技場内でのみ挑戦できます'};
  const {x,y,z}=p.location;
  if(![x,y,z].every(Number.isFinite)||Math.abs(x)>15||Math.abs(z)>15||y<80||y>=96)return {ok:false,reason:'闘技場の内側に集まってください'};
  if(!(Number(p.getDynamicProperty('hakkai:time_warden_clear'))>=1))return {ok:false,reason:'時空の管理者を討伐した記録が必要です'};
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
