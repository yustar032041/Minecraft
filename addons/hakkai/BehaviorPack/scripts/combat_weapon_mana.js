// Additional mana paid at the START of selected action-combat strikes.
// Active weapon skills, charged skills and ultimates retain their separate
// existing mana costs; this table does not add a second charge to those casts.
export function actionManaCost(g,stage){
 if(!Number.isInteger(stage)||stage<1||stage>3||!g)return 0;
 if(/^(?:warden_blade|legend)_[0-7]$/.test(g.id??'')||g.id==='ult_sword')return [0,2,3,5][stage];
 if(/^gear_\d{3}$/.test(g.id??'')&&(g.kind==='扇'||g.kind==='剣'&&[8,16].includes(g.a)))return [0,1,2,3][stage];
 return 0;
}
export function actionManaDescription(g){
 const costs=[1,2,3].map(stage=>actionManaCost(g,stage));
 return costs.some(Boolean)?`連撃の追加マナ ${costs.join('・')}（各段、空中衝撃は一段目）`:'';
}
