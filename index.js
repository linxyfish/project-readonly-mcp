import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { ProjectReadonlyAdmin, MCP_PATH } from './src/admin.mjs';
import { createMcpHandler } from './src/server.mjs';
import { ProjectOAuth } from './src/oauth.mjs';

export const name = 'project-readonly-mcp';
export const inject = ['webServer', 'connection', 'clientModules'];
export async function apply(ctx, config = {}) {
  // Refresh this plugin's served asset fingerprint when it is re-enabled.
  ctx.clientModules.rebuilt('@local/project-readonly-mcp');
  const stateDir = resolve(config.stateDir ?? fileURLToPath(new URL('../.project-readonly-mcp-state', import.meta.url)));
  const defaultOrigin = config.publicOrigin || ctx.webServer.getOrigin();
  const admin = new ProjectReadonlyAdmin({ stateDir, defaultOrigin, workspaceOptions: async () => {
    const registry = ctx.get('workspaceRegistry');
    if (!registry) return [];
    return (await registry.list()).map(item => ({ id: item.id, title: item.title, path: item.path }));
  } });
  await admin.init();
  // Management routes use DSH's owner-only authenticated Fetch registry. MCP
  // credentials never authorize these routes, and no grant-management AI tools exist.
  for (const [action, methods] of Object.entries({ status: ['GET'], version: ['GET'], grants: ['GET', 'POST'], browse: ['POST'], settings: ['PUT'], revoke: ['POST'], rotate: ['POST'] })) {
    ctx.effect(() => ctx.connection.fetch.register({ path: '/api/project-readonly/' + action, methods, requestBody: 'buffered', fetch: request => admin.request(action, request) }));
  }
  const oauth = new ProjectOAuth({ stateDir, origin: () => admin.origin });
  await oauth.init();
  const mcpHandler = createMcpHandler({ stateDir, basePath: MCP_PATH, oauth, allowedHosts: () => [...new Set([...admin.allowedHosts, new URL(ctx.webServer.getOrigin()).host])], audit: () => {} });
  for (const route of [MCP_PATH, oauth.oauthPath, '/.well-known/oauth-protected-resource' + MCP_PATH, '/.well-known/oauth-authorization-server', '/.well-known/openid-configuration']) {
    ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: route, handler: mcpHandler }));
  }
}
