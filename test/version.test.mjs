import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { VERSION_SOURCE, getCurrentCommit, checkVersion } from '../src/version.mjs';

const current = 'a'.repeat(40), latest = 'b'.repeat(40);
const ok = data => ({ ok: true, json: async () => data });

test('reads the local repository HEAD', async () => {
  assert.equal(await getCurrentCommit(), execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
});

test('checks commit ancestry and displays abbreviated hashes', async () => {
  for (const [status, expected] of [['ahead', true], ['behind', false]]) {
    const calls = [];
    const result = await checkVersion(async url => {
      calls.push(url);
      return calls.length === 1 ? ok({ sha: latest }) : ok({ status });
    }, current);
    assert.deepEqual(calls, [VERSION_SOURCE, 'https://api.github.com/repos/linxyfish/project-readonly-mcp/compare/' + current + '...' + latest]);
    assert.equal(result.currentVersion, current.slice(0, 12));
    assert.equal(result.latestVersion, latest.slice(0, 12));
    assert.equal(result.latestCommit, latest);
    assert.equal(result.updateAvailable, expected);
    assert.equal(result.status, 'ok');
  }
  const same = await checkVersion(async () => ok({ sha: current }), current);
  assert.equal(same.updateAvailable, false);
  assert.equal(same.status, 'ok');
});

test('does not claim success for unavailable or divergent histories', async () => {
  const cases = [
    [async () => { throw new Error('offline'); }, current],
    [async () => ({ ok: false }), current],
    [async () => ok({ sha: 'invalid' }), current],
    [async () => ok({ sha: latest }), null],
    [async url => url === VERSION_SOURCE ? ok({ sha: latest }) : ok({ status: 'diverged' }), current],
  ];
  for (const [mock, local] of cases) {
    const result = await checkVersion(mock, local);
    assert.equal(result.status, 'unavailable');
    assert.equal(result.updateAvailable, false);
  }
});
