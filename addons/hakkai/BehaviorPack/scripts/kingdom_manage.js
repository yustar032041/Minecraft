// Kingdom management screens (reached from the kingdom ledger at any member
// bell): census, economy and treasury, distribution, construction orders,
// member villages, and the territory/war situation.
import {POLICIES,TAX_RATES,MEMBER_MAX,TREASURY_MAX,memberOf,addMember,removeMember,transfer,censusText,economyText,production,CENSUS_FRESH} from './kingdom_state.js';
import {WORKS,WORKSHOP_STATIONS,ISSUE_TEXT,siteCorner} from './kingdom_works.js';
import {kingdomName} from './kingdom_charter.js';

const DIM_NAMES={'minecraft:overworld':'地上','minecraft:nether':'ネザー','minecraft:the_end':'ジ・エンド'};
const dimName=id=>DIM_NAMES[id]??(/^hakkai:realm_([0-7])$/.test(id)?`第${Number(id.slice(-1))+1}界`:id);

// ctx: {world,form,nameInput,charter,getState,saveState,near,readLedger,writeLedger,today,works,territoryText,warText,notice,report}
export async function kingdomManage(p,t,ctx){
 const {form,notice=()=>{},report=()=>{}}=ctx;
 const owner=p.id===ctx.charter.owner;
 for(let guard=0;guard<20;guard++){
  let state;try{state=ctx.getState();}catch(err){report('国の経営',err);return notice(p,'§e国の記録を読めません');}
  const today=ctx.today(),here=memberOf(state,t.key);
  let pop=0;for(const m of state.members)pop+=state.census[m.key]?.pop??0;
  const body=`§6${ctx.charter.name}§r｜加盟村 ${state.members.length}/${MEMBER_MAX}｜記録上の人口 ${pop}人\n国庫 ${state.treasury}/${TREASURY_MAX}｜方針 ${POLICIES[state.policy].name}｜税 ${state.tax}%｜建設中 ${state.orders.length}件\n${here?`この村：${here.name}`:'§eこの村はまだ国に加わっていません§r'}\n${state.history.length?`\n最近：${state.history.slice(-3).join('／')}`:''}`;
  const ix=await form(p,'§6国の経営',body,[['国勢（住民と仕事）'],['経済・国庫・方針'],['物資の配分（国庫⇔村）'],['建設計画'],['加盟村'],['領土と戦況'],['閉じる']]);
  if(!Number.isInteger(ix)||ix===6||!ctx.near())return;
  try{
   if(ix===0){await info(p,ctx,'国勢（住民と仕事）',censusText(state,today,names(state)));continue;}
   if(ix===1){await economy(p,t,ctx,owner);continue;}
   if(ix===2){await distribute(p,t,ctx);continue;}
   if(ix===3){await construction(p,t,ctx);continue;}
   if(ix===4){await members(p,t,ctx,owner);continue;}
   if(ix===5){await info(p,ctx,'領土と戦況',`${ctx.warText()}\n\n${ctx.territoryText()}\n\n領土戦・九世界戦争の区画は勢力の戦況で、国の土地の保護ではありません。加盟村の戦争や軍船の工業段階には国の工業（加盟村の加工機）と方針が反映されます。`);continue;}
  }catch(err){report('国の経営',err);notice(p,'§e国の記録を読み書きできません');return;}
 }
}
const names=state=>new Map(state.members.map(m=>[m.key,`${m.name}（${dimName(m.dim)}）`]));
async function info(p,ctx,title,text){await ctx.form(p,title,text,[['戻る']]);}

async function economy(p,t,ctx,owner){
 const state=ctx.getState(),text=economyText(state,ctx.today(),names(state));
 const rows=[['戻る'],...(owner?[['方針を変える'],['税率を変える']]:[])];
 const ix=await ctx.form(p,'経済・国庫・方針',`${text}${owner?'':'\n\n方針と税率は国を登録した人が決めます。'}`,rows);
 if(!owner||!Number.isInteger(ix)||ix===0||!ctx.near())return;
 if(ix===1){
  const keys=Object.keys(POLICIES);
  const pick=await ctx.form(p,'国の方針',keys.map(k=>`${POLICIES[k].name}：${POLICIES[k].desc}`).join('\n'),[...keys.map(k=>[POLICIES[k].name]),['戻る']]);
  if(!Number.isInteger(pick)||pick>=keys.length||!ctx.near())return;
  const s=ctx.getState();s.policy=keys[pick];s.history.push(`方針を${POLICIES[keys[pick]].name}に`);s.history=s.history.slice(-12);ctx.saveState(s);ctx.notice(p,`§a国の方針：${POLICIES[keys[pick]].name}`);
 }
 if(ix===2){
  const pick=await ctx.form(p,'税率','毎日の各村の生産のうち、国庫に納める割合です。残りは村の備蓄に入ります（村の備蓄が200を超える分は国庫へ）。',[...TAX_RATES.map(r=>[`${r}%`]),['戻る']]);
  if(!Number.isInteger(pick)||pick>=TAX_RATES.length||!ctx.near())return;
  const s=ctx.getState();s.tax=TAX_RATES[pick];ctx.saveState(s);ctx.notice(p,`§a税率：${TAX_RATES[pick]}%`);
 }
}

async function distribute(p,t,ctx){
 let state=ctx.getState();const list=state.members,label=names(state);
 const goods=m=>{try{return Math.floor(ctx.readLedger(m)?.goods??0);}catch{return '?';}};
 const pick=await ctx.form(p,'物資の配分',`国庫 ${state.treasury}/${TREASURY_MAX}\n国庫と加盟村の備蓄を移します。本拠と別の世界の村へは輸送で1割減ります。`,[...list.map(m=>[`${label.get(m.key)}　備蓄${goods(m)}/200`]),['戻る']]);
 if(!Number.isInteger(pick)||pick>=list.length||!ctx.near())return;
 const m=list[pick],amounts=[10,25,50];
 const ix=await ctx.form(p,label.get(m.key),`国庫 ${state.treasury}｜この村の備蓄 ${goods(m)}/200`,[...amounts.map(n=>[`国庫 → 村 ${n}`]),...amounts.map(n=>[`村 → 国庫 ${n}`]),['戻る']]);
 if(!Number.isInteger(ix)||ix>=6||!ctx.near())return;
 state=ctx.getState();const member=memberOf(state,m.key);if(!member)return ctx.notice(p,'§eこの村は国から外れました');
 const amount=ix<3?amounts[ix]:-amounts[ix-3];
 const r=transfer(state,member,amount,{readLedger:ctx.readLedger,writeLedger:ctx.writeLedger,homeDim:ctx.charter.dimension});
 if(r.result!=='ok')return ctx.notice(p,{treasury:'§e国庫が足りません',goods:'§e村の備蓄が足りません',full:'§e受け取る側がいっぱいです',ledger:'§e村の記録を読めません',invalid:'§e配分できません'}[r.result]??'§e配分できません');
 ctx.saveState(state);ctx.notice(p,`§a${amount>0?'国庫から村へ':'村から国庫へ'} ${r.arrive}${r.lost?`（輸送で${r.lost}減）`:''}`);
}

async function construction(p,t,ctx){
 const state=ctx.getState(),label=names(state),here=memberOf(state,t.key);
 const rows=state.orders.map(o=>`${label.get(o.town)??'?'}：${WORKS[o.kind].name} ${o.i}/${o.total}${o.state==='blocked'?' §c中断§r':''}`);
 const kinds=Object.keys(WORKS);
 const ix=await ctx.form(p,'建設計画',`国庫 ${state.treasury}\n国庫から代金を払うと、その村の村人が歩いて行って1ブロックずつ建てます。予定地は今立っている場所を中心にした5×5（足元が固い地面、空間は空気か草花）。各村1件・国全体4件まで。\n\n${rows.length?rows.join('\n'):'建設中の建物はありません'}`,
  [...(here?kinds.map(k=>[`ここに${WORKS[k].name}を建てる（国庫${WORKS[k].cost}）`]):[]),...state.orders.map(o=>[`中止：${label.get(o.town)??'?'}の${WORKS[o.kind].name}`]),['戻る']]);
 if(!Number.isInteger(ix)||!ctx.near())return;
 const nk=here?kinds.length:0;
 if(ix<nk){
  const kind=kinds[ix];let station;
  if(kind==='workshop'){const s=await ctx.form(p,'作業場の職業ブロック','新しい住民はこの職業に就きます。',[...WORKSHOP_STATIONS.map(([,n])=>[n]),['戻る']]);if(!Number.isInteger(s)||s>=WORKSHOP_STATIONS.length||!ctx.near())return;station=WORKSHOP_STATIONS[s][0];}
  const at={...p.location},corner=siteCorner(at);
  const ok=await ctx.form(p,`${WORKS[kind].name}を建てる？`,`${WORKS[kind].desc}\n代金：国庫${WORKS[kind].cost}\n予定地：${corner.x}, ${corner.y}, ${corner.z} から5×5\n予定地の草花は刈り取ります。建設中に置かれたブロックは壊さず、取り除くまで中断します。中止すると未建設分を国庫へ返します。`,[['建てる'],['戻る']]);
  if(ok!==0||!ctx.near())return;
  const s=ctx.getState(),member=memberOf(s,t.key);if(!member)return ctx.notice(p,'§eこの村は国から外れました');
  const r=ctx.works.order(s,member,t,at,kind,station);
  if(r.result!=='ok')return ctx.notice(p,r.result==='site'?`§e${ISSUE_TEXT[r.issue]??'ここには建てられません'}`:{treasury:`§e国庫が足りません（${r.cost}必要）`,busy:'§eこの村ではすでに建設中です',total:'§e国全体の建設は4件までです',member:'§eこの村は国に加わっていません',kind:'§e建てられません'}[r.result]??'§e建てられません');
  ctx.saveState(s);ctx.notice(p,`§a${WORKS[kind].name}の建設を発注しました。村人が来て建てます`);return;
 }
 const oi=ix-nk;if(oi>=state.orders.length)return;
 const o=state.orders[oi];
 const ok=await ctx.form(p,'建設の中止？',`${WORKS[o.kind].name}（${o.i}/${o.total}）を中止し、未建設分 ${Math.floor(o.paid*(o.total-o.i)/o.total)} を国庫へ返します。建てたブロックは残ります。`,[['中止する'],['戻る']]);
 if(ok!==0||!ctx.near())return;
 const s=ctx.getState(),r=ctx.works.cancel(s,o.id);if(r.result!=='ok')return ctx.notice(p,'§eすでに終わっています');
 ctx.saveState(s);ctx.notice(p,`§a建設を中止しました（国庫+${r.refund}）`);
}

async function members(p,t,ctx,owner){
 const state=ctx.getState(),label=names(state),today=ctx.today(),here=memberOf(state,t.key);
 const lines=state.members.map((m,i)=>{const c=state.census[m.key],pr=c?production(c,state.policy):undefined;return `${i===0?'§6★§r':''}${label.get(m.key)} ${m.x}, ${m.y}, ${m.z}${c?`｜住民${c.pop}・1日+${pr.total.toFixed(1)}${today-c.day>CENSUS_FRESH?'（調査が古い）':''}`:'｜未調査'}`;});
 const rows=[...(!here&&owner?[['この村を国に加える']]:[]),...(here&&owner&&state.members[0].key!==t.key?[['この村を国から外す']]:[]),['戻る']];
 const ix=await ctx.form(p,'加盟村',`${lines.join('\n')}\n\n村を加えるには、国を登録した人がその村の鐘の台帳から「国の経営」→「加盟村」を開きます（${MEMBER_MAX}村まで、別の世界の村も可）。${owner?'':'\n加盟・脱退は国を登録した人だけが行えます。'}`,rows);
 if(!Number.isInteger(ix)||ix>=rows.length-1||!owner||!ctx.near())return;
 if(!here){
  const input=await ctx.nameInput(p);if(input===undefined||!ctx.near())return;const name=kingdomName(input);if(!name)return ctx.notice(p,'§e村の名前は1〜16文字');
  const s=ctx.getState(),r=addMember(s,t,name);if(r!=='ok')return ctx.notice(p,r==='full'?`§e加盟村は${MEMBER_MAX}村までです`:'§eすでに加わっています');
  ctx.saveState(s);return ctx.notice(p,`§a${name}が${ctx.charter.name}に加わりました`);
 }
 const ok=await ctx.form(p,'国から外す？','国の記録（調査・生産・配分）から外します。村の備蓄・建物・住民は変わりません。建設中の建物があると外せません。',[['外す'],['戻る']]);
 if(ok!==0||!ctx.near())return;
 const s=ctx.getState(),r=removeMember(s,t.key);if(r!=='ok')return ctx.notice(p,r==='orders'?'§e建設中の建物があります。中止してから外してください':'§e外せません');
 ctx.saveState(s);ctx.notice(p,'§aこの村を国から外しました');
}
