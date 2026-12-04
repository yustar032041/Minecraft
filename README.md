# 8界風記（Minecraft 統合版アドオン）

最新版：**v7.2.0** → [リリースページからダウンロード](https://github.com/yustar032041/Minecraft/releases/latest)

リリースには、次の4つの .mcaddon が添付されています。**どれか1つだけ**を入れてください。

| 版 | ファイル | 入っている機能 |
|---|---|---|
| 完成版 | `Hakkai-Complete-v7.2.0.mcaddon` | 全部（八界の冒険・MOBとボス・戦闘と装備・村と工業・戦争） |
| 戦闘と装備 | `Hakkai-Combat-Gear-v7.2.0.mcaddon` | アクション戦闘、175種の装備と防具 |
| 八界の冒険 | `Hakkai-Realms-Adventure-v7.2.0.mcaddon` | 8つの異世界、追加MOB、ボス（戦闘と装備つき） |
| 工業と村 | `Hakkai-Industry-Village-v7.2.0.mcaddon` | 村の暮らし、四季の祭りと作物、工業、船 |

- 単体版は、それ1つだけで遊べます。いくつかの機能を一緒に遊びたいときは、完成版を入れてください。単体版どうしは組み合わせられません。
- 最低エンジンは 1.26.60 です。ワールドの設定で、ビヘイビアパックとリソースパックの両方を有効にしてください。
- 変更点：[docs/hakkai/release_notes/RELEASE_NOTES_v7.2.0.md](docs/hakkai/release_notes/RELEASE_NOTES_v7.2.0.md)、[addons/hakkai/CHANGELOG_ja.md](addons/hakkai/CHANGELOG_ja.md)

## リポジトリの構成

```
addons/
  hakkai/              8界風記の本体
    BehaviorPack/      ビヘイビアパック（scripts/ にスクリプト）
    ResourcePack/      リソースパック
    editions.json      配布版の定義（版番号・版ごとの機能・機能ごとのファイル）
    CHANGELOG_ja.md    変更履歴
  _template/           新しいアドオンの雛形
docs/hakkai/           設計書・調査メモ・リリースノート（release_notes/）
tests/                 自動テスト（*.test.mjs は Node、*.py は pytest）
tools/                 組み立て・公開・生成のスクリプト
art_sources/ music/    画像と音楽の素材
experimental_packs/    試作パック
```

`build/` と `downloads/` は生成物の置き場で、Git には入れません。

## 組み立てと公開

Python 3.11 以上と Node.js 22 以上を使います。

```sh
# 4つの版を build/editions/ に組み立てる（偽のワールドでガイドのメニューを開く確認つき）
python tools/build_editions.py
python tools/build_editions.py --edition town --stage-only   # 1つの版を、zip せずにフォルダだけ作る

# GitHub に公開する（タグ v<版番号> を push すると、GitHub Actions が4版を組み立てて1つのリリースに添付する）
python tools/publish_release.py --dry-run      # 手元の build/editions/ でリリース本文を確かめる
python tools/publish_release.py                # タグを push して公開する
python tools/publish_release.py --replace      # 同じ版番号のリリースを作り直す（上げ直し）
```

**不具合を直して上げ直す手順**

1. 直してテストを流す。
2. 版番号を上げる場合は、`addons/hakkai/editions.json` の `release` と、両方の `manifest.json` の version（header・modules・dependencies）を同じ番号にする。
3. `docs/hakkai/release_notes/RELEASE_NOTES_v<版番号>.md` を書く（リリース本文に入る）。
4. コミットして push し、`python tools/publish_release.py` を実行する。版番号を変えないときは `--replace` を付ける。
5. Actions の「Release」が終わると、リリースに4つの .mcaddon が付く（20分ほど）。失敗したら Actions のログを見る。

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

## 過去の履歴

v7.1 系の README（各版の説明）は [docs/hakkai/開発履歴_v7.1系.md](docs/hakkai/開発履歴_v7.1系.md) に残しています。旧リリースとタグは削除しました。
