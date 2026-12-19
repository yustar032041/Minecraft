// Scripted enchantment support for replacement melee damage (v2.3.4). The
// damage part mirrors sharpness/smite/bane; the impact part applies fire
// aspect and knockback after a confirmed hit, because the custom action path
// replaces native melee (which is where the engine would apply them).
// This is not full native melee parity: durability, looting and potion-style
// effects stay engine-side. Armor enchantments (protection, thorns,
// unbreaking, mending) are applied by the engine itself for wearable items.
function level(component,id){
 try{const value=component?.getEnchantment(id)?.level;return Number.isInteger(value)?Math.max(0,Math.min(5,value)):0;}catch{return 0;}
}
export function actionEnchantmentBonus(item,target){
 try{
  const enchants=item?.getComponent?.('minecraft:enchantable');if(!enchants)return 0;
  const sharp=level(enchants,'sharpness'),smite=level(enchants,'smite'),bane=level(enchants,'bane_of_arthropods');
  let undead=false,arthropod=false;
  try{const family=target.getComponent('minecraft:type_family');undead=family?.hasTypeFamily('undead')===true;arthropod=family?.hasTypeFamily('arthropod')===true;}catch{}
  // Mutually exclusive in normal enchanting. For command-made combinations,
  // only the strongest eligible enchantment applies, avoiding stacked exploits.
  return Math.max(sharp*1.25,undead?smite*2.5:0,arthropod?bane*2.5:0);
 }catch{return 0;}
}
// Fire aspect burns and knockback pushes, exactly as a native melee hit would.
// Called only after a confirmed hit; every failure is swallowed (enchantments
// must never break the strike itself). Returns a short summary for notices.
export function actionEnchantmentImpact(item,target,attacker){
 try{
  const enchants=item?.getComponent?.('minecraft:enchantable');if(!enchants)return '';
  let text='';
  const fire=level(enchants,'fire_aspect');
  if(fire>0){try{target.setOnFire(Math.min(8,2+fire*2),true);text='炎';}catch{/* 燃えない */}}
  const kb=level(enchants,'knockback');
  if(kb>0&&attacker?.isValid&&target?.isValid){
   try{
    const dx=target.location.x-attacker.location.x,dz=target.location.z-attacker.location.z,n=Math.hypot(dx,dz)||1,power=.25+kb*.15;
    try{target.applyKnockback({x:dx/n,z:dz/n},power>0?.35:0);}
    catch{target.applyKnockback(dx/n,dz/n,power,.35);}
    text=text?`${text}・弾き`:'弾き';
   }catch{/* 押せない */}
  }
  return text;
 }catch{return '';}
}
