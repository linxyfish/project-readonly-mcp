import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile as save, readFile as load, rm, symlink, link, rename, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createGrant, authenticate, getGrant, revokeGrant } from '../src/store.mjs';
import { writeFile, editFile, readText, MAX_FILE_BYTES } from '../src/files.mjs';
import { startServer } from '../src/server.mjs';
import { ProjectReadonlyAdmin } from '../src/admin.mjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const hash = text => createHash('sha256').update(text).digest('hex');
async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'permission-mcp-'));
  t.after(async () => { assert.ok(base.startsWith(path.join(os.tmpdir(), 'permission-mcp-'))); await rm(base, { recursive: true, force: true }); });
  const root = path.join(base, 'project'), stateDir = path.join(base, 'state');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await save(path.join(root, 'src/main.txt'), 'hello world\n');
  await save(path.join(root, 'outside.txt'), 'outside');
  const info = await createGrant({ stateDir, root, allow: ['src'], permission: 'read-write' });
  const grant = await authenticate(stateDir, info.id, info.token);
  return { base, root, stateDir, info, grant };
}
test('read-write persistence, legacy read default and invalid permissions fail closed', async t => {
  const f = await fixture(t);
  assert.equal(f.info.permission, 'read-write'); assert.equal(f.grant.permission, 'read-write');
  const old = await createGrant({ stateDir: f.stateDir, root: f.root });
  assert.equal(old.permission, 'read');
  const file = path.join(f.stateDir, old.id + '.json');
  const data = JSON.parse(await load(file, 'utf8')); delete data.permission;
  await save(file, JSON.stringify(data));
  assert.equal((await authenticate(f.stateDir, old.id, old.token)).permission, 'read');
  data.permission = 'admin'; await save(file, JSON.stringify(data));
  assert.equal(await authenticate(f.stateDir, old.id, old.token), null);
  for (const permission of ['write', '', null, true, {}, ['read-write']]) await assert.rejects(createGrant({ stateDir: f.stateDir, root: f.root, permission }), /INVALID_PERMISSION/);
});
test('writes create and replace text atomically, preserve mode and return current hashes', async t => {
  const f = await fixture(t), target = path.join(f.root, 'src/main.txt');
  const mode = (await stat(target)).mode & 0o777;
  const result = await editFile(f.grant, { path: 'src/main.txt', old_text: 'world', new_text: '世界', expected_sha256: hash('hello world\n') });
  assert.equal(await load(target, 'utf8'), 'hello 世界\n'); assert.equal(result.sha256, hash('hello 世界\n'));
  assert.equal((await stat(target)).mode & 0o777, mode);
  const created = await writeFile(f.grant, { path: 'src/new.txt', content: 'new file', expected_sha256: '' });
  assert.equal(created.created, true); assert.equal(created.bytes, 8);
  assert.equal((await readText(f.grant, 'src/new.txt')).sha256, created.sha256);
  assert.equal((await stat(path.join(f.root, 'src/new.txt'))).mode & 0o777, 0o600);
  await assert.rejects(writeFile(f.grant, { path: 'src/new.txt', content: 'overwrite', expected_sha256: '' }), /FILE_ALREADY_EXISTS/);
  await assert.rejects(writeFile(f.grant, { path: 'src/main.txt', content: 'stale', expected_sha256: hash('hello world\n') }), /HASH_MISMATCH/);
  assert.equal(await load(target, 'utf8'), 'hello 世界\n');
});
test('writes enforce read permission, scope, sensitive paths, links and UTF-8 bounds', async t => {
  const f = await fixture(t);
  const outside = path.join(f.base, 'outside.txt'); await save(outside, 'untouched');
  await symlink(outside, path.join(f.root, 'src/sym.txt')); await link(outside, path.join(f.root, 'src/hard.txt'));
  await symlink(f.base, path.join(f.root, 'src/alias'));
  const ro = await createGrant({ stateDir: f.stateDir, root: f.root });
  await assert.rejects(writeFile(await authenticate(f.stateDir, ro.id, ro.token), { path: 'src/main.txt', content: 'bad', expected_sha256: hash('hello world\n') }), /WRITE_PERMISSION_REQUIRED/);
  for (const relative of ['outside.txt', '../outside.txt', '/tmp/outside', 'src/.env', 'src/private.key', 'src/.git/config', 'src/alias/new.txt', 'src/sym.txt', 'src/hard.txt', '.']) {
    await assert.rejects(writeFile(f.grant, { path: relative, content: 'bad', expected_sha256: hash('untouched') }), relative);
    await assert.rejects(writeFile(f.grant, { path: relative, content: 'bad', expected_sha256: '' }), relative);
  }
  for (const content of ['x'.repeat(MAX_FILE_BYTES + 1), '中'.repeat(MAX_FILE_BYTES), 'nul\0text', '\ud800']) await assert.rejects(writeFile(f.grant, { path: 'src/new.txt', content, expected_sha256: '' }));
  assert.equal(await load(outside, 'utf8'), 'untouched'); assert.equal(await load(path.join(f.root, 'outside.txt'), 'utf8'), 'outside');
});
test('exact file scope cannot create siblings or become a directory scope', async t => {
  const f = await fixture(t);
  const created = await createGrant({ stateDir: f.stateDir, root: f.root, allow: ['src/main.txt'], permission: 'read-write' });
  const grant = await authenticate(f.stateDir, created.id, created.token);
  await writeFile(grant, { path: 'src/main.txt', content: 'updated', expected_sha256: hash('hello world\n') });
  await assert.rejects(writeFile(grant, { path: 'src/sibling.txt', content: 'bad', expected_sha256: '' }));
  await rename(path.join(f.root, 'src/main.txt'), path.join(f.root, 'src/old.txt'));
  await assert.rejects(writeFile(grant, { path: 'src/main.txt', content: 'bad', expected_sha256: '' }));
  await mkdir(path.join(f.root, 'src/main.txt'));
  await assert.rejects(writeFile(grant, { path: 'src/main.txt/child.txt', content: 'bad', expected_sha256: '' }));
});
test('ambiguous edits, revoked precommit checks and concurrent stale writes leave originals intact', async t => {
  const f = await fixture(t), target = path.join(f.root, 'src/main.txt');
  await save(target, 'same same');
  await assert.rejects(editFile(f.grant, { path: 'src/main.txt', old_text: 'same', new_text: 'changed', expected_sha256: hash('same same') }), /TEXT_MATCH_NOT_UNIQUE/);
  await assert.rejects(editFile(f.grant, { path: 'src/main.txt', old_text: 'missing', new_text: 'changed', expected_sha256: hash('same same') }), /TEXT_MATCH_NOT_UNIQUE/);
  await assert.rejects(writeFile(f.grant, { path: 'src/main.txt', content: 'bad', expected_sha256: hash('same same') }, async () => { throw new Error('revoked'); }));
  assert.equal(await load(target, 'utf8'), 'same same');
  const results = await Promise.allSettled(['one', 'two'].map(content => writeFile(f.grant, { path: 'src/main.txt', content, expected_sha256: hash('same same') })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(results.filter(r => r.status === 'rejected').length, 1);
  assert.equal((await readdir(path.dirname(target))).some(p => p.startsWith('.dsh-write-')), false);
});
test('moved parent is rejected before commit and staging is cleaned', async t => {
  const f = await fixture(t), moved = path.join(f.base, 'moved');
  await assert.rejects(writeFile(f.grant, { path: 'src/new.txt', content: 'bad', expected_sha256: '' }, async () => { await rename(path.join(f.root, 'src'), moved); await mkdir(path.join(f.root, 'src')); }), /PROJECT_CHANGED/);
  assert.deepEqual(await readdir(moved), ['main.txt']);
  assert.deepEqual(await readdir(path.join(f.root, 'src')), []);
});
test('admin connection and rotation preserve permission and reject unsupported values', async t => {
  const f = await fixture(t);
  const admin = new ProjectReadonlyAdmin({ stateDir: f.stateDir, defaultOrigin: 'http://127.0.0.1:3080' }); await admin.init();
  const created = await admin.create({ root: f.root, allow: ['src'], permission: 'read-write' });
  assert.equal(created.permission, 'read-write');
  const rotated = await admin.rotate({ id: created.id }); assert.equal(rotated.permission, 'read-write');
  assert.equal(await getGrant(f.stateDir, created.id), null);
  assert.equal((await getGrant(f.stateDir, rotated.id)).permission, 'read-write');
  await assert.rejects(admin.create({ root: f.root, allow: ['src'], permission: 'write' }));
});
test('SDK new-file calls can omit hash and validation errors explain repairs without overwriting files', async t => {
  const f = await fixture(t), server = await startServer({ stateDir: f.stateDir, port: 0, audit: () => {} });
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  await mkdir(path.join(f.root, 'src/backend'));
  const client = new Client({ name: 'web-write-compatibility', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:' + server.address().port + '/mcp/' + f.info.id), { requestInit: { headers: { Authorization: 'Bearer ' + f.info.token } } }));
  t.after(() => client.close());
  const schema = (await client.listTools()).tools.find(t => t.name === 'write_file').inputSchema;
  assert.deepEqual(schema.required, ['path', 'content']);
  const relative = 'src/backend/mcp_test.md', content = '# MCP write test';
  const created = await client.callTool({ name: 'write_file', arguments: { path: relative, content } });
  assert.equal(created.isError, undefined); assert.equal(created.structuredContent.created, true);
  assert.equal(await load(path.join(f.root, relative), 'utf8'), content);
  const again = await client.callTool({ name: 'write_file', arguments: { path: relative, content: 'must not overwrite' } });
  assert.equal(again.isError, true); assert.equal(JSON.parse(again.content[0].text).error, 'FILE_ALREADY_EXISTS');
  assert.match(JSON.parse(again.content[0].text).message, /read_file.*expected_sha256/i);
  assert.equal(await load(path.join(f.root, relative), 'utf8'), content);
  for (const [arguments_, field] of [[{ path: relative }, 'content'], [{ content: 'SENSITIVE-BODY' }, 'path'], [{ path: relative, content: 4 }, 'content'], [{ path: relative, content, expected_sha256: 4 }, 'expected_sha256'], [{ path: relative, content, expected_sha256: 'invalid' }, 'expected_sha256'], [{ path: relative, content, overwrite: true }, 'Allowed arguments']]) {
    const result = await client.callTool({ name: 'write_file', arguments: arguments_ });
    assert.equal(result.isError, true);
    const error = JSON.parse(result.content[0].text);
    assert.equal(error.error, 'INVALID_ARGUMENTS'); assert.ok(error.message.includes(field));
    assert.ok(error.hint.includes('write_file')); assert.equal(result.content[0].text.includes('SENSITIVE-BODY'), false);
  }
  const nullable = await client.callTool({ name: 'write_file', arguments: { path: 'src/backend/nullable.md', content: '# Optional null', expected_sha256: null } });
  assert.equal(nullable.isError, undefined); assert.equal(nullable.structuredContent.created, true);
  const nullOverwrite = await client.callTool({ name: 'write_file', arguments: { path: relative, content: 'unsafe', expected_sha256: null } });
  assert.equal(JSON.parse(nullOverwrite.content[0].text).error, 'FILE_ALREADY_EXISTS');
  const updated = await client.callTool({ name: 'write_file', arguments: { path: relative, content: 'updated', expected_sha256: created.structuredContent.sha256 } });
  assert.equal(updated.isError, undefined); assert.equal(await load(path.join(f.root, relative), 'utf8'), 'updated');
  await assert.rejects(writeFile(f.grant, { path: relative, content: 'still safe' }), /FILE_ALREADY_EXISTS/);
  const noHashEdit = await client.callTool({ name: 'edit_file', arguments: { path: relative, old_text: 'updated', new_text: 'unsafe' } });
  assert.equal(JSON.parse(noHashEdit.content[0].text).error, 'INVALID_ARGUMENTS');
  assert.match(JSON.parse(noHashEdit.content[0].text).message, /expected_sha256/);
});

test('HTTP tools list and calls enforce permission with browser-compatible JSON results', async t => {
  const f = await fixture(t), server = await startServer({ stateDir: f.stateDir, port: 0, audit: () => {} });
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const call = async (info, method, params) => {
    const res = await fetch(origin + '/mcp/' + info.id, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: 'Bearer ' + info.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
    return { status: res.status, body: await res.json() };
  };
  const rw = (await call(f.info, 'tools/list', {})).body.result.tools;
  assert.equal(rw.length, 9); assert.equal(rw.find(t => t.name === 'write_file').annotations.readOnlyHint, false);
  const ro = await createGrant({ stateDir: f.stateDir, root: f.root });
  assert.equal((await call(ro, 'tools/list', {})).body.result.tools.length, 7);
  assert.equal((await call(ro, 'tools/call', { name: 'write_file', arguments: { path: 'src/no.txt', content: 'bad', expected_sha256: '' } })).body.result.isError, true);
  const content = 'a'.repeat(70000);
  const result = (await call(f.info, 'tools/call', { name: 'write_file', arguments: { path: 'src/web.txt', content, expected_sha256: '' } })).body.result;
  assert.equal(result.isError, undefined); assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  assert.equal(await load(path.join(f.root, 'src/web.txt'), 'utf8'), content);
  await revokeGrant(f.stateDir, f.info.id);
  assert.equal((await call(f.info, 'tools/list', {})).status, 401);
});
