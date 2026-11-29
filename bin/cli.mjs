#!/usr/bin/env node
import { open, lstat, stat, realpath, unlink } from 'node:fs/promises';
import { isAbsolute, dirname, basename, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';

const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const defaultStateDir = resolve(packageRoot, '../.project-readonly-mcp-state');
const specifications = {
  serve: { 'state-dir': false, port: false, host: false, 'allowed-host': true, 'base-url': false },
  grant: { permission: false, root: false, name: false, allow: true, 'expires-hours': false, 'base-url': false, out: false, 'state-dir': false },
  list: { 'state-dir': false },
  revoke: { id: false, 'state-dir': false },
};
const help = `项目共享 MCP（Node.js 22+ / Linux）

用法：
  project-readonly-mcp serve [--state-dir path] [--port 39741] [--host 127.0.0.1]
                             [--allowed-host hostname ...] [--base-url https://mcp.example.com]
  project-readonly-mcp grant --root /absolute/project --name label --out path
                             [--allow subdir ...] [--expires-hours 24] [--permission read|read-write]
                             [--base-url http://127.0.0.1:39741] [--state-dir path]
  project-readonly-mcp list [--state-dir path]
  project-readonly-mcp revoke --id id [--state-dir path]

--allow 和 --allowed-host 可重复；其他参数不可重复。
默认状态目录：${defaultStateDir}
连接文件独占创建、权限 0600；终端不会输出 Bearer token。
serve 仅允许回环地址；远程接入须自行配置 HTTPS 反向代理。
`;

class CliError extends Error {}

function parse(argv) {
  if (argv.length === 0 || (argv.length === 1 && ['--help', '-h', 'help'].includes(argv[0]))) return null;
  const [command, ...args] = argv;
  if (!Object.hasOwn(specifications, command)) throw new CliError('未知命令；运行 --help 查看用法。');
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) return null;
  const options = Object.create(null);
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (!argument.startsWith('--') || !Object.hasOwn(specifications[command], argument.slice(2))) {
      throw new CliError('未知参数；运行 --help 查看用法。');
    }
    const key = argument.slice(2);
    const value = args[++index];
    if (value === undefined || value.length === 0 || value.startsWith('--') || value.includes('\0')) {
      throw new CliError(`--${key} 必须提供非空值。`);
    }
    if (Object.hasOwn(options, key) && !specifications[command][key]) throw new CliError(`--${key} 不可重复。`);
    if (specifications[command][key]) (options[key] ??= []).push(value);
    else options[key] = value;
  }
  return { command, options };
}

function required(options, key) {
  if (!Object.hasOwn(options, key)) throw new CliError(`缺少必需参数 --${key}。`);
  return options[key];
}

function portNumber(value = '39741') {
  if (!/^[1-9][0-9]*$/.test(value)) throw new CliError('--port 必须是 1–65535 的十进制整数。');
  const port = Number(value);
  if (!Number.isSafeInteger(port) || port > 65535) throw new CliError('--port 必须是 1–65535 的十进制整数。');
  return port;
}

function loopback(host) {
  return host === 'localhost' || host === '::1' || (isIP(host) === 4 && host.split('.')[0] === '127');
}

function baseUrl(value = 'http://127.0.0.1:39741') {
  let url;
  try { url = new URL(value); } catch { throw new CliError('--base-url 必须是有效 HTTP(S) URL。'); }
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new CliError('--base-url 只接受无凭据、无查询串、无片段的 HTTP(S) 域名根 URL。');
  }
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '::1'].includes(hostname)) throw new CliError('远程明文 HTTP 不受支持；请配置 HTTPS 反向代理。');
  return url.href.replace(/\/$/, '');
}

function allowPaths(values = ['.']) {
  for (const value of values) {
    if (isAbsolute(value) || value.includes('\\') || value.split('/').includes('..')) {
      throw new CliError('--allow 必须是项目内的相对子目录，不得含 .. 或反斜杠。');
    }
  }
  return values;
}

async function preflightOutput(outputPath, root) {
  const canonicalParent = await realpath(dirname(outputPath)).catch(() => {
    throw new CliError('--out 的父目录必须已存在。');
  });
  const canonicalRoot = await realpath(root);
  const inside = relative(canonicalRoot, canonicalParent);
  if (inside === '' || (!inside.startsWith('../') && inside !== '..' && !isAbsolute(inside))) {
    throw new CliError('--out 必须位于授权项目之外，不能通过符号链接指向项目内部。');
  }
  outputPath = resolve(canonicalParent, basename(outputPath));
  let parent;
  try { parent = await stat(dirname(outputPath)); } catch { throw new CliError('--out 的父目录必须已存在。'); }
  if (!parent.isDirectory()) throw new CliError('--out 的父路径必须是目录。');
  try {
    await lstat(outputPath);
    throw new CliError('--out 已存在；拒绝覆盖文件、目录或符号链接。');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error instanceof CliError ? error : new CliError('无法检查 --out 路径。');
  }
  return outputPath;
}

async function saveConnection(outputPath, connection) {
  let handle;
  let identity;
  try {
    // wx is an exclusive create: even a race after preflight cannot overwrite.
    handle = await open(outputPath, 'wx', 0o600);
    identity = await handle.stat();
    await handle.chmod(0o600);
    await handle.writeFile(`${JSON.stringify(connection, null, 2)}\n`, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    if (identity) {
      try {
        const current = await lstat(outputPath);
        if (current.dev === identity.dev && current.ino === identity.ino) await unlink(outputPath);
      } catch {}
    }
    throw error;
  }
}

async function grant(options, stateDir) {
  const root = required(options, 'root');
  if (!isAbsolute(root)) throw new CliError('--root 必须是绝对路径。');
  const name = required(options, 'name');
  const requestedOutputPath = resolve(required(options, 'out'));
  const allow = allowPaths(options.allow);
  const expires = options['expires-hours'] ?? '24';
  if (!/^(?:[0-9]+)(?:\.[0-9]+)?$/.test(expires) || !Number.isFinite(Number(expires)) || Number(expires) <= 0 || Number(expires) > 8760) {
    throw new CliError('--expires-hours 必须是大于 0 且不超过 8760 的有限小时数。');
  }
  const url = baseUrl(options['base-url']);
  const outputPath = await preflightOutput(requestedOutputPath, root);
  const { createGrant, revokeGrant } = await import('../src/store.mjs');
  const created = await createGrant({ stateDir, root: resolve(root), name, permission: options.permission, allow, expiresInHours: Number(expires), baseUrl: url });
  try {
    const connection = { mcpServers: { [name]: { type: 'http', url: created.url, headers: { Authorization: `Bearer ${created.token}` } } } };
    await saveConnection(outputPath, connection);
  } catch {
    try {
      const revoked = await revokeGrant(stateDir, created.id);
      if (!revoked) throw new Error('Grant not found');
    } catch {
      throw new CliError(`连接文件写入失败，撤销也未确认成功；请立即执行 revoke --id ${JSON.stringify(created.id)}。`);
    }
    throw new CliError('连接文件写入失败；新授权已撤销。');
  } finally {
    created.token = undefined;
  }
  console.log(JSON.stringify({ id: created.id, name: created.name, out: outputPath }, null, 2));
}

async function main() {
  const parsed = parse(process.argv.slice(2));
  if (!parsed) { console.log(help); return; }
  if (process.platform !== 'linux') throw new CliError('仅支持启用 procfs 的 Linux 系统。');
  if (Number(process.versions.node.split('.')[0]) < 22) throw new CliError('需要 Node.js 22 或更新版本。');
  const { command, options } = parsed;
  const stateDir = resolve(options['state-dir'] ?? defaultStateDir);
  if (command === 'grant') return grant(options, stateDir);
  if (command === 'serve') {
    const port = portNumber(options.port);
    const host = options.host ?? '127.0.0.1';
    if (!loopback(host)) throw new CliError('--host 仅允许回环地址；远程接入请使用 HTTPS 反向代理。');
    const allowedHosts = options['allowed-host'] ?? [];
    for (const allowedHost of allowedHosts) {
      if (!/^(?:[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?|\[::1\])$/.test(allowedHost)) {
        throw new CliError('--allowed-host 必须是主机名（不含协议、端口或路径）。');
      }
    }
    const { startServer } = await import('../src/server.mjs');
    const server = await startServer({ stateDir, host: host === 'localhost' ? '127.0.0.1' : host, port, allowedHosts, publicOrigin: options['base-url'] === undefined ? undefined : baseUrl(options['base-url']) });
    server.on('error', () => { console.error('服务发生错误。'); process.exitCode = 1; });
    let stopping = false;
    const stop = () => {
      if (stopping) return;
      stopping = true;
      server.close((error) => { if (error) process.exitCode = 1; });
      server.closeIdleConnections?.();
      const timer = setTimeout(() => { server.closeAllConnections?.(); }, 5000);
      timer.unref();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    console.log(`MCP 服务已启动（回环监听 ${host}:${port}）。`);
    return;
  }
  if (command === 'list') {
    const { listGrants } = await import('../src/store.mjs');
    const grants = await listGrants(stateDir);
    console.log(JSON.stringify(grants.map(({ id, name, permission, root, expiresAt, allow, createdAt, expired }) => ({ id, name, permission, root, expiresAt, allow, createdAt, expired })), null, 2));
    return;
  }
  const id = required(options, 'id');
  const { revokeGrant } = await import('../src/store.mjs');
  const revoked = await revokeGrant(stateDir, id);
  if (!revoked) throw new CliError('未找到可撤销的授权。');
  console.log(JSON.stringify({ id, revoked: true }));
}

main().catch((error) => {
  // Never emit raw core errors, stack traces, or grant objects containing secrets.
  console.error(error instanceof CliError ? error.message : '操作失败；请检查项目路径、状态目录、权限及依赖安装。');
  process.exitCode = 1;
});
