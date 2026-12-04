#!/usr/bin/env python3
"""Find exact visible texture reuse among different custom assets.

This audit is intentionally narrow. It compares item icon bindings, block
material atlas bindings, client entity texture bindings and custom attachable
bindings, plus decoded PNG
pixels. It does not judge art quality, visually similar images, animations,
Molang, vanilla entities, model textures resolved dynamically, or material
normal/MER channels. A shared atlas image on different faces of ONE block is
not cross-asset reuse; different directional block identifiers are reported.
The moving-ship stand-in entity (STAND_INS) is skipped: it shows the textures of
the exact block it temporarily replaces.
"""
import argparse,collections,hashlib,json
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]/'addons/hakkai'
STAND_INS={'hakkai:vessel_block'}

def strings(v):
 if isinstance(v,str):yield v
 elif isinstance(v,dict):
  for x in v.values():yield from strings(x)
 elif isinstance(v,list):
  for x in v:yield from strings(x)

def mats(v):
 if isinstance(v,dict):
  for k,x in v.items():
   if k=='minecraft:material_instances' and isinstance(x,dict):
    for material in x.values():
     if isinstance(material,dict) and 'texture' in material:yield from strings(material['texture'])
   else:yield from mats(x)
 elif isinstance(v,list):
  for x in v:yield from mats(x)

def report(root=ROOT):
 bp=root/'BehaviorPack';rp=root/'ResourcePack';ta=json.loads((rp/'textures/terrain_texture.json').read_text())['texture_data'];ia=json.loads((rp/'textures/item_texture.json').read_text())['texture_data'];maps={k:collections.defaultdict(set) for k in ('items','blocks','entities','attachables')};unknown=[]
 def add(kind,name,tex):
  if tex.startswith('textures/'):maps[kind][tex].add(name)
  else:unknown.append((kind,name,tex))
 for p in sorted((bp/'items').glob('*.json')):
  item=json.loads(p.read_text(encoding='utf-8-sig'))['minecraft:item'];icon=item['components'].get('minecraft:icon');icon=icon if isinstance(icon,str) else icon.get('textures',{}).get('default') if isinstance(icon,dict) else None
  if icon is None:continue
  if icon not in ia:unknown.append(('items',p.stem,icon));continue
  for t in strings(ia[icon].get('textures')):add('items',p.stem,t)
 for p in sorted((bp/'blocks').glob('*.json')):
  block=json.loads(p.read_text(encoding='utf-8-sig'));name=block['minecraft:block']['description']['identifier']
  for key in set(mats(block)):
   if key not in ta:unknown.append(('blocks',name,key));continue
   for t in strings(ta[key].get('textures')):add('blocks',name,t)
 for p in sorted((rp/'entity').glob('*.json')):
  data=json.loads(p.read_text(encoding='utf-8-sig'));desc=data.get('minecraft:client_entity',{}).get('description',{});name=desc.get('identifier',p.stem)
  # The moving-ship stand-in deliberately draws the very block it replaces
  # (vanilla or Hakkai); it is that block in motion, not a separate asset.
  if name in STAND_INS:continue
  for t in set(strings(desc.get('textures',{}))):add('entities',name,t)
 for p in sorted((rp/'attachables').glob('*.json')):
  data=json.loads(p.read_text(encoding='utf-8-sig'));desc=data.get('minecraft:attachable',{}).get('description',{});name=desc.get('identifier',p.stem)
  for alias,value in desc.get('textures',{}).items():
   # These engine-owned vanilla glint overlays are effects, not custom artwork.
   # Include other aliases and unknown forms rather than silently dropping them.
   if alias=='enchanted' and value in ('textures/misc/enchanted_item_glint','textures/misc/enchanted_actor_glint'):continue
   if isinstance(value,str):add('attachables',name,value)
   else:unknown.append(('attachables',name,str(value)))
 result={};missing=[];all_paths=collections.defaultdict(set);all_pixels=collections.defaultdict(lambda:{'textures':set(),'assets':set()});cache={}
 for kind,bindings in maps.items():
  duplicates=[{'textures':[path],'assets':sorted(names)} for path,names in bindings.items() if len(names)>1]
  decoded=collections.defaultdict(lambda:{'textures':set(),'assets':set()})
  for texture,names in bindings.items():
   p=rp/(texture+'.png')
   if not p.exists():missing.append((kind,texture));continue
   try:
    if texture not in cache:
     with Image.open(p) as im:
      im=im.convert('RGBA');cache[texture]=hashlib.sha256(str(im.size).encode()+im.tobytes()).hexdigest()
    digest=cache[texture]
    decoded[digest]['textures'].add(texture);decoded[digest]['assets'].update(names)
    # Normalize item filenames to their default namespaced identifier for
    # cross-category comparisons. The same item in two representations is not
    # itself a second asset; different IDs still count as a collision.
    owners={(kind,('hakkai:'+n if kind=='items' and ':' not in n else n)) for n in names}
    all_paths[texture].update(owners);all_pixels[digest]['textures'].add(texture);all_pixels[digest]['assets'].update(owners)
   except Exception:missing.append((kind,texture))
  identical=[{'textures':sorted(v['textures']),'assets':sorted(v['assets'])} for v in decoded.values() if len(v['textures'])>1 and len(v['assets'])>1]
  result[kind]={'shared_paths':sorted(duplicates,key=lambda x:x['textures']),'identical_pixels':sorted(identical,key=lambda x:x['textures'])}
 def cross_group(owners):return len({kind for kind,_ in owners})>1 and len({name for _,name in owners})>1
 cross_paths=[{'textures':[path],'assets':sorted(f'{kind}: {name}' for kind,name in owners)} for path,owners in all_paths.items() if cross_group(owners)]
 cross_pixels=[{'textures':sorted(value['textures']),'assets':sorted(f'{kind}: {name}' for kind,name in value['assets'])} for value in all_pixels.values() if len(value['textures'])>1 and cross_group(value['assets'])]
 result['cross_category']={'shared_paths':sorted(cross_paths,key=lambda x:x['textures']),'identical_pixels':sorted(cross_pixels,key=lambda x:x['textures'])}
 return result,sorted(set(unknown)),sorted(set(missing))

def markdown(data,unknown,missing):
 lines=['# アイコン・テクスチャ重複の棚卸し（開発中）','',
  'ユーザー指定：既存分・今後追加分とも、別のものに同じアイコンやテクスチャを使い回さない。例外は侵略者や村人にバニラの見た目のまま直接銃を持たせるケース。','',
  'これは静的な検出結果であり、重複解消や見た目の品質の完成を意味しません。ブロックの向き違いも別IDとして厳しめに表示します。テクスチャ名が同じか、別ファイルでもデコード後のRGBA画像が完全一致するケースを対象とします。アニメーション・Molang・動的参照・バニラエンティティ・見た目が似た画像・ノーマル／MERなどは調査範囲外。',
  '同じブロックの複数面は重複対象に含めません。分類をまたぐ比較も別途表示します。同じIDの別表現だけなら別対象に数えず、アイテムのファイル名は hakkai 名前空間のIDとみなします。','']
 for kind,title in [('items','アイテム'),('blocks','ブロック'),('entities','エンティティ'),('attachables','装備の装着表示'),('cross_category','分類をまたぐ別ID')]:
  group=data[kind];lines += [f'## {title}',f'同一参照 {len(group["shared_paths"])}組／別ファイル同一画像 {len(group["identical_pixels"])}組','']
  for label,key in [('同一参照','shared_paths'),('別ファイル同一画像','identical_pixels')]:
   for x in group[key]:lines.append(f'- {label}：{", ".join(x["assets"])} → {", ".join(x["textures"])}')
  lines.append('')
 lines += [f'未解決参照：{len(unknown)}件／画像の欠落・読込不能：{len(missing)}件。',
  '装着表示も調査対象。装備用のバニラエンチャント光沢エフェクトは画像所有の対象外。完全一致の結果は上記の件数を参照。静的対象以外の参照や似た絵の検出は未対応。疫禍は専用の敵を使い、亡者軍はその敵とバニラのゾンビ・ハスクを併用する。バニラエンティティは本監査の対象外。',
  '歯車箱・クラッチのブロック材質に加え、動力機械の kinetic_visual は種類ごとに別素材を選ぶ。動的な選択の対応は専用の回帰テストで確認する。形状・アニメーションは共有。',
  '古い工業・液体生成器は専用アートを上書きし得る。再生成後には build_unique_kinetic_housings.py --write・build_unique_kinetic_visuals.py --write・build_fluid_machine_art.py --write・build_unique_directional_art.py --write を実行し、その後にこの棚卸しを更新する。',
  '小舟は専用エンティティ・モデル・テクスチャ、操縦符は専用アイコンに変更済み。試作アートであり、Bedrockの描画・動作は未検証。','']
 return '\n'.join(lines)

def main():
 a=argparse.ArgumentParser();a.add_argument('--json',action='store_true');a.add_argument('--require-unique-items',action='store_true');a.add_argument('--require-unique-visible',action='store_true');a.add_argument('--write-report',action='store_true');a.add_argument('--check-report',action='store_true');args=a.parse_args();data,unknown,missing=report()
 if args.write_report or args.check_report:
  path=ROOT.parents[1]/'docs/hakkai/テクスチャ重複_棚卸し.md';text=markdown(data,unknown,missing)
  if args.write_report:path.write_text(text,encoding='utf8')
  elif not path.exists() or path.read_text(encoding='utf8')!=text:raise SystemExit('Texture reuse inventory is stale')
 if args.json:print(json.dumps({'reuse':data,'unknown':unknown,'missing':missing},ensure_ascii=False,indent=2))
 else:
  for kind,v in data.items():
   print(f'{kind}: {len(v["shared_paths"])} shared-path groups, {len(v["identical_pixels"])} identical-pixel groups')
   for group in v['shared_paths']+v['identical_pixels']:print(' ', ', '.join(group['assets']), '→', ', '.join(group['textures']))
  print(f'unresolved/unsupported references: {len(unknown)}; missing/unreadable files: {len(missing)}')
 if args.require_unique_items and (data['items']['shared_paths'] or data['items']['identical_pixels'] or any(x[0]=='items' for x in unknown+missing)):
  raise SystemExit('Item icon reuse or unresolved reference detected')
 if args.require_unique_visible and (any(v['shared_paths'] or v['identical_pixels'] for v in data.values()) or unknown or missing):
  raise SystemExit('Visible texture reuse or unresolved reference detected')
if __name__=='__main__':main()
