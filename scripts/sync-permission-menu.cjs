// Preserve the CRM's node order: the permissions API also stores positional flags.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const sourcePath = path.resolve(__dirname, '../../../leadFlowFrontend/src/components/cmsfullform/sidebar.tsx');
const source = ts.createSourceFile(sourcePath, fs.readFileSync(sourcePath, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function evaluate(node) {
  if (ts.isStringLiteral(node) || ts.isNumericLiteral(node)) return node.text;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(evaluate);
  if (ts.isObjectLiteralExpression(node)) return Object.fromEntries(node.properties.filter(ts.isPropertyAssignment).filter(item => ['id', 'label', 'href', 'items', 'children'].includes(item.name.getText(source))).map(item => [item.name.getText(source), evaluate(item.initializer)]));
  if (ts.isCallExpression(node)) {
    const [id, label, third] = node.arguments.map(evaluate);
    if (node.expression.getText(source) === 'dashboardItem') return { id, label, href: third, ...(node.arguments[4] ? { children: evaluate(node.arguments[4]) } : {}) };
    if (node.expression.getText(source) === 'dashboardSubMenu') return { id, label, children: third };
  }
  return undefined;
}
let menu;
function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'menuData') menu = evaluate(node.initializer); ts.forEachChild(node, visit); }
visit(source);
if (!menu?.length) throw new Error('CRM menu not found');
const target = path.resolve(__dirname, '../src/data/permission-menu.json');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(menu, null, 2) + '\n');
console.log(`Synced ${menu.length} CRM permission categories.`);
