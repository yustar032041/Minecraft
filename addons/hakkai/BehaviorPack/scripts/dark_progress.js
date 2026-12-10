import {inventoryTransaction} from './inventory_exchange.js';
import {routeTargets} from './dark_expedition.js';

// Personal best records successful dark-room reward claims, not a full party
// history or proof that the claimant dealt the final blow. Separate from the
// old player-built three-room expedition's personal bitset.
export const DARK_BEST_KEY='hakkai:dark_best_depth_v1';
export const DARK_BEST_SHORT_KEY='dark_best_depth_v1';
export function readDarkBest(p){
 const raw=p.getDynamicProperty(DARK_BEST_KEY),n=raw===undefined?0:raw;
 if(!Number.isSafeInteger(n)||n<0)throw Error('invalid dark dungeon best');
 return n;
}
export function darkBestForTrading(p,report=()=>{}){
 try{return readDarkBest(p);}catch(err){try{report('闇の迷宮の取引条件',err);}catch{}return 0;}
}
export function darkRewardUpdates(p,key,depth){
 if(typeof key!=='string'||!/^dark_reward_-?\d+_-?\d+_v1$/.test(key)||!Number.isSafeInteger(depth)||depth<1)throw Error('invalid dark reward');
 if(p.getDynamicProperty('hakkai:'+key)!==undefined)throw Error('reward already claimed');
 return {[key]:1,[DARK_BEST_SHORT_KEY]:Math.max(readDarkBest(p),depth)};
}
export const DARK_FIND_TYPES=Object.freeze(['刻まれた遺構','月光の石庭','紫晶の祭壇']);
export const DARK_FINDS_KEY='hakkai:dark_landmark_types_v1';
export function readDarkFinds(p){const raw=p.getDynamicProperty(DARK_FINDS_KEY),v=raw===undefined?0:raw;if(!Number.isInteger(v)||v<0||v>7)throw Error('invalid dark discoveries');return v;}
function claimUpdates(p,updates,products,{space,ItemStack,report=()=>{},eligible=()=>true},expected){
 try{
  const entries=Object.entries(updates).map(([k,v])=>({key:'hakkai:'+k,value:v,previous:p.getDynamicProperty('hakkai:'+k),attempted:false}));
  if(entries.some(x=>!Object.hasOwn(expected,x.key)||expected[x.key]!==x.previous))throw Error('dark reward record changed before transaction');
  const unchanged=()=>entries.every(x=>p.getDynamicProperty(x.key)===x.previous);
  const result=inventoryTransaction({container:space(p),costs:[],products:products.map(([id,n])=>new ItemStack(id,n)),report,
   commitExternal:()=>{
    if(!eligible()||!unchanged())throw Error('dark reward record or eligibility changed');
    for(const x of entries){
     // Check every not-yet-written entry before each property write.
     if(!eligible()||entries.some(y=>p.getDynamicProperty(y.key)!==(y.attempted?y.value:y.previous)))throw Error('dark reward record changed');
     x.attempted=true;p.setDynamicProperty(x.key,x.value);
    }
    if(!eligible()||entries.some(x=>p.getDynamicProperty(x.key)!==x.value))throw Error('dark reward record changed');
   },
   rollbackExternal:()=>{let failure;for(const x of entries.slice().reverse())try{if(x.attempted&&p.getDynamicProperty(x.key)===x.value)p.setDynamicProperty(x.key,x.previous);}catch(err){failure=err;}if(failure)throw failure;}
  });return result;
 }catch(err){report('闇迷宮の報酬',err);return 'error';}
}
export function claimDarkReward(p,key,depth,products,deps){
 try{
  const best=p.getDynamicProperty(DARK_BEST_KEY),updates=darkRewardUpdates(p,key,depth);
  return claimUpdates(p,updates,products,deps,{['hakkai:'+key]:undefined,[DARK_BEST_KEY]:best});
 }catch(err){deps.report?.('闇迷宮の報酬',err);return 'error';}
}
export function claimDarkDiscovery(p,x,z,type,products,deps){
 try{
  if(!Number.isSafeInteger(x)||!Number.isSafeInteger(z)||Math.abs(x)>29998000||Math.abs(z)>29998000||((x%64)+64)%64!==18||((z%64)+64)%64!==18||!Number.isInteger(type)||type<0||type>=DARK_FIND_TYPES.length)throw Error('invalid landmark');
  const key=`dark_find_${x}_${z}_v1`;if(p.getDynamicProperty('hakkai:'+key)!==undefined)throw Error('discovery already claimed');
  const raw=p.getDynamicProperty(DARK_FINDS_KEY),finds=readDarkFinds(p);
  return claimUpdates(p,{[key]:1,dark_landmark_types_v1:finds|(1<<type)},products,deps,{['hakkai:'+key]:undefined,[DARK_FINDS_KEY]:raw});
 }catch(err){deps.report?.('闇の遺構の発見',err);return 'error';}
}
export function claimDarkRouteReward(p,origin,stage,products,deps){
 try{
  if(!routeTargets(origin,stage))throw Error('invalid expedition reward');
  const key=`dark_route_reward_${origin[0]}_${origin[1]}_${stage}_v1`,full='hakkai:'+key;
  if(p.getDynamicProperty(full)!==undefined||!deps.eligible?.())throw Error('reward unavailable');
  return claimUpdates(p,{[key]:1},products,deps,{[full]:undefined});
 }catch(err){deps.report?.('闇の遠征報酬',err);return 'error';}
}
export async function showDarkMuseumRecord(p,{form,eligible,notice=()=>{}}){
 if(!eligible())return;const best=readDarkBest(p),finds=readDarkFinds(p),types=DARK_FIND_TYPES.filter((_,i)=>finds&(1<<i));
 const choice=await form(p,'§5闇の地下迷宮の記録',`自分が報酬を受け取った最高危険度：${best||'まだ記録なし'}。危険度は選んだ入口からの区画距離で、地下の高さや戦闘参加を証明しません。発見した遺構：${types.length?types.join('・'):'まだ記録なし'}。守り手の攻略はワールド共有、報酬と記録は個人ごとです。旅商人の一部取引は危険度記録で解放されます。`,[['閉じる']]);
 if(choice===undefined||!eligible())return;
 try{if(readDarkBest(p)!==best||readDarkFinds(p)!==finds)notice(p,'§e記録が変わりました。開き直してください');}catch{notice(p,'§e記録を確認できません');}
}
