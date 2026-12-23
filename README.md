# 屍祓（しかばねばらい）

夜の参道を、山門まで進む。カメラに映した自分の手で屍を祓う、ブラウザのゲーム。

**遊ぶ → https://touya-yoshida.github.io/zombie_shooting/**

カメラがなくても、マウスか指で遊べる。スマホは横持ちがおすすめ。

## 進み方

- 陣は八つ。その陣の屍をすべて祓うと、自分の目線のまま次の陣へ走る。
- 参道、墓地、朱の橋、千本鳥居、石段を越え、山門で主を祓うと夜が明ける。
- 走る間に漂う人魂を祓うと、命と奥義のゲージが少し戻る。
- 倒れても、得点を半分にしてその陣から続けられる。
- 自分の手は技を出す時だけ映る。設定で「いつも」「出さない」も選べる。

## 五人の祓い手

左右の手に別々の人物を選べる。

| 人物 | 手の動き | マウス・指 | 奥義 |
|---|---|---|---|
| 炎の大佐 | 親指と中指をはじく。溜めるほど大きく燃える | 長押しで溜め、離して放つ | 火柱の列 |
| 桃色錬金術師 | 手のひらを開く。握ると力が戻る | 長押しで放ち、離すと溜まる | 黒棺 |
| 幽波紋使い | 拳を突き出す。続けるほど拳が増える | クリック、長押しで連打 | ザ・ワールド |
| 剣士キリト | 手を振り抜く。横は広く、縦は鎧を割る | 動かしながらクリック、指ならなぞる | 十六連 |
| 式神使い | 両手で印を結ぶ(玉犬・鵺・蝦蟇) | 1・2・3 か画面の印 | 魔虚羅 |

- 頭を狙うと大きく効く。大将は胸の核が弱点。飛んでくるものは、手を速く振ると払い落とせる。
- 奥義は、型を保つか、声で唱えるか、ゲージを押すと始まる。
- はじめは「稽古場」で一つずつ試せる。「明けない夜」は終わりのない腕試し。

## 映像と音声の扱い

- カメラの映像は端末の中だけで処理し、保存も送信もしない。
- 手の認識に使う MediaPipe は利用統計を開発元へ送る機能を持つが、`src/input/offline.js` と CSP で止めている。ゲーム自身が通信するのは同じサイトだけ。
- 声で唱える機能だけは、ブラウザーの音声認識を使う。ブラウザーによっては音声が提供元へ送られる。マイクを許可しなければ使われず、手の型だけで唱えられる。
- 記録と設定は、そのブラウザーの中にだけ残る。

## 作る

```sh
npm install
npm run dev      # http://localhost:5273/
npm run build    # dist/ へ
npm run preview  # 公開版と同じ置き場所で確かめる
```

`main` に入ると GitHub Actions が GitHub Pages へ公開する。

確認用の指定: `?mouse`（カメラなし）、`?q=0`〜`2`（画質）、`?skip`（稽古場を飛ばす）、`?nomic`、`?dbg`（`window.__g` で中を見る）。

| 場所 | 役割 |
|---|---|
| `src/input` | 手の認識(別スレッド)、手つきの判定、マウスと指、通信の蓋 |
| `src/game` | 道のり(`Course.js`)、陣と進行(`Director.js`)、敵、式神、奥義、稽古場 |
| `src/render` | 場面、光の後処理、粒と技の演出、手の表示 |
| `src/ui` `src/audio` | 画面と、すべてその場で合成する音 |
| `tools/models` | 人物・敵・式神・参道を式から作る(下記) |
| `tools/tracking-test.mjs` | 手つきの判定を、正解のある合成データで測る |
| `tools/fonts.py` | 使う文字だけの書体を作る。画面の文を変えたら走らせる |

### モデル

すべて `tools/models` の Python が、数式の形(符号付き距離場)から作る。外部の素材は使っていない。

```sh
python3 -m venv .venv && .venv/bin/pip install -r tools/models/requirements.txt
sh tools/models/bake_all.sh "$PWD/.venv/bin/python" /tmp/raw
node tools/models/pack.mjs /tmp/raw public/models/v2
```

手の形(握る、指す、指を鳴らすなど)は、関節の動く範囲の中で指どうしの当たり方を計算して決める。

```sh
.venv/bin/python tools/models/hand_poses.py > src/render/handShapes.js
```

### 手つきの判定を測る

```sh
node tools/tracking-test.mjs
```

作り直す前の判定と比べる時は、先に `git worktree add /tmp/old 7d895e0` で取り出し、`/tmp/old/src/input/PoseClassifier.js` を引数に渡す。

## 使っているもの

three.js (MIT)、MediaPipe Tasks Vision と Hand Landmarker (Apache-2.0)、佑字 朴・Zen 角ゴシック アンチック (SIL OFL 1.1、全文は `src/fonts`)、IBM Plex Mono (SIL OFL 1.1)。
