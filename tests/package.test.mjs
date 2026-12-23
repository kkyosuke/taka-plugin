import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../scripts/package.mjs";

const root = new URL("../", import.meta.url);
const version = JSON.parse(readFileSync(new URL("plugins/taka/.codex-plugin/plugin.json", root))).version;
const tag = "v" + version;

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "taka-verify-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const path of ["LICENSE", "README.md", ".agents", ".claude-plugin", "plugins", "submission"])
    cpSync(new URL(path, root), join(dir, path), { recursive: true });
  return { dir, output: join(dir, "dist") };
}

test("3 種の ZIP を展開し、ファイル、内容、チェックサム、再現性を照合する", t => {
  const {dir, output} = fixture(t);
  const single = "taka-plugin-" + version + ".zip";
  const market = "taka-marketplace-" + version + ".zip";
  const submission = "taka-openai-" + version + ".zip";
  const payload = [".codex-plugin/plugin.json", ".mcp.json", "README.md", "assets/icon.png",
    "assets/tasks.png", "assets/todo.png", "skills/taka/SKILL.md"];
  writeFileSync(join(dir, "plugins/taka/.env"), "never package this");
  assert.equal(build(dir, output, tag), version);
  assert.deepEqual(readdirSync(output).sort(), ["SHA256SUMS.txt", market, submission, single]);
  const checksums = [];
  for (const name of [single, market, submission]) {
    const zip = join(output, name);
    const files = execFileSync("unzip", ["-Z1", zip], {encoding: "utf8"}).trim().split("\n");
    const expected = name === submission ? ["plugin.json", "mcp.json", "assets/icon.png", "skills/taka/SKILL.md"] :
      name === single ? ["LICENSE", ...payload] : [
      "LICENSE", "README.md", ".agents/plugins/marketplace.json", ".claude-plugin/marketplace.json",
      "plugins/taka/.claude-plugin/plugin.json", ...payload.map(file => "plugins/taka/" + file),
    ];
    assert.deepEqual(files.sort(), expected.sort());
    for (const file of files) {
      if (name === submission && file.endsWith(".json")) continue;
      const source = name !== market && file !== "LICENSE" ? "plugins/taka/" + file : file;
      const extracted = execFileSync("unzip", ["-p", zip, file]);
      assert.ok(extracted.equals(readFileSync(join(dir, source))), file);
    }
    checksums.push(createHash("sha256").update(readFileSync(zip)).digest("hex") + "  " + name);
  }
  const sums = () => readFileSync(join(output, "SHA256SUMS.txt"), "utf8");
  assert.equal(sums(), checksums.join("\n") + "\n");
  build(dir, output);
  assert.equal(sums(), checksums.join("\n") + "\n");
});

test("OpenAI 申請に必要な公開メタデータと OAuth DCR 設定だけを格納する", t => {
  const {dir, output} = fixture(t);
  build(dir, output);
  const zip = join(output, "taka-openai-" + version + ".zip");
  const manifest = name => JSON.parse(execFileSync("unzip", ["-p", zip, name + ".json"]));
  const plugin = manifest("plugin");
  const listing = JSON.parse(readFileSync(join(dir, "submission/openai.json")));
  assert.equal(plugin.name, "taka");
  assert.equal(plugin.version, version);
  assert.equal(plugin.homepage, "https://taka.kyosuke.dev/#plugins");
  assert.equal(plugin.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  for (const key of ["interface", "apps", "skills", "mcpServers", "author"]) assert.ok(!(key in plugin));
  const { interface: ui, review, publication } = plugin.extensions["com.openai"];
  assert.equal(ui.displayName, "TAKA");
  assert.equal(ui.shortDescription, listing.shortDescription);
  assert.equal(ui.logo, "./assets/icon.png");
  assert.ok(!("screenshots" in ui) && !("developerName" in ui));
  assert.deepEqual(review.test_cases, listing.test_cases);
  assert.equal(review.demo_recording_url, "https://taka.kyosuke.dev/demo");
  assert.deepEqual(publication, { release_notes: listing.release_notes });
  assert.deepEqual(manifest("mcp"), {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      taka: {
        type: "streamable-http", url: "https://taka.kyosuke.dev/mcp",
        extensions: {
          "com.openai": {
            auth: {
              type: "oauth",
              authorizationUrl: "https://taka.kyosuke.dev/oauth/authorize",
              tokenUrl: "https://taka.kyosuke.dev/oauth/token",
              registrationUrl: "https://taka.kyosuke.dev/oauth/register",
              client: { mode: "dcr" }, defaultScopes: ["mcp"],
            },
          },
        },
      },
    },
  });
});

test("不備のある審査情報や認証ヘッダーがあれば配布前に停止する", t => {
  const {dir, output} = fixture(t);
  const path = join(dir, "submission/openai.json");
  const original = JSON.parse(readFileSync(path));
  for (const mutate of [
    p => { p.shortDescription = "x".repeat(31); },
    p => { p.demo_recording_url = ""; },
    p => { p.test_cases.negative = []; },
    p => { delete p.test_cases.positive[0].expected_behavior; },
    p => { p.test_cases.positive[0].credentials = "private"; },
  ]) {
    const source = structuredClone(original);
    mutate(source);
    writeFileSync(path, JSON.stringify(source));
    assert.throws(() => build(dir, output), /Invalid OpenAI/);
  }
  writeFileSync(path, JSON.stringify(original));
  const mcp = join(dir, "plugins/taka/.mcp.json");
  const servers = JSON.parse(readFileSync(mcp));
  servers.mcpServers.taka.headers = { Authorization: "private" };
  writeFileSync(mcp, JSON.stringify(servers));
  assert.throws(() => build(dir, output), /mcpServers/);
});

test("タグやクライアント間のバージョンが一致しないと配布できない", t => {
  const {dir, output} = fixture(t);
  assert.throws(() => build(dir, output, tag + "-other"), /Tag/);
  writeFileSync(join(dir, "plugins/taka/.claude-plugin/plugin.json"), '{"version":"0.0.0-other"}');
  assert.throws(() => build(dir, output, tag), /version/);
});

test("リポジトリ外を参照できるシンボリックリンクを格納しない", t => {
  const {dir, output} = fixture(t);
  const file = join(dir, "plugins/taka/.mcp.json");
  rmSync(file);
  symlinkSync(join(dir, "README.md"), file);
  assert.throws(() => build(dir, output, tag), /regular file/);
});
