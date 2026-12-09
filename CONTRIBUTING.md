# 開発環境

[mise](https://mise.jdx.dev/) を入れ、各自のクローンのルートで実行します。

```bash
mise install
mise run setup
mise run dev
```

## Android 実機

1. 共有の開発用 APK をインストールします。自分で作る場合は、チームの Expo プロジェクトで `mise run android:cloud` を実行します。Android SDK と USB 接続した実機がある環境では `mise run android` でも作れます。
2. Android で Metro の QR コードを読み取ります。開発環境と Android が同じ Tailscale に接続している場合は、`mise run dev:tailscale` で起動すると、Tailscale 経由で開く QR コードが出ます。Expo のトンネルを使う場合は `mise run expo:login` の後、`mise run dev --tunnel` で起動します。
3. 学校アカウントでログインし、一覧下部の「撮る」から写真に一言添えて投稿します。ハートでいいねと取り消しを試し、削除も確認します。

APK の再作成が必要なのは、ネイティブ依存関係や権限設定を変更したときです。

## Google ログイン

1. `.env.example` を `.env.local` にコピーし、`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` に Google Cloud のウェブ用 OAuth クライアント ID を設定して、Metro を再起動します。
2. 同じ Google Cloud プロジェクトの Android 用 OAuth クライアントに、パッケージ名 `jp.kobedenshi.webu.teammodoki` と APK の署名証明書の SHA-1 を登録します。OAuth がテストモードなら、検証用アカウントをテストユーザーに追加します。
3. 学校アカウントでログイン・ログアウトでき、個人アカウントが拒否されることを確認します。

## 共有TLの設定

1. チームの検証用 Supabase プロジェクトに [マイグレーション](supabase/migrations/20261209000100_school_feed.sql) を適用します。
2. Supabase Auth で Google を有効にし、同じウェブ用 OAuth クライアント ID とシークレットを設定します。シークレットは Supabase 側に保存します。このアプリで使わないサインインプロバイダーは無効にします。
3. `.env.local` に `EXPO_PUBLIC_SUPABASE_URL` と `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` を設定し、Metro を再起動します。
4. 学校アカウント2つで投稿・いいね・削除を試します。別端末で一覧を下に引いて更新し、同じ変更が見えることを確認します。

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
