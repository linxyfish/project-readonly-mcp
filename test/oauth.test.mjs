import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, stat } from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../src/server.mjs';
import { createGrant, revokeGrant } from '../src/store.mjs';

const callback = 'https://oauth-redirect.googleusercontent.com/r/oauth-test';
const random = () => randomBytes(32).toString('base64url');
const challenge = verifier => createHash('sha256').update(verifier).digest('base64url');
async function fixture(t, options = {}) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'readonly-oauth-test-'));
  const stateDir = path.join(base, 'state'), root = path.join(base, 'project');
  await mkdir(root); await writeFile(path.join(root, 'hello.txt'), 'read-only fixture');
  const a = await createGrant({ stateDir, root, name: options.name ?? 'Project A', permission: options.permission });
  const b = await createGrant({ stateDir, root, name: 'Project B' });
  let server;
  const f = { base, stateDir, root, a, b, publicOrigin: options.publicOrigin };
  f.stop = async () => { if (!server) return; const old = server; server = undefined; old.closeAllConnections(); await new Promise(resolve => old.close(resolve)); };
  f.start = async () => { server = await startServer({ stateDir, port: 0, publicOrigin: f.publicOrigin, audit: () => {} }); f.origin = 'http://127.0.0.1:' + server.address().port; f.resource = (f.publicOrigin ?? f.origin) + '/mcp/' + a.id; };
  t.after(async () => { await f.stop(); assert.ok(base.startsWith(path.join(os.tmpdir(), 'readonly-oauth-test-'))); await rm(base, { recursive: true, force: true }); });
  await f.start(); return f;
}
async function form(f, endpoint, values, headers = {}) {
  return fetch(f.origin + endpoint, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(values) });
}
async function register(f, method, extra = {}) {
  const input = { redirect_uris: [callback], client_name: 'OAuth test', ...extra };
  if (method !== undefined) input.token_endpoint_auth_method = method;
  const res = await fetch(f.origin + '/oauth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  assert.equal(res.status, 201, await res.clone().text());
  return res.json();
}
function authorizationParams(f, client, overrides = {}) {
  const verifier = random();
  const values = { client_id: client.client_id, redirect_uri: callback, response_type: 'code', scope: 'project:read', state: 'state + & = /', resource: f.resource, code_challenge: challenge(verifier), code_challenge_method: 'S256', ...overrides };
  for (const key of Object.keys(values)) if (values[key] === undefined) delete values[key];
  return { verifier, values };
}
async function consent(f, client, overrides = {}) {
  const auth = authorizationParams(f, client, overrides);
  const res = await fetch(f.origin + '/oauth/authorize?' + new URLSearchParams(auth.values), { redirect: 'manual' });
  const html = await res.text(); assert.equal(res.status, 200, html);
  const transaction = /name="transaction" value="([A-Za-z0-9_-]{43})"/.exec(html)?.[1];
  assert.ok(transaction, 'consent page contains a random transaction');
  return { ...auth, transaction, html, headers: res.headers };
}
async function approve(f, auth, credential = f.a.token, extra = {}, headers = {}) {
  return form(f, '/oauth/approve', { transaction: auth.transaction, decision: 'allow', credential, ...extra }, headers);
}
async function codeFor(f, client, overrides = {}) {
  const auth = await consent(f, client, overrides); const res = await approve(f, auth);
  assert.equal(res.status, 302, await res.clone().text());
  const location = new URL(res.headers.get('location'));
  assert.equal(location.origin + location.pathname, auth.values.redirect_uri); assert.equal(location.searchParams.get('state'), auth.values.state);
  assert.ok(location.searchParams.get('code'));
  assert.equal(location.searchParams.get('iss'), (f.publicOrigin ?? f.origin) + '/oauth');
  return { ...auth, code: location.searchParams.get('code') };
}
function credentials(client, method = client.token_endpoint_auth_method) {
  if (method === 'client_secret_basic') return { fields: {}, headers: { Authorization: 'Basic ' + Buffer.from(encodeURIComponent(client.client_id) + ':' + encodeURIComponent(client.client_secret)).toString('base64') } };
  return { fields: { client_id: client.client_id, ...(method === 'client_secret_post' ? { client_secret: client.client_secret } : {}) }, headers: {} };
}
async function token(f, client, values, method) {
  const auth = credentials(client, method);
  const res = await form(f, '/oauth/token', { ...auth.fields, ...values }, auth.headers);
  return { status: res.status, body: await res.json(), headers: res.headers };
}
async function exchange(f, client, code, overrides = {}) {
  return token(f, client, { grant_type: 'authorization_code', code: code.code, redirect_uri: code.values?.redirect_uri ?? callback, code_verifier: code.verifier, resource: f.resource, ...overrides });
}
async function issued(f, client, overrides = {}, expectedScope = 'project:read') {
  const result = await exchange(f, client, await codeFor(f, client, overrides));
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.match(result.body.access_token, /^[A-Za-z0-9_-]{43}$/); assert.match(result.body.refresh_token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(result.body.token_type, 'Bearer'); assert.equal(result.body.scope, expectedScope);
  assert.ok(result.body.expires_in > 0 && result.body.expires_in <= 3600);
  assert.equal(result.headers.get('cache-control'), 'no-store'); return result.body;
}
async function mcp(f, tokenValue, id = f.a.id, method = 'initialize', params = { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'oauth-test', version: '1' } }) {
  const res = await fetch(f.origin + '/mcp/' + id, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(tokenValue ? { Authorization: 'Bearer ' + tokenValue } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  return { status: res.status, body: await res.json(), headers: res.headers };
}

async function assertReadOnlyAccess(f, accessToken) {
  const listed = await mcp(f, accessToken, f.a.id, 'tools/list', {});
  assert.equal(listed.status, 200); assert.equal(listed.body.result.tools.length, 7);
  assert.ok(listed.body.result.tools.every(tool => !['write_file', 'edit_file'].includes(tool.name)));
  const before = await readFile(path.join(f.root, 'hello.txt'), 'utf8');
  for (const [name, args] of [
    ['write_file', { path: 'forbidden.txt', content: 'must not be written', expected_sha256: '' }],
    ['edit_file', { path: 'hello.txt', old_text: before, new_text: 'must not be edited', expected_sha256: createHash('sha256').update(before).digest('hex') }]
  ]) {
    const denied = await mcp(f, accessToken, f.a.id, 'tools/call', { name, arguments: args });
    assert.equal(denied.status, 200); assert.equal(denied.body.result.isError, true);
    assert.equal(denied.body.result.content[0].text, 'TOOL_NOT_ALLOWED');
  }
  assert.equal(await readFile(path.join(f.root, 'hello.txt'), 'utf8'), before);
  await assert.rejects(readFile(path.join(f.root, 'forbidden.txt')), { code: 'ENOENT' });
}

for (const redirect_uri of [callback, 'https://chatgpt.com/connector/oauth/permission-test']) {
  for (const [label, scope, expectedScope] of [
    ['omitted scope defaults to grant permissions', undefined, 'project:read project:write'],
    ['explicit read scope limits a read-write grant', 'project:read', 'project:read'],
    ['explicit read and write scopes permit writes', 'project:read project:write', 'project:read project:write']
  ]) test(new URL(redirect_uri).hostname + ': ' + label, async t => {
    const f = await fixture(t, { permission: 'read-write' });
    const metadata = await (await fetch(f.origin + '/.well-known/oauth-protected-resource/mcp/' + f.a.id)).json();
    assert.deepEqual(metadata.scopes_supported, ['project:read', 'project:write']);
    assert.match((await mcp(f)).headers.get('www-authenticate'), /scope="project:read project:write"/);
    const client = await register(f, 'none', { redirect_uris: [redirect_uri] });
    const auth = await consent(f, client, { redirect_uri, scope });
    assert.equal(Object.hasOwn(auth.values, 'scope'), scope !== undefined);
    assert.match(auth.html, expectedScope === 'project:read' ? /Allow read-only access/ : /Allow read-write access/);
    const formAction = auth.headers.get('content-security-policy').split(';').find(part => part.trim().startsWith('form-action ')).trim().split(' ').slice(1);
    assert.deepEqual(formAction, ["'self'", new URL(redirect_uri).origin]);
    const response = await approve(f, auth); assert.equal(response.status, 302);
    const location = new URL(response.headers.get('location'));
    assert.equal(location.origin + location.pathname, redirect_uri);
    assert.equal(location.searchParams.get('state'), auth.values.state);
    assert.equal(location.searchParams.get('iss'), f.origin + '/oauth');
    const exchanged = await exchange(f, client, { ...auth, code: location.searchParams.get('code') });
    assert.equal(exchanged.status, 200, JSON.stringify(exchanged.body)); assert.equal(exchanged.body.scope, expectedScope);
    const accessToken = exchanged.body.access_token;
    assert.equal((await mcp(f, accessToken, f.b.id)).status, 401);
    if (expectedScope === 'project:read') return assertReadOnlyAccess(f, accessToken);
    const listed = await mcp(f, accessToken, f.a.id, 'tools/list', {});
    assert.equal(listed.body.result.tools.length, 9);
    assert.deepEqual(listed.body.result.tools.filter(tool => ['write_file', 'edit_file'].includes(tool.name)).map(tool => tool.name), ['write_file', 'edit_file']);
    const read = await mcp(f, accessToken, f.a.id, 'tools/call', { name: 'read_file', arguments: { path: 'hello.txt' } });
    const written = await mcp(f, accessToken, f.a.id, 'tools/call', { name: 'write_file', arguments: { path: 'hello.txt', content: 'OAuth write succeeded', expected_sha256: read.body.result.structuredContent.sha256 } });
    assert.equal(written.body.result.isError, undefined, JSON.stringify(written.body));
    assert.equal(await readFile(path.join(f.root, 'hello.txt'), 'utf8'), 'OAuth write succeeded');
    const edited = await mcp(f, accessToken, f.a.id, 'tools/call', { name: 'edit_file', arguments: { path: 'hello.txt', old_text: 'write', new_text: 'edit', expected_sha256: written.body.result.structuredContent.sha256 } });
    assert.equal(edited.body.result.isError, undefined, JSON.stringify(edited.body));
    assert.equal(await readFile(path.join(f.root, 'hello.txt'), 'utf8'), 'OAuth edit succeeded');
    const created = await mcp(f, accessToken, f.a.id, 'tools/call', { name: 'write_file', arguments: { path: 'created.txt', content: 'new OAuth file', expected_sha256: '' } });
    assert.equal(created.body.result.isError, undefined, JSON.stringify(created.body));
    assert.equal(created.body.result.structuredContent.created, true);
    assert.equal(await readFile(path.join(f.root, 'created.txt'), 'utf8'), 'new OAuth file');
  });
}

test('read-only grants reject write scope for Google and ChatGPT callbacks', async t => {
  const f = await fixture(t);
  for (const redirect_uri of [callback, 'https://chatgpt.com/connector/oauth/permission-test']) {
    const client = await register(f, 'none', { redirect_uris: [redirect_uri] });
    for (const scope of ['project:write', 'project:read project:write']) {
      const auth = authorizationParams(f, client, { redirect_uri, scope });
      const response = await fetch(f.origin + '/oauth/authorize?' + new URLSearchParams(auth.values), { redirect: 'manual' });
      assert.equal(response.status, 400); assert.equal(response.headers.get('location'), null);
      assert.equal((await response.json()).error, 'invalid_scope');
    }
  }
  const metadata = await (await fetch(f.origin + '/.well-known/oauth-protected-resource/mcp/' + f.a.id)).json();
  assert.deepEqual(metadata.scopes_supported, ['project:read']);
});

for (const method of ['none', 'client_secret_basic', 'client_secret_post']) test(method + ' refresh never escalates scope and persists read-only downgrade', async t => {
  const f = await fixture(t, { permission: 'read-write', publicOrigin: 'https://mcp.example.test' });
  const client = await register(f, method), readOnly = await issued(f, client);
  const refresh = (refreshToken, scope) => token(f, client, { grant_type: 'refresh_token', refresh_token: refreshToken, resource: f.resource, ...(scope === undefined ? {} : { scope }) });
  const forbidden = await refresh(readOnly.refresh_token, 'project:read project:write');
  assert.equal(forbidden.status, 400); assert.equal(forbidden.body.error, 'invalid_scope'); assert.equal(forbidden.body.access_token, undefined);
  const stillRead = await refresh(readOnly.refresh_token);
  assert.equal(stillRead.status, 200); assert.equal(stillRead.body.scope, 'project:read');
  await assertReadOnlyAccess(f, stillRead.body.access_token);
  const full = await issued(f, client, { scope: 'project:read project:write' }, 'project:read project:write');
  const retained = await refresh(full.refresh_token);
  assert.equal(retained.status, 200); assert.equal(retained.body.scope, 'project:read project:write');
  assert.equal((await mcp(f, retained.body.access_token, f.a.id, 'tools/list', {})).body.result.tools.length, 9);
  const reduced = await refresh(retained.body.refresh_token, 'project:read');
  assert.equal(reduced.status, 200); assert.equal(reduced.body.scope, 'project:read');
  await assertReadOnlyAccess(f, reduced.body.access_token);
  if (method === 'none') assert.notEqual(reduced.body.refresh_token, retained.body.refresh_token);
  else assert.equal(reduced.body.refresh_token, retained.body.refresh_token);
  await f.stop(); await f.start();
  const reescalation = await refresh(reduced.body.refresh_token, 'project:read project:write');
  assert.equal(reescalation.status, 400); assert.equal(reescalation.body.error, 'invalid_scope');
  const persisted = await refresh(reduced.body.refresh_token);
  assert.equal(persisted.status, 200); assert.equal(persisted.body.scope, 'project:read');
  await assertReadOnlyAccess(f, persisted.body.access_token);
});

for (const method of ['none', 'client_secret_basic']) test(method + ' legacy access and refresh records without scope remain read-only on a read-write grant', async t => {
  const f = await fixture(t, { permission: 'read-write', publicOrigin: 'https://mcp.example.test' });
  const client = await register(f, method), full = await issued(f, client, { scope: 'project:read project:write' }, 'project:read project:write');
  await f.stop();
  const file = path.join(f.stateDir, 'oauth-state.json'), data = JSON.parse(await readFile(file, 'utf8'));
  for (const table of ['access', 'refresh']) for (const [, record] of data[table]) delete record.scope;
  await writeFile(file, JSON.stringify(data));
  await f.start();
  await assertReadOnlyAccess(f, full.access_token);
  const forbidden = await token(f, client, { grant_type: 'refresh_token', refresh_token: full.refresh_token, resource: f.resource, scope: 'project:read project:write' });
  assert.equal(forbidden.status, 400); assert.equal(forbidden.body.error, 'invalid_scope');
  const refreshed = await token(f, client, { grant_type: 'refresh_token', refresh_token: full.refresh_token, resource: f.resource });
  assert.equal(refreshed.status, 200); assert.equal(refreshed.body.scope, 'project:read');
  await assertReadOnlyAccess(f, refreshed.body.access_token);
});

test('OAuth metadata advertises S256, auth-code, DCR and Google path aliases', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' });
  const missing = await mcp(f); assert.equal(missing.status, 401);
  assert.equal(missing.headers.get('www-authenticate'), 'Bearer resource_metadata="https://mcp.example.test/.well-known/oauth-protected-resource/mcp/' + f.a.id + '", scope="project:read"');
  const resource = await (await fetch(f.origin + '/.well-known/oauth-protected-resource/mcp/' + f.a.id)).json();
  assert.equal(resource.resource, f.resource); assert.deepEqual(resource.authorization_servers, ['https://mcp.example.test/oauth']); assert.deepEqual(resource.bearer_methods_supported, ['header']);
  const aliases = ['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/oauth', '/oauth/.well-known/oauth-authorization-server', '/.well-known/openid-configuration', '/.well-known/openid-configuration/oauth', '/oauth/.well-known/openid-configuration'];
  let previous;
  for (const alias of aliases) {
    const response = await fetch(f.origin + alias); assert.equal(response.status, 200, alias);
    const data = await response.json(); if (previous) assert.deepEqual(data, previous); previous = data;
    assert.equal(data.issuer, 'https://mcp.example.test/oauth'); assert.equal(data.registration_endpoint, data.issuer + '/register'); assert.equal(data.authorization_endpoint, data.issuer + '/authorize'); assert.equal(data.token_endpoint, data.issuer + '/token');
    assert.equal(data.authorization_response_iss_parameter_supported, true);
    assert.deepEqual(data.code_challenge_methods_supported, ['S256']); assert.ok(data.response_types_supported.includes('code')); assert.deepEqual(data.token_endpoint_auth_methods_supported, ['client_secret_basic', 'client_secret_post', 'none']);
  }
});

for (const method of [undefined, 'none', 'client_secret_post']) test('DCR and complete authorization using ' + (method ?? 'default basic'), async t => {
  const f = await fixture(t); const client = await register(f, method);
  assert.equal(client.token_endpoint_auth_method, method ?? 'client_secret_basic'); assert.deepEqual(client.redirect_uris, [callback]); assert.deepEqual(client.response_types, ['code']);
  if (method === 'none') assert.equal(client.client_secret, undefined); else { assert.match(client.client_secret, /^[A-Za-z0-9_-]{43}$/); assert.equal(client.client_secret_expires_at, 0); }
  const tokens = await issued(f, client); const response = await mcp(f, tokens.access_token); assert.equal(response.status, 200); assert.equal(response.body.result.protocolVersion, '2025-11-25');
  assert.equal((await mcp(f, tokens.access_token, f.a.id, 'tools/list', {})).body.result.tools.length, 7);
  assert.equal((await mcp(f, tokens.access_token, f.b.id)).status, 401);
});

test('ChatGPT DCR callback supports search/fetch and issuer-bound consent', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' });
  for (const redirect_uri of ['https://chatgpt.com/connector_platform_oauth_redirect', 'https://chatgpt.com/connector/oauth/example-callback']) {
    const client = await register(f, 'none', { client_name: 'ChatGPT', redirect_uris: [redirect_uri] });
    const auth = await consent(f, client, { redirect_uri });
    const response = await approve(f, auth), location = new URL(response.headers.get('location'));
    assert.equal(location.origin + location.pathname, redirect_uri);
    assert.equal(location.searchParams.get('iss'), 'https://mcp.example.test/oauth');
    const exchanged = await exchange(f, client, { ...auth, code: location.searchParams.get('code') }, { redirect_uri });
    assert.equal(exchanged.status, 200);
    const searched = await mcp(f, exchanged.body.access_token, f.a.id, 'tools/call', { name: 'search', arguments: { query: 'fixture' } });
    assert.equal(searched.body.result.isError, undefined);
    const result = searched.body.result.structuredContent.results[0]; assert.ok(result);
    const fetched = await mcp(f, exchanged.body.access_token, f.a.id, 'tools/call', { name: 'fetch', arguments: { id: result.id } });
    assert.equal(fetched.body.result.structuredContent.text, 'read-only fixture');
    assert.equal(fetched.body.result.structuredContent.url, result.url);
    assert.equal((await mcp(f, exchanged.body.access_token, f.b.id)).status, 401);
  }
});

test('DCR rejects unsafe redirect URIs and unsupported metadata', async t => {
  const f = await fixture(t);
  for (const input of [{ redirect_uris: ['http://remote.example/cb'] }, { redirect_uris: ['https://example.test/cb#fragment'] }, { redirect_uris: ['https://user:password@example.test/cb'] }, { redirect_uris: ['https://example.test;object-src/cb'] }, { redirect_uris: ["https://example.test'unsafe/cb"] }, { redirect_uris: [] }, { redirect_uris: [callback], token_endpoint_auth_method: 'bogus' }, { redirect_uris: [callback], grant_types: ['password'] }, { redirect_uris: [callback], response_types: ['token'] }]) {
    const res = await fetch(f.origin + '/oauth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }); assert.equal(res.status, 400); assert.equal(res.headers.get('location'), null);
  }
});

test('authorize rejects missing S256, invalid resource, scope and nonexact redirect', async t => {
  const f = await fixture(t); const client = await register(f, 'none');
  for (const overrides of [{ code_challenge_method: 'plain' }, { code_challenge: 'invalid' }, { resource: 'https://evil.test/mcp/' + f.a.id }, { resource: f.resource + '/' }, { scope: 'project:write' }, { redirect_uri: callback + '/extra' }]) {
    const auth = authorizationParams(f, client, overrides); const res = await fetch(f.origin + '/oauth/authorize?' + new URLSearchParams(auth.values), { redirect: 'manual' }); assert.equal(res.status, 400); assert.equal(res.headers.get('location'), null);
  }
  const values = new URLSearchParams(authorizationParams(f, client).values); values.append('resource', f.resource);
  assert.equal((await fetch(f.origin + '/oauth/authorize?' + values)).status, 400);
});

test('authorization requires the project credential, permits correction and finalizes only once', async t => {
  const f = await fixture(t); const client = await register(f, 'none');
  for (const credential of ['', f.b.token, random()]) {
    const auth = await consent(f, client), rejected = await approve(f, auth, credential);
    assert.equal(rejected.status, 403); assert.match((await rejected.json()).error_description, /credential/i);
    assert.equal((await approve(f, auth)).status, 302);
    assert.equal((await approve(f, auth)).status, 400);
  }
  const auth = await consent(f, client); const res = await approve(f, auth); assert.equal(res.status, 302); assert.equal((await approve(f, auth)).status, 400);
  const deny = await consent(f, client); const denied = await approve(f, deny, '', { decision: 'deny' }); assert.equal(denied.status, 302);
  assert.equal((await approve(f, deny, '', { decision: 'deny' })).status, 400);
  const redirect = new URL(denied.headers.get('location')); assert.equal(redirect.searchParams.get('iss'), f.origin + '/oauth'); assert.equal(redirect.searchParams.get('error'), 'access_denied'); assert.equal(redirect.searchParams.get('state'), deny.values.state); assert.equal(redirect.searchParams.has('code'), false);
});

test('PKCE, resource and redirect binding failures never issue tokens; codes cannot replay', async t => {
  const f = await fixture(t); const client = await register(f, 'none');
  for (const overrides of [{ code_verifier: random() }, { redirect_uri: callback + '?changed=1' }, { resource: f.origin + '/mcp/' + f.b.id }, { resource: '' }, { scope: 'project:write' }]) {
    const result = await exchange(f, client, await codeFor(f, client), overrides); assert.equal(result.status, 400); assert.equal(result.body.access_token, undefined);
  }
  const code = await codeFor(f, client); assert.equal((await exchange(f, client, code)).status, 200); assert.equal((await exchange(f, client, code)).body.error, 'invalid_grant');
  const code2 = await codeFor(f, client), other = await register(f, 'none'); assert.equal((await exchange(f, other, code2)).body.error, 'invalid_grant');
});

test('token endpoint enforces each registered client authentication method', async t => {
  const f = await fixture(t);
  for (const method of ['client_secret_basic', 'client_secret_post', 'none']) {
    const client = await register(f, method); const code = await codeFor(f, client);
    const values = { grant_type: 'authorization_code', code: code.code, code_verifier: code.verifier, redirect_uri: callback, resource: f.resource };
    const wrong = method === 'client_secret_basic' ? 'client_secret_post' : 'client_secret_basic';
    const result = await token(f, client, values, wrong); assert.equal(result.status, 401); assert.equal(result.body.error, 'invalid_client');
    assert.equal((await exchange(f, client, code)).status, 200);
  }
});

test('public refresh rotates and confidential refresh remains stable with resource/client binding', async t => {
  const f = await fixture(t);
  for (const method of ['none', 'client_secret_basic', 'client_secret_post']) {
    const client = await register(f, method), tokens = await issued(f, client);
    const wrongResource = await token(f, client, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, resource: f.origin + '/mcp/' + f.b.id }); assert.equal(wrongResource.status, 400);
    // Invalid resource requests must not consume a legitimate refresh credential.
    const fresh = tokens;
    const values = { grant_type: 'refresh_token', refresh_token: fresh.refresh_token, resource: f.resource };
    const refreshed = await token(f, client, values); assert.equal(refreshed.status, 200); assert.notEqual(refreshed.body.access_token, fresh.access_token);
    if (method === 'none') { assert.notEqual(refreshed.body.refresh_token, fresh.refresh_token); assert.equal((await token(f, client, values)).body.error, 'invalid_grant'); } else { assert.equal(refreshed.body.refresh_token, fresh.refresh_token); assert.equal((await token(f, client, values)).status, 200); }
    const other = await register(f, method); const crossed = await token(f, other, { ...values, refresh_token: refreshed.body.refresh_token }); assert.equal(crossed.body.error, 'invalid_grant');
  }
});

test('OAuth clients and hashed tokens survive restart with a fixed public resource origin', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' });
  const client = await register(f), tokens = await issued(f, client), publicClient = await register(f, 'none'), publicTokens = await issued(f, publicClient);
  const before = await readFile(path.join(f.stateDir, 'oauth-state.json'), 'utf8');
  for (const value of [client.client_secret, tokens.access_token, tokens.refresh_token, publicTokens.access_token, f.a.token]) assert.equal(before.includes(value), false);
  assert.equal((await stat(path.join(f.stateDir, 'oauth-state.json'))).mode & 0o777, 0o600);
  await f.stop(); await f.start(); assert.equal((await mcp(f, tokens.access_token)).status, 200); assert.equal((await mcp(f, publicTokens.access_token)).status, 200);
  for (const [c, ts] of [[client, tokens], [publicClient, publicTokens]]) assert.equal((await token(f, c, { grant_type: 'refresh_token', refresh_token: ts.refresh_token, resource: f.resource })).status, 200);
  assert.equal((await issued(f, client)).scope, 'project:read');
});

test('consent and authorization codes survive restart and remain single use on disk', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' });
  const client = await register(f, 'none'), auth = await consent(f, client);
  const snapshot = await readFile(path.join(f.stateDir, 'oauth-state.json'), 'utf8');
  assert.equal(snapshot.includes(auth.transaction), false); assert.equal(snapshot.includes(f.a.token), false);
  assert.equal(JSON.parse(snapshot).pending.length, 1);
  await f.stop(); await f.start();
  assert.equal((await approve(f, auth, f.b.token)).status, 403);
  const approved = await approve(f, auth); assert.equal(approved.status, 302);
  const code = { ...auth, code: new URL(approved.headers.get('location')).searchParams.get('code') };
  const saved = await readFile(path.join(f.stateDir, 'oauth-state.json'), 'utf8');
  assert.equal(saved.includes(code.code), false); assert.equal(saved.includes(f.a.token), false);
  assert.equal(JSON.parse(saved).pending.length, 0); assert.equal(JSON.parse(saved).codes.length, 1);
  await f.stop(); await f.start();
  assert.equal((await approve(f, auth)).status, 400);
  const tokens = await exchange(f, client, code); assert.equal(tokens.status, 200);
  await f.stop(); await f.start();
  assert.equal((await exchange(f, client, code)).body.error, 'invalid_grant');
  assert.equal((await mcp(f, tokens.body.access_token)).status, 200);
  const denied = await consent(f, client);
  assert.equal((await approve(f, denied, '', { decision: 'deny' })).status, 302);
  await f.stop(); await f.start();
  assert.equal((await approve(f, denied)).status, 400);
  const invalid = await codeFor(f, client);
  assert.equal((await exchange(f, client, invalid, { code_verifier: random() })).body.error, 'invalid_grant');
  await f.stop(); await f.start();
  assert.equal((await exchange(f, client, invalid)).body.error, 'invalid_grant');
});

test('legacy OAuth state without short-lived tables remains compatible', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' });
  const client = await register(f), tokens = await issued(f, client);
  await f.stop();
  const file = path.join(f.stateDir, 'oauth-state.json');
  const data = JSON.parse(await readFile(file, 'utf8')); delete data.pending; delete data.codes;
  await writeFile(file, JSON.stringify(data));
  await f.start();
  assert.equal((await mcp(f, tokens.access_token)).status, 200);
  assert.equal((await issued(f, client)).scope, 'project:read');
});

test('expired persisted consent and codes stay expired after restart', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' });
  const client = await register(f, 'none'), auth = await consent(f, client), code = await codeFor(f, client);
  const now = Date.now();
  await f.stop();
  const clock = t.mock.method(Date, 'now', () => now + 601_000);
  await f.start();
  assert.equal((await approve(f, auth)).status, 400);
  assert.equal((await exchange(f, client, code)).body.error, 'invalid_grant');
  clock.mock.restore();
});

test('revoking the project immediately disables existing OAuth access and refresh tokens', async t => {
  const f = await fixture(t); const client = await register(f), tokens = await issued(f, client);
  await revokeGrant(f.stateDir, f.a.id);
  assert.equal((await mcp(f, tokens.access_token)).status, 401);
  assert.equal((await token(f, client, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, resource: f.resource })).body.error, 'invalid_grant');
  const auth = authorizationParams(f, client); assert.equal((await fetch(f.origin + '/oauth/authorize?' + new URLSearchParams(auth.values))).status, 400);
});

test('expired consent, authorization codes, access tokens and grants are rejected without sleeps', async t => {
  const f = await fixture(t); const client = await register(f, 'none'); const now = Date.now();
  const auth = await consent(f, client); const code = await codeFor(f, client); const tokens = await issued(f, client);
  const clock = t.mock.method(Date, 'now', () => now + 61_000);
  assert.equal((await exchange(f, client, code)).body.error, 'invalid_grant');
  clock.mock.mockImplementation(() => now + 601_000);
  const expired = await approve(f, auth); assert.equal(expired.status, 400);
  assert.match((await expired.json()).error_description, /restart authorization.*client/i);
  clock.mock.mockImplementation(() => now + 3_601_000); assert.equal((await mcp(f, tokens.access_token)).status, 401);
  clock.mock.mockImplementation(() => now + 86_401_000); assert.equal((await token(f, client, { grant_type: 'refresh_token', refresh_token: tokens.refresh_token, resource: f.resource })).body.error, 'invalid_grant');
});

test('consent CSP permits the registered callback origin without permitting other destinations', async t => {
  const f = await fixture(t);
  for (const redirect_uri of [callback, 'https://chatgpt.com/connector/oauth/callback?tenant=a', 'http://127.0.0.1:38765/callback', 'http://[::1]:38765/callback']) {
    const client = await register(f, 'none', { redirect_uris: [redirect_uri] });
    const auth = await consent(f, client, { redirect_uri, credential: f.a.token, client_secret: 'untrusted-extra-secret' });
    const directives = Object.fromEntries(auth.headers.get('content-security-policy').split(';').map(part => { const [key, ...values] = part.trim().split(' '); return [key, values]; }));
    assert.deepEqual(directives['form-action'], ["'self'", new URL(redirect_uri).origin]);
    assert.deepEqual(directives['frame-ancestors'], ["'none'"]);
    const saved = await readFile(path.join(f.stateDir, 'oauth-state.json'), 'utf8');
    assert.equal(saved.includes(f.a.token), false); assert.equal(saved.includes('untrusted-extra-secret'), false);
    const response = await approve(f, auth); assert.equal(response.status, 302);
    assert.equal(new URL(response.headers.get('location')).origin, new URL(redirect_uri).origin);
  }
});

test('browser approval commits a fresh document before navigating the callback chain', async t => {
  const f = await fixture(t); const client = await register(f, 'none');
  for (const decision of ['allow', 'deny']) {
    const state = '<script>alert("x")</script>&"中文';
    const auth = await consent(f, client, { state });
    const response = await approve(f, auth, f.a.token, { decision }, { Accept: 'text/html,application/xhtml+xml' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('location'), null);
    assert.ok(response.headers.get('content-type').startsWith('text/html'));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('content-security-policy'), /form-action 'none'/);
    const html = await response.text();
    assert.match(html, /http-equiv="refresh"/); assert.equal(html.includes('<script>'), false);
    assert.equal(html.includes(f.a.token), false);
    const escaped = /href="([^"]+)"/.exec(html)?.[1]; assert.ok(escaped);
    assert.ok(html.includes('content="0;url=' + escaped + '"'));
    const target = new URL(escaped.replaceAll('&amp;', '&'));
    assert.equal(target.origin + target.pathname, callback);
    assert.equal(target.searchParams.get('state'), state);
    assert.equal(target.searchParams.get('iss'), f.origin + '/oauth');
    assert.equal((await approve(f, auth)).status, 400);
    if (decision === 'allow') {
      const exchanged = await exchange(f, client, { ...auth, code: target.searchParams.get('code') });
      assert.equal(exchanged.status, 200);
    } else {
      assert.equal(target.searchParams.get('error'), 'access_denied');
      assert.equal(target.searchParams.has('code'), false);
    }
  }
});

test('consent prevents CSRF and escapes untrusted client/project names', async t => {
  const payload = '<script>alert("x")</script><img src=x onerror=alert(1)>';
  const f = await fixture(t, { name: payload }); const client = await register(f, 'none', { client_name: payload });
  const auth = await consent(f, client);
  assert.equal(auth.html.includes(payload), false); assert.ok(auth.html.includes('&lt;script&gt;')); assert.equal(auth.html.includes('<script>'), false);
  assert.match(auth.headers.get('content-security-policy'), /form-action 'self'/); assert.match(auth.headers.get('content-security-policy'), /frame-ancestors 'none'/); assert.equal(auth.headers.get('x-frame-options'), 'DENY'); assert.equal(auth.headers.get('referrer-policy'), 'same-origin'); assert.equal(auth.html.includes(f.a.token), false);
  assert.equal((await approve(f, auth, f.a.token, {}, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await approve(f, auth, f.a.token, {}, { Origin: 'null' })).status, 403);
  assert.equal((await approve(f, auth, f.a.token, {}, { Origin: 'null', 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await approve(f, auth, f.a.token, {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
  assert.equal((await approve(f, auth, f.a.token, {}, { 'Sec-Fetch-Site': 'same-site' })).status, 403);
  assert.equal((await form(f, '/oauth/approve', { transaction: random(), credential: f.a.token, decision: 'allow' })).status, 400);
  const allowed = await approve(f, auth, f.a.token, {}, { Origin: f.origin, 'Sec-Fetch-Site': 'same-origin' });
  assert.equal(allowed.status, 302); assert.equal(allowed.headers.get('referrer-policy'), 'no-referrer');
  const nullOriginAuth = await consent(f, client);
  assert.equal((await approve(f, nullOriginAuth, f.a.token, {}, { Origin: 'null', 'Sec-Fetch-Site': 'same-origin' })).status, 302);
});

test('consent errors explain stale pages and preserve a transaction after a malformed decision', async t => {
  const f = await fixture(t, { publicOrigin: 'https://mcp.example.test' }); const client = await register(f, 'none');
  const auth = await consent(f, client);
  const malformed = await approve(f, auth, f.a.token, { decision: '' });
  assert.equal(malformed.status, 400); assert.match((await malformed.json()).error_description, /decision/i);
  const allowed = await approve(f, auth); assert.equal(allowed.status, 302);
  const replay = await approve(f, auth); assert.equal(replay.status, 400);
  assert.match((await replay.json()).error_description, /restart authorization.*client/i);
  const missing = await approve(f, { transaction: random() }); assert.equal(missing.status, 400);
  const error = await missing.json(); assert.equal(error.error, 'invalid_request');
  assert.match(error.error_description, /restart authorization.*client/i);
  const serialized = JSON.stringify(error);
  for (const secret of [f.a.token, auth.transaction, auth.values.state]) assert.equal(serialized.includes(secret), false);
  const wrongMethod = await fetch(f.origin + '/oauth/approve');
  assert.equal(wrongMethod.status, 405); assert.equal(wrongMethod.headers.get('allow'), 'POST');
  assert.match((await wrongMethod.json()).error_description, /POST.*restart authorization/i);
});

test('callback retains registered query parameters and echoes opaque state for allow and deny', async t => {
  const f = await fixture(t);
  const redirect_uri = callback + '?tenant=a%2Bb&locale=zh-CN';
  const client = await register(f, 'none', { redirect_uris: [redirect_uri] });
  for (const state of [undefined, '', '中文 + & = / %20 🚀']) for (const decision of ['allow', 'deny']) {
    const request = authorizationParams(f, client, { redirect_uri });
    if (state === undefined) delete request.values.state; else request.values.state = state;
    const consentResponse = await fetch(f.origin + '/oauth/authorize?' + new URLSearchParams(request.values));
    const html = await consentResponse.text(); assert.equal(consentResponse.status, 200);
    const transaction = /name="transaction" value="([A-Za-z0-9_-]{43})"/.exec(html)?.[1]; assert.ok(transaction);
    const response = await approve(f, { transaction }, f.a.token, { decision }); assert.equal(response.status, 302);
    const location = new URL(response.headers.get('location'));
    assert.equal(location.origin + location.pathname, callback);
    assert.equal(location.searchParams.get('tenant'), 'a+b'); assert.equal(location.searchParams.get('locale'), 'zh-CN');
    assert.equal(location.searchParams.has('state'), state !== undefined);
    if (state !== undefined) assert.equal(location.searchParams.get('state'), state);
    assert.equal(location.searchParams.get('iss'), f.origin + '/oauth');
    assert.equal(location.searchParams.has('code'), decision === 'allow');
    assert.equal(location.searchParams.has('error'), decision === 'deny');
  }
});

test('token requests can omit resource while retaining the single project binding', async t => {
  const f = await fixture(t);
  for (const method of ['none', 'client_secret_basic', 'client_secret_post']) {
    const client = await register(f, method), code = await codeFor(f, client);
    const values = { grant_type: 'authorization_code', code: code.code, code_verifier: code.verifier, redirect_uri: callback };
    const result = await token(f, client, values); assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal((await mcp(f, result.body.access_token)).status, 200);
    assert.equal((await mcp(f, result.body.access_token, f.b.id)).status, 401);
    const refresh = await token(f, client, { grant_type: 'refresh_token', refresh_token: result.body.refresh_token });
    assert.equal(refresh.status, 200);
    assert.equal((await mcp(f, refresh.body.access_token)).status, 200);
    assert.equal((await mcp(f, refresh.body.access_token, f.b.id)).status, 401);
    assert.equal((await token(f, client, values)).body.error, 'invalid_grant');
  }
});

test('token parameter errors name the missing field without consuming a valid code', async t => {
  const f = await fixture(t); const client = await register(f, 'none'), code = await codeFor(f, client);
  const values = { grant_type: 'authorization_code', code: code.code, code_verifier: code.verifier, redirect_uri: callback, resource: f.resource };
  for (const field of ['grant_type', 'code', 'code_verifier', 'redirect_uri']) {
    const malformed = { ...values }; delete malformed[field];
    const result = await token(f, client, malformed); assert.equal(result.status, 400);
    assert.equal(result.body.error, 'invalid_request'); assert.ok(result.body.error_description.includes(field));
    const serialized = JSON.stringify(result.body);
    for (const secret of [code.code, code.verifier, f.a.token]) assert.equal(serialized.includes(secret), false);
  }
  assert.equal((await token(f, client, values)).status, 200);
  const wrongType = await fetch(f.origin + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
  assert.equal(wrongType.status, 415); assert.match((await wrongType.json()).error_description, /application\/x-www-form-urlencoded/);
  const duplicate = await form(f, '/oauth/token', [...Object.entries({ client_id: client.client_id, ...values }), ['code', code.code]]);
  assert.equal(duplicate.status, 400); assert.match((await duplicate.json()).error_description, /once/i);
});
