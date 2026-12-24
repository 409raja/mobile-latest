// Exercises both mobile queues with API fixtures; never writes live CRM data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const saved = { id: 'saved' }, next = { id: 'next' };
let responses, calls;
async function apiFetch(url) {
  calls.push(url);
  const value = responses.shift();
  if (value instanceof Error) throw value;
  assert.ok(value, 'Unexpected API request: ' + url);
  return value;
}
const moduleFixture = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src/services/next-followup.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
  module: moduleFixture, exports: moduleFixture.exports, require: () => ({ apiFetch }), URLSearchParams, Set, Map,
});
const oldSource = fs.readFileSync(path.join(root, '../mobile/app.js'), 'utf8');
const queueSource = oldSource.slice(oldSource.indexOf('const completedMobileFollowups'), oldSource.indexOf('function showDashboardAfterDetailSave'));
let oldRows = [];
const context = { Set, Map, URLSearchParams, apiFetch, state: { currentFilter: 'new', leadPageSize: 20 }, leadCardRows: () => oldRows,
  statusMetricForFilter: filter => filter, appendLeadFilterParams: params => params.set('project', 'Selected project'), mergeLeadIntoState: () => {}, };
vm.createContext(context);
vm.runInContext(queueSource, context);
async function verify(name, metric, load) {
  calls = []; responses = [{ rows: [saved], pagination: { totalPages: 2 } }, { rows: [next] }];
  assert.equal((await load()).id, 'next');
  assert.ok(calls[1].includes('page=2'));
  assert.ok(calls.every(url => url.includes('scope=own')));
  assert.ok(calls.every(url => new URL(url, 'http://fixture').searchParams.get('statusMetric') === metric));
  calls = []; responses = [{ rows: [] }];
  assert.equal(await load(), null);
  assert.equal(calls.length, 1, 'Must not switch to another category');
  calls = []; responses = [new Error('Offline')];
  await assert.rejects(load, /Offline/);
  console.log('PASS: ' + name + ' ' + metric + ': next page, own scope, no category switching, empty queue and network failure');
}
(async () => {
  for (const metric of ['new', 'newPending', 'pending', 'today', 'future']) {
    await verify('new mobile', metric, () => moduleFixture.exports.nextFollowUpLead(new Set(['saved']), metric));
    context.state.currentFilter = metric;
    await verify('old mobile', metric, () => context.nextLeadAfterSavedLead('saved', ['saved']));
  }
  oldRows = [saved, next]; calls = []; responses = [];
  assert.equal((await context.nextLeadAfterSavedLead('saved', ['saved', 'next'])).id, 'next');
  assert.equal(calls.length, 0);
  console.log('PASS: old mobile continues the refreshed loaded queue without another request');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
