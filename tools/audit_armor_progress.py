#!/usr/bin/env python3
"""Inventory armor sources and unique model wiring; not a Bedrock quality test."""
import argparse,json
from collections import Counter
from pathlib import Path
from PIL import Image
from build_icon_matched_armor import ROOT,RP,EQ,wearable_items
from build_unique_armor_art import PARTS,source_path
from build_unique_armor_models import model
REPORT=ROOT/'docs/hakkai/防具制作_進捗.md'

def inventory():
 items=wearable_items();by_name={n:(p,i) for n,p,i in items}
 if len(by_name)!=len(items) or not set(PARTS)<=set(by_name):raise ValueError('armor inventory mismatch')
 geo=json.loads((RP/'models/entity/hakkai_unique_wearable_armor.geo.json').read_text())['minecraft:geometry']
 models={g['description']['identifier']:g for g in geo}
 if len(models)!=len(geo):raise ValueError('duplicate geometry identifier')
 result=[]
 for name,(part,_) in sorted(by_name.items()):
  if name not in PARTS:
   result.append((name,part,'未対応'));continue
  try:
   if PARTS[name]!=part:raise ValueError('part mismatch')
   source_path(name)
   target=f'geometry.hakkai.armor_unique_{name}'
   if models.get(target)!=model(name):raise ValueError('geometry mismatch')
   attach=json.loads((RP/'attachables'/f'{name}.json').read_text())['minecraft:attachable']['description']
   if attach['geometry']['default']!=target or attach['textures']['default']!=f'textures/hakkai/equipment/{name}':raise ValueError('attachable mismatch')
   for suffix in ('','_n','_mer'):
    with Image.open(EQ/f'{name}{suffix}.png') as im:
     if im.size!=(1024,1024):raise ValueError('texture dimensions')
   result.append((name,part,'原画・モデル接続済み'))
  except (OSError,ValueError,KeyError,TypeError):result.append((name,part,'接続要確認'))
 return result

def markdown(rows):
 counts=Counter(state for _,_,state in rows);parts={'helmet':'頭','chest':'胴','leggings':'脚','boots':'足'}
 lines=['# 防具制作の進捗（静的棚卸し）','',f"装備 {len(rows)}部位：原画・モデル接続済み {counts['原画・モデル接続済み']}、未対応 {counts['未対応']}、接続要確認 {counts['接続要確認']}。",'',
 'これはファイルの存在・寸法・個別形状の接続を調べた数で、見た目の完成数ではありません。Bedrock実機の装着、UV、アニメーション、質感、性能、アイコンや一式の見た目の整合性は未検証です。','',
 '未対応は従来のアイコン由来テクスチャ・汎用形状が残るものです。別の装備と画素が同一かどうかは `docs/hakkai/テクスチャ重複_棚卸し.md` も確認してください。','', '## 未対応','']
 pending=[(name,part,state) for name,part,state in rows if state!='原画・モデル接続済み']
 if pending:
  lines += ['| 部位 | アイテムID |','|---|---|']
  lines += [f'| {parts[part]} | hakkai:{name} |' for name,part,_ in pending]
 else:
  lines.append('原画・モデル接続が未対応の部位はありません。ただし実機検証と見た目の仕上げは別途必要です。')
 return '\n'.join(lines)+'\n'

def main():
 parser=argparse.ArgumentParser();group=parser.add_mutually_exclusive_group(required=True);group.add_argument('--write',action='store_true');group.add_argument('--check',action='store_true');args=parser.parse_args()
 rows=inventory();text=markdown(rows)
 if args.write:REPORT.write_text(text,encoding='utf8')
 elif not REPORT.exists() or REPORT.read_text(encoding='utf8')!=text:raise SystemExit('armor progress report is stale')
 if any(state=='接続要確認' for _,_,state in rows):raise SystemExit('armor binding needs attention')
 print(f'{len(rows)} wearable entries: {sum(s=="原画・モデル接続済み" for _,_,s in rows)} independent sources and models; Bedrock unverified')
if __name__=='__main__':main()
