window.__ModuleLoader__.load({
  id: '@local/project-readonly-mcp',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useSyncExternalStore } = React;
    const ns = 'project-readonly';
    const en = {
      '项目只读共享': 'Read-only project sharing', '选择文件或目录，生成 Gemini 可以连接的 MCP。': 'Choose files or directories and create an MCP connection for Gemini.',
      '只读访问': 'Read-only', '刷新': 'Refresh', '正在加载…': 'Loading…', '新建授权': 'Create authorization', '授权名称': 'Name',
      '例如：前端代码 · Gemini': 'For example: frontend code · Gemini', '项目目录': 'Project directory', '从工作区选择': 'Choose a workspace',
      'DSH 服务器上的绝对路径': 'Absolute path on the DSH server', '浏览文件': 'Browse files', '允许访问的范围': 'Allowed files and directories',
      '选择整个项目': 'Select the entire project', '返回上一级': 'Parent directory', '根目录': 'Project root', '打开目录': 'Open directory',
      '先浏览项目，再勾选允许读取的文件或目录。': 'Browse the project, then select the files or directories this connection may read.',
      '该目录没有可授权的文件。': 'No shareable files in this directory.', '已隐藏敏感文件、依赖目录和链接。': 'Sensitive files, dependency folders and links are hidden.',
      '加载更多': 'Load more', '已选择': 'Selected', '移除': 'Remove', '有效期': 'Expires after', '24 小时': '24 hours', '7 天': '7 days', '30 天': '30 days', '1 年': '1 year',
      '生成 MCP 连接': 'Generate MCP connection', '处理中…': 'Working…', '访问地址': 'Access address',
      '客户端能访问的 DSH 地址': 'DSH address reachable by the client', '保存地址': 'Save address',
      'HTTP 地址仅适合可信本机或局域网；跨互联网连接请设置已部署的 HTTPS 地址。': 'Use HTTP only on a trusted local network. For internet access, configure an HTTPS address you have deployed.',
      '地址只决定连接入口，不会自动配置域名、证书或网络转发。': 'This setting does not configure DNS, certificates or network forwarding.',
      '连接已生成': 'Connection created', '凭证仅在本次显示，请保存到客户端。离开页面后需重新生成。': 'Save this credential in your client now. After leaving this page, generate a new connection to obtain a credential.',
      '专属 MCP URL': 'Dedicated MCP URL', '复制 URL': 'Copy URL', '访问凭证': 'Credential', '复制凭证': 'Copy credential', '显示凭证': 'Show credential', '隐藏凭证': 'Hide credential',
      'Gemini CLI 配置': 'Gemini CLI configuration', '合并到 Gemini CLI 的用户配置中，然后用 /mcp 检查连接。': 'Merge this into your Gemini CLI user settings, then run /mcp to check the connection.',
      '复制配置': 'Copy configuration', '下载配置': 'Download configuration', '隐藏连接信息': 'Dismiss connection details', '官方接入说明': 'Official connection guide',
      '授权列表': 'Authorizations', '还没有授权。选择项目与范围后生成第一个连接。': 'No authorizations yet. Choose a project and scope to create a connection.',
      '生效中': 'Active', '已过期': 'Expired', '到期': 'Expires', '重新生成连接': 'Regenerate connection', '撤销': 'Revoke', '取消': 'Cancel', '确认撤销': 'Confirm revoke', '确认重新生成': 'Confirm regenerate',
      '撤销后，这份连接立即失效。': 'Revoking immediately invalidates this connection.', '旧 URL 和凭证会立即失效，有效期保持不变。': 'The old URL and credential will stop working immediately. Expiration stays unchanged.',
      '已复制。': 'Copied.', '自动复制不可用，请选中内容手动复制。': 'Automatic copying is unavailable. Select the text and copy it manually.',
      '连接已撤销。': 'Connection revoked.', '访问地址已保存。': 'Access address saved.', '操作失败，请重试。': 'Operation failed. Try again.',
      '读取文件、目录和搜索结果都受同一份授权约束。': 'File reads, directory browsing and search results share the same authorization boundary.',
      '仅支持提供远程 MCP 配置的 Gemini 客户端；此处配置格式适用于 Gemini CLI。': 'Use a Gemini client that supports remote MCP. This configuration is for Gemini CLI.',
      '关闭': 'Close', '项目': 'Project', '文件夹': 'Directory', '文件': 'File', '请至少选择一个文件或目录。': 'Select at least one file or directory.',
      '连接配置包含实际凭证，仅发送给你信任的客户端。': 'The connection configuration contains the real credential. Share it only with a trusted client.',
      '完整凭证在复制或下载的配置中提供': 'The actual credential is included when copying or downloading configuration',
      '此列表只展示授权元数据，不保存可找回的明文凭证。': 'This list contains authorization metadata. Plaintext credentials cannot be recovered.',
      '创建连接后将在这里显示 URL、凭证和 Gemini 配置。': 'After creating a connection, its URL, credential and Gemini configuration appear here.',
      '连接信息': 'Connection details', '请输入项目名称和目录。': 'Enter a name and a project directory.', '浏览失败，请检查项目路径。': 'Could not browse. Check the project directory.'
    };
    Object.assign(en, {
  "Gemini 网页版": "Gemini web app",
  "网页连接步骤": "Connect the web app",
  "1. 先保存已部署、可从公网访问的 HTTPS 地址，再生成连接。": "1. Save a deployed, publicly reachable HTTPS address, then create a connection.",
  "2. 打开 Gemini → 设置 → 已关联的应用 → 自定义应用，粘贴专属 MCP URL。": "2. Open Gemini → Settings → Connected Apps → Custom apps, then paste the dedicated MCP URL.",
  "3. 点击下一步，在 DSH 授权页粘贴下方访问凭证，确认项目和范围后授权。": "3. Continue, paste the credential below into the DSH consent page, review the project and scope, and approve.",
  "已支持自动注册；Gemini 高级设置中的 Client ID 和 Secret 可留空。": "Dynamic registration is supported. Leave Client ID and Secret empty in Gemini advanced settings.",
  "打开 Gemini": "Open Gemini",
  "开发者模式": "Developer Mode",
  "当前地址为 HTTP；Gemini 网页版需要可从公网访问的 HTTPS 地址。": "The current address uses HTTP. Gemini web requires a publicly reachable HTTPS address.",
  "已配置 HTTPS；请确认域名可从公网访问，且反向代理转发 MCP、OAuth 和发现端点。": "HTTPS is configured. Verify public reachability and proxy forwarding for MCP, OAuth and discovery endpoints.",
  "若账号没有自定义应用入口，可查看官方开放条件或尝试开发者模式。": "If Custom apps is unavailable, check official account eligibility or try Developer Mode.",
  "也可连接 Gemini CLI": "Also connect Gemini CLI",
  "网页使用上方 OAuth 授权；CLI 可展开并复制配置。": "The web app uses OAuth above. Expand the CLI section to copy its configuration.",
  "生成后可复制 URL，并在网页授权时使用一次性显示的项目凭证。": "After creating a connection, copy its URL and use the displayed project credential on the consent page."
});
    Object.assign(en, {
  "选择文件或目录，生成 ChatGPT、Gemini 可以连接的 MCP。": "Choose files or directories and create an MCP connection for ChatGPT or Gemini.",
  "例如：前端代码 · 只读": "For example: frontend code · read-only",
  "连接客户端": "Connect a client",
  "ChatGPT 客户端": "ChatGPT client",
  "2. 打开 ChatGPT 插件页面，点击 + → 添加自定义 MCP 服务器，粘贴专属 MCP URL。": "2. Open ChatGPT Plugins, select + → Add custom MCP server, and paste the dedicated MCP URL.",
  "3. 认证选择 OAuth，使用动态注册（DCR）；Client ID 和 Secret 留空。": "3. Choose OAuth with dynamic registration (DCR). Leave Client ID and Secret empty.",
  "4. 创建并连接后，在 DSH 授权页粘贴项目凭证，核对项目和范围后授权。": "4. Create and connect, then paste the project credential on the DSH consent page. Review the project and scope before approving.",
  "已提供 search / fetch，只在授权范围内搜索和读取全文，可用于聊天和深度研究。": "Search and fetch are available for chat and deep research, limited to the authorized files.",
  "打开 ChatGPT": "Open ChatGPT",
  "当前地址为 HTTP；ChatGPT 客户端需要可从公网访问的 HTTPS 地址。": "The current address uses HTTP. ChatGPT requires a publicly reachable HTTPS address.",
  "账号或工作区需允许自定义 MCP。连接后选择此插件；更新服务后在 ChatGPT 刷新工具。": "Your account or workspace must allow custom MCP servers. Select this plugin after connecting; refresh its tools in ChatGPT after server updates.",
  "项目凭证仅粘贴到 DSH 授权页，不作为 ChatGPT 的 Client Secret。": "Paste the project credential only into the DSH consent page, not into ChatGPT’s Client Secret field.",
  "只读共享仍会向所选客户端发送已授权内容；代码和文档可能含提示注入，请仅授权需要的范围。": "Read-only sharing sends authorized content to the selected client. Code and documents may contain prompt injections; share only what is needed.",
  "ChatGPT 官方接入说明": "Official ChatGPT connection guide",
  "Gemini 官方接入说明": "Official Gemini connection guide"
});
    const zh = Object.fromEntries(Object.keys(en).map(key => [key, key]));
    const css =       '.prm-page{--prm-gap:24px;box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:1.6;padding:24px clamp(16px,3vw,40px);container-type:inline-size}' +
      '.prm-page *{box-sizing:border-box}.prm-wrap{max-width:1180px;margin:auto}.prm-header{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:24px}.prm-page h1{font-size:26px;line-height:1.3;letter-spacing:-.02em;margin:0 0 8px;font-weight:650}.prm-page h2{font-size:18px;line-height:1.4;margin:0 0 20px;font-weight:600}.prm-page p{margin:0}.prm-sub,.prm-hint{color:var(--dsw-alias-label-secondary)}.prm-hint{font-size:12px;line-height:1.65}.prm-sub{max-width:60ch}.prm-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:var(--prm-gap);align-items:start}.prm-card{border:1px solid var(--dsw-alias-border-l3);border-radius:12px;padding:24px;min-width:0}.prm-stack{display:grid;gap:24px;min-width:0}.prm-field{display:grid;gap:8px;margin-bottom:20px;min-width:0}.prm-label{font-weight:500}.prm-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-width:0}.prm-input,.prm-select,.prm-code{font:inherit;line-height:1.5;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:10px 12px;width:100%;min-width:0;min-height:44px}.prm-input:focus,.prm-select:focus,.prm-code:focus{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.prm-input[readonly]{background:var(--dsw-alias-bg-base)}.prm-grow{flex:1;min-width:160px}.prm-button{font:inherit;font-weight:500;line-height:1.4;min-height:44px;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:10px 14px;cursor:pointer;flex-shrink:0}.prm-button:hover{background:var(--dsw-alias-interactive-bg-hover)}.prm-button:focus-visible,.prm-link:focus-visible,.prm-check:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.prm-button:disabled{opacity:.5;cursor:not-allowed}.prm-primary{background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-inverted);border-color:var(--dsw-alias-state-business-primary)}.prm-primary:hover{background:var(--dsw-alias-state-business-primary);filter:brightness(.95)}.prm-primary-wide{width:100%}.prm-badge{display:inline-flex;align-items:center;border-radius:6px;padding:4px 8px;font-size:12px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);white-space:nowrap}.prm-alert{padding:12px 16px;margin-bottom:20px;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;background:var(--dsw-alias-interactive-bg-hover);overflow-wrap:anywhere}.prm-error{color:var(--dsw-alias-state-error-primary)}.prm-browser{border:1px solid var(--dsw-alias-border-l3);border-radius:8px;margin:12px 0;overflow:hidden}.prm-browser-head{padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l3);display:flex;gap:8px;align-items:center;flex-wrap:wrap}.prm-browser-head code{overflow-wrap:anywhere;min-width:0;flex:1}.prm-browser-list{max-height:300px;overflow:auto}.prm-entry{display:flex;align-items:center;gap:10px;min-height:48px;padding:4px 12px;border-bottom:1px solid var(--dsw-alias-border-l3)}.prm-entry:last-child{border-bottom:none}.prm-check{width:18px;height:18px;accent-color:var(--dsw-alias-state-business-primary);margin:0;flex:none}.prm-checklabel{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;min-width:0}.prm-checkhit{width:32px;min-height:44px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}.prm-link{background:none;border:none;font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:44px;padding:8px 0;overflow-wrap:anywhere;min-width:0;flex:1}.prm-file{overflow-wrap:anywhere;min-width:0;flex:1}.prm-page code,.prm-code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}.prm-code{display:block;resize:vertical;min-height:180px;font-size:12px;white-space:pre;overflow:auto}.prm-path{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere;font-size:12px;color:var(--dsw-alias-label-secondary)}.prm-scopes{display:grid;gap:6px;margin:8px 0}.prm-scope{display:flex;align-items:center;gap:8px;justify-content:space-between;border-radius:6px;background:var(--dsw-alias-interactive-bg-hover);padding:4px 10px;min-width:0}.prm-scope code{overflow-wrap:anywhere}.prm-small{font-size:12px;padding:6px 10px}.prm-note{border-left:2px solid var(--dsw-alias-state-business-primary);padding-left:12px;margin:16px 0;color:var(--dsw-alias-label-secondary);font-size:12px}.prm-list{margin-top:32px}.prm-listhead{display:flex;align-items:center;gap:12px;justify-content:space-between;margin-bottom:16px}.prm-listhead h2{margin:0}.prm-grant{padding:20px 0;border-top:1px solid var(--dsw-alias-border-l3);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px}.prm-grant h3{font-size:14px;margin:0;font-weight:600}.prm-grant p{margin-top:4px}.prm-grant-actions{display:flex;align-items:start;gap:8px;flex-wrap:wrap}.prm-confirm{grid-column:1/-1;padding:12px 16px;background:var(--dsw-alias-interactive-bg-hover);border-radius:8px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}.prm-empty{padding:24px 0;color:var(--dsw-alias-label-secondary)}.prm-secret h2{margin-bottom:8px}.prm-mutedspace{margin-top:12px!important}.prm-icon{width:20px;height:20px;flex:none}.prm-guide{display:inline-flex;align-items:center;min-height:44px;color:var(--dsw-alias-state-business-primary);text-underline-offset:3px}.prm-ghost{border:none;background:transparent}.prm-keyrow{display:flex;gap:8px;align-items:center}.prm-keyrow .prm-input{flex:1}.prm-date{font-size:12px;color:var(--dsw-alias-label-secondary)}@container(max-width:820px){.prm-grid{grid-template-columns:minmax(0,1fr)}.prm-card{padding:20px}.prm-grant{grid-template-columns:minmax(0,1fr)}.prm-grant-actions{justify-content:flex-start}.prm-header{flex-wrap:wrap}}@media(max-width:480px){.prm-page{padding:20px 16px}.prm-card{padding:16px}.prm-page h1{font-size:24px}.prm-grow{min-width:120px}}';
    function Icon({ size = 20 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M3 7h7l2-3h9v14H3z' }), h('path', { d: 'M12 12l3-1 3 1v3c0 2-3 4-3 4s-3-2-3-4z' }));
    }
    function createPanel(ctx, t) {
      return function Panel() {
        useSyncExternalStore(fn => ctx.locale.subscribe(fn), () => ctx.locale.getLocale(), () => 'zh');
        const [status, setStatus] = useState(null), [grants, setGrants] = useState([]), [busy, setBusy] = useState(false), [initial, setInitial] = useState(true);
        const [error, setError] = useState(''), [notice, setNotice] = useState(''), [root, setRoot] = useState(''), [name, setName] = useState(''), [scopes, setScopes] = useState([]);
        const [listing, setListing] = useState(null), [hours, setHours] = useState('24'), [origin, setOrigin] = useState(''), [secret, setSecret] = useState(null), [reveal, setReveal] = useState(false), [confirm, setConfirm] = useState(null);
        const [connectionClient, setConnectionClient] = useState('chatgpt');
        const sequence = useRef(0), nameRef = useRef(null), copyRef = useRef(null);
        async function request(action, method = 'GET', body, signal) {
          const response = await fetch(new URL('api/project-readonly/' + action, document.baseURI), { method, credentials: 'same-origin', signal,
            headers: body === undefined ? {} : { 'Content-Type': 'application/json', 'X-DSH-Project-Readonly': '1' }, body: body === undefined ? undefined : JSON.stringify(body) });
          let result; try { result = await response.json(); } catch { throw new Error(t('操作失败，请重试。')); }
          if (!response.ok) throw new Error(result.error || t('操作失败，请重试。'));
          return result;
        }
        async function reload(signal) {
          const [next, rows] = await Promise.all([request('status', 'GET', undefined, signal), request('grants', 'GET', undefined, signal)]);
          setStatus(next); setOrigin(next.publicOrigin || next.effectiveOrigin); setGrants(rows.grants);
        }
        useEffect(() => {
          const controller = new AbortController();
          reload(controller.signal).catch(e => { if (!controller.signal.aborted) setError(e.message); }).finally(() => { if (!controller.signal.aborted) setInitial(false); });
          return () => { controller.abort(); sequence.current++; };
        }, []);
        async function run(operation) {
          if (busy) return; setBusy(true); setError(''); setNotice('');
          try { await operation(); } catch (e) { setError(e.message || t('操作失败，请重试。')); } finally { setBusy(false); }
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
        function button(label, onClick, extra = {}) { return h('button', { type: 'button', className: 'prm-button', disabled: busy || initial, onClick, ...extra }, label); }
        function field(label, control, hint) { return h('div', { className: 'prm-field' }, h('label', { className: 'prm-label' }, label, control), hint ? h('p', { className: 'prm-hint' }, hint) : null); }
        function download() {
          const blob = new Blob([JSON.stringify(secret.geminiConfig, null, 2) + '\n'], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'gemini-mcp-settings.json'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
        async function create(event) {
          event.preventDefault();
          if (!name.trim() || !root.trim()) return setError(t('请输入项目名称和目录。'));
          if (!scopes.length) return setError(t('请至少选择一个文件或目录。'));
          await run(async () => { const result = await request('grants', 'POST', { root, name, allow: scopes, expiresInHours: Number(hours) }); setSecret(result); setReveal(false); await reload(); });
        }
        async function act(kind, grant) {
          await run(async () => {
            const result = await request(kind, 'POST', { id: grant.id });
            if (kind === 'rotate') { setSecret(result); setReveal(false); } else { if (secret?.id === grant.id) setSecret(null); setNotice(t('连接已撤销。')); }
            setConfirm(null); await reload();
          });
        }
        const secretConfig = secret ? JSON.stringify(reveal ? secret.geminiConfig : { mcpServers: { 'dsh-project': { httpUrl: secret.url, headers: { Authorization: 'Bearer ••••••••' } } } }, null, 2) : '';
        const browser = listing ? h('div', { className: 'prm-browser' },
          h('div', { className: 'prm-browser-head' }, button(t('根目录'), () => run(() => browse('.')), { className: 'prm-button prm-small' }),
            listing.path !== '.' ? button(t('返回上一级'), () => run(() => browse(listing.path.includes('/') ? listing.path.slice(0, listing.path.lastIndexOf('/')) : '.')), { className: 'prm-button prm-small' }) : null, h('code', null, listing.path)),
          h('div', { className: 'prm-browser-list' }, listing.entries.length ? listing.entries.map(entry => {
            const inherited = covered(entry.path) && !scopes.includes(entry.path);
            return h('div', { className: 'prm-entry', key: entry.path }, h('label', { className: 'prm-checkhit' }, h('input', { className: 'prm-check', type: 'checkbox', checked: covered(entry.path), disabled: busy || inherited, 'aria-label': t('允许访问的范围') + ': ' + entry.path, onChange: () => toggleScope(entry.path) })),
              entry.type === 'directory' ? h(Icon) : h('span', { className: 'prm-badge' }, t('文件')),
              entry.type === 'directory' ? h('button', { type: 'button', className: 'prm-link', title: t('打开目录'), disabled: busy, onClick: () => run(() => browse(entry.path)) }, entry.name + '/') : h('span', { className: 'prm-file' }, entry.name));
          }) : h('p', { className: 'prm-empty', style: { padding: 16 } }, t('该目录没有可授权的文件。'))),
          listing.next_offset != null ? h('div', { style: { padding: 8 } }, button(t('加载更多'), () => run(() => browse(listing.path, true)))) : null) : null;
        return h('main', { className: 'prm-page', 'data-plugin': 'project-readonly-mcp' }, h('style', null, css), h('textarea', { ref: copyRef, readOnly: true, tabIndex: -1, 'aria-hidden': true, style: { position: 'fixed', left: -9999, top: 0, width: 1, height: 1, opacity: 0 } }), h('div', { className: 'prm-wrap' },
          h('header', { className: 'prm-header' }, h('div', null, h('h1', null, t('项目只读共享')), h('p', { className: 'prm-sub' }, t('选择文件或目录，生成 ChatGPT、Gemini 可以连接的 MCP。'))),
            h('div', { className: 'prm-row' }, h('span', { className: 'prm-badge' }, t('只读访问')), button(t('刷新'), () => run(() => reload()), { disabled: busy }))),
          error ? h('div', { className: 'prm-alert prm-error', role: 'alert' }, error) : null,
          notice ? h('div', { className: 'prm-alert', role: 'status' }, notice) : null,
          initial ? h('p', { role: 'status' }, t('正在加载…')) : h('div', { className: 'prm-grid' },
            h('form', { className: 'prm-card', onSubmit: create }, h('h2', null, t('新建授权')),
              field(t('授权名称'), h('input', { ref: nameRef, className: 'prm-input', required: true, maxLength: 120, placeholder: t('例如：前端代码 · 只读'), value: name, disabled: busy, onChange: e => setName(e.target.value) })),
              h('div', { className: 'prm-field' }, h('label', { className: 'prm-label', htmlFor: 'prm-workspace' }, t('项目目录')),
                h('select', { id: 'prm-workspace', className: 'prm-select', value: '', disabled: busy, onChange: e => { const selected = status?.workspaces.find(w => w.path === e.target.value); if (selected) { changeRoot(selected.path); if (!name) setName(selected.title + ' · ' + t('只读访问')); } } }, h('option', { value: '' }, t('从工作区选择')), (status?.workspaces ?? []).map(w => h('option', { key: w.id, value: w.path }, w.title))),
                h('div', { className: 'prm-row' }, h('input', { className: 'prm-input prm-grow', 'aria-label': t('项目目录'), value: root, required: true, placeholder: t('DSH 服务器上的绝对路径'), disabled: busy, onChange: e => changeRoot(e.target.value) }), button(t('浏览文件'), () => run(() => browse('.')), { disabled: busy || !root.trim() }))),
              h('div', { className: 'prm-field' }, h('span', { className: 'prm-label' }, t('允许访问的范围')),
                listing ? h('label', { className: 'prm-checklabel' }, h('input', { className: 'prm-check', type: 'checkbox', checked: scopes.includes('.'), disabled: busy, onChange: () => toggleScope('.') }), t('选择整个项目')) : h('p', { className: 'prm-hint' }, t('先浏览项目，再勾选允许读取的文件或目录。')),
                browser, listing ? h('p', { className: 'prm-hint' }, t('已隐藏敏感文件、依赖目录和链接。')) : null,
                scopes.length ? h('div', { className: 'prm-scopes' }, h('span', { className: 'prm-hint' }, t('已选择') + ' ' + scopes.length), scopes.map(p => h('div', { className: 'prm-scope', key: p }, h('code', null, p), button(t('移除'), () => toggleScope(p), { className: 'prm-button prm-small prm-ghost' })))) : null),
              field(t('有效期'), h('select', { className: 'prm-select', value: hours, disabled: busy, onChange: e => setHours(e.target.value) }, [['24','24 小时'],['168','7 天'],['720','30 天'],['8760','1 年']].map(([value, label]) => h('option', { value, key: value }, t(label))))),
              h('button', { className: 'prm-button prm-primary prm-primary-wide', type: 'submit', disabled: busy || !status || !root || !name.trim() || !scopes.length }, busy ? t('处理中…') : t('生成 MCP 连接')),
              h('p', { className: 'prm-hint prm-mutedspace' }, t('读取文件、目录和搜索结果都受同一份授权约束。'))),
            h('aside', { className: 'prm-stack' },
              h('section', { className: 'prm-card' }, h('h2', null, t('访问地址')), field(t('客户端能访问的 DSH 地址'), h('input', { className: 'prm-input', value: origin, placeholder: 'https://mcp.example.com', disabled: busy, onChange: e => setOrigin(e.target.value) })),
                button(t('保存地址'), () => run(async () => { const next = await request('settings', 'PUT', { publicOrigin: origin }); setStatus(next); setOrigin(next.publicOrigin || next.effectiveOrigin); setGrants((await request('grants')).grants); setSecret(null); setNotice(t('访问地址已保存。')); })),
                h('p', { className: 'prm-note' }, status?.security === 'http' ? t('HTTP 地址仅适合可信本机或局域网；跨互联网连接请设置已部署的 HTTPS 地址。') : t('地址只决定连接入口，不会自动配置域名、证书或网络转发。'))),
              h('section', { className: 'prm-card' }, h('h2', null, t('网页连接步骤')),
                field(t('连接客户端'), h('select', { className: 'prm-select', value: connectionClient, onChange: e => setConnectionClient(e.target.value) }, h('option', { value: 'chatgpt' }, t('ChatGPT 客户端')), h('option', { value: 'gemini' }, t('Gemini 网页版')))),
                connectionClient === 'chatgpt' ? h(React.Fragment, null,
                  h('ol', { className: 'prm-steps', style: { margin: '0 0 16px', padding: 0, listStyle: 'none', display: 'grid', gap: 12 } },
                    ['1. 先保存已部署、可从公网访问的 HTTPS 地址，再生成连接。', '2. 打开 ChatGPT 插件页面，点击 + → 添加自定义 MCP 服务器，粘贴专属 MCP URL。', '3. 认证选择 OAuth，使用动态注册（DCR）；Client ID 和 Secret 留空。', '4. 创建并连接后，在 DSH 授权页粘贴项目凭证，核对项目和范围后授权。'].map(text => h('li', { key: text }, t(text)))),
                  h('p', { className: 'prm-hint' }, t('已提供 search / fetch，只在授权范围内搜索和读取全文，可用于聊天和深度研究。')),
                  h('p', { className: 'prm-note' }, t(status?.security === 'http' ? '当前地址为 HTTP；ChatGPT 客户端需要可从公网访问的 HTTPS 地址。' : '已配置 HTTPS；请确认域名可从公网访问，且反向代理转发 MCP、OAuth 和发现端点。')),
                  h('div', { className: 'prm-row', style: { marginTop: 16 } }, h('a', { className: 'prm-button', href: 'https://chatgpt.com/plugins', target: '_blank', rel: 'noreferrer' }, t('打开 ChatGPT'))),
                  h('p', { className: 'prm-hint prm-mutedspace' }, t('账号或工作区需允许自定义 MCP。连接后选择此插件；更新服务后在 ChatGPT 刷新工具。'))) : h(React.Fragment, null,
                h('ol', { className: 'prm-steps', style: { margin: '0 0 16px', padding: 0, listStyle: 'none', display: 'grid', gap: 12 } },
                  ['1. 先保存已部署、可从公网访问的 HTTPS 地址，再生成连接。', '2. 打开 Gemini → 设置 → 已关联的应用 → 自定义应用，粘贴专属 MCP URL。', '3. 点击下一步，在 DSH 授权页粘贴下方访问凭证，确认项目和范围后授权。'].map(text => h('li', { key: text }, t(text)))),
                h('p', { className: 'prm-hint' }, t('已支持自动注册；Gemini 高级设置中的 Client ID 和 Secret 可留空。')),
                h('p', { className: 'prm-note' }, t(status?.security === 'http' ? '当前地址为 HTTP；Gemini 网页版需要可从公网访问的 HTTPS 地址。' : '已配置 HTTPS；请确认域名可从公网访问，且反向代理转发 MCP、OAuth 和发现端点。')),
                h('div', { className: 'prm-row', style: { marginTop: 16 } }, h('a', { className: 'prm-button', href: 'https://gemini.google.com/app', target: '_blank', rel: 'noreferrer' }, t('打开 Gemini')), h('a', { className: 'prm-button', href: 'https://gemini.google.com/devmode', target: '_blank', rel: 'noreferrer' }, t('开发者模式'))),
                h('p', { className: 'prm-hint prm-mutedspace' }, t('若账号没有自定义应用入口，可查看官方开放条件或尝试开发者模式。'))),
                h('p', { className: 'prm-hint prm-mutedspace' }, t('项目凭证仅粘贴到 DSH 授权页，不作为 ChatGPT 的 Client Secret。')),
                h('p', { className: 'prm-hint prm-mutedspace' }, t('只读共享仍会向所选客户端发送已授权内容；代码和文档可能含提示注入，请仅授权需要的范围。')),
                h('a', { className: 'prm-guide prm-hint', href: connectionClient === 'chatgpt' ? 'https://developers.openai.com/zh-Hans/api/docs/mcp#risks-and-safety' : 'https://support.google.com/gemini?p=lm_custom_connections', target: '_blank', rel: 'noreferrer' }, t(connectionClient === 'chatgpt' ? 'ChatGPT 官方接入说明' : 'Gemini 官方接入说明'))),
              h('section', { className: 'prm-card prm-secret', 'aria-live': 'polite' }, h('h2', null, t(secret ? '连接已生成' : '连接信息')),
                secret ? h(React.Fragment, null,
                  h('p', { className: 'prm-hint', style: { marginBottom: 20 } }, t('凭证仅在本次显示，请保存到客户端。离开页面后需重新生成。')),
                  field(t('专属 MCP URL'), h('input', { className: 'prm-input', value: secret.url, readOnly: true, onFocus: e => e.target.select() })), button(t('复制 URL'), () => copy(secret.url)),
                  h('div', { style: { marginTop: 20 } }, field(t('访问凭证'), h('input', { className: 'prm-input', type: reveal ? 'text' : 'password', autoComplete: 'off', spellCheck: false, value: secret.token, readOnly: true, onFocus: e => e.target.select() }))),
                  h('div', { className: 'prm-row' }, button(t('复制凭证'), () => copy(secret.token, true)), button(t(reveal ? '隐藏凭证' : '显示凭证'), () => setReveal(!reveal))),
                  h('details', { style: { marginTop: 24 } }, h('summary', { style: { cursor: 'pointer', minHeight: 44, padding: '10px 0', fontWeight: 600 } }, t('也可连接 Gemini CLI')),
                  h('p', { className: 'prm-hint', style: { marginBottom: 12 } }, t('合并到 Gemini CLI 的用户配置中，然后用 /mcp 检查连接。')),
                  h('textarea', { className: 'prm-code', readOnly: true, value: secretConfig, 'aria-label': t('Gemini CLI 配置'), rows: 10, onFocus: e => e.target.select() }),
                  h('div', { className: 'prm-row', style: { marginTop: 12 } }, button(t('复制配置'), () => copy(JSON.stringify(secret.geminiConfig, null, 2), true)), button(t('下载配置'), download)),
                  h('p', { className: 'prm-hint prm-mutedspace' }, t('连接配置包含实际凭证，仅发送给你信任的客户端。'))),
                  button(t('隐藏连接信息'), () => { setSecret(null); setReveal(false); }, { className: 'prm-button prm-ghost', style: { marginTop: 8 } })) : h('p', { className: 'prm-sub' }, t('生成后可复制 URL，并在网页授权时使用一次性显示的项目凭证。')),
                h('p', { className: 'prm-hint prm-mutedspace' }, t('网页使用上方 OAuth 授权；CLI 可展开并复制配置。')),
                h('a', { className: 'prm-guide prm-hint', href: connectionClient === 'chatgpt' ? 'https://developers.openai.com/zh-Hans/api/docs/mcp' : 'https://support.google.com/gemini?p=lm_custom_connections', target: '_blank', rel: 'noreferrer' }, t(connectionClient === 'chatgpt' ? 'ChatGPT 官方接入说明' : 'Gemini 官方接入说明'))))),
          h('section', { className: 'prm-list' }, h('div', { className: 'prm-listhead' }, h('h2', null, t('授权列表')), h('span', { className: 'prm-badge' }, String(grants.length))),
            !grants.length ? h('p', { className: 'prm-empty' }, t('还没有授权。选择项目与范围后生成第一个连接。')) : grants.map(grant => h('article', { className: 'prm-grant', key: grant.id },
              h('div', null, h('div', { className: 'prm-row' }, h('h3', null, grant.name), h('span', { className: 'prm-badge' }, t(grant.expired ? '已过期' : '生效中'))), h('p', { className: 'prm-path' }, grant.root), h('p', { className: 'prm-path' }, grant.allow.join(' · ')), h('p', { className: 'prm-path' }, grant.url), h('p', { className: 'prm-date' }, t('到期') + ' ' + new Date(grant.expiresAt).toLocaleString())),
              h('div', { className: 'prm-grant-actions' }, button(t('复制 URL'), () => copy(grant.url)), button(t('重新生成连接'), () => setConfirm({ kind: 'rotate', id: grant.id }), { disabled: busy || grant.expired }), button(t('撤销'), () => setConfirm({ kind: 'revoke', id: grant.id }))),
              confirm?.id === grant.id ? h('div', { className: 'prm-confirm' }, h('p', { className: 'prm-hint' }, t(confirm.kind === 'revoke' ? '撤销后，这份连接立即失效。' : '旧 URL 和凭证会立即失效，有效期保持不变。')), button(t(confirm.kind === 'revoke' ? '确认撤销' : '确认重新生成'), () => act(confirm.kind, grant), { className: 'prm-button prm-primary' }), button(t('取消'), () => setConfirm(null))) : null)),
            h('p', { className: 'prm-hint' }, t('此列表只展示授权元数据，不保存可找回的明文凭证。')))));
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
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: 'project-readonly-mcp', order: 41, label: () => t('项目只读共享') }, Icon));
      }
    };
  }
});
