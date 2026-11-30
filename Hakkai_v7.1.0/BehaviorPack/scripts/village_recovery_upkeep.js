// The selection is only a preview. The repair engine revalidates the ledger,
// actor and exact air cell after confirmation and before each world write.
export async function openFacilityRepair(p,t,{world,near,form,recoveryBuild,notice=()=>{},report=()=>{}}){
 try{
 const expected=world.getDynamicProperty('hakkai:'+t.key),survey=recoveryBuild.repairSurvey(t);
 if(!near()||world.getDynamicProperty('hakkai:'+t.key)!==expected)return notice(p,'§e村の記録が変わりました。開き直してください');
 if(survey.state==='error')return notice(p,'§e施設の記録を点検できません');
 if(survey.state==='missing'||survey.state==='unfinished')return notice(p,'§e手入れには完成済みの復興施設が必要です');
 if(survey.state==='pending'){
  const a=survey.target,choice=await form(p,'§e手入れの予約を確認',`${a.type}（${a.x}, ${a.y}, ${a.z}）に備蓄1を支払い済み。続きは空気なら安全を確認して設置し、すでに同じ建材なら書込せず完了します。別の建材は壊しません。中止しても備蓄は戻らず、設置済みの建材も残ります。状態が不明なら先に場所を確認してください。`,[['予約の続きを確認'],['§c予約を中止'],['戻る']]);
  if(!near()||world.getDynamicProperty('hakkai:'+t.key)!==expected)return notice(p,'§e村の記録が変わりました。開き直してください');
  if(choice===0){const answer=await form(p,'§6予約した手入れを続ける？','すでに支払った備蓄で、この1箇所だけの続きを行います。保護アドオン非対応。人・生物・危険・場所の状態を確認し、空気以外は上書きしません。',[['続ける'],['戻る']]);if(answer!==0||!near())return;const result=recoveryBuild.finishRepair(p,t,expected);return notice(p,result==='repaired'?'§a予約した手入れが完了しました':`§e手入れを完了できません（${result}）。予約・備蓄・現地を確認してください`);}
  if(choice===1){const answer=await form(p,'§c手入れの予約を中止？','予約を解除します。消費済みの備蓄は返らず、すでに設置された建材は残ります。',[['中止する'],['戻る']]);if(answer===0&&near())notice(p,recoveryBuild.abandonRepair(p,t,expected)?'§e予約を中止しました。備蓄は戻りません':'§e予約の中止を確認できません');}
  return;
 }
 if(!survey.candidates.length)return notice(p,`§e空気になった設計位置はありません（別の建材 ${survey.modified}・未読込 ${survey.unloaded}）。改装した部分は上書きしません`);
 let page=0;const pages=Math.ceil(survey.candidates.length/12);let target;
 while(!target){
  const options=survey.candidates.slice(page*12,page*12+12),choice=await form(p,'§6完成施設の手入れ',`空気の設計位置 ${survey.candidates.length}箇所｜${page+1}/${pages}ページ／別の建材 ${survey.modified}／未読込 ${survey.unloaded}。村の備蓄 ${survey.goods}。選んだ1箇所に備蓄1を先払いして修復します。自然に消えた場所も対象なので改装中は使わないでください。`,[...options.map(a=>[`${a.type.replace('minecraft:','')}　${a.x}, ${a.y}, ${a.z}`]),['前のページ'],['次のページ'],['戻る']]);
  if(!near()||world.getDynamicProperty('hakkai:'+t.key)!==expected)return notice(p,'§e村の記録が変わりました。開き直してください');
  if(!Number.isInteger(choice)||choice<0)return;
  if(choice===options.length){page=Math.max(0,page-1);continue;}
  if(choice===options.length+1){page=Math.min(pages-1,page+1);continue;}
  if(choice>=options.length)return;target=options[choice];
 }
 const a=target,answer=await form(p,'§6この1箇所を手入れ？',`${a.type}：${a.x}, ${a.y}, ${a.z}。村の備蓄1を先に消費し、この空気の場所に設置を試みます。追加の現物は消費しません。失敗や中断時は予約が残ることがあり、備蓄は自動返却しません。別の建材は上書きせず、人・生物・敵・未読込時は待機。保護アドオン非対応のため全員の了承とバックアップが必要です。`,[['了承して手入れ'],['戻る']]);
 if(answer!==0||!near())return;const result=recoveryBuild.startRepair(p,t,a.index,expected);
 notice(p,result==='repaired'?'§a施設を1箇所手入れし、村の備蓄を1使いました':`§e手入れを完了できません（${result}）。予約・備蓄・現地を確認してください`);
 }catch(err){report('復興施設の手入れ画面',err);notice(p,'§e手入れを確認できません。予約・備蓄・現地を確認してください');}
}
