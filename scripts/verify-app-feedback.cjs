const fs = require('fs'), ts = require('typescript'), vm = require('vm'), assert = require('node:assert/strict');
function read(file, mocks, extra = {}) {
  const box = { exports: {}, require: name => { if (!(name in mocks)) throw Error('Unexpected import ' + name); return mocks[name]; }, Error, Set, setTimeout, clearTimeout, ...extra };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText, box);
  return box.exports;
}
(async () => {
  const state = read('src/services/ui-state.ts', {});
  assert.equal(state.failureKind(new state.RequestFailure('blocked', 'permission')), 'permission');
  assert.equal(state.failureKind('No internet connection'), 'offline');
  assert.equal(state.failureKind('Unable to reach server'), 'error');
  assert.equal(state.failureKind('Request timed out'), 'timeout');
  let notifications = 0; const unsubscribe = state.onSessionExpired(() => notifications++);
  state.notifySessionExpired(); unsubscribe(); state.notifySessionExpired(); assert.equal(notifications, 1);
  let token = 'old', clears = 0, expired = 0, response;
  const platform = { OS: 'web' };
  const api = read('src/services/api.ts', { 'react-native': { Platform: platform }, './ui-state': { ...state, notifySessionExpired: () => expired++ }, './session': { getAccessToken: async () => token, clearAccessToken: async () => { token = null; clears++; } } }, { AbortController, process: { env: {} }, location: { hostname: 'localhost' }, navigator: { onLine: true }, fetch: async () => { if (response instanceof Error) throw response; return response; } });
  response = { ok: true, status: 200, json: async () => ({ saved: true }) }; assert.equal((await api.apiFetch('/test')).saved, true);
  response = { ok: false, status: 403, json: async () => ({ message: 'Not allowed' }) }; await assert.rejects(api.apiFetch('/test'), e => e.kind === 'permission'); assert.equal(clears, 0);
  const timeout = new Error('aborted'); timeout.name = 'AbortError'; response = timeout; await assert.rejects(api.apiFetch('/test'), e => e.kind === 'timeout'); assert.equal(clears, 0);
  response = { ok: false, status: 401, json: async () => ({}) }; await assert.rejects(api.apiFetch('/test'), e => e.kind === 'session'); assert.equal(clears, 1); assert.equal(expired, 1);
  const jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  const feedback = read('src/components/AppFeedback.tsx', { 'react/jsx-runtime': jsx, react: { useState: value => [value, () => {}], useEffect: () => {} }, 'react-native': { ActivityIndicator: 'Spinner', Linking: {}, Platform: platform, Pressable: 'Button', View: 'View', StyleSheet: { create: x => x } }, '@expo/vector-icons': { Ionicons: 'Icon' }, '../font/AppTypography': { Text: 'Text' }, '../services/ui-state': state });
  const theme = { text: '#fff', textMuted: '#aaa', primary: '#123456', success: '#009900', warning: '#999900', danger: '#990000', surfaceBorder: '#333' };
  for (const kind of ['loading','slow','empty','search','error','offline','timeout','permission','session','success']) { const tree = feedback.AppFeedback({ kind, theme, onAction: () => {} }); const text = JSON.stringify(tree); assert(text.includes('polite')); assert(!text.includes('undefined')); }
  console.log('PASS: all state renders, error classification, timeout, 403, 401, success response and session listener cleanup');
})().catch(error => { console.error(error); process.exitCode = 1; });
