import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export const VERSION_SOURCE = 'https://api.github.com/repos/linxyfish/project-readonly-mcp/commits/main';
export const UPDATE_URL = 'https://github.com/linxyfish/project-readonly-mcp';
const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const run = promisify(execFile);
const validSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const shortSha = value => value?.slice(0, 12) ?? null;

export async function getCurrentCommit() {
  try {
    const options = { cwd: repositoryRoot, timeout: 5000, maxBuffer: 4096 };
    const { stdout: root } = await run('git', ['rev-parse', '--show-toplevel'], options);
    if (await realpath(root.trim()) !== await realpath(repositoryRoot)) return null;
    const { stdout } = await run('git', ['rev-parse', '--verify', 'HEAD^{commit}'], options);
    const sha = stdout.trim();
    return validSha(sha) ? sha : null;
  } catch { return null; }
}

export async function getCurrentVersion() { return shortSha(await getCurrentCommit()); }

export async function checkVersion(fetchImpl = fetch, currentCommit = undefined) {
  const current = currentCommit === undefined ? await getCurrentCommit() : currentCommit;
  let latest = null;
  try {
    const options = { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/vnd.github+json' }, redirect: 'error' };
    const response = await fetchImpl(VERSION_SOURCE, options);
    if (!response.ok) throw new Error('Commit source unavailable');
    const data = await response.json();
    if (!validSha(data.sha)) throw new Error('Invalid commit');
    latest = data.sha;
    if (!validSha(current)) throw new Error('Local commit unavailable');
    let updateAvailable = false;
    if (current !== latest) {
      const compare = await fetchImpl(UPDATE_URL.replace('github.com/', 'api.github.com/repos/') + '/compare/' + current + '...' + latest, options);
      if (!compare.ok) throw new Error('Commit comparison unavailable');
      const comparison = await compare.json();
      if (!['ahead', 'behind', 'identical'].includes(comparison.status)) throw new Error('Commit histories diverged');
      updateAvailable = comparison.status === 'ahead';
    }
    return { currentVersion: shortSha(current), latestVersion: shortSha(latest), latestCommit: latest, updateAvailable, updateUrl: UPDATE_URL, status: 'ok' };
  } catch {
    return { currentVersion: shortSha(validSha(current) ? current : null), latestVersion: shortSha(latest), updateAvailable: false, updateUrl: UPDATE_URL, status: 'unavailable' };
  }
}
