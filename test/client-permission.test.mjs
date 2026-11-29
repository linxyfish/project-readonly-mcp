import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8');
const sampleGrant = (id, permission) => ({ id, name: id, permission, root: '/project', allow: ['src'], url: 'https://example.invalid/mcp/' + id, expiresAt: '2099-01-01T00:00:00Z', expired: false });

function harness({ locale = 'zh', grants = [], returnedPermission } = {}) {
  let hooks = [], cursor = 0, dirty = true, tree, Panel, definition, sidebar;
  const effects = [], dictionaries = {}, requests = [];
  const React = {
    Fragment: Symbol('fragment'),
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) {
      const i = cursor++; hooks[i] ??= { value: initial };
      return [hooks[i].value, next => { const value = typeof next === 'function' ? next(hooks[i].value) : next; if (value !== hooks[i].value) { hooks[i].value = value; dirty = true; } }];
    },
    useRef(value) { const i = cursor++; hooks[i] ??= { current: value }; return hooks[i]; },
    useSyncExternalStore() { return locale; },
    useEffect(callback, deps) {
      const i = cursor++, previous = hooks[i];
      if (!previous || deps.some((d, j) => d !== previous.deps[j])) effects.push(() => { previous?.cleanup?.(); hooks[i] = { deps, cleanup: callback() }; });
    }
  };
  vm.runInNewContext(source, {
    URL, AbortController, console,
    document: { baseURI: 'http://localhost:3080/' }, navigator: {},
    setTimeout: () => 1, clearTimeout() {},
    window: { __ModuleLoader__: { load: value => { definition = value; } } },
    fetch: async (url, options) => {
      assert.ok(url.pathname.startsWith('/api/project-readonly/'));
      const action = url.pathname.split('/').pop(), body = options.body ? JSON.parse(options.body) : undefined;
      requests.push({ action, method: options.method, body });
      let value;
      if (action === 'status') value = { security: 'https', workspaces: [{ id: 'workspace', title: 'Frontend', path: '/project' }], publicOrigin: 'https://example.invalid' };
      else if (action === 'update') value = { phase: 'idle' };
      else if (action === 'version') value = { status: 'ok', updateAvailable: false };
      else if (action === 'browse') value = { root: '/project', path: '.', entries: [{ name: 'src', path: 'src', type: 'directory' }] };
      else if (action === 'grants' && options.method === 'GET') value = { grants };
      else if (action === 'grants' && options.method === 'POST') {
        const grant = sampleGrant('created', returnedPermission ?? body.permission);
        grants = [...grants, grant];
        value = { ...grant, token: 'secret', geminiConfig: { mcpServers: {} } };
      } else if (action === 'rotate') value = { ...grants.find(g => g.id === body.id), token: 'rotated', geminiConfig: { mcpServers: {} } };
      else throw Error('Unexpected request: ' + action);
      return { ok: true, json: async () => value };
    }
  });
  assert.equal(definition.id, '@local/project-readonly-mcp');
  definition.factory(name => { assert.equal(name, 'react'); return React; }).apply({
    locale: { register: (ns, lang, values) => { assert.equal(ns, 'project-readonly'); dictionaries[lang] = values; }, bind: () => key => { assert.ok(Object.hasOwn(dictionaries[locale], key), 'Missing translation: ' + key); return dictionaries[locale][key]; }, subscribe() {}, getLocale: () => locale },
    effect: fn => fn(),
    slots: { inject: (_name, fn) => fn(), register: (slot, value) => { if (slot.name === 'main') { assert.equal(slot.key, 'project-readonly-mcp'); Panel = value; } else sidebar = slot; } }
  });
  function nodes(value = tree) { if (!value || typeof value !== 'object') return []; return [value, ...value.props.children.flat(Infinity).flatMap(child => nodes(child))]; }
  function text(value = tree) { if (value === null || value === undefined || value === false) return ''; if (typeof value !== 'object') return String(value); return value.props.children.flat(Infinity).map(text).join(''); }
  async function flush() {
    for (let i = 0; i < 20; i++) {
      if (dirty) { dirty = false; cursor = 0; tree = Panel(); while (effects.length) effects.shift()(); }
      await new Promise(resolve => setImmediate(resolve));
      if (!dirty) return;
    }
    throw Error('Render did not settle');
  }
  const byId = id => nodes().find(n => n.props.id === id);
  const button = label => nodes().find(n => n.type === 'button' && text(n) === label);
  return { flush, text, nodes, byId, button, requests, sidebar,
    guide: () => nodes().find(n => n.type === 'section' && nodes(n).some(child => child.props.id === 'prm-tab-chatgpt')),
    async change(id, value) { byId(id).props.onChange({ target: { value } }); await flush(); },
    async prepare() {
      await flush(); await this.change('prm-workspace', '/project');
      await button(dictionaries[locale]['浏览文件']).props.onClick(); await flush();
      nodes().find(n => n.type === 'input' && n.props.type === 'checkbox').props.onChange(); await flush();
    },
    async submit() { await nodes().find(n => n.type === 'form').props.onSubmit({ preventDefault() {} }); await flush(); },
    dispose() { hooks.forEach(h => h?.cleanup?.()); }
  };
}

test('defaults to read-only, sends permission, and keeps existing connection distinct from form selection', async () => {
  const ui = harness(); await ui.prepare();
  assert.equal(ui.sidebar.id, 'project-readonly-mcp'); assert.equal(ui.sidebar.label(), '项目共享');
  assert.equal(ui.byId('prm-permission').props.value, 'read');
  assert.doesNotMatch(ui.text(), /write_file\(/);
  await ui.submit();
  assert.deepEqual(ui.requests.find(r => r.action === 'grants' && r.method === 'POST').body, { root: '/project', name: 'Frontend', allow: ['.'], permission: 'read', expiresInHours: 24 });
  assert.match(ui.text(ui.byId('prm-panel-connection')), /连接权限只读访问/);
  await ui.change('prm-permission', 'read-write');
  assert.match(ui.text(ui.byId('prm-panel-connection')), /连接权限只读访问/);
  assert.doesNotMatch(ui.text(ui.guide()), /write_file\(/);
  await ui.byId('prm-tab-grants').props.onClick(); await ui.flush();
  assert.match(ui.text(ui.byId('prm-panel-grants')), /只读访问/);
  ui.dispose();
});

for (const locale of ['zh', 'en']) test(locale + ' read-write connection explains file hashes and webpage refresh for both clients', async () => {
  const ui = harness({ locale }); await ui.prepare(); await ui.change('prm-permission', 'read-write');
  await ui.submit();
  assert.equal(ui.requests.find(r => r.action === 'grants' && r.method === 'POST').body.permission, 'read-write');
  for (const node of [ui.byId('prm-panel-connection'), ui.guide()]) {
    const text = ui.text(node);
    assert.match(text, /write_file\(path, content, expected_sha256\)/);
    assert.match(text, /edit_file\(path, old_text, new_text, expected_sha256\)/);
    assert.match(text, /SHA-256/); assert.match(text, locale === 'zh' ? /空字符串/ : /empty string/);
    assert.match(text, locale === 'zh' ? /刷新 ChatGPT 或 Gemini 网页/ : /refresh the ChatGPT or Gemini web page/);
  }
  await ui.change('prm-permission', 'read');
  assert.match(ui.text(ui.guide()), /write_file\(/);
  await ui.byId('prm-tab-gemini').props.onClick(); await ui.flush();
  assert.match(ui.text(ui.guide()), /write_file\(/);
  assert.match(ui.text(ui.byId('prm-panel-gemini')), /OAuth|Client ID/);
  await ui.byId('prm-tab-grants').props.onClick(); await ui.flush();
  assert.match(ui.text(ui.byId('prm-panel-grants')), locale === 'zh' ? /读写访问/ : /Read & write/);
  ui.dispose();
});

test('uses returned permission and treats legacy grants without permission as read-only', async () => {
  const ui = harness({ grants: [sampleGrant('legacy'), sampleGrant('writer', 'read-write')], returnedPermission: 'read' });
  await ui.flush();
  const articles = ui.nodes().filter(n => n.type === 'article');
  assert.match(ui.text(articles[0]), /只读访问/); assert.match(ui.text(articles[1]), /读写访问/);
  await ui.prepare(); await ui.change('prm-permission', 'read-write'); await ui.submit();
  assert.match(ui.text(ui.byId('prm-panel-connection')), /连接权限只读访问/);
  await ui.byId('prm-tab-grants').props.onClick(); await ui.flush();
  ui.nodes().filter(n => n.type === 'article').find(n => ui.text(n).startsWith('writer')).props.children.flat(Infinity).find(n => n?.props?.className === 'prm-grant-actions').props.children.find(n => ui.text(n) === '重新生成连接').props.onClick();
  await ui.flush(); await ui.button('确认重新生成').props.onClick(); await ui.flush();
  assert.match(ui.text(ui.byId('prm-panel-connection')), /连接权限读写访问/);
  assert.deepEqual(ui.requests.find(r => r.action === 'rotate').body, { id: 'writer' });
  ui.dispose();
});
