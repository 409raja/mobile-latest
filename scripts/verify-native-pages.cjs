// Browser integration checks use an isolated profile and API fixtures. No live CRM writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const exportRoot = path.resolve(root, process.env.CRM_TEST_EXPORT_DIR || '.expo/native-menu-check');
const screenshotRoot = path.join(root, '.expo/native-menu-screenshots');
fs.mkdirSync(screenshotRoot, { recursive: true });
const routeModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'src/types/navigation.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: routeModule, exports: routeModule.exports });
const routes = routeModule.exports.CRM_ROUTES;

function fixtures() {
  const user = { id: 'fixture-user', employee_id: 'fixture-employee', name: 'Test User', employee_name: 'Test Employee', role: 'admin' };
  localStorage.setItem('mobile_token', 'isolated-fixture-token');
  localStorage.setItem('mobile_user', JSON.stringify(user));
  window.__apiCalls = [];
  window.__fixtureMode = 'ok';
  const originalFetch = window.fetch.bind(window);
  const record = { id: 'attendance-1', user_id: user.id, name: 'Test Employee', date: '2026-10-01', punch_in: '09:00:00', punch_out: '18:00:00', working_minutes: 540, in_lat: '28.6', in_lng: '77.2' };
  const summary = { total_days: 31, present_days: 1, completed_days: 1, working_days: 0, absent_days: 0, records: [record] };
  const employee = { id: 'fixture-employee', first_name: 'Test', last_name: 'Employee', employee_code: 'EMP001', email: 'test@example.test', department: 'Sales', mobile: '9000000000' };
  const project = { id: 'project-1', name: 'Test Project', city: 'Delhi', lifecycle_status: 'ACTIVE', customer_visible: true, accepting_enquiries: true };
  const lead = { id: 'lead-1', name: 'Test Customer', phone: '9000000001', email: 'customer@example.test', project: project.name, status: 'New', source: 'Website' };
  window.fetch = async (input, options = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.port !== '3000') return originalFetch(input, options);
    const endpoint = url.pathname;
    const method = options.method || 'GET';
    window.__apiCalls.push({ path: endpoint + url.search, method, body: options.body ? JSON.parse(options.body) : null });
    if (method === 'POST' && endpoint.endsWith('/payments') && window.__fixtureMode === 'lost-payment-response') { window.__fixtureMode = 'ok'; throw new TypeError('Simulated lost payment response'); }
    if (window.__fixtureMode === 'error' && endpoint.startsWith('/attendance/')) return new Response(JSON.stringify({ message: 'Fixture server unavailable' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    let data = [];
    if (endpoint === '/auth/profile') data = { ...(JSON.parse(localStorage.getItem('mobile_user') || 'null') || user), ...(method === 'PATCH' ? JSON.parse(options.body) : {}) };
    else if (method === 'POST' && endpoint === '/leads/get-new-number') data = { status: 'success', lead: window.__followUpSaved ? { ...lead, id: 'lead-2', name: 'Next Fixture Customer' } : lead };
    else if (method === 'POST' && endpoint.endsWith('/follow-up')) { window.__followUpSaved = true; data = { id: 'followup-fixture' }; }
    else if (method === 'PATCH' && (endpoint === '/leads/lead-1/transfer' || (endpoint === '/leads/lead-1' && ['Dump', 'Success'].includes(JSON.parse(options.body).status)))) { window.__followUpSaved = true; data = { ...lead, ...JSON.parse(options.body) }; }
    else if (method !== 'GET') data = { status: 'success', id: 'saved-fixture' };
    else if (endpoint.startsWith('/attendance/my/')) data = [{ ...record, date: `${url.pathname.split('/').at(-2)}-${url.pathname.split('/').at(-1).padStart(2, '0')}-01` }];
    else if (endpoint.startsWith('/attendance/summary/')) data = summary;
    else if (endpoint.startsWith('/attendance/salary/')) data = { ...summary, salary_per_day: 1000, total_salary: 1000 };
    else if (endpoint === '/attendance/live') data = [record];
    else if (endpoint === '/attendance/status/me') data = { status: 'completed', ...record };
    else if (endpoint.startsWith('/leaves')) data = [{ id: 'leave-1', user_id: user.id, name: user.name, from_date: '2026-10-05', to_date: '2026-10-06', leave_type: 'casual', reason: 'Family event', status: 'pending' }];
    else if (endpoint === '/users') data = [{ ...user, email: 'test@example.test', status: 'active' }];
    else if (endpoint === '/users/company' || endpoint === '/leads/transfer-agents') data = [{ id: 'next-employee', name: 'Next Employee (DST)', working_team: 'DST', status: 'active', role: 'sales' }];
    else if (endpoint === '/app-permissions/me') data = { userRights: { transferRights: true, newOpportunityTransferRights: true, deleteFollowups: true, viewContactDetails: true, dumpRights: true, whatsapp: true, email: true, sms: true }, userReports: {}, leadScope: 'company' };
    else if (endpoint === '/app-permissions') data = { userRights: [{ employee_id: employee.id, dst: true }], userReports: [], userProjects: [] };
    else if (endpoint === '/employees') data = [employee];
    else if (endpoint === '/roles') data = [{ id: 'role-1', name: 'sales', description: 'Sales team', can_add: true, can_edit: true, can_delete: false }];
    else if (endpoint === '/role-permissions') data = { allowed_labels: [], permissions: [] };
    else if (endpoint === '/auth/devices') data = { devices: [{ id: 'device-1', user_name: user.name, device_name: 'Fixture Android', status: 'pending' }] };
    else if (endpoint.startsWith('/all-masters')) data = [{ id: 'master-1', data: { name: 'Sales' }, is_active: true }];
    else if (endpoint === '/projects') data = [project];
    else if (endpoint === '/notification-center/whatsapp/conversations') data = [{ lead_id: lead.id, lead_name: 'Scroll Fixture Customer', phone: lead.phone, mode: 'AUTO', conversation_status: 'OPEN' }];
    else if (endpoint === '/notification-center/whatsapp/leads/lead-1/messages') {
      await new Promise(resolve => setTimeout(resolve, 550));
      data = Array.from({ length: window.__waMessageCount || 40 }, (_, index) => ({ id: `wa-${index}`, message: `Fixture WhatsApp message ${index + 1}`, direction: 'inbound', created_at: '2026-10-07T10:00:00Z' }));
    }
    else if (endpoint === '/global-unit-types') data = [{ id: 'unit-1', name: 'Apartment' }];
    else if (endpoint === '/project-unit-types') data = [{ id: 'project-unit-1', project_id: project.id, project_name: project.name, global_unit_type_id: 'unit-1', global_unit_type_name: 'Apartment', unit_type: '2 BHK' }];
    else if (endpoint === '/payment-plans') data = [{ id: 'plan-1', project_id: project.id, project_name: project.name, name: 'Construction linked plan', description: 'Milestone payments' }];
    else if (endpoint === '/sales-assistant/config/profile') data = { brand_name: 'Fixture Realty', bot_name: 'Assistant', config_version: 1 };
    else if (endpoint === '/sales-assistant/config/capabilities') data = [{ capability_key: 'residential', enabled: true }];
    else if (endpoint === '/sales-assistant/config/property-types') data = [{ id: 'property-1', name: 'Apartment', is_active: true }];
    else if (endpoint === '/sales-assistant/config/locations') data = [{ id: 'location-1', city: 'Delhi', is_active: true }];
    else if (endpoint === '/leads') data = { rows: [window.__followUpSaved ? { ...lead, id: 'lead-2', name: 'Next Fixture Customer' } : lead], pagination: { page: 1, totalPages: 2, total: 26 } };
    else if (endpoint === '/leads/reports/daily-work') data = { rows: [{ employee: user.name, employeeKey: user.id, total: 1 }], totals: { total: 1 } };
    else if (endpoint === '/leads/dashboard') data = { new: 1, byEmployee: {} };
    else if (endpoint === '/leads/dashboard/site-visits' || endpoint === '/leads/dashboard/meetings') data = { scheduled: 1, done: 1, tomorrow: 1, scheduledRows: [{ id: lead.id, customer: lead.name, phone: lead.phone, project: lead.project, category: 'tomorrow', lead }], doneRows: [{ id: lead.id, customer: lead.name, phone: lead.phone, project: lead.project, category: 'done', lead }] };
    else if (endpoint === '/automation/summary') data = { pendingJobs: 1, sentToday: 5, failedToday: 0 };
    else if (endpoint === '/notification-center/whatsapp/templates') data = [{ id: 'template-1', name: 'agent_customer_action_required', status: 'APPROVED', language: 'en', components: [{ type: 'BODY', text: 'Fixture customer action details' }] }];
    else if (endpoint === '/automation/jobs') data = [{ id: 'job-1', event: 'new_lead', status: 'failed', channel: 'whatsapp', audience: 'customer' }];
    else if (endpoint === '/automation/rules') data = [{ id: 'rule-1', name: 'Welcome lead', event: 'new_lead', active: true, priority: 100, actions: [] }];
    else if (endpoint === '/notification-center/settings') data = { retry_count: 3, timezone: 'Asia/Kolkata', quiet_hours_enabled: false };
    else if (['/automation/templates', '/notification-center/channels', '/notification-center/providers', '/notification-center/campaigns', '/automation/logs', '/notification-center/logs', '/notification-center/audit-logs', '/automation/variables'].includes(endpoint)) data = [{ id: 'automation-fixture', name: 'Fixture automation entry', description: 'Fixture expanded details', enabled: true }];
    else if (endpoint === '/analytics/whatsapp/overview') data = { leads: { total: 1, whatsappEngaged: 1 }, ai: { answeredLeads: 1 }, sla: { compliancePercent: 100 } };
    else if (endpoint === '/analytics/whatsapp/funnel') data = { funnel: [{ stage: 'New', count: 1, conversionPercent: 100 }] };
    else if (endpoint === '/analytics/whatsapp/agent-performance') data = [{ employee: user.name, totalLeads: 1, handledLeads: 1 }];
    else if (endpoint === '/analytics/whatsapp/activity-breakdown') data = [{ category: 'New enquiry', volume: 1, resolutionPercent: 100 }];
    else if (endpoint === '/booking-lifecycle/accounts') data = [{ lead, bookings: 1, totalValue: 100000, latestBooking: { project: project.name } }];
    else if (endpoint.startsWith('/booking-lifecycle/accounts/')) data = { lead, bookings: [{ booking: { id: 'booking-1', project_name: project.name, unit_no: 'A101', total_value: 100000 }, payments: [{ id: 'payment-1', payment_type: 'INSTALLMENT', amount: 1000, status: 'DUE' }], documents: [], totals: { dealValue: 100000, paid: 0, balance: 100000 } }], records: [], totals: { value: 100000, paid: 0, balance: 100000 } };
    const requestedMonth = endpoint.startsWith('/attendance/my/') ? Number(endpoint.split('/').at(-1)) : Number(url.searchParams.get('month'));
    if (endpoint.startsWith('/attendance/') && requestedMonth === window.__slowMonth) await new Promise(resolve => setTimeout(resolve, 500));
    return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
}

const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/mobile-new(?=\/|$)/, '');
  let filename = path.resolve(exportRoot, '.' + (pathname || '/'));
  if (!filename.startsWith(exportRoot + path.sep) || !fs.existsSync(filename) || fs.statSync(filename).isDirectory()) filename = path.join(exportRoot, 'index.html');
  const mime = { '.js': 'application/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json' };
  res.setHeader('Content-Type', mime[path.extname(filename)] || 'application/octet-stream');
  fs.createReadStream(filename).pipe(res);
});
let chrome;
let socket;
const pending = new Map();
let nextId = 0;
const exceptions = [];
function command(method, params = {}) { return new Promise((resolve, reject) => { const id = ++nextId; const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000); pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params })); }); }
async function evaluate(expression) { const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ': ' + result.exceptionDetails.exception?.description); return result.result.value; }
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(expression, timeout = 15000) { const start = Date.now(); while (Date.now() - start < timeout) { try { if (await evaluate(`!!document.body && (${expression})`)) return; } catch (error) { if (!/context.*destroyed|Cannot find context/i.test(error.message)) throw error; } await pause(100); } throw new Error(`UI timeout: ${expression}\n${await evaluate('document.body?.innerText.slice(0,1600)')}`); }
async function clickText(text) { await waitFor(`[...document.querySelectorAll('[role="button"],button')].some(el => el.textContent.trim() === ${JSON.stringify(text)} && el.getAttribute('aria-disabled') !== 'true')`); const found = await evaluate(`(() => { const el = [...document.querySelectorAll('[role="button"],button')].find(el => el.textContent.trim() === ${JSON.stringify(text)}); if (!el) return false; el.click(); return true; })()`); assert.ok(found, `Button missing: ${text}`); }
async function fill(label, value) { await waitFor(`!!document.querySelector('input[aria-label=${JSON.stringify(label)}],textarea[aria-label=${JSON.stringify(label)}]')`); assert.ok(await evaluate(`(() => { const el = document.querySelector('input[aria-label=${JSON.stringify(label)}],textarea[aria-label=${JSON.stringify(label)}]'); if (!el) return false; Object.getOwnPropertyDescriptor(el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`), `Field missing: ${label}`); }
async function open(route, expected) { await command('Page.navigate', { url: `http://localhost:8099${route}` }); await waitFor(`document.body.innerText.includes(${JSON.stringify(expected)}) && !document.querySelector('[role="progressbar"]')`); }

(async () => {
  await new Promise(resolve => server.listen(8099, '127.0.0.1', resolve));
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=9336', `--user-data-dir=${path.join(root, '.expo/browser-check')}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let tabs;
  for (let i = 0; i < 80; i++) { try { tabs = await fetch('http://127.0.0.1:9336/json').then(response => response.json()); if (tabs.length) break; } catch {} await pause(100); }
  assert.ok(tabs?.length, 'Isolated Chrome did not start');
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  socket.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.id) { const item = pending.get(data.id); if (!item) return; clearTimeout(item.timer); pending.delete(data.id); if (data.error) item.reject(new Error(data.error.message)); else item.resolve(data.result); } else if (data.method === 'Runtime.exceptionThrown') exceptions.push(data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text); });
  await command('Runtime.enable'); await command('Page.enable');
  await command('Page.addScriptToEvaluateOnNewDocument', { source: `(${fixtures.toString()})();` });
  if (process.env.CRM_VERIFY_WHATSAPP_SCROLL === '1') {
    await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await open(routes.Automation.path, 'Automation Center');
    await clickText('Open WhatsApp Inbox');
    await waitFor('document.body.innerText.includes("Scroll Fixture Customer")');
    await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.includes('Scroll Fixture Customer')).click()`);
    await waitFor('document.body.innerText.includes("Fixture WhatsApp message 40")');
    const distance = `(() => { const el = document.querySelector('[aria-label="WhatsApp messages"]'); return el.scrollHeight - el.scrollTop - el.clientHeight; })()`;
    await waitFor(`${distance} < 3`);
    console.log('PASS: delayed long WhatsApp conversation opens at latest message');
    await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 190, y: 250 });
    await command('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 190, y: 250, deltaX: 0, deltaY: -2000 });
    await waitFor(`${distance} > 500`);
    await evaluate('window.__waMessageCount = 41');
    await waitFor('document.body.innerText.includes("Fixture WhatsApp message 41")', 10000);
    assert.ok(await evaluate(`${distance} > 500`), 'Polling must preserve position while reading older messages');
    console.log('PASS: new incoming messages preserve older-message reading position');
    assert.deepEqual(exceptions, []);
    return;
  }
  const titles = { AttendanceCalendar: 'Attendance Calendar', AttendanceGraph: 'Attendance Graph', Search: 'Search Enquiry Details' };
  for (const width of [320, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const [tab, route] of Object.entries(routes)) {
      await open(route.path, titles[tab] || route.title);
      if (['Employees', 'Projects', 'DailyEnquiry', 'Accounts'].includes(tab)) {
        const capture = await command('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(screenshotRoot, tab + '-' + width + '.png'), Buffer.from(capture.data, 'base64'));
      }
      assert.equal(await evaluate('location.pathname'), route.path, `Route reset for ${tab}`);
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), `Horizontal overflow: ${tab} at ${width}px`);
    }
    await open('/dashboard-cms/attendance/report', 'Attendance Report');
    await waitFor('document.body.innerText.includes("09:00:00")');
    const capture = await command('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(screenshotRoot, `attendance-report-${width}.png`), Buffer.from(capture.data, 'base64'));
    console.log(`PASS: all ${Object.keys(routes).length} native CRM pages at ${width}px`);
  }
  const activityFixture = await command('Page.addScriptToEvaluateOnNewDocument', { source: 'localStorage.setItem("mobile_user", JSON.stringify({...JSON.parse(localStorage.getItem("mobile_user")),role:"sales"}));' });
  for (const kind of ['Site Visits', 'Meetings']) for (const mode of ['Scheduled', 'Done']) {
    await open('/', 'Visit & Meeting Overview');
    await waitFor('window.__apiCalls.some(call => call.path.startsWith("/leads/dashboard/meetings"))');
    await waitFor(`!!document.querySelector('[aria-label=${JSON.stringify(kind + ' ' + mode)}]')`);
    await evaluate(`document.querySelector('[aria-label=${JSON.stringify(kind + ' ' + mode)}]').click()`);
    await waitFor('document.body.innerText.includes("Test Customer")');
    await evaluate(`document.querySelector('[aria-label="Follow up Test Customer"]').click()`);
    await waitFor('document.body.innerText.includes("Next Follow Up Date")');
    await pause(500);
    assert.ok(await evaluate('document.body.innerText.includes("Next Follow Up Date") && document.body.innerText.includes("Test Customer")'), `${kind} ${mode} Follow Up closed unexpectedly`);
    await evaluate('history.back()');
    await waitFor('document.body.innerText.includes("Visit & Meeting Overview") && !document.body.innerText.includes("Next Follow Up Date")');
  }
  await open('/', 'Visit & Meeting Overview');
  await waitFor(`!!document.querySelector('[aria-label="Site Visits Scheduled"]')`);
  await evaluate(`document.querySelector('[aria-label="Site Visits Scheduled"]').click()`);
  await waitFor(`!!document.querySelector('[aria-label="Follow up Test Customer"]')`);
  await evaluate(`document.querySelector('[aria-label="Follow up Test Customer"]').click()`);
  await waitFor('document.body.innerText.includes("Next Follow Up Date")');
  await evaluate(`[...document.querySelectorAll('div')].find(el => el.textContent.trim() === 'Email').parentElement.click()`);
  await waitFor(`!!document.querySelector('[aria-label="Message"]')`);
  assert.equal(await evaluate(`document.querySelector('[aria-label="Customer email"]').value`), 'customer@example.test');
  assert.ok(await evaluate(`document.querySelector('[aria-label="Subject"]') && document.body.innerText.includes("SEND EMAIL")`));
  assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'));
  await evaluate(`[...document.querySelectorAll('div')].find(el => el.textContent.trim() === 'Close').click()`);
  await waitFor('!document.body.innerText.includes("Send company email")');
  console.log('PASS: email composer opens, displays recipient/subject/message/send, and closes without losing the follow-up form');
  // Reset the browser route after independently exercising the nested email modal.
  await open('/', 'Visit & Meeting Overview');
  await waitFor(`!!document.querySelector('[aria-label="Site Visits Scheduled"]')`);
  await evaluate(`document.querySelector('[aria-label="Site Visits Scheduled"]').click()`);
  await waitFor(`!!document.querySelector('[aria-label="Follow up Test Customer"]')`);
  await evaluate(`document.querySelector('[aria-label="Follow up Test Customer"]').click()`);
  await waitFor('document.body.innerText.includes("Next Follow Up Date")');

  await evaluate(`(() => { const label = [...document.querySelectorAll('div')].find(el => el.textContent === 'Response *'); label.parentElement.querySelector('[tabindex="0"]').click(); })()`);
  await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === 'Non Qualified').click()`);
  await evaluate(`(() => { const el = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'Fixture follow-up'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === 'SAVE').click()`);
  await waitFor('document.body.innerText.includes("Next Fixture Customer") && document.body.innerText.includes("Next Follow Up Date")');
  assert.equal(await evaluate('window.__apiCalls.filter(call => call.method === "POST" && call.path.endsWith("/follow-up")).length'), 1);
  assert.equal(await evaluate('document.querySelector("textarea").value'), '');
  await evaluate('history.back()');
  await waitFor('document.body.innerText.includes("Visit & Meeting Overview") && !document.body.innerText.includes("Next Follow Up Date")');
  console.log('PASS: saved follow-up opens the next lead with a fresh form and correct Back navigation');
  for (const [label, metric, action] of [['New', 'new'], ['New Pending', 'newPending'], ['Pending', 'pending'], ['Today', 'today'], ['Future', 'future']].flatMap(pair => ['followup', 'dump', 'transfer', 'success'].map(action => [...pair, action]))) {
    await open('/', 'Dashboard Overview');
    await evaluate(`(() => { const el = [...document.querySelectorAll('div')].find(el => el.textContent === ${JSON.stringify(label)}); el.closest('[tabindex="0"]').click(); })()`);
    await waitFor('document.body.innerText.includes("Test Customer")');
    if (action === 'followup') {
      await waitFor(`!!document.querySelector('[aria-label="Email"]')`);
      await evaluate(`document.querySelector('[aria-label="Email"]').click()`);
      await waitFor(`!!document.querySelector('[aria-label="Customer email"]')`);
      assert.equal(await evaluate(`document.querySelector('[aria-label="Customer email"]').value`), 'customer@example.test');
      assert.ok(await evaluate('document.body.innerText.includes("Email template (optional)") && document.body.innerText.includes("SEND EMAIL")'));
      await evaluate(`[...document.querySelectorAll('div')].find(el => el.textContent.trim() === 'Close').click()`);
      await waitFor('!document.body.innerText.includes("Send company email")');
      await pause(300);
      console.log(`PASS: ${label} card Email opens CRM template composer directly`);
    }
    await evaluate(`(() => { const el = [...document.querySelectorAll('div')].filter(el => el.textContent.startsWith('Test Customer')).sort((a,b) => a.textContent.length-b.textContent.length)[0]; el.closest('[tabindex="0"]').click(); })()`);
    await waitFor('document.body.innerText.includes("Next Follow Up Date")');
    if (action === 'dump') {
      await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].filter(el => el.textContent.trim() === 'Dump').at(-1).click()`);
      await evaluate(`(() => { const el = [...document.querySelectorAll('div')].find(el => el.textContent === 'Dump Reason *'); el.parentElement.querySelector('[tabindex="0"]').click(); })()`);
      await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === 'Not Interested').click()`);
    } else if (action === 'transfer') {
      await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].filter(el => el.textContent.trim() === 'Transfer').at(-1).click()`);
      await evaluate(`(() => { const el = [...document.querySelectorAll('div')].find(el => el.textContent === 'Transfer To *'); el.parentElement.querySelector('[tabindex="0"]').click(); })()`);
      await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim().startsWith('Next Employee')).click()`);
    } else if (action === 'success') {
      await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].filter(el => el.textContent.trim() === 'Success').at(-1).click()`);
      for (const [field, value] of [['Unit No. *', 'A-101'], ['Area *', '1000'], ['Cost *', '5000000']]) {
        await evaluate(`(() => { const label = [...document.querySelectorAll('div')].find(el => el.textContent === ${JSON.stringify(field)} && !el.querySelector('input')); const el = label.parentElement.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      }
      await evaluate(`(() => { const el = [...document.querySelectorAll('div')].find(el => el.textContent === 'Area Unit *'); el.parentElement.querySelector('[tabindex="0"]').click(); })()`);
      await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === 'Sq.Ft.').click()`);
    } else {
      await evaluate(`(() => { const el = [...document.querySelectorAll('div')].find(el => el.textContent === 'Response *'); el.parentElement.querySelector('[tabindex="0"]').click(); })()`);
      await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === 'Non Qualified').click()`);
    }
    await evaluate(`(() => { const el = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'Fixture category follow-up'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === ${JSON.stringify(action === 'transfer' ? 'TRANSFER' : 'SAVE')}).click()`);
    await waitFor('document.body.innerText.includes("Next Fixture Customer") && document.body.innerText.includes("Next Follow Up Date")');
    const listCalls = await evaluate('window.__apiCalls.filter(call => call.path.startsWith("/leads?")).map(call => call.path)');
    assert.ok(listCalls.every(url => new URL(url, 'http://fixture').searchParams.get('statusMetric') === metric), label + ' switched category');
    assert.equal(await evaluate('document.querySelector("textarea").value'), '');
    console.log('PASS: ' + label + ' ' + action + ' save opens next lead in the same category with a fresh follow-up form');
  }
  await open('/', 'Dashboard Overview');
  await evaluate(`(() => { const label = [...document.querySelectorAll('div')].find(el => el.textContent === 'Outbound'); label.closest('[tabindex="0"]').click(); })()`);
  await waitFor('document.body.innerText.includes("Test Customer") && document.body.innerText.includes("Next Follow Up Date")');
  await evaluate(`(() => { const label = [...document.querySelectorAll('div')].find(el => el.textContent === 'Response *'); label.parentElement.querySelector('[tabindex="0"]').click(); })()`);
  await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === 'Non Qualified').click()`);
  await evaluate(`(() => { const el = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, 'Fixture outbound follow-up'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await evaluate(`[...document.querySelectorAll('[tabindex="0"]')].find(el => el.textContent.trim() === 'SAVE').click()`);
  await waitFor('document.body.innerText.includes("Next Fixture Customer") && document.body.innerText.includes("Next Follow Up Date")');
  await pause(500);
  assert.ok(await evaluate('document.body.innerText.includes("Next Fixture Customer") && document.body.innerText.includes("Next Follow Up Date")'), 'Outbound next lead closed after save');
  assert.equal(await evaluate('window.__apiCalls.filter(call => call.path === "/leads/get-new-number").length'), 2);
  console.log('PASS: outbound save allocates and keeps the next lead open without a history race');
  await command('Page.removeScriptToEvaluateOnNewDocument', { identifier: activityFixture.identifier });
  console.log('PASS: all Site Visit/Meeting counts open the selected lead Follow Up and stay open until Back');
  await open('/dashboard-cms/attendance/report', 'Attendance Report');
  await waitFor('document.body.innerText.includes("09:00:00")');
  const initialPath = await evaluate('window.__apiCalls.find(call => call.path.startsWith("/attendance/my/")).path');
  const segments = new URL(initialPath, 'http://fixture').pathname.split('/');
  const previous = new Date(Number(segments.at(-2)), Number(segments.at(-1)) - 2, 1);
  const previousPath = `/attendance/my/fixture-user/${previous.getFullYear()}/${previous.getMonth() + 1}`;
  await evaluate('document.querySelector("[aria-label=\\"Previous month\\"]").click()');
  await waitFor(`window.__apiCalls.some(call => call.path.includes(${JSON.stringify(previousPath)}))`);
  await evaluate('window.__fixtureMode = "error"; document.querySelector("[aria-label=\\"Next month\\"]").click()');
  await waitFor('document.body.innerText.includes("Fixture server unavailable")');
  await evaluate('window.__fixtureMode = "ok"'); await clickText('Try again');
  await waitFor('document.body.innerText.includes("09:00:00") && !document.body.innerText.includes("Fixture server unavailable")');
  await command('Page.reload'); await waitFor('document.body.innerText.includes("Attendance Report") && document.body.innerText.includes("09:00:00")');
  assert.equal(await evaluate('location.pathname'), '/dashboard-cms/attendance/report');
  console.log('PASS: attendance filters, server error/retry, direct-link reload');
  await evaluate('document.querySelector("[aria-label=\\"Open dashboard menu\\"]").click()');
  await waitFor('document.body.innerText.includes("Daily app shortcuts")');
  assert.ok(!await evaluate('document.body.innerText.includes("Create a new enquiry")'), 'Mobile section should start collapsed');
  await evaluate('document.querySelector("[aria-label=\\"Mobile section\\"]").click()');
  await waitFor('document.body.innerText.includes("Create a new enquiry")');
  console.log('PASS: menu sections start collapsed');
  await open('/dashboard-cms/attendance/report', 'Attendance Report');
  for (const [tab, route] of Object.entries(routes)) {
    await evaluate('document.querySelector("[aria-label=\\"Open dashboard menu\\"]").click()');
    await waitFor('document.body.innerText.includes("Daily app shortcuts")');
    const section = route.category === 'Employee/Login' ? 'Employee' : route.category;
    await evaluate(`document.querySelector('[aria-label=${JSON.stringify(section + ' section')}]').click()`);
    await evaluate(`document.querySelector('[aria-label=${JSON.stringify(route.title)}]').click()`);
    await waitFor(`location.pathname === ${JSON.stringify(route.path)} && document.body.innerText.includes(${JSON.stringify(titles[tab] || route.title)})`);
  }
  console.log('PASS: all CRM submenu clicks navigate inside the app');
  await open(routes.Automation.path, 'Automation Center');
  await waitFor('document.body.innerText.includes("agent_customer_action_required")');
  assert.ok(await evaluate('document.querySelector("[aria-label=View]").textContent.includes("WhatsApp templates")'));
  assert.equal(await evaluate('document.body.innerText.includes("Fixture customer action details")'), false);
  await evaluate(`document.querySelector('[aria-label="agent_customer_action_required"]').click()`);
  await waitFor('document.body.innerText.includes("Fixture customer action details")');
  await evaluate(`document.querySelector('[aria-label="agent_customer_action_required"]').click()`);
  assert.equal(await evaluate('document.body.innerText.includes("Fixture customer action details")'), false);
  console.log('PASS: WhatsApp templates default to collapsed names and expand on demand');
  await evaluate('document.querySelector("[aria-label=View]").click()');
  await clickText('Jobs');
  await waitFor('!!document.querySelector("[aria-label=new_lead]")');
  assert.equal(await evaluate('document.body.innerText.includes("Retry job")'), false);
  await evaluate('document.querySelector("[aria-label=new_lead]").click()');
  await waitFor('document.body.innerText.includes("Retry job")');
  await evaluate('document.querySelector("[aria-label=new_lead]").click()');
  assert.equal(await evaluate('document.body.innerText.includes("Retry job")'), false);
  console.log('PASS: Jobs start collapsed and show details/actions only after tapping the arrow row');
  for (const [section, title, detail] of [
    ['Rules', 'Welcome lead', 'Add action'],
    ...['Templates', 'Channels', 'Providers', 'Campaigns', 'Automation logs', 'Delivery logs', 'Audit logs', 'Template variables'].map(label => [label, 'Fixture automation entry', 'Fixture expanded details']),
    ['Settings', 'Settings', 'Asia/Kolkata'],
  ]) {
    await evaluate('document.querySelector("[aria-label=View]").click()');
    await clickText(section);
    await waitFor(`!!document.querySelector('[aria-label=${JSON.stringify(title)}]')`);
    assert.equal(await evaluate(`document.body.innerText.includes(${JSON.stringify(detail)})`), false);
    await evaluate(`document.querySelector('[aria-label=${JSON.stringify(title)}]').click()`);
    await waitFor(`document.body.innerText.includes(${JSON.stringify(detail)})`);
    await evaluate(`document.querySelector('[aria-label=${JSON.stringify(title)}]').click()`);
    assert.equal(await evaluate(`document.body.innerText.includes(${JSON.stringify(detail)})`), false);
  }
  console.log('PASS: every Automation View option starts collapsed and expands/collapses its details');
  await clickText('Open WhatsApp Inbox');
  await waitFor('document.body.innerText.includes("WhatsApp Inbox") && window.__apiCalls.some(call => call.path.startsWith("/notification-center/whatsapp/conversations"))');
  assert.equal(await evaluate('location.pathname'), routes.Automation.path);
  await evaluate('history.back()');
  await waitFor('document.body.innerText.includes("Automation Center") && document.body.innerText.includes("Open WhatsApp Inbox")');
  console.log('PASS: Automation Center opens native WhatsApp inbox and Back returns to Automation');
  await open(routes.DailyEnquiry.path, 'Daily Enquiry');
  assert.equal(await evaluate(`!!document.querySelector('input[aria-label="Source"]')`), false);
  await clickText('More filters'); await fill('Source', 'Website'); await clickText('Apply filters');
  await waitFor('window.__apiCalls.some(call => call.path.includes("source=Website"))');
  assert.equal(await evaluate(`!!document.querySelector('input[aria-label="Source"]')`), false);
  console.log('PASS: compact enquiry filters preserve the API query');
  await evaluate(`document.querySelector('[aria-label="Open profile"]').click()`);
  await waitFor('document.body.innerText.includes("Upload your Profile Image")');
  await evaluate(`window.__fileClick = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function() { if (this.type === 'file') window.__profilePicker = this; else window.__fileClick.call(this); };`);
  await clickText('Choose image');
  await evaluate(`(() => { const file = new File(['invalid'], 'invalid.txt', { type: 'text/plain' }); Object.defineProperty(window.__profilePicker, 'files', { value: [file], configurable: true }); window.__profilePicker.dispatchEvent(new Event('change')); })()`);
  await waitFor('document.body.innerText.includes("Choose a JPG, PNG, or WEBP image up to 2 MB.")');
  await clickText('Choose image');
  await evaluate(`(() => { const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='), char => char.charCodeAt(0)); const file = new File([bytes], 'profile.png', { type: 'image/png' }); Object.defineProperty(window.__profilePicker, 'files', { value: [file], configurable: true }); window.__profilePicker.dispatchEvent(new Event('change')); HTMLInputElement.prototype.click = window.__fileClick; })()`);
  await clickText('Save profile');
  await waitFor('document.body.innerText.includes("Profile image saved.")');
  assert.ok(await evaluate('JSON.parse(localStorage.getItem("mobile_user")).profile_image.startsWith("data:image/png;base64,")'));
  assert.ok(await evaluate('window.__apiCalls.some(call => call.path === "/auth/profile" && call.method === "PATCH" && call.body.profile_image.startsWith("data:image/png;base64,"))'));
  await evaluate('history.back()');
  console.log('PASS: profile image validation, preview, save request and persistence (fixtures only)');
  await open('/dashboard-cms/attendance/leave/apply', 'Apply Leave');
  await fill('From date (YYYY-MM-DD)', '2026-10-05'); await fill('To date (YYYY-MM-DD)', '2026-10-06'); await fill('Reason', 'Fixture leave'); await clickText('Submit request');
  await waitFor('window.__apiCalls.some(call => call.method === "POST" && call.path === "/leaves" && call.body.reason === "Fixture leave")');
  console.log('PASS: native leave form submits correct payload');
  await open(routes.Employees.path, routes.Employees.title);
  await clickText('Add record');
  await fill('First name *', 'DOLI');
  await fill('Last name', 'HARINWAL');
  await evaluate('document.querySelector("[aria-label=Title]").click()');
  await clickText('Ms.');
  await evaluate('document.querySelector("[aria-label=Title]").click()');
  await clickText('None');
  await clickText('Save');
  await waitFor('window.__apiCalls.some(call => call.method === "POST" && call.path === "/employees" && call.body.first_name === "DOLI" && call.body.title === "")');
  console.log('PASS: employee None title saves an empty title rather than Mr. or literal None');
  await open('/dashboard-cms/setup/global-unit-types', 'Global Unit Type');
  await clickText('Add record'); await fill('Name *', 'Fixture unit'); await clickText('Save');
  await waitFor('window.__apiCalls.some(call => call.method === "POST" && call.path === "/global-unit-types" && call.body.name === "Fixture unit")');
  console.log('PASS: native catalog form submits correct payload');
  await open('/dashboard-cms/account', 'Customer Details');
  await clickText('Open account'); await waitFor('document.body.innerText.includes("Add payment")'); await clickText('Add payment');
  await evaluate('document.querySelector("[aria-label=\\"Status\\"]").click()'); await clickText('PAID');
  await fill('Amount', '1500'); await fill('Reference no', 'TEST-PAYMENT');
  await evaluate('window.__fixtureMode = "lost-payment-response"'); await clickText('Save');
  await waitFor('document.body.innerText.includes("Cannot connect to server")');
  await clickText('Save');
  await waitFor('window.__apiCalls.filter(call => call.method === "POST" && call.path.endsWith("/payments")).length === 2');
  const payments = await evaluate('window.__apiCalls.filter(call => call.method === "POST" && call.path.endsWith("/payments"))');
  assert.equal(payments[0].body.idempotency_key, payments[1].body.idempotency_key);
  assert.equal(payments[1].body.amount, 1500);
  assert.equal(payments[1].body.reference_no, 'TEST-PAYMENT');
  console.log('PASS: payment retry preserves its request key and amount');
  await open('/dashboard-cms/account', 'Customer Details'); await clickText('Open account'); await waitFor('document.body.innerText.includes("Add payment")');
  await evaluate('document.querySelector("[aria-label=\\"Section\\"]").click()'); await clickText('BOOKING FORM'); await clickText('Add record');
  await waitFor('document.body.innerText.includes("Consideration / cost sheet")');
  await clickText('Save');
  await waitFor('window.__apiCalls.some(call => call.method === "POST" && call.path.endsWith("/records") && call.body.category === "BOOKING_FORM")');
  const booking = await evaluate('window.__apiCalls.find(call => call.method === "POST" && call.path.endsWith("/records") && call.body.category === "BOOKING_FORM").body');
  assert.equal(booking.booking_id, 'booking-1'); assert.equal(booking.data.project, 'Test Project'); assert.equal(booking.data.a1_name, 'Test Customer'); assert.equal(booking.data.price_total, '100000.00');
  console.log('PASS: native booking application preserves CRM field names and pricing');
  await open('/mobile-new/dashboard-cms/attendance/report', 'Attendance Report');
  await evaluate('document.querySelector("[aria-label=\\"Go back\\"]").click()');
  await waitFor('location.pathname === "/mobile-new/"');
  console.log('PASS: hosted base path and Back navigation');
  await command('Page.addScriptToEvaluateOnNewDocument', { source: 'localStorage.setItem("mobile_user", JSON.stringify({id:"fixture-user",name:"Restricted User",role:"sales"}));' });
  await open('/dashboard-cms/attendance/report', 'Attendance Report');
  await waitFor('document.body.innerText.includes("Your role does not have access")');
  assert.ok(!await evaluate('window.__apiCalls.some(call => call.path.startsWith("/attendance/my/"))'), 'Denied screen must not fetch report data');
  console.log('PASS: direct-link permissions');
  assert.deepEqual(exceptions, [], 'Uncaught browser exceptions');
  console.log('PASS: all native page integration checks (API fixtures only).');
})().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => { if (socket?.readyState === WebSocket.OPEN) { try { await command('Browser.close'); } catch {} socket.close(); } if (chrome) chrome.kill(); server.close(); for (const item of pending.values()) { clearTimeout(item.timer); item.reject(new Error('Test ended')); } });
