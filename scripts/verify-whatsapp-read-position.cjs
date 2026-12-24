const fs = require('fs');
const vm = require('vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const output = ts.transpileModule(fs.readFileSync('src/services/whatsapp-read-position.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const box = { exports: {} };
vm.runInNewContext(output, box);
const firstUnread = box.exports.firstUnreadWhatsAppIndex;
const messages = [
  { sender_type: 'customer', created_at: '2026-10-17T08:00:00Z' },
  { direction: 'outgoing', created_at: '2026-10-17T08:01:00Z' },
  { raw: { direction: 'incoming' }, created_at: '2026-10-17T08:02:00Z' },
  { status: 'received', created_at: '2026-10-17T08:03:00Z' },
];
assert.equal(firstUnread(messages, '2026-10-17T08:00:00Z', 2), 2);
assert.equal(firstUnread(messages, undefined, 2), 2);
assert.equal(firstUnread(messages, undefined, 1), 3);
assert.equal(firstUnread(messages, undefined, 20), 0);
assert.equal(firstUnread(messages, undefined, 0), -1);
assert.equal(firstUnread(messages, 'invalid', 1), 3);
assert.equal(firstUnread(messages, '2026-10-17T09:00:00Z', 0), -1);
assert.equal(firstUnread([], undefined, 3), -1);
console.log('PASS: unread anchor, timestamp boundary, outgoing exclusion, legacy message directions, unread fallback and empty history (8 cases)');
