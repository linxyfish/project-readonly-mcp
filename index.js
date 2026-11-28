import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { ProjectReadonlyAdmin, MCP_PATH } from './src/admin.mjs';
import { createMcpHandler } from './src/server.mjs';
import { ProjectOAuth } from './src/oauth.mjs';
import { ProjectUpdater } from './src/update.mjs';
import { getCurrentCommit } from './src/version.mjs';

export const name = 'project-readonly-mcp';
export const inject = ['webServer', 'connection', 'clientModules'];
// Capture the root and entry before reconciliation disposes this plugin context.
// ProjectUpdater owns the exclusive section around both application and rollback.
export function createUpdateRuntime(ctx) {
  const root = ctx.root, entryId = ctx.fiber?.entry?.id;
  const hmr = root?.get('hmr');
  if (!entryId || typeof hmr?.runExclusive !== 'function' || typeof hmr?.reconcileProfile !== 'function') return {};
  return {
    exclusive: operation => hmr.runExclusive(operation),
    reload: async () => {
      const result = await hmr.reconcileProfile([entryId]);
      if (result.restartReason || result.pending.length || result.warnings.length) {
        throw new Error(`宿主未能完整重载插件（restartReason: ${result.restartReason ?? 'none'}, pending: ${result.pending.length}, warnings: ${result.warnings.length}）。`);
      }
      const entry = [...root.get('loader').entries()].find(item => item.id === entryId);
      if (entry?.fiber?.state !== 2) throw new Error('插件重载后未处于运行状态。');
      const revision = root.get('clientModules').rebuilt('@local/project-readonly-mcp');
      if (revision === undefined) throw new Error('插件客户端资源未能刷新。');
    }
  };
}

export async function apply(ctx, config = {}) {
  const currentCommit = await getCurrentCommit();
  // Refresh this plugin's served asset fingerprint when it is re-enabled.
  ctx.clientModules.rebuilt('@local/project-readonly-mcp');
  const stateDir = resolve(config.stateDir ?? fileURLToPath(new URL('../.project-readonly-mcp-state', import.meta.url)));
  const defaultOrigin = config.publicOrigin || ctx.webServer.getOrigin();
  const updater = new ProjectUpdater({ stateDir, ...createUpdateRuntime(ctx) });
  const admin = new ProjectReadonlyAdmin({ stateDir, defaultOrigin, updater, currentCommit, workspaceOptions: async () => {
    const registry = ctx.get('workspaceRegistry');
    if (!registry) return [];
    return (await registry.list()).map(item => ({ id: item.id, title: item.title, path: item.path }));
  } });
  await admin.init();
  // Management routes use DSH's owner-only authenticated Fetch registry. MCP
  // credentials never authorize these routes, and no grant-management AI tools exist.
  for (const [action, methods] of Object.entries({ status: ['GET'], version: ['GET'], update: ['GET', 'POST'], grants: ['GET', 'POST'], browse: ['POST'], settings: ['PUT'], revoke: ['POST'], rotate: ['POST'] })) {
    ctx.effect(() => ctx.connection.fetch.register({ path: '/api/project-readonly/' + action, methods, requestBody: 'buffered', fetch: request => admin.request(action, request) }));
  }
  const oauth = new ProjectOAuth({ stateDir, origin: () => admin.origin });
  await oauth.init();
  const mcpHandler = createMcpHandler({ stateDir, basePath: MCP_PATH, oauth, allowedHosts: () => [...new Set([...admin.allowedHosts, new URL(ctx.webServer.getOrigin()).host])], audit: ({ unsupportedMethod, status }) => {
    if (unsupportedMethod) console.info('[project-readonly-mcp] unsupported RPC', JSON.stringify({ method: unsupportedMethod, status }));
  } });
  for (const route of [MCP_PATH, oauth.oauthPath, '/.well-known/oauth-protected-resource' + MCP_PATH, '/.well-known/oauth-authorization-server', '/.well-known/openid-configuration']) {
    ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: route, handler: mcpHandler }));
  }
}
