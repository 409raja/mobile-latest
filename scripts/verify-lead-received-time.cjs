const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const moduleFixture = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src/services/lead-received-time.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
  module: moduleFixture, exports: moduleFixture.exports, require: () => ({}), Date,
});
const oldSource = fs.readFileSync(path.join(root, '../mobile/app.js'), 'utf8');
const start = oldSource.indexOf('function formatLeadEnquiryDateTime(lead)');
const end = oldSource.indexOf('\nfunction ', start + 1);
const oldContext = { Date };
vm.createContext(oldContext);
vm.runInContext(oldSource.slice(start, end), oldContext);
for (const source of ['99 Acres', 'Facebook', 'Website', 'Manual']) {
  const lead = { source, created_at: '2026-10-05T00:00:00.000Z', received_at: '2026-10-05T07:37:00.000Z' };
  const oldText = oldContext.formatLeadEnquiryDateTime(lead);
  const newText = moduleFixture.exports.formatLeadReceivedTime(lead);
  assert.equal(oldText, newText);
  assert.match(newText, /01:07 pm/i);
  assert.doesNotMatch(newText, /05:30/);
}
for (const received_at of [undefined, null, 'invalid']) {
  const lead = { created_at: '2026-10-05T00:00:00Z', received_at };
  assert.equal(oldContext.formatLeadEnquiryDateTime(lead), 'CRM receive time unavailable');
  assert.equal(moduleFixture.exports.formatLeadReceivedTime(lead), 'CRM receive time unavailable');
}
console.log('PASS: both mobile apps show the same IST receive time for every source and never invent a legacy timestamp');
