#!/usr/bin/env node

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { authenticate } from '../src/store.mjs';
import { makeMcp } from '../src/server.mjs';
import path from 'node:path';
import url from 'node:url';

async function main() {
  // 从环境变量获取状态目录与授权凭证
  const stateDir = process.env.MCP_STATE_DIR || path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../.project-readonly-mcp-state');
  const id = process.env.MCP_GRANT_ID;
  const token = process.env.MCP_GRANT_TOKEN;

  if (!id || !token) {
    console.error('Fatal: Missing MCP_GRANT_ID or MCP_GRANT_TOKEN environment variables.');
    console.error('Example Usage:');
    console.error('  MCP_GRANT_ID=... MCP_GRANT_TOKEN=... node bin/stdio.mjs');
    process.exit(1);
  }

  // 凭证检查函数，在初始和每次调用工具时验证
  const check = async () => {
    const current = await authenticate(stateDir, id, token);
    if (!current) throw new Error('AUTHORIZATION_EXPIRED_REVOKED_OR_CHANGED');
    return current;
  };

  const grant = await check();

  // 复用 src/server.mjs 中标准的 MCP Server 实例与沙箱校验逻辑
  const server = makeMcp(grant, check, 'stdio://local/' + id, (method) => {
    // 记录客户端请求了但不支持的特性（忽略即可）
  });

  // 绑定二进制标准输入输出流
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  // 提示信息写入 stderr，避免污染 stdout 中的 JSON-RPC 数据流
  console.error(`[project-mcp] Stdio Server running successfully.`);
  console.error(`[project-mcp] Project: ${grant.name}`);
  console.error(`[project-mcp] Permission: ${grant.permission}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
