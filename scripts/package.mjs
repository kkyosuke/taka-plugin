import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const plugin = "plugins/taka/";
// An upload form expects exactly one Codex plugin at the root. Both clients
// use the same skill and MCP configuration in the marketplace distribution.
const single = [
  ".codex-plugin/plugin.json", ".mcp.json", "README.md", "skills/taka/SKILL.md",
  "assets/icon.png", "assets/tasks.png", "assets/todo.png",
];
const marketplace = [
  ".agents/plugins/marketplace.json", ".claude-plugin/marketplace.json", "README.md",
  ...[...single, ".claude-plugin/plugin.json"].map(name => plugin + name),
];

function archive(root, entries) {
  const cwd = mkdtempSync(join(tmpdir(), "taka-zip-"));
  try {
    const names = [];
    for (const [name, source] of entries) {
      const input = join(root, source);
      if (!lstatSync(input).isFile() || realpathSync(input) !== input)
        throw Error("Expected a regular file at " + source);
      const dest = join(cwd, name);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, readFileSync(input));
      // Stable ZIP metadata across machines, regardless of checkout time and umask.
      chmodSync(dest, 0o644);
      utimesSync(dest, 946684800, 946684800);
      names.push(name);
    }
    return execFileSync("zip", ["-Xq", "-", ...names], { cwd, maxBuffer: 16 * 1024 * 1024, env: { PATH: process.env.PATH, TZ: "UTC" } });
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}

export function build(root, output, tag) {
  root = realpathSync(root);
  const versionOf = client => JSON.parse(readFileSync(join(root, plugin, client, "plugin.json"), "utf8")).version;
  const version = versionOf(".codex-plugin");
  if (typeof version !== "string" || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version)
      || version !== versionOf(".claude-plugin")) throw Error("Invalid or inconsistent plugin version");
  if (tag !== undefined && tag !== "v" + version) throw Error("Tag must match both plugin versions");

  const license = ["LICENSE", "LICENSE"];
  const bundles = [
    ["taka-plugin-" + version + ".zip", [license, ...single.map(name => [name, plugin + name])]],
    ["taka-marketplace-" + version + ".zip", [license, ...marketplace.map(name => [name, name])]],
  ];
  mkdirSync(output, { recursive: true });
  const checksums = [];
  for (const [filename, files] of bundles) {
    const data = archive(root, files);
    writeFileSync(join(output, filename), data);
    checksums.push(createHash("sha256").update(data).digest("hex") + "  " + filename);
  }
  writeFileSync(join(output, "SHA256SUMS.txt"), checksums.join("\n") + "\n");
}

if (import.meta.main) {
  const repo = fileURLToPath(new URL("../", import.meta.url));
  build(repo, resolve(repo, "dist"), process.argv[2]);
}
