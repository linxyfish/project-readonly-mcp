import { constants as C } from 'node:fs';
import { mkdir, open, realpath, readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { normalizeRelative, excluded, openScoped } from './files.mjs';

const ID = /^[A-Za-z0-9_-]{43}$/;
const hash = value => createHash('sha256').update(value).digest();
const inside = (child, parent) => child === parent || child.startsWith(parent + path.sep);
async function stateRoot(stateDir, create = false) {
  const absolute = path.resolve(stateDir);
  if (create) await mkdir(absolute, { recursive: true, mode: 0o700 });
  const fd = await open(absolute, C.O_RDONLY | C.O_DIRECTORY | C.O_NOFOLLOW);
  const st = await fd.stat();
  if ((st.mode & 0o077) !== 0 || st.uid !== process.getuid()) { await fd.close(); throw new Error('STATE_DIR_MUST_BE_PRIVATE_0700'); }
  return fd;
}
async function load(stateDir, id) {
  if (!ID.test(id)) return null;
  let root, file;
  try {
    root = await stateRoot(stateDir);
    file = await open('/proc/self/fd/' + root.fd + '/' + id + '.json', C.O_RDONLY | C.O_NOFOLLOW | C.O_NONBLOCK);
    const st = await file.stat();
    if (!st.isFile() || st.nlink !== 1 || st.size > 16384 || st.uid !== process.getuid() || (st.mode & 0o077)) return null;
    const grant = JSON.parse(await file.readFile('utf8'));
    if (grant.version !== 1 || grant.id !== id || !Array.isArray(grant.allow) || !/^[a-f0-9]{64}$/.test(grant.tokenHash)) return null;
    if (grant.allowTypes !== undefined && (!Array.isArray(grant.allowTypes) || grant.allowTypes.length !== grant.allow.length
      || grant.allowTypes.some(type => !['file', 'directory'].includes(type)))) return null;
    if (grant.permission !== undefined && !['read', 'read-write'].includes(grant.permission)) return null;
    grant.permission ??= 'read';
    return grant;
  } catch { return null; }
  finally { await file?.close(); await root?.close(); }
}
export async function validateProjectRoot(root, stateDir) {
  if (process.platform !== 'linux') throw new Error('LINUX_REQUIRED');
  if (typeof root !== 'string' || !path.isAbsolute(root)) throw new Error('ABSOLUTE_ROOT_REQUIRED');
  const canonicalRoot = await realpath(root);
  if (canonicalRoot === '/') throw new Error('FILESYSTEM_ROOT_NOT_ALLOWED');
  const state = await stateRoot(stateDir, true);
  let project;
  try {
    const canonicalState = await realpath(stateDir);
    if (inside(canonicalState, canonicalRoot) || inside(canonicalRoot, canonicalState)) throw new Error('STATE_MUST_BE_SEPARATE_FROM_PROJECT');
    project = await open(canonicalRoot, C.O_RDONLY | C.O_DIRECTORY | C.O_NOFOLLOW);
    const st = await project.stat();
    if (!st.isDirectory()) throw new Error('ROOT_MUST_BE_DIRECTORY');
    return { root: canonicalRoot, rootDev: String(st.dev), rootIno: String(st.ino) };
  } finally { await project?.close(); await state.close(); }
}
export async function createGrant({ stateDir, root, name = '项目共享', permission = 'read', allow = ['.'], expiresInHours = 24, baseUrl = 'http://127.0.0.1:39741' }) {
  if (typeof name !== 'string' || !name.trim() || name.length > 120 || /[\x00-\x1f\x7f]/.test(name)) throw new Error('INVALID_NAME');
  if (!Number.isFinite(expiresInHours) || expiresInHours <= 0 || expiresInHours > 8760) throw new Error('INVALID_EXPIRY');
  if (!['read', 'read-write'].includes(permission)) throw new Error('INVALID_PERMISSION');
  const base = new URL(baseUrl);
  if (base.username || base.password || base.search || base.hash || base.pathname !== '/' || !['http:', 'https:'].includes(base.protocol)) throw new Error('INVALID_BASE_URL');
  if (base.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error('HTTPS_REQUIRED_FOR_REMOTE');
  const project = await validateProjectRoot(root, stateDir);
  const state = await stateRoot(stateDir, true);
  try {
    if (!Array.isArray(allow) || !allow.length || allow.length > 32) throw new Error('INVALID_ALLOW_LIST');
    const allowed = [...new Set(allow.map(normalizeRelative))];
    if (allowed.some(excluded)) throw new Error('EXCLUDED_SCOPE');
    const id = randomBytes(32).toString('base64url');
    const token = randomBytes(32).toString('base64url');
    const grant = { version: 1, id, name: name.trim(), permission, ...project, allow: allowed,
      createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + expiresInHours * 3600000).toISOString(), tokenHash: hash(token).toString('hex') };
    // Both alternatives use descriptor-pinned, no-link checks. A failed directory
    // lookup never authorizes a path unless opening a regular nlink=1 file succeeds.
    const allowTypes = [];
    for (const prefix of allowed) {
      let fd, type;
      try { fd = await openScoped(grant, prefix, { directory: true }); type = 'directory'; }
      catch { fd = await openScoped(grant, prefix); type = 'file'; }
      await fd.close();
      allowTypes.push(type);
    }
    grant.allowTypes = allowTypes;
    const file = await open('/proc/self/fd/' + state.fd + '/' + id + '.json', C.O_WRONLY | C.O_CREAT | C.O_EXCL | C.O_NOFOLLOW, 0o600);
    try { await file.writeFile(JSON.stringify(grant, null, 2) + '\n'); await file.sync(); }
    catch (error) { await unlink('/proc/self/fd/' + state.fd + '/' + id + '.json').catch(() => {}); throw error; }
    finally { await file.close(); }
    return { id, url: base.origin + '/mcp/' + id, token, root: grant.root, name: grant.name, permission: grant.permission, expiresAt: grant.expiresAt };
  } finally { await state.close(); }
}
export async function authenticate(stateDir, id, token) {
  // The same response is used for unknown endpoints and wrong/expired credentials.
  const grant = await load(stateDir, id);
  const candidate = hash(typeof token === 'string' ? token : '');
  const expected = grant ? Buffer.from(grant.tokenHash, 'hex') : Buffer.alloc(32);
  const valid = timingSafeEqual(candidate, expected);
  if (!valid || !grant || Date.parse(grant.expiresAt) <= Date.now() || !Number.isFinite(Date.parse(grant.expiresAt))) return null;
  return grant;
}
export async function getGrant(stateDir, id) {
  const grant = await load(stateDir, id);
  if (!grant) return null;
  const { tokenHash, ...safe } = grant;
  return safe;
}
export async function listGrants(stateDir) {
  let fd;
  try {
    fd = await stateRoot(stateDir);
    const names = await readdir('/proc/self/fd/' + fd.fd);
    const results = [];
    for (const file of names) {
      if (!file.endsWith('.json')) continue;
      const grant = await load(stateDir, file.slice(0, -5));
      if (grant) { const { tokenHash, rootDev, rootIno, version, ...safe } = grant; results.push({ ...safe, expired: Date.parse(grant.expiresAt) <= Date.now() }); }
    }
    return results;
  } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  finally { await fd?.close(); }
}
export async function revokeGrant(stateDir, id) {
  if (!ID.test(id)) throw new Error('INVALID_GRANT_ID');
  const fd = await stateRoot(stateDir);
  try { await unlink('/proc/self/fd/' + fd.fd + '/' + id + '.json'); return true; }
  catch (e) { if (e.code === 'ENOENT') return false; throw e; }
  finally { await fd.close(); }
}
