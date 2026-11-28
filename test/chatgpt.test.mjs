import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, link, rm } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createGrant, revokeGrant } from '../src/store.mjs';
import { createMcpHandler, startServer } from '../src/server.mjs';
import { MAX_FILE_BYTES } from '../src/files.mjs';

const encodedId = (grant, relative) => grant.id + ':' + Buffer.from(relative).toString('base64url');
async function fixture(t, { standalone = false, publicOrigin } = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'chatgpt-mcp-test-'));
  t.after(async () => { assert.ok(base.startsWith(path.join(os.tmpdir(), 'chatgpt-mcp-test-'))); await rm(base, { recursive: true, force: true }); });
  const stateDir = path.join(base, 'state'), root = path.join(base, 'a'), other = path.join(base, 'b');
  await mkdir(path.join(root, 'src'), { recursive: true }); await mkdir(path.join(root, 'private')); await mkdir(other);
  const full = Array.from({ length: 650 }, (_, i) => 'needle line ' + i + ' ' + 'x'.repeat(120)).join('\n') + '\nTHE-END';
  for (const [relative, text] of [
    ['src/needle.md', full], ['src/content.txt', 'another NEEDLE document'], ['src/pathOnly.md', 'no content match'],
    ['src/中文 #?.md', 'needle UTF-8 文本'], ['private/hidden.md', 'needle private'], ['src/.env', 'needle sensitive'],
    ['src/credentials.json', 'needle credentials'], ['src/needle.bin', Buffer.from([110, 101, 101, 100, 108, 101, 0])],
    ['src/needle-utf8.txt', Buffer.from([0xc3, 0x28])], ['src/needle-large.txt', 'x'.repeat(MAX_FILE_BYTES + 1)]
  ]) await writeFile(path.join(root, relative), text);
  await writeFile(path.join(other, 'outside.txt'), 'needle OUTSIDE-ONLY');
  await symlink(path.join(other, 'outside.txt'), path.join(root, 'src/needle-link'));
  await symlink(other, path.join(root, 'src/linked-directory'));
  await link(path.join(other, 'outside.txt'), path.join(root, 'src/needle-hard'));
  const a = await createGrant({ stateDir, root, allow: ['src'], name: 'A' });
  const b = await createGrant({ stateDir, root: other, name: 'B' });
  const file = await createGrant({ stateDir, root, allow: ['src/content.txt'], name: 'one-file' });
  let server;
  if (standalone) {
    const handler = createMcpHandler({ stateDir, basePath: '/custom/mcp', allowedHosts: () => ['127.0.0.1:' + server.address().port] });
    server = http.createServer(handler);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  } else server = await startServer({ stateDir, port: 0, publicOrigin, audit: () => {} });
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const origin = 'http://127.0.0.1:' + server.address().port, mcpPath = standalone ? '/custom/mcp' : '/mcp';
  const f = { base, stateDir, root, a, b, file, full, origin, mcpPath, resource: (publicOrigin ?? origin) + mcpPath + '/' + a.id };
  f.rpc = async (method, params = {}, grant = a, token = grant.token, headers = {}) => {
    const response = await fetch(origin + mcpPath + '/' + grant.id, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    return { status: response.status, body: await response.json() };
  };
  f.call = async (name, args, grant, token, headers) => {
    const result = await f.rpc('tools/call', { name, arguments: args }, grant, token, headers);
    assert.equal(result.status, 200, JSON.stringify(result.body)); assert.ok(result.body.result, JSON.stringify(result.body)); return result.body.result;
  };
  return f;
}
function payload(result) {
  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.content.length, 1); assert.equal(result.content[0].type, 'text');
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  return result.structuredContent;
}
function error(result, code) {
  assert.equal(result.isError, true); assert.equal(result.structuredContent, undefined);
  assert.deepEqual(result.content, [{ type: 'text', text: code }]);
}

test('ChatGPT tools advertise schemas and readonly annotations alongside the original tools; SDK validates output', async t => {
  const f = await fixture(t);
  const client = new Client({ name: 'chatgpt-test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(f.resource), { requestInit: { headers: { Authorization: 'Bearer ' + f.a.token } } }));
  t.after(() => client.close());
  assert.deepEqual(await client.listResources(), { resources: [] });
  assert.deepEqual(await client.listResourceTemplates(), { resourceTemplates: [] });
  assert.deepEqual(await client.listPrompts(), { prompts: [] });
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), ['fetch', 'search', 'get_project_overview', 'list_directory', 'find_files', 'search_text', 'read_file'].sort());
  for (const name of ['search', 'fetch']) {
    const tool = tools.find(tool => tool.name === name);
    assert.deepEqual(tool.inputSchema.required, [name === 'search' ? 'query' : 'id']);
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.equal(tool.outputSchema.type, 'object'); assert.equal(tool.outputSchema.additionalProperties, false);
    assert.deepEqual(tool.annotations, { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false });
  }
  const search = payload(await client.callTool({ name: 'search', arguments: { query: 'needle' } }));
  assert.ok(search.results.length);
  const fetched = payload(await client.callTool({ name: 'fetch', arguments: { id: search.results[0].id } }));
  assert.equal(typeof fetched.text, 'string'); assert.equal(fetched.url, search.results[0].url);
  assert.ok(payload(await client.callTool({ name: 'read_file', arguments: { path: 'src/content.txt' } })).lines.length);
});

test('search matches paths and content, deduplicates repeated lines and excludes unreadable documents', async t => {
  const f = await fixture(t);
  const found = payload(await f.call('search', { query: 'NeEdLe' }));
  assert.deepEqual(found.results.map(result => result.title).sort(), ['src/needle.md', 'src/content.txt', 'src/中文 #?.md'].sort());
  assert.equal(new Set(found.results.map(result => result.id)).size, found.results.length);
  for (const result of found.results) assert.deepEqual(Object.keys(result).sort(), ['id', 'title', 'url']);
  assert.deepEqual(payload(await f.call('search', { query: 'PATHONLY' })).results.map(result => result.title), ['src/pathOnly.md']);
  assert.deepEqual(payload(await f.call('search', { query: 'missing string' })), { results: [] });
  assert.deepEqual(payload(await f.call('search', { query: '   ' })), { results: [] });
  const single = payload(await f.call('search', { query: 'needle' }, f.file));
  assert.deepEqual(single.results.map(result => result.title), ['src/content.txt']);
});

test('fetch returns complete UTF-8 beyond 500 lines and 64KiB, permits exactly 1MiB and rejects larger documents', async t => {
  const f = await fixture(t);
  const document = payload(await f.call('fetch', { id: encodedId(f.a, 'src/needle.md') }));
  assert.equal(document.text, f.full); assert.ok(document.text.length > 65536);
  assert.ok(document.text.split('\n').length > 500); assert.ok(document.text.endsWith('THE-END'));
  assert.equal(document.metadata.bytes, Buffer.byteLength(f.full));
  assert.equal(document.metadata.sha256, createHash('sha256').update(f.full).digest('hex'));
  await writeFile(path.join(f.root, 'src/exact.txt'), 'x'.repeat(MAX_FILE_BYTES));
  const exact = payload(await f.call('fetch', { id: encodedId(f.a, 'src/exact.txt') }));
  assert.equal(exact.text.length, MAX_FILE_BYTES); assert.equal(exact.metadata.bytes, MAX_FILE_BYTES);
  error(await f.call('fetch', { id: encodedId(f.a, 'src/needle-large.txt') }), 'FILE_TOO_LARGE');
});

test('canonical citations use public OAuth resource and encoded relative paths without credentials or filesystem roots', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' });
  const first = payload(await f.call('search', { query: 'UTF-8' })).results[0];
  assert.equal(first.url, f.resource + '#' + encodeURIComponent('src/中文 #?.md'));
  assert.deepEqual(payload(await f.call('search', { query: 'UTF-8' })).results[0], first);
  const document = payload(await f.call('fetch', { id: first.id }));
  assert.equal(document.url, first.url); assert.equal(document.text, 'needle UTF-8 文本');
  assert.ok(!JSON.stringify(document).includes(f.a.token)); assert.ok(!JSON.stringify(document).includes(f.root));
  assert.equal(new URL(document.url).search, '');
  assert.equal((await fetch(f.origin + '/mcp/' + f.a.id)).status, 401);
  assert.equal((await fetch(f.origin + '/mcp/' + f.a.id, { headers: { Authorization: 'Bearer ' + f.a.token } })).status, 405);
});

test('standalone citations use allowlisted Host and socket scheme, ignoring forwarded host and protocol', async t => {
  const f = await fixture(t, { standalone: true });
  const headers = { 'X-Forwarded-Host': 'evil.example', 'X-Forwarded-Proto': 'https' };
  const result = payload(await f.call('search', { query: 'pathOnly' }, f.a, f.a.token, headers)).results[0];
  assert.equal(result.url, f.resource + '#' + encodeURIComponent('src/pathOnly.md'));
  const status = await new Promise((resolve, reject) => {
    http.get(f.origin + f.mcpPath + '/' + f.a.id, { headers: { Host: 'evil.example' } }, response => { response.resume(); resolve(response.statusCode); }).on('error', reject);
  });
  assert.equal(status, 403);
});

test('fetch denies invalid IDs, other grants, traversal, scope escapes, sensitive files, links and nontext files', async t => {
  const f = await fixture(t);
  for (const id of ['src/content.txt', f.a.id + ':', f.a.id + ':YQ==', f.a.id + ':_w', encodedId(f.b, 'outside.txt'), ...['.', '', '../b/outside.txt', '/etc/passwd', 'src/../content.txt', 'src/%2e%2e/content.txt', 'src\\content.txt'].map(relative => encodedId(f.a, relative))]) {
    error(await f.call('fetch', { id }), 'INVALID_DOCUMENT_ID');
  }
  for (const relative of ['private/hidden.md', 'src/.env', 'src/credentials.json', 'src/needle-link', 'src/needle-hard', 'src/linked-directory/outside.txt', 'src/missing.txt', 'src']) {
    error(await f.call('fetch', { id: encodedId(f.a, relative) }), 'ACCESS_DENIED');
  }
  error(await f.call('fetch', { id: encodedId(f.a, 'src/needle.bin') }), 'BINARY_FILE');
  error(await f.call('fetch', { id: encodedId(f.a, 'src/needle-utf8.txt') }), 'NOT_UTF8_TEXT');
  const id = payload(await f.call('search', { query: 'pathOnly' })).results[0].id;
  error(await f.call('fetch', { id }, f.file), 'INVALID_DOCUMENT_ID');
  assert.equal((await f.rpc('tools/call', { name: 'fetch', arguments: { id } }, f.b, f.a.token)).status, 401);
  await revokeGrant(f.stateDir, f.a.id);
  assert.equal((await f.rpc('tools/call', { name: 'fetch', arguments: { id } })).status, 401);
});

test('compatibility tools reject missing, extra and incorrectly typed arguments', async t => {
  const f = await fixture(t);
  for (const [name, args] of [['search', {}], ['search', { query: '' }], ['search', { query: 1 }], ['search', { query: 'x', path: 'private' }], ['search', { query: 'x'.repeat(201) }], ['fetch', {}], ['fetch', { id: 1 }], ['fetch', { id: '' }], ['fetch', { id: 'x', root: f.root }]]) {
    error(await f.call(name, args), 'INVALID_ARGUMENTS');
  }
});

test('OAuth access tokens can search/fetch the same identities and remain grant isolated', async t => {
  const f = await fixture(t);
  const callback = 'https://example.test/callback';
  const register = await fetch(f.origin + '/oauth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ redirect_uris: [callback], token_endpoint_auth_method: 'none', client_name: 'ChatGPT integration test' }) });
  assert.equal(register.status, 201); const client = await register.json();
  const verifier = randomBytes(32).toString('base64url');
  const params = new URLSearchParams({ client_id: client.client_id, redirect_uri: callback, response_type: 'code', scope: 'project:read', state: 'chatgpt-test', resource: f.resource, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
  const consent = await fetch(f.origin + '/oauth/authorize?' + params); assert.equal(consent.status, 200);
  const transaction = /name="transaction" value="([A-Za-z0-9_-]{43})"/.exec(await consent.text())?.[1]; assert.ok(transaction);
  const form = async (endpoint, values) => fetch(f.origin + endpoint, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(values) });
  const approved = await form('/oauth/approve', { transaction, decision: 'allow', credential: f.a.token }); assert.equal(approved.status, 302);
  const code = new URL(approved.headers.get('location')).searchParams.get('code');
  const response = await form('/oauth/token', { grant_type: 'authorization_code', client_id: client.client_id, code, redirect_uri: callback, code_verifier: verifier, resource: f.resource });
  assert.equal(response.status, 200); const { access_token } = await response.json(); assert.ok(access_token);
  const found = payload(await f.call('search', { query: 'content.txt' }, f.a, access_token));
  const direct = payload(await f.call('search', { query: 'content.txt' })); assert.deepEqual(found, direct);
  const document = payload(await f.call('fetch', { id: found.results[0].id }, f.a, access_token)); assert.equal(document.text, 'another NEEDLE document');
  assert.ok(!JSON.stringify(document).includes(access_token));
  assert.equal((await f.rpc('tools/list', {}, f.b, access_token)).status, 401);
  await revokeGrant(f.stateDir, f.a.id);
  assert.equal((await f.rpc('tools/list', {}, f.a, access_token)).status, 401);
});
