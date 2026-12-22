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

function openaiSubmissionMcp(raw) {
  const config = JSON.parse(raw.toString("utf8"));
  const server = config?.mcpServers?.taka;
  if (!server || typeof server.url !== "string") throw Error("Missing taka MCP server url");
  const serverUrl = new URL(server.url);
  if (serverUrl.protocol !== "https:" || serverUrl.username || serverUrl.password || serverUrl.hash) {
    throw Error("OpenAI submission MCP URL must be a clean HTTPS URL");
  }
  const origin = serverUrl.origin;
  const submission = {
    ...config,
    mcpServers: {
      ...config.mcpServers,
      taka: {
        ...server,
        extensions: {
          "com.openai": {
            auth: {
              type: "oauth",
              authorizationUrl: `${origin}/oauth/authorize`,
              tokenUrl: `${origin}/oauth/token`,
              registrationUrl: `${origin}/oauth/register`,
              authorizationServerBase: origin,
              resource: serverUrl.href,
              baseScopes: ["mcp"],
              client: { mode: "dcr" },
            },
          },
        },
      },
    },
  };
  return Buffer.from(JSON.stringify(submission, null, 2) + "\n", "utf8");
}

function archive(root, entries) {
  const cwd = mkdtempSync(join(tmpdir(), "taka-zip-"));
  try {
    const names = [];
    for (const [name, source, transform] of entries) {
      const input = join(root, source);
      if (!lstatSync(input).isFile() || realpathSync(input) !== input)
        throw Error("Expected a regular file at " + source);
      const dest = join(cwd, name);
      mkdirSync(dirname(dest), { recursive: true });
      const content = readFileSync(input);
      writeFileSync(dest, transform ? transform(content) : content);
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
  const singleEntries = single.map(name =>
    name === ".mcp.json" ? [name, plugin + name, openaiSubmissionMcp] : [name, plugin + name],
  );
  const bundles = [
    ["taka-plugin-" + version + ".zip", [license, ...singleEntries]],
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
