import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const source = await readFile(new URL('../client.js', import.meta.url), 'utf8');
const active = phase => ({ phase, startedAt: 'update-1', targetCommit: 'b'.repeat(40) });
function harness({ progress = { phase: 'idle' }, storage = new Map(), failFirst = false, losePost = false } = {}) {
  let hooks = [], cursor = 0, dirty = true, tree, Panel, definition, reads = 0, posts = 0, reloads = 0, serial = 0;
  const timers = new Map(), pendingEffects = [];
  const React = {
    Fragment: Symbol('fragment'),
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(initial) { const i = cursor++; hooks[i] ??= { value: initial }; return [hooks[i].value, next => { const value = typeof next === 'function' ? next(hooks[i].value) : next; if (value !== hooks[i].value) { hooks[i].value = value; dirty = true; } }]; },
    useRef(value) { const i = cursor++; hooks[i] ??= { current: value }; return hooks[i]; },
    useSyncExternalStore() { return 'zh'; },
    useEffect(callback, deps) { const i = cursor++, previous = hooks[i]; if (!previous || deps.some((d, j) => d !== previous.deps[j])) { pendingEffects.push(() => { previous?.cleanup?.(); hooks[i] = { deps, cleanup: callback() }; }); } }
  };
  const context = { URL, AbortController, console,
    document: { baseURI: 'http://localhost:3080/' }, navigator: {},
    sessionStorage: { setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k) ?? null, removeItem: k => storage.delete(k) },
    setTimeout: fn => { timers.set(++serial, fn); return serial; }, clearTimeout: id => timers.delete(id),
    window: { __ModuleLoader__: { load: value => { definition = value; } }, location: { reload: () => { reloads++; } } },
    fetch: async (url, options) => {
      const action = url.pathname.split('/').pop(); let value;
      if (action === 'update') {
        if (options.method === 'POST') { posts++; progress = active('downloading'); if (losePost) throw Error('lost response'); value = progress; }
        else { reads++; if (failFirst && reads === 1) throw Error('route temporarily unavailable'); value = progress; }
      } else if (action === 'version') value = { currentVersion: 'a'.repeat(12), latestVersion: 'b'.repeat(12), status: 'ok', updateAvailable: true };
      else if (action === 'status') value = { version: 'a'.repeat(12), updateSupported: true, security: 'https', workspaces: [], publicOrigin: 'https://example.invalid', effectiveOrigin: 'https://example.invalid' };
      else if (action === 'grants') value = { grants: [] };
      else throw Error('unexpected request ' + action);
      return { ok: true, json: async () => value };
    }
  };
  vm.runInNewContext(source, context);
  definition.factory(() => React).apply({ locale: { register() {}, bind: () => key => key, subscribe() {}, getLocale: () => 'zh' }, effect: fn => fn(), slots: { inject: (_name, fn) => fn(), register: (slot, value) => { if (slot.name === 'main') Panel = value; } } });
  function nodes(value = tree) { if (!value || typeof value !== 'object') return []; return [value, ...value.props.children.flat(Infinity).flatMap(child => nodes(child))]; }
  function text(value) { if (value === null || value === undefined || value === false) return ''; if (typeof value !== 'object') return String(value); return value.props.children.flat(Infinity).map(text).join(''); }
  async function flush() { for (let i = 0; i < 20; i++) { if (dirty) { dirty = false; cursor = 0; tree = Panel(); while (pendingEffects.length) pendingEffects.shift()(); } await new Promise(resolve => setImmediate(resolve)); if (!dirty) return; } throw Error('render did not settle'); }
  return { storage, flush, text: () => text(tree), button: label => nodes().find(n => n.type === 'button' && text(n) === label),
    setProgress: value => { progress = value; }, counts: () => ({ reads, posts, reloads }),
    async tick() { const item = timers.entries().next().value; assert.ok(item, 'progress polling remains scheduled'); timers.delete(item[0]); await item[1](); await flush(); },
    dispose() { hooks.forEach(h => h?.cleanup?.()); }
  };
}

test('button starts online download, disables repeated actions, and refreshes once after success', async () => {
  const ui = harness(); await ui.flush(); const update = ui.button('下载并立即生效'); assert.ok(update); assert.equal(update.props.disabled, false);
  await update.props.onClick(); await ui.flush(); assert.equal(ui.counts().posts, 1); assert.match(ui.text(), /正在下载新版/);
  assert.equal(ui.button('正在应用更新…').props.disabled, true);
  ui.setProgress(active('succeeded')); await ui.tick(); assert.equal(ui.counts().reloads, 1);
  ui.dispose(); const next = harness({ progress: active('succeeded'), storage: ui.storage }); await next.flush(); assert.equal(next.counts().reloads, 0); next.dispose();
});

test('new client instance resumes an in-flight update after HMR and survives its first failed GET', async () => {
  const storage = new Map([['prm-update-pending', 'update-1']]);
  const ui = harness({ progress: active('applying'), failFirst: true, storage }); await ui.flush(); assert.match(ui.text(), /正在重试/);
  await ui.tick(); assert.match(ui.text(), /正在应用更新/);
  ui.setProgress(active('succeeded')); await ui.tick(); assert.equal(ui.counts().reloads, 1); ui.dispose();
});

test('lost POST response recovers the server task and reports a later rollback', async () => {
  const ui = harness({ losePost: true }); await ui.flush(); await ui.button('下载并立即生效').props.onClick(); await ui.flush();
  await ui.tick(); assert.match(ui.text(), /正在下载新版/);
  ui.setProgress({ ...active('failed'), error: '新版应用失败，已恢复原版本。' }); await ui.tick();
  assert.match(ui.text(), /已恢复原版本/); assert.equal(ui.counts().reloads, 0); assert.equal(ui.button('下载并立即生效').props.disabled, false); ui.dispose();
});
