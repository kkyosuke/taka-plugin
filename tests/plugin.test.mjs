import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { relative, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const manifest = path => JSON.parse(read(path));
const plugin = "plugins/taka/";
const origin = "https://taka.kyosuke.dev";
const support = "https://kyosuke.dev/about#contact";
const repository = "https://github.com/kkyosuke/taka-plugin";

test("両クライアントは本番 MCP だけを指定し、認証情報を埋め込まない", () => {
  const codex = manifest(plugin + ".codex-plugin/plugin.json");
  const claude = manifest(plugin + ".claude-plugin/plugin.json");
  for (const client of [codex, claude]) {
    assert.equal(client.name, "taka");
    assert.equal(client.license, "MIT");
    assert.equal(client.repository, repository);
    assert.equal(client.homepage, origin + "/#plugins");
    assert.equal(client.hooks, undefined);
  }
  assert.equal(codex.interface.displayName, "TAKA");
  assert.ok(codex.interface.displayName.length <= 30);
  assert.ok(codex.interface.shortDescription.length <= 30);
  assert.ok(codex.interface.longDescription.length <= 4000);
  assert.ok(codex.interface.developerName.length <= 80);
  assert.ok(codex.interface.defaultPrompt.length >= 1 && codex.interface.defaultPrompt.length <= 3);
  for (const prompt of codex.interface.defaultPrompt) {
    assert.ok(prompt.length <= 128 && !prompt.includes("\n") && !prompt.includes("@"));
  }
  assert.equal(codex.interface.websiteURL, origin + "/");
  assert.equal(codex.interface.privacyPolicyURL, origin + "/privacy");
  assert.equal(codex.interface.termsOfServiceURL, origin + "/terms");
  assert.equal(codex.interface.supportURL, support);
  assert.ok(read(plugin + "README.md").includes(origin + "/mcp"));
  assert.equal(claude.icon, "./assets/icon.png");
  assert.equal(claude.supportUrl, support);
  assert.equal(claude.privacyPolicyUrl, origin + "/privacy");
  assert.equal(claude.termsOfServiceUrl, origin + "/terms");
  assert.equal(claude.version, codex.version);
  assert.equal(codex.mcpServers, "./.mcp.json");
  assert.equal(claude.mcpServers, undefined); // Claude discovers .mcp.json.
  assert.deepEqual(manifest(plugin + codex.mcpServers), {
    mcpServers: { taka: { type: "http", url: origin + "/mcp" } },
  });
});

test("ボードの巡回、引き受け、確認、承認、AIへの指示を共通スキルで案内する", () => {
  const codex = manifest(plugin + ".codex-plugin/plugin.json");
  assert.equal(codex.skills, "./skills/");
  const skill = read(plugin + "skills/taka/SKILL.md");
  assert.match(skill, /^---\nname: taka\n/);
  assert.ok(skill.includes(origin + "/mcp"));
  assert.match(skill, /appliedInstructions/);
  for (const hook of ["on_pick", "on_claim", "on_resume", "before_review", "on_intake", "on_complete"]) {
    assert.match(skill, new RegExp("\\b" + hook + "\\b"));
  }
  assert.match(skill, /get_instructions/);
  assert.match(skill, /agent_inbox\.instructions_version/);
  assert.match(skill, /update_instructions/);
  assert.match(skill, /list_instruction_history/);
  assert.match(skill, /権限・担当・承認の条件を変更しない/);
  assert.match(skill, /ボードの巡回/);
  assert.match(skill, /get_pending_actions/);
  assert.match(skill, /\bhandoff\b/);
  assert.match(skill, /\brestarted\b/);
  assert.match(skill, /assigned_only: true/);
  assert.match(skill, /assigned_only: false/);
  assert.match(skill, /question_type: "review".*review_required: true/);
  assert.match(skill, /修正依頼後の再確認でも.*report\.links/);
  assert.match(skill, /成果確認の再依頼で `links` を省略すると.*引き継/);
  assert.match(skill, /links: \[\]/);
  assert.match(skill, /reviewDecision: "approve"/);
  assert.match(skill, /update_instructions_batch/);
  assert.match(skill, /共有プロジェクトの扱い/);
  assert.match(skill, /list_projects.*shared: true.*role/);
  assert.match(skill, /`viewer`（閲覧者）/);
  assert.match(skill, /`editor`（編集者）/);
  assert.match(skill, /`admin`（管理者）/);
  assert.match(skill, /manageInstructions/);
  assert.match(skill, /manageProjects/);
  assert.match(skill, /hasPrivateBlocker/);
  assert.match(skill, /プロジェクト所有者のボード全体ルールは参照されず/);
  assert.match(skill, /人担当（所有者または共有メンバー個人宛て）/);
  assert.match(skill, /権限が失効した場合は/);
  assert.match(skill, /workflow\.step_starts/);
  assert.match(skill, /day_offset.*0〜30/);
  assert.equal((skill.match(/`hour` と `minute` はセットで指定し両方省略時は `00:00`/g) ?? []).length, 2);
  assert.match(skill, /`steps` と `step_agent_ids`\)を変えずに `step_starts`|`steps` と `step_agent_ids`）を変えずに `step_starts`/);
  assert.match(skill, /create_task` \/ `update_task` に `start_at`/);
  assert.match(skill, /期限日 `due_on` 以前/);
  assert.match(skill, /startAt/);
  assert.match(skill, /create_task` \/ `update_task` に `workflow`/);
  assert.match(skill, /親タスクの着手日（日本時間）を基準/);
  assert.match(skill, /`workflow` の編集・解除（`null`）は未着手のみ/);
  assert.match(skill, /assignScheduleSteps/);
  assert.match(skill, /stepAgentCandidates/);
  assert.match(skill, /runWorkflow/);
  assert.match(skill, /flowStep/);
  assert.match(skill, /stepStartAt/);
  assert.match(skill, /workflow\.stages/);
  assert.match(skill, /merge.*all/);
  assert.match(skill, /flowStage/);
  assert.match(skill, /flowLane/);
  for (const prompt of ["taka_patrol", "taka_morning_brief", "taka_triage_intake", "taka_review_ready"]) {
    assert.match(skill, new RegExp("\\b" + prompt + "\\b"));
  }
  for (const uri of [
    "taka://instructions/active",
    "taka://pending-actions",
    "taka://projects",
    "taka://schedules/active",
    "taka://tasks/\\{task_id\\}",
  ]) {
    assert.match(skill, new RegExp(uri));
  }
  assert.match(skill, /Markdown.*\.md.*CSV.*\.csv.*テキスト.*\.txt.*PDF.*\.pdf/);
  assert.match(skill, /PDF は最大 5 MB/);
  assert.doesNotMatch(skill, /\.diff\b|text\/x-diff/);
  assert.match(skill, /チームメモ.*AI／MCP から完全に隔離/);
  assert.match(skill, /個別の仕事/);
  assert.match(skill, /waiting_for_input/);
  assert.match(skill, /明示的な承認.*complete_task/);

  const gitleaks = read(".gitleaks.toml");
  for (const key of ["TAKA_RELEASE_IDENTITY", "AI_GATEWAY_TOKEN", "TAKA_GITHUB_CLIENT_SECRET"]) {
    assert.match(gitleaks, new RegExp("\\b" + key + "\\b"), key);
  }
});

test("Codex と Claude Code は同じ taka@taka と配布パスを使う", () => {
  const codex = manifest(".agents/plugins/marketplace.json");
  const claude = manifest(".claude-plugin/marketplace.json");
  for (const market of [codex, claude]) {
    assert.equal(market.plugins.length, 1);
    assert.equal(market.plugins[0].name + "@" + market.name, "taka@taka");
  }
  assert.deepEqual(codex.plugins[0].source, { source: "local", path: "./plugins/taka" });
  assert.deepEqual(codex.plugins[0].policy, { installation: "AVAILABLE", authentication: "ON_INSTALL" });
  assert.equal(claude.plugins[0].source, "./plugins/taka");
  const guide = read("README.md");
  for (const client of ["codex", "claude"]) {
    assert.ok(guide.includes(client + " plugin marketplace add kkyosuke/taka-plugin\n"));
  }
  assert.ok(guide.includes(origin + "/mcp"));
});

test("公開対象のフォルダと掲載画像に不足や想定外のファイルがない", () => {
  const dir = fileURLToPath(new URL("plugins/", root));
  const files = readdirSync(dir, { recursive: true, withFileTypes: true });
  const names = files.filter(f => !f.isDirectory()).map(f => {
    assert.ok(f.isFile());
    return relative(dir, join(f.parentPath, f.name)).split(sep).join("/");
  });
  assert.deepEqual(names.sort(), [
    "taka/.claude-plugin/plugin.json", "taka/.codex-plugin/plugin.json", "taka/.mcp.json", "taka/README.md",
    "taka/assets/icon.png", "taka/assets/tasks.png", "taka/assets/todo.png", "taka/skills/taka/SKILL.md",
  ]);
  const ui = manifest(plugin + ".codex-plugin/plugin.json").interface;
  assert.equal(ui.composerIcon, "./assets/icon.png");
  assert.equal(ui.logo, ui.composerIcon);
  assert.deepEqual(ui.screenshots, ["./assets/tasks.png", "./assets/todo.png"]);
  for (const image of [ui.logo, ...ui.screenshots]) {
    const png = readFileSync(new URL(plugin + image, root));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.ok(png.length <= 5 * 1024 * 1024);
    if (image === ui.logo) {
      const width = png.readUInt32BE(16);
      const height = png.readUInt32BE(20);
      assert.equal(width, height);
      assert.ok(width >= 48 && width <= 4096);
    }
  }
});
