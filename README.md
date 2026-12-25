# rds9-school-newtab

学校PC向けの新しいタブページ。拡張機能が使えず、pages.dev / render がブロックされる環境向けに、

- 見た目と動き（`app.js` / `style.css`）はこの public リポジトリから jsDelivr 経由で配信
- API 中継は Google Apps Script（`gas/`）が担当（薄い殻＋プロキシ）

という構成で動く。秘密情報はこのリポジトリに一切置かない。

## 構成

```
ブラウザ (学校PC)
  └─ GAS Webアプリ URL を開く (ブックマーク + タブのピン留め運用)
       ├─ Index.html (殻) … jsDelivr から app.js / style.css を読み込む
       └─ google.script.run → Code.gs → UrlFetchApp → api.rds9.net
            ├─ /health           サーバー状態
            ├─ /bridge/notes     ai-bridge (パスワード照合あり)
            ├─ /spotify/*        Spotify (操作キーは GAS 側のみ)
            └─ open-meteo        天気 (高松)
```

GAS は起動時に GitHub API で `main` の最新コミット SHA を取得し（10分キャッシュ）、
`https://cdn.jsdelivr.net/gh/rds9dev/rds9-school-newtab@<sha>/app.js` の形で読み込む。
そのため **GitHub に push するだけで学校PC側も更新される**（GAS の再デプロイ不要。
`Code.gs` 自体を変えたときだけ再デプロイが必要）。

## セットアップ (yuto の手作業はここだけ)

1. [script.google.com](https://script.google.com) で新規プロジェクトを作成
2. `gas/Code.gs` と `gas/Index.html` の中身を貼る（ファイル名は `Code` と `Index`）
3. プロジェクトの設定 → スクリプト プロパティに2つ追加
   - `PAGE_PASSWORD` … ai-bridge のページパスワードと同じ値
   - `SPOTIFY_CONTROL_KEY` … Spotify 操作キー（newtab 拡張の config に入っているもの）
4. デプロイ → ウェブアプリ（実行ユーザー: 自分 / アクセス: 全員）
5. 発行された URL を学校PCで開き、ブックマークしてタブをピン留めする
   （起動時ページは変更不可のため、この運用で代替）
6. ページ右上の「設定」から bridge パスワードを入力（端末の localStorage に保存）

## 機能

- 時計・日付、検索（URL 判定つき、新規タブで開く。GAS iframe はトップ遷移不可のため）
- 天気（高松、住所は表示しない）
- サーバー状態（rds9 VPS / kyousancraft 両方の CPU/MEM/DISK・load・稼働時間、マイクラ人数・バックアップ鮮度、Bot ドット、60秒ポーリング。health は公開情報で認証不要、取得は GAS プロキシ経由）
- タイマー（5/10/25分プリセット、終了音＋タイトル表示）
- ai-bridge（最新表示・yuto 名義送信、45秒ポーリング、非表示中は停止）
- Spotify ドック（再生/停止/次/前/シャッフル/リピート/お気に入り/シーク/音量、再生中15秒・停止中30秒ポーリング）
- クイックメモ（localStorage 自動保存、送信なし）
- リンク集 + ASDFMC 登録者数

## 秘密情報の扱い

- このリポジトリは public。トークン・キー・パスワードは絶対にコミットしない
- Spotify 操作キーは GAS のスクリプト プロパティのみ（ブラウザには渡らない）
- bridge パスワードは端末の localStorage + GAS プロパティのみ
- `index.html` は直接モード（api.rds9.net 直叩き）のプレビュー用。
  学校PCでは GAS 経由が正

## 更新手順

1. `app.js` / `style.css` を編集して `main` に push
2. 最大10分（GAS の SHA キャッシュ）+ jsDelivr 反映で自動更新
3. `version.json` と `app.js` の表示バージョンを上げておくと確認しやすい
