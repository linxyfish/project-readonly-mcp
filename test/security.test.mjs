import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile as fsRead, symlink, link, rename, rm, stat, chmod } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createGrant, authenticate, revokeGrant, listGrants, getGrant, validateProjectRoot } from '../src/store.mjs';
import { startServer, createMcpHandler } from '../src/server.mjs';
import { listDirectory, findFiles, searchText, readFile, normalizeRelative } from '../src/files.mjs';

async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'readonly-mcp-test-'));
  const root = path.join(base, 'a'), other = path.join(base, 'b'), stateDir = path.join(base, 'state');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await mkdir(path.join(root, 'private'), { recursive: true });
  await mkdir(other);
  await writeFile(path.join(root, 'src', 'main.ts'), 'import { login } from "./auth.js";\nlogin();\n');
  await writeFile(path.join(root, 'src', 'auth.ts'), 'export function login() { return "A-only"; }\n');
  await writeFile(path.join(root, 'package.json'), '{"name":"example","dependencies":{"express":"5"}}');
  await writeFile(path.join(root, 'private', 'notes.txt'), 'PRIVATE-NOTES');
  await writeFile(path.join(root, '.env'), 'PRIVATE-ENV');
  await writeFile(path.join(other, 'outside.txt'), 'B-ONLY-CONTENT');
  t.after(async () => { assert.ok(base.startsWith(path.join(os.tmpdir(), 'readonly-mcp-test-'))); await rm(base, { recursive: true, force: true }); });
  const a = await createGrant({ stateDir, root, name: 'A' });
  const b = await createGrant({ stateDir, root: other, name: 'B' });
  const grant = await authenticate(stateDir, a.id, a.token);
  return { base, root, other, stateDir, a, b, grant };
}
async function httpFixture(t) {
  const f = await fixture(t);
  const server = await startServer({ stateDir: f.stateDir, port: 0, audit: () => {} });
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const url = origin + '/mcp/' + f.a.id;
  const client = new Client({ name: 'readonly-test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: 'Bearer ' + f.a.token } } }));
  t.after(() => client.close());
  return { ...f, server, origin, url, client };
}
const decoded = result => result.structuredContent ?? JSON.parse(result.content[0].text);

test('independent 256-bit entry and token; private hashed storage; no plaintext token in listings', async t => {
  const f = await fixture(t);
  assert.match(f.a.id, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(f.a.id, f.a.token);
  assert.notEqual(f.a.id, f.b.id);
  assert.notEqual(f.a.token, f.b.token);
  const stored = await fsRead(path.join(f.stateDir, f.a.id + '.json'), 'utf8');
  assert.ok(!stored.includes(f.a.token));
  assert.ok(!JSON.stringify(await listGrants(f.stateDir)).includes('tokenHash'));
  assert.equal((await stat(f.stateDir)).mode & 0o777, 0o700);
  assert.equal((await stat(path.join(f.stateDir, f.a.id + '.json'))).mode & 0o777, 0o600);
  assert.equal(await authenticate(f.stateDir, f.b.id, f.a.token), null);
});
test('no overview file required; normal file reads have content, line numbers and hash', async t => {
  const f = await httpFixture(t);
  const listed = await f.client.listTools();
  assert.deepEqual(listed.tools.map(t => t.name).sort(), ['fetch', 'find_files', 'get_project_overview', 'list_directory', 'read_file', 'search', 'search_text'].sort());
  assert.ok(listed.tools.every(t => t.annotations.readOnlyHint && t.inputSchema.additionalProperties === false));
  const overview = decoded(await f.client.callTool({ name: 'get_project_overview', arguments: {} }));
  assert.equal(overview.project, 'A');
  assert.ok(overview.configs.some(c => c.path === 'package.json'));
  assert.ok(!JSON.stringify(overview).includes(f.root));
  const file = decoded(await f.client.callTool({ name: 'read_file', arguments: { path: 'src/main.ts', start_line: 2, max_lines: 1 } }));
  assert.equal(file.lines[0].text, 'login();');
  assert.equal(file.lines[0].line, 2);
  assert.match(file.sha256, /^[a-f0-9]{64}$/);
  const search = decoded(await f.client.callTool({ name: 'search_text', arguments: { query: 'login' } }));
  assert.ok(search.matches.some(m => m.path === 'src/auth.ts'));
});
test('URL substitution, missing credentials, query credentials and malformed paths cannot cross projects', async t => {
  const f = await httpFixture(t);
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
  for (const [url, auth] of [[f.origin + '/mcp/' + f.b.id, f.a.token], [f.url, ''], [f.url + '?token=' + f.a.token, ''], [f.url + '/../../' + f.b.id, f.a.token]]) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth }, body });
    assert.equal(res.status, 401);
    assert.ok(!(await res.text()).includes('B-ONLY-CONTENT'));
  }
});
test('tool whitelist denies write, delete, shell and project selection; source unchanged', async t => {
  const f = await httpFixture(t);
  const before = await fsRead(path.join(f.root, 'src/main.ts'), 'utf8');
  for (const name of ['write_file', 'delete_file', 'execute_command', 'shell']) {
    const response = await f.client.callTool({ name, arguments: { path: 'src/main.ts', content: 'modified' } });
    assert.equal(response.isError, true);
  }
  for (const args of [{ path: 'src/main.ts', projectId: f.b.id }, { path: 'src/main.ts', root: f.other }]) {
    assert.equal((await f.client.callTool({ name: 'read_file', arguments: args })).isError, true, JSON.stringify(args));
  }
  assert.equal(await fsRead(path.join(f.root, 'src/main.ts'), 'utf8'), before);
});
test('subdirectory grant scope applies equally to browsing, finding, searching and reading', async t => {
  const f = await fixture(t);
  const info = await createGrant({ stateDir: f.stateDir, root: f.root, allow: ['src'], name: 'src-only' });
  const grant = await authenticate(f.stateDir, info.id, info.token);
  const directory = await listDirectory(grant);
  assert.deepEqual(directory.entries.map(e => e.name), ['src']);
  await assert.rejects(readFile(grant, { path: 'private/notes.txt' }), /ACCESS_DENIED/);
  await assert.rejects(listDirectory(grant, { path: 'private' }), /ACCESS_DENIED/);
  await assert.rejects(searchText(grant, { path: 'private', query: 'PRIVATE' }), /ACCESS_DENIED/);
  assert.equal((await searchText(grant, { query: 'PRIVATE' })).matches.length, 0);
  assert.ok((await findFiles(grant, { query: '.' })).files.every(p => p.startsWith('src/')));
});
test('traversal, absolute paths, encoding and symlinks are rejected for file and directory operations', async t => {
  const f = await fixture(t);
  await symlink(path.join(f.other, 'outside.txt'), path.join(f.root, 'src', 'outside.txt'));
  await symlink(f.other, path.join(f.root, 'outside'));
  await symlink(path.join(f.root, 'src'), path.join(f.root, 'alias'));
  for (const p of ['../b/outside.txt', '/etc/passwd', 'src/../../b/outside.txt', 'src/%2e%2e/file', 'src/..%252f/file', 'C:\\Windows', 'src\\main.ts', 'src//main.ts', 'src/./main.ts', 'src/xx\0file']) {
    assert.throws(() => normalizeRelative(p));
  }
  for (const p of ['src/outside.txt', 'outside/outside.txt', 'alias/main.ts']) await assert.rejects(readFile(f.grant, { path: p }));
  assert.equal((await searchText(f.grant, { query: 'B-ONLY' })).matches.length, 0);
  assert.ok(!(await findFiles(f.grant, { query: 'outside' })).files.length);
});
test('hardlinks, sensitive files, binary and oversized files cannot be read or searched', async t => {
  const f = await fixture(t);
  await link(path.join(f.other, 'outside.txt'), path.join(f.root, 'src', 'hard.txt'));
  await mkdir(path.join(f.root, '.git'));
  await writeFile(path.join(f.root, '.git', 'config'), 'PRIVATE-GIT');
  await writeFile(path.join(f.root, 'src', 'private.key'), 'PRIVATE-KEY');
  await writeFile(path.join(f.root, 'src', 'large.txt'), 'z'.repeat(1024 * 1024 + 1));
  await writeFile(path.join(f.root, 'src', 'binary.bin'), Buffer.from([65, 0, 66]));
  for (const p of ['.env', '.git/config', 'src/private.key', 'src/hard.txt', 'src/large.txt', 'src/binary.bin']) await assert.rejects(readFile(f.grant, { path: p }));
  assert.equal((await searchText(f.grant, { query: 'B-ONLY' })).matches.length, 0);
  assert.equal((await searchText(f.grant, { query: 'PRIVATE-ENV' })).matches.length, 0);
  const top = await listDirectory(f.grant);
  assert.ok(!top.entries.some(e => e.name === '.env' || e.name === '.git'));
});
test('root replacement is rejected using inode identity', async t => {
  const f = await fixture(t);
  await rename(f.root, path.join(f.base, 'old-a'));
  await mkdir(f.root);
  await writeFile(path.join(f.root, 'new.txt'), 'unexpected replacement');
  await assert.rejects(readFile(f.grant, { path: 'new.txt' }), /PROJECT_CHANGED/);
});
test('revocation invalidates an already connected client immediately', async t => {
  const f = await httpFixture(t);
  await f.client.listTools();
  await revokeGrant(f.stateDir, f.a.id);
  assert.equal(await authenticate(f.stateDir, f.a.id, f.a.token), null);
  await assert.rejects(f.client.callTool({ name: 'read_file', arguments: { path: 'src/main.ts' } }));
});
test('expiry invalidates authorization without restarting server', async t => {
  const f = await fixture(t);
  const filename = path.join(f.stateDir, f.a.id + '.json');
  const data = JSON.parse(await fsRead(filename, 'utf8'));
  data.expiresAt = new Date(Date.now() - 1000).toISOString();
  await writeFile(filename, JSON.stringify(data), { mode: 0o600 });
  assert.equal(await authenticate(f.stateDir, f.a.id, f.a.token), null);
});
test('host and Origin protections, HTTP methods, input and request size bounds', async t => {
  const f = await httpFixture(t);
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + f.a.token };
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
  const badHostStatus = await new Promise((resolve, reject) => {
    const request = http.request(f.url, { method: 'POST', headers: { ...headers, Host: 'attacker.test' } }, response => { response.resume(); resolve(response.statusCode); });
    request.on('error', reject); request.end(body);
  });
  assert.equal(badHostStatus, 403);
  assert.equal((await fetch(f.url, { method: 'POST', headers: { ...headers, Origin: 'https://attacker.test' }, body })).status, 403);
  for (const method of ['GET', 'DELETE', 'PUT']) assert.equal((await fetch(f.url, { method, headers })).status, 405);
  for (const method of ['admin/grant', 'logging/setLevel']) {
    const response = await fetch(f.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 'probe', method, params: {} }) });
    assert.equal(response.status, 200);
    const message = await response.json();
    assert.equal(message.id, 'probe');
    assert.equal(message.error.code, -32601);
  }
  const notification = await fetch(f.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/probe' }) });
  assert.equal(notification.status, 202);
  assert.equal(await notification.text(), '');
  assert.equal((await f.client.listTools()).tools.length, 7);
  for (const key of ['__proto__', 'prototype', 'constructor']) {
    const rawArgs = JSON.parse('{"path":"src/main.ts","' + key + '":"extra"}');
    assert.equal((await fetch(f.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'read_file', arguments: rawArgs } }) })).status, 400);
  }
  assert.equal((await fetch(f.url, { method: 'POST', headers, body: 'x'.repeat(32769) })).status, 413);
  for (const args of [{ path: 'src/main.ts', max_lines: -1 }, { path: 'src/main.ts', start_line: 0 }, { path: 'src/main.ts', max_lines: 10000 }]) assert.equal((await f.client.callTool({ name: 'read_file', arguments: args })).isError, true);
});
test('authorizations cannot expose their own store; remote plaintext and broad binds rejected', async t => {
  const f = await fixture(t);
  await assert.rejects(createGrant({ stateDir: path.join(f.root, 'state'), root: f.root }), /STATE_MUST_BE_SEPARATE/);
  await assert.rejects(createGrant({ stateDir: f.stateDir, root: f.root, baseUrl: 'http://example.test' }), /HTTPS_REQUIRED/);
  await assert.rejects(startServer({ stateDir: f.stateDir, host: '0.0.0.0', port: 0 }), /LOOPBACK_ONLY/);
});


function rawRequest(origin, target, { token = '', host, headers = {}, body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(origin, { path: target, method: 'POST', headers: {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      Authorization: 'Bearer ' + token, ...(host ? { Host: host } : {}), ...headers
    } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject); req.end(body);
  });
}
async function mountedFixture(t, handlerOptions = {}) {
  const f = await fixture(t);
  const handler = createMcpHandler({ stateDir: f.stateDir, ...handlerOptions });
  const server = http.createServer(handler);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  return { ...f, origin: 'http://127.0.0.1:' + server.address().port };
}

test('exact file scopes preserve ancestor browsing and restrict all read channels', async t => {
  const f = await fixture(t);
  const info = await createGrant({ stateDir: f.stateDir, root: f.root, allow: ['src/main.ts'] });
  const grant = await authenticate(f.stateDir, info.id, info.token);
  assert.deepEqual(grant.allowTypes, ['file']);
  assert.deepEqual((await listDirectory(grant)).entries.map(e => e.path), ['src']);
  assert.deepEqual((await listDirectory(grant, { path: 'src' })).entries.map(e => e.path), ['src/main.ts']);
  assert.deepEqual((await findFiles(grant, { query: '.ts' })).files, ['src/main.ts']);
  assert.deepEqual((await findFiles(grant, { path: 'src/main.ts', query: '.ts' })).files, ['src/main.ts']);
  assert.ok((await searchText(grant, { path: 'src/main.ts', query: 'login' })).matches.length);
  assert.ok((await searchText(grant, { query: 'login' })).matches.every(m => m.path === 'src/main.ts'));
  assert.equal((await readFile(grant, { path: 'src/main.ts' })).lines[1].text, 'login();');
  await assert.rejects(readFile(grant, { path: 'src/auth.ts' }), /ACCESS_DENIED/);
  await assert.rejects(listDirectory(grant, { path: 'src/main.ts' }), /ACCESS_DENIED/);
  await assert.rejects(searchText(grant, { path: 'src/auth.ts', query: 'A-only' }), /ACCESS_DENIED/);
  await rename(path.join(f.root, 'src/main.ts'), path.join(f.root, 'src/old-main.ts'));
  await mkdir(path.join(f.root, 'src/main.ts'));
  await writeFile(path.join(f.root, 'src/main.ts/child.txt'), 'NEW-CHILD');
  await assert.rejects(readFile(grant, { path: 'src/main.ts/child.txt' }), /ACCESS_DENIED/);
  await assert.rejects(listDirectory(grant, { path: 'src/main.ts' }), /ACCESS_DENIED/);
  assert.equal((await findFiles(grant, { query: 'child' })).files.length, 0);
  assert.equal((await searchText(grant, { query: 'NEW-CHILD' })).matches.length, 0);
});

test('mixed file and directory scopes share exclusions and reject link grants', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.root, 'src/private.key'), 'SENSITIVE-CONTENT');
  await symlink(path.join(f.root, 'src/main.ts'), path.join(f.root, 'alias.ts'));
  await symlink(path.join(f.root, 'src'), path.join(f.root, 'alias-dir'));
  await link(path.join(f.other, 'outside.txt'), path.join(f.root, 'src/hard.txt'));
  for (const allow of [['alias.ts'], ['alias-dir'], ['alias-dir/main.ts'], ['src/hard.txt'], ['.env'], ['src/private.key'], ['missing']]) {
    await assert.rejects(createGrant({ stateDir: f.stateDir, root: f.root, allow }));
  }
  const info = await createGrant({ stateDir: f.stateDir, root: f.root, allow: ['package.json', 'src', 'package.json'] });
  const grant = await authenticate(f.stateDir, info.id, info.token);
  assert.deepEqual(grant.allow, ['package.json', 'src']);
  assert.deepEqual(grant.allowTypes, ['file', 'directory']);
  assert.deepEqual((await listDirectory(grant)).entries.map(e => e.path).sort(), ['package.json', 'src']);
  assert.deepEqual((await findFiles(grant, { query: '.' })).files.sort(), ['package.json', 'src/auth.ts', 'src/main.ts']);
  assert.equal((await searchText(grant, { query: 'SENSITIVE-CONTENT' })).matches.length, 0);
  assert.equal((await searchText(grant, { query: 'B-ONLY-CONTENT' })).matches.length, 0);
  await assert.rejects(readFile(grant, { path: 'private/notes.txt' }));
  for (const relative of ['src/private.key', 'src/hard.txt']) await assert.rejects(readFile(grant, { path: relative }));
});

test('unreadable file and directory scopes cannot pass file fallback validation', async t => {
  const f = await fixture(t);
  // Root bypasses Unix mode bits, so exercise the filesystem denial as nobody.
  await chmod(f.base, 0o755);
  await chmod(f.root, 0o755);
  const work = path.join(f.base, 'permission-check');
  await mkdir(work); await chmod(work, 0o777);
  await writeFile(path.join(f.root, 'unreadable.txt'), 'UNREADABLE');
  await chmod(path.join(f.root, 'unreadable.txt'), 0o000);
  await mkdir(path.join(f.root, 'unreadable-dir')); await chmod(path.join(f.root, 'unreadable-dir'), 0o000);
  const implementation = path.join(work, 'implementation');
  await mkdir(implementation); await chmod(implementation, 0o755);
  for (const module of ['store.mjs', 'files.mjs']) {
    const destination = path.join(implementation, module);
    await writeFile(destination, await fsRead(new URL('../src/' + module, import.meta.url)));
    await chmod(destination, 0o644);
  }
  const script = 'import assert from "node:assert/strict"; import { createGrant } from ' + JSON.stringify('file://' + path.join(implementation, 'store.mjs')) + ';'
    + 'for (const allow of [["unreadable.txt"],["unreadable-dir"]]) await assert.rejects(createGrant({root:' + JSON.stringify(f.root)
    + ',stateDir:' + JSON.stringify(path.join(work, 'state')) + ',allow}), /ACCESS_DENIED/);';
  try {
    await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], {
      ...(process.getuid() === 0 ? { uid: 65534, gid: 65534 } : {}), cwd: os.tmpdir()
    });
  } finally {
    await chmod(path.join(f.root, 'unreadable-dir'), 0o700);
    await chmod(path.join(f.root, 'unreadable.txt'), 0o600);
  }
});

test('safe grant lookup supports revoke-and-create rotation without exposing credentials', async t => {
  const f = await fixture(t);
  assert.deepEqual(await validateProjectRoot(f.root, f.stateDir), { root: f.root, rootDev: f.grant.rootDev, rootIno: f.grant.rootIno });
  const safe = await getGrant(f.stateDir, f.a.id);
  assert.ok(safe);
  assert.equal(Object.hasOwn(safe, 'tokenHash'), false);
  assert.equal(Object.hasOwn(safe, 'token'), false);
  assert.deepEqual(safe.allow, f.grant.allow);
  assert.equal(await getGrant(f.stateDir, '../bad'), null);
  await revokeGrant(f.stateDir, f.a.id);
  assert.equal(await getGrant(f.stateDir, f.a.id), null);
  const rotated = await createGrant({ stateDir: f.stateDir, root: safe.root, allow: safe.allow, name: safe.name });
  assert.notEqual(rotated.id, f.a.id); assert.notEqual(rotated.token, f.a.token);
  assert.equal(await authenticate(f.stateDir, rotated.id, f.a.token), null);
  assert.ok(await authenticate(f.stateDir, rotated.id, rotated.token));
  const stored = await fsRead(path.join(f.stateDir, rotated.id + '.json'), 'utf8');
  assert.ok(!stored.includes(rotated.token));
});

test('mounted custom-path handler connects by SDK with configured authority and consistent sensitive exclusions', async t => {
  const basePath = '/custom/project-readonly/mcp';
  let hosts = ['PUBLIC.example:443'];
  const audits = [];
  const f = await mountedFixture(t, { basePath, allowedHosts: () => hosts, audit: line => audits.push(line) });
  await writeFile(path.join(f.root, 'src/private.key'), 'SENSITIVE-CONTENT');
  await symlink(path.join(f.other, 'outside.txt'), path.join(f.root, 'src/alias.txt'));
  await link(path.join(f.other, 'outside.txt'), path.join(f.root, 'src/hard.txt'));
  const info = await createGrant({ stateDir: f.stateDir, root: f.root, allow: ['src', 'package.json'] });
  const target = basePath + '/' + info.id;
  const client = new Client({ name: 'mounted-test', version: '1' });
  // Node fetch can replace Host; use actual HTTP with the configured public authority.
  const authorityFetch = (url, init) => new Promise((resolve, reject) => {
    const req = http.request(url, { method: init.method, signal: init.signal, headers: Object.fromEntries(new Headers(init.headers)) }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve(new Response([204, 205, 304].includes(res.statusCode) ? null : Buffer.concat(chunks), {
        status: res.statusCode, headers: Object.fromEntries(Object.entries(res.headers).filter(([, value]) => typeof value === 'string'))
      })));
    });
    req.on('error', reject); req.end(init.body);
  });
  await client.connect(new StreamableHTTPClientTransport(new URL(f.origin + target), { fetch: authorityFetch, requestInit: { headers: {
    Host: 'public.example:443', Authorization: 'Bearer ' + info.token
  } } }));
  t.after(() => client.close());
  assert.equal((await client.listTools()).tools.length, 7);
  const overview = decoded(await client.callTool({ name: 'get_project_overview', arguments: {} }));
  assert.deepEqual(overview.configs.map(c => c.path), ['package.json']);
  const directory = decoded(await client.callTool({ name: 'list_directory', arguments: { path: 'src' } }));
  assert.deepEqual(directory.entries.map(e => e.path).sort(), ['src/auth.ts', 'src/main.ts']);
  const files = decoded(await client.callTool({ name: 'find_files', arguments: { query: '.' } }));
  assert.deepEqual(files.files.sort(), ['package.json', 'src/auth.ts', 'src/main.ts']);
  for (const query of ['SENSITIVE-CONTENT', 'PRIVATE-ENV', 'B-ONLY-CONTENT']) {
    assert.equal(decoded(await client.callTool({ name: 'search_text', arguments: { query } })).matches.length, 0);
  }
  for (const relative of ['.env', 'src/private.key', 'src/alias.txt', 'src/hard.txt']) {
    assert.equal((await client.callTool({ name: 'read_file', arguments: { path: relative } })).isError, true);
  }
  const options = { host: 'public.example:443', token: info.token };
  for (const raw of [target + '?x=1', target + '#x', target + '/', basePath + '//' + info.id,
    basePath + '/./' + info.id, basePath + '/x/../' + info.id, basePath + '/%2e/' + info.id,
    target + '%2f', basePath + '/%41' + info.id.slice(1), '/mcp/' + info.id,
    'http://public.example:443' + target, target + '/../../' + f.b.id, basePath + '/' + f.b.id]) {
    assert.equal((await rawRequest(f.origin, raw, options)).status, 401, raw);
  }
  assert.equal((await rawRequest(f.origin, target, { ...options, host: 'public.example' })).status, 403);
  assert.equal((await rawRequest(f.origin, target, { ...options, host: 'public.example:444' })).status, 403);
  assert.equal((await rawRequest(f.origin, target, { ...options, headers: { Origin: 'https://public.example' } })).status, 403);
  hosts = [];
  assert.equal((await rawRequest(f.origin, target, options)).status, 403);
  hosts = ['public.example:443'];
  assert.equal((await rawRequest(f.origin, target, options)).status, 200);
  hosts = ['*'];
  assert.equal((await rawRequest(f.origin, target, options)).status, 403);
  assert.ok(audits.length > 0);
  assert.ok(!JSON.stringify(audits).includes(info.token));
});

test('mounted handler denies every Host by default and supports explicit bare Host allowlists', async t => {
  const f = await mountedFixture(t);
  const target = '/project-readonly/mcp/' + f.a.id;
  for (const host of [new URL(f.origin).host, 'localhost', 'public.example']) {
    assert.equal((await rawRequest(f.origin, target, { host, token: f.a.token })).status, 403);
  }
  const allowed = await mountedFixture(t, { allowedHosts: ['public.example'] });
  const allowedTarget = '/project-readonly/mcp/' + allowed.a.id;
  assert.equal((await rawRequest(allowed.origin, allowedTarget, { host: 'public.example', token: allowed.a.token })).status, 200);
  assert.equal((await rawRequest(allowed.origin, allowedTarget, { host: 'public.example:80', token: allowed.a.token })).status, 403);
  for (const basePath of ['/mcp/', '/mcp/../admin', '//mcp', '/mcp?x', '/mcp/%61']) {
    assert.throws(() => createMcpHandler({ stateDir: f.stateDir, basePath }), /INVALID_BASE_PATH/);
  }
  for (const allowedHosts of [['*'], ['https://public.example'], ['public.example/path']]) {
    assert.throws(() => createMcpHandler({ stateDir: f.stateDir, allowedHosts }), /INVALID_ALLOWED_HOST/);
  }
});
