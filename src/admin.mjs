import { constants as C } from 'node:fs';
import { mkdir, open, rename, unlink, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createGrant, getGrant, listGrants, revokeGrant, validateProjectRoot } from './store.mjs';
import { listDirectory, openScoped } from './files.mjs';
import { getCurrentCommit, checkVersion } from './version.mjs';
import { ProjectUpdater, UpdateError } from './update.mjs';

export const MCP_PATH = '/project-readonly/mcp';
const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
class AdminError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: HEADERS });
export function normalizeOrigin(value) {
  if (typeof value !== 'string' || value.length > 2048) throw new AdminError('请填写有效的 HTTP 或 HTTPS 访问地址。');
  let url; try { url = new URL(value); } catch { throw new AdminError('请填写完整访问地址，例如 https://mcp.example.com。'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new AdminError('访问地址只包含协议、域名和端口，不要填写路径或凭证。');
  return url.origin;
}
function exact(input, keys) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !keys.includes(key))) throw new AdminError('请求参数不符合接口要求。');
}
async function privateState(stateDir) {
  await mkdir(stateDir, { recursive: true, mode: 0o700 });
  const fd = await open(stateDir, C.O_RDONLY | C.O_DIRECTORY | C.O_NOFOLLOW);
  const st = await fd.stat();
  if ((st.mode & 0o077) || st.uid !== process.getuid()) { await fd.close(); throw new AdminError('授权存储目录必须属于当前用户且权限为 0700。', 500); }
  return fd;
}
export class ProjectReadonlyAdmin {
  constructor({ stateDir, defaultOrigin, workspaceOptions = async () => [], updater, currentCommit }) {
    this.stateDir = path.resolve(stateDir); this.defaultOrigin = normalizeOrigin(defaultOrigin); this.workspaceOptions = workspaceOptions; this.publicOrigin = ''; this.queue = Promise.resolve();
    this.updater = updater ?? new ProjectUpdater({ stateDir: this.stateDir });
    this.currentCommit = currentCommit === undefined ? getCurrentCommit() : Promise.resolve(currentCommit);
  }
  async init() {
    const root = await privateState(this.stateDir); let file;
    try {
      file = await open('/proc/self/fd/' + root.fd + '/plugin-settings.json', C.O_RDONLY | C.O_NOFOLLOW | C.O_NONBLOCK);
      const st = await file.stat();
      if (!st.isFile() || st.nlink !== 1 || st.size > 4096 || (st.mode & 0o077)) throw new Error('INVALID_SETTINGS');
      const saved = JSON.parse(await file.readFile('utf8'));
      this.publicOrigin = saved.publicOrigin ? normalizeOrigin(saved.publicOrigin) : '';
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    finally { await file?.close(); await root.close(); }
  }
  get origin() { return this.publicOrigin || this.defaultOrigin; }
  get allowedHosts() { return [...new Set([new URL(this.defaultOrigin).host, new URL(this.origin).host])]; }
  async saveOrigin(input) {
    exact(input, ['publicOrigin']);
    if (typeof input.publicOrigin !== 'string') throw new AdminError('访问地址格式错误。');
    const origin = input.publicOrigin.trim() ? normalizeOrigin(input.publicOrigin.trim()) : '';
    const root = await privateState(this.stateDir), name = 'settings-' + randomUUID() + '.tmp'; let file;
    try {
      file = await open('/proc/self/fd/' + root.fd + '/' + name, C.O_WRONLY | C.O_CREAT | C.O_EXCL | C.O_NOFOLLOW, 0o600);
      await file.writeFile(JSON.stringify({ version: 1, publicOrigin: origin }) + '\n'); await file.sync(); await file.close(); file = undefined;
      await rename('/proc/self/fd/' + root.fd + '/' + name, '/proc/self/fd/' + root.fd + '/plugin-settings.json');
      this.publicOrigin = origin;
    } finally { await file?.close(); await unlink('/proc/self/fd/' + root.fd + '/' + name).catch(() => {}); await root.close(); }
    return this.status();
  }
  async status() {
    return { version: (await this.currentCommit)?.slice(0, 12) ?? null, updateSupported: typeof this.updater.reload === 'function', geminiWeb: { authentication: 'oauth2.1', dynamicClientRegistration: true, publicHttpsRequired: true, httpsConfigured: this.origin.startsWith('https:') }, publicOrigin: this.publicOrigin, effectiveOrigin: this.origin, mcpPath: MCP_PATH,
      transport: 'streamable-http', security: this.origin.startsWith('https:') ? 'https' : 'http', workspaces: await this.workspaceOptions(),
      chatgpt: { authentication: 'oauth2.1', dynamicClientRegistration: true, publicHttpsRequired: true, httpsConfigured: this.origin.startsWith('https:'), retrievalTools: ['search', 'fetch'] },
      permissions: ['read', 'read-write'], writeCapabilities: ['write_file', 'edit_file'],
      capabilities: ['get_project_overview', 'list_directory', 'find_files', 'search_text', 'read_file', 'search', 'fetch'] };
  }
  async grants() {
    return { grants: (await listGrants(this.stateDir)).map(grant => ({ ...grant, url: this.origin + MCP_PATH + '/' + grant.id })) };
  }
  async browse(input) {
    exact(input, ['root', 'path', 'offset']);
    if (typeof input.root !== 'string' || !path.isAbsolute(input.root)) throw new AdminError('请填写 DSH 服务器上的项目绝对路径。');
    const root = await realpath(input.root), state = await realpath(this.stateDir);
    if (root === '/' || root === state || root.startsWith(state + '/') || state.startsWith(root + '/')) throw new AdminError('请选择独立项目目录，不要包含插件授权存储。');
    const st = await stat(root);
    if (!st.isDirectory()) throw new AdminError('项目根路径必须是目录。');
    if (input.offset !== undefined && (!Number.isSafeInteger(input.offset) || input.offset < 0 || input.offset > 5000)) throw new AdminError('目录分页参数错误。');
    const result = await listDirectory({ root, rootDev: String(st.dev), rootIno: String(st.ino), allow: ['.'] }, { path: input.path ?? '.', offset: input.offset ?? 0, limit: 100 });
    return { root, ...result };
  }
  connection(created) {
    const url = this.origin + MCP_PATH + '/' + created.id;
    const authorization = 'Bearer ' + created.token;
    return { id: created.id, name: created.name, permission: created.permission, url, token: created.token, expiresAt: created.expiresAt,
      geminiWeb: { url, authentication: 'oauth2.1', dynamicClientRegistration: true, publicHttpsRequired: true, httpsConfigured: this.origin.startsWith('https:'), setupUrl: 'https://gemini.google.com/app', helpUrl: 'https://support.google.com/gemini?p=lm_custom_connections' },
      chatgpt: { url, authentication: 'oauth2.1', dynamicClientRegistration: true, publicHttpsRequired: true, httpsConfigured: this.origin.startsWith('https:'), setupUrl: 'https://chatgpt.com/plugins', helpUrl: 'https://developers.openai.com/zh-Hans/api/docs/mcp', retrievalTools: ['search', 'fetch'] },
      geminiConfig: { mcpServers: { 'dsh-project': { httpUrl: url, headers: { Authorization: authorization } } } },
      genericConfig: { mcpServers: { 'dsh-project': { type: 'http', url, headers: { Authorization: authorization } } } } };
  }
  async create(input) {
    exact(input, ['root', 'name', 'allow', 'expiresInHours', 'permission']);
    if (input.permission !== undefined && !['read', 'read-write'].includes(input.permission)) throw new AdminError('权限必须为只读（read）或读写（read-write）。');
    if (!Array.isArray(input.allow) || !input.allow.length) throw new AdminError('至少选择一个允许访问的文件或目录。');
    const created = await createGrant({ stateDir: this.stateDir, root: input.root, name: input.name, permission: input.permission, allow: input.allow, expiresInHours: input.expiresInHours ?? 24 });
    return this.connection(created);
  }
  async revoke(input) {
    exact(input, ['id']);
    if (typeof input.id !== 'string') throw new AdminError('授权编号错误。');
    const revoked = await revokeGrant(this.stateDir, input.id);
    if (!revoked) throw new AdminError('授权已撤销或不存在。', 404);
    return { revoked: true, id: input.id };
  }
  async rotate(input) {
    exact(input, ['id']);
    if (typeof input.id !== 'string') throw new AdminError('授权编号错误。');
    const old = await getGrant(this.stateDir, input.id);
    if (!old || Date.parse(old.expiresAt) <= Date.now()) throw new AdminError('授权已失效，请新建授权。', 404);
    const project = await validateProjectRoot(old.root, this.stateDir);
    if (project.rootDev !== old.rootDev || project.rootIno !== old.rootIno) throw new AdminError('项目目录已经变更，请重新选择范围并创建授权。');
    const expectedTypes = old.allowTypes ?? old.allow.map(() => 'directory');
    for (let index = 0; index < old.allow.length; index++) { const fd = await openScoped(old, old.allow[index], { directory: expectedTypes[index] === 'directory' }); await fd.close(); }
    const created = await createGrant({ stateDir: this.stateDir, root: old.root, name: old.name, permission: old.permission, allow: old.allow, expiresInHours: (Date.parse(old.expiresAt) - Date.now()) / 3600000 });
    try {
      const next = await getGrant(this.stateDir, created.id);
      if (!next || next.rootDev !== old.rootDev || next.rootIno !== old.rootIno || JSON.stringify(next.allowTypes) !== JSON.stringify(expectedTypes)) throw new Error('SCOPE_CHANGED');
      if (!await revokeGrant(this.stateDir, old.id)) throw new Error('REVOKE_FAILED');
    }
    catch (e) { await revokeGrant(this.stateDir, created.id); throw e; }
    return this.connection(created);
  }
  async request(action, request) {
    try {
      if (request.headers.get('sec-fetch-site') === 'cross-site') throw new AdminError('只允许从当前 DSH 页面操作。', 403);
      if (request.method !== 'GET' && request.headers.get('x-dsh-project-readonly') !== '1') throw new AdminError('缺少页面操作标识。', 403);
      if (action === 'status' && request.method === 'GET') return json(await this.status());
      if (action === 'version' && request.method === 'GET') return json(await checkVersion(fetch, await this.currentCommit));
      if (action === 'update' && request.method === 'GET') return json({ ...await this.updater.status(), updateSupported: typeof this.updater.reload === 'function' });
      if (action === 'grants' && request.method === 'GET') return json(await this.grants());
      if (!['POST', 'PUT'].includes(request.method)) throw new AdminError('不支持此请求方法。', 405);
      if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) throw new AdminError('请使用 JSON 请求。', 415);
      const text = await request.text();
      if (Buffer.byteLength(text) > 16384) throw new AdminError('请求过大。', 413);
      let input; try { input = JSON.parse(text); } catch { throw new AdminError('请求不是有效 JSON。'); }
      if (action === 'browse' && request.method === 'POST') return json(await this.browse(input));
      if (action === 'update' && request.method === 'POST') {
        exact(input, []);
        return json(await this.updater.start(), 202);
      }
      const operation = action === 'settings' && request.method === 'PUT' ? () => this.saveOrigin(input)
        : action === 'grants' && request.method === 'POST' ? () => this.create(input)
        : action === 'revoke' && request.method === 'POST' ? () => this.revoke(input)
        : action === 'rotate' && request.method === 'POST' ? () => this.rotate(input) : null;
      if (!operation) throw new AdminError('接口不存在。', 404);
      const running = this.queue.then(operation); this.queue = running.catch(() => {});
      return json(await running);
    } catch (error) {
      const known = error instanceof AdminError || error instanceof UpdateError;
      return json({ error: known ? error.message : '操作失败：请检查项目路径、可读权限、授权范围和有效期。', code: known ? 'INVALID_REQUEST' : 'OPERATION_FAILED' }, known ? error.status : 400);
    }
  }
}
