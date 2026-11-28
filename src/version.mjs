import { readFile } from 'node:fs/promises';

export const VERSION_SOURCE = 'https://raw.githubusercontent.com/linxyfish/project-readonly-mcp/main/package.json';
export const UPDATE_URL = 'https://github.com/linxyfish/project-readonly-mcp';
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
export const CURRENT_VERSION = manifest.version;

export function isNewerVersion(latest, current) {
  const a = versionPattern.exec(latest), b = versionPattern.exec(current);
  if (!a || !b) throw new Error('Invalid version');
  for (let i = 1; i <= 3; i++) {
    const x = BigInt(a[i]), y = BigInt(b[i]);
    if (x !== y) return x > y;
  }
  return false;
}

export async function checkVersion(fetchImpl = fetch) {
  try {
    const response = await fetchImpl(VERSION_SOURCE, { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' }, redirect: 'error' });
    if (!response.ok) throw new Error('Version source unavailable');
    const data = await response.json();
    if (data.name !== '@local/project-readonly-mcp' || typeof data.version !== 'string' || data.version.length > 50) throw new Error('Invalid version manifest');
    return { currentVersion: CURRENT_VERSION, latestVersion: data.version, updateAvailable: isNewerVersion(data.version, CURRENT_VERSION), updateUrl: UPDATE_URL, status: 'ok' };
  } catch {
    return { currentVersion: CURRENT_VERSION, latestVersion: null, updateAvailable: false, updateUrl: UPDATE_URL, status: 'unavailable' };
  }
}
