import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openaiManifests } from "./openai.mjs";

const plugin = "plugins/taka/";
// Keep the client layouts independent of the portable OpenAI submission.
const single = [
  ".codex-plugin/plugin.json", ".mcp.json", "README.md", "skills/taka/SKILL.md",
  "assets/icon.png", "assets/tasks.png", "assets/todo.png",
];
const marketplace = [
  ".agents/plugins/marketplace.json", ".claude-plugin/marketplace.json", "README.md",
  ...[...single, ".claude-plugin/plugin.json"].map(name => plugin + name),
];

function readSource(root, source) {
  const input = join(root, source);
  if (!lstatSync(input).isFile() || realpathSync(input) !== input)
    throw Error("Expected a regular file at " + source);
  return readFileSync(input);
}

function archive(root, entries) {
  const cwd = mkdtempSync(join(tmpdir(), "taka-zip-"));
  try {
    const names = [];
    for (const [name, source] of entries) {
      const dest = join(cwd, name);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, Buffer.isBuffer(source) ? source : readSource(root, source));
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
  const json = source => JSON.parse(readSource(root, source));
  const codex = json(plugin + ".codex-plugin/plugin.json");
  const { version } = codex;
  if (typeof version !== "string" || !/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(version)
      || version !== json(plugin + ".claude-plugin/plugin.json").version) throw Error("Invalid or inconsistent plugin version");
  if (tag !== undefined && tag !== "v" + version) throw Error("Tag must match both plugin versions");

  const license = ["LICENSE", "LICENSE"];
  const submission = openaiManifests(codex, json(plugin + ".mcp.json"), json("submission/openai.json"));
  const encode = value => Buffer.from(JSON.stringify(value, null, 2) + "\n");
  const bundles = [
    ["taka-plugin-" + version + ".zip", [license, ...single.map(name => [name, plugin + name])]],
    ["taka-marketplace-" + version + ".zip", [license, ...marketplace.map(name => [name, name])]],
    ["taka-openai-" + version + ".zip", [
      ["plugin.json", encode(submission.plugin)], ["mcp.json", encode(submission.mcp)],
      ["assets/icon.png", plugin + "assets/icon.png"],
      ["skills/taka/SKILL.md", plugin + "skills/taka/SKILL.md"],
    ]],
  ];
  mkdirSync(output, { recursive: true });
  const checksums = [];
  for (const [filename, files] of bundles) {
    const data = archive(root, files);
    writeFileSync(join(output, filename), data);
    checksums.push(createHash("sha256").update(data).digest("hex") + "  " + filename);
  }
  writeFileSync(join(output, "SHA256SUMS.txt"), checksums.join("\n") + "\n");
  return version;
}

if (import.meta.main) {
  const repo = fileURLToPath(new URL("../", import.meta.url));
  const version = build(repo, resolve(repo, "dist"), process.argv[2]);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "version=" + version + "\n");
}
