# 通用 AI CLI + MCP 多项目开发框架

## 1. 产品目标与范围

用户可以在不同 AI CLI 中说“给商城项目增加优惠券功能”。客户端通过同一套 MCP 接口找到项目、读取上下文与源码、提交修改并执行检查。

AI CLI 是需求理解和代码生成的主体，MCP 是多个项目共享的开发工具服务。服务端核心逻辑不依赖 Codex、Claude Code、Gemini CLI 等任何一个品牌。

兼容范围为具备相应 MCP 客户端能力的 CLI 及版本；没有原生支持的客户端需要桥接，桥接能力单独验收，不承诺所有市售 CLI 无配置接入。

### 非目标

- 不提供任意 shell 执行接口；只运行 Agent 上登记的检查命令。
- 不负责部署、生产重启和线上运维；这些作为显式操作另行设计。
- 不提供 git push、创建 PR 等远程写操作；本地提交与分支见路线图第三阶段。
- 不承诺跨仓库全局原子提交，不自动回滚已完成项目的修改。
- 首版不建设向量数据库或完整知识图谱。
- 服务端不调用大模型；后台 AI Worker 属于第三阶段可选能力。
- 不保证模型一定按流程调用工具；协议兼容性与流程遵循可靠性分别验收。

## 2. 术语

| 术语 | 含义 |
| --- | --- |
| Machine | 运行一个 Agent 的源码机器，以 machineId 标识 |
| Hub | AI CLI 唯一的 MCP 入口；负责认证鉴权、项目登记和请求路由，不直接读写源码 |
| Agent | 每台源码机器上的常驻服务；执行文件、Git 和检查操作，是本机工作区锁和执行状态的权威 |
| Project（项目实例） | 某台机器上的一个代码仓库目录，以全局唯一的 projectId 标识。同一仓库在两台机器上的副本是两个 Project |
| Workspace | Project 下一个可操作的检出目录（主 checkout 或 worktree），以全局唯一的 workspaceId 标识；文件、Git 和检查操作都绑定 workspaceId |
| Project Group | 一组相关 Project（如商城前端 + 后端），用于跨项目联动开发 |
| Module | 项目内的业务模块说明，以 projectId + moduleId 引用 |
| Task | 一次需求，可关联多个 Workspace 和检查运行（第二阶段） |
| Operation | 一次写或执行请求（补丁、启动检查、取消），以 operationId 标识，用于幂等与恢复 |
| Run | 一次检查执行，以 runId 标识 |

## 3. 关键决策

| 编号 | 决策 | 理由 |
| --- | --- | --- |
| D1 | 首版即采用 Hub + 每机器 Agent；单机也按同一形态部署（Hub 与 Agent 同机） | 多机器是目标范围；只维护一套代码路径、锁和恢复语义 |
| D2 | 项目身份与路由以 Hub 配置为准；路径授权、文件系统状态、锁和运行状态以 Agent 为准 | 避免两处登记相互覆盖；Agent 保留对本机的最终否决权 |
| D3 | 补丁采用结构化 JSON 编辑操作（精确文本替换、整文件写入、新建、删除、移动），不使用 unified diff | 唯一匹配替换对各家模型最稳健，失败可精确定位；配合 expectedHash 防止覆盖 |
| D4 | 首版只支持 MCP 工作区模式；本地原生模式在第二阶段作为可选优化，且仅限 CLI 与 Agent 同机 | 先保证跨 CLI 行为一致，避免读取远程副本却修改本地副本 |
| D5 | 核心流程只依赖 MCP tools，不依赖 prompts、resources 或订阅 | 各客户端对可选能力的支持差异大 |
| D6 | Hub 与 Agent 之间使用 WSS 内部协议，不实现为 MCP | 内部通道需要双向请求、心跳和补报，不受 MCP 客户端语义约束 |
| D7 | 检查命令只在 Agent 配置中登记，不放在仓库内，也不能通过 MCP 修改 | 防止 AI 通过补丁改写检查定义，从而变相执行任意命令 |

## 4. 总体架构

~~~mermaid
flowchart TD
  A[Codex CLI] -->|Streamable HTTP| H
  B[Claude Code] -->|Streamable HTTP| H
  C[仅支持 stdio 的 CLI] -->|stdio| S[本地 stdio 桥接器]
  S -->|Streamable HTTP| H
  subgraph H[MCP Hub]
    H1[MCP 接入层与工具注册]
    H2[认证与项目授权]
    H3[项目登记与路由]
    H4[请求索引与摘要 SQLite]
  end
  H -->|WSS 认证长连接 由 Agent 主动建立| AA[机器 A Agent]
  H -->|WSS 认证长连接 由 Agent 主动建立| AB[机器 B Agent]
  AA --> WA["商城前端、管理后台的工作区"]
  AB --> WB[商城后端的工作区]
~~~

统一工具、统一项目 id、统一返回结构；各客户端只适配连接配置和开发流程指令。

- Hub：对 CLI 暴露 MCP 工具；校验调用者身份和项目权限；按 projectId / workspaceId 路由到所属 Agent；保存机器连接状态、请求索引和结果摘要。
- Agent：常驻系统服务；在本机核验工作区和路径边界，执行文件、Git 和检查操作；持有工作区锁、操作记录、运行日志和审计记录。
- stdio 桥接器：供仅支持 stdio 的客户端使用，读取本机保存的访问凭据，把 stdio 转为到 Hub 的 Streamable HTTP，不含业务逻辑。

Hub 向 Agent 下发请求、Agent 返回结果复用同一双向通道。Agent 主动出站连接，适应 NAT 和无公网入口的机器；前提是 Agent 能访问 Hub。封闭网络可采用 VPN 或在内网部署 Hub。

单机使用时，同一台机器同时运行 Hub 和 Agent，行为与多机一致。第三阶段可选提供“一体化 stdio 模式”（由客户端启动的单进程内嵌 Hub 与 Agent），其限制见第 10、11 节。

## 5. 数据模型与配置

### 5.1 实体

- Machine：machineId、名称、凭据标识、连接状态、最后心跳、Agent 版本、协议版本和能力。
- Project：projectId、name、aliases、tags、所属 group、machineId、rootPath（仅在所属 Agent 机器上解释）、上下文文档、规则文档。
- Workspace：workspaceId、projectId、machineId、路径（主 checkout 或 worktree）、分支、基准提交、是否默认。
- Task（第二阶段）：需求目标、涉及项目、关联 Workspace、每个项目的基准提交、修改、检查与阻塞状态。
- Operation：operationId、调用者、目标工作区、参数摘要、状态（pending / applied / partial / failed / unknown）、结果。
- Run：runId、checkId、workspaceId、状态、退出码、起止时间、日志位置。

### 5.2 登记与权威来源

- Hub 配置文件（hub.config.json）登记机器、项目、工作区、项目组和调用者授权。由用户显式编辑，Hub 启动或重载时校验，运行时只读；以后需要程序写入时再增加事务存储。配置位置显式指定，不依赖客户端启动目录。
- Agent 配置文件（agent.config.json）声明 machineId、Hub 地址、凭据、允许的根目录（allowedRoots）、拒绝访问规则和检查命令。
- Hub 的 SQLite 只保存运行时数据：机器连接状态、请求和操作索引、运行摘要、缓存。它不是登记的权威来源，可以由配置和 Agent 上报重建。
- 冲突规则：项目身份、别名和路由以 Hub 配置为准；路径是否允许、目录是否存在、HEAD、分支、锁、操作和运行状态以 Agent 为准。Hub 登记的 rootPath 不在 Agent 的 allowedRoots 内或目录不存在时，Agent 拒绝服务，Hub 将该项目标记为 WORKSPACE_UNAVAILABLE 并在 projects_list 中显示原因。
- 首版每个项目默认只有一个工作区（id 为 <projectId>@main，路径为 rootPath），可在 Hub 配置中额外声明已有的 worktree；由工具创建 worktree 属于第三阶段。

### 5.3 配置样例

Hub 配置示例：

~~~json
{
  "machines": [
    { "id": "m-a", "name": "开发机 A" },
    { "id": "m-b", "name": "开发机 B" }
  ],
  "groups": [
    { "id": "shop", "name": "商城", "projects": ["shop-web", "shop-api"] }
  ],
  "projects": [
    {
      "id": "shop-web",
      "name": "商城前端",
      "aliases": ["商城前端", "shop web"],
      "tags": ["web", "商城"],
      "machineId": "m-a",
      "rootPath": "/srv/code/shop-web",
      "workspaces": [
        { "id": "shop-web@coupon", "path": "/srv/code/shop-web-coupon" }
      ],
      "contextDocs": ["docs/ai/overview.md"],
      "rules": [
        { "path": "AGENTS.md", "scope": "common" },
        { "path": "CLAUDE.md", "scope": "claude-code" }
      ]
    },
    {
      "id": "shop-api",
      "name": "商城后端",
      "aliases": ["商城后端", "shop api"],
      "tags": ["api", "商城"],
      "machineId": "m-b",
      "rootPath": "/data/repos/shop-api"
    }
  ],
  "principals": [
    {
      "id": "alice",
      "tokenRef": "env:MCP_TOKEN_ALICE",
      "grants": [{ "group": "shop", "scopes": ["read", "write", "check"] }]
    }
  ]
}
~~~

Agent 配置示例：

~~~json
{
  "machineId": "m-a",
  "hubUrl": "wss://hub.internal:8443/agent",
  "credential": { "type": "mtls", "cert": "/etc/mcp-agent/agent.crt", "key": "/etc/mcp-agent/agent.key" },
  "allowedRoots": ["/srv/code"],
  "dataDir": "/var/lib/mcp-agent",
  "denyGlobs": [".env", ".env.*", "**/*.pem", "**/*.key", "**/id_rsa*"],
  "checks": {
    "shop-web": [
      { "id": "lint", "command": "pnpm", "args": ["lint"], "timeoutSec": 300, "maxLogBytes": 1048576 },
      { "id": "test", "command": "pnpm", "args": ["test", "--run"], "timeoutSec": 900, "maxLogBytes": 4194304 }
    ]
  }
}
~~~

### 5.4 开发规范来源

开发规范采用项目自己的文档。projects_context 返回适用的规则文档列表及其 scope，内容通过 files_read 读取。已有的 AGENTS.md、CLAUDE.md 等属于候选规则来源，在 rules 中区分通用规范（common）与客户端专属内容；不能假定每种 CLI 自动识别相同文件，也不能盲目合并相互冲突的规则。

多个项目通过项目 id、别名、标签和项目组管理；批量功能开发先由客户端按项目依次执行。

## 6. 文件访问模式

1. MCP 工作区模式（首版唯一模式）：项目发现、读取、搜索、补丁和检查都通过 MCP 完成，文件由 Agent 在登记的工作区内操作。返回的 Agent 端绝对路径只作诊断信息。
2. 本地原生模式（第二阶段，可选）：MCP 只提供项目上下文，CLI 使用自身的文件与终端工具开发。仅在 CLI 与 Agent 同机时可用：projects_context 返回 machineId、Agent 端路径和当前 HEAD；客户端流程指令要求先确认本地目录存在且 HEAD 一致，再使用原生工具，否则回到 MCP 模式。

一次开发必须明确访问模式和 workspaceId，避免读取远程副本却修改本地副本。MCP 返回的路径不能改变客户端工作目录或扩大权限；原生模式下客户端的访问范围由客户端自身的权限机制负责，必须另行验证。

## 7. 工具契约

### 7.1 通用约定

- 工具以稳定的 projectId / workspaceId 和相对路径为参数，不通过全局 currentProject 切换状态，避免多个客户端相互影响。
- 只读工具接受 projectId 和可选的 workspaceId；未指定时使用默认工作区，返回结果始终包含实际使用的 workspaceId。写和执行类工具必须显式给出 workspaceId 和 operationId。同一任务应始终使用同一个 workspaceId。
- 分页统一使用不透明的 cursor 字符串和 limit；返回 nextCursor，没有下一页时为 null。
- 成功结果返回有界的结构化数据（structuredContent），同时提供客户端兼容的文本表示；内容被截断时返回 truncated: true 和继续读取的方式。
- 工具 schema 兼容各客户端：顶层为 object、结构扁平，不使用 anyOf / oneOf / $ref 或递归定义；工具名符合 ^[a-z][a-z0-9_]{0,63}$；描述写清使用场景和前置调用。
- 设置 MCP 工具注解：只读工具设置 readOnlyHint；files_apply_patch、runs_cancel 设置 destructiveHint；带 operationId 的写工具设置 idempotentHint。客户端可据此要求用户确认。
- Hub 公布 contractVersion（语义化版本），projects_context 也返回该值；破坏性变更提升主版本，并在过渡期保留旧版本工具。

默认限额（字节计算，可按项目覆盖；用于控制返回给模型的 token 量）：

| 场景 | 默认值 |
| --- | --- |
| files_list | 深度默认 2、最大 5；每页 200 条 |
| files_read | 每次最多 2000 行或 256 KiB；超过 10 MiB 的文件返回 FILE_TOO_LARGE |
| files_search | 默认 100 条匹配、最多 500 条；输出最多 64 KiB；单行片段截断到 300 字符 |
| git_diff | 每页 64 KiB |
| runs_logs | 每次 64 KiB |
| files_apply_patch | 单次最多 50 个文件，请求体最多 2 MiB |

### 7.2 工具清单

“定位参数”指 projectId + 可选 workspaceId。

| 工具 | 主要输入 | 主要输出 | 类型 | 阶段 |
| --- | --- | --- | --- | --- |
| projects_list | query?、tags?、group?、cursor?、limit? | 项目 id、name、tags、group、machineId、在线与可用状态 | 只读 | 1 |
| projects_resolve | name | 唯一 projectId；有歧义时返回 PROJECT_AMBIGUOUS 和候选 | 只读 | 1 |
| projects_context | 定位参数 | workspaceId、分支、HEAD、项目概览摘要、规则文档列表、模块索引摘要、可用检查、contractVersion | 只读 | 1 |
| workspaces_list | projectId | 工作区 id、路径、分支、HEAD、是否默认、可用状态 | 只读 | 1 |
| modules_list | 定位参数、query?、tags?、cursor?、limit? | 模块 id、name、summary、tags | 只读 | 1 |
| modules_get | 定位参数、moduleId | 详细说明、关联模块、来源与审阅信息 | 只读 | 1 |
| files_list | 定位参数、path?、depth?、cursor?、limit? | 条目、类型、大小 | 只读 | 1 |
| files_read | 定位参数、path、startLine?、endLine? | 内容、实际行范围、总行数、整文件 hash、truncated | 只读 | 1 |
| files_search | 定位参数、query、regex?、caseSensitive?、pathGlob?、cursor?、limit? | 文件、行号、片段 | 只读 | 1 |
| files_apply_patch | workspaceId、operationId、changes | 每个文件的结果和新 hash | 写 | 1 |
| git_status | 定位参数 | 分支、HEAD、已暂存与未暂存改动、未跟踪文件 | 只读 | 1 |
| git_diff | 定位参数、paths?、staged?、base?、cursor? | 分页差异 | 只读 | 1 |
| operations_get | operationId | 操作状态和结果 | 只读 | 1 |
| checks_run | workspaceId、operationId、checkId | runId | 执行 | 2 |
| runs_get | runId | 状态、退出码、起止时间、日志摘要 | 只读 | 2 |
| runs_logs | runId、cursor?、maxBytes? | 日志片段和 nextCursor | 只读 | 2 |
| runs_cancel | runId、operationId | 取消状态；Agent 确认终止后才为 cancelled | 执行 | 2 |
| tasks_create / tasks_get / tasks_update | 目标、projectId 列表、workspaceId 列表、状态 | 任务记录及每个项目的进度 | 写 | 2 |

默认不提供任意 shell 执行接口。直接文件写入涵盖新建、修改、移动和显式删除。

### 7.3 补丁格式

files_apply_patch 的 changes 是文件操作列表：

~~~json
{
  "workspaceId": "shop-web@main",
  "operationId": "0b9f6a1e-5d2c-4c8e-9f3a-2a7d1c4e8b10",
  "changes": [
    {
      "op": "edit",
      "path": "src/modules/coupons/service.ts",
      "expectedHash": "sha256:9c1f...",
      "edits": [
        { "oldText": "const MAX_PER_USER = 1;", "newText": "const MAX_PER_USER = 3;" }
      ]
    },
    { "op": "create", "path": "src/modules/coupons/limits.ts", "content": "export const LIMIT = 3;\n" },
    { "op": "write", "path": "docs/ai/modules/coupons.md", "expectedHash": "sha256:41ab...", "content": "..." },
    { "op": "move", "path": "src/old.ts", "newPath": "src/new.ts", "expectedHash": "sha256:77de..." },
    { "op": "delete", "path": "src/unused.ts", "expectedHash": "sha256:a03c..." }
  ]
}
~~~

- edit：在当前内容上按顺序执行替换；每个 oldText 必须恰好匹配一次，否则返回 EDIT_NOT_FOUND 或 EDIT_AMBIGUOUS，并给出出错的 edit 序号。
- write：用 content 整体替换已有文件。
- create：目标必须不存在，否则返回 TARGET_EXISTS。
- move：源文件校验 expectedHash，目标必须不存在。
- delete：只能通过显式 delete 操作删除，并校验 expectedHash。
- 除 create 外，每个操作都必须带最近一次 files_read 返回的整文件 hash（原始字节的 sha256）；不匹配时返回 VERSION_CONFLICT 和需要重读的文件。
- 只支持 UTF-8 文本；二进制文件返回 BINARY_FILE_UNSUPPORTED。已有文件保留原有换行风格，newText 中的换行按文件风格转换；新文件默认使用 LF。保留已有文件的权限位，首版不支持设置可执行位。
- 路径必须在工作区内、不命中拒绝规则，且不允许写入 .git 目录。
- 返回每个文件的状态（applied / skipped / failed）和新 hash；部分应用时返回 PATCH_PARTIALLY_APPLIED 和明细。

### 7.4 错误码

工具级错误以 isError: true 返回，结构化内容为 { error: { code, message, retryable, details } }；未知工具、参数不符合 schema 等协议错误使用 JSON-RPC 错误。业务检查失败不是工具错误：runs_get 正常返回 status: failed 和退出码。所有错误的 details 都包含 requestId。

| 错误码 | 含义 | 可重试 |
| --- | --- | --- |
| INVALID_ARGUMENT | 参数在 schema 之外的语义校验失败 | 否 |
| PERMISSION_DENIED | 调用者没有该项目的对应权限 | 否 |
| PROJECT_NOT_FOUND | 项目不存在 | 否 |
| PROJECT_AMBIGUOUS | 名称或别名匹配多个项目，details 带候选 | 否，需要明确目标 |
| MODULE_NOT_FOUND | 模块不存在 | 否 |
| MACHINE_OFFLINE | 项目所在机器的 Agent 未连接 | 稍后 |
| WORKSPACE_UNAVAILABLE | 工作区目录不存在、不在 allowedRoots 内或无法访问 | 否 |
| WORKSPACE_LOCKED | 工作区锁等待超时 | 稍后 |
| PATH_OUTSIDE_WORKSPACE | 路径规范化或解析符号链接后越出工作区 | 否 |
| PATH_DENIED | 路径命中拒绝规则 | 否 |
| FILE_NOT_FOUND | 文件不存在 | 否 |
| FILE_TOO_LARGE | 文件超过上限 | 否 |
| BINARY_FILE_UNSUPPORTED | 不支持的二进制文件 | 否 |
| VERSION_CONFLICT | expectedHash 不匹配，需要重读 | 重读后 |
| TARGET_EXISTS | 新建或移动的目标已存在 | 否 |
| EDIT_NOT_FOUND / EDIT_AMBIGUOUS | oldText 未匹配或匹配多处 | 修正后 |
| PATCH_PARTIALLY_APPLIED | 多文件补丁部分应用，details 带明细 | 否，先诊断 |
| OPERATION_UNKNOWN | Agent 离线，操作结果未知 | 恢复后用 operations_get 查询 |
| OPERATION_ID_REUSED | 同一 operationId 对应了不同的参数 | 否 |
| CHECK_NOT_REGISTERED | 检查未在 Agent 登记 | 否 |
| RUN_NOT_FOUND | 运行记录不存在或已清理 | 否 |
| LIMIT_EXCEEDED | 请求超过限额（如补丁文件数） | 缩小后 |
| CONTRACT_VERSION_UNSUPPORTED | 契约版本不兼容 | 否 |
| INTERNAL_ERROR | 服务内部错误 | 视情况 |

## 8. 一次开发流程

1. 解析用户点名的项目，存在歧义时明确目标。
2. 获取项目上下文和工作区，按模块简介筛选候选模块，再读取详细说明及跨项目关联。
3. 显式读取适用的开发规则、说明与相关源码，并查看已有 Git 改动。
4. 根据需求生成补丁，通过 files_apply_patch 修改代码。
5. 运行适当检查，查看结果与最终差异。
6. 汇报实现、验证结果和遗留问题。

仅连接 MCP 不保证模型自动选择工具。每种客户端提供一段功能等价的流程指令，安装到它实际支持的配置入口；工具说明也应写清使用场景。正确运行不依赖客户端可选的 prompts、resources 或订阅支持。

流程指令模板（各客户端按自身格式改写，含义保持一致）：

~~~text
当用户要求查看或修改已登记的项目时，使用 MCP 开发工具，按以下步骤进行：
1. 用 projects_resolve 确认项目；返回 PROJECT_AMBIGUOUS 时先请用户选择，不要猜测。
2. 用 projects_context 获取 workspaceId、规则文档和模块索引；本次任务的所有调用都使用这个 workspaceId。
3. 用 modules_list / modules_get 定位相关模块，再用 files_search / files_read 核实源码；模块说明只是线索，不能代替源码。
4. 读取规则文档；用 git_status 查看已有改动，不要覆盖与本任务无关的改动。
5. 用 files_apply_patch 修改代码，每个已有文件带上最近一次 files_read 返回的 hash；遇到 VERSION_CONFLICT 时重新读取后再修改。
6. 用 checks_run 运行相关检查，用 runs_get / runs_logs 查看结果，用 git_diff 复核最终改动。
7. 请求超时或返回 OPERATION_UNKNOWN 时，用 operations_get 按原 operationId 查询，不要换新 id 重发。
8. 最后汇报改动内容、检查结果和遗留问题。
~~~

## 9. 项目与模块简介

模块简介是供 AI 评估需求和定位代码的导航信息。按“项目简介 → 模块简介 → 相关源码”逐层读取，帮助识别改动范围、依赖和跨机器项目联动。简介不代替源码核实，不能仅凭说明认定没有其他影响。

### 9.1 内容和示例

优先描述模块用途、职责边界、代码位置、依赖和检查重点，不逐个函数重复实现细节。建议使用项目内版本控制的 Markdown：项目概览链接到各模块说明；模块文件采用少量 YAML front matter 存 id、路径和关联，正文承载业务解释。以下均为建议布局，尚未创建这些项目说明文件：

~~~text
docs/ai/
  overview.md             # 项目用途、主要模块和模块说明索引
  modules/
    coupons.md            # 单个模块的职责与代码导航
~~~

模块说明内容示例：

~~~markdown
---
id: coupons
name: 优惠券管理
tags: [营销, 结算]
paths:
  - src/modules/coupons/
entryPoints:
  - src/modules/coupons/routes.ts
  - src/modules/coupons/service.ts
dependencies: [users, orders]
relatedModules:
  - projectId: shop-web
    moduleId: checkout
    reason: 结算页面展示和选择优惠券
---

# 优惠券管理

负责优惠券的创建、领取、使用校验和核销。

## 职责

- 管理优惠券及其有效期。
- 校验用户使用条件，记录领取和核销状态。

## 边界

订单金额计算由订单模块负责；支付结果由支付模块处理。

## 检查重点

有效期与门槛、重复领取、重复核销，以及与订单结算的联动。
~~~

### 9.2 MCP 读取与多机器定位

modules_list 接受 projectId、可选 workspaceId、query、tags 和分页参数；默认返回 id、name、summary、tags。modules_get 接受 projectId、moduleId 和可选 workspaceId，返回详细说明、关联模块及来源。没有指定工作区时明确返回使用的工作区。

模块说明由源码所在机器的 Agent 读取，Hub 路由并汇总。跨项目关联通过稳定的 projectId + moduleId 引用，可指向不同机器；目标离线或不存在时返回诊断信息，不假定关联有效。Hub 若缓存，缓存键包含工作区和内容版本，并返回缓存时间，不将旧缓存冒充实时信息。

projects_context 先返回有界的项目概览及模块索引摘要，大型模块文档通过 modules_get 按需获取。依赖是人工维护的导航线索，不声称覆盖完整调用关系。

### 9.3 维护与可信度

- 首次由 AI 扫描源码生成初稿，业务用途与职责边界由项目负责人审阅；生成内容标记为未审阅，避免把推测当作事实。
- 返回说明来源、文档内容摘要、工作区当前 HEAD、是否存在相关未提交改动，以及可选的 reviewedAt、reviewedCommit。没有审阅记录时明确标记未知。
- 文档最后修改时间不等于最后核实时间；HEAD 不同只是可能过期的提示。可结合模块路径在审阅基准之后的改动提示待复核，不自动断言说明错误。
- 新增模块或变更职责、接口、入口及跨项目关系时，在同一功能修改中同步更新简介；仅内部实现调整无需机械重写。
- 自动校验路径和引用是否存在，支持尚未登记或离线关联的诊断；源码核对仍由 AI 在实施前完成。
- 第一版只覆盖核心模块，沿用项目已有的有效说明。

## 10. 补丁一致性与并发

files_read 返回整文件 hash。files_apply_patch 要求每个已有文件的 expectedHash，新建文件要求目标不存在；Agent 在工作区锁下校验和应用，冲突时返回需要重读的文件，不静默覆盖。

Agent 是工作区锁的唯一权威；Hub 不用内存锁协调文件操作。工作区锁只能协调遵循协议的 MCP 写入者，原生工具和编辑器仍可能并发修改。存在这类并行开发时，使用独立的 Git worktree，或者避免共享工作区写入。

多文件补丁先完整校验，再逐文件原子替换（写临时文件后 rename），并在开始前持久化应用记录；不能把多个文件的替换声称为文件系统原子事务。崩溃后的部分应用需要可诊断、可恢复。

同一项目同时由不同 CLI 开发不同功能时，优先为每个任务使用独立 worktree；文件工具基于 workspaceId 操作，检查与差异也绑定同一工作区。

一体化 stdio 模式（第三阶段可选）中，多个由客户端启动的进程可能共享同一工作区，必须使用跨进程文件锁，不能只用进程内互斥锁。

## 11. 检查运行边界

- 检查命令只在 Agent 配置中登记（见 D7），checks_run 只能按 checkId 引用，不能传入命令或参数。
- 执行登记的 command + args，shell=false，工作目录为工作区根目录；按配置设置超时、日志上限和环境变量白名单，不继承 Agent 的凭据类环境变量。
- 返回 runId 后通过 runs_get / runs_logs 获取结果；runs_cancel 终止整个进程组，Agent 确认后才标记为 cancelled。
- Agent 独立于 CLI 运行，已启动的检查在客户端断开后继续执行，日志保存在 Agent。CLI 断开不会让 AI 继续思考或生成后续修改；需要后台持续开发或定时开发时，再增加调度服务和 AI CLI Worker。
- 不静默重跑有副作用的操作。
- 一体化 stdio 模式下不保证客户端关闭后检查继续运行：受控退出时终止并回收子进程；异常退出时记录 interrupted，并在下次启动时核查遗留进程。

## 12. 安全与权限

### 12.1 身份认证

- CLI 到 Hub 使用经目标客户端验证的认证方案；直连优先采用 MCP 授权规范和客户端支持的方式，stdio 桥接器读取本机保存的访问凭据。
- Agent 到 Hub 使用独立的每机器凭据或 mTLS，支持单独撤销；Agent 只接受来自已认证 Hub 连接的请求。
- 凭据不作为工具参数传给模型，也不出现在工具返回中。生产网络使用加密传输。

### 12.2 授权

- 每个调用者（principal）按项目或项目组授予 scope：read（只读工具）、write（files_apply_patch、tasks 写操作）、check（checks_run、runs_cancel）。
- Hub 在路由前校验 scope，无权限返回 PERMISSION_DENIED；projects_list 只返回调用者可见的项目。
- Agent 再次核验工作区、allowedRoots 和路径边界，不信任 Hub 传来的绝对路径。

### 12.3 路径与内容边界

- 对路径做规范化和符号链接解析，越出工作区返回 PATH_OUTSIDE_WORKSPACE。
- Agent 的 denyGlobs 默认屏蔽常见凭据文件（.env、私钥、证书等），命中时读写都返回 PATH_DENIED。
- files_list 和 files_search 默认遵守 .gitignore，并排除 .git、node_modules 等目录；显式 files_read 未被拒绝规则屏蔽的已忽略文件仍然允许。
- 限制文件大小、搜索输出和日志大小（见 7.1）。
- 检查日志按已知凭据格式和配置的敏感变量值脱敏；脱敏是缓解措施，不保证完全不泄露。
- 项目脚本拥有 Agent 服务用户的权限。Agent 应使用专用低权限用户运行；操作不可信代码时，需要容器或独立用户等额外隔离。

### 12.4 审计

每次写操作和检查都记录时间、principal、客户端标识、工具、projectId / workspaceId、operationId、参数摘要和结果。完整记录保存在 Agent，Hub 保留摘要；保留期默认 90 天，可配置。

## 13. 网络故障与幂等

1. 每个写或执行请求携带 operationId，绑定目标、参数摘要和工作区；Agent 持久化领取与执行结果，相同 id 不重复应用，相同 id 但参数不同返回 OPERATION_ID_REUSED。
2. 请求超时不代表执行失败。先用 operations_get 查询；Agent 离线且结果未知时返回 OPERATION_UNKNOWN，待恢复后核查，不能用新 id 盲目重发。
3. Agent 本机检查可在 Hub 断线后继续；日志和状态本地持久化，重连后补报。取消必须由 Agent 确认后才能标记完成。
4. 补丁仍校验文件版本，执行记录应识别部分应用；幂等记录不能把多文件替换变成原子事务。
5. Agent 是工作区锁和执行状态的权威，Hub 不只依赖内存锁协调机器上的文件操作。

## 14. 跨机器联动开发

例如商城前端在机器 A、后端在机器 B：客户端通过项目组选择两者，先约定接口，然后分别读取和修改各自的工作区。任务记录每个项目的基准提交、修改、检查与阻塞状态。

rootPath 只在对应 Agent 机器上解释。同一仓库的多台机器副本属于不同 Project 或 Workspace，不能仅按仓库 URL 合并后自动切换机器。机器离线时，不把写入透明切换到其他副本。

跨仓库修改不存在天然的全局原子提交。一个项目完成、另一个项目离线时保留部分完成状态，不自动回滚已完成项目。跨服务集成检查需要另外登记具备环境和网络条件的检查任务，各自构建通过不能替代联动验证。

代码修改默认针对开发目录或独立 worktree；部署和生产重启作为显式操作另行设计。

## 15. 传输、部署与运维

### 15.1 传输

- CLI 优先通过 Streamable HTTP 连接 Hub；仅支持 stdio 的客户端使用本地 stdio 桥接器。桥接器的 stdout 只输出协议，诊断日志写 stderr。
- Hub 与 Agent 之间使用 WSS 内部协议（D6）。
- MCP 传输层与工具注册、核心业务逻辑分离。
- 按客户端实际版本验证支持的传输、工具 schema 和配置格式，再提供接入样例；不在未经验证的情况下写死产品配置命令。

### 15.2 部署

- Hub 部署在各端都能访问的一台机器上，首版单实例，用 SQLite 保存运行时数据。
- Agent 作为常驻系统服务，以专用低权限用户运行。
- 检查日志和写操作记录先保存在 Agent，Hub 保留摘要并按需读取；Agent 离线时明确显示缓存时间和无法获取的数据。
- 单机使用时 Hub 与 Agent 同机部署（D1）。

### 15.3 版本兼容

- 对 CLI：使用 contractVersion 管理工具契约（见 7.1）。
- Hub 与 Agent 在握手时协商协议版本；不兼容的 Agent 被拒绝连接，并在 projects_list 中显示原因。
- 升级顺序为先 Hub 后 Agent；Hub 至少兼容上一个 Agent 协议版本，支持逐台滚动升级。

### 15.4 可观测性

- 每个请求生成 requestId，在 CLI → Hub → Agent 间传递，写入所有日志和错误详情。
- Hub 和 Agent 输出结构化日志；Hub 提供健康检查接口，并显示每台机器的连接状态、最后心跳和版本。

### 15.5 故障与数据维护

- Hub 不可用时 CLI 无法操作，但 Agent 上已启动的检查继续运行，操作记录不丢失；Hub 重启后重新读取配置，Agent 自动重连并补报。
- SQLite 定期备份；丢失时可由配置和 Agent 上报重建，只丢失历史摘要。
- 运行日志默认保留 14 天并设总量上限，审计记录默认保留 90 天，均可配置。

## 16. 工程结构与技术栈

~~~text
packages/
  contract/         # 工具 schema、错误码、返回结构（Zod），Hub、Agent、桥接器共用
  protocol/         # Hub ↔ Agent 内部消息、握手与版本协商
apps/
  hub/              # MCP 接入（Streamable HTTP）、认证鉴权、登记与路由、请求索引（SQLite）
  agent/
    workspace/      # 工作区定位、路径边界、锁；后续 worktree
    files/          # 列表、读取、搜索和补丁
    git/            # 状态和差异
    checks/         # 检查、超时、日志、脱敏和取消
    storage/        # 操作记录、运行记录、审计与恢复
  bridge/           # stdio ↔ Streamable HTTP 桥接器
integrations/
  codex/            # 连接示例、流程指令和验收记录
  claude-code/
  gemini-cli/
config/
  hub.config.example.json
  agent.config.example.json
~~~

TypeScript + 受支持的 Node.js LTS + 官方 MCP SDK + Zod。Hub、Agent 和 stdio 桥接器三个入口复用同一份工具契约与类型；文件、Git 和检查在 Agent 执行，项目登记与路由在 Hub。客户端集成目录只放配置和指令模板，不复制核心业务逻辑。依赖版本和各客户端接入示例在实施时验证后固定。

## 17. 非功能指标

以下为初始目标，在第一阶段用真实项目校准：

- 单个 Agent 支持至少 50 个登记项目、10 个并发请求。
- 局域网内 Hub 路由引入的额外延迟 p95 小于 100 ms。
- 10 万文件以内的仓库，files_search（遵守忽略规则）p95 小于 2 s。
- Agent 断线后 30 s 内被 Hub 标记为离线，恢复连接后 10 s 内完成补报。

## 18. 测试策略

- 单元测试：路径规范化与符号链接、拒绝规则、补丁各操作、换行风格保持、hash 计算、分页游标。
- 契约测试：用 Zod 生成的 JSON Schema 检查各客户端的 schema 限制；工具清单做快照，变更需同步提升 contractVersion。
- 集成测试：容器中运行 Hub + 两个 Agent；Hub 单独测试使用模拟 Agent。
- 故障注入：断网、多文件补丁中途 Agent 崩溃、超时后重试、Hub 重启、检查进程被杀。
- 客户端端到端：每种 CLI 一个脚本化场景，在 integrations/<client>/ 中记录客户端版本和结果。

## 19. 路线图

| 阶段 | 内容 |
| --- | --- |
| 第一阶段 | Hub + 两台 Agent，登记跨机器项目；projects_*、workspaces_list、modules_*、files_*、git_status、git_diff、operations_get；认证、按项目授权、审计和拒绝规则；仅 MCP 工作区模式；在两种 AI CLI 中验证 |
| 第二阶段 | checks_run 与 runs_* 检查生命周期；请求恢复完善；项目组与 tasks_*；Hub 缓存；可选的本地原生模式 |
| 第三阶段 | 按需提供：创建并行 worktree、需显式确认的本地提交与分支、后台 AI Worker 与调度、控制台、一体化 stdio 模式 |

## 20. 验收

- 至少两种实际 AI CLI 使用同一 MCP 服务完成发现项目、读取、修改和检查。
- 同一工具输入在不同客户端得到语义一致的结果。
- 验证别名歧义、路径越界、拒绝规则、不可访问目录、大文件限额和分页。
- 验证过期补丁不会覆盖新改动，并发调用不会混用项目或工作区。
- 多文件部分应用可诊断；检查超时、取消、日志和异常退出可恢复。
- 超时后通过 operations_get 能查到结果，相同 operationId 不会重复应用。
- 无权限调用被拒绝且有审计记录；凭据不出现在工具参数和返回中。
- 模块列表分页、工作区版本一致性、过期或未审阅提示、无简介时回退源码探索，以及跨机器关联不可访问时的正确反馈。
- Agent 离线、协议版本不兼容时，Hub 给出明确状态。
- 未实际验收的客户端及版本标记为未验证；协议兼容性与模型遵循流程的可靠性分别验收。
