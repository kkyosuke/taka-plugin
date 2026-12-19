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
const repository = "https://github.com/kkyosuke/taka-plugin";

test("両クライアントは本番 MCP だけを指定し、認証情報を埋め込まない", () => {
  const codex = manifest(plugin + ".codex-plugin/plugin.json");
  const claude = manifest(plugin + ".claude-plugin/plugin.json");
  for (const client of [codex, claude]) {
    assert.equal(client.name, "taka");
    assert.equal(client.repository, repository);
    assert.equal(client.homepage, origin + "/?view=plugins#plugins");
    assert.equal(client.hooks, undefined);
  }
  assert.equal(codex.interface.displayName, "TAKA");
  assert.equal(codex.interface.websiteURL, origin + "/");
  assert.equal(codex.interface.privacyPolicyURL, origin + "/privacy");
  assert.equal(codex.interface.termsOfServiceURL, origin + "/terms");
  assert.equal(claude.license, "MIT");
  assert.ok(read(plugin + "README.md").includes(origin + "/mcp"));
  assert.equal(claude.privacyPolicyUrl, origin + "/privacy");
  assert.equal(claude.version, codex.version);
  assert.equal(codex.mcpServers, "./.mcp.json");
  assert.equal(claude.mcpServers, undefined); // Claude discovers .mcp.json.
  assert.deepEqual(manifest(plugin + codex.mcpServers), {
    mcpServers: { taka: { type: "http", url: origin + "/mcp" } },
  });
});

test("ボードの巡回、引き受け、確認、承認を共通スキルで案内する", () => {
  const codex = manifest(plugin + ".codex-plugin/plugin.json");
  assert.equal(codex.skills, "./skills/");
  const skill = read(plugin + "skills/taka/SKILL.md");
  assert.match(skill, /^---\nname: taka\n/);
  assert.ok(skill.includes(origin + "/mcp"));
  assert.match(skill, /ボードの巡回/);
  assert.match(skill, /assigned_only: true/);
  assert.match(skill, /個別の仕事/);
  assert.match(skill, /waiting_for_input/);
  assert.match(skill, /明示的な承認.*complete_task/);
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
  }
});
