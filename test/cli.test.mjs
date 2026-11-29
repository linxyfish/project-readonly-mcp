import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, stat, symlink, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authenticate } from '../src/store.mjs';

const cli = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const run = args => {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 10000 });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  return result;
};
async function fixture(t) {
  const base = await mkdtemp(path.join(os.tmpdir(), 'readonly-mcp-cli-'));
  const root = path.join(base, 'project');
  const stateDir = path.join(base, 'state');
  const output = path.join(base, 'connection.json');
  await mkdir(path.join(root, 'src'), { recursive: true });
  await mkdir(path.join(root, 'docs'));
  t.after(async () => {
    assert.ok(base.startsWith(path.join(os.tmpdir(), 'readonly-mcp-cli-')));
    await rm(base, { recursive: true, force: true });
  });
  const args = ['grant', '--root', root, '--name', 'demo', '--state-dir', stateDir];
  const grant = (out = output, extra = []) => run([...args, '--out', out, ...extra]);
  const records = async () => {
    try { return await readdir(stateDir); } catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  };
  return { base, root, stateDir, output, args, grant, records };
}
function rejected(result) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.ok(result.stderr.trim());
}

test('CLI permission option persists read-write and rejects unknown modes', async t => {
  const f = await fixture(t);
  rejected(f.grant(undefined, ['--permission', 'write']));
  assert.equal((await f.records()).length, 0);
  const result = f.grant(undefined, ['--permission', 'read-write', '--allow', 'src']);
  assert.equal(result.status, 0, result.stderr);
  const id = JSON.parse(result.stdout).id;
  const config = JSON.parse(await readFile(f.output, 'utf8'));
  const token = config.mcpServers.demo.headers.Authorization.slice(7);
  assert.equal((await authenticate(f.stateDir, id, token)).permission, 'read-write');
  const listing = run(['list', '--state-dir', f.stateDir]);
  assert.equal(listing.status, 0); assert.equal(JSON.parse(listing.stdout)[0].permission, 'read-write');
});

test('CLI grant emits only metadata; output imports as Bearer HTTP MCP configuration; list/revoke hide secrets', async t => {
  const f = await fixture(t);
  const created = f.grant(undefined, ['--allow', 'src', '--allow', 'docs', '--expires-hours', '0.5']);
  assert.equal(created.status, 0, created.stderr);
  assert.equal(created.stderr, '');
  const metadata = JSON.parse(created.stdout);
  assert.deepEqual(Object.keys(metadata).sort(), ['id', 'name', 'out']);
  assert.equal(metadata.name, 'demo');
  assert.equal(metadata.out, f.output);
  assert.match(metadata.id, /^[A-Za-z0-9_-]{43}$/);
  // Only the private file is importable as MCP settings; stdout is intentionally metadata.
  const configuration = JSON.parse(await readFile(f.output, 'utf8'));
  assert.deepEqual(Object.keys(configuration), ['mcpServers']);
  const imported = configuration.mcpServers.demo;
  assert.equal(imported.type, 'http');
  assert.equal(imported.url, `http://127.0.0.1:39741/mcp/${metadata.id}`);
  assert.match(imported.headers.Authorization, /^Bearer [A-Za-z0-9_-]{43}$/);
  assert.equal(metadata.mcpServers, undefined);
  const token = imported.headers.Authorization.slice(7);
  assert.equal(created.stdout.includes(token), false);
  assert.equal(created.stderr.includes(token), false);
  assert.equal((await stat(f.output)).mode & 0o777, 0o600);
  const grant = await authenticate(f.stateDir, metadata.id, token);
  assert.deepEqual(grant.allow, ['src', 'docs']);
  const stored = await readFile(path.join(f.stateDir, metadata.id + '.json'), 'utf8');
  assert.equal(stored.includes(token), false);
  assert.ok(JSON.parse(stored).tokenHash);
  const listed = run(['list', '--state-dir', f.stateDir]);
  assert.equal(listed.status, 0, listed.stderr);
  assert.equal(listed.stdout.includes(token), false);
  assert.equal(listed.stdout.includes('tokenHash'), false);
  const grants = JSON.parse(listed.stdout);
  assert.equal(grants.length, 1);
  assert.equal(grants[0].id, metadata.id);
  const revoked = run(['revoke', '--id', metadata.id, '--state-dir', f.stateDir]);
  assert.equal(revoked.status, 0, revoked.stderr);
  assert.deepEqual(JSON.parse(revoked.stdout), { id: metadata.id, revoked: true });
  assert.equal(await authenticate(f.stateDir, metadata.id, token), null);
  const empty = run(['list', '--state-dir', f.stateDir]);
  assert.equal(empty.status, 0, empty.stderr);
  assert.deepEqual(JSON.parse(empty.stdout), []);
  rejected(run(['revoke', '--id', metadata.id, '--state-dir', f.stateDir]));
});

test('CLI requires --out and an existing parent before creating an authorization', async t => {
  const f = await fixture(t);
  const missing = run(f.args);
  rejected(missing);
  assert.match(missing.stderr, /--out/);
  rejected(f.grant(path.join(f.base, 'missing', 'connection.json')));
  assert.deepEqual(await f.records(), []);
});

test('CLI refuses existing files, directories and dangling symlinks without overwriting or creating grants', async t => {
  const f = await fixture(t);
  await writeFile(f.output, 'DO-NOT-OVERWRITE');
  rejected(f.grant());
  assert.equal(await readFile(f.output, 'utf8'), 'DO-NOT-OVERWRITE');
  rejected(f.grant(f.base));
  const dangling = path.join(f.base, 'dangling.json');
  await symlink(path.join(f.base, 'not-there'), dangling);
  rejected(f.grant(dangling));
  assert.deepEqual(await f.records(), []);
});

test('CLI refuses output inside the project and symlink aliases into that project', async t => {
  const f = await fixture(t);
  rejected(f.grant(path.join(f.root, 'connection.json')));
  rejected(f.grant(path.join(f.root, 'src', 'connection.json')));
  const alias = path.join(f.base, 'project-alias');
  await symlink(path.join(f.root, 'src'), alias);
  rejected(f.grant(path.join(alias, 'connection.json')));
  const rootAlias = path.join(f.base, 'root-alias');
  await symlink(f.root, rootAlias);
  rejected(run(['grant', '--root', rootAlias, '--name', 'alias', '--state-dir', f.stateDir, '--out', path.join(f.root, 'connection.json')]));
  assert.deepEqual(await f.records(), []);
});

test('CLI rejects unknown/duplicate arguments, malformed ports, remote plaintext and unsafe scope paths', async t => {
  const f = await fixture(t);
  const cases = [
    ['unknown'], ['list', '--unexpected', 'x'], ['list', 'extra'],
    ['list', '--state-dir', f.stateDir, '--state-dir', f.stateDir],
    ['revoke'], ['revoke', '--id'], ['revoke', '--id', 'x', '--id', 'y'],
    ['serve', '--port', '39741oops'], ['serve', '--port', '0'], ['serve', '--port', '65536'],
    ['serve', '--port', '+80'], ['serve', '--port', '80.5'], ['serve', '--port', '1e3'],
    ['serve', '--port', '80', '--port', '81'], ['serve', '--host', '0.0.0.0'], ['serve', '--host', '::'],
    ['serve', '--allowed-host', 'https://example.com'],
    [...f.args, '--out', f.output, '--name', 'duplicate'],
    [...f.args, '--out', f.output, '--out', f.output],
    [...f.args, '--out', f.output, '--unknown', 'x'],
    [...f.args, '--out', f.output, '--allow', '../outside'],
    [...f.args, '--out', f.output, '--allow', '/absolute'],
    [...f.args, '--out', f.output, '--expires-hours', '0'],
    [...f.args, '--out', f.output, '--expires-hours', 'NaN'],
    [...f.args, '--out', f.output, '--expires-hours', '8761'],
    [...f.args, '--out', f.output, '--base-url', 'http://example.com'],
    [...f.args, '--out', f.output, '--base-url', 'https://example.com?token=secret'],
    [...f.args, '--out', f.output, '--base-url', 'https://user:secret@example.com'],
    [...f.args, '--out', f.output, '--base-url', 'https://example.com/subpath'],
    ['grant', '--root', 'relative', '--name', 'demo', '--out', f.output, '--state-dir', f.stateDir]
  ];
  for (const args of cases) rejected(run(args));
  assert.deepEqual(await f.records(), []);
});

test('CLI revokes the new grant if exclusive output creation fails after preflight', async t => {
  const f = await fixture(t);
  // The existing procfs fd directory passes preflight, but cannot create arbitrary files.
  const failure = f.grant('/proc/self/fd/project-readonly-mcp-unwritable-output');
  rejected(failure);
  assert.match(failure.stderr, /新授权已撤销/);
  assert.deepEqual(await f.records(), []);
});
