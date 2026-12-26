# 開発環境

[mise](https://mise.jdx.dev/) を入れ、各自のクローンのルートで実行します。

```bash
mise install
mise run setup
```

## 接続設定

`.env.example` を `.env.local` にコピーし、チームから受け取った開発環境の接続情報を設定します。必要な値は Google のウェブ用クライアント ID、Supabase の Project URL と Publishable key です。

## Android 実機

1. チームが共有する最新の開発用 APK をインストールします。
2. `mise run dev` を実行し、Android で QR コードを読み取ります。接続設定を変更した場合は Metro を再起動します。同じ Tailscale を使う場合は、接続したうえで macOS・Linux・Windows 共通の `mise run dev:tailscale` を実行します。Expo のトンネルを使う場合は `mise run expo:login` の後に `mise run dev --tunnel` を実行します。
3. 学校アカウントでログインし、写真を撮って投稿します。別の学校アカウントで一覧を下に引いて更新し、投稿・いいね・削除が反映されることを確認します。個人アカウントが拒否されることも確認します。

ネイティブ依存関係や権限設定を変更したときは APK を作り直します。

型チェックは `mise run check` です。

## コミット

コミットメッセージは `prefix: 日本語の変更内容` の形式にします。例は `feat: 投稿プレビューを追加する` です。

| prefix | 変更内容 |
| --- | --- |
| `feat` | 機能の追加・変更 |
| `fix` | 不具合の修正 |
| `docs` | ドキュメントの変更 |
| `refactor` | 動作を変えないコード整理 |
| `test` | テストの追加・変更 |
| `style` | コードの整形 |
| `chore` | 依存関係や開発設定の変更 |
