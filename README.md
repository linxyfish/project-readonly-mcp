# 项目共享 · DSH 插件

在 DSH 左侧 **MCP 连接器下方**打开“项目共享”，选择项目内允许访问的文件或目录和只读／读写权限，生成独立 MCP URL 和 Bearer 凭证，供 ChatGPT 客户端、Gemini 网页版自定义应用、Gemini CLI 等远程 MCP 客户端连接。

插件包含 DSH Host、React 管理页面和 Streamable HTTP MCP 服务，复用 DSH 现有监听端口，随 DSH 启停。版本：0.3.1。

## 环境要求

- Node.js 22 或更新版本。
- Linux，且挂载可用的 procfs；文件安全检查使用 `/proc/self/fd`、`O_NOFOLLOW` 和文件描述符。macOS / Windows 请在 Linux 虚拟机或容器内运行服务。
- 管理页面需要 DSH Web 宿主。已核验的宿主版本为 `@deepseek-ai/dsh@0.2.1-rc.2`；其他版本需要具备 `webServer`、`connection.fetch`、`clientModules` 及客户端 `main`、`sidebar.panellist`、`locale` 接口。工作区选择还使用可选的 `workspaceRegistry`。
- 侧栏顺序为 MCP 连接器（40）→ 项目共享（41）。本插件通过正式槽位注册导航，不修改 DSH 账户菜单源码。

## 安装到 DSH

克隆仓库后，在源码根目录执行：

```bash
npm ci --ignore-scripts
npm run check
npm test
```

打开 DSH 插件管理器，使用明确包名的本地安装规格（将路径替换成实际的绝对路径）：

```text
@local/project-readonly-mcp@link:/absolute/path/to/project-readonly-mcp
```

安装并启用 bundle 后，刷新 DSH 页面，点击左侧“项目共享”。浏览器资源已经写成 DSH ModuleLoader 模块，无需额外打包，也无需另外启动网站。

默认复用 DSH origin。远程客户端需要其他域名时，在管理页保存可访问的 HTTP(S) origin，或者在插件配置中设置 `publicOrigin`。状态默认保存在包的兄弟目录 `../.project-readonly-mcp-state`；可在 Host 插件配置中用绝对路径 `stateDir` 指定私有目录。状态目录与共享项目不得互相包含。升级现有安装时，应保留原 `stateDir`，以保留授权。

本地开发修改代码后，重新启用插件并刷新页面；Host 在加载插件时刷新浏览器资源指纹。若插件管理器提示需要重启，则按其提示重启 DSH 后生效。

管理页面以 Git 提交号显示正在运行的版本和 GitHub 仓库 `main` 分支的最新版本，并根据提交关系提示更新，无需依赖 tag 或包版本号。发现新版后，点击“下载并立即生效”：服务端会重新检查最新提交，通过固定的 HTTPS 仓库地址下载，在独立暂存目录校验代码、安装依赖（`npm ci --ignore-scripts`），准备成功后切换版本，并通过 DSH 的正式 HMR 接口重载服务端和浏览器插件。页面显示准备、下载、安装依赖、应用更新的阶段，更新生效后自动刷新；刷新或客户端热重载后仍会继续查询同一次更新。请先保存并隐藏新生成的连接信息。

在线更新要求安装目录是独立、干净的 Git 仓库，可写且有 Git、npm，并且宿主提供 `hmr.runExclusive`、`hmr.reconcileProfile` 和 `clientModules.rebuilt`。仅解压或复制源码、不包含 `.git` 的安装需要先改为 Git 克隆安装。未提交修改、未跟踪文件、提交分叉、插件入口配置变更会阻止自动更新，不会覆盖本地修改。检查失败或宿主不支持即时重载时，会明确提示。下载和依赖准备失败保持原版本；应用或重载失败会恢复旧代码、旧依赖并重新加载原版本，恢复未完成时保留暂存备份并显示需处理的提示。授权、OAuth 状态和访问地址仍使用原 `stateDir`，不参与代码更新。更新状态保存在该目录的 `update-status.json`，跨实例锁阻止同时更新；服务中断后可以重新发起更新。

## 页面使用

1. 选择工作区或输入 DSH 服务器上的项目绝对路径，点击“浏览文件”。
2. 勾选允许访问的文件、目录，或显式选择整个项目；默认不选择范围。
3. 填写授权名称，选择“只读”或“读写”（默认只读），设置有效期，点击“生成 MCP 连接”。
4. 保存本次显示的 URL 和凭证，或复制 / 下载 Gemini CLI 配置。离开页面后无法找回明文凭证。
5. 在授权列表中复制 URL、重新生成连接或撤销。重新生成立即使旧 URL / 凭证失效，保留原范围、权限与剩余有效期。

## ChatGPT 客户端接入

依据 [OpenAI MCP 文档](https://developers.openai.com/zh-Hans/api/docs/mcp)和 [OAuth 接入规范](https://developers.openai.com/plugins/build/auth)适配。沿用同一专属 MCP URL，通过 OAuth 2.1 + PKCE S256、动态客户端注册（DCR）连接，无需 OpenAI API Key，也不需要向 ChatGPT 粘贴 Gemini CLI JSON。

1. 部署公网 HTTPS 入口，在“访问地址”保存其 origin。反向代理路径见下文；保存地址不会自动创建公网入口。
2. 选择项目、允许范围和有效期，生成连接，保存本次显示的 URL 和项目凭证。在“网页连接步骤”选择“ChatGPT 客户端”。
3. 打开 [ChatGPT 插件](https://chatgpt.com/plugins)，点击 **+ → Add custom MCP server（添加自定义 MCP 服务器）**，填写名称和专属 MCP URL。账号、工作区策略和客户端版本决定此入口是否可用。
4. 认证选择 **OAuth**，使用 **DCR**；Client ID / Secret 留空。项目凭证不是 OAuth Client Secret。阅读 ChatGPT 风险提示并创建、连接插件。
5. 在 DSH 授权页核对客户端、返回地址、项目、范围、权限和有效期，粘贴项目凭证后授权。ChatGPT 获取另行签发、绑定本项目的 OAuth token。
6. 新建聊天，通过 @ 选择该插件，先试“搜索项目中包含 login 的文件，再读取其中一份全文”；也可在深度研究中选择它。更新服务后，在 ChatGPT 插件连接中点击 Refresh 刷新工具，再开始新对话。

服务提供标准只读工具 search(query) 和 fetch(id)，声明输出 schema；同一结果同时以 structuredContent 和单个 JSON TextContent 返回。search 按文件相对路径或全文做大小写不敏感的字面匹配，返回去重后的文档标识、标题、引用 URL；它不是语义搜索，大项目只返回有界扫描中的结果，未匹配不代表整个项目不存在。fetch 读取完整 UTF-8 文件，最大 1 MiB，超过限制返回错误，不把分段文本当作全文。原有目录、行号检索和分段读取工具仍可使用。

文档标识绑定授权，引用 URL 使用 MCP 资源 URL 加文件路径 fragment，不含访问凭证或服务器绝对路径。这些 URL 用于引用标识，当前不提供浏览器文档查看器；匿名打开不会公开文件。修改 origin 或重新生成连接后应重新关联。OAuth 支持 ChatGPT 动态注册的精确回调 URI，成功和取消回调均返回 issuer（iss）；未声明 CIMD，客户端应选 DCR。

只读意味着不能通过本服务修改文件或执行命令，已授权内容仍会传给所选客户端。按 [OpenAI 风险与安全说明](https://developers.openai.com/zh-Hans/api/docs/mcp#risks-and-safety)，仅选择必要范围、避免共享秘密，注意代码或文档内的提示注入。所有工具在读取前后检查授权，遵守敏感文件、路径与链接限制，撤销或到期后 OAuth token 同步失效。服务不把检索词和文件内容写入审计日志。

本地协议、OAuth 回调与权限隔离可以自动验证；真实 ChatGPT 账号连接、模型选择工具和公网 HTTPS 连通性需在对应账号及部署入口验收。

## Gemini 网页版自定义应用

依据 [Google 自定义应用帮助](https://support.google.com/gemini?p=lm_custom_connections)和 [Google OAuth 指南](https://developers.google.com/connected-apps/mcp/oauth)实现 OAuth 2.1 授权码 + PKCE S256、动态客户端注册、资源发现与刷新。支持 Google 当前接受的 MCP 2025-11-25 和 Streamable HTTP；工具结果同时带可直接读取的 TextContent JSON。

1. 部署公网 HTTPS 入口，在“访问地址”保存其 origin。内网 HTTP、localhost、局域网域名无法由 Google 访问；仅保存 https 字符串不会创建网络入口。
2. 选择项目、范围、权限和有效期，生成 MCP 连接，保留本次显示的项目凭证。
3. Gemini → 设置 → 已关联的应用（Connected Apps）→ 自定义应用（Custom apps），粘贴专属 MCP URL。支持 DCR，Client ID / Secret 留空即可自动注册。
4. 点击下一步进入 DSH 授权页，核对客户端、返回地址、项目、范围与权限，粘贴刚才的项目凭证并授权。项目凭证只提交到 DSH；Gemini 获取另行签发的 OAuth token。
5. 连接后可用 @ 选中应用，要求列出目录或读取已授权文件。旧连接可“重新生成连接”后重新关联；这会撤销旧 URL 和 OAuth 访问。

浏览器提交授权后，服务返回完成页面，再自动跳转到已登记的客户端回调地址，并提供“返回客户端”链接。完成页面结束原表单导航，避免 Chromium 把表单的安全策略继续应用到 Google 回调后的多级跳转；非浏览器客户端仍收到标准 302 回调。

授权页须在打开后 10 分钟内提交；授权码须在签发后 60 秒内兑换。有效期内的授权页与授权码会保存到私有状态目录，插件重载或服务重启后仍可继续，已提交的授权页和已兑换的授权码仍只能使用一次。升级兼容已有客户端和令牌；旧版本已经丢失的临时授权无法恢复。若出现 `Consent is no longer available`，关闭该页，返回 Gemini 重新发起连接，不要刷新或重复提交 `/oauth/approve`。

账号是否有入口由 Google 控制。[当前帮助](https://support.google.com/gemini?p=lm_custom_connections&hl=en)列出的开放条件包括美国、18 岁以上、个人 Google 账号、开启历史记录及英语。也可依 [开发者模式说明](https://developers.google.com/connected-apps/mcp/dev-mode/usage)访问 https://gemini.google.com/devmode。实际 Google 账号的关联与公网验证需要在该账号中完成。

### HTTPS 反向代理

建议给 MCP 使用独立公网域名，仅转发下列路径到现有 DSH 监听端口，保留路径、Host、Content-Type、Authorization、WWW-Authenticate、Location 及请求体。授权页供浏览器访问，OAuth 和发现端点必须公开，不要套 DSH 登录或额外代理密码。

| 路径 | 用途 |
| --- | --- |
| /project-readonly/mcp/&lt;id&gt; | MCP POST；无凭证返回 401 和发现挑战 |
| /project-readonly/oauth/* | authorize、approve、register、token 与发现兼容入口 |
| /.well-known/oauth-protected-resource/project-readonly/mcp/&lt;id&gt; | 精确项目资源元数据 |
| /.well-known/oauth-authorization-server 及其 /project-readonly/oauth 后缀 | OAuth 服务发现 |
| /.well-known/openid-configuration 及其 /project-readonly/oauth 后缀 | Google 发现兼容入口（仅用于 OAuth 发现，不提供 OIDC 登录） |

例如在已有 TLS 的 Nginx server 块内增加（替换 upstream 为现有 DSH 地址）：

~~~nginx
location ~ ^/(project-readonly/(mcp|oauth)(/|$)|\.well-known/(oauth-protected-resource/project-readonly/mcp/|oauth-authorization-server(/|$)|openid-configuration(/|$))) {
    proxy_pass http://10.200.0.1:3080;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_buffering off;
}
~~~

管理 /api 和其他 DSH 路由不在此公开转发清单内。保存的公网 origin 必须与实际域名一致；修改域名后应重新关联。Bearer challenge 给出资源发现地址，再返回带路径的 issuer；同时兼容 RFC8414 插入型和 Google 文档追加型发现路径。

OAuth 动态注册支持 client_secret_basic（省略认证方式时的默认值）、client_secret_post 和 public none，回调严格匹配注册的完整 URI。授权码 60 秒且只能使用一次，访问 token 最多 1 小时且不超过项目有效期。public 客户端刷新时轮换 refresh token；机密客户端使用 Google 推荐的稳定 refresh token。客户端和 token 哈希保存到私有授权存储，重载保留已关联凭据；未完成的授权交易需重新发起。任一 OAuth token 都绑定项目 resource，每次调用及返回前检查项目有效期和撤销状态。

## Gemini CLI 接入

管理页按 [Gemini CLI 官方 MCP 文档](https://geminicli.com/docs/tools/mcp-server/)生成配置：

```json
{
  "mcpServers": {
    "dsh-project": {
      "httpUrl": "https://mcp.example.com/project-readonly/mcp/<random-id>",
      "headers": {
        "Authorization": "Bearer <random-token>"
      }
    }
  }
}
```

将生成的条目合并到 Gemini CLI 的用户配置 `~/.gemini/settings.json`，重新打开客户端，用 `/mcp` 检查连接和工具。其他 MCP 客户端可使用同一 URL 和 Authorization Header，但配置字段应遵循对应客户端格式。Gemini 网页版使用上面的 OAuth 接入步骤。

客户端必须能访问 DSH 的地址。跨互联网使用时，需要已有的 HTTPS 反向代理或网络入口，保留 MCP 请求的路径、方法和 Authorization Header。页面中的“访问地址”设置不配置 DNS、TLS 或网络转发。MCP 使用独立 Bearer 认证，管理操作使用 DSH 自身 owner 访问检查。

## 权限与工具范围

所有授权提供以下只读 MCP 工具；读写授权还提供后文的两个写入工具：

| 工具 | 用途 |
| --- | --- |
| `get_project_overview` | 查看项目概况 |
| `list_directory` | 列出授权内目录 |
| `find_files` | 按名称查找文件 |
| `search_text` | 搜索授权内文本 |
| `read_file` | 读取授权内文件并返回 SHA-256 |
| `search` / `fetch` | 搜索文档／读取全文，供 ChatGPT 和 Gemini 使用 |

每份授权具有独立随机入口 ID、随机 Token、允许路径及类型、权限和有效期。服务端只保存 Token 的 SHA-256 哈希；每次请求及返回前重新验证授权。A Token 不能用于 B URL；精确文件授权不会因为文件变成目录而扩大范围。

服务拒绝目录穿越、符号链接、硬链接、特殊文件和根目录替换，默认排除 `.env`、常见私钥、`.git`、`node_modules` 等。此排除规则不检测普通源码中的全部秘密，授权范围应由项目所有者检查。目录授权会包含后续新增文件。权限约束适用于本 MCP 通道，客户端已有的其他工具权限由其自身管理。

### 读写授权

权限保存在每份授权中：

| 权限 | 值 | 能力 |
| --- | --- | --- |
| 只读（默认） | `read` | 浏览、搜索和读取，共 7 个工具 |
| 读写 | `read-write` | 只读能力加新建、整文件写入和精确文本编辑，共 9 个工具 |

旧授权没有权限字段时继续按只读处理；重新生成连接保留权限。需要由只读改为读写时，新建一份读写授权并重新关联客户端，可撤销旧授权。

读写授权的两个工具为：

- `write_file(path, content, expected_sha256)`：写入 UTF-8 文本；修改现有文件前先读取并提供当前 SHA-256。新建文件时可省略 `expected_sha256` 或传空字符串，只在目标不存在且父目录已存在、已获目录授权时创建。省略哈希不会覆盖已有文件；参数错误会返回具体字段和修正提示。路径相对于共享项目根目录，例如根目录为 `trade-admin-backer` 时使用 `backend/mcp_test.md`，根目录已是 `backend` 时使用 `mcp_test.md`。
- `edit_file(path, old_text, new_text, expected_sha256)`：用当前文件哈希执行唯一匹配的字面文本替换；缺少匹配、多处匹配或哈希过期均拒绝。

单文件最大 1 MiB，写入前后检查授权，提交前再次检查。写入通过同目录临时文件和原子替换完成，失败时清理临时文件；同一服务内对同一项目串行写入。外部编辑器及其他服务进程不参与此锁，操作前应读取最新内容并避免同时修改同一文件。精确文件授权可修改该文件，不授权同级文件或新建已消失的文件；目录授权包含该目录后续新增文件。服务不提供删除、移动、目录创建或命令执行工具。

ChatGPT 与 Gemini 网页均使用 OAuth 2.1 + PKCE/DCR。只读 scope 为 `project:read`；读写为 `project:read project:write`。授权页显示实际请求权限和范围，客户端可只申请读取；已签发的只读 token 不会因底层授权升级而获得写权限，刷新也不能提升原授权 scope。历史 OAuth token 继续按只读处理。完成更新后在网页中刷新工具列表并新建对话；写入需使用支持写操作的聊天／应用模式，深度研究等只读模式只使用检索工具。真实账号可用入口及客户端是否开放写操作由对应平台决定。

## 命令行模式

CLI 可独立运行；使用 DSH 插件时无需启动独立服务。

```bash
node bin/cli.mjs --help
node bin/cli.mjs serve
node bin/cli.mjs grant --root /absolute/project --name project-a --allow src --allow docs --out /private/project-a.json
node bin/cli.mjs grant --root /absolute/project --name project-write --allow src --permission read-write --out /private/project-write.json
node bin/cli.mjs list
node bin/cli.mjs revoke --id <grant-id>
node scripts/try-demo.mjs --connection /private/project-a.json
```

`--out` 的父目录须存在，且位于共享项目之外；连接文件包含实际凭证。CLI 默认只监听回环地址。独立服务通过 HTTPS 代理接入 Gemini 网页时，用 serve 的 --base-url https://mcp.example.com 设置实际公网 origin，并用 --allowed-host mcp.example.com 允许代理保留的 Host。

## 开发与验证

```bash
npm run check
npm test
npm pack --dry-run
```

自动测试覆盖文件授权、路径边界、敏感文件过滤、SDK 协议、权限拒绝、轮换、撤销、管理请求、ChatGPT search/fetch 输出 schema、全文读取、引用 URL、ChatGPT OAuth 回调、Gemini 配置、OAuth 授权与 CLI 行为；不依赖开发者本机安装的 DSH。GitHub Actions 在 Linux / Node.js 22、24 上执行这些检查。

可选集成验证需要正在运行、已启用本插件且当前调用方拥有管理权限的 DSH：

```bash
DSH_VERIFY_ORIGIN=http://localhost:3080 npm run verify:native
```

如果域名只能在浏览器所在机器解析，可额外设置 `DSH_VERIFY_CONNECT_ORIGIN` 为同一 DSH 服务的可达地址；请求仍保留原 URL 的 Host。脚本检查实际 GUI 下发的插件与权限选择、侧栏消费者、目录浏览、MCP 握手、只读／读写工具隔离和 OAuth scope、单文件读取、越权拒绝和撤销。验证为仓内演示项目和隔离的临时项目创建临时授权，在临时项目实际创建、编辑文件并检查覆盖拒绝与参数错误提示，结束时撤销授权并清理临时项目；不自动授权真实项目。验证结果不代表已在 Gemini 账户中完成配置或验证公网连通性。

## 源码结构与上传 GitHub

- `index.js`：Host 入口，管理 API 和 MCP 路由。
- `client.js`：管理页面、国际化与左侧导航。
- `src/`：授权存储、文件边界、MCP 服务和管理逻辑。
- `bin/`：独立 CLI。
- `test/`、`demo/`、`scripts/`：测试、演示项目和验证脚本。
- `cordis.patch.yml`：DSH bundle 注册。
- `ARCHITECTURE.md`：原项目的后续多项目框架规划；当前实现是本文介绍的项目共享插件。

项目包含依赖锁文件、MIT 许可证、Git 忽略规则与 CI，可直接作为 GitHub 仓库内容上传。运行状态、连接凭证、依赖目录和本机诊断配置不属于源码；忽略规则已排除常见运行产物。包保持 `private: true`，可发布 GitHub 源码，需要发布 npm 时再确定公开包名和元数据。
