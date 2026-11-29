window.__ModuleLoader__.load({
  id: '@local/project-readonly-mcp',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useSyncExternalStore } = React;
    const ns = 'project-readonly';
    const en = {
      '项目共享': 'Project sharing',
      '选择文件或目录，生成 Gemini 可以连接的 MCP。': 'Choose files or directories and create an MCP connection for Gemini.',
      '只读访问': 'Read-only',
      '读写访问': 'Read & write',
      '访问权限': 'Access permission',
      '新建授权权限': 'New authorization permission',
      '连接权限': 'Connection permission',
      '同一授权内，所有选中的文件和目录使用相同权限。': 'All selected files and directories in this authorization use the same permission.',
      '只读授权可浏览目录、搜索和读取文件，不能修改项目文件。': 'Read-only authorizations allow browsing, searching and reading files without modifying project files.',
      '读写授权可在所选范围内读取、创建和修改文件。': 'Read & write authorizations allow reading, creating and modifying files within the selected scope.',
      '读写连接提供 write_file(path, content, expected_sha256) 和 edit_file(path, old_text, new_text, expected_sha256)。': 'Read & write connections provide write_file(path, content, expected_sha256) and edit_file(path, old_text, new_text, expected_sha256).',
      '修改已有文件前先读取文件，使用返回的 SHA-256 作为 expected_sha256；新建文件时 write_file 可省略 expected_sha256 或传空字符串；已有文件仍需哈希。': 'Read an existing file first and use its returned SHA-256 as expected_sha256 before modifying it. To create a file with write_file, omit expected_sha256 or pass an empty string. Existing files still require their hash.',
      '连接后请刷新 ChatGPT 或 Gemini 网页并刷新工具列表，再使用读写工具。': 'After connecting, refresh the ChatGPT or Gemini web page and its tool list before using the write tools.',
      '刷新': 'Refresh',
      '正在加载…': 'Loading…',
      '新建授权': 'Create authorization',
      '授权名称': 'Name',
      '例如：前端代码 · Gemini': 'For example: frontend code · Gemini',
      '项目目录': 'Project directory',
      '从工作区选择': 'Choose a workspace',
      'DSH 服务器上的绝对路径': 'Absolute path on the DSH server',
      '浏览文件': 'Browse files',
      '允许访问的范围': 'Allowed files and directories',
      '选择整个项目': 'Select entire project',
      '返回上一级': 'Parent directory',
      '根目录': 'Project root',
      '打开目录': 'Open directory',
      '先浏览项目，再勾选允许访问的文件或目录。': 'Browse the project, then select the files or directories this connection may access.',
      '该目录没有可授权的文件。': 'No shareable files in this directory.',
      '已隐藏敏感文件、依赖目录和链接。': 'Sensitive files, dependency folders and links are hidden.',
      '加载更多': 'Load more',
      '已选择': 'Selected',
      '移除': 'Remove',
      '有效期': 'Expires after',
      '24 小时': '24 hours',
      '7 天': '7 days',
      '30 天': '30 days',
      '1 年': '1 year',
      '生成 MCP 连接': 'Generate MCP connection',
      '处理中…': 'Working…',
      '访问地址': 'Access address',
      '客户端能访问的 DSH 地址': 'DSH address reachable by the client',
      '保存地址': 'Save address',
      'HTTP 地址仅适合可信本机或局域网；跨互联网连接请设置已部署的 HTTPS 地址。': 'Use HTTP only on a trusted local network. For internet access, configure an HTTPS address you have deployed.',
      '地址只决定连接入口，不会自动配置域名、证书或网络转发。': 'This setting does not configure DNS, certificates or network forwarding.',
      '连接已生成': 'Connection created',
      '凭证仅在本次显示，请保存到客户端。离开页面后需重新生成。': 'Save this credential in your client now. After leaving this page, generate a new connection to obtain a credential.',
      '专属 MCP URL': 'Dedicated MCP URL',
      '复制 URL': 'Copy URL',
      '访问凭证': 'Credential',
      '复制凭证': 'Copy credential',
      '显示凭证': 'Show',
      '隐藏凭证': 'Hide',
      'Gemini CLI 配置': 'Gemini CLI configuration',
      '合并到 Gemini CLI 的用户配置中，然后用 /mcp 检查连接。': 'Merge this into your Gemini CLI user settings, then run /mcp to check the connection.',
      '复制配置': 'Copy configuration',
      '下载配置': 'Download configuration',
      '隐藏连接信息': 'Dismiss connection details',
      '官方接入说明': 'Official connection guide',
      '授权列表': 'Authorizations',
      '还没有授权。选择项目与范围后生成第一个连接。': 'No authorizations yet. Choose a project and scope to create a connection.',
      '生效中': 'Active',
      '已过期': 'Expired',
      '到期': 'Expires',
      '重新生成连接': 'Regenerate',
      '撤销': 'Revoke',
      '取消': 'Cancel',
      '确认撤销': 'Confirm revoke',
      '确认重新生成': 'Confirm regenerate',
      '撤销后，这份连接立即失效。': 'Revoking immediately invalidates this connection.',
      '旧 URL 和凭证会立即失效，有效期保持不变。': 'The old URL and credential will stop working immediately. Expiration stays unchanged.',
      '已复制。': 'Copied.',
      '自动复制不可用，请选中内容手动复制。': 'Automatic copying is unavailable. Select the text and copy it manually.',
      '连接已撤销。': 'Connection revoked.',
      '访问地址已保存。': 'Access address saved.',
      '操作失败，请重试。': 'Operation failed. Try again.',
      '读取、搜索和写入都受同一份授权的范围与权限约束。': 'Reading, searching and writing follow the scope and permission of the same authorization.',
      '仅支持提供远程 MCP 配置的 Gemini 客户端；此处配置格式适用于 Gemini CLI。': 'Use a Gemini client that supports remote MCP. This configuration is for Gemini CLI.',
      '关闭': 'Close',
      '项目': 'Project',
      '文件夹': 'Directory',
      '文件': 'File',
      '请至少选择一个文件或目录。': 'Select at least one file or directory.',
      '连接配置包含实际凭证，仅发送给你信任的客户端。': 'The connection configuration contains the real credential. Share it only with a trusted client.',
      '完整凭证在复制或下载的配置中提供': 'The actual credential is included when copying or downloading configuration',
      '此列表只展示授权元数据，不保存可找回的明文凭证。': 'This list contains authorization metadata. Plaintext credentials cannot be recovered.',
      '创建连接后将在这里显示 URL、凭证和 Gemini 配置。': 'After creating a connection, its URL, credential and Gemini configuration appear here.',
      '连接信息': 'Connection details',
      '请输入项目名称和目录。': 'Enter a name and a project directory.',
      '浏览失败，请检查项目路径。': 'Could not browse. Check the project directory.',
      'Gemini 网页版': 'Gemini web app',
      '网页连接步骤': 'Web connection steps',
      '1. 先保存已部署、可从公网访问的 HTTPS 地址，再生成连接。': '1. Save a deployed, publicly reachable HTTPS address, then create a connection.',
      '2. 打开 Gemini → 设置 → 已关联的应用 → 自定义应用，粘贴专属 MCP URL。': '2. Open Gemini → Settings → Connected Apps → Custom apps, then paste the dedicated MCP URL.',
      '3. 点击下一步，在 DSH 授权页粘贴连接信息中的访问凭证，确认项目、范围和权限后授权。': '3. Continue, paste the credential from Connection details into the DSH consent page, review the project, scope and permission, and approve.',
      '已支持自动注册；Gemini 高级设置中的 Client ID 和 Secret 可留空。': 'Dynamic registration is supported. Leave Client ID and Secret empty in Gemini advanced settings.',
      '打开 Gemini': 'Open Gemini',
      '开发者模式': 'Developer Mode',
      '当前地址为 HTTP；Gemini 网页版需要可从公网访问的 HTTPS 地址。': 'The current address uses HTTP. Gemini web requires a publicly reachable HTTPS address.',
      '已配置 HTTPS；请确认域名可从公网访问，且反向代理转发 MCP、OAuth 和发现端点。': 'HTTPS is configured. Verify public reachability and proxy forwarding for MCP, OAuth and discovery endpoints.',
      '若账号没有自定义应用入口，可查看官方开放条件或尝试开发者模式。': 'If Custom apps is unavailable, check official account eligibility or try Developer Mode.',
      '也可连接 Gemini CLI': 'Also connect Gemini CLI',
      '网页版使用 OAuth 授权；CLI 可展开并复制配置。': 'The web app uses OAuth. Expand the CLI section to copy its configuration.',
      '生成后可复制 URL，并在网页授权时使用一次性显示的项目凭证。': 'After creating a connection, copy its URL and use the displayed project credential on the consent page.',
      '选择文件或目录，生成 ChatGPT、Gemini 可以连接的 MCP。': 'Choose files or directories and create an MCP connection for ChatGPT or Gemini.',
      '例如：前端代码': 'For example: frontend code',
      '连接客户端': 'Connect a client',
      'ChatGPT 客户端': 'ChatGPT client',
      '2. 打开 ChatGPT 插件页面，点击 + → 添加自定义 MCP 服务器，粘贴专属 MCP URL。': '2. Open ChatGPT Plugins, select + → Add custom MCP server, and paste the dedicated MCP URL.',
      '3. 认证选择 OAuth，使用动态注册（DCR）；Client ID 和 Secret 留空。': '3. Choose OAuth with dynamic registration (DCR). Leave Client ID and Secret empty.',
      '4. 创建并连接后，在 DSH 授权页粘贴项目凭证，核对项目、范围和权限后授权。': '4. Create and connect, then paste the project credential on the DSH consent page. Review the project, scope and permission before approving.',
      '已提供 search / fetch，只在授权范围内搜索和读取全文，可用于聊天和深度研究。': 'Search and fetch are available for chat and deep research, limited to the authorized files.',
      '打开 ChatGPT': 'Open ChatGPT',
      '当前地址为 HTTP；ChatGPT 客户端需要可从公网访问的 HTTPS 地址。': 'The current address uses HTTP. ChatGPT requires a publicly reachable HTTPS address.',
      '账号或工作区需允许自定义 MCP。连接后选择此插件；更新服务后在 ChatGPT 刷新工具。': 'Your account or workspace must allow custom MCP servers. Select this plugin after connecting; refresh its tools in ChatGPT after server updates.',
      '项目凭证仅粘贴到 DSH 授权页，不作为 ChatGPT 的 Client Secret。': 'Paste the project credential only into the DSH consent page, not into ChatGPT’s Client Secret field.',
      '共享会向所选客户端发送已授权内容；代码和文档可能含提示注入，请仅授权需要的范围和权限。': 'Sharing sends authorized content to the selected client. Code and documents may contain prompt injections; grant only the scope and permission needed.',
      'ChatGPT 官方接入说明': 'Official ChatGPT guide',
      'Gemini 官方接入说明': 'Official Gemini guide',
      '连接与授权': 'Connections & authorizations',
      '目录': 'Root',
      '范围': 'Scope',
      '地址': 'URL',
      'HTTPS 已配置': 'HTTPS',
      '当前 HTTP': 'HTTP',
      '未保存': 'Unsaved',
      '待保存': 'Pending save',
      '关闭提示': 'Dismiss',
      '新连接': 'New',
      '当前版本': 'Current version', '最新版本': 'Latest version', '检查更新': 'Check for updates',
      '正在检查版本…': 'Checking for updates…', '无法检查最新版本': 'Unable to check latest version',
      '发现新版本': 'Update available', '已是最新版本': 'Up to date', '查看更新': 'View update',
      '下载并立即生效': 'Download and apply', '正在准备更新…': 'Preparing update…',
      '正在下载新版…': 'Downloading update…', '正在安装依赖…': 'Installing dependencies…',
      '正在应用更新…': 'Applying update…', '更新已生效': 'Update applied', '更新失败': 'Update failed',
      '更新成功，页面即将自动刷新。': 'Update applied. This page will refresh automatically.',
      '更新完成后自动刷新页面。': 'This page refreshes automatically after the update.',
      '请先保存并隐藏连接信息，再更新。': 'Save and hide the connection details before updating.',
      '当前宿主不支持在线应用更新。': 'This host does not support applying updates online.',
      '正在恢复更新进度…': 'Restoring update progress…',
      '暂时无法获取更新进度，正在重试…': 'Update progress is temporarily unavailable. Retrying…'
    };
    const zh = Object.fromEntries(Object.keys(en).map(key => [key, key]));

    const css = [
      '.prm-page{--prm-gap:20px;--prm-surface-subtle:color-mix(in srgb,var(--dsw-alias-interactive-bg-hover,#f3f4f6) 58%,transparent);--prm-accent-soft:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2563eb) 10%,transparent);--prm-accent-border:color-mix(in srgb,var(--dsw-alias-state-business-primary,#2563eb) 28%,transparent);--prm-danger-soft:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 9%,transparent);box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#111827);font-family:inherit;font-size:14px;line-height:1.6;padding:24px clamp(16px,3vw,36px) 40px;container-type:inline-size}',
      '.prm-page *{box-sizing:border-box}',
      '.prm-wrap{max-width:1160px;margin:0 auto}',

      /* Header */
      '.prm-header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:20px;margin-bottom:20px;border-bottom:1px solid var(--dsw-alias-border-l3,#e5e7eb)}',
      '.prm-title-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px}',
      '.prm-page h1{font-size:22px;line-height:1.3;letter-spacing:-.02em;margin:0;font-weight:650;text-wrap:balance}',
      '.prm-page h2{font-size:15px;line-height:1.4;margin:0;font-weight:600;letter-spacing:-.01em}',
      '.prm-page p{margin:0}',
      '.prm-sub,.prm-hint{color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.prm-sub{font-size:13.5px;line-height:1.6;max-width:62ch}',
      '.prm-hint{font-size:12.5px;line-height:1.6}',

      /* Main 2-column layout */
      '.prm-grid{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:var(--prm-gap);align-items:start}',
      '.prm-stack{display:grid;gap:var(--prm-gap);min-width:0}',

      /* Cards */
      '.prm-card{border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-radius:12px;background:var(--dsw-alias-bg-base,#fff);padding:20px 22px;min-width:0}',
      '.prm-card-flush{padding:0;overflow:hidden}',
      '.prm-card-body{padding:18px 22px 20px}',
      '.prm-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px;flex-wrap:wrap}',
      '.prm-card-head-tight{margin-bottom:14px}',

      /* Form fields & layout */
      '.prm-field{display:grid;gap:6px;margin-bottom:16px;min-width:0}',
      '.prm-field:last-child{margin-bottom:0}',
      '.prm-field-row{display:grid;grid-template-columns:minmax(0,1fr) 148px;gap:12px;margin-bottom:16px;min-width:0}',
      '.prm-field-row .prm-field{margin-bottom:0}',
      '.prm-label-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.prm-label{font-size:13px;font-weight:550;color:var(--dsw-alias-label-primary,#111827);display:grid;gap:6px}',
      '.prm-label-text{font-size:13px;font-weight:550;color:var(--dsw-alias-label-primary,#111827)}',
      '.prm-divider{border-top:1px solid var(--dsw-alias-border-l3,#e5e7eb);margin:18px 0 16px;padding-top:16px}',

      /* Inputs & controls */
      '.prm-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-width:0}',
      '.prm-row-nowrap{display:flex;gap:8px;align-items:center;min-width:0}',
      '.prm-input,.prm-select,.prm-code{font:inherit;font-size:13.5px;line-height:1.5;border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-radius:8px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#111827);padding:9px 12px;width:100%;min-width:0;min-height:42px;transition:border-color .15s ease,box-shadow .15s ease}',
      '.prm-input:focus,.prm-select:focus,.prm-code:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#2563eb);box-shadow:0 0 0 2px var(--prm-accent-soft)}',
      '.prm-input[readonly]{background:var(--prm-surface-subtle)}',
      '.prm-input-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px}',
      '.prm-grow{flex:1;min-width:140px}',

      /* Buttons */
      '.prm-button{display:inline-flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-size:13.5px;font-weight:500;line-height:1.35;min-height:42px;border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-radius:8px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#111827);padding:8px 14px;cursor:pointer;flex-shrink:0;text-decoration:none;transition:background-color .15s ease,border-color .15s ease,opacity .15s ease}',
      '.prm-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,#f3f4f6)}',
      '.prm-button:focus-visible,.prm-link:focus-visible,.prm-check:focus-visible,.prm-tab:focus-visible,.prm-seg-tab:focus-visible,.prm-guide:focus-visible,.prm-alert-close:focus-visible,.prm-chip-remove:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#2563eb);outline-offset:2px}',
      '.prm-button:disabled{opacity:.48;cursor:not-allowed}',
      '.prm-primary{background:var(--dsw-alias-state-business-primary,#2563eb);color:var(--dsw-alias-label-primary-inverted,#fff);border-color:var(--dsw-alias-state-business-primary,#2563eb)}',
      '.prm-primary:hover:not(:disabled){background:var(--dsw-alias-state-business-primary,#2563eb);filter:brightness(.94)}',
      '.prm-primary-wide{width:100%;min-height:44px;font-size:14px;font-weight:550}',
      '.prm-small{font-size:12.5px;min-height:36px;padding:6px 11px;border-radius:7px}',
      '.prm-inline-btn{font-size:13px;min-height:42px;padding:8px 12px}',
      '.prm-ghost{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.prm-ghost:hover:not(:disabled){color:var(--dsw-alias-label-primary,#111827);background:var(--dsw-alias-interactive-bg-hover,#f3f4f6)}',
      '.prm-danger:hover:not(:disabled){color:var(--dsw-alias-state-error-primary,#dc2626);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 35%,transparent);background:var(--prm-danger-soft)}',

      /* Badges & pills */
      '.prm-badge{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:500;line-height:1.5;background:var(--dsw-alias-interactive-bg-hover,#f3f4f6);color:var(--dsw-alias-label-secondary,#6b7280);white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.prm-badge-accent{background:var(--prm-accent-soft);color:var(--dsw-alias-state-business-primary,#2563eb)}',
      '.prm-badge-danger{background:var(--prm-danger-soft);color:var(--dsw-alias-state-error-primary,#dc2626)}',
      '.prm-dot{width:7px;height:7px;border-radius:999px;background:var(--dsw-alias-state-business-primary,#2563eb);flex:none}',

      /* Card-level underline tabs (授权列表 / 连接信息) */
      '.prm-tabs{display:flex;align-items:stretch;gap:4px;padding:0 16px;border-bottom:1px solid var(--dsw-alias-border-l3,#e5e7eb);background:var(--prm-surface-subtle)}',
      '.prm-tab{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:48px;padding:12px 10px;border:none;background:transparent;font:inherit;font-size:14px;font-weight:500;color:var(--dsw-alias-label-secondary,#6b7280);cursor:pointer;white-space:nowrap;transition:color .15s ease}',
      '.prm-tab:hover{color:var(--dsw-alias-label-primary,#111827)}',
      '.prm-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary,#111827);font-weight:600}',
      '.prm-tab[aria-selected="true"]::after{content:"";position:absolute;left:6px;right:6px;bottom:-1px;height:2px;border-radius:2px 2px 0 0;background:var(--dsw-alias-state-business-primary,#2563eb)}',

      /* Segmented client tabs (ChatGPT 客户端 / Gemini 网页版) */
      '.prm-seg-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:9px;background:var(--prm-surface-subtle);border:1px solid var(--dsw-alias-border-l3,#e5e7eb);max-width:100%}',
      '.prm-seg-tab{display:inline-flex;align-items:center;justify-content:center;min-height:36px;padding:6px 12px;border:1px solid transparent;border-radius:6px;background:transparent;font:inherit;font-size:13px;font-weight:500;color:var(--dsw-alias-label-secondary,#6b7280);cursor:pointer;white-space:nowrap;transition:background-color .15s ease,color .15s ease,border-color .15s ease,box-shadow .15s ease}',
      '.prm-seg-tab:hover{color:var(--dsw-alias-label-primary,#111827)}',
      '.prm-seg-tab[aria-selected="true"]{background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#111827);font-weight:600;border-color:var(--dsw-alias-border-l3,#e5e7eb);box-shadow:0 1px 2px rgba(0,0,0,.05)}',

      /* Alerts */
      '.prm-alert{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:11px 14px;margin-bottom:16px;border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-left:3px solid var(--dsw-alias-state-business-primary,#2563eb);border-radius:8px;background:var(--prm-surface-subtle);font-size:13.5px;overflow-wrap:anywhere}',
      '.prm-update{flex-wrap:wrap;align-items:center}',
      '.prm-update>.prm-row{flex-shrink:0}',
      '.prm-update .prm-button{min-height:44px}',
      '.prm-error{border-left-color:var(--dsw-alias-state-error-primary,#dc2626);background:var(--prm-danger-soft);color:var(--dsw-alias-state-error-primary,#dc2626)}',
      '.prm-alert-close{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin:-4px -4px -4px 0;border:none;border-radius:6px;background:transparent;color:inherit;cursor:pointer;flex:none;opacity:.7}',
      '.prm-alert-close:hover{opacity:1;background:var(--dsw-alias-interactive-bg-hover,#f3f4f6)}',

      /* File browser */
      '.prm-drop-empty{padding:14px 16px;border:1px dashed var(--dsw-alias-border-l3,#e5e7eb);border-radius:8px;background:var(--prm-surface-subtle);color:var(--dsw-alias-label-secondary,#6b7280);font-size:13px}',
      '.prm-browser{border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-radius:8px;overflow:hidden;background:var(--dsw-alias-bg-base,#fff)}',
      '.prm-browser-head{padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l3,#e5e7eb);background:var(--prm-surface-subtle);display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}',
      '.prm-browser-nav{display:flex;gap:6px;align-items:center;min-width:0;flex:1;flex-wrap:wrap}',
      '.prm-browser-head code{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7280);overflow-wrap:anywhere;min-width:0}',
      '.prm-browser-list{max-height:256px;overflow:auto}',
      '.prm-browser-foot{padding:7px 12px;border-top:1px solid var(--dsw-alias-border-l3,#e5e7eb);background:var(--prm-surface-subtle);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.prm-entry{display:flex;align-items:center;gap:8px;min-height:42px;padding:2px 10px;border-bottom:1px solid var(--dsw-alias-border-l3,#e5e7eb);transition:background-color .12s ease}',
      '.prm-entry:last-child{border-bottom:none}',
      '.prm-entry:hover{background:var(--prm-surface-subtle)}',
      '.prm-entry-checked{background:var(--prm-accent-soft)}',
      '.prm-check{width:16px;height:16px;accent-color:var(--dsw-alias-state-business-primary,#2563eb);margin:0;flex:none;cursor:pointer}',
      '.prm-checklabel{display:inline-flex;align-items:center;gap:7px;min-height:36px;padding:0 4px;cursor:pointer;font-size:12.5px;font-weight:500;white-space:nowrap}',
      '.prm-checkhit{width:32px;min-height:40px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}',
      '.prm-entry-icon{color:var(--dsw-alias-label-secondary,#6b7280);display:inline-flex;align-items:center;flex:none}',
      '.prm-link{background:none;border:none;font:inherit;font-size:13.5px;color:inherit;text-align:left;cursor:pointer;min-height:40px;padding:6px 0;overflow-wrap:anywhere;min-width:0;flex:1}',
      '.prm-link:hover{color:var(--dsw-alias-state-business-primary,#2563eb)}',
      '.prm-file{font-size:13.5px;overflow-wrap:anywhere;min-width:0;flex:1;padding:6px 0}',

      /* Selected scope chips */
      '.prm-scopes{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}',
      '.prm-scope-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;border-radius:6px;border:1px solid var(--prm-accent-border);background:var(--prm-accent-soft);padding:3px 6px 3px 9px;font-size:12px}',
      '.prm-scope-chip code{overflow-wrap:anywhere;color:var(--dsw-alias-label-primary,#111827)}',
      '.prm-chip-remove{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border:none;border-radius:4px;background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);cursor:pointer;flex:none}',
      '.prm-chip-remove:hover{color:var(--dsw-alias-state-error-primary,#dc2626);background:var(--prm-danger-soft)}',

      /* Monospace & code */
      '.prm-page code,.prm-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
      '.prm-code{display:block;resize:vertical;min-height:164px;font-size:12px;line-height:1.55;white-space:pre;overflow:auto}',

      /* Notes & callouts */
      '.prm-note{border-left:2px solid var(--dsw-alias-state-business-primary,#2563eb);padding:6px 12px;margin:12px 0 0;border-radius:0 6px 6px 0;background:var(--prm-surface-subtle);color:var(--dsw-alias-label-secondary,#6b7280);font-size:12.5px;line-height:1.6}',
      '.prm-note-warn{border-left-color:var(--dsw-alias-state-error-primary,#dc2626);background:var(--prm-danger-soft)}',
      '.prm-callout{padding:11px 13px;margin-bottom:16px;border:1px solid var(--prm-accent-border);border-radius:8px;background:var(--prm-accent-soft);font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-primary,#111827)}',

      /* Steps list */
      '.prm-steps{margin:0 0 14px;padding:0;list-style:none;display:grid;gap:10px}',
      '.prm-step{display:grid;grid-template-columns:22px minmax(0,1fr);gap:10px;align-items:start;font-size:13.5px;line-height:1.6}',
      '.prm-step-num{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;margin-top:1px;border-radius:999px;background:var(--prm-accent-soft);color:var(--dsw-alias-state-business-primary,#2563eb);font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}',
      '.prm-hints-stack{display:grid;gap:6px;margin-top:12px}',
      '.prm-guide-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l3,#e5e7eb)}',
      '.prm-guide{display:inline-flex;align-items:center;gap:4px;min-height:36px;font-size:12.5px;color:var(--dsw-alias-state-business-primary,#2563eb);text-decoration:none}',
      '.prm-guide:hover{text-decoration:underline;text-underline-offset:3px}',

      /* Grants list inside unified tab card */
      '.prm-grants{display:grid;gap:12px}',
      '.prm-grant{padding:14px 16px;border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-radius:10px;background:var(--dsw-alias-bg-base,#fff);transition:border-color .15s ease}',
      '.prm-grant:hover{border-color:color-mix(in srgb,var(--dsw-alias-label-secondary,#6b7280) 40%,var(--dsw-alias-border-l3,#e5e7eb))}',
      '.prm-grant-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap}',
      '.prm-grant-title{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}',
      '.prm-grant h3{font-size:14px;line-height:1.4;margin:0;font-weight:600;overflow-wrap:anywhere}',
      '.prm-date{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7280);white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.prm-meta-list{display:grid;gap:6px;margin-bottom:12px}',
      '.prm-meta-row{display:grid;grid-template-columns:42px minmax(0,1fr);gap:8px;align-items:baseline;font-size:12px}',
      '.prm-meta-key{color:var(--dsw-alias-label-secondary,#6b7280);font-weight:500}',
      '.prm-path{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-primary,#111827)}',
      '.prm-path-muted{color:var(--dsw-alias-label-secondary,#6b7280)}',
      '.prm-allow-tags{display:flex;flex-wrap:wrap;gap:4px}',
      '.prm-allow-tag{display:inline-flex;align-items:center;padding:1px 7px;border-radius:5px;background:var(--prm-surface-subtle);border:1px solid var(--dsw-alias-border-l3,#e5e7eb);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;color:var(--dsw-alias-label-primary,#111827);overflow-wrap:anywhere}',
      '.prm-grant-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l3,#e5e7eb)}',
      '.prm-confirm{margin-top:10px;padding:10px 12px;background:var(--prm-surface-subtle);border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-radius:8px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',

      /* Connection details & CLI disclosure */
      '.prm-empty-box{padding:24px 16px;text-align:center;border:1px dashed var(--dsw-alias-border-l3,#e5e7eb);border-radius:10px;background:var(--prm-surface-subtle);display:grid;gap:6px;justify-items:center}',
      '.prm-cli-details{margin-top:16px;border:1px solid var(--dsw-alias-border-l3,#e5e7eb);border-radius:10px;background:var(--prm-surface-subtle);overflow:hidden}',
      '.prm-cli-summary{cursor:pointer;min-height:44px;padding:10px 14px;font-size:13.5px;font-weight:600;display:flex;align-items:center;justify-content:space-between;list-style:none;user-select:none}',
      '.prm-cli-summary::-webkit-details-marker{display:none}',
      '.prm-cli-chevron{transition:transform .16s ease;flex:none}',
      '.prm-cli-details[open] .prm-cli-chevron{transform:rotate(180deg)}',
      '.prm-cli-body{padding:12px 14px 14px;border-top:1px solid var(--dsw-alias-border-l3,#e5e7eb)}',
      '.prm-tab-foot{margin-top:14px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l3,#e5e7eb);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.prm-mutedspace{margin-top:10px!important}',

      /* Responsive container & viewport queries */
      '@container(max-width:860px){.prm-grid{grid-template-columns:minmax(0,1fr)}.prm-card{padding:18px}.prm-card-body{padding:16px 18px 18px}}',
      '@container(max-width:520px){.prm-field-row{grid-template-columns:minmax(0,1fr)}.prm-header{flex-wrap:wrap}.prm-row-nowrap{flex-wrap:wrap}.prm-seg-tabs{width:100%}.prm-seg-tab{flex:1}}',
      '@media(max-width:480px){.prm-page{padding:18px 14px 32px}.prm-page h1{font-size:20px}.prm-grow{min-width:120px}}',
      '@media(prefers-reduced-motion:reduce){.prm-page *{transition:none!important}}'
    ].join('');

    function Icon({ size = 20 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M3 7h7l2-3h9v14H3z' }),
        h('path', { d: 'M12 12l3-1 3 1v3c0 2-3 4-3 4s-3-2-3-4z' }));
    }
    function FolderIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }));
    }
    function FileIcon() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z' }),
        h('path', { d: 'M14 3v5h5' }));
    }
    function RefreshIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M21 12a9 9 0 1 1-2.64-6.36' }),
        h('path', { d: 'M21 3v6h-6' }));
    }
    function CloseIcon({ size = 14 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M18 6L6 18M6 6l12 12' }));
    }
    function ChevronIcon() {
      return h('svg', { className: 'prm-cli-chevron', width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M6 9l6 6 6-6' }));
    }

    function createPanel(ctx, t) {
      return function Panel() {
        useSyncExternalStore(fn => ctx.locale.subscribe(fn), () => ctx.locale.getLocale(), () => 'zh');
        const [status, setStatus] = useState(null);
        const [grants, setGrants] = useState([]);
        const [operationBusy, setBusy] = useState(false);
        const [initial, setInitial] = useState(true);
        const [error, setError] = useState('');
        const [notice, setNotice] = useState('');
        const [root, setRoot] = useState('');
        const [name, setName] = useState('');
        const [scopes, setScopes] = useState([]);
        const [permission, setPermission] = useState('read');
        const [listing, setListing] = useState(null);
        const [hours, setHours] = useState('24');
        const [origin, setOrigin] = useState('');
        const [secret, setSecret] = useState(null);
        const [reveal, setReveal] = useState(false);
        const [confirm, setConfirm] = useState(null);
        const [connectionClient, setConnectionClient] = useState('chatgpt');
        const [detailTab, setDetailTab] = useState('grants');
        const [versionInfo, setVersionInfo] = useState(null);
        const [checkingVersion, setCheckingVersion] = useState(true);
        const [updateInfo, setUpdateInfo] = useState({ phase: 'recovering' });
        const [updatePosting, setUpdatePosting] = useState(false);
        const [updatePollError, setUpdatePollError] = useState(false);
        const updateActive = ['recovering', 'checking', 'downloading', 'installing', 'applying'].includes(updateInfo?.phase);
        const busy = operationBusy || updatePosting || updateActive;
        const updateSeen = useRef(null);
        const sequence = useRef(0), nameRef = useRef(null), copyRef = useRef(null);

        async function request(action, method = 'GET', body, signal) {
          const response = await fetch(new URL('api/project-readonly/' + action, document.baseURI), {
            method,
            credentials: 'same-origin',
            signal,
            headers: body === undefined ? {} : { 'Content-Type': 'application/json', 'X-DSH-Project-Readonly': '1' },
            body: body === undefined ? undefined : JSON.stringify(body)
          });
          let result;
          try { result = await response.json(); } catch { throw new Error(t('操作失败，请重试。')); }
          if (!response.ok) throw new Error(result.error || t('操作失败，请重试。'));
          return result;
        }

        async function reload(signal) {
          const [next, rows] = await Promise.all([
            request('status', 'GET', undefined, signal),
            request('grants', 'GET', undefined, signal)
          ]);
          setStatus(next);
          setOrigin(next.publicOrigin || next.effectiveOrigin);
          setGrants(rows.grants);
        }

        async function refreshVersion(signal) {
          setCheckingVersion(true);
          try { setVersionInfo(await request('version', 'GET', undefined, signal)); }
          catch { if (!signal?.aborted) setVersionInfo({ status: 'unavailable', latestVersion: null }); }
          finally { if (!signal?.aborted) setCheckingVersion(false); }
        }

        function rememberUpdate(value) {
          updateSeen.current = value.startedAt;
          try { sessionStorage.setItem('prm-update-pending', value.startedAt); } catch {}
        }
        function receiveUpdate(value) {
          setUpdateInfo(value); setUpdatePollError(false);
          if (['checking', 'downloading', 'installing', 'applying'].includes(value.phase)) rememberUpdate(value);
          if (value.phase === 'failed') {
            setError(value.error || t('更新失败'));
            try { sessionStorage.removeItem('prm-update-pending'); } catch {}
          }
          if (value.phase === 'succeeded') {
            let pending = updateSeen.current;
            try { pending = sessionStorage.getItem('prm-update-pending') || pending; sessionStorage.removeItem('prm-update-pending'); } catch {}
            updateSeen.current = null;
            if (pending === value.startedAt) {
              setNotice(t('更新成功，页面即将自动刷新。'));
              window.location.reload();
            }
          }
        }
        async function startUpdate() {
          if (busy) return;
          if (secret) { setError(t('请先保存并隐藏连接信息，再更新。')); return; }
          setUpdatePosting(true); setError(''); setNotice('');
          try { receiveUpdate(await request('update', 'POST', {})); }
          catch (e) { setError(e.message); setUpdateInfo({ phase: 'recovering' }); setUpdatePollError(true); }
          finally { setUpdatePosting(false); }
        }
        useEffect(() => {
          if (!updateActive) return;
          const controller = new AbortController(); let timer;
          const poll = async () => {
            try { const value = await request('update', 'GET', undefined, controller.signal); if (!controller.signal.aborted) receiveUpdate(value); }
            catch { if (!controller.signal.aborted) setUpdatePollError(true); }
            finally { if (!controller.signal.aborted) timer = setTimeout(poll, 1500); }
          };
          timer = setTimeout(poll, 750);
          return () => { controller.abort(); clearTimeout(timer); };
        }, [updateActive]);

        useEffect(() => {
          const controller = new AbortController();
          request('update', 'GET', undefined, controller.signal)
            .then(value => { if (!controller.signal.aborted) receiveUpdate(value); })
            .catch(() => { if (!controller.signal.aborted) setUpdatePollError(true); });
          refreshVersion(controller.signal);
          reload(controller.signal)
            .catch(e => { if (!controller.signal.aborted) setError(e.message); })
            .finally(() => { if (!controller.signal.aborted) setInitial(false); });
          return () => { controller.abort(); sequence.current++; };
        }, []);

        async function run(operation) {
          if (busy) return;
          setBusy(true);
          setError('');
          setNotice('');
          try { await operation(); }
          catch (e) { setError(e.message || t('操作失败，请重试。')); }
          finally { setBusy(false); }
        }

        function changeRoot(value) { sequence.current++; setRoot(value); setListing(null); setScopes([]); }

        async function browse(relative = '.', more = false) {
          const turn = ++sequence.current;
          const result = await request('browse', 'POST', { root, path: relative, offset: more ? listing?.next_offset ?? 0 : 0 });
          if (turn !== sequence.current) return;
          setRoot(result.root);
          setListing(more ? { ...result, entries: [...(listing?.entries ?? []), ...result.entries] } : result);
        }

        function toggleScope(value) {
          setScopes(old => old.includes(value) ? old.filter(p => p !== value) : [...old.filter(p => value !== '.' && !p.startsWith(value + '/')), value]);
        }

        function covered(value) { return scopes.some(p => p === '.' || value === p || value.startsWith(p + '/')); }

        async function copy(value, sensitive = false) {
          let copied = false;
          try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(value); copied = true; } } catch {}
          if (!copied && copyRef.current) {
            const previous = document.activeElement;
            try { copyRef.current.value = value; copyRef.current.select(); copied = document.execCommand('copy'); } catch {}
            finally { copyRef.current.value = ''; previous?.focus?.({ preventScroll: true }); }
          }
          if (!copied && sensitive) setReveal(true);
          setNotice(t(copied ? '已复制。' : '自动复制不可用，请选中内容手动复制。'));
        }

        function button(label, onClick, extra = {}) {
          return h('button', { type: 'button', className: 'prm-button', disabled: busy || initial, onClick, ...extra }, label);
        }

        function field(label, control, hint) {
          return h('div', { className: 'prm-field' },
            h('label', { className: 'prm-label' }, h('span', { className: 'prm-label-text' }, label), control),
            hint ? h('p', { className: 'prm-hint' }, hint) : null);
        }

        function download() {
          const blob = new Blob([JSON.stringify(secret.geminiConfig, null, 2) + '\n'], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = 'gemini-mcp-settings.json';
          anchor.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        const savedOrigin = status ? (status.publicOrigin || status.effectiveOrigin || '') : '';
        const originDirty = Boolean(status) && origin.trim() !== savedOrigin;

        async function saveAddress() {
          await run(async () => {
            const next = await request('settings', 'PUT', { publicOrigin: origin });
            setStatus(next);
            setOrigin(next.publicOrigin || next.effectiveOrigin);
            setGrants((await request('grants')).grants);
            setSecret(null);
            setReveal(false);
            setNotice(t('访问地址已保存。'));
          });
        }

        async function create(event) {
          event.preventDefault();
          if (!name.trim() || !root.trim()) return setError(t('请输入项目名称和目录。'));
          if (!scopes.length) return setError(t('请至少选择一个文件或目录。'));
          await run(async () => {
            if (originDirty) {
              const next = await request('settings', 'PUT', { publicOrigin: origin });
              setStatus(next);
              setOrigin(next.publicOrigin || next.effectiveOrigin);
            }
            const result = await request('grants', 'POST', { root, name, allow: scopes, permission, expiresInHours: Number(hours) });
            setSecret(result);
            setReveal(false);
            setDetailTab('connection');
            await reload();
          });
        }

        async function act(kind, grant) {
          await run(async () => {
            const result = await request(kind, 'POST', { id: grant.id });
            if (kind === 'rotate') {
              setSecret(result);
              setReveal(false);
              setDetailTab('connection');
            } else {
              if (secret?.id === grant.id) { setSecret(null); setReveal(false); }
              setNotice(t('连接已撤销。'));
            }
            setConfirm(null);
            await reload();
          });
        }

        function permissionLabel(value) { return t(value === 'read-write' ? '读写访问' : '只读访问'); }

        function permissionHelp(value) {
          return h('div', { className: 'prm-hints-stack' },
            h('p', { className: 'prm-hint' }, t(value === 'read-write'
              ? '读写授权可在所选范围内读取、创建和修改文件。'
              : '只读授权可浏览目录、搜索和读取文件，不能修改项目文件。')),
            value === 'read-write' ? h(React.Fragment, null,
              h('p', { className: 'prm-hint' }, t('读写连接提供 write_file(path, content, expected_sha256) 和 edit_file(path, old_text, new_text, expected_sha256)。')),
              h('p', { className: 'prm-hint' }, t('修改已有文件前先读取文件，使用返回的 SHA-256 作为 expected_sha256；新建文件时 write_file 可省略 expected_sha256 或传空字符串；已有文件仍需哈希。')),
              h('p', { className: 'prm-hint' }, t('连接后请刷新 ChatGPT 或 Gemini 网页并刷新工具列表，再使用读写工具。'))) : null);
        }

        function renderStepList(keys) {
          return h('ol', { className: 'prm-steps' }, keys.map((key, index) => {
            const localized = t(key);
            const match = localized.match(/^(\d+)\.\s*(.*)$/);
            const num = match ? match[1] : String(index + 1);
            const body = match ? match[2] : localized;
            return h('li', { className: 'prm-step', key },
              h('span', { className: 'prm-step-num', 'aria-hidden': true }, num),
              h('span', null, body));
          }));
        }

        function onTabKeyDown(current, list, setter, idPrefix = 'prm-tab-') {
          return event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const index = list.indexOf(current);
            const next = list[(index + (event.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
            setter(next);
            requestAnimationFrame(() => document.getElementById(idPrefix + next)?.focus());
          };
        }

        const secretConfig = secret ? JSON.stringify(reveal ? secret.geminiConfig : { mcpServers: { 'dsh-project': { httpUrl: secret.url, headers: { Authorization: 'Bearer ••••••••' } } } }, null, 2) : '';

        const browser = listing ? h('div', { className: 'prm-browser' },
          h('div', { className: 'prm-browser-head' },
            h('div', { className: 'prm-browser-nav' },
              button(t('根目录'), () => run(() => browse('.')), { className: 'prm-button prm-small' }),
              listing.path !== '.' ? button(t('返回上一级'), () => run(() => browse(listing.path.includes('/') ? listing.path.slice(0, listing.path.lastIndexOf('/')) : '.')), { className: 'prm-button prm-small' }) : null,
              h('code', null, listing.path)),
            h('label', { className: 'prm-checklabel' },
              h('input', { className: 'prm-check', type: 'checkbox', checked: scopes.includes('.'), disabled: busy, onChange: () => toggleScope('.') }),
              h('span', null, t('选择整个项目')))),
          h('div', { className: 'prm-browser-list' }, listing.entries.length ? listing.entries.map(entry => {
            const isChecked = covered(entry.path);
            const inherited = isChecked && !scopes.includes(entry.path);
            return h('div', { className: 'prm-entry' + (isChecked ? ' prm-entry-checked' : ''), key: entry.path },
              h('label', { className: 'prm-checkhit' },
                h('input', { className: 'prm-check', type: 'checkbox', checked: isChecked, disabled: busy || inherited, 'aria-label': t('允许访问的范围') + ': ' + entry.path, onChange: () => toggleScope(entry.path) })),
              h('span', { className: 'prm-entry-icon' }, entry.type === 'directory' ? h(FolderIcon) : h(FileIcon)),
              entry.type === 'directory'
                ? h('button', { type: 'button', className: 'prm-link', title: t('打开目录'), disabled: busy, onClick: () => run(() => browse(entry.path)) }, entry.name + '/')
                : h('span', { className: 'prm-file' }, entry.name));
          }) : h('p', { className: 'prm-hint', style: { padding: '16px 14px' } }, t('该目录没有可授权的文件。'))),
          h('div', { className: 'prm-browser-foot' },
            h('span', { className: 'prm-hint' }, t('已隐藏敏感文件、依赖目录和链接。')),
            listing.next_offset != null ? button(t('加载更多'), () => run(() => browse(listing.path, true)), { className: 'prm-button prm-small' }) : null)) : null;

        const grantsPanel = h('div', { role: 'tabpanel', id: 'prm-panel-grants', 'aria-labelledby': 'prm-tab-grants' },
          !grants.length
            ? h('div', { className: 'prm-empty-box' },
                h('p', { className: 'prm-sub' }, t('还没有授权。选择项目与范围后生成第一个连接。')))
            : h('div', { className: 'prm-grants' }, grants.map(grant => h('article', { className: 'prm-grant', key: grant.id },
                h('div', { className: 'prm-grant-top' },
                  h('div', { className: 'prm-grant-title' },
                    h('h3', null, grant.name),
                    h('span', { className: 'prm-badge', 'aria-label': t('访问权限') + ': ' + permissionLabel(grant.permission) }, permissionLabel(grant.permission)),
                    h('span', { className: 'prm-badge ' + (grant.expired ? 'prm-badge-danger' : 'prm-badge-accent') }, t(grant.expired ? '已过期' : '生效中'))),
                  h('span', { className: 'prm-date' }, t('到期') + ' ' + new Date(grant.expiresAt).toLocaleString())),
                h('div', { className: 'prm-meta-list' },
                  h('div', { className: 'prm-meta-row' },
                    h('span', { className: 'prm-meta-key' }, t('目录')),
                    h('span', { className: 'prm-path' }, grant.root)),
                  h('div', { className: 'prm-meta-row' },
                    h('span', { className: 'prm-meta-key' }, t('范围')),
                    h('div', { className: 'prm-allow-tags' }, grant.allow.map(item => h('span', { className: 'prm-allow-tag', key: item }, item)))),
                  h('div', { className: 'prm-meta-row' },
                    h('span', { className: 'prm-meta-key' }, t('地址')),
                    h('span', { className: 'prm-path prm-path-muted' }, grant.url))),
                h('div', { className: 'prm-grant-actions' },
                  button(t('复制 URL'), () => copy(grant.url), { className: 'prm-button prm-small' }),
                  button(t('重新生成连接'), () => setConfirm({ kind: 'rotate', id: grant.id }), { className: 'prm-button prm-small', disabled: busy || grant.expired }),
                  button(t('撤销'), () => setConfirm({ kind: 'revoke', id: grant.id }), { className: 'prm-button prm-small prm-danger' })),
                confirm?.id === grant.id ? h('div', { className: 'prm-confirm' },
                  h('p', { className: 'prm-hint' }, t(confirm.kind === 'revoke' ? '撤销后，这份连接立即失效。' : '旧 URL 和凭证会立即失效，有效期保持不变。')),
                  h('div', { className: 'prm-row' },
                    button(t(confirm.kind === 'revoke' ? '确认撤销' : '确认重新生成'), () => act(confirm.kind, grant), { className: 'prm-button prm-primary prm-small' }),
                    button(t('取消'), () => setConfirm(null), { className: 'prm-button prm-small' }))) : null))),
          h('div', { className: 'prm-tab-foot' },
            h('p', { className: 'prm-hint' }, t('此列表只展示授权元数据，不保存可找回的明文凭证。'))));

        const connectionPanel = h('div', { role: 'tabpanel', id: 'prm-panel-connection', 'aria-labelledby': 'prm-tab-connection', 'aria-live': 'polite' },
          secret ? h(React.Fragment, null,
            h('div', { className: 'prm-callout' },
              h('strong', { style: { fontWeight: 600, marginRight: 6 } }, t('连接已生成')),
              h('span', null, t('凭证仅在本次显示，请保存到客户端。离开页面后需重新生成。'))),
            h('div', { className: 'prm-field' },
              h('div', { className: 'prm-label-row' },
                h('span', { className: 'prm-label-text' }, t('连接权限')),
                h('span', { className: 'prm-badge prm-badge-accent' }, permissionLabel(secret.permission))),
              permissionHelp(secret.permission)),
            h('div', { className: 'prm-field' },
              h('label', { className: 'prm-label-text', htmlFor: 'prm-secret-url' }, t('专属 MCP URL')),
              h('div', { className: 'prm-row-nowrap' },
                h('input', { id: 'prm-secret-url', className: 'prm-input prm-input-mono prm-grow', value: secret.url, readOnly: true, onFocus: e => e.target.select() }),
                button(t('复制 URL'), () => copy(secret.url), { className: 'prm-button prm-inline-btn' }))),
            h('div', { className: 'prm-field' },
              h('label', { className: 'prm-label-text', htmlFor: 'prm-secret-token' }, t('访问凭证')),
              h('div', { className: 'prm-row-nowrap' },
                h('input', { id: 'prm-secret-token', className: 'prm-input prm-input-mono prm-grow', type: reveal ? 'text' : 'password', autoComplete: 'off', spellCheck: false, value: secret.token, readOnly: true, onFocus: e => e.target.select() }),
                button(t(reveal ? '隐藏凭证' : '显示凭证'), () => setReveal(!reveal), { className: 'prm-button prm-inline-btn' }),
                button(t('复制凭证'), () => copy(secret.token, true), { className: 'prm-button prm-inline-btn' }))),
            h('details', { className: 'prm-cli-details' },
              h('summary', { className: 'prm-cli-summary' },
                h('span', null, t('也可连接 Gemini CLI')),
                h(ChevronIcon)),
              h('div', { className: 'prm-cli-body' },
                h('p', { className: 'prm-hint', style: { marginBottom: 10 } }, t('合并到 Gemini CLI 的用户配置中，然后用 /mcp 检查连接。')),
                h('textarea', { className: 'prm-code', readOnly: true, value: secretConfig, 'aria-label': t('Gemini CLI 配置'), rows: 9, onFocus: e => e.target.select() }),
                h('div', { className: 'prm-row', style: { marginTop: 10 } },
                  button(t('复制配置'), () => copy(JSON.stringify(secret.geminiConfig, null, 2), true), { className: 'prm-button prm-small' }),
                  button(t('下载配置'), download, { className: 'prm-button prm-small' })),
                h('p', { className: 'prm-hint prm-mutedspace' }, t('连接配置包含实际凭证，仅发送给你信任的客户端。')))),
            h('div', { className: 'prm-tab-foot' },
              h('p', { className: 'prm-hint' }, t('网页版使用 OAuth 授权；CLI 可展开并复制配置。')),
              button(t('隐藏连接信息'), () => { setSecret(null); setReveal(false); setDetailTab('grants'); }, { className: 'prm-button prm-small prm-ghost' })))
          : h('div', { className: 'prm-empty-box' },
              h('p', { className: 'prm-sub' }, t('生成后可复制 URL，并在网页授权时使用一次性显示的项目凭证。')),
              h('p', { className: 'prm-hint' }, t('网页版使用 OAuth 授权；CLI 可展开并复制配置。'))));

        const isHttps = status?.security === 'https';

        return h('main', { className: 'prm-page', 'data-plugin': 'project-readonly-mcp' },
          h('style', null, css),
          h('textarea', { ref: copyRef, readOnly: true, tabIndex: -1, 'aria-hidden': true, style: { position: 'fixed', left: -9999, top: 0, width: 1, height: 1, opacity: 0 } }),
          h('div', { className: 'prm-wrap' },
            h('header', { className: 'prm-header' },
              h('div', null,
                h('div', { className: 'prm-title-row' },
                  h('h1', null, t('项目共享'))),
                h('p', { className: 'prm-sub' }, t('选择文件或目录，生成 ChatGPT、Gemini 可以连接的 MCP。'))),
              h('div', { className: 'prm-row' },
                button(h(React.Fragment, null, h(RefreshIcon), h('span', null, t('刷新'))), () => run(() => reload()), { className: 'prm-button prm-small', disabled: busy }))),

            h('div', { className: 'prm-alert prm-update', role: 'status', 'aria-live': 'polite', 'aria-busy': updateActive || updatePosting },
              h('div', { className: 'prm-stack', style: { gap: 8 } },
              h('div', { className: 'prm-row' },
                h('span', null, t('当前版本') + '：' + (status?.version || versionInfo?.currentVersion || '—')),
                h('span', null, t('最新版本') + '：' + (versionInfo?.latestVersion || '—')),
                h('span', { className: versionInfo?.updateAvailable ? 'prm-badge prm-badge-accent' : 'prm-hint' }, t(checkingVersion ? '正在检查版本…' : versionInfo?.status !== 'ok' ? '无法检查最新版本' : versionInfo.updateAvailable ? '发现新版本' : '已是最新版本')),
                updateInfo?.phase === 'succeeded' ? h('span', { className: 'prm-hint' }, t('更新已生效')) : null),
                updateActive || updatePosting ? h('p', { className: 'prm-hint' }, t(updatePollError ? '暂时无法获取更新进度，正在重试…' : ({ recovering: '正在恢复更新进度…', checking: '正在准备更新…', downloading: '正在下载新版…', installing: '正在安装依赖…', applying: '正在应用更新…' }[updateInfo?.phase] || '正在准备更新…'))) :
                versionInfo?.updateAvailable ? h('p', { className: 'prm-hint' }, t(secret ? '请先保存并隐藏连接信息，再更新。' : status?.updateSupported === false ? '当前宿主不支持在线应用更新。' : '更新完成后自动刷新页面。')) : null),
              h('div', { className: 'prm-row' },
                versionInfo?.updateAvailable || (updateActive && updateInfo?.phase !== 'recovering') || updatePosting ? button(t(updateActive || updatePosting ? '正在应用更新…' : '下载并立即生效'), startUpdate, { className: 'prm-button prm-primary', disabled: busy || checkingVersion || !updateInfo || !!secret || status?.updateSupported === false }) : null,
                button(t('检查更新'), () => refreshVersion(), { className: 'prm-button', disabled: checkingVersion || busy }))),
            error ? h('div', { className: 'prm-alert prm-error', role: 'alert' },
              h('span', null, error),
              h('button', { type: 'button', className: 'prm-alert-close', 'aria-label': t('关闭提示'), onClick: () => setError('') }, h(CloseIcon))) : null,
            notice ? h('div', { className: 'prm-alert', role: 'status' },
              h('span', null, notice),
              h('button', { type: 'button', className: 'prm-alert-close', 'aria-label': t('关闭提示'), onClick: () => setNotice('') }, h(CloseIcon))) : null,

            initial ? h('p', { className: 'prm-sub', role: 'status' }, t('正在加载…')) : h('div', { className: 'prm-grid' },
              /* Left column: 新建授权 (含访问地址) */
              h('form', { className: 'prm-card', onSubmit: create },
                h('div', { className: 'prm-card-head' },
                  h('h2', null, t('新建授权'))),

                h('div', { className: 'prm-field-row' },
                  field(t('授权名称'), h('input', {
                    ref: nameRef, className: 'prm-input', required: true, maxLength: 120,
                    placeholder: t('例如：前端代码'), value: name, disabled: busy,
                    onChange: e => setName(e.target.value)
                  })),
                  field(t('有效期'), h('select', {
                    className: 'prm-select', value: hours, disabled: busy,
                    onChange: e => setHours(e.target.value)
                  }, [['24', '24 小时'], ['168', '7 天'], ['720', '30 天'], ['8760', '1 年']].map(([value, label]) => h('option', { value, key: value }, t(label)))))),

                field(t('访问权限'), h('select', {
                  id: 'prm-permission', className: 'prm-select', value: permission, disabled: busy,
                  onChange: e => setPermission(e.target.value)
                }, [['read', '只读访问'], ['read-write', '读写访问']].map(([value, label]) => h('option', { value, key: value }, t(label)))),
                t('同一授权内，所有选中的文件和目录使用相同权限。')),
                h('p', { className: 'prm-hint', style: { marginBottom: 16 } }, t(permission === 'read-write'
                  ? '读写授权可在所选范围内读取、创建和修改文件。'
                  : '只读授权可浏览目录、搜索和读取文件，不能修改项目文件。')),

                h('div', { className: 'prm-field' },
                  h('label', { className: 'prm-label-text', htmlFor: 'prm-workspace' }, t('项目目录')),
                  (status?.workspaces?.length ? h('select', {
                    id: 'prm-workspace', className: 'prm-select', value: '', disabled: busy,
                    onChange: e => {
                      const selected = status?.workspaces.find(w => w.path === e.target.value);
                      if (selected) { changeRoot(selected.path); if (!name) setName(selected.title); }
                    }
                  }, h('option', { value: '' }, t('从工作区选择')), status.workspaces.map(w => h('option', { key: w.id, value: w.path }, w.title))) : null),
                  h('div', { className: 'prm-row-nowrap' },
                    h('input', {
                      id: status?.workspaces?.length ? undefined : 'prm-workspace',
                      className: 'prm-input prm-input-mono prm-grow', 'aria-label': t('项目目录'),
                      value: root, required: true, placeholder: t('DSH 服务器上的绝对路径'),
                      disabled: busy, onChange: e => changeRoot(e.target.value),
                      onKeyDown: e => { if (e.key === 'Enter' && !listing && root.trim()) { e.preventDefault(); run(() => browse('.')); } }
                    }),
                    button(t('浏览文件'), () => run(() => browse('.')), { disabled: busy || !root.trim() }))),

                h('div', { className: 'prm-field' },
                  h('div', { className: 'prm-label-row' },
                    h('span', { className: 'prm-label-text' }, t('允许访问的范围')),
                    h('span', { className: 'prm-badge', 'aria-label': t('访问权限') + ': ' + permissionLabel(permission) }, permissionLabel(permission)),
                    scopes.length ? h('span', { className: 'prm-badge prm-badge-accent' }, t('已选择') + ' ' + scopes.length) : null),
                  listing ? browser : h('div', { className: 'prm-drop-empty' }, t('先浏览项目，再勾选允许访问的文件或目录。')),
                  scopes.length ? h('div', { className: 'prm-scopes' }, scopes.map(p => h('span', { className: 'prm-scope-chip', key: p },
                    h('code', null, p === '.' ? t('选择整个项目') + ' (.)' : p),
                    h('button', { type: 'button', className: 'prm-chip-remove', 'aria-label': t('移除') + ' ' + p, title: t('移除'), disabled: busy, onClick: () => toggleScope(p) }, h(CloseIcon, { size: 12 }))))) : null),

                /* Integrated 访问地址 inside 新建授权 */
                h('div', { className: 'prm-divider' },
                  h('div', { className: 'prm-field', style: { marginBottom: 0 } },
                    h('div', { className: 'prm-label-row' },
                      h('label', { className: 'prm-label-text', htmlFor: 'prm-origin' }, t('访问地址')),
                      h('div', { className: 'prm-row' },
                        originDirty ? h('span', { className: 'prm-badge' }, t('未保存')) : null,
                        h('span', { className: 'prm-badge ' + (isHttps ? 'prm-badge-accent' : '') }, t(isHttps ? 'HTTPS 已配置' : '当前 HTTP')))),
                    h('div', { className: 'prm-row-nowrap' },
                      h('input', {
                        id: 'prm-origin', className: 'prm-input prm-input-mono prm-grow',
                        value: origin, placeholder: 'https://mcp.example.com',
                        'aria-label': t('客户端能访问的 DSH 地址'),
                        disabled: busy, onChange: e => setOrigin(e.target.value)
                      }),
                      button(t('保存地址'), saveAddress, { disabled: busy || initial })),
                    h('p', { className: 'prm-note' + (isHttps ? '' : ' prm-note-warn') },
                      isHttps
                        ? t('地址只决定连接入口，不会自动配置域名、证书或网络转发。')
                        : t('HTTP 地址仅适合可信本机或局域网；跨互联网连接请设置已部署的 HTTPS 地址。')))),

                h('div', { style: { marginTop: 20 } },
                  h('button', {
                    className: 'prm-button prm-primary prm-primary-wide',
                    type: 'submit',
                    disabled: busy || !status || !root.trim() || !name.trim() || !scopes.length
                  }, busy ? t('处理中…') : t('生成 MCP 连接')),
                  h('p', { className: 'prm-hint prm-mutedspace' }, t('读取、搜索和写入都受同一份授权的范围与权限约束。')))),

              /* Right column: 1. 授权列表 & 连接信息 (Tabbed)  2. 网页连接步骤 (Client Tabs) */
              h('aside', { className: 'prm-stack' },
                h('section', { className: 'prm-card prm-card-flush' },
                  h('div', { className: 'prm-tabs', role: 'tablist', 'aria-label': t('连接与授权') },
                    h('button', {
                      type: 'button', role: 'tab', id: 'prm-tab-grants', className: 'prm-tab',
                      'aria-selected': detailTab === 'grants', 'aria-controls': 'prm-panel-grants',
                      tabIndex: detailTab === 'grants' ? 0 : -1,
                      onKeyDown: onTabKeyDown(detailTab, ['grants', 'connection'], setDetailTab),
                      onClick: () => setDetailTab('grants')
                    }, h('span', null, t('授权列表')), h('span', { className: 'prm-badge' }, String(grants.length))),
                    h('button', {
                      type: 'button', role: 'tab', id: 'prm-tab-connection', className: 'prm-tab',
                      'aria-selected': detailTab === 'connection', 'aria-controls': 'prm-panel-connection',
                      tabIndex: detailTab === 'connection' ? 0 : -1,
                      onKeyDown: onTabKeyDown(detailTab, ['grants', 'connection'], setDetailTab),
                      onClick: () => setDetailTab('connection')
                    }, h('span', null, t('连接信息')), secret ? h('span', { className: 'prm-dot', 'aria-label': t('新连接') }) : null)),
                  h('div', { className: 'prm-card-body' },
                    detailTab === 'grants' ? grantsPanel : connectionPanel)),

                h('section', { className: 'prm-card' },
                  h('div', { className: 'prm-card-head prm-card-head-tight' },
                    h('h2', null, t('网页连接步骤')),
                    h('div', { className: 'prm-seg-tabs', role: 'tablist', 'aria-label': t('连接客户端') },
                      h('button', {
                        type: 'button', role: 'tab', id: 'prm-tab-chatgpt', className: 'prm-seg-tab',
                        'aria-selected': connectionClient === 'chatgpt', 'aria-controls': 'prm-panel-chatgpt',
                        tabIndex: connectionClient === 'chatgpt' ? 0 : -1,
                        onKeyDown: onTabKeyDown(connectionClient, ['chatgpt', 'gemini'], setConnectionClient),
                        onClick: () => setConnectionClient('chatgpt')
                      }, t('ChatGPT 客户端')),
                      h('button', {
                        type: 'button', role: 'tab', id: 'prm-tab-gemini', className: 'prm-seg-tab',
                        'aria-selected': connectionClient === 'gemini', 'aria-controls': 'prm-panel-gemini',
                        tabIndex: connectionClient === 'gemini' ? 0 : -1,
                        onKeyDown: onTabKeyDown(connectionClient, ['chatgpt', 'gemini'], setConnectionClient),
                        onClick: () => setConnectionClient('gemini')
                      }, t('Gemini 网页版')))),

                  h('div', { className: 'prm-field' },
                    h('div', { className: 'prm-label-row' },
                      h('span', { className: 'prm-label-text' }, t(secret ? '连接权限' : '新建授权权限')),
                      h('span', { className: 'prm-badge prm-badge-accent' }, permissionLabel(secret ? secret.permission : permission))),
                    permissionHelp(secret ? secret.permission : permission)),

                  connectionClient === 'chatgpt'
                    ? h('div', { role: 'tabpanel', id: 'prm-panel-chatgpt', 'aria-labelledby': 'prm-tab-chatgpt' },
                        renderStepList([
                          '1. 先保存已部署、可从公网访问的 HTTPS 地址，再生成连接。',
                          '2. 打开 ChatGPT 插件页面，点击 + → 添加自定义 MCP 服务器，粘贴专属 MCP URL。',
                          '3. 认证选择 OAuth，使用动态注册（DCR）；Client ID 和 Secret 留空。',
                          '4. 创建并连接后，在 DSH 授权页粘贴项目凭证，核对项目、范围和权限后授权。'
                        ]),
                        h('p', { className: 'prm-note' + (isHttps ? '' : ' prm-note-warn') },
                          t(status?.security === 'http' ? '当前地址为 HTTP；ChatGPT 客户端需要可从公网访问的 HTTPS 地址。' : '已配置 HTTPS；请确认域名可从公网访问，且反向代理转发 MCP、OAuth 和发现端点。')),
                        h('div', { className: 'prm-hints-stack' },
                          h('p', { className: 'prm-hint' }, t('已提供 search / fetch，只在授权范围内搜索和读取全文，可用于聊天和深度研究。')),
                          h('p', { className: 'prm-hint' }, t('项目凭证仅粘贴到 DSH 授权页，不作为 ChatGPT 的 Client Secret。')),
                          h('p', { className: 'prm-hint' }, t('账号或工作区需允许自定义 MCP。连接后选择此插件；更新服务后在 ChatGPT 刷新工具。')),
                          h('p', { className: 'prm-hint' }, t('共享会向所选客户端发送已授权内容；代码和文档可能含提示注入，请仅授权需要的范围和权限。'))),
                        h('div', { className: 'prm-guide-footer' },
                          h('div', { className: 'prm-row' },
                            h('a', { className: 'prm-button prm-small', href: 'https://chatgpt.com/plugins', target: '_blank', rel: 'noreferrer' }, t('打开 ChatGPT'))),
                          h('a', { className: 'prm-guide', href: 'https://developers.openai.com/zh-Hans/api/docs/mcp#risks-and-safety', target: '_blank', rel: 'noreferrer' }, t('ChatGPT 官方接入说明'))))
                    : h('div', { role: 'tabpanel', id: 'prm-panel-gemini', 'aria-labelledby': 'prm-tab-gemini' },
                        renderStepList([
                          '1. 先保存已部署、可从公网访问的 HTTPS 地址，再生成连接。',
                          '2. 打开 Gemini → 设置 → 已关联的应用 → 自定义应用，粘贴专属 MCP URL。',
                          '3. 点击下一步，在 DSH 授权页粘贴连接信息中的访问凭证，确认项目、范围和权限后授权。'
                        ]),
                        h('p', { className: 'prm-note' + (isHttps ? '' : ' prm-note-warn') },
                          t(status?.security === 'http' ? '当前地址为 HTTP；Gemini 网页版需要可从公网访问的 HTTPS 地址。' : '已配置 HTTPS；请确认域名可从公网访问，且反向代理转发 MCP、OAuth 和发现端点。')),
                        h('div', { className: 'prm-hints-stack' },
                          h('p', { className: 'prm-hint' }, t('已支持自动注册；Gemini 高级设置中的 Client ID 和 Secret 可留空。')),
                          h('p', { className: 'prm-hint' }, t('若账号没有自定义应用入口，可查看官方开放条件或尝试开发者模式。')),
                          h('p', { className: 'prm-hint' }, t('共享会向所选客户端发送已授权内容；代码和文档可能含提示注入，请仅授权需要的范围和权限。'))),
                        h('div', { className: 'prm-guide-footer' },
                          h('div', { className: 'prm-row' },
                            h('a', { className: 'prm-button prm-small', href: 'https://gemini.google.com/app', target: '_blank', rel: 'noreferrer' }, t('打开 Gemini')),
                            h('a', { className: 'prm-button prm-small', href: 'https://gemini.google.com/devmode', target: '_blank', rel: 'noreferrer' }, t('开发者模式'))),
                          h('a', { className: 'prm-guide', href: 'https://support.google.com/gemini?p=lm_custom_connections', target: '_blank', rel: 'noreferrer' }, t('Gemini 官方接入说明')))))))));
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(ns, 'zh', zh));
        ctx.effect(() => ctx.locale.register(ns, 'en', en));
        const t = ctx.locale.bind(ns);
        const Panel = createPanel(ctx, t);
        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'project-readonly-mcp' }, Panel));
        // MCP Connector uses order 40 in the native sidebar panel list.
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: 'project-readonly-mcp', order: 41, label: () => t('项目共享') }, Icon));
      }
    };
  }
});
