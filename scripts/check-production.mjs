import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { origin } from "./openai.mjs";

const discovery = origin + "/.well-known/oauth-protected-resource/mcp";
const includes = (items, ...required) => Array.isArray(items) && required.every(item => items.includes(item));

async function get(url, headers) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers, signal: AbortSignal.timeout(12000), redirect: "error",
      });
      if (attempt === 2 || (response.status < 500 && response.status !== 429)) return response;
      await response.body?.cancel();
    } catch (error) {
      if (attempt === 2) throw error;
    }
    await delay(1000 * (attempt + 1));
  }
}

// Exercise the packaged configuration using anonymous GETs only. Never log
// response bodies, including the challenge value and malformed JSON.
export async function checkProduction(zip, request = get) {
  const read = name => JSON.parse(execFileSync("unzip", ["-p", zip, name + ".json"]));
  const { interface: ui, review } = read("plugin").extensions["com.openai"];
  const server = read("mcp").mcpServers.taka;
  const { auth } = server.extensions["com.openai"];
  async function check(url, status, validate = () => true, headers) {
    const target = new URL(url);
    if (![origin, "https://kyosuke.dev"].includes(target.origin)) throw Error("Unexpected production host");
    const name = target.origin + target.pathname;
    let response;
    try {
      response = await request(url, headers);
      if (response.status !== status) throw Error();
      if (!await validate(response)) throw Error();
    } catch {
      const detail = !response ? "network error" : response.status !== status ?
        "HTTP " + response.status + ", expected " + status : "unexpected response";
      throw Error("Production check failed for " + name + " (" + detail + ")");
    } finally {
      if (response && !response.bodyUsed) await response.body?.cancel();
    }
    if (import.meta.main) console.log("OK " + name);
  }

  await check(server.url, 401, response => {
    const challenge = response.headers.get("www-authenticate") || "";
    return /^Bearer /i.test(challenge) && challenge.includes('resource_metadata="' + discovery + '"');
  });
  await check(discovery, 200, async response => {
    const metadata = await response.json();
    return metadata.resource === server.url && includes(metadata.authorization_servers, origin) &&
      includes(metadata.scopes_supported, ...auth.defaultScopes);
  });
  await check(origin + "/.well-known/oauth-authorization-server", 200, async response => {
    const metadata = await response.json();
    return metadata.issuer === origin &&
      metadata.authorization_endpoint === auth.authorizationUrl &&
      metadata.token_endpoint === auth.tokenUrl &&
      metadata.registration_endpoint === auth.registrationUrl &&
      includes(metadata.scopes_supported, ...auth.defaultScopes) &&
      includes(metadata.code_challenge_methods_supported, "S256") &&
      includes(metadata.grant_types_supported, "authorization_code", "refresh_token") &&
      includes(metadata.token_endpoint_auth_methods_supported, "none", "client_secret_post", "client_secret_basic");
  });
  await check(origin + "/.well-known/openai-apps-challenge", 200, async response =>
    response.headers.get("content-type")?.startsWith("text/plain") &&
    /^[A-Za-z0-9_-]+$/.test((await response.text()).trim()));
  await check(review.demo_recording_url, 200, async response => {
    const html = await response.text();
    return /<video\b[^>]*\bcontrols\b/.test(html) && html.includes('src="/demo.mp4"');
  });
  await check(origin + "/demo.mp4", 206, async response => {
    if (!response.headers.get("content-type")?.startsWith("video/mp4") ||
        !response.headers.get("content-range")?.startsWith("bytes 0-15/")) return false;
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.length === 16 && bytes.toString("ascii", 4, 8) === "ftyp";
  }, { Range: "bytes=0-15" });
  for (const url of [ui.websiteURL, ui.privacyPolicyURL, ui.termsOfServiceURL, ui.supportURL]) {
    await check(url, 200, response => response.headers.get("content-type")?.startsWith("text/html"));
  }
}

if (import.meta.main) await checkProduction(process.argv[2]);
