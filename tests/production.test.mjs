import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkProduction } from "../scripts/check-production.mjs";
import { build } from "../scripts/package.mjs";

const origin = "https://taka.kyosuke.dev";
const discovery = "/.well-known/oauth-protected-resource/mcp";
const oauth = "/.well-known/oauth-authorization-server";
const domain = "/.well-known/openai-apps-challenge";

const metadata = {
  issuer: origin,
  authorization_endpoint: origin + "/oauth/authorize",
  token_endpoint: origin + "/oauth/token",
  registration_endpoint: origin + "/oauth/register",
  scopes_supported: ["mcp"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
};

function mock(path, headers) {
  switch (path) {
    case "/mcp":
      return new Response(null, { status: 401, headers: {
        "www-authenticate": 'Bearer realm="taka", resource_metadata="' + origin + discovery + '"',
      } });
    case discovery:
      return Response.json({ resource: origin + "/mcp", authorization_servers: [origin], scopes_supported: ["mcp"] });
    case oauth:
      return Response.json(metadata);
    case domain:
      return new Response("challenge");
    case "/demo":
      return new Response('<video controls><source src="/demo.mp4"></video>');
    case "/demo.mp4":
      assert.deepEqual(headers, { Range: "bytes=0-15" });
      return new Response("0000ftyp00000000", { status: 206, headers: {
        "content-type": "video/mp4", "content-range": "bytes 0-15/1000000",
      } });
    default:
      return new Response("page", { headers: { "content-type": "text/html" } });
  }
}

test("完成した ZIP と本番の公開情報を照合し、不一致・動画欠落などで停止する", async t => {
  const output = mkdtempSync(join(tmpdir(), "taka-check-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const version = build(fileURLToPath(new URL("../", import.meta.url)), output);
  const zip = join(output, "taka-openai-" + version + ".zip");
  const seen = [];
  await checkProduction(zip, (url, headers) => {
    const path = new URL(url).pathname;
    seen.push(path);
    return mock(path, headers);
  });
  assert.deepEqual(seen, ["/mcp", discovery, oauth, domain, "/demo", "/demo.mp4", "/", "/privacy", "/terms", "/about"]);

  for (const [failed, response] of [
    ["/mcp", new Response("login")],
    [discovery, Response.json({ resource: origin + "/mcp", authorization_servers: [] })],
    [oauth, Response.json({ ...metadata, registration_endpoint: origin + "/wrong" })],
    [oauth, Response.json({ ...metadata, token_endpoint_auth_methods_supported: ["none"] })],
    [oauth, Response.json({ ...metadata, grant_types_supported: ["authorization_code"] })],
    [domain, new Response("<html>private-data</html>")],
    ["/demo", new Response("no video")],
    ["/demo.mp4", new Response("no partial content")],
    ["/terms", new Response(null, { status: 404 })],
  ]) {
    await assert.rejects(checkProduction(zip, (url, headers) => {
      const path = new URL(url).pathname;
      return path === failed ? response : mock(path, headers);
    }), error => error.message.includes(failed) && !error.message.includes("private-data"));
  }
});
