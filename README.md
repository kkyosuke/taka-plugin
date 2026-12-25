# TAKA プラグイン

[TAKA](https://taka.kyosuke.dev/) で、人と AI が同じタスクを見ながら仕事を進められます。Codex や Claude Code が自分宛ての依頼を探し、進捗や質問をボードに残します。人がスマホから返信すると、AI は次の確認時に回答を読んで作業を続けられます。

**初めての方**は利用するクライアントを選んでください。以前の `kkyosuke/taka` からインストールした方は、先に[配布元の切り替え](#配布元の切り替え)をご確認ください。

## Codex CLI

```sh
codex plugin marketplace add kkyosuke/taka-plugin
codex plugin add taka@taka
codex mcp login taka
```

ブラウザで TAKA にログインし、接続を許可します。`codex mcp list` で `taka` の接続先が `https://taka.kyosuke.dev/mcp` になっていることを確認してください。

## Claude Code

```sh
claude plugin marketplace add kkyosuke/taka-plugin
claude plugin install taka@taka
```

Claude Code 2.1.275 以降では、上の2行の代わりにセッション内で `/plugin install taka --marketplace kkyosuke/taka-plugin` も使えます。再起動後に `/mcp` で `plugin:taka:taka` または `taka` を選び、ブラウザで接続を許可します。

## ChatGPT Web

カスタムアプリを作成できるアカウントで、開発者モードを有効にします。新規アプリに次の接続先と OAuth 認証を指定し、ブラウザで TAKA にログインしてください。既存の ChatGPT 接続はそのまま利用できます。

```text
https://taka.kyosuke.dev/mcp
```

## 接続を確認する

新しい会話で「TAKA で今引き受けられるタスクを、変更せずに一覧にして」と依頼してください。返信の確認には「TAKA で私の回答を待っている質問をまとめて」が使えます。定期的な巡回には利用するクライアント側の実行設定が必要です。

- 接続を許可すると AI は自分のボード全体および参加中の共有プロジェクトを権限（閲覧者・編集者・管理者）に応じて閲覧・操作できます。取得した内容は利用するクライアントにも渡ります。
- 共有プロジェクトへ参加しているメンバーの AI は追加のキー発行なしで連携でき、閲覧者は読み取り専用、編集者・管理者は共有プロジェクト内でのタスク・定期予定の操作に対応します（指示更新・プロジェクト編集は管理者かつ個別 AI 権限の両方が必要）。
- クライアントごとに別の AI エージェントを選んでください。同じエージェントで再度許可すると以前の OAuth 接続が置き換わります。
- 解除する場合は TAKA の「設定 → AI エージェント管理」から対象のエージェントを開き、「OAuth 接続を解除」を選びます。認証コードやトークンをチャット、Issue、設定ファイルに貼り付けないでください。

[利用規約](https://taka.kyosuke.dev/terms) · [プライバシーポリシー](https://taka.kyosuke.dev/privacy) · [お問い合わせ](https://kyosuke.dev/about#contact)

## 配布元の切り替え

マーケットプレイス名とプラグイン名はどちらも `taka` です。既に同名の登録があるときは、まず `codex plugin marketplace list` または `claude plugin marketplace list` で配布元を確認します。旧配布元 `kkyosuke/taka` を使っているクライアントだけ、次の手順で登録を外し、上の導入手順で登録し直してください。新しい配布元で導入済みなら切り替えは不要です。

**Codex CLI**

```sh
codex plugin remove taka@taka
codex plugin marketplace remove taka
```

**Claude Code**（ユーザースコープ）

```sh
claude plugin uninstall taka@taka --keep-data
claude plugin marketplace remove taka --scope user
```

## ZIP から導入する場合

[GitHub Releases](https://github.com/kkyosuke/taka-plugin/releases) の配布物を用途に合わせて選びます。

| ファイル | 用途 |
| --- | --- |
| `taka-plugin-<version>.zip` | 単一の Codex プラグインを指定する画面。直下に `.codex-plugin/plugin.json` が入っています。 |
| `taka-marketplace-<version>.zip` | Codex と Claude Code のマーケットプレイス。展開したルートで上の `marketplace add` の引数を `"$PWD"` に変更します。 |
| `taka-openai-<version>.zip` | OpenAI の公開申請用。直下に `plugin.json` と `mcp.json` が入っています。 |
| `SHA256SUMS.txt` | 同じフォルダに 3 種の ZIP を保存して `sha256sum -c SHA256SUMS.txt` で確認します。 |

## 開発とリリース

### GitHub Actions で申請用 ZIP を作る

1. [プラグイン](plugins/taka) のスキルと掲載情報を更新します。新しい版では `.codex-plugin/plugin.json` と `.claude-plugin/plugin.json` の `version` を揃え、[申請用の設定](submission/openai.json) の変更点、英語の説明、審査ケース、デモを確認します。
2. PR と `main` への push でテスト、認証情報の検査、3 種の ZIP 作成、チェックサム照合、本番の事前確認が走ります。手動で準備するには [Plugin CI and release](https://github.com/kkyosuke/taka-plugin/actions/workflows/ci.yml) で **Run workflow** を開き、公開のチェックを外したまま実行します。
3. 成功した実行の **Summary** から `taka-openai-<version>.zip` をダウンロードします。14 日間保存され、展開や再圧縮は不要です。申請にはマージ済みの対象コミットの成果物を使います。

申請用 ZIP には共通スキル、アイコン、公開用のマニフェスト、OAuth の動的クライアント登録（DCR）設定を収録します。CLI 用のスクリーンショットは除外します。事前確認は本番の MCP 認証要求、OAuth メタデータ、ドメイン確認用ファイル、[デモ](https://taka.kyosuke.dev/demo)と動画の先頭、サイト・規約・問い合わせページを匿名で読み取ります。クライアントの登録やボードの変更は行いません。

### GitHub Releases に公開する

**Run workflow** で `main` を選び、GitHub Releases での公開にチェックを付けます。検証した `main` の先頭に `v<version>` タグを作り、同じ ZIP 3 種と `SHA256SUMS.txt` を公開します。既存のタグは移動しません。実行中に `main` が更新された場合は新しい実行を開始してください。

従来どおり、`main` に含まれるコミットに `v<version>` タグを付けて push しても公開できます。タグと両マニフェストのバージョンが一致する必要があります。リリースジョブだけが書き込み権限を使います。

### OpenAI に審査を申請する

GitHub での配布と OpenAI での公開は別の操作です。[OpenAI の申請手順](https://developers.openai.com/plugins/deploy/submission)に沿って開発者が次の操作を行います。

1. 審査中の版を上書きせず、対象版の申請画面で開発者名を確認して申請用 ZIP をアップロードします。再アップロードするとテストケースが置き換わり、宣誓のやり直しが必要です。
2. ドメインの認証状況を確認します。審査用ボードで OAuth に同意し、**Connect / Rescan** でツールを確認します。公開 URL の疎通だけでは、認証完了やトークンの更新は確認できません。
3. 保存した下書きで正常系 5 件・対象外 3 件のケースを確認し、デモ、審査用アクセス、公開地域などを確認して宣誓・提出します。審査用のログイン情報は申請画面の専用欄だけに入力します。
4. 承認後、申請画面で **Publish** を実行します。

### ローカルで検証する

Node.js 24 と `zip`、`unzip` を用意して、ルートで実行します。

```sh
node --test tests/*.test.mjs
node scripts/package.mjs
```

本番との照合には `node scripts/check-production.mjs dist/taka-openai-<version>.zip` の `<version>` を生成した版に置き換えて実行します。TAKA 本体のチェックアウトや API キーは不要です。
