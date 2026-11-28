import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ProjectUpdater, UpdateError } from '../src/update.mjs';
const exec = promisify(execFile);
async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'readonly-update-test-'));
  t.after(async () => { assert.ok(base.startsWith(path.join(os.tmpdir(), 'readonly-update-test-'))); await rm(base, { recursive: true, force: true }); });
  const upstream = path.join(base, 'upstream'), root = path.join(base, 'plugin'), stateDir = path.join(base, 'state');
  await mkdir(upstream); await mkdir(stateDir, { mode: 0o700 });
  const git = async (args, cwd = root) => (await exec('git', args, { cwd })).stdout.trim();
  await git(['init', '-b', 'main'], upstream);
  await git(['config', 'user.email', 'test@example.invalid'], upstream); await git(['config', 'user.name', 'Update Test'], upstream);
  await writeFile(path.join(upstream, '.gitignore'), 'node_modules/\n');
  await writeFile(path.join(upstream, 'package.json'), JSON.stringify({ name: '@local/project-readonly-mcp', version: '1.0.0', type: 'module' }));
  await writeFile(path.join(upstream, 'index.js'), 'export const value = "old";\n');
  await git(['add', '.'], upstream); await git(['commit', '-m', 'initial'], upstream);
  await git(['clone', upstream, root], base);
  const original = await git(['rev-parse', 'HEAD']);
  await mkdir(path.join(root, 'node_modules')); await writeFile(path.join(root, 'node_modules/value'), 'old dependencies');
  await writeFile(path.join(stateDir, 'grant.json'), 'keep authorization');
  await writeFile(path.join(upstream, 'index.js'), 'export const value = "new";\n');
  await git(['add', '.'], upstream); await git(['commit', '-m', 'update'], upstream);
  const latest = await git(['rev-parse', 'HEAD'], upstream);
  const phases = [];
  const options = { root, stateDir, repositoryUrl: upstream,
    checkLatest: async () => ({ status: 'ok', updateAvailable: true, latestCommit: latest }),
    install: async cwd => { await mkdir(path.join(cwd, 'node_modules')); await writeFile(path.join(cwd, 'node_modules/value'), 'new dependencies'); },
    reload: async () => { phases.push(await git(['rev-parse', 'HEAD'])); }
  };
  const create = overrides => new ProjectUpdater({ ...options, ...overrides });
  return { base, upstream, root, stateDir, original, latest, git, options, phases, create };
}
async function finish(updater) { await updater.start(); await updater.running; return updater.status(); }
async function assertOriginal(f) {
  assert.equal(await f.git(['rev-parse', 'HEAD']), f.original);
  assert.equal(await readFile(path.join(f.root, 'node_modules/value'), 'utf8'), 'old dependencies');
  assert.equal(await readFile(path.join(f.stateDir, 'grant.json'), 'utf8'), 'keep authorization');
}

test('downloads a pinned commit, stages dependencies, applies in one transaction and persists across reload', async t => {
  const f = await fixture(t); let inside = false, transactions = 0;
  const updater = f.create({ exclusive: async operation => { transactions++; inside = true; try { return await operation(); } finally { inside = false; } },
    reload: async () => {
      assert.ok(inside);
      assert.equal(await f.git(['rev-parse', 'HEAD']), f.latest);
      assert.match(await readFile(path.join(f.root, 'index.js'), 'utf8'), /new/);
      assert.equal(await readFile(path.join(f.root, 'node_modules/value'), 'utf8'), 'new dependencies');
      assert.equal((await f.create().status()).phase, 'applying');
    }
  });
  assert.equal((await updater.start()).phase, 'checking'); await updater.running;
  const saved = await f.create().status(); assert.equal(saved.phase, 'succeeded'); assert.equal(saved.targetCommit, f.latest);
  assert.equal(saved.currentVersion, f.latest.slice(0, 12)); assert.equal(transactions, 1);
  assert.equal(await readFile(path.join(f.stateDir, 'grant.json'), 'utf8'), 'keep authorization');
  assert.equal((await stat(path.join(f.stateDir, 'update-status.json'))).mode & 0o777, 0o600);
  assert.deepEqual((await readdir(f.base)).filter(p => p.startsWith('.project-readonly-update-')), []);
});

test('download and dependency failures preserve the running code and authorizations', async t => {
  for (const failure of ['download', 'install']) await t.test(failure, async t => {
    const f = await fixture(t); const updater = f.create(failure === 'download' ? { repositoryUrl: path.join(f.base, 'missing') } : { install: async () => { throw Error('offline secret'); } });
    const result = await finish(updater); assert.equal(result.phase, 'failed'); assert.doesNotMatch(result.error, /secret/); await assertOriginal(f); assert.deepEqual(f.phases, []);
  });
});

test('dirty tracked and untracked files are preserved and block updates', async t => {
  for (const file of ['index.js', 'notes.txt']) await t.test(file, async t => {
    const f = await fixture(t); await writeFile(path.join(f.root, file), 'user edit');
    const result = await finish(f.create()); assert.equal(result.phase, 'failed'); assert.match(result.error, /未提交/);
    assert.equal(await readFile(path.join(f.root, file), 'utf8'), 'user edit'); await assertOriginal(f);
  });
});

test('edits made during dependency download are preserved', async t => {
  const f = await fixture(t); const updater = f.create({ install: async cwd => { await f.options.install(cwd); await writeFile(path.join(f.root, 'index.js'), 'edit during download'); } });
  assert.equal((await finish(updater)).phase, 'failed'); await assertOriginal(f);
  assert.equal(await readFile(path.join(f.root, 'index.js'), 'utf8'), 'edit during download');
});

test('divergent history is rejected without merging local work', async t => {
  const f = await fixture(t); await writeFile(path.join(f.root, 'local.txt'), 'local commit');
  await f.git(['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'add', '.']);
  await f.git(['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'diverge']);
  const before = await f.git(['rev-parse', 'HEAD']);
  const result = await finish(f.create()); assert.equal(result.phase, 'failed'); assert.match(result.error, /分叉/); assert.equal(await f.git(['rev-parse', 'HEAD']), before);
});

test('failed reload restores both code and dependencies before reloading the original version', async t => {
  const f = await fixture(t); const attempts = []; let inside = false;
  const updater = f.create({ exclusive: async op => { inside = true; try { return await op(); } finally { inside = false; } }, reload: async () => {
    assert.ok(inside); const commit = await f.git(['rev-parse', 'HEAD']); attempts.push(commit);
    if (commit === f.latest) throw Error('new module failed');
    await assertOriginal(f);
  } });
  const result = await finish(updater); assert.equal(result.phase, 'failed'); assert.match(result.error, /已恢复原版本/);
  assert.deepEqual(attempts, [f.latest, f.original]); await assertOriginal(f);
});

test('concurrent instances cannot start a second update during preparation or self reload', async t => {
  const f = await fixture(t); let release, entered;
  const enteredPromise = new Promise(resolve => { entered = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const updater = f.create({ install: async cwd => { entered(); await gate; return f.options.install(cwd); } });
  await updater.start(); await enteredPromise;
  try { await assert.rejects(f.create().start(), e => e instanceof UpdateError && e.status === 409); }
  finally { release(); await updater.running; }
  assert.equal((await updater.status()).phase, 'succeeded');
});

test('already current does not download or reload', async t => {
  const f = await fixture(t); const updater = f.create({ checkLatest: async () => ({ status: 'ok', updateAvailable: false }) });
  const result = await finish(updater); assert.equal(result.phase, 'succeeded'); assert.equal(result.changed, false); await assertOriginal(f); assert.deepEqual(f.phases, []);
});

test('invalid downloaded JavaScript never reaches activation', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.upstream, 'index.js'), 'export const = broken;');
  await f.git(['add', '.'], f.upstream); await f.git(['commit', '-m', 'invalid source'], f.upstream);
  const latestCommit = await f.git(['rev-parse', 'HEAD'], f.upstream);
  const result = await finish(f.create({ checkLatest: async () => ({ status: 'ok', updateAvailable: true, latestCommit }) }));
  assert.equal(result.phase, 'failed'); await assertOriginal(f); assert.deepEqual(f.phases, []);
});

test('default npm preparation installs from lockfile without executing lifecycle scripts', async t => {
  const f = await fixture(t);
  const pkg = { name: '@local/project-readonly-mcp', version: '1.0.0', type: 'module', scripts: { postinstall: 'node -e "require(\'fs\').writeFileSync(\'unsafe-script\',\'ran\')"' } };
  await writeFile(path.join(f.upstream, 'package.json'), JSON.stringify(pkg));
  await writeFile(path.join(f.upstream, 'package-lock.json'), JSON.stringify({ name: pkg.name, version: pkg.version, lockfileVersion: 3, packages: { '': { name: pkg.name, version: pkg.version, hasInstallScript: true } } }));
  // An empty lockfile may not create node_modules; an empty directory is valid too.
  await f.git(['add', '.'], f.upstream); await f.git(['commit', '-m', 'lockfile'], f.upstream);
  const latestCommit = await f.git(['rev-parse', 'HEAD'], f.upstream);
  const updater = f.create({ install: undefined, checkLatest: async () => ({ status: 'ok', updateAvailable: true, latestCommit }), reload: async () => {} });
  const result = await finish(updater);
  assert.equal(result.phase, 'succeeded', result.error);
  await assert.rejects(readFile(path.join(f.root, 'unsafe-script')), { code: 'ENOENT' });
});

test('unavailable version checks and hosts do not change files', async t => {
  const f = await fixture(t);
  await assert.rejects(f.create({ reload: undefined }).start(), e => e.status === 503);
  const result = await finish(f.create({ checkLatest: async () => ({ status: 'unavailable' }) }));
  assert.equal(result.phase, 'failed'); await assertOriginal(f);
});
