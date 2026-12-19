# 天蓋戦争 資料の索引

八界風記とは別の新しいアドオンです。本体は `addons/tengai/` にあります。

- [天蓋戦争_設計書](天蓋戦争_設計書.md)：物語・終わりなき周期・勢力・災害級の敵・規模・ネザーとエンド・ウィザーとエンダードラゴン・八界風記との同時導入・世界変動のしくみ・試作の順番
- [RELEASE_NOTES](RELEASE_NOTES.md)：いまのリリースの説明（GitHub のリリースにもこの文が載ります）
- [試作M1_確かめ方](試作M1_確かめ方.md)：最初の試作（空の裏界）の確かめ方。v1.5.1 で空の常設の裏界と、その設定はなくなりました

## 組み立てと試験

```
python tools/tengai_gen.py      # MOB・ブロック・アイテム・見た目を作り直す（生成物は直接いじらない。Pillow と numpy、バニラの資料を取るための gh が必要）
                                 # 図鑑の体は tools/tengai_bestiary_gen.py、種族・形態ごとの専用の絵は tengai_designs.py（意匠）・
                                 # tengai_painter.py（描き方）・tengai_geometry.py（モデルの面の配置）、アイテムの絵は tengai_art/ から
python tools/build_mcaddon.py --pack-root addons/tengai --output build/tengai.mcaddon
node --no-warnings --experimental-loader ./tests/minecraft_stub_loader.mjs --experimental-default-type=module --test tests/tengai_*.test.mjs
```

`addons/tengai/` を変えて push すると、GitHub Actions（`.github/workflows/tengai_prototype.yml`）が試験と組み立てを行い、
天蓋戦争だけのリリース（タグ `tengai-vX.Y.Z`。v1.0.0 から正式版で、「最新」の印は八界風記に残す）を作り直します。八界風記のリリース（`vX.Y.Z`）には触りません。
版の番号は `addons/tengai/BehaviorPack/manifest.json` の `header.version` です。

## スクリプトの構成（`addons/tengai/BehaviorPack/scripts/`）

| ファイル | 中身 |
|---|---|
| `main.js` | 入口。天蓋の書・印・裏の記録・結界の縄張り図のアイテム、確認用の scriptevent |
| `common.js` | 共通の小さな道具（地表の高さ・出現・勢力の判定・重さの自動調整） |
| `nether.js` | ネザーゲート侵攻・凍獄・地上のネザー化とエンド化（v2.2.7 でピグリンの傭兵は削除） |
| `story.js` | 物語の始まり・章の進み方・結末と次の周期・裏の記録 |
| `world_change.js` | 地域ごとの勢力（保存・綱引きの計算・にじみ・霧・地名） |
| `destruction.js` | 地形破壊の仕事の列（少しずつ実行・守りの設定・八界風記の構造物よけ） |
| `island.js` | 落ちてくる裏界の島と隕石 |
| `spawner.js` | 反転軍と天喰いの眷属の出現、倒した数の反映、村人の裏返り |
| `creature_ai.js` | v1.0.0 異形（専用 MOB 118 体）と既存 8 体の戦い方：予兆の印・狙いの固定・盾と弾き・体幹と崩れ・激昂・性質・呼び寄せ。出し方（`spawnCreature`・`spawnCreatureForKind`） |
| `invasion.js` | v1.0.0 大侵攻（第一章から決まった間隔の夜に何波も押し寄せ、最後に将） |
| `monsters.js` | 図鑑の敵（300種）を体に入れて動かす：強さの段・皮・色・技・形態変化・盗み・落とし物・八界風記への将と災厄の知らせ |
| `kusabi.js` | 楔の遺跡・夜の攻防・楔打ち・天柱 |
| `giants.js` | 天喰い（5体の巨獣）の目覚め・動き・災害 |
| `pillar_gods.js` | ウィザーの首と刃、番竜 |
| `castle.js` | エンドの逆さ城と裏天王 |
| `sigils.js` | 印（スキル）の効果 |
| `arms.js` | 天蓋の武具 18 挺と防具：特性（近接で当てたとき）と技（使ったとき・体の動きつき）、天蓋将の大鎧のそろいの効果。v2.2.7 から遮壁の盾の構え（`shield_guard.js`: スニークで正面を無効化・斧で崩れる・すり減り） |
| `menu.js` | 天蓋の書の画面 |
| `mirror.js` | 前の版で作った空の裏界の残りを消す（`tengai:clear`）。常設の空はなくなった（v1.5.1） |
| `store.js` / `chronicle.js` | ワールドへの保存 / 年代記（出来事を聞く `onChronicle`） |
| `wards.js` / `territory.js` | 結界の輪と知らせ / 結界の縄張り図（角 2 つで長方形の縄張りを作る・名前をつける・一覧） |
| `ranks.js` / `core/merit.js` | 戦功と位（倒した戦功・位のご褒美・白旗・周期の癖の告知）/ 位・癖・銘品と八界との相互利用の計算 |
| `hakkai_link.js` | 八界風記が入っているかの判定、重い仕事の合図 |
| `core/*.js` | ゲームの API を使わない計算（試験しやすいように分けてある） |
| `core/bestiary*.js` | 図鑑：体44種・皮8種（色の系統）・位4つ・変異25種・技56種と、種族の表（反転軍 `bestiary_han.js`、眷属 `bestiary_kui.js`、ネザー・エンド・底界 `bestiary_deep.js`、将と災厄 `bestiary_boss.js`） |
| `core/creatures.js` / `core/creature_skills.js` | 異形の表（体の型 16・群れ 9・素材 9・既存 8 体の技 `LEGACY`）と、技 76 種・性質 18 種・当たり判定・予兆の印・盾・体幹の決まりごと。形・絵・動きは `tools/tengai_creature_art.py` が作る |
| `core/guards.js` / `core/invasion_core.js` | 広い守り（結界石・大結界の柱・天守の要石・楔・聖域・縄張り。どれも高さ無制限でいつでも効く）/ 大侵攻の間隔と大きさ |
| `core/arms.js` | 武具の表（攻撃・待ち時間・特性・技・作り方）と傷の計算 |
| `core/balance.js` / `core/gear_table.js` | 装備から強さの段を決める計算 / 八界風記の装備の攻撃・防具の表（生成） |

## 試験

| ファイル | 中身 |
|---|---|
| `tests/tengai_core.test.mjs` | 設定・物語・空の裏界の計算 |
| `tests/tengai_world_core.test.mjs` | 地域・物語の状態・地形破壊・建物・島・印・文章の計算、置くブロック名の確認 |
| `tests/tengai_mirror_runtime.test.mjs` | 模擬ワールドで空の裏界を作る流れ |
| `tests/tengai_war_runtime.test.mjs` | 模擬ワールドで、物語の始まりから結末・次の周期までの通し |
| `tests/tengai_monsters_runtime.test.mjs` | 模擬ワールドで図鑑の敵300種を出し、技・形態変化・倒れたとき・盗み・八界風記への知らせを確かめる |
| `tests/tengai_arms_runtime.test.mjs` | 模擬ワールドで武具 18 挺の特性と技、将・災厄の一撃の上限 |
| `tests/tengai_creatures.test.mjs` | 異形の表・技の当たり判定・盾と体幹・生成物・広い守り・大侵攻の数 |
| `tests/tengai_creatures_runtime.test.mjs` | 模擬ワールドで異形 118 体を出して戦わせ、崩し・激昂・倒れたとき・大侵攻を確かめる |
| `tests/tengai_looks.test.mjs` | 種族・形態ごとの専用テクスチャ（378枚）と、体の定義・描き方の表がそろっているか |
| `tests/hakkai_tengai_link.test.mjs` | 八界風記側の受け口（`tengai_link.js`）：将・災厄を体幹と被ダメージの床でボスとして扱う |
| `tests/tengai_guard.test.mjs` | 守りの計算：結界石の重ね・柱と要石のそらし・縄張り・位・癖・寝返り |
