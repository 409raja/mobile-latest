const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const filename = path.resolve(__dirname, '../../../leadFlowFrontend/src/components/account/customer-accounts-page.tsx');
const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map();
function visit(node) { if (ts.isVariableDeclaration(node)) declarations.set(node.name.getText(source), node.initializer); ts.forEachChild(node, visit); }
visit(source);
function evaluate(node) {
  if (ts.isAsExpression(node)) return evaluate(node.expression);
  if (ts.isStringLiteral(node)) return node.text;
  if (ts.isIdentifier(node)) return evaluate(declarations.get(node.text));
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(evaluate);
  if (ts.isObjectLiteralExpression(node)) return Object.fromEntries(node.properties.map(item => [item.name.getText(source), evaluate(item.initializer)]));
  throw new Error('Unsupported account field expression');
}
const fields = evaluate(declarations.get('structuredFields'));
fs.writeFileSync(path.resolve(__dirname, '../src/data/account-fields.json'), JSON.stringify(fields, null, 2) + '\n');
console.log(`Synced ${Object.keys(fields).length} account record forms.`);
const bookingFilename = path.resolve(__dirname, '../../../leadFlowFrontend/src/components/account/booking-form-template.ts');
const bookingModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(bookingFilename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: bookingModule, exports: bookingModule.exports, require: () => ({}) });
fs.writeFileSync(path.resolve(__dirname, '../src/data/booking-fields.json'), JSON.stringify({ groups: bookingModule.exports.groups.map(group => ({ title: group.title, fields: group.fields.map(({ key, label, type, options }) => ({ key, label, type, options })) })), priceRows: bookingModule.exports.priceRows }, null, 2) + '\n');
console.log('Synced native booking form fields and pricing rows.');
