import http from 'node:http';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const origin = new URL(process.env.DSH_VERIFY_ORIGIN ?? 'http://localhost:3080').origin;
const connectOrigin = new URL(process.env.DSH_VERIFY_CONNECT_ORIGIN ?? origin);
if (!['http:', 'https:'].includes(connectOrigin.protocol)) throw new Error('HTTP(S) origin required');
const requester = connectOrigin.protocol === 'https:' ? https : http;
function raw(url, { method = 'GET', headers = {}, body } = {}) {
  const parsed = new URL(url, origin);
  return new Promise((resolve, reject) => {
    const req = requester.request({ hostname: connectOrigin.hostname, port: connectOrigin.port || (connectOrigin.protocol === 'https:' ? 443 : 80), path: parsed.pathname + parsed.search, method,
      headers: { Host: parsed.host, ...headers, ...(body === undefined ? {} : { 'Content-Length': Buffer.byteLength(body) }) } }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject); req.setTimeout(15000, () => req.destroy(new Error('request timed out'))); req.end(body);
  });
}
async function admin(action, method = 'GET', input) {
  const result = await raw('/api/project-readonly/' + action, { method, headers: { 'Content-Type': 'application/json', 'X-DSH-Project-Readonly': '1' }, body: input === undefined ? undefined : JSON.stringify(input) });
  assert.equal(result.status, 200, result.text); return JSON.parse(result.text);
}
const html = (await raw('/')).text;
const at = html.indexOf('__DSH_BOOT__');
assert.ok(at >= 0, 'existing GUI boot graph');
const start = html.indexOf('{', at); let depth = 0, quoted = false, escaped = false, end;
for (let i = start; i < html.length; i++) {
  const c = html[i];
  if (quoted) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') quoted = false; }
  else if (c === '"') quoted = true;
  else if (c === '{') depth++;
  else if (c === '}' && --depth === 0) { end = i + 1; break; }
}
const graph = JSON.parse(html.slice(start, end));
const entry = graph.entries.find(row => row.id === '@local/project-readonly-mcp');
assert.ok(entry, 'plugin included in real GUI boot graph');
const resource = await raw(entry.url);
assert.equal(resource.status, 200);
assert.ok(resource.text.includes("id: '@local/project-readonly-mcp'"));
assert.ok(resource.text.includes("document.execCommand('copy')"), 'latest HTTP-compatible clipboard code is served');
assert.ok(resource.text.includes("name: 'sidebar.panellist', id: 'project-readonly-mcp', order: 41"));
assert.ok(!resource.text.includes('settings.launcher.menu'), 'plugin has no More menu registration');
assert.ok(resource.text.includes("name: 'main', key: 'project-readonly-mcp'"));
const sidebar = graph.entries.find(row => row.id === '@deepseek-ai/dsh-client-ui-sidebar');
assert.ok(sidebar, 'native sidebar is present');
const sidebarResource = await raw(sidebar.url);
assert.equal(sidebarResource.status, 200);
assert.ok(sidebarResource.text.includes('sidebar.panellist'), 'sidebar consumes native panel entries');
const connector = graph.entries.find(row => row.id === 'dsh-mcp-connector');
if (connector) {
  const connectorResource = await raw(connector.url);
  assert.equal(connectorResource.status, 200);
  assert.match(connectorResource.text, /id: ["']mcp-connector["'],\s*order: 40/);
}
const status = await admin('status');
assert.equal(status.geminiWeb?.authentication, 'oauth2.1', 'reload the plugin or restart DSH to load web OAuth support');
assert.equal(status.chatgpt?.authentication, 'oauth2.1', 'reload the plugin or restart DSH to load ChatGPT support');
assert.deepEqual(status.chatgpt.retrievalTools, ['search', 'fetch']);
assert.deepEqual(status.permissions, ['read', 'read-write'], 'reload the plugin to load permission support');
assert.deepEqual(status.writeCapabilities, ['write_file', 'edit_file']);
assert.ok(resource.text.includes("permission, setPermission"), 'permission selection is served in the actual GUI');
assert.ok(resource.text.includes("t('ChatGPT 客户端')"), 'ChatGPT setup is served in the actual GUI');
assert.ok(resource.text.includes("t('Gemini 网页版')"), 'Gemini web setup is served in the actual GUI');
const discovery = await raw('/.well-known/oauth-authorization-server/project-readonly/oauth');
assert.equal(discovery.status, 200);
const metadata = JSON.parse(discovery.text);
assert.equal(metadata.issuer, status.effectiveOrigin + '/project-readonly/oauth');
assert.deepEqual(metadata.code_challenge_methods_supported, ['S256']);
assert.equal(metadata.registration_endpoint, metadata.issuer + '/register');
assert.equal(metadata.authorization_response_iss_parameter_supported, true);
const before = (await admin('grants')).grants.length;
const issued = [];
let client, writeClient, temporaryProject;
try {
  const root = fileURLToPath(new URL('../demo/project-a', import.meta.url));
  const browse = await admin('browse', 'POST', { root, path: 'src' });
  assert.ok(browse.entries.some(e => e.name === 'auth'));
  const a = await admin('grants', 'POST', { root, name: 'native-verification-file', allow: ['src/auth/login.js'], expiresInHours: 1 }); issued.push(a.id);
  const b = await admin('grants', 'POST', { root, name: 'native-verification-docs', allow: ['docs'], expiresInHours: 1 }); issued.push(b.id);
  const writable = await admin('grants', 'POST', { root, name: 'native-verification-write', allow: ['docs'], permission: 'read-write', expiresInHours: 1 }); issued.push(writable.id);
  assert.equal(a.permission, 'read');
  assert.equal(writable.permission, 'read-write');
  const rwTools = await raw(writable.url, { method: 'POST', headers: { Authorization: 'Bearer ' + writable.token, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) });
  assert.equal(rwTools.status, 200);
  const available = JSON.parse(rwTools.text).result.tools;
  assert.equal(available.length, 9);
  assert.ok(['write_file', 'edit_file'].every(name => available.some(t => t.name === name && t.annotations.readOnlyHint === false && t.outputSchema)));
  const rwResource = await raw('/.well-known/oauth-protected-resource/project-readonly/mcp/' + writable.id);
  assert.deepEqual(JSON.parse(rwResource.text).scopes_supported, ['project:read', 'project:write']);
  assert.equal(a.geminiConfig.mcpServers['dsh-project'].httpUrl, a.url);
  assert.equal(a.geminiWeb.url, a.url);
  assert.equal(a.chatgpt.url, a.url);
  const challenge = await raw(a.url);
  assert.equal(challenge.status, 401);
  assert.ok(challenge.headers['www-authenticate'].includes('oauth-protected-resource'));
  const protectedResource = await raw('/.well-known/oauth-protected-resource/project-readonly/mcp/' + a.id);
  assert.equal(protectedResource.status, 200);
  assert.equal(JSON.parse(protectedResource.text).resource, a.url);
  client = new Client({ name: 'native-plugin-verification', version: '0.2.0' });
  const routedFetch = async (input, init = {}) => {
    const url = typeof input === 'string' || input instanceof URL ? new URL(input) : new URL(input.url);
    const headers = Object.fromEntries(new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined)));
    const result = await raw(url, { method: init.method ?? 'POST', headers, body: init.body });
    return new Response(result.text || null, { status: result.status, headers: result.headers });
  };
  // Exercise actual writes in an isolated temporary project, never in a user project.
  temporaryProject = await mkdtemp(join(tmpdir(), 'dsh-native-write-'));
  const writeRoot = join(temporaryProject, 'trade-admin-backer');
  await mkdir(join(writeRoot, 'backend'), { recursive: true });
  const testGrant = await admin('grants', 'POST', { root: writeRoot, name: 'native-write-compatibility', allow: ['backend'], permission: 'read-write', expiresInHours: 1 }); issued.push(testGrant.id);
  writeClient = new Client({ name: 'native-write-verification', version: '1' });
  await writeClient.connect(new StreamableHTTPClientTransport(new URL(testGrant.url), { requestInit: { headers: { Authorization: 'Bearer ' + testGrant.token } }, fetch: routedFetch }));
  const writeSchema = (await writeClient.listTools()).tools.find(t => t.name === 'write_file').inputSchema;
  assert.deepEqual(writeSchema.required, ['path', 'content']);
  const testPath = 'backend/mcp_test.md', testContent = '# MCP write verification';
  const saved = await writeClient.callTool({ name: 'write_file', arguments: { path: testPath, content: testContent } });
  assert.equal(saved.isError, undefined); assert.equal(saved.structuredContent.created, true);
  assert.equal(await readFile(join(writeRoot, testPath), 'utf8'), testContent);
  const overwrite = await writeClient.callTool({ name: 'write_file', arguments: { path: testPath, content: 'must not overwrite' } });
  assert.equal(overwrite.isError, true); assert.equal(JSON.parse(overwrite.content[0].text).error, 'FILE_ALREADY_EXISTS');
  const malformed = await writeClient.callTool({ name: 'write_file', arguments: { path: testPath } });
  assert.equal(malformed.isError, true); assert.match(JSON.parse(malformed.content[0].text).message, /content/);
  const edited = await writeClient.callTool({ name: 'edit_file', arguments: { path: testPath, old_text: 'verification', new_text: 'verified', expected_sha256: saved.structuredContent.sha256 } });
  assert.equal(edited.isError, undefined);
  assert.equal(await readFile(join(writeRoot, testPath), 'utf8'), '# MCP write verified');
  const nullable = await writeClient.callTool({ name: 'write_file', arguments: { path: 'backend/nullable.md', content: '# Optional hash', expected_sha256: null } });
  assert.equal(nullable.isError, undefined); assert.equal(nullable.structuredContent.created, true);
  await client.connect(new StreamableHTTPClientTransport(new URL(a.url), { requestInit: { headers: { Authorization: 'Bearer ' + a.token } }, fetch: routedFetch }));
  const listed = await client.listTools();
  assert.equal(listed.tools.length, 7);
  assert.ok(!listed.tools.some(t => ['write_file', 'edit_file'].includes(t.name)));
  assert.equal((await client.callTool({ name: 'write_file', arguments: { path: 'src/auth/login.js', content: 'denied', expected_sha256: '' } })).isError, true);
  assert.ok(['search', 'fetch'].every(name => listed.tools.some(tool => tool.name === name && tool.outputSchema && tool.annotations.readOnlyHint)));
  const found = await client.callTool({ name: 'search', arguments: { query: 'login' } });
  assert.deepEqual(found.structuredContent.results.map(row => row.title), ['src/auth/login.js']);
  const document = await client.callTool({ name: 'fetch', arguments: { id: found.structuredContent.results[0].id } });
  assert.ok(document.structuredContent.text.includes('export function login'));
  assert.equal(document.structuredContent.url, found.structuredContent.results[0].url);
  assert.deepEqual(JSON.parse(document.content[0].text), document.structuredContent);
  const result = await client.callTool({ name: 'read_file', arguments: { path: 'src/auth/login.js' } });
  assert.ok(!result.isError && result.content[0].text.includes('export function login'));
  assert.equal((await client.callTool({ name: 'read_file', arguments: { path: 'src/main.js' } })).isError, true);
  const wrong = await raw(b.url, { method: 'POST', headers: { Authorization: 'Bearer ' + a.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
  assert.equal(wrong.status, 401);
  await admin('revoke', 'POST', { id: a.id }); issued.splice(issued.indexOf(a.id), 1);
  await assert.rejects(client.callTool({ name: 'read_file', arguments: { path: 'src/auth/login.js' } }));
  console.log(JSON.stringify({ gui: origin, package: entry.id, client_asset_http: resource.status, navigation: 'sidebar.panellist: MCP Connector (40) → project-readonly-mcp (41)', panel: 'main → project-readonly-mcp', available_workspaces: status.workspaces.length,
    checks: ['actual new-file write without hash and with null hash, SHA-256 edit, and overwrite rejection in isolated temporary project', 'malformed write parameters identify the missing field', 'read and read-write permission selection served by existing GUI', 'read-only grant exposes 7 tools and rejects writes', 'read-write grant exposes 9 tools with write annotations and OAuth scope', 'real GUI serves plugin client code', 'native sidebar consumes panel entries; plugin has no More registration', 'directory browsing via DSH API', 'Gemini web OAuth discovery, S256 and scoped Bearer challenge', 'Gemini CLI httpUrl/Bearer configuration', 'MCP initialization via existing DSH listener', 'ChatGPT search/fetch schemas, citations and complete file text', 'OAuth issuer identification advertised', 'authorized single file readable', 'unselected file rejected', 'another grant URL rejected with old token', 'revocation applies to connected client'] }, null, 2));
} finally {
  await client?.close().catch(() => {});
  await writeClient?.close().catch(() => {});
  try { for (const id of issued) await admin('revoke', 'POST', { id }); }
  finally {
    if (temporaryProject) {
      assert.ok(temporaryProject.startsWith(join(tmpdir(), 'dsh-native-write-')));
      await rm(temporaryProject, { recursive: true, force: true });
    }
  }
  assert.equal((await admin('grants')).grants.length, before);
}
