import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ProjectReadonlyAdmin } from '../src/admin.mjs';
import { ProjectUpdater, UpdateError } from '../src/update.mjs';

const loadedCommit = '1234567890abcdef1234567890abcdef12345678';
function admin(updater, options = {}) {
  return new ProjectReadonlyAdmin({ stateDir: os.tmpdir(), defaultOrigin: 'http://localhost:3080', currentCommit: loadedCommit, updater, ...options });
}
async function request(instance, { method = 'POST', body = '{}', headers = {}, action = 'update' } = {}) {
  const response = await instance.request(action, new Request('http://localhost:3080/api/project-readonly/' + action, {
    method, headers: { 'content-type': 'application/json', 'x-dsh-project-readonly': '1', ...headers },
    ...(method === 'GET' || method === 'HEAD' ? {} : { body })
  }));
  return { response, body: await response.json() };
}
async function stateDir(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'readonly-admin-update-'));
  t.after(async () => {
    assert.ok(directory.startsWith(path.join(os.tmpdir(), 'readonly-admin-update-')));
    await rm(directory, { recursive: true, force: true });
  });
  return directory;
}

test('update validates fetch metadata, operation marker, JSON, byte limit and empty-object input before starting', async () => {
  let starts = 0, reads = 0;
  const instance = admin({ reload() {}, async start() { starts++; return { phase: 'checking' }; }, async status() { reads++; return { phase: 'idle' }; } });
  const cases = [
    { headers: { 'sec-fetch-site': 'cross-site' }, status: 403 },
    { method: 'GET', headers: { 'sec-fetch-site': 'cross-site' }, status: 403 },
    { headers: { 'x-dsh-project-readonly': '' }, status: 403 },
    { headers: { 'content-type': 'text/plain' }, status: 415 },
    { headers: { 'content-type': 'application/jsonp' }, status: 415 },
    { body: '', status: 400 }, { body: '{', status: 400 },
    { body: ' '.repeat(16385), status: 413 },
    { body: JSON.stringify({ note: '中'.repeat(6000) }), status: 413 },
    ...['null', '[]', 'true', '1', '""', '{"force":true}', '{"__proto__":{}}'].map(body => ({ body, status: 400 })),
    { method: 'DELETE', status: 405 }, { method: 'PUT', status: 404 }
  ];
  for (const item of cases) {
    const result = await request(instance, item);
    assert.equal(result.response.status, item.status, JSON.stringify(item));
    assert.ok(result.body.error);
  }
  assert.equal(starts, 0);
  assert.equal(reads, 0);
  for (const site of ['same-origin', 'same-site', 'none']) {
    assert.equal((await request(instance, { headers: { 'sec-fetch-site': site, 'content-type': 'application/json; charset=utf-8' } })).response.status, 202);
  }
});

test('update returns initial status with 202 without awaiting background work or the grant queue', { timeout: 2000 }, async () => {
  const background = Promise.withResolvers();
  let finished = false;
  const updater = { reload() {}, running: background.promise.then(() => { finished = true; }), async start() { return { phase: 'checking', targetCommit: null }; } };
  const instance = admin(updater);
  instance.queue = { then() { assert.fail('update must not join the grant queue'); } };
  const result = await request(instance);
  assert.equal(result.response.status, 202);
  assert.deepEqual(result.body, { phase: 'checking', targetCommit: null });
  assert.equal(finished, false);
  assert.equal(result.response.headers.get('cache-control'), 'no-store');
  background.resolve();
  await updater.running;
});

test('overlapping update requests pass 409 through while the first start is still pending', { timeout: 2000 }, async t => {
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  t.after(() => release.resolve());
  let starting = false;
  const instance = admin({ reload() {}, async start() {
    if (starting) throw new UpdateError('更新正在进行，请稍候。', 409);
    starting = true; entered.resolve();
    await release.promise;
    return { phase: 'checking' };
  } });
  const first = request(instance);
  await entered.promise;
  const second = await request(instance);
  assert.equal(second.response.status, 409);
  assert.equal(second.body.error, '更新正在进行，请稍候。');
  release.resolve();
  assert.equal((await first).response.status, 202);
});

test('GET update reads persistent progress across admin instances without starting work', async t => {
  const directory = await stateDir(t);
  const saved = { phase: 'failed', error: '重载失败，已回滚。', targetCommit: loadedCommit };
  await writeFile(path.join(directory, 'update-status.json'), JSON.stringify(saved));
  for (let i = 0; i < 2; i++) {
    const updater = new ProjectUpdater({ stateDir: directory, reload() {} });
    updater.start = () => assert.fail('GET must not start an update');
    const instance = admin(updater, { stateDir: directory });
    instance.queue = { then() { assert.fail('GET must not join the grant queue'); } };
    const result = await request(instance, { method: 'GET', headers: { 'x-dsh-project-readonly': '' } });
    assert.equal(result.response.status, 200);
    assert.deepEqual(result.body, { ...saved, updateSupported: true });
  }
});

test('UpdateError status and human-readable message survive the admin error response', async () => {
  for (const status of [400, 409, 502, 503]) {
    const message = '更新预检查失败：' + status;
    for (const method of ['GET', 'POST']) {
      const fail = async () => { throw new UpdateError(message, status); };
      const result = await request(admin({ reload() {}, start: fail, status: fail }), { method });
      assert.equal(result.response.status, status);
      assert.equal(result.body.error, message);
    }
  }
});

test('without a reload-capable host status remains readable and POST returns 503 before Git or network work', async t => {
  const directory = await stateDir(t);
  const instance = admin(undefined, { stateDir: directory });
  instance.updater.current = () => assert.fail('unsupported host must not inspect Git');
  const result = await request(instance);
  assert.equal(result.response.status, 503);
  assert.match(result.body.error, /宿主.*重载/);
  assert.deepEqual((await request(instance, { method: 'GET' })).body, { phase: 'idle', updateSupported: false });
  assert.equal((await instance.status()).updateSupported, false);
});

test('admin status and version comparison use the captured loaded commit', async t => {
  const latestCommit = 'abcdef1234567890abcdef1234567890abcdef12';
  const urls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    urls.push(String(url));
    return Response.json(String(url).includes('/compare/') ? { status: 'ahead' } : { sha: latestCommit });
  });
  const instance = admin({ reload() {} });
  for (let i = 0; i < 2; i++) {
    assert.equal((await instance.status()).version, loadedCommit.slice(0, 12));
    const result = await request(instance, { action: 'version', method: 'GET' });
    assert.equal(result.body.currentVersion, loadedCommit.slice(0, 12));
    assert.equal(result.body.updateAvailable, true);
  }
  assert.equal(urls.filter(url => url.endsWith('/compare/' + loadedCommit + '...' + latestCommit)).length, 2);
  assert.equal((await admin({}).status()).version, loadedCommit.slice(0, 12));
  assert.equal((await admin({}, { currentCommit: null }).status()).version, null);
});
