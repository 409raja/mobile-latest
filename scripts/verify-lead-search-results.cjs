const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync('src/components/LeadSearchResults.tsx', 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } }).outputText;
const jsx = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
const modules = {
  './AppFeedback': {}, '../font/AppTypography': { Text: 'Text' }, '@expo/vector-icons': { Ionicons: 'Icon' },
  'react-native': { ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', View: 'View', StyleSheet: { create: value => value } },
  'react/jsx-runtime': jsx,
};
const moduleValue = { exports: {} };
vm.runInNewContext(js, { exports: moduleValue.exports, module: moduleValue, require: name => modules[name] });
const render = moduleValue.exports.LeadSearchResults;
const base = { query: '99', results: [{ id: '1', name: 'Customer', project: 'Aman', assigned_to: 'user', assigned_to_name: 'Employee Name', source: '99acres' }], theme: { primary: '#000000', text: '#000', textMuted: '#555', surfaceRaised: '#fff', surfaceBorder: '#ccc' }, total: 1 };
const texts = node => typeof node === 'string' ? node : Array.isArray(node) ? node.map(texts).join(' ') : node && typeof node === 'object' ? texts(node.props?.children) : '';
const admin = texts(render({ ...base, showAssignment: true }));
assert.match(admin, /Aman/); assert.match(admin, /Employee Name/); assert.match(admin, /99acres/);
const employee = texts(render({ ...base, showAssignment: false }));
assert.doesNotMatch(employee, /Employee Name|99acres/);
const missing = texts(render({ ...base, showAssignment: true, results: [{ id: '2', assigned_to: 'user', assigned_to_name: '11111111-1111-4111-8111-111111111111' }] }));
assert.match(missing, /Employee unavailable/); assert.doesNotMatch(missing, /11111111/);
console.log('PASS: admin metadata, employee view and unresolved assignee');
