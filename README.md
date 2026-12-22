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

- 接続を許可すると AI はボード全体を閲覧し、タスクや定期予定を変更できます。取得した内容は利用するクライアントにも渡ります。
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
| `taka-plugin-<version>.zip` | 単一の Codex プラグインを指定する画面（OpenAI 公開申請用の OAuth DCR 定義を含む。秘密情報は含めない）。直下に `.codex-plugin/plugin.json` が入っています。 |
| `taka-marketplace-<version>.zip` | Codex と Claude Code のマーケットプレイス。展開したルートで上の `marketplace add` の引数を `"$PWD"` に変更します。 |
| `SHA256SUMS.txt` | 同じフォルダに両 ZIP を保存して `sha256sum -c SHA256SUMS.txt` で確認します。 |

## 開発とリリース

このリポジトリでは [プラグイン](plugins/taka)、スキル、両マーケットプレイスを管理します。MCP サーバーと認証は TAKA 本体が提供します。ビルドや検査に TAKA 本体のチェックアウト、API キー、クラウドの認証情報は必要ありません。

Node.js 24 と `zip`、`unzip` を用意して、ルートで実行します。

```sh
node --test tests/*.test.mjs
node scripts/package.mjs
```

リリース時は両方の `plugin.json` のバージョンを揃え、CI 成功後に main にマージします。main に含まれる対象コミットへ `v<version>` タグを付けて push すると、再検証した ZIP とチェックサムを GitHub Releases に公開します。タグがなければリリースは作成されません。
