import {inventoryTransaction} from './inventory_exchange.js';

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
export function claimDarkReward(p,key,depth,products,{space,ItemStack,report=()=>{}}){
 try{
  const updates=darkRewardUpdates(p,key,depth),entries=Object.entries(updates).map(([k,v])=>({key:'hakkai:'+k,value:v,previous:p.getDynamicProperty('hakkai:'+k),attempted:false}));
  const unchanged=()=>entries.every(x=>p.getDynamicProperty(x.key)===x.previous);
  const result=inventoryTransaction({container:space(p),costs:[],products:products.map(([id,n])=>new ItemStack(id,n)),report,
   commitExternal:()=>{
    if(!unchanged())throw Error('dark reward record changed');
    for(const x of entries){
     // Check every not-yet-written entry before each property write.
     if(entries.some(y=>p.getDynamicProperty(y.key)!==(y.attempted?y.value:y.previous)))throw Error('dark reward record changed');
     x.attempted=true;p.setDynamicProperty(x.key,x.value);
    }
    if(entries.some(x=>p.getDynamicProperty(x.key)!==x.value))throw Error('dark reward record changed');
   },
   rollbackExternal:()=>{let failure;for(const x of entries.slice().reverse())try{if(x.attempted&&p.getDynamicProperty(x.key)===x.value)p.setDynamicProperty(x.key,x.previous);}catch(err){failure=err;}if(failure)throw failure;}
  });return result;
 }catch(err){report('闇迷宮の報酬',err);return 'error';}
}
export async function showDarkMuseumRecord(p,{form,eligible,notice=()=>{}}){
 if(!eligible())return;const best=readDarkBest(p);
 const choice=await form(p,'§5闇の地下迷宮の記録',`自分が報酬を受け取った最深：${best?`${best}階`:'まだ記録なし'}。部屋の攻略はワールド共有、報酬とこの記録は各人のものです。戦闘への参加や最後の一撃を証明する記録ではありません。旅商人の一部取引はこの記録で解放されます。`,[['閉じる']]);
 if(choice===undefined||!eligible())return;
 try{if(readDarkBest(p)!==best)notice(p,'§e記録が変わりました。開き直してください');}catch{notice(p,'§e記録を確認できません');}
}
