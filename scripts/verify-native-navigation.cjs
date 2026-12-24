const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function loadTs(file, requireOverride) {
  const module = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  vm.runInNewContext(source, { module, exports: module.exports, require: requireOverride || require, URL });
  return module.exports;
}
const { CRM_ROUTES, pathForTab, tabForPath, webPathForTab } = loadTs('src/types/navigation.ts');
for (const [tab, route] of Object.entries(CRM_ROUTES)) {
  assert.equal(tabForPath(route.path), tab);
  assert.equal(tabForPath(`${route.path}/?test=1#details`), tab);
  assert.equal(tabForPath(`/mobile-new${route.path}`), tab);
  assert.equal(pathForTab(tab), route.path);
  assert.equal(webPathForTab(tab, '/mobile-new/'), `/mobile-new${route.path}`);
  assert.equal(webPathForTab(tab, '/'), route.path);
}
assert.equal(tabForPath('/dashboard-cms/attendance/report'), 'AttendanceReport');
assert.equal(tabForPath('/unknown'), null);
assert.equal(tabForPath('/mobile-new/'), 'Dashboard');
const menuSource = fs.readFileSync(path.join(root, 'src/components/DashboardMenuSheet.tsx'), 'utf8');
const source = ts.createSourceFile('menu.tsx', menuSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const entries = [];
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'DASHBOARD_MENU') {
    for (const element of node.initializer.elements) {
      const properties = Object.fromEntries(element.properties.filter(ts.isPropertyAssignment).map(item => [item.name.getText(source), item.initializer.text]));
      entries.push(properties);
    }
  }
  ts.forEachChild(node, visit);
}
visit(source);
for (const item of entries) assert.ok(item.nativeTab || tabForPath(item.href), `Menu destination missing: ${item.label}`);
assert.equal(entries.length, 33);
assert.ok(!menuSource.includes('Linking.openURL'), 'CRM menu must use native navigation');
const registryPaths = new Set(Object.values(CRM_ROUTES).map(route => route.path));
assert.equal(registryPaths.size, Object.keys(CRM_ROUTES).length, 'Duplicate routes');
const { tabForUrl } = loadTs('src/hooks/useAppNavigation.ts', name => name.includes('types/navigation') ? { tabForPath } : {});
assert.equal(tabForUrl('leadflow:///dashboard-cms/attendance/report'), 'AttendanceReport');
assert.equal(tabForUrl('leadflow://dashboard-cms/attendance/report'), 'AttendanceReport');
assert.equal(tabForUrl('exp://localhost:8081/--/dashboard-cms/attendance/calendar'), 'AttendanceCalendar');
assert.equal(tabForUrl('not a URL'), null);
const { calculatePricing } = loadTs('src/components/NativeBookingFields.tsx', name => name.endsWith('booking-fields.json') ? require('../src/data/booking-fields.json') : {});
const pricing = calculatePricing({ price_0_rate: '100', price_0_area: '1000', price_1_total: '5000', price_4_total: '2000' });
assert.equal(pricing.price_0_total, '100000.00');
assert.equal(pricing.price_2_total, '95000.00');
assert.equal(pricing.price_total, '97000.00', 'Discount should be deducted once');
const { validDate } = loadTs('src/screens/AttendancePages.tsx', () => ({}));
assert.ok(validDate('2028-02-29'));
assert.ok(!validDate('2026-02-29'));
assert.ok(!validDate('2026-02-31'));
const { csvText } = loadTs('src/services/export-csv.ts', () => ({}));
assert.ok(csvText([['=SUM(A1:A2)', 'A "quoted" name']]).includes('"\'=SUM(A1:A2)"'));
assert.ok(csvText([['A "quoted" name']]).includes('"A ""quoted"" name"'));
console.log(`PASS: ${entries.length} menu destinations, ${registryPaths.size} native CRM routes, direct links and hosted base paths.`);
console.log('PASS: native deep links, booking pricing, calendar date validation and CSV escaping.');
