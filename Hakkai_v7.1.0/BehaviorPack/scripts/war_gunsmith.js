import {GameMode} from '@minecraft/server';
import {WAR_GUNS,GUN_MOD_KEYS,gunMods,gunCapacity,gunDelay,gunStamina,gunSnapshot} from './war_firearms.js';

export const GUNSMITH_PARTS=Object.freeze({rank:'hakkai:war_upgrade_core',optic:'hakkai:war_optic_module',stabilizer:'hakkai:war_stabilizer_module',magazine:'hakkai:war_magazine_module',cycle:'hakkai:war_cycle_module',efficiency:'hakkai:war_efficiency_module'});
const LABELS=Object.freeze({rank:'威力強化',optic:'精密照準',stabilizer:'反動制御',magazine:'拡張弾倉',cycle:'高速機構',efficiency:'省力機構'});
const SNAPSHOT=gunSnapshot;
// This is a read-only preview of deterministic base values, not a guarantee
// of hit damage (armor, the target, spread and head approximation still apply).
export function gunStats(gun,mods){
 const damage=Math.round(gun.damage*(1+mods.rank*.25)*100)/100;
 const range=Math.round(gun.range*1.15*100)/100;
 return `基本威力 ${damage}${gun.pellets>1?`×${gun.pellets}`:''}｜射程 ${gun.range}${mods.optic?`（しゃがみ ${range}）`:''}｜間隔 ${gunDelay(gun,mods)}tick｜スタミナ ${gunStamina(gun,mods)}｜弾倉 ${gunCapacity(gun,mods)}`;
}
export function upgradeGunOnce({container,slot,kind,expected,allowed,report=()=>{}}){
 try{
  if(!allowed()||!GUNSMITH_PARTS[kind]||!Number.isInteger(slot)||slot<0||slot>=container.size)return 'changed';
  const item=container.getItem(slot),gun=WAR_GUNS[item?.typeId];if(!gun||SNAPSHOT(item)!==expected)return 'changed';const mods=gunMods(item);if(mods[kind]>=(kind==='rank'?5:1))return 'max';
  let partIndex=-1,part;for(let i=0;i<container.size;i++){const x=container.getItem(i);if(x?.typeId===GUNSMITH_PARTS[kind]&&Number.isInteger(x.amount)&&x.amount>0){partIndex=i;part=x;break;}}
  if(partIndex<0)return 'missing';const rest=part.amount>1?part.clone():undefined;if(rest)rest.amount--;
  // Debit the component before touching the gun. Ambiguous writes are never
  // rolled back: loss is possible, but no free part or duplicated upgrade.
  container.setItem(partIndex,rest);if(!allowed())return 'changed';const fresh=container.getItem(slot);if(!fresh||fresh.typeId!==item.typeId||SNAPSHOT(fresh)!==expected)return 'changed';
  const upgraded=fresh.clone();upgraded.setDynamicProperty(GUN_MOD_KEYS[kind],mods[kind]+1);container.setItem(slot,upgraded);return 'ok';
 }catch(err){report('銃の改造',err);return 'error';}
}
export async function gunsmithMenu(p,block,{space,form,notice,report,unlocked,tier}){
 const near=()=>{try{const a=p.location,b=block.location,d=block.dimension;return p.isValid&&[GameMode.Survival,GameMode.Creative].includes(p.getGameMode())&&p.dimension.id===d.id&&d.isChunkLoaded(b)&&d.getBlock(b)?.typeId==='hakkai:gun_workbench'&&Math.hypot(a.x-b.x-.5,a.y-b.y,a.z-b.z-.5)<8&&unlocked(p)&&tier()>=4;}catch{return false;}};
 if(!near())return notice(p,'§e作業台の近くで管理者討伐記録と同盟工業段階4が必要です');
 try{
  const c=space(p);if(!c)return;const slots=[];for(let i=0;i<c.size;i++){const item=c.getItem(i),g=WAR_GUNS[item?.typeId];if(!g)continue;const m=gunMods(item);slots.push({index:i,snapshot:SNAPSHOT(item),label:`${i+1}番：${g.name} +${m.rank}｜照準${m.optic} 制動${m.stabilizer} 弾倉${m.magazine} 高速${m.cycle} 省力${m.efficiency}`});}
  if(!slots.length)return notice(p,'§e持ち物に戦役銃がありません');
  const pick=await form(p,'§6銃カスタム台','改造する銃を選択。改造は銃ごとに保存されます。材料・弾倉・他のデータは改造前に確認してください。',[...slots.map(x=>[x.label]),['戻る']]);
  if(!near()||!Number.isInteger(pick)||pick<0||pick>=slots.length)return;const slot=slots[pick].index,item=c.getItem(slot),gun=WAR_GUNS[item?.typeId];if(!gun||SNAPSHOT(item)!==slots[pick].snapshot)return notice(p,'§e銃が変わりました');const snapshot=slots[pick].snapshot,mods=gunMods(item);
  const kinds=['rank','optic','stabilizer','magazine','cycle','efficiency'],desc=`${gun.name} +${mods.rank}\n${gunStats(gun,mods)}\n威力強化は最大5段階、各段階で基本威力+25%。高速機構は発射間隔を25%短縮（端数切捨て・最低2tick）し反動増加25%。省力機構はスタミナ消費-1（最低1）。各部品1回、取り外し不可。材料は動力組立機で生産。失敗時はパーツが失われる場合があります。`;
  const choice=await form(p,'銃の改造',desc,[...kinds.map(k=>[`${LABELS[k]} ${mods[k]}/${k==='rank'?5:1}\n必要：${GUNSMITH_PARTS[k]}`]),['戻る']]);if(!near()||!Number.isInteger(choice)||choice<0||choice>=kinds.length)return;const kind=kinds[choice];
  const confirm=await form(p,`${LABELS[kind]}を実行？`,'パーツを1個消費します。装着は取り消せません。銃を入れ替えたり作業台から離れると中止します。',[['改造する'],['やめる']]);if(confirm!==0||!near())return;
  const result=upgradeGunOnce({container:c,slot,kind,expected:snapshot,allowed:near,report});notice(p,({ok:'§a銃を改造しました',missing:'§e必要な改造パーツがありません',max:'§eこれ以上改造できません',changed:'§e銃や作業台が変化しました。持ち物を確認してください',error:'§e改造に失敗しました。銃と素材を確認してください'})[result]);
 }catch(err){report('銃カスタム台',err);notice(p,'§e銃を確認できません。持ち物を確認してください');}
}
