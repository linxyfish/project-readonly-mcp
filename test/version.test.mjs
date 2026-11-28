import test from 'node:test';
import assert from 'node:assert/strict';
import { CURRENT_VERSION, VERSION_SOURCE, checkVersion, isNewerVersion } from '../src/version.mjs';

test('compares stable versions numerically', () => {
  assert.equal(isNewerVersion('0.10.0', '0.9.9'), true);
  assert.equal(isNewerVersion('1.0.0', '1.0.0'), false);
  assert.equal(isNewerVersion('0.3.0', '0.3.1'), false);
  assert.throws(() => isNewerVersion('v1.0.0', '1.0.0'));
});

test('version check reports newer version and handles errors without claiming success', async () => {
  const result = await checkVersion(async url => {
    assert.equal(url, VERSION_SOURCE);
    return { ok: true, json: async () => ({ name: '@local/project-readonly-mcp', version: '99.0.0' }) };
  });
  assert.equal(result.currentVersion, CURRENT_VERSION);
  assert.equal(result.latestVersion, '99.0.0');
  assert.equal(result.updateAvailable, true);
  for (const mock of [async () => { throw new Error('offline'); }, async () => ({ ok: false }), async () => ({ ok: true, json: async () => ({ name: 'wrong', version: '100.0.0' }) })]) {
    const failed = await checkVersion(mock);
    assert.equal(failed.status, 'unavailable');
    assert.equal(failed.latestVersion, null);
  }
});
