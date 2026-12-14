// João's commissions (Randy, Dec 13): $1 per paid stall booking, per horse, in the month the money came in. Run: node tests/commissions.test.mjs
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const ROOT = path.resolve((await import('node:url')).fileURLToPath(new URL('.', import.meta.url)), '..');
const PORT = 5200 + Math.floor(Math.random() * 300), B = `http://localhost:${PORT}`, KEY = 'ops-test-key-0123456789abcdef', DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-ranch-'));
let fails = 0; const ok = (n, c, x = '') => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  ' + x)); if (!c) fails++; };
const waitFor = async (fn, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (_) {} await new Promise((r) => setTimeout(r, 200)); } return false; };
const env = { ...process.env, DATA_DIR: DATA, PORT: String(PORT), OPS_API_KEY: KEY, ADMIN_EMAIL: 'master@example.com', ADMIN_PASSWORD: 'master-pass-123', ADMIN_NAME: 'Master', ANTHROPIC_API_KEY: '', GMAIL_USER: '', RESEND_API_KEY: '' };
let log = ''; const start = () => { const s = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }); s.stdout.on('data', (d) => log += d); s.stderr.on('data', (d) => log += d); return s; };
const api = async (method, p, body) => { const r = await fetch(B + '/api/ranch' + p, { method, headers: { 'content-type': 'application/json', 'x-ops-key': KEY }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (_) {} return { status: r.status, j }; };
let srv = start();
if (!await waitFor(async () => (await fetch(B + '/api/ranch/ops/ping', { headers: { 'x-ops-key': KEY } })).ok)) { console.log('no start\n' + log); process.exit(1); }
srv.kill(); await new Promise((r) => setTimeout(r, 800));
// ---- a copy shaped like production
const f = path.join(DATA, 'ranch.json'), db = JSON.parse(fs.readFileSync(f, 'utf8'));
const st = db.stalls.map((s) => s.id);
const H = (id, name, ownerId, ours) => ({ id, name, ownerId, ours: !!ours, active: true, breed: '', notes: '', arrivedOn: '2026-10-28', stallId: '' });
db.users.push({ id: 'u_kelli', name: 'Kelli Fyles', email: 'kelli@example.com', role: 'owner', active: true }, { id: 'u_amanda', name: 'Amanda Strickland', email: 'a@example.com', role: 'owner', active: true });
db.horses.push(H('h_dek', 'DeKolta', 'u_amanda'), H('h_kow', 'Kowboy', 'u_kelli'), H('h_dor', 'Doris', 'u_kelli'), H('h_dior', 'Dior', '', true), H('h_hebe', 'Hebe', '', false));   // Hebe: the ranch's, but not flagged on the horse (as in production)
const S = (o) => ({ id: 'b_' + Math.random().toString(16).slice(2, 10), ref: 'WR' + Math.floor(Math.random() * 9000), status: 'confirmed', source: 'staff', kind: 'monthly', ours: false, horses: [], ponies: [], horseIds: [], care: 'full', parking: false, estimate: null, staffNote: '', createdBy: 'Jenna', createdAt: '2026-10-29T00:00:00Z', ...o });
db.bookings.push(
  S({ name: 'Amanda Strickland', stallIds: [st[1]], horses: ['DeKolta'], horseIds: ['h_dek'], from: '2026-10-28', to: null }),                                // ongoing: Nov, Dec
  S({ name: 'Kelli Fyles', stallIds: [st[6], st[7]], horses: ['Kowboy', 'Doris'], horseIds: ['h_kow', 'h_dor'], from: '2026-10-28', to: '2026-11-30' }),
  S({ name: 'Kelli Fyles', stallIds: [st[6]], horses: ['Kowboy'], horseIds: ['h_kow'], from: '2026-10-26', to: '2026-10-28', ours: true, createdBy: 'Barn sheet' }),   // barn sheet marked a client horse ours (production: Superstar): Kowboy still counts         // Nov
  S({ name: 'Kelli Fyles', stallIds: [st[20], st[21]], horses: ['Kowboy', 'Doris'], horseIds: ['h_kow', 'h_dor'], from: '2026-11-30', to: '2026-12-13' }),       // moved: Nov 30 (Nov again) + Dec
  S({ name: 'Jenna', stallIds: [st[13]], horses: ['Dior'], horseIds: ['h_dior'], from: '2026-10-28', to: '2026-11-30', ours: true }),                             // ours: no
  S({ name: '', stallIds: [st[14]], horses: ['Dior'], horseIds: [''], from: '2026-12-13', to: '2026-12-14', kind: 'nightly', source: 'ai' }),              // our horse on a nightly: no
  S({ name: 'Jenna', stallIds: [st[13]], horses: ['Hebe'], horseIds: ['h_hebe'], from: '2026-12-14', to: null, ours: true }),                           // ours from Dec 14
  S({ name: '', stallIds: [st[13]], horses: ['Hebe'], horseIds: ['h_hebe'], from: '2026-12-13', to: '2026-12-14', kind: 'nightly', source: 'ai' }),   // Dec 13 overnight, horse picked: no (production WR1047)
  S({ name: 'Chrysti Evans', stallIds: [st[12], st[13], st[14]], horses: ['', '', ''], from: '2026-12-01', to: '2026-12-13', kind: 'nightly', source: 'ai' }),   // NFR 3 stalls
  S({ name: 'Brittnee Steele', stallIds: [st[15], st[16]], horses: ['', ''], from: '2026-11-30', to: '2026-12-13', kind: 'nightly', source: 'ai' }),             // NFR 2 stalls, no payment
  S({ name: 'Reviewer', stallIds: [st[9]], from: '2026-11-05', to: '2026-11-06', kind: 'nightly', source: 'web', status: 'declined' }),                         // declined: no
  S({ name: '', stallIds: [st[3]], horses: [''], from: '2026-11-01', to: null, createdBy: 'Barn sheet' }),                                                        // placeholder: no
);
db.payments = db.payments || [];
db.payments.push({ id: 'p1', kind: 'event', status: 'paid', name: 'ChrystiEvans', amount: 2000, label: 'Deposit, Event boarding: NFR', createdAt: '2026-12-02T10:00:00Z', paidAt: '2026-12-03T18:00:00Z', key: 'k' },
  { id: 'p2', kind: 'reminder', status: 'paid', userId: 'u_kelli', name: 'Kelli Fyles', amount: 900, label: 'November board', createdAt: '2026-11-01T10:00:00Z', paidAt: '2026-11-05T18:00:00Z', key: 'k' },
  { id: 'p3', kind: 'event', status: 'open', name: 'Brittnee Steele', amount: 500, label: 'Deposit, Event boarding: NFR', createdAt: '2026-11-30T10:00:00Z', key: 'k' });
fs.writeFileSync(f, JSON.stringify(db));
srv = start();
await waitFor(async () => (await fetch(B + '/api/ranch/ops/ping', { headers: { 'x-ops-key': KEY } })).ok);
try {
  let r = await api('GET', '/admin/commissions?month=2026-11');
  const ids = (l) => l.map((x) => x.id);
  ok('November: Kelli’s November board is paid (Payments: “November board” on Nov 5) → $2 for 2 horses, moves between stalls counted once', r.status === 200 && r.j.confirmed.length === 1 && r.j.confirmed[0].who === 'Kelli Fyles' && r.j.confirmed[0].qty === 2 && r.j.confirmed[0].amount === 2 && r.j.confirmed[0].paidOn === '2026-11-05' && r.j.totals.confirmed === 2, JSON.stringify(r.j).slice(0, 900));
  ok('ours, placeholders and declined bookings don’t count', !JSON.stringify(r.j).match(/Dior|Hebe|Reviewer|Jenna/) && !r.j.pending.some((x) => x.who === 'Boarder' || x.who === 'Guest'), JSON.stringify(r.j.pending.map((x) => x.who + ' ' + x.label)));
  const pend = r.j.pending.map((x) => `${x.who}|${x.label}|${x.qty}`);
  ok('not paid yet: Amanda Nov + Dec, Kelli Dec, Brittnee’s 2-stall stay', pend.includes('Amanda Strickland|November 2026 board|1') && pend.includes('Amanda Strickland|December 2026 board|1') && pend.includes('Kelli Fyles|December 2026 board|2') && pend.some((x) => /^Brittnee Steele\|Stay 2026-11-30 to 2026-12-13.*\|2$/.test(x)) && r.j.pending.length === 4, JSON.stringify(pend));
  r = await api('GET', '/admin/commissions?month=2026-12');
  ok('December: Chrysti’s NFR stay paid Dec 3 (her event payment, name spelled without a space) → $3 for 3 stalls', r.j.confirmed.length === 1 && r.j.confirmed[0].who === 'Chrysti Evans' && r.j.confirmed[0].amount === 3 && r.j.confirmed[0].paidOn === '2026-12-03', JSON.stringify(r.j.confirmed));
  // the office marks Amanda's November board paid on Dec 2: it counts in December (money in)
  const am = r.j.pending.find((x) => x.who === 'Amanda Strickland' && /November/.test(x.label));
  ok('a future day is refused', (await api('POST', '/admin/commissions/mark', { id: am.id, paidOn: '2099-01-01' })).status === 400);
  ok('the office marks Amanda’s November board paid on Dec 2', (await api('POST', '/admin/commissions/mark', { id: am.id, paidOn: '2026-12-02' })).status === 200);
  r = await api('GET', '/admin/commissions?month=2026-12');
  ok('…it counts in December, the month the money came in: $4 in December', r.j.confirmed.length === 2 && r.j.totals.confirmed === 4 && r.j.confirmed.some((x) => x.id === am.id && /marked by/.test(x.source)), JSON.stringify(r.j.totals));
  // payout to João
  r = await api('POST', '/admin/commissions/payout', { ids: [am.id], paidOn: '2026-12-15' });
  ok('the office marks it paid to João', r.status === 200 && r.j.added === 1);
  ok('paying it again is skipped', (await api('POST', '/admin/commissions/payout', { ids: [am.id] })).j.skipped.length === 1);
  ok('its paid mark can’t be taken off while it is paid to João', (await api('POST', '/admin/commissions/mark', { id: am.id, undo: true })).status === 409);
  r = await api('GET', '/admin/commissions?month=2026-12');
  ok('December: $3 to pay, $1 paid; all months unpaid $5 (Nov $2 + Dec $3)', r.j.totals.confirmed === 3 && r.j.totals.paid === 1 && r.j.paid.length === 1 && r.j.totals.unpaidAll === 5 && r.j.months.length === 2, JSON.stringify([r.j.totals, r.j.months]));
  ok('undo the payout → back to confirmed', (await api('POST', '/admin/commissions/payout', { ids: [am.id], undo: true })).j.undone === 1 && (await api('GET', '/admin/commissions?month=2026-12')).j.totals.confirmed === 4);
  ok('a pending one can’t be paid to João', (await api('POST', '/admin/commissions/payout', { ids: [r.j.pending[0].id] })).j.skipped.length === 1);
  // it survives a restart (kept in ranch.json)
  srv.kill(); await new Promise((x) => setTimeout(x, 800)); srv = start(); await waitFor(async () => (await fetch(B + '/api/ranch/ops/ping', { headers: { 'x-ops-key': KEY } })).ok);
  ok('the marks are kept after a restart', (await api('GET', '/admin/commissions?month=2026-12')).j.totals.confirmed === 4);
  // a ranch hand can't see it
  const hand = await api('POST', '/admin/users/bulk', { lines: 'Hand Person, hand@example.com, 702-555-0100, ranch hand' });
  ok('(setup) a ranch hand', hand.status === 200 || hand.status === 201, JSON.stringify(hand.j).slice(0, 200));
  const src = fs.readFileSync(path.join(ROOT, 'public/app/app.js'), 'utf8');
  ok('the app has the view, the office home tile, CSV and pay-João buttons', /async function commissionsView/.test(src) && /#\/commissions'\)\) return commissionsView/.test(src) && /p === 'office'\) body \+= feature\(\{ href: '#\/commissions'/.test(src) && /cm-csv/.test(src) && /commissions\/payout/.test(src));
  // ---- in a real browser, as the master (office)
  const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (fs.existsSync(CHROME)) {
    const DBG = PORT + 1000, PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'wr-chrome-'));
    const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', `--remote-debugging-port=${DBG}`, `--user-data-dir=${PROFILE}`, '--window-size=420,900', 'about:blank'], { stdio: 'ignore' });
    let tab = null; await waitFor(async () => { tab = (await (await fetch(`http://127.0.0.1:${DBG}/json/list`)).json()).find((x) => x.type === 'page'); return !!tab; });
    const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let seq = 0; const pend = new Map();
    ws.onmessage = (e) => { const x = JSON.parse(e.data); if (x.id && pend.has(x.id)) { pend.get(x.id)(x); pend.delete(x.id); } if (x.method === 'Page.javascriptDialogOpening') ws.send(JSON.stringify({ id: ++seq, method: 'Page.handleJavaScriptDialog', params: { accept: true } })); };
    const cdp = (method, params = {}) => new Promise((r) => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
    const js = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
    await cdp('Page.enable'); await cdp('Runtime.enable');
    await cdp('Page.navigate', { url: B + '/' }); await new Promise((r) => setTimeout(r, 1000));
    const li = await js(`fetch('/api/ranch/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'master@example.com', password: 'master-pass-123' }) }).then((r) => r.status)`);
    ok('(browser) master signs in', li === 200, String(li));
    await cdp('Page.navigate', { url: B + '/#/home' }); await js('location.reload(); true');
    ok('home shows “João’s commissions” for the office', await waitFor(async () => await js(`/João’s commissions/.test(document.body.innerText)`), 15000), await js(`document.body.innerText.slice(0, 300)`));
    await cdp('Page.navigate', { url: B + '/#/commissions?month=2026-11' }); await js(`location.reload(); true`);
    ok('the November view: $2 to pay, Kelli’s 2 horses, and the not-paid list', await waitFor(async () => await js(`(() => { const t = document.body.innerText; return /November 2026:\\s*\\$2\\.00 to pay João/.test(t) && /Kelli Fyles/.test(t) && /Kowboy/.test(t) && /Not paid yet \\(any month\\)/i.test(t) && /Brittnee Steele/.test(t); })()`), 15000), await js(`document.body.innerText.slice(0, 1200)`));
    await js(`(() => { const b = [...document.querySelectorAll('[data-cm=mark]')].find((x) => x.closest('article').innerText.includes('Brittnee')); const d = b.closest('article').querySelector('.cm-day'); d.value = '2026-11-30'; b.click(); return true; })()`);
    ok('…“Paid on this day” on Brittnee’s stay moves $2 into November (now $4)', await waitFor(async () => await js(`/November 2026:\\s*\\$4\\.00 to pay João/.test(document.body.innerText)`), 10000), await js(`document.body.innerText.slice(0, 500)`));
    await js(`document.querySelectorAll('.cm-pick').forEach((x) => { x.checked = true; x.dispatchEvent(new Event('change')); }); document.getElementById('cm-pay').click(); true`);
    ok('…pick all and “Mark picked as paid to João”: $4 already paid', await waitFor(async () => await js(`/\\$0\\.00 to pay João · \\$4\\.00 already paid/.test(document.body.innerText)`), 10000), await js(`document.body.innerText.slice(0, 500)`));
    ws.close(); chrome.kill(); try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch (_) {}
  } else console.log('SKIP browser');
  ok('no server errors', !/TypeError|ReferenceError/.test(log), log.slice(-600));
} catch (e) { ok('no exception', false, e.stack); }
srv.kill(); try { fs.rmSync(DATA, { recursive: true, force: true }); } catch (_) {}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS'); process.exit(fails ? 1 : 0);
