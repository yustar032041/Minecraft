#!/usr/bin/env python3
"""装備図鑑（catalog）の系列進化の逆転を、方針ファイルどおりに引き上げる。

tools/catalog_progression_policy.json の値だけを使う（上げるだけで下げない）。
- catalog: II・III が前段階より低かった defense（技の守り・表示）と、gear_154 の damage。
- 防具（gear_186）の defense を上げるときは、従来の技の守りを skillDefense に残す。
- items: 防具アイテムの protection・max_durability（old→new）。
--check は差分があれば失敗し、--write はすべて検証してから書き込む。
"""
import argparse,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
BP=ROOT/'Hakkai_v7.1.0/BehaviorPack'
POLICY=ROOT/'tools/catalog_progression_policy.json'

def pending_files():
 pol=json.loads(POLICY.read_text(encoding='utf8'));rows=pol['catalog'];items=list(pol.get('items',[]))
 if len({(r['id'],r['field']) for r in rows})!=len(rows):raise ValueError('duplicate policy row')
 pending={}
 p=BP/'scripts/data.js';text=p.read_bytes().decode('utf8');m=re.search(r'^export const catalog=(\[.*\]);\r?$',text,re.M)
 if not m:raise ValueError('catalog not found')
 catalog=json.loads(m[1]);by={g['id']:g for g in catalog}
 for r in rows:
  g=by.get(r['id'])
  if g is None or g.get('prev')!=r['prev']:raise ValueError('identity changed '+r['id'])
  if r['new']<r['old']:raise ValueError('would weaken '+r['id'])
  if g[r['field']] not in (r['old'],r['new']):raise ValueError(f"unexpected {r['field']} {r['id']}={g[r['field']]}")
  if 'keepSkillDefense' in r:
   if 'skillDefense' in g and g['skillDefense']!=r['keepSkillDefense']:raise ValueError('unexpected skillDefense '+r['id'])
   g['skillDefense']=r['keepSkillDefense']
  g[r['field']]=r['new']
  if 'item' in r:items.append({'id':r['id'],'item':r['item']})
 # 方針を当てた後、近接・盾・魔具など（鎧以外）の defense と全装備の damage が系列で下がらないこと
 for g in catalog:
  prev=by.get(g.get('prev'))
  if not prev:continue
  if g['damage']<prev['damage']:raise ValueError('damage still decreases '+g['id'])
  if g['defense']<prev['defense']:raise ValueError('defense still decreases '+g['id'])
 pending[p]=text[:m.start(1)]+json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+text[m.end(1):]
 for it in items:
  path=BP/'items'/f"{it['id']}.json";raw=path.read_bytes().decode('utf8');c=json.loads(raw)['minecraft:item']['components']
  for key,comp,field in (('protection','minecraft:wearable','protection'),('durability','minecraft:durability','max_durability')):
   old,new=it['item'][key]
   if new<old:raise ValueError('would weaken '+it['id'])
   if c[comp][field] not in (old,new):raise ValueError(f'unexpected {key} {it["id"]}')
   raw,n=re.subn(rf'("{field}"\s*:\s*)\d+',lambda mm:mm[1]+str(new),raw);assert n==1,it['id']
  pending[path]=raw
 return pending

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--write',action='store_true');ap.add_argument('--check',action='store_true');a=ap.parse_args()
 if a.write==a.check:ap.error('choose --write or --check')
 pending=pending_files()
 differing=[p for p,s in pending.items() if p.read_bytes()!=s.encode('utf8')]
 if a.check:
  if differing:raise SystemExit('catalog progression out of date: '+', '.join(str(p.relative_to(ROOT)) for p in differing))
  print(f'catalog progression synchronized ({len(pending)} files checked)')
 else:
  for p in differing:p.write_bytes(pending[p].encode('utf8'))
  print(f'updated {len(differing)} files from raise-only catalog policy')
if __name__=='__main__':main()
