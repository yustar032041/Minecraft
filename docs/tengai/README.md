# 天蓋戦争 資料の索引

八界風記とは別の新しいアドオンです。本体は `addons/tengai/` にあり、いまは試作の段階（M1：空の裏界）です。

- [天蓋戦争_設計書](天蓋戦争_設計書.md)：物語・終わりなき周期・勢力・災害級の敵・規模・ネザーとエンド・ウィザーとエンダードラゴン・八界風記との同時導入・世界変動のしくみ・試作の順番
- [試作M1_確かめ方](試作M1_確かめ方.md)：ゲームの中で確かめてほしいことと、その手順

## 組み立てと試験

```
python tools/build_mcaddon.py --pack-root addons/tengai --output build/tengai.mcaddon
node --no-warnings --experimental-loader ./tests/minecraft_stub_loader.mjs --experimental-default-type=module --test tests/tengai_core.test.mjs tests/tengai_mirror_runtime.test.mjs
```

`addons/tengai/` を変えて push すると、GitHub Actions（`.github/workflows/tengai_prototype.yml`）が試験と組み立てを行い、今あるリリースに `Tengai-Prototype.mcaddon` として載せ替えます。

## スクリプトの構成（`addons/tengai/BehaviorPack/scripts/`）

| ファイル | 中身 |
|---|---|
| `main.js` | 入口。天蓋の書、確認用の scriptevent |
| `story.js` | 3日目の物語の始まり、裏界の霧 |
| `mirror.js` | 空の裏界づくり（runJob で少しずつ） |
| `menu.js` | 天蓋の書の画面（状況・設定・試作用の操作） |
| `store.js` | ワールドへの保存 |
| `hakkai_link.js` | 八界風記が入っているかの判定、重い仕事の合図 |
| `core/*.js` | ゲームの API を使わない計算（試験しやすいように分けてある） |
