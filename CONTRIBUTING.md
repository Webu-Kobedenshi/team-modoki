# 開発環境

[mise](https://mise.jdx.dev/) を入れ、各自のクローンのルートで実行します。

```bash
mise install
mise run setup
```

## 接続設定

`.env.example` を `.env.local` にコピーし、チームから受け取った開発環境の接続情報を設定します。必要な値は Google のウェブ用クライアント ID、Supabase の Project URL と Publishable key です。

## 共有の検証環境を準備する

共有環境の管理担当者が、テスターへ APK を配布する前に実施します。

1. 検証用 Supabase プロジェクトの SQL Editor で、[マイグレーション](supabase/migrations/) を `001` → `002` → `003` → `004` → `005` → `006` の順に、ファイルごとに実行します。`001` まで適用済みの環境では `002` から始めます。以降も適用済みのファイルは飛ばし、失敗したら次のファイルに進む前にエラーを解消します。
2. Google Cloud でウェブ用 OAuth クライアントを用意します。Supabase Auth の Google プロバイダーを有効にし、同じウェブ用クライアント ID とシークレットを設定します。シークレットは Supabase 側に保存します。OAuth をテスト公開にしている場合は、対象の学校アカウントをテストユーザーに追加します。[Supabase の Google ログイン設定](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. 配布する APK を再ビルドします。チームの Expo プロジェクトでは `mise run android:cloud` を使います。Android SDK と USB 接続した実機がある環境では `mise run android` でローカルビルドとインストールができます。現在のコードでは `expo-secure-store` と `expo-image-manipulator` を含む開発用 APK が必要です。
4. Google Cloud の同じプロジェクトに Android 用 OAuth クライアントを作成し、パッケージ名 `jp.kobedenshi.webu.teammodoki` と実際に使う APK の署名証明書の SHA-1 を登録します。署名が異なるローカルビルドと配布用 APK を両方使う場合は、署名ごとに登録します。APK の指紋は Android SDK Build Tools の `apksigner verify --print-certs <APKのパス>` で確認できます。[Android アプリのクライアント認証](https://developers.google.com/android/guides/client-auth)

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
