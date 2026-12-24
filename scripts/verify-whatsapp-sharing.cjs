// Contract tests without launching WhatsApp or sending anything.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, mocks = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src/services', file), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected import: ${name}`);
    if (mocks[name] instanceof Error) throw mocks[name];
    return mocks[name];
  } });
  return exports;
}
async function main() {
  const options = load('whatsapp-share-options.ts');
  const content = load('whatsapp-content.ts', { './api': {}, './session': {} });
  const cloud = { name: 'Brochure', external_url: 'https://example.com/brochure.pdf' };
  assert.equal(content.normalizeWhatsappText('Hello&#x20;RJ&nbsp;Test'), 'Hello RJ Test');
  assert.equal(content.messageWithLinks('Hello&#x20;RJ', [cloud, cloud]), 'Hello RJ\n\nBrochure\nhttps://example.com/brochure.pdf');
  const file = { uri: 'file:///cache/video.mp4', name: 'video.mp4', mime_type: 'video/mp4' };
  const request = { phone: '919999999999', message: 'Hello customer\nhttps://example.com/app.apk', files: [file], business: false };
  const one = options.whatsappShareOptions(request);
  assert.equal(one.whatsAppNumber, request.phone); assert.equal(one.message, request.message); assert.equal(one.url, file.uri); assert.equal(one.type, 'video/mp4');
  const multiple = options.whatsappShareOptions({ ...request, files: [file, { uri: 'file:///cache/photo.jpg', mime_type: 'image/jpeg' }] });
  assert.equal(multiple.urls.length, 2); assert.equal(multiple.type, '*/*'); assert.equal(multiple.url, undefined);
  assert.throws(() => options.whatsappShareOptions({ ...request, phone: 'bad' }));
  assert.throws(() => options.whatsappShareOptions({ ...request, files: [] }));
  assert.throws(() => options.whatsappShareOptions({ ...request, files: [{ ...file, uri: 'https://example.com/private' }] }));
  let passed, installed = true;
  const share = { Social: { WHATSAPP: 'whatsapp', WHATSAPPBUSINESS: 'whatsappbusiness' }, isPackageInstalled: async packageName => { assert(['com.whatsapp', 'com.whatsapp.w4b'].includes(packageName)); return { isInstalled: installed }; }, shareSingle: async value => { passed = value; } };
  const mocks = { 'react-native': { Platform: { OS: 'android' } }, './whatsapp-share-options': options, 'react-native-share': share };
  const native = load('whatsapp-native-share.native.ts', mocks);
  await native.shareToWhatsapp(request); assert.equal(passed.social, 'whatsapp'); assert.equal(passed.whatsAppNumber, request.phone); assert.equal(passed.message, request.message);
  await native.shareToWhatsapp({ ...request, business: true }); assert.equal(passed.social, 'whatsappbusiness');
  installed = false; passed = undefined;
  await assert.rejects(native.shareToWhatsapp(request), /not installed/); assert.equal(passed, undefined);
  const oldApk = load('whatsapp-native-share.native.ts', { ...mocks, 'react-native-share': new Error('Native module missing') });
  await assert.rejects(oldApk.shareToWhatsapp(request), /updated APK/);
  console.log('PASS: recipient, caption/link, single and multiple files, MIME types, WhatsApp variants, missing app and old APK handling. No messages sent.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
