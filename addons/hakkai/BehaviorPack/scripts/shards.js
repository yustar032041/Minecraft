// 層の欠片（共通通貨 §10.8)と両界の印（上位通貨 §11.2)の台帳。
// 八界の鍛冶・天蓋の武具強化・特殊弾・変異の鐘・欠片の祭壇の全素材。
// 個人ごとの所持数を動的プロパティに保存し、支出は必ず先に検証する。
export const SHARD_KEY='tengai:shards_v1';
export const CORE_KEY='tengai:mutant_cores_v1';
export const SEAL_KEY='tengai:both_seals_v1';
export function readWallet(raw){
 const w={shards:0,cores:0,seals:0};
 try{const s=JSON.parse(String(raw));if(s&&typeof s==='object'){for(const k of Object.keys(w))if(Number.isSafeInteger(s[k])&&s[k]>=0)w[k]=s[k];}}catch{}
 return w;
}
export const clampWallet=w=>({shards:Math.max(0,w.shards|0),cores:Math.max(0,w.cores|0),seals:Math.max(0,w.seals|0)});
export const writeWallet=w=>JSON.stringify(clampWallet(w));
// 支出: 足りなければ false（所持数は動かさない）。
export function spend(w,cost){
 const need=Object.entries(cost??{});
 for(const [k,v] of need)if(!Number.isSafeInteger(v)||v<0||w[k]<v)return false;
 for(const [k,v] of need)w[k]-=v;
 return true;
}
export function gain(w,gain_){for(const [k,v] of Object.entries(gain_??{}))if(Number.isSafeInteger(v)&&v>0)w[k]+=v;return w;}
// 鍛冶・特殊弾・鐘・祭壇の価格表（欠片＋核＋印）。ID は品目のキー。
export const PRICES=Object.freeze({
 'attr_weapon':Object.freeze({shards:120,cores:1}),'attr_weapon_upgrade':Object.freeze({shards:80,cores:1}),
 'tengai_armor_boost':Object.freeze({shards:60,cores:1}),'ammo_special':Object.freeze({shards:30}),'ammo_pack':Object.freeze({shards:8}),
 'mutant_bell':Object.freeze({shards:40,cores:1}),'shard_altar':Object.freeze({shards:50}),
 'seal_craft':Object.freeze({shards:400,cores:5}),'final_gear':Object.freeze({shards:900,cores:12,seals:1}),
 'raid_key':Object.freeze({shards:150,cores:2}),'gate_craft':Object.freeze({shards:200,cores:2}),'refine':Object.freeze({shards:80,cores:1}),
 // v2.2.4: アメジストの欠片の包み——序盤でも確実に欠片を買える（属性の欠片 10 → アメジストの欠片 10）。
 'amethyst_pack':Object.freeze({shards:10}),
});
export function priceOf(key){return PRICES[key]??undefined;}
// 銘の刻印（§16): 銘の等級 青→朱→金→虹。同一銘を重ねて刻むほど上がる。
export const BRAND_GRADES=Object.freeze(['青','朱','金','虹']);
export const brandGrade=count=>BRAND_GRADES[Math.min(BRAND_GRADES.length-1,Math.max(0,(count|0)-1))|0];
// 錬磨の再抽選: impact・trait の候補から 1 つ選ぶ（seed 決定論・厳選の受け皿）。
export function refineRoll(seed,serial,candidates){
 const list=candidates??[];
 if(!list.length)return undefined;
 return list[Math.floor(unit(seed,serial,'refine')*list.length)];
}
// 銘品図鑑の行。
export function brandLines(brands){
 const rows=Object.entries(brands??{}).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([name,n])=>`§7${name}×${n} ${brandGrade(n)}`);
 return rows.length?rows:['§7まだ銘がありません'];
}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
