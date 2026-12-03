# Koruva

ブラウザで動くオリジナルのボクセルサンドボックス。Three.js + Cloudflare Workers + Durable Objects(WebSocket)。
**ルームコードで最大8人が同じワールドに入り、ブロックの設置・破壊がリアルタイムに同期されます。**

## 起動

```bash
npm ci
npm run dev          # クライアントをビルドして wrangler dev (http://localhost:8787)
```

**LAN内の別PC・スマートフォンから試す場合**は、起動PCで次を実行します。

```bash
npm run dev:lan      # 0.0.0.0:8787 でプレビューサーバーを待ち受け
```

同じWi-Fi/LANに接続した端末のブラウザで `http://<起動PCのLAN IP>:8787` を開きます。OSのファイアウォールが確認を表示した場合は、プライベートネットワークからのアクセスを許可してください。まずは同じ端末の2つのタブで、片方の「ルームを作成」→ 表示されたコードをもう片方で「参加」として同期を確認できます。

クライアントだけ高速に開発したい場合: ターミナル1で `npx wrangler dev`、ターミナル2で `npm run dev:client`(Vite が /api と /ws を 8787 へプロキシ)。

## デプロイ

### A. コマンドライン
```bash
npx wrangler login
npm run deploy       # 型チェック → vite build → wrangler deploy
```
初回デプロイ時に Durable Object のマイグレーション(`new_sqlite_classes`)が自動適用されます。**無料プランでも動作します**(SQLite バックエンドの Durable Object)。

### B. GitHub の main へ統合したら本番へ自動デプロイ

公開サーバーとして運用する場合は、Cloudflare Workers の公開 URL を使います。LAN 用の `npm run dev:lan` は本番公開には使いません。

1. Cloudflare ダッシュボードで対象アカウントの `workers.dev` サブドメインを有効にします。
2. Cloudflare の Account API Token を作成します。テンプレートは **Edit Cloudflare Workers** を選び、対象アカウントだけにスコープを限定します。
3. GitHub のこのリポジトリで **Settings → Secrets and variables → Actions → New repository secret** を開き、次の2つを登録します。
   - `CLOUDFLARE_ACCOUNT_ID`: Cloudflare の Account ID
   - `CLOUDFLARE_API_TOKEN`: 上記の API Token
4. 以後、Koruva の変更が `main` に入ると、GitHub Actions が依存関係を固定してビルドし、成功した場合だけ `wrangler deploy` で本番 Worker を更新します。`workflow_dispatch` から手動実行もできます。

Worker 名は `servers` なので、公開 URL は `https://servers.<Cloudflare の workers.dev サブドメイン>.workers.dev` の形式です。実際のサブドメインは Cloudflare アカウントごとに異なります。独自ドメインを使う場合は Cloudflare 側で Custom Domain を割り当ててください。

初回デプロイでは `wrangler.jsonc` の Durable Object SQLite マイグレーションが適用されます。ルームのワールド差分・プレイヤーデータは Durable Object Storage に保存されます。API Token をソースコードや README に書き込まないでください。

**Secrets が未登録の場合:** デプロイ workflow は資格情報チェックで安全にスキップし、必要な secret 名を警告に出します。ローカル/LAN の開発動作には影響しません。

### C. Cloudflare ダッシュボード(Git 連携 / Workers Builds)
Workers & Pages → Create → Import a repository で GitHub リポジトリを選択し:

| 項目 | 値 |
|---|---|
| ルートディレクトリ | このプロジェクトのフォルダ(例 `koruva`) |
| ビルドコマンド | `npm run build` |
| デプロイコマンド | `npx wrangler deploy` |

Worker 名は `wrangler.jsonc` の `name` と一致させてください。

## 構成

```
shared/            クライアント・サーバー共通(ブロック定義・プロトコル型・入力検証)
src/worker/        Cloudflare Worker (index.ts) と Durable Object (room.ts)
src/client/        Three.js クライアント
  worldgen.ts      シードからの決定的な地形生成(純粋関数)
  world.ts         チャンク管理・編集差分
  mesher.ts        隠れ面カリング + 頂点AO のメッシュ生成(three 非依存)
  chunkview.ts     チャンクのロード/破棄/メッシュ化キュー、描画(フラスタムカリング)
  physics.ts       AABB 衝突・ボクセルレイキャスト
  sky.ts / atlas.ts / remote.ts / net.ts / save.ts / ui.ts / main.ts
test/              ロジックのテスト (npm test)
```

## 仕組み

- **ワールド = シード + 編集差分**。地形はシードから両クライアントで同じように生成され、サーバーは編集差分のみをチャンク単位(`c:<cx>,<cz>` → 16KBの配列)で Durable Object Storage に保存します。入室時に差分が全送信されます。
- **ブロック同期**: クライアントは楽観的に即反映 → サーバーが検証(座標範囲・ブロックID・岩盤保護・到達距離・レート制限)して全員へ `set` を配信。拒否されたら `reject` で巻き戻し。同時編集はサーバー到着順が勝ちます。
- **Hibernation API**: 操作がない間は Durable Object がメモリから退避し、課金が止まります。keep-alive は `ping`/`pong` の自動応答(起こさない)。
- **描画の効率化**: 16×16×64 のチャンク単位メッシュ / 隠れ面カリング / チャンク単位フラスタムカリング / 描画距離外の破棄 / 1フレームあたりの生成・メッシュ化数の上限 / 編集時は該当チャンク(境界なら隣も)のみ再メッシュ。
- **昼夜**: ルームではサーバー作成時刻基準で全員同じ時刻(1日=8分)。ソロは保存対象。
- **セーブ・ロード**: ソロはブラウザの localStorage(ポーズメニューのセーブ/ロード + 15秒ごとに自動保存)。ルームはワールド編集差分、プレイヤー位置・Vitals・集約所持数・防具、ドロップを Durable Object に保存します。ホットバーや各スロット配置など一部の表示/操作状態はブラウザ側にも保存します。

## 操作

WASD 移動 / マウス 視点 / 左 破壊 / 右 設置 / 中クリック ブロック取得 / 1–9・ホイール ホットバー / **E インベントリ** / **Enter・T チャット** / Tab プレイヤー一覧 / V 三人称(自分のスキン確認) / Space 2回 飛行(クリエイティブのみ。Space 上昇、Shift 下降)/ Shift ダッシュ / **Esc メニュー**

- 画面をクリック(または「ゲームに戻る」)でマウスがロックされ、Esc でロック解除とメニュー表示。Chrome は Esc の直後約1秒はロックを拒否するため、その間にクリックしても自動で再試行します。
- チャットは Enter で開いて Enter で送信、Esc で閉じます(日本語入力の変換確定の Enter では送信されません)。

## ゲームモード(ルーム作成時に選択)

| | クリエイティブ | サバイバル |
|---|---|---|
| 飛行 | できる | できない |
| ブロック | 無限(インベントリから選ぶ) | 壊して集める / 置くと減る |
| 破壊 | すぐ壊せる | ブロックごとの時間だけ長押し |
| 体力 | なし | ハート10個。3ブロック超の落下でダメージ、満腹度が高いと時間で回復、0で初期位置に復活 |
| 空腹 | なし | 満腹度10個。時間とダッシュで減り、0になると体力が(1まで)減っていく。食べ物は一部（りんご、パン、肉、フグなど）を実装 |

ソロは常にクリエイティブです。ルームのモードは作成時に選び、**ホストは `/gamemode` で後から切り替えられます**(下記)。

### アイテムのドロップ(サバイバル)

ブロックを掘ると、その場に小さな立方体の**ドロップ(エンティティ)**が出て、落下・回転します。近づいて**回収するとインベントリに入ります**。ドロップはサーバーが管理し(最大300個・5分で消滅)、早い者勝ちで全員に同期されます。クリエイティブでは出ません。

所持数が0になったアイテムは、ホットバーにもインベントリにも残りません。

## コマンド(サーバー管理者=ホスト専用)

チャット(Enter / T)で入力します。ホスト以外が使うと拒否され、他の人にはコマンドの文面も見えません。

| コマンド | 内容 |
|---|---|
| `/gamemode survival` | ルーム全体をサバイバルに変更(`s` など頭文字だけでも可) |
| `/gamemode creative` | ルーム全体をクリエイティブに変更(`c` など頭文字だけでも可) |

変更はサーバーに保存され、全員に即時反映されます。クリエイティブに切り替えるとドロップは消えます。

## 名前

- 使える文字は **半角英数字(a-z A-Z 0-9)と `_` のみ**、1〜16文字。空白・`,` `.` 記号・日本語は使えません(入力時に取り除かれ、サーバーでも検証されます)。
- **空のままでは参加できません**。
- 同じルームに同じ名前の人がいると入室できません(大文字小文字は区別しません)。

## チャット履歴

チャットを開くと、これまでの履歴(最大30件)が表示され、スクロールできます。履歴は**クライアント側(ブラウザの localStorage)にだけ保存**され、ルームごと(ソロは別枠)に分かれます。

## サーバー管理(ホスト専用)

ルームを作成した人だけが、Esc メニューに「サーバー管理」を持ちます(プレイヤーのキック / BAN、BAN の解除)。`/gamemode` コマンドもホストだけが使えます。

- ルーム作成時にサーバーが秘密のホストトークンを発行し、作成者のブラウザ(localStorage)にだけ保存します。入室時にそれを提示した接続だけがホストです。権限はサーバー側で検証されます。
- BAN は「端末ID(localStorage)」と「IPアドレス」の両方で判定し、Durable Object に保存されます(再起動後も有効)。ホスト本人は締め出されません。
- ブラウザのサイトデータを消すとホスト権限は失われます(その端末ではホストに戻れません)。

## 既知の制限・今後

- PCのキーボード/マウスに加えてタッチ操作に対応しています。モバイルには移動スティック、視点操作、ジャンプ、ダッシュ、採掘/攻撃、使用/設置、インベントリ、チャット、一時停止ボタンがあります。実機でのOS/ブラウザ別QAと操作感の調整は未完了です。
- ルーム入室時に編集差分を全件送信します。大規模ワールドではチャンク単位の遅延配信が必要です。
- 編集は1操作ごとに 16KB のチャンク配列を書き込みます。負荷が増えたらアラームでまとめ書きしてください。
- 古いルームの自動削除とルーム作成のレート制限は未実装です。洞窟密度・大洞窟・水/溶岩帯水層・一部の洞窟バイオームはworldgen v4で部分実装していますが、全バイオーム・構造物・Java版と同一の地形生成ではありません。
- 体力・満腹度・効果・食事進行はルームサーバーが管理し、クライアントから送られた体力/満腹度値は受理しません。移動・環境判定はゲームのクライアント側物理にも依存するため、改造クライアントへの完全な対策ではありません。
- ドロップは Durable Object Storage に保存・復元されます。ただしCloudflare実環境での長時間運用や障害復旧試験は未完了です。
- `/gamemode` はルーム全体のモードを変えます(プレイヤーごとの切り替えは未対応)。サーバーは集約所持数・防具などを保存/検証しますが、Java版と同じ全スロットの取引・カーソル操作までサーバー権威化できておらず、改造クライアントへの完全な対策ではありません。
- 同じIPを共有する人(同じ家・学校など)はBANに巻き込まれる可能性があります。
- タイトル画面でMinecraftスキンPNG（64×64、または旧形式64×32）をアップロードできます。旧形式は64×64に正規化し、左右の腕・脚を補完します。画像はブラウザに保存され、ルームでは他のプレイヤーにも共有されます。第一レイヤー（ベース）は常に不透明として扱い、完全透明ピクセルは黒、半透明ピクセルはRGBを保って不透明化します。第二レイヤー（オーバーレイ）は完全透明・半透明のアルファを保持します。底面UVはJava版と同じく180度反転します。
- プレイヤーのスキンは頭32×16、胴24×16、各腕・脚16×16の標準Minecraft UV配置で表示します。Three.jsのMeshBasicMaterial（Unlit相当）とNearestFilter（Point相当）、ミップマップなしでドットを維持します。
- UI/HUDや一部モデルはコード生成です。Minecraft 26.3由来のテクスチャ/参照データも提供された `client.zip` から取り込んでおり、再配布ライセンスの確認は未完了です。


## Minecraft風サバイバル機能 (追加)

- ルームのVitals、効果時間、食事タイマーはDurable Objectのサーバー処理を正とし、ログイン/再接続時に保存値を正規化して復元します。hidden effect stackと食事中の残りtickも保存対象です。
- Adventureはサーバー側で通常ブロックの破壊・設置を拒否します。許可リストは `shared/vitals.ts` の `ADVENTURE_BREAK_ALLOWLIST` / `ADVENTURE_PLACE_ALLOWLIST` で拡張でき、破壊対象はサーバーが保存編集または決定的地形生成から取得します。
- `/effect give <name|@a|@s> <effectId> <seconds> <0..255>` と `/effect clear <name|@a|@s> [effectId]` はホスト専用。チャット入力でTabを押すと操作・対象・登録済み効果を補完します。強さは0がレベルIです。
- HUDは体力、追加体力、空腹度、状態効果を表示します。効果の10秒未満点滅は残り時間に応じて速くなり、登録色の3Dパーティクルを描画します。
- Mobの登録・保存/同期、共通AI、攻撃/飛び道具、自然スポーン、限定ドロップ/経験値は実装済みですが、全Mob固有AI・全Loot Table・村人の職業/取引・襲撃は未完成です。釣りとFrost Walkerの限定処理もあります。酸素/水中呼吸の空気ゲージや、すべての効果に対応するゲームプレイは未実装です。コンジットパワーは既存の水中呼吸/暗視フック、slow_falling・levitationはプレイヤー垂直移動に反映します。
- Durable Object alarmは厳密な20Hzクロックではありません。実時間20tick/秒の保証、ブラウザ上の受入25項目すべて、Cloudflare統合試験、完全なMob/戦闘・防具・毒など環境判定は未検証/未接続です。


## 追加コマンド・ブロック

- ホスト: `/give <player|@a|@s> <blockId|foodId> <1..64>`（例: `/give @s oak_stairs 32`）
- ホスト: `/summon <mobId> [x y z]（spawn-egg由来の登録ID。例: allay, minecraft:zombie）`
- ホスト: `/kill <mobId|@e>`
- 木材、ハーフブロック、砂岩、鉱石、7材質の4方向階段を追加。Mobは保存・同期され、共通AI/攻撃/自然スポーンが動作します。
- Mob描画はJava 26.3の対応88種類すべてに実在する個別テクスチャを割り当て、PNGごとの実際のアトラス解像度に合わせてUVを補正します。未登録テクスチャを架空の汎用パスへ黙ってフォールバックさせず、明示的にエラーにします。Ghast、Magma Cube、Silverfish、Endermiteには専用の形状/UVリグを追加し、既存の羊・狼・猫・クモ・ゴーレムなどの専用リグも維持しています。
- ただし、88種類すべての形状・バリアント・装備レイヤー・アニメーションがJava版と完全一致するわけではありません。ラクダ、馬、魚、鳥などの一部は、まだ共通リグ/簡易形状を使用しています。


## Minecraft 26.3 resource expansion
The project includes an asset bundle derived from the provided `client.zip` and a versioned inventory at `src/client/public/assets/minecraft/koruva-resource-manifest.json`. Block rendering uses representative client textures; it does not reproduce every Java block model/state or item/mob behavior. Review asset redistribution rights before publishing this archive.


## Minecraft Java 26.3 world expansion

The 26.3 data import and scope/compatibility notes are documented in [`KORUVA_26.3_EXPANSION_NOTES.md`](./KORUVA_26.3_EXPANSION_NOTES.md).  updated

## Minecraft 26.3 mining / crafting preview

The 26.3 mining reference data is generated from the supplied client ZIP's block hardness and block tag data. The preview checks the correct tool class and tier, mining speed, underwater/airborne penalties, and the stick/tool crafting alternatives. Use the survival room mode to exercise block breaking and resource drops.

### 手動プレイ確認

1. サバイバルのルームを作り、別タブまたはLAN内の端末で参加する
2. 木材から棒を作り、複数種類の木材で木製ツールを作れることを確認する
3. 木製・石・銅・鉄・金・ダイヤのツルハシで石や各鉱石を掘り、採掘時間とドロップ条件を比較する
4. 水中・空中で採掘時間が変わること、離れた位置のブロック音が左右・距離で変わることを確認する
5. 同じルームの複数プレイヤー間で採掘・ドロップ・移動が同期することを確認する


- Recipe numeric IDs from the original 26.3 export are remapped to the current runtime item-ID range at load time; stick and wooden-tool recipes should be tested using the current inventory IDs.

- The survival room drop smoke test now supplies a valid wooden pickaxe, matching the Java 26.3 correct-tool requirement for cobblestone.

- The second survival break in the late-join/drop-sync test also supplies the same valid wooden pickaxe.

- The host `/gamemode` drop lifecycle smoke test now provides the correct pickaxe when the room is in survival mode.
