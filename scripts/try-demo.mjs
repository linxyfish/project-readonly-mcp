import { readFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const [flag, filename, ...extra] = process.argv.slice(2);
if (flag !== '--connection' || !filename || extra.length) {
  console.error('用法：node scripts/try-demo.mjs --connection /private/demo.json');
  process.exit(1);
}
const config = JSON.parse(await readFile(filename, 'utf8'));
const entry = Object.values(config.mcpServers ?? {})[0];
const url = entry?.httpUrl ?? entry?.url;
if (!url || !entry?.headers?.Authorization) throw new Error('无效连接配置');
const client = new Client({ name: 'project-readonly-demo-check', version: '0.1.0' });
try {
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: entry.headers } }));
  const tools = await client.listTools();
  const read = async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) throw new Error(result.content?.[0]?.text ?? '读取失败');
    return result.structuredContent ?? JSON.parse(result.content[0].text);
  };
  // Read/search before overview to show that no generated overview is required.
  const directory = await read('list_directory', {});
  const search = await read('search_text', { query: 'login', limit: 10 });
  const overview = await read('get_project_overview', {});
  console.log(JSON.stringify({ project: overview.project, tools: tools.tools.map(t => t.name), directory: directory.entries, search: search.matches, config_files: overview.configs.map(c => c.path) }, null, 2));
} catch {
  console.error('演示连接或读取失败，请确认服务、授权有效期和连接文件。'); process.exitCode = 1;
} finally { await client.close(); }
