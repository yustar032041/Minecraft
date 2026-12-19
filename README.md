# 8界風記（Minecraft 統合版アドオン）

最新版：**v2.3.6（完成版）** → [リリースページからダウンロード](https://github.com/yustar032041/Minecraft/releases/latest)

リリースには、完成版の .mcaddon が添付されています。八界風記は1つだけを入れてください。

| 版 | ファイル | 入っている機能 |
|---|---|---|
| 完成版 | `Hakkai-Complete-v2.3.6.mcaddon` | 全部（八界の冒険・MOBとボス・戦闘と装備・村と工業・戦争） |

- 一緒に遊ぶ場合は、別リリースの天蓋戦争を追加で有効にしてください。天蓋戦争のファイルはこの更新では変更していません。
- 完成版はロード負荷を下げるため、軽量 256px 相当のテクスチャを使います。高画質／軽量の解像度スライダーはありません。一部の UI 画像などは対象外です。
- 最低エンジンは 1.26.60 です。ワールドの設定で、ビヘイビアパックとリソースパックの両方を有効にしてください。
- 変更点：[docs/hakkai/release_notes/RELEASE_NOTES_v2.3.6.md](docs/hakkai/release_notes/RELEASE_NOTES_v2.3.6.md)、[addons/hakkai/CHANGELOG_ja.md](addons/hakkai/CHANGELOG_ja.md)

## リポジトリの構成

```
addons/
  hakkai/              8界風記の本体
    BehaviorPack/      ビヘイビアパック（scripts/ にスクリプト）
    ResourcePack/      リソースパック
    editions.json      配布版の定義（版番号・版ごとの機能・機能ごとのファイル）
    CHANGELOG_ja.md    変更履歴
  tengai/              別のアドオン「天蓋戦争」（八界風記と一緒に遊べる。tengai-v* のリリース）
  _template/           新しいアドオンの雛形
docs/hakkai/           設計書・調査メモ・リリースノート（release_notes/）
docs/tengai/           次回作「天蓋戦争」の設計書と、試作の確かめ方
tests/                 自動テスト（*.test.mjs は Node、*.py は pytest）
tools/                 組み立て・公開・生成のスクリプト
art_sources/ music/    画像と音楽の素材
experimental_packs/    試作パック
```

`build/` と `downloads/` は生成物の置き場で、Git には入れません。

## 組み立てと公開

Python 3.11 以上と Node.js 22 以上を使います。

```sh
# 完成版を build/editions/ に組み立てる（偽のワールドでガイドのメニューを開く確認つき）
python tools/build_editions.py
python tools/build_editions.py --edition full --stage-only   # zip せずに展開フォルダだけ作る

# GitHub に公開する（タグ v<版番号> を push すると、GitHub Actions が完成版を組み立てて添付する）
python tools/publish_release.py --dry-run      # 手元の build/editions/ でリリース本文を確かめる
python tools/publish_release.py                # タグを push して公開する
python tools/publish_release.py --replace      # 同じ版番号のリリースを作り直す（上げ直し）
```

**不具合を直して上げ直す手順**

1. 直してテストを流す。
2. 版番号を上げる場合は、`addons/hakkai/editions.json` の `release` と、両方の `manifest.json` の version（header・modules・dependencies）を同じ番号にする。
3. `docs/hakkai/release_notes/RELEASE_NOTES_v<版番号>.md` を書く（リリース本文に入る）。
4. コミットして push し、`python tools/publish_release.py` を実行する。版番号を変えないときは `--replace` を付ける。
5. Actions の「Release」が終わると、完成版の .mcaddon がリリースに付く。失敗したら Actions のログを見る。

**画像の軽量化（組み立て時だけ）**

Python 3.11 と `pip install -r tools/requirements.txt`（Pillow・numpy）が必要です。`addons/hakkai/ResourcePack` の画像はそのまま残し、組み立てた配布ファイルにだけ次の処理をします。

- `tools/optimize_textures.py`：見た目を変えない軽量化です。一色の MER と平らな法線マップは、テクスチャセットの値指定に置き換えます。MOBと防具の画像は、UVが使う範囲に切り詰めます。
- `tools/texture_tiers.py`：軽量 256px 解像度のテクスチャを生成し、完成版ではそれを既定画像として同梱します。元画像はソースに残ります。
- 結果は `build/.texture_cache` に貯めます。2回目以降の組み立ては速くなります。
- 新しいMOBの画像を描くときは、モデルが使う範囲だけを描いてください。それ以外の余白は、組み立てのときに自動で削られます。

**単体版の仕組み**

- `editions.json` の `groups` に、機能ごとのファイルを書きます。
- `build_editions.py` は、無効な機能のファイルを外します。外した物を参照するレシピや地形、使われなくなった画像も、参照をたどって外します。
- スクリプト側は `scripts/edition.js` の `hasFeature('town')` などで分岐します。新しい機能を足したら、次の2つを合わせて更新してください。
  - `groups`
  - メニューの `hasFeature`
- 組み立ての最後に、外した物への参照が残っていないかを検査します。さらに、偽のワールドでガイド本のメニューを3階層まで開きます。エラーが出たり、押しても何も起きないボタンがあったりすると失敗します。

## テスト

```sh
node --no-warnings --experimental-loader ./tests/minecraft_stub_loader.mjs --experimental-default-type=module --test tests/<名前>.test.mjs
python -m pytest -q tests/<名前>.py
python tests/pack_integrity.py      # JSON・識別子・参照・画像の静的検査
```

main.js の一部を vm で動かすテストは、`tests/edition_ctx.mjs` の `withEditionDefaults(ctx)` で完成版と同じ機能フラグを与えます。

## 新しいアドオンを作る

```sh
python tools/new_addon.py myaddon "わたしのアドオン"     # addons/myaddon/ に雛形を作る（UUID は新しく発行）
python tools/build_mcaddon.py --pack-root addons/myaddon --output build/myaddon.mcaddon
```

識別子の名前空間（`hakkai:` など）は、アドオンごとに別のものにしてください。

レシピは、どのアドオンも**最初からレシピ本に見える**ようにします（`"unlock": {"context": "AlwaysUnlocked"}`。`context` は配列ではなくオブジェクトで書く（配列 `[{"context": ...}]` だとレシピ本に出ない）。材料を拾うまで隠さない）。
`python tools/sync_crafting_unlocks.py --apply` で全アドオンのレシピをそろえられ、`build_mcaddon.py` は組み立ての前にこれを確かめます。

## 過去の履歴

v7.1 系の README（各版の説明）は [docs/hakkai/開発履歴_v7.1系.md](docs/hakkai/開発履歴_v7.1系.md) に残しています。旧リリースとタグは削除しました。
