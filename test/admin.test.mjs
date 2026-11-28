import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rename, rm, stat, symlink, link } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ProjectReadonlyAdmin, MCP_PATH } from '../src/admin.mjs';
import { authenticate, getGrant, listGrants } from '../src/store.mjs';

async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'readonly-admin-test-'));
  const root = path.join(base, 'project'), other = path.join(base, 'other'), stateDir = path.join(base, 'state');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await mkdir(path.join(root, '.git'));
  await mkdir(other);
  await writeFile(path.join(root, 'src/main.ts'), 'export const value = "PROJECT-CONTENT";\n');
  await writeFile(path.join(root, 'package.json'), '{"name":"admin-fixture"}\n');
  await writeFile(path.join(root, '.env'), 'HIDDEN-ENV');
  await writeFile(path.join(root, '.git/config'), 'HIDDEN-GIT');
  await writeFile(path.join(root, 'src/private.key'), 'HIDDEN-KEY');
  await writeFile(path.join(other, 'outside.txt'), 'OTHER-CONTENT');
  await symlink(other, path.join(root, 'alias-dir'));
  await symlink(path.join(other, 'outside.txt'), path.join(root, 'src/alias.txt'));
  await link(path.join(other, 'outside.txt'), path.join(root, 'src/hard.txt'));
  t.after(async () => {
    assert.ok(base.startsWith(path.join(os.tmpdir(), 'readonly-admin-test-')));
    await rm(base, { recursive: true, force: true });
  });
  const defaultOrigin = 'http://127.0.0.1:3080';
  const workspaces = [{ id: 'workspace-a', title: 'Fixture project', path: root }];
  const options = { stateDir, defaultOrigin, workspaceOptions: async () => workspaces };
  const admin = new ProjectReadonlyAdmin(options);
  await admin.init();
  return { base, root, other, stateDir, defaultOrigin, workspaces, options, admin };
}

async function request(admin, action, { method = 'POST', body, headers = {}, operationHeader = true } = {}) {
  const response = await admin.request(action, new Request('http://127.0.0.1:3080/api/project-readonly/' + action, {
    method,
    headers: { ...(method === 'GET' ? {} : { 'Content-Type': 'application/json', ...(operationHeader ? { 'X-DSH-Project-Readonly': '1' } : {}) }), ...headers },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) })
  }));
  return { response, body: await response.json() };
}
const grantInput = f => ({ root: f.root, name: 'Gemini project', allow: ['src/main.ts', 'package.json'], expiresInHours: 24 });

async function assertRotationRejected(f, created) {
  const before = await getGrant(f.stateDir, created.id);
  const result = await request(f.admin, 'rotate', { body: { id: created.id } });
  assert.equal(result.response.status, 400);
  assert.deepEqual(await getGrant(f.stateDir, created.id), before, 'failed rotation preserves existing authorization metadata');
  assert.equal((await listGrants(f.stateDir)).length, 1, 'failed rotation leaves no newly widened grant');
}

test('admin browses a real project with the same sensitive-file and link exclusions', async t => {
  const f = await fixture(t);
  const top = await request(f.admin, 'browse', { body: { root: f.root } });
  assert.equal(top.response.status, 200);
  assert.equal(top.body.root, f.root);
  assert.equal(top.body.path, '.');
  assert.deepEqual(top.body.entries.map(entry => entry.path).sort(), ['package.json', 'src']);
  const src = await request(f.admin, 'browse', { body: { root: f.root, path: 'src', offset: 0 } });
  assert.equal(src.response.status, 200);
  assert.deepEqual(src.body.entries.map(entry => [entry.path, entry.type]), [['src/main.ts', 'file']]);
  for (const body of [{ root: f.root, path: '../other' }, { root: f.root, path: '.git' }, { root: f.root, path: 'alias-dir' },
    { root: f.root, path: '/etc' }, { root: f.root, offset: -1 }, { root: f.root, offset: 0.5 }, { root: f.stateDir },
    { root: f.base }, { root: '/' }, { root: 'relative' }]) {
    assert.equal((await request(f.admin, 'browse', { body })).response.status, 400, JSON.stringify(body));
  }
  assert.equal((await listGrants(f.stateDir)).length, 0);
});

test('admin creates Gemini httpUrl and Bearer configuration while status and grant lists hide credentials', async t => {
  const f = await fixture(t);
  const { response, body: created } = await request(f.admin, 'grants', { body: grantInput(f) });
  assert.equal(response.status, 200);
  assert.match(created.id, /^[A-Za-z0-9_-]{43}$/);
  assert.match(created.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(created.url, f.defaultOrigin + MCP_PATH + '/' + created.id);
  assert.deepEqual(created.geminiConfig, { mcpServers: { 'dsh-project': {
    httpUrl: created.url, headers: { Authorization: 'Bearer ' + created.token }
  } } });
  assert.deepEqual(created.genericConfig, { mcpServers: { 'dsh-project': {
    type: 'http', url: created.url, headers: { Authorization: 'Bearer ' + created.token }
  } } });
  assert.equal(created.chatgpt.url, created.url);
  assert.equal(created.chatgpt.authentication, 'oauth2.1');
  assert.equal(created.chatgpt.dynamicClientRegistration, true);
  assert.deepEqual(created.chatgpt.retrievalTools, ['search', 'fetch']);
  assert.equal(created.chatgpt.httpsConfigured, false);
  const capabilities = await f.admin.status();
  assert.deepEqual(capabilities.chatgpt.retrievalTools, ['search', 'fetch']);
  assert.ok(capabilities.capabilities.includes('search') && capabilities.capabilities.includes('fetch'));
  const grant = await authenticate(f.stateDir, created.id, created.token);
  assert.ok(grant);
  assert.deepEqual(grant.allowTypes, ['file', 'file']);
  const status = await request(f.admin, 'status', { method: 'GET' });
  const listing = await request(f.admin, 'grants', { method: 'GET' });
  assert.equal(status.response.status, 200);
  assert.equal(status.body.transport, 'streamable-http');
  assert.deepEqual(status.body.workspaces, f.workspaces);
  assert.equal(listing.response.status, 200);
  assert.equal(listing.body.grants.length, 1);
  assert.equal(listing.body.grants[0].url, created.url);
  assert.deepEqual(listing.body.grants[0].allow, grantInput(f).allow);
  for (const result of [status, listing]) {
    const serialized = JSON.stringify(result.body);
    assert.ok(!serialized.includes(created.token));
    assert.ok(!serialized.includes('tokenHash'));
    assert.ok(!serialized.includes('Authorization'));
    assert.equal(result.response.headers.get('cache-control'), 'no-store');
    assert.equal(result.response.headers.get('x-content-type-options'), 'nosniff');
  }
  const stored = JSON.parse(await readFile(path.join(f.stateDir, created.id + '.json'), 'utf8'));
  assert.equal(Object.hasOwn(stored, 'token'), false);
  assert.ok(!JSON.stringify(stored).includes(created.token));
  assert.match(stored.tokenHash, /^[a-f0-9]{64}$/);
});

test('admin saves and reloads public origin without paths, credentials, queries or fragments', async t => {
  const f = await fixture(t);
  const publicOrigin = 'https://mcp.example.test:8443';
  const saved = await request(f.admin, 'settings', { method: 'PUT', body: { publicOrigin: '  ' + publicOrigin + '/  ' } });
  assert.equal(saved.response.status, 200);
  assert.equal(saved.body.publicOrigin, publicOrigin);
  assert.equal(saved.body.effectiveOrigin, publicOrigin);
  assert.equal(saved.body.security, 'https');
  assert.deepEqual(f.admin.allowedHosts.sort(), ['127.0.0.1:3080', 'mcp.example.test:8443']);
  const filename = path.join(f.stateDir, 'plugin-settings.json');
  assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), { version: 1, publicOrigin });
  assert.equal((await stat(filename)).mode & 0o777, 0o600);
  const restarted = new ProjectReadonlyAdmin(f.options);
  await restarted.init();
  assert.equal(restarted.origin, publicOrigin);
  const created = await restarted.create(grantInput(f));
  assert.equal(created.url, publicOrigin + MCP_PATH + '/' + created.id);
  for (const bad of ['https://mcp.example.test/mcp', 'https://mcp.example.test/?token=secret', 'https://mcp.example.test/#secret',
    'https://user:password@mcp.example.test', 'https://user@mcp.example.test', 'file:///tmp/project',
    'javascript:alert(1)', 'mcp.example.test', 'Bearer abc', 12, null]) {
    const result = await request(restarted, 'settings', { method: 'PUT', body: { publicOrigin: bad } });
    assert.equal(result.response.status, 400, JSON.stringify(bad));
    assert.equal(restarted.origin, publicOrigin);
    assert.deepEqual(JSON.parse(await readFile(filename, 'utf8')), { version: 1, publicOrigin });
  }
  const reset = await request(restarted, 'settings', { method: 'PUT', body: { publicOrigin: '' } });
  assert.equal(reset.response.status, 200);
  assert.equal(reset.body.effectiveOrigin, f.defaultOrigin);
  const resetAdmin = new ProjectReadonlyAdmin(f.options);
  await resetAdmin.init();
  assert.equal(resetAdmin.origin, f.defaultOrigin);
});

test('admin request rejects missing operation headers, cross-site requests and unknown input keys', async t => {
  const f = await fixture(t);
  for (const [action, method, body] of [['grants', 'POST', grantInput(f)], ['browse', 'POST', { root: f.root }],
    ['settings', 'PUT', { publicOrigin: 'https://mcp.example.test' }], ['rotate', 'POST', { id: 'A'.repeat(43) }], ['revoke', 'POST', { id: 'A'.repeat(43) }]]) {
    assert.equal((await request(f.admin, action, { method, body, operationHeader: false })).response.status, 403, action);
    assert.equal((await request(f.admin, action, { method, body, headers: { 'Sec-Fetch-Site': 'cross-site' } })).response.status, 403, action);
  }
  assert.equal((await request(f.admin, 'status', { method: 'GET', headers: { 'Sec-Fetch-Site': 'cross-site' } })).response.status, 403);
  for (const [action, method, body] of [['grants', 'POST', { ...grantInput(f), baseUrl: 'https://attacker.test' }],
    ['browse', 'POST', { root: f.root, projectId: 'another-project' }],
    ['settings', 'PUT', { publicOrigin: 'https://mcp.example.test', token: 'extra' }],
    ['rotate', 'POST', { id: 'A'.repeat(43), allow: ['.'] }], ['revoke', 'POST', { id: 'A'.repeat(43), root: f.root }]]) {
    assert.equal((await request(f.admin, action, { method, body })).response.status, 400, action);
  }
  assert.equal((await request(f.admin, 'unknown', { body: {} })).response.status, 404);
  assert.equal((await request(f.admin, 'grants', { body: grantInput(f), headers: { 'Content-Type': 'text/plain' } })).response.status, 415);
  assert.equal((await request(f.admin, 'grants', { body: [] })).response.status, 400);
  assert.equal((await request(f.admin, 'grants', { body: { ...grantInput(f), allow: [] } })).response.status, 400);
  assert.equal((await request(f.admin, 'settings', { method: 'PUT', body: { publicOrigin: 'x'.repeat(17000) } })).response.status, 413);
  assert.equal((await listGrants(f.stateDir)).length, 0);
  assert.equal(f.admin.origin, f.defaultOrigin);
});

test('admin rotation invalidates old credentials, preserves remaining expiry and supports revoke', async t => {
  const f = await fixture(t);
  const created = await f.admin.create(grantInput(f));
  const filename = path.join(f.stateDir, created.id + '.json');
  const stored = JSON.parse(await readFile(filename, 'utf8'));
  stored.expiresAt = new Date(Date.now() + 15 * 60000).toISOString();
  await writeFile(filename, JSON.stringify(stored));
  const before = await getGrant(f.stateDir, created.id);
  const result = await request(f.admin, 'rotate', { body: { id: created.id } });
  assert.equal(result.response.status, 200);
  const rotated = result.body;
  assert.notEqual(rotated.id, created.id);
  assert.notEqual(rotated.token, created.token);
  assert.equal(await authenticate(f.stateDir, created.id, created.token), null);
  assert.equal(await authenticate(f.stateDir, rotated.id, created.token), null);
  assert.equal(await getGrant(f.stateDir, created.id), null);
  const current = await authenticate(f.stateDir, rotated.id, rotated.token);
  assert.ok(current);
  assert.deepEqual(current.allow, before.allow);
  assert.deepEqual(current.allowTypes, before.allowTypes);
  assert.equal(current.rootIno, before.rootIno);
  assert.equal(current.rootDev, before.rootDev);
  assert.equal(current.name, before.name);
  // Millisecond rounding must not reset the remaining 15 minutes to the original 24 hours.
  assert.ok(Math.abs(Date.parse(current.expiresAt) - Date.parse(before.expiresAt)) <= 50);
  assert.equal(rotated.geminiConfig.mcpServers['dsh-project'].headers.Authorization, 'Bearer ' + rotated.token);
  assert.equal((await listGrants(f.stateDir)).length, 1);
  const revoked = await request(f.admin, 'revoke', { body: { id: rotated.id } });
  assert.equal(revoked.response.status, 200);
  assert.deepEqual(revoked.body, { revoked: true, id: rotated.id });
  assert.equal(await authenticate(f.stateDir, rotated.id, rotated.token), null);
  assert.equal((await listGrants(f.stateDir)).length, 0);
  assert.equal((await request(f.admin, 'revoke', { body: { id: rotated.id } })).response.status, 404);
  assert.equal((await request(f.admin, 'rotate', { body: { id: rotated.id } })).response.status, 404);
});

test('admin rotation rejects an exact file scope replaced by a directory', async t => {
  const f = await fixture(t);
  const created = await f.admin.create({ ...grantInput(f), allow: ['src/main.ts'] });
  await rename(path.join(f.root, 'src/main.ts'), path.join(f.root, 'src/old-main.ts'));
  await mkdir(path.join(f.root, 'src/main.ts'));
  await writeFile(path.join(f.root, 'src/main.ts/new-child.txt'), 'MUST-NOT-BE-SHARED');
  await assertRotationRejected(f, created);
});

test('admin rotation rejects a directory scope replaced by a file', async t => {
  const f = await fixture(t);
  const created = await f.admin.create({ ...grantInput(f), allow: ['src'] });
  await rename(path.join(f.root, 'src'), path.join(f.root, 'old-src'));
  await writeFile(path.join(f.root, 'src'), 'REPLACEMENT-FILE');
  await assertRotationRejected(f, created);
});

test('admin rotation rejects a project root with changed inode identity', async t => {
  const f = await fixture(t);
  const created = await f.admin.create({ ...grantInput(f), allow: ['.'] });
  await rename(f.root, path.join(f.base, 'old-project'));
  await mkdir(f.root);
  await writeFile(path.join(f.root, 'new.txt'), 'REPLACEMENT-PROJECT');
  await assertRotationRejected(f, created);
});

test('admin rotation rejects expired authorization without generating a new grant', async t => {
  const f = await fixture(t);
  const created = await f.admin.create(grantInput(f));
  const filename = path.join(f.stateDir, created.id + '.json');
  const stored = JSON.parse(await readFile(filename, 'utf8'));
  stored.expiresAt = new Date(Date.now() - 1000).toISOString();
  await writeFile(filename, JSON.stringify(stored));
  assert.equal((await request(f.admin, 'rotate', { body: { id: created.id } })).response.status, 404);
  assert.equal((await listGrants(f.stateDir)).length, 1);
  assert.ok(await getGrant(f.stateDir, created.id));
});
