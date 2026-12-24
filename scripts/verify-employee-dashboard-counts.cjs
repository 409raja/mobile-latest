const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const fixtureModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/services/employee-dashboard-counts.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: fixtureModule, exports: fixtureModule.exports });
const { employeeDashboardCounts } = fixtureModule.exports;
for (const [name, pending, future, dump, booking] of [['Vishal', 760, 252, 533, 12], ['Gaurav', 288, 2, 283, 22], ['Raja', 17, 0, 3, 0], ['Another Employee', 5, 8, 3, 4]]) {
  const data = { pending: 1, future: 1, dump: 1, success: 1, booking: 1, byEmployee: { [name]: { assignedTo: 'employee-id', pending, future, dump, booking, new: 0, uploadedNew: 5 } } };
  const counts = employeeDashboardCounts(data, { id: 'employee-id', name });
  assert.equal(counts.Pending, pending); assert.equal(counts.Future, future); assert.equal(counts.Dump, dump); assert.equal(counts.Success, booking); assert.equal(counts.New, 0);
  console.log(`PASS: ${name} uses desktop employee bucket, not conflicting summary or Success status`);
}
