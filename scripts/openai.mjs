import { isDeepStrictEqual } from "node:util";

export const origin = "https://taka.kyosuke.dev";
const schema = "https://agent-plugins.org/schemas/1.0.0/";

function check(valid, field) {
  if (!valid) throw Error("Invalid OpenAI submission field: " + field);
}

function text(value, field, limit = Infinity) {
  check(typeof value === "string" && value.trim() && [...value].length <= limit, field);
}

function validateCases(cases) {
  for (const [kind, minimum] of [["positive", 5], ["negative", 3]]) {
    const list = cases?.[kind];
    check(Array.isArray(list) && list.length >= minimum, "test_cases." + kind);
    const fields = ["description", "prompt"];
    if (kind === "positive") fields.push("tools_triggered", "expected_behavior");
    for (const item of list) {
      check(Object.keys(item).length === fields.length, "test_cases." + kind);
      for (const key of fields) text(item[key], kind + "." + key);
    }
  }
}

// Select portable fields explicitly. CLI entry points, screenshots and the
// developer account used in the portal must not leak into the submission ZIP.
export function openaiManifests(codex, mcp, listing) {
  const { name, version, description, homepage, repository, keywords, interface: ui } = codex;
  const { shortDescription, longDescription, supportURL, demo_recording_url, test_cases, release_notes } = listing;
  const url = origin + "/mcp";
  check(isDeepStrictEqual(mcp, { mcpServers: { taka: { type: "http", url } } }), "mcpServers");
  check(name === "taka", "name");
  text(description, "description");
  text(ui.displayName, "displayName", 30);
  text(shortDescription, "shortDescription", 30);
  text(longDescription, "longDescription", 4000);
  text(release_notes, "release_notes");
  check(ui.composerIcon === "./assets/icon.png" && ui.logo === ui.composerIcon, "logo");
  check(ui.websiteURL === origin + "/" && ui.termsOfServiceURL === origin + "/terms" &&
        ui.privacyPolicyURL === origin + "/privacy", "website and legal URLs");
  check(supportURL === "https://kyosuke.dev/about#contact", "supportURL");
  check(demo_recording_url === origin + "/demo", "demo_recording_url");
  const prompts = ui.defaultPrompt;
  check(Array.isArray(prompts) && prompts.length > 0 && prompts.length <= 3, "defaultPrompt");
  for (const prompt of prompts) {
    text(prompt, "defaultPrompt", 128);
    check(!/[\r\n@]/.test(prompt), "defaultPrompt");
  }
  check(new Set(prompts.map(p => p.trim().replace(/\s+/g, " "))).size === prompts.length, "duplicate defaultPrompt");
  validateCases(test_cases);

  const plugin = {
    $schema: schema + "plugin.schema.json",
    name, version, description, homepage, repository, keywords,
    extensions: {
      "com.openai": {
        interface: {
          displayName: ui.displayName, shortDescription, longDescription,
          category: ui.category, capabilities: ui.capabilities, websiteURL: ui.websiteURL,
          privacyPolicyURL: ui.privacyPolicyURL, termsOfServiceURL: ui.termsOfServiceURL,
          defaultPrompt: prompts, brandColor: ui.brandColor, composerIcon: ui.composerIcon,
          logo: ui.logo, supportURL,
        },
        review: {
          test_cases: { positive: test_cases.positive, negative: test_cases.negative },
          demo_recording_url,
        },
        publication: { release_notes },
      },
    },
  };
  const auth = {
    type: "oauth",
    authorizationUrl: origin + "/oauth/authorize",
    tokenUrl: origin + "/oauth/token",
    registrationUrl: origin + "/oauth/register",
    client: { mode: "dcr" },
    defaultScopes: ["mcp"],
  };
  const server = { type: "streamable-http", url, extensions: { "com.openai": { auth } } };
  return { plugin, mcp: { $schema: schema + "mcp.schema.json", mcpServers: { taka: server } } };
}
