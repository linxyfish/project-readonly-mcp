import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { apply, createUpdateRuntime } from '../index.js';

const targetId = 'project-readonly-entry';
function host({ result = { warnings: [], pending: [] }, state = 2, revision = 7 } = {}) {
  const calls = [];
  let depth = 0;
  const services = {};
  services.hmr = {
    async runExclusive(operation) {
      assert.equal(this, services.hmr);
      assert.equal(depth, 0, 'exclusive sections must never nest');
      depth++; calls.push('exclusive:start');
      try { return await operation(); }
      finally { calls.push('exclusive:end'); depth--; }
    },
    async reconcileProfile(ids) {
      assert.equal(this, services.hmr);
      assert.equal(depth, 1, 'reconciliation must run inside updater exclusive section');
      calls.push(['reconcile', ids]);
      return result;
    }
  };
  services.loader = { entries() { calls.push('entries'); return [
    { id: 'another-plugin', fiber: { state: 2 } },
    ...(state === undefined ? [] : [{ id: targetId, fiber: { state } }])
  ][Symbol.iterator](); } };
  services.clientModules = { rebuilt(name) {
    assert.equal(this, services.clientModules);
    assert.equal(depth, 1);
    calls.push(['rebuilt', name]);
    return revision;
  } };
  const root = { get(name) { return services[name]; } };
  const ctx = { root, fiber: { entry: { id: targetId } } };
  return { ctx, root, services, calls, depth: () => depth };
}

test('runtime reconciles the required target and rebuilds client resources under one exclusive section', async () => {
  const f = host(), runtime = createUpdateRuntime(f.ctx);
  // The old plugin context becomes unusable during replacement.
  Object.defineProperty(f.ctx, 'root', { get() { assert.fail('reload read disposed ctx.root'); } });
  Object.defineProperty(f.ctx, 'fiber', { get() { assert.fail('reload read disposed ctx.fiber'); } });
  f.ctx.get = () => assert.fail('reload read disposed plugin services');
  const value = await runtime.exclusive(async () => {
    await runtime.reload();
    return 'complete';
  });
  assert.equal(value, 'complete');
  assert.equal(f.depth(), 0);
  assert.deepEqual(f.calls, [ 'exclusive:start', ['reconcile', [targetId]], 'entries',
    ['rebuilt', '@local/project-readonly-mcp'], 'exclusive:end' ]);
});

test('runtime checks the fresh loader entry after reconciliation rather than the old fiber', async () => {
  const f = host({ state: 0 });
  f.services.hmr.reconcileProfile = async ids => {
    assert.equal(f.depth(), 1);
    assert.deepEqual(ids, [targetId]);
    f.services.loader = { entries: () => [{ id: targetId, fiber: { state: 2 } }] };
    return { warnings: [], pending: [] };
  };
  const runtime = createUpdateRuntime(f.ctx);
  await runtime.exclusive(runtime.reload);
  assert.ok(f.calls.some(call => Array.isArray(call) && call[0] === 'rebuilt'));
});

test('restartReason, pending modules and activation warnings each reject reloading before rebuilding clients', async t => {
  for (const [name, result] of [
    ['restartReason', { restartReason: 'module-comparison', warnings: [], pending: [] }],
    ['pending', { warnings: [], pending: [{ url: 'file:///plugin.js' }] }],
    ['warnings', { warnings: ['inactive entry'], pending: [] }]
  ]) await t.test(name, async () => {
    const f = host({ result }), runtime = createUpdateRuntime(f.ctx);
    await assert.rejects(runtime.exclusive(runtime.reload), new RegExp(name));
    assert.equal(f.depth(), 0);
    assert.deepEqual(f.calls, ['exclusive:start', ['reconcile', [targetId]], 'exclusive:end']);
  });
});

test('target entry must exist and have active state 2 even if another plugin is running', async () => {
  for (const state of [0, 1, 3, null, '2', 'missing']) {
    const f = host({ state }), runtime = createUpdateRuntime(f.ctx);
    if (state === 'missing') f.services.loader.entries = () => [{ id: 'other', fiber: { state: 2 } }];
    await assert.rejects(runtime.exclusive(runtime.reload), /运行状态/);
    assert.ok(!f.calls.some(call => Array.isArray(call) && call[0] === 'rebuilt'));
  }
});

test('missing rebuilt revision or a rebuild failure rejects reload', async () => {
  const f = host(), runtime = createUpdateRuntime(f.ctx);
  f.services.clientModules.rebuilt = () => undefined;
  await assert.rejects(runtime.exclusive(runtime.reload), /客户端资源/);
  f.services.clientModules.rebuilt = () => { throw new Error('client build failed'); };
  await assert.rejects(runtime.exclusive(runtime.reload), /client build failed/);
});

test('runtime lets reconciliation errors reach the updater for rollback', async () => {
  const f = host(), runtime = createUpdateRuntime(f.ctx);
  f.services.hmr.reconcileProfile = async () => { throw new Error('activation failed'); };
  await assert.rejects(runtime.exclusive(runtime.reload), /activation failed/);
  assert.equal(f.depth(), 0);
});

test('hosts without the required HMR APIs or entry do not receive a reload callback', () => {
  for (const ctx of [ {}, { root: { get() {} } }, { root: { get: () => ({}) }, fiber: { entry: { id: targetId } } },
    { root: { get: () => ({ runExclusive() {} }) }, fiber: { entry: { id: targetId } } },
    { root: { get: () => ({ reconcileProfile() {} }) }, fiber: { entry: { id: targetId } } },
    { root: { get: () => ({ runExclusive() {}, reconcileProfile() {} }) }, fiber: {} }
  ]) {
    const runtime = createUpdateRuntime(ctx);
    assert.equal(runtime.reload, undefined);
    assert.equal(runtime.exclusive, undefined);
  }
});

test('apply registers owner-only GET/POST update routes and advertises unavailable HMR without public update endpoints', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'readonly-host-update-'));
  t.after(async () => {
    assert.ok(directory.startsWith(path.join(os.tmpdir(), 'readonly-host-update-')));
    await rm(directory, { recursive: true, force: true });
  });
  const routes = [], publicRoutes = [], effects = [];
  const ctx = {
    root: { get() {} }, fiber: { entry: { id: targetId } },
    clientModules: { rebuilt() { return 1; } },
    webServer: { getOrigin: () => 'http://localhost:3080', register(route) { publicRoutes.push(route); return () => {}; } },
    connection: { fetch: { register(route) { routes.push(route); return () => {}; } } },
    get() {}, effect(callback) { effects.push(callback()); }
  };
  await apply(ctx, { stateDir: directory });
  const update = routes.find(route => route.path === '/api/project-readonly/update');
  assert.ok(update);
  assert.deepEqual(update.methods, ['GET', 'POST']);
  assert.equal(update.requestBody, 'buffered');
  assert.ok(publicRoutes.every(route => !route.path.includes('/update')));
  const status = await update.fetch(new Request('http://localhost:3080/api/project-readonly/update'));
  assert.deepEqual(await status.json(), { phase: 'idle', updateSupported: false });
  const post = await update.fetch(new Request('http://localhost:3080/api/project-readonly/update', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-dsh-project-readonly': '1' }, body: '{}'
  }));
  assert.equal(post.status, 503);
  assert.match((await post.json()).error, /宿主.*重载/);
  for (const dispose of effects) assert.equal(dispose(), undefined, 'route cleanup does not wait for an updater task');
});
