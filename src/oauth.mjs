import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { constants as C } from 'node:fs';
import { mkdir, open, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { authenticate, getGrant } from './store.mjs';
const random = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('base64url');
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SCOPE = 'project:read';
const WRITE_SCOPE = 'project:write';
const grantScope = grant => grant?.permission === 'read-write' ? SCOPE + ' ' + WRITE_SCOPE : SCOPE;
function scopeWithin(requested, allowed) {
  if (typeof requested !== 'string' || !requested.length) return null;
  const parts = requested.split(' ');
  if (parts.some(p => !p || !allowed.split(' ').includes(p)) || new Set(parts).size !== parts.length || !parts.includes(SCOPE)) return null;
  return parts.includes(WRITE_SCOPE) ? SCOPE + ' ' + WRITE_SCOPE : SCOPE;
}
const live = grant => grant && Date.parse(grant.expiresAt) > Date.now();
class OAuthError extends Error { constructor(code, status = 400, description) { super(code); this.status = status; this.description = description; } }
function required(params, names) {
  for (const name of names) if (!params[name]) throw new OAuthError('invalid_request', 400, 'Missing required OAuth parameter: ' + name + '.');
}
function reply(res, value, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Pragma: 'no-cache', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(value));
}
async function body(req, json = false) {
  if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith(json ? 'application/json' : 'application/x-www-form-urlencoded')) throw new OAuthError('invalid_request', 415, 'Expected Content-Type: ' + (json ? 'application/json' : 'application/x-www-form-urlencoded') + '.');
  let text = ''; for await (const part of req) { text += part; if (Buffer.byteLength(text) > 16384) throw new OAuthError('invalid_request', 413, 'OAuth request body exceeds 16384 bytes.'); }
  if (json) { try { return JSON.parse(text); } catch { throw new OAuthError('invalid_request', 400, 'Request body must be valid JSON.'); } }
  const params = new URLSearchParams(text);
  if ([...params.keys()].some(key => params.getAll(key).length !== 1)) throw new OAuthError('invalid_request', 400, 'Each OAuth form parameter must occur exactly once.');
  return Object.fromEntries(params);
}
function redirectUri(value) {
  try { const u = new URL(value); return typeof value === 'string' && value.length <= 2048 && !u.username && !u.password && !u.hash && !/[;'"\s]/.test(u.origin) && (u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(u.hostname))); } catch { return false; }
}
// OAuth credentials, consent transaction IDs and authorization codes are hashed at rest.
// Persist short-lived state so a plugin reload cannot strand an open consent page.
export class ProjectOAuth {
  constructor({ stateDir, origin, mcpPath = '/project-readonly/mcp', oauthPath = '/project-readonly/oauth' }) {
    this.stateDir = path.resolve(stateDir); this.origin = origin; this.mcpPath = mcpPath; this.oauthPath = oauthPath;
    this.clients = new Map(); this.access = new Map(); this.refresh = new Map(); this.pending = new Map(); this.codes = new Map(); this.rates = new Map(); this.queue = Promise.resolve();
  }
  get issuer() { return this.origin() + this.oauthPath; }
  resource(id) { return this.origin() + this.mcpPath + '/' + id; }
  metadataUrl(id) { return this.origin() + '/.well-known/oauth-protected-resource' + this.mcpPath + '/' + id; }
  async stateRoot() {
    await mkdir(this.stateDir, { recursive: true, mode: 0o700 });
    const fd = await open(this.stateDir, C.O_RDONLY | C.O_DIRECTORY | C.O_NOFOLLOW), st = await fd.stat();
    if (st.uid !== process.getuid() || (st.mode & 0o077)) { await fd.close(); throw new Error('PRIVATE_STATE_REQUIRED'); } return fd;
  }
  async init() {
    const root = await this.stateRoot(); let file;
    try {
      file = await open('/proc/self/fd/' + root.fd + '/oauth-state.json', C.O_RDONLY | C.O_NOFOLLOW | C.O_NONBLOCK);
      const st = await file.stat();
      if (!st.isFile() || st.nlink !== 1 || st.uid !== process.getuid() || (st.mode & 0o077) || st.size > 8 * 1024 * 1024) throw new Error('INVALID_OAUTH_STATE');
      const data = JSON.parse(await file.readFile('utf8'));
      if (data.version !== 1 || !['clients', 'access', 'refresh'].every(key => Array.isArray(data[key]))) throw new Error('INVALID_OAUTH_STATE');
      for (const key of ['clients', 'access', 'refresh', 'pending', 'codes']) {
        if (data[key] !== undefined && !Array.isArray(data[key])) throw new Error('INVALID_OAUTH_STATE');
        this[key] = new Map(data[key] ?? []);
      }
      this.clean();
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
    finally { await file?.close(); await root.close(); }
  }
  clean() { for (const table of [this.clients, this.access, this.refresh, this.pending, this.codes]) for (const [key, item] of table) if (item.expires <= Date.now()) table.delete(key); }
  async save() {
    const root = await this.stateRoot(), name = 'oauth-' + randomUUID() + '.tmp'; let file;
    try {
      file = await open('/proc/self/fd/' + root.fd + '/' + name, C.O_WRONLY | C.O_CREAT | C.O_EXCL | C.O_NOFOLLOW, 0o600);
      await file.writeFile(JSON.stringify({ version: 1, clients: [...this.clients], access: [...this.access], refresh: [...this.refresh], pending: [...this.pending], codes: [...this.codes] })); await file.sync(); await file.close(); file = undefined;
      await rename('/proc/self/fd/' + root.fd + '/' + name, '/proc/self/fd/' + root.fd + '/oauth-state.json');
    } finally { await file?.close(); await unlink('/proc/self/fd/' + root.fd + '/' + name).catch(() => {}); await root.close(); }
  }
  async authenticate(id, token) {
    const record = this.access.get(digest(token));
    if (!record || record.id !== id || record.resource !== this.resource(id) || record.expires <= Date.now()) return null;
    const grant = await getGrant(this.stateDir, id);
    if (!live(grant) || !scopeWithin(record.scope ?? SCOPE, grantScope(grant))) return null;
    return { ...grant, permission: (record.scope ?? SCOPE).split(' ').includes(WRITE_SCOPE) ? 'read-write' : 'read' };
  }
  async challenge(res, id) { res.setHeader('WWW-Authenticate', 'Bearer resource_metadata="' + this.metadataUrl(id) + '", scope="' + grantScope(await getGrant(this.stateDir, id)) + '"'); }
  discoveryPaths() { return ['/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server' + this.oauthPath, this.oauthPath + '/.well-known/oauth-authorization-server', '/.well-known/openid-configuration', '/.well-known/openid-configuration' + this.oauthPath, this.oauthPath + '/.well-known/openid-configuration']; }
  matches(raw) { const p = raw.split('?')[0]; return p === this.oauthPath || p.startsWith(this.oauthPath + '/') || p.startsWith('/.well-known/oauth-protected-resource' + this.mcpPath + '/') || this.discoveryPaths().includes(p); }
  async handle(req, res) {
    const run = this.queue.then(() => this.dispatch(req, res)); this.queue = run.catch(() => {});
    try { await run; } catch (error) {
      if (!res.headersSent) reply(res, { error: error instanceof OAuthError ? error.message : 'server_error', ...(error instanceof OAuthError && error.description ? { error_description: error.description } : {}) }, error instanceof OAuthError ? error.status : 500);
    }
  }
  async dispatch(req, res) {
    this.clean(); const url = new URL(req.url, this.origin()), pth = url.pathname, now = Date.now();
    res.setHeader('Referrer-Policy', 'no-referrer');
    const cors = pth.endsWith('/token') || pth.endsWith('/register') || pth.startsWith('/.well-known/');
    if (cors) { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization'); }
    if (req.method === 'OPTIONS' && cors) { res.writeHead(204); res.end(); return; }
    if (req.method === 'GET' && this.discoveryPaths().includes(pth)) return reply(res, {
      issuer: this.issuer, authorization_response_iss_parameter_supported: true, authorization_endpoint: this.issuer + '/authorize', token_endpoint: this.issuer + '/token', registration_endpoint: this.issuer + '/register', response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post', 'none'], code_challenge_methods_supported: ['S256'], scopes_supported: [SCOPE, WRITE_SCOPE]
    });
    const metadataPrefix = '/.well-known/oauth-protected-resource' + this.mcpPath + '/';
    if (req.method === 'GET' && pth.startsWith(metadataPrefix) && /^[A-Za-z0-9_-]{43}$/.test(pth.slice(metadataPrefix.length)) && !url.search) {
      const scope = grantScope(await getGrant(this.stateDir, pth.slice(metadataPrefix.length)));
      return reply(res, { resource: this.resource(pth.slice(metadataPrefix.length)), authorization_servers: [this.issuer], scopes_supported: scope.split(' '), bearer_methods_supported: ['header'], resource_name: 'Project sharing' });
    }
    const rateKey = req.socket.remoteAddress ?? 'unknown';
    for (const [key, value] of this.rates) if (value.until <= now) this.rates.delete(key);
    const rate = this.rates.get(rateKey) ?? { count: 0, until: now + 60000 }; this.rates.set(rateKey, rate);
    if (++rate.count > 120 || this.rates.size > 2000) throw new OAuthError('temporarily_unavailable', 429);
    if (req.method === 'POST' && pth === this.oauthPath + '/register') {
      const input = await body(req, true);
      if (!input || !Array.isArray(input.redirect_uris) || !input.redirect_uris.length || input.redirect_uris.length > 10 || !input.redirect_uris.every(redirectUri)) throw new OAuthError('invalid_redirect_uri');
      const method = input.token_endpoint_auth_method ?? 'client_secret_basic';
      if (!['none', 'client_secret_basic', 'client_secret_post'].includes(method)) throw new OAuthError('invalid_client_metadata');
      if ((input.grant_types && (!Array.isArray(input.grant_types) || input.grant_types.some(v => !['authorization_code', 'refresh_token'].includes(v)))) || (input.response_types && (!Array.isArray(input.response_types) || input.response_types.some(v => v !== 'code')))) throw new OAuthError('invalid_client_metadata');
      if (this.clients.size >= 1000) throw new OAuthError('temporarily_unavailable', 503);
      const client_id = random(), name = typeof input.client_name === 'string' ? input.client_name.slice(0, 120) : 'MCP client';
      const secret = method === 'none' ? undefined : random();
      this.clients.set(client_id, { redirect_uris: input.redirect_uris, name, method, secretHash: secret ? digest(secret) : undefined, expires: now + 365 * 86400000 }); await this.save();
      return reply(res, { client_id, ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}), client_id_issued_at: Math.floor(now / 1000), client_name: name, redirect_uris: input.redirect_uris, token_endpoint_auth_method: method, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }, 201);
    }
    if (req.method === 'GET' && pth === this.oauthPath + '/authorize') {
      if ([...url.searchParams.keys()].some(k => url.searchParams.getAll(k).length !== 1)) throw new OAuthError('invalid_request', 400, 'Each OAuth authorization parameter must occur exactly once.');
      const p = Object.fromEntries(url.searchParams), client = this.clients.get(p.client_id);
      if (!client || !client.redirect_uris.includes(p.redirect_uri) || !redirectUri(p.redirect_uri)) throw new OAuthError('invalid_client');
      if (p.response_type !== 'code') throw new OAuthError('invalid_request', 400, 'response_type must be code.');
      if (p.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge ?? '')) throw new OAuthError('invalid_request', 400, 'A valid PKCE code_challenge with code_challenge_method=S256 is required.');
      if ((p.state?.length ?? 0) > 2048) throw new OAuthError('invalid_request', 400, 'state exceeds 2048 characters.');
      const resourcePrefix = this.origin() + this.mcpPath + '/';
      if (!p.resource?.startsWith(resourcePrefix) || !/^[A-Za-z0-9_-]{43}$/.test(p.resource.slice(resourcePrefix.length))) throw new OAuthError('invalid_target');
      const id = p.resource.slice(resourcePrefix.length), grant = await getGrant(this.stateDir, id);
      if (!live(grant)) throw new OAuthError('access_denied');
      const scope = p.scope === undefined ? grantScope(grant) : scopeWithin(p.scope, grantScope(grant));
      if (!scope) throw new OAuthError('invalid_scope', 400, 'Requested scope exceeds project permissions.');
      p.scope = scope;
      const write = scope.includes(WRITE_SCOPE);
      const permissionLabel = write ? '允许读写项目 / Allow read-write access' : '允许读取项目 / Allow read-only access';
      if (this.pending.size >= 1000 || this.codes.size >= 1000) throw new OAuthError('temporarily_unavailable', 503);
      const transaction = random();
      const authorization = Object.fromEntries(['client_id', 'redirect_uri', 'response_type', 'scope', 'state', 'resource', 'code_challenge', 'code_challenge_method'].map(key => [key, p[key]]));
      this.pending.set(digest(transaction), { ...authorization, id, expires: now + 600000 }); await this.save();
      const callback = new URL(p.redirect_uri);
      // Chromium also checks form-action on the redirect after POST /approve.
      // Permit only this registered callback origin, or a successful consent gets stranded.
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' " + callback.origin + "; frame-ancestors 'none'; base-uri 'none'" });
      res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>授权项目访问 · DSH</title><style>:root{color-scheme:light dark;font-family:system-ui,sans-serif}body{margin:0;padding:32px 20px;line-height:1.65}main{max-width:560px;margin:32px auto}h1{font-size:24px}p,li{overflow-wrap:anywhere}label{display:block;margin-top:24px}input,button{box-sizing:border-box;font:inherit;width:100%;padding:12px;margin-top:8px;border:1px solid #888;border-radius:8px;min-height:48px}button{cursor:pointer;background:#245c43;color:white;border:0}small{display:block;margin-top:16px}code{overflow-wrap:anywhere}</style><main><h1>' + permissionLabel + '</h1><p><strong>' + escape(client.name) + '</strong> 请求连接 <strong>' + escape(grant.name) + '</strong>。</p><p>返回客户端 / Return to: <code>' + escape(callback.origin + callback.pathname) + '</code></p><p>' + (write ? '允许浏览、搜索、读取、新建和修改以下范围内的文件；此客户端可更改项目代码。' : '仅允许浏览、搜索和读取以下范围：') + '</p><ul>' + grant.allow.map(p => '<li><code>' + escape(p) + '</code></li>').join('') + '</ul><p>授权到期：' + escape(grant.expiresAt) + '</p><form method="post" action="' + this.oauthPath + '/approve"><input type="hidden" name="transaction" value="' + transaction + '"><label>粘贴本项目的访问凭证 / Project credential<input type="password" name="credential" required autocomplete="off" maxlength="43" minlength="43"></label><button name="decision" value="allow">' + permissionLabel + '</button><button name="decision" value="deny" formnovalidate>取消 / Cancel</button></form><small>凭证来自 DSH「项目共享」。可在 DSH 随时撤销。请核对客户端与返回地址。</small></main></html>'); return;
    }
    if (req.method === 'POST' && pth === this.oauthPath + '/approve') {
      const originOk = !req.headers.origin || req.headers.origin === this.origin() || (req.headers.origin === 'null' && req.headers['sec-fetch-site'] === 'same-origin');
      const siteOk = !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin' || req.headers['sec-fetch-site'] === 'none';
      if (!originOk || !siteOk) throw new OAuthError('access_denied', 403);
      const p = await body(req); required(p, ['transaction', 'decision']);
      if (!['allow', 'deny'].includes(p.decision)) throw new OAuthError('invalid_request', 400, 'decision must be allow or deny.');
      const key = digest(p.transaction), transaction = this.pending.get(key);
      if (!transaction || transaction.expires <= now) throw new OAuthError('invalid_request', 400, 'Consent is no longer available (expired or already submitted). Restart authorization from the client.');
      if (transaction.resource !== this.resource(transaction.id)) throw new OAuthError('invalid_request', 400, 'The project address changed. Restart authorization from the client.');
      const target = new URL(transaction.redirect_uri);
      target.searchParams.set('iss', this.issuer);
      if (transaction.state !== undefined) target.searchParams.set('state', transaction.state);
      if (p.decision === 'deny') target.searchParams.set('error', 'access_denied');
      else {
        const grant = await authenticate(this.stateDir, transaction.id, p.credential ?? '');
        if (!grant || !scopeWithin(transaction.scope ?? SCOPE, grantScope(grant))) throw new OAuthError('access_denied', 403, 'The project credential is invalid or its grant has expired. Correct the credential and resubmit the consent form.');
        const code = random(); this.codes.set(digest(code), { ...transaction, expires: now + 60000 }); target.searchParams.set('code', code);
      }
      // Failed credentials must not invalidate the form; successful allow/deny remains single use.
      this.pending.delete(key); await this.save();
      // End the form navigation before following the client's redirect chain.
      // Chromium applies the original form-action to every HTTP redirect, including
      // the callback's later redirect to Gemini. A fresh document avoids that trap.
      if ((req.headers.accept ?? '').includes('text/html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Pragma: 'no-cache', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'" });
        const destination = escape(target.href);
        res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=' + destination + '"><title>返回客户端 · DSH</title><p>授权操作已完成，正在返回客户端。</p><p><a rel="noreferrer" href="' + destination + '">返回客户端 / Return to client</a></p></html>'); return;
      }
      res.writeHead(302, { Location: target.href, 'Cache-Control': 'no-store' }); res.end(); return;
    }
    if (req.method === 'POST' && pth === this.oauthPath + '/token') {
      const p = await body(req); required(p, ['grant_type']); let record;
      let basic = false;
      if (req.headers.authorization) {
        const match = /^Basic ([A-Za-z0-9+/=]+)$/.exec(req.headers.authorization);
        if (!match || p.client_secret !== undefined) throw new OAuthError('invalid_client', 401);
        const decoded = Buffer.from(match[1], 'base64').toString('utf8'), colon = decoded.indexOf(':');
        if (colon < 0) throw new OAuthError('invalid_client', 401);
        try { const id = decodeURIComponent(decoded.slice(0, colon)); if (p.client_id && p.client_id !== id) throw new Error(); p.client_id = id; p.client_secret = decodeURIComponent(decoded.slice(colon + 1)); basic = true; } catch { throw new OAuthError('invalid_client', 401); }
      }
      const client = this.clients.get(p.client_id);
      if (!client || (client.method === 'none' ? basic || p.client_secret !== undefined : (basic !== (client.method === 'client_secret_basic') || !p.client_secret || digest(p.client_secret) !== client.secretHash))) throw new OAuthError('invalid_client', 401);
      if (p.grant_type === 'authorization_code') {
        required(p, ['code', 'redirect_uri', 'code_verifier']);
        const key = digest(p.code); record = this.codes.get(key);
        if (record) { this.codes.delete(key); await this.save(); }
        if (!record || record.expires <= now || record.client_id !== p.client_id || record.redirect_uri !== p.redirect_uri || !/^[A-Za-z0-9._~-]{43,128}$/.test(p.code_verifier ?? '') || digest(p.code_verifier) !== record.code_challenge) throw new OAuthError('invalid_grant');
      } else if (p.grant_type === 'refresh_token') {
        required(p, ['refresh_token']);
        const key = digest(p.refresh_token); record = this.refresh.get(key);
        if (!record || record.expires <= now || record.client_id !== p.client_id) throw new OAuthError('invalid_grant');
      } else throw new OAuthError('unsupported_grant_type');
      // This grant has exactly one resource; omission cannot broaden its audience.
      if (record.resource !== this.resource(record.id) || (p.resource !== undefined && p.resource !== record.resource)) throw new OAuthError('invalid_target', 400, 'resource and scope must match the authorized project.');
      const grant = await getGrant(this.stateDir, record.id);
      if (!live(grant)) throw new OAuthError('invalid_grant');
      const authorizedScope = scopeWithin(record.scope ?? SCOPE, grantScope(grant));
      if (!authorizedScope) throw new OAuthError('invalid_grant');
      const scope = p.scope === undefined ? authorizedScope : scopeWithin(p.scope, authorizedScope);
      if (!scope) throw new OAuthError('invalid_scope', 400, 'Scope cannot exceed the original consent.');
      if (this.access.size >= 5000 || this.refresh.size >= 5000) throw new OAuthError('temporarily_unavailable', 503);
      if (p.grant_type === 'refresh_token' && client.method === 'none') this.refresh.delete(digest(p.refresh_token));
      const access_token = random(), refresh_token = p.grant_type === 'refresh_token' && client.method !== 'none' ? p.refresh_token : random(), expires = Math.min(now + 3600000, Date.parse(grant.expiresAt));
      const binding = { id: record.id, client_id: p.client_id, resource: record.resource, scope };
      this.access.set(digest(access_token), { ...binding, expires }); this.refresh.set(digest(refresh_token), { ...binding, expires: Date.parse(grant.expiresAt) }); await this.save();
      return reply(res, { access_token, token_type: 'Bearer', expires_in: Math.max(1, Math.floor((expires - now) / 1000)), refresh_token, scope });
    }
    if (['/approve', '/token', '/register'].some(suffix => pth === this.oauthPath + suffix)) {
      res.setHeader('Allow', 'POST');
      throw new OAuthError('invalid_request', 405, 'This endpoint requires POST. For consent, restart authorization from the client instead of refreshing the submitted form.');
    }
    throw new OAuthError('invalid_request', 404, 'Unknown OAuth endpoint. Use the endpoints advertised in OAuth metadata.');
  }
}
