// 舞台転換（scene）ui_kit: 専用画面の土台。カメラ・フェード・タイトル・
// アクションバー・ボスバーの格を 1 か所にまとめ、すべての専用画面が同じ
// 見え方の品質を持つ。プレイヤーは同時に 1 つの画面だけ（開き直すと前の画面を閉じる）。
// カメラやボスバーの API が使えない環境では、タイトルとアクションバーに静かに落ちる。
// すべての表示は cosmetic: エラーは演出を飛ばすだけで状態を壊さない。
export const SCENE_PRESETS=Object.freeze({
 free:'minecraft:free', first:'minecraft:first_person', third:'minecraft:third_person',
 top:{preset:'minecraft:free', viewOffset:{x:0,y:26,z:0.01}}, bench:{preset:'minecraft:free', viewOffset:{x:0,y:4.5,z:3.2}},
});
// 画面ごとのフェード色（§7.1 の割り当て）。色は 0〜1 の red/green/blue/alpha。
export const SCENE_COLORS=Object.freeze({
 workshop:Object.freeze({red:.82,green:.72,blue:.42,alpha:.55}),
 gun:Object.freeze({red:.35,green:.32,blue:.30,alpha:.55}),
 war:Object.freeze({red:.15,green:.20,blue:.34,alpha:.5}),
 layer:Object.freeze({red:.10,green:.16,blue:.30,alpha:.6}),
 altar:Object.freeze({red:.10,green:.16,blue:.30,alpha:.75}),
 mutant:Object.freeze({red:.45,green:.08,blue:.12,alpha:.6}),
 crack:Object.freeze({red:.28,green:.06,blue:.34,alpha:.6}),
 book:Object.freeze({red:.12,green:.10,blue:.18,alpha:.5}),
 atlas:Object.freeze({red:.10,green:.28,blue:.24,alpha:.55}),
 records:Object.freeze({red:.30,green:.26,blue:.12,alpha:.5}),
 end:Object.freeze({red:.22,green:.08,blue:.34,alpha:.65}),
 none:Object.freeze({red:0,green:0,blue:0,alpha:0}),
});
// 属性（層・変異体・ボス）ごとのバーの色。Bedrock のボスバー色 8 種＋名前の装飾色。
export const BAR_COLORS=Object.freeze({
 wind:'purple', mist:'blue', sand:'yellow', frost:'blue', thunder:'yellow', dark:'purple', sky:'white', time:'red',
 flame:'red', star:'purple', void:'purple', finale:'red',
});
const NAMES=Object.freeze({wind:'風',mist:'霧',sand:'砂',frost:'氷',thunder:'雷',dark:'闇',sky:'空',time:'時',flame:'炎',star:'星',void:'虚',finale:'終幕'});
export const elementName=e=>NAMES[e]??'';
// ---- 表示の組み立て（純粋・テストで直接叩く） ----
// ボスバーの名前: 基礎名＋段階＋称号・銘。装飾コードは段階で濃くなる。
export function bossBarName(base,stage=0,stages=1,traits=[]){
 const codes=['§7','§b','§d','§5'],c=codes[Math.max(0,Math.min(codes.length-1,Math.floor(stage/Math.max(1,stages)*codes.length)))];
 const mark=stage>0?` ${c}・第${['一','二','三','四','五'][Math.min(4,stage)]}形態`:'';
 const tail=traits.length?` §r§7[${traits.join('・')}]`:'';
 return `${c}${base}§r${mark}${tail}`;
}
// 段階ゲージ: アクションバーに並べる ◆◇。最大 5 段まで。
export function stageGauge(stage,stages){
 const total=Math.max(1,Math.min(5,stages|0)),now=Math.max(0,Math.min(total-1,stage|0));
 return '◆'.repeat(now)+'◇'.repeat(total-now);
}
// 弱点の判明数（討伐手帖と同じ見え方）。
export const weaknessText=(found,total)=>`弱点 ${Math.max(0,found|0)}/${Math.max(0,total|0)}`;
// テンション（味方連携の気合）: 0〜max。満タンで連携技の合図が出せる。
export function tensionOf(points,max=100){return Math.max(0,Math.min(max,points|0));}
export function tensionMeter(points,max=100){const n=Math.round(tensionOf(points,max)/Math.max(1,max)*8);return '＊'.repeat(n)+'・'.repeat(8-n);}
// ---- 実行時（world を注入） ----
// ctx: system, report, players(既定 []), bossbar(省略時は自動検出しない=演出落ち)
export function createScene(ctx){
 const {system,report=()=>{},players=()=>[]}=ctx;
 const open=new Map(),tension=new Map(),bars=new Map();
 function osd(p){try{return p.onScreenDisplay;}catch{return undefined;}}
 function camera(p){try{return p.camera;}catch{return undefined;}}
 function fade(p,color,duration=.35){
  const c=camera(p);if(!c?.fade)return;
  try{c.fade({fadeColor:{red:color.red,green:color.green,blue:color.blue,alpha:color.alpha},fadeInDuration:.28,holdDuration:duration,fadeOutDuration:.4});}catch(err){report('画面のフェード',err);}
 }
 function title(p,text,sub=''){
  const o=osd(p);if(!o?.setTitle)return;
  try{o.setTitle(text,{fadeInDuration:4,fadeOutDuration:8,stayDuration:42,subtitle:sub});}catch(err){report('画面のタイトル',err);}
 }
 function actionbar(p,text){const o=osd(p);if(!o?.setActionBar)return;try{o.setActionBar(text);}catch{/* 表示だけ */}}
 function cameraTo(p,spec,hold=8){
  const c=camera(p);if(!c?.setCamera)return;
  try{
   if(typeof spec==='string')c.setCamera(spec,{easeTime:.4});
   else c.setCamera(spec.preset,{easeTime:.5,viewOffset:spec.viewOffset,location:undefined});
  }catch(err){report('画面のカメラ',err);}
 }
 // 開く: spec={key,title,subtitle,actionbar,color,preset,hold}。同時 1 画面・開き直しで差し替え。
 function openFor(p,spec){
  if(!p?.isValid)return false;
  closeFor(p,true);
  open.set(p.id,{key:spec.key,until:spec.hold?system.currentTick+(spec.hold*20):Infinity});
  if(spec.color)fade(p,spec.color,spec.hold??1);
  if(spec.preset)cameraTo(p,spec.preset,spec.hold);
  if(spec.title)title(p,spec.title,spec.subtitle??'');
  if(spec.actionbar)actionbar(p,spec.actionbar);
  return true;
 }
 function closeFor(p,silent=false){
  const s=open.get(p?.id);if(!s)return false;
  open.delete(p.id);bars.delete(p.id);
  if(silent)return true;
  const c=camera(p);try{c?.clear?.();}catch(err){report('画面を閉じる',err);}
  return true;
 }
 // ボスバーの格: API があれば bossbar に、なければ名前＋アクションバーで代替する。
 // spec={name,element,stage,stages,traits,weakFound,weakTotal,tension}
 function bossBar(p,target,spec){
  const name=bossBarName(spec.name,spec.stage??0,spec.stages??1,spec.traits??[]),element=spec.element??'finale';
  bars.set(p.id,{target:target?.id,spec});
  let ok=false;
  try{
   const b=target?.getComponent?.('minecraft:boss')??undefined;
   if(b?.setColor){b.setColor(BAR_COLORS[element]??'red');ok=true;}
   if(b?.setName){b.setName(name);ok=true;}
  }catch{/* 従来の名前表示に任せる */}
  const gauge=stageGauge(spec.stage??0,spec.stages??1),weak=spec.weakTotal?` ${weaknessText(spec.weakFound??0,spec.weakTotal)}`:'';
  const ten=spec.tension!==undefined?` §7気合 ${tensionMeter(spec.tension)}`:'';
  if(target?.isValid)try{target.nameTag=name;}catch{/* 表示だけ */}
  actionbar(p,`${gauge}${weak}${ten}`);
  return ok?'bossbar':'fallback';
 }
 function addTension(p,n,max=100){tension.set(p.id,tensionOf((tension.get(p.id)??0)+n,max));return tension.get(p.id);}
 function useTension(p,max=100){const v=tension.get(p.id)??0;if(v<max)return undefined;tension.delete(p.id);return true;}
 function tick(){
  const t=system.currentTick;
  for(const [id,s] of open)if(s.until!==Infinity&&t>=s.until)open.delete(id);
  for(const p of players())try{if(open.has(p.id)&&t%10===0)continue;}catch{/* 読めない個体は無視 */}
 }
 function leave(id){open.delete(id);tension.delete(id);bars.delete(id);}
 return {openFor,closeFor,bossBar,fade,title,actionbar,addTension,useTension,tick,leave,
  isOpen:p=>open.has(p?.id),barOf:p=>bars.get(p?.id)};
}
