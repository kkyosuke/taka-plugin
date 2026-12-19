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
  for (const path of ["LICENSE", "README.md", ".agents", ".claude-plugin", "plugins"])
    cpSync(new URL(path, root), join(dir, path), { recursive: true });
  return { dir, output: join(dir, "dist") };
}

test("単体 ZIP とマーケットプレイス ZIP を展開し、ファイル、内容、チェックサムを照合する", t => {
  const {dir, output} = fixture(t);
  const single = "taka-plugin-" + version + ".zip";
  const market = "taka-marketplace-" + version + ".zip";
  const payload = [".codex-plugin/plugin.json", ".mcp.json", "README.md", "assets/icon.png",
    "assets/tasks.png", "assets/todo.png", "skills/taka/SKILL.md"];
  writeFileSync(join(dir, "plugins/taka/.env"), "never package this");
  build(dir, output, tag);
  assert.deepEqual(readdirSync(output).sort(), ["SHA256SUMS.txt", market, single]);
  const checksums = [];
  for (const name of [single, market]) {
    const zip = join(output, name);
    const files = execFileSync("unzip", ["-Z1", zip], {encoding: "utf8"}).trim().split("\n");
    const expected = name === single ? ["LICENSE", ...payload] : [
      "LICENSE", "README.md", ".agents/plugins/marketplace.json", ".claude-plugin/marketplace.json",
      "plugins/taka/.claude-plugin/plugin.json", ...payload.map(file => "plugins/taka/" + file),
    ];
    assert.deepEqual(files.sort(), expected.sort());
    for (const file of files) {
      const source = name === single && file !== "LICENSE" ? "plugins/taka/" + file : file;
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
