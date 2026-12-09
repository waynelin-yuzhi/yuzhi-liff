// 老闆 LINE 內收款本機測試（假 liff 物件＋假後端；Playwright 用系統已裝的 Chrome）。不連 LINE、不連後端。
// 用法：node bin/owner-billing-test.js [截圖資料夾]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.argv[2] || '';
// 禁字清單放在 repo 外（內部名稱不可進公開 repo）：預設 ~/_lab/migration/O1-前端禁字清單.txt，可用 OWNER_DENYLIST 指定
const DENYLIST = process.env.OWNER_DENYLIST || path.join(require('os').homedir(), '_lab', 'migration', 'O1-前端禁字清單.txt');
let skipped = 0;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'https://waynelin-yuzhi.github.io/yuzhi-liff/';
const ENGINE = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + '\n  got=' + JSON.stringify(a) + '\n  want=' + JSON.stringify(b)); }

function jwt(expSec) { const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return b({ alg: 'none' }) + '.' + b({ exp: expSec }) + '.sig'; }
const LIFF_STUB = (o) => `window.__t = { logins: 0 };
window.liff = {
  init: function () { return Promise.resolve(); },
  isInClient: function () { return true; },
  isLoggedIn: function () { return ${o.loggedIn !== false}; },
  login: function () { window.__t.logins++; }, logout: function () {},
  getIDToken: function () { return ${JSON.stringify(jwt(Math.floor(Date.now() / 1000) + 3600))}; },
  openWindow: function (o) { window.__opened = o && o.url; }
};`;

async function open(browser, page, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const st = { calls: [] };
  await ctx.route('**/*', async (route) => {
    const u = route.request().url();
    const p0 = u.split('?')[0];
    if (p0.indexOf(BASE) === 0) { let f = path.join(ROOT, p0.slice(BASE.length)); if (/\/$/.test(p0)) f = path.join(f, 'index.html'); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, contentType: /\.html$/.test(f) ? 'text/html; charset=utf-8' : (/\.json$/.test(f) ? 'application/json' : (/\.css$/.test(f) ? 'text/css' : 'application/javascript')), body: fs.readFileSync(f, 'utf8') }); return route.fulfill({ status: 404, body: '' }); }
    if (/static\.line-scdn\.net\/liff/.test(u)) return o.blockLiff ? route.abort('failed') : route.fulfill({ status: 200, contentType: 'application/javascript', body: LIFF_STUB(o) });
    if (p0 === ENGINE) {
      const action = new URL(u).searchParams.get('action'); let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      st.calls.push({ action, b, method: route.request().method() });
      const r = o.engine ? o.engine(action, b) : { ok: false, error: 'forbidden' };
      if (r.delay) await new Promise((res) => setTimeout(res, r.delay));
      if (r.abort) return route.abort('failed');
      return route.fulfill({ status: r.http || 200, contentType: r.raw !== undefined ? 'text/html' : 'application/json', headers: { 'access-control-allow-origin': '*' }, body: r.raw !== undefined ? r.raw : JSON.stringify(r.body || r) });
    }
    if (/script\.google\.com/.test(u)) { st.calls.push({ action: 'GAS', b: {} }); if (o.gasDelay) await new Promise((res) => setTimeout(res, o.gasDelay)); return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false}' }); }
    if (/^https:\/\/liff\.line\.me\//.test(u)) { st.nav = u; return route.fulfill({ status: 200, contentType: 'text/html', body: 'liff' }); }
    return route.fulfill({ status: 204, body: '' });
  });
  const pg = await ctx.newPage();
  if (o.clock) await pg.clock.install();
  await pg.goto(BASE + 'staff/' + page + (o.query || ''));
  if (o.clock) await pg.clock.runFor(1500);
  await pg.waitForTimeout(o.wait || 900);
  return { ctx, pg, st };
}
const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); } };
const textOf = (pg) => pg.evaluate(() => document.body.innerText);
const stores = (pg) => pg.evaluate(() => JSON.stringify([Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]), Object.keys(sessionStorage).map((k) => [k, sessionStorage.getItem(k)])]));
// 假資料：形狀照新平台收款回應（客戶名與金額都是假的）
const FAKE = { ok: true, today: '2026-12-09', month: '2026-12',
  totals: { openCount: 3, openAmount: 8500, overdueCount: 1, overdueAmount: 5000, notDueCount: 2, notDueAmount: 3500, monthCount: 3, monthBilled: 6500, monthPaid: 3000, monthUnpaid: 3500 },
  headline: '目前還有 8,500 元沒收（3 筆），其中 5,000 元已逾期（1 筆）；本月開立 6,500 元，已收 3,000 元。',
  items: [ { arId: 'AR-9001', client: '示範甲', outstanding: 5000, dueDate: '2026-11-16', overdueDays: 23, inTransit: false },
    { arId: 'AR-9002', client: '示範乙', outstanding: 2000, dueDate: '2026-12-09', overdueDays: 0, inTransit: true },
    { arId: 'AR-9003', client: '<b>示範丙</b>', outstanding: 1500, dueDate: '2026-12-20', overdueDays: -11, inTransit: false } ],
  more: 0, noDueDate: 0, dataAt: '資料到 12/09 18:00', stale: false, source: '新平台的帳務鏡像，舊系統剛改的可能晚幾分鐘', billingPage: 'https://example.test/billing' };
const eng = (over) => (action, b) => action === 'ownerBilling' ? (over ? over(b) : FAKE) : { ok: false, error: 'action_required' };
(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const hide = (pg) => pg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  try {
    // 1. 老闆：一句話總結、資料時間、兩塊數字、未收清單、開舊頁按鈕
    {
      const { ctx, pg, st } = await open(browser, 'owner-billing.html', { engine: eng() });
      const t = await textOf(pg);
      ok(t.includes(FAKE.headline), '1-1 頂端一句話');
      ok(/資料到 12\/09 18:00・新平台的帳務鏡像，舊系統剛改的可能晚幾分鐘/.test(t), '1-2 資料時間與來源');
      eq(await pg.$$eval('.num', (x) => x.map((e) => e.querySelector('.l').textContent + '=' + e.querySelector('.v').textContent)),
        ['未收合計=8,500 元', '已逾期=5,000 元', '還沒到期=3,500 元', '本月開立=6,500 元', '已收=3,000 元', '還沒收=3,500 元'], '1-3 兩塊數字');
      ok(/已逾期＋還沒到期＝未收合計/.test(t) && /已收＋還沒收＝本月開立/.test(t), '1-4 寫明加總關係');
      eq(await pg.$$eval('.ar', (x) => x.map((e) => [e.querySelector('.n').textContent, e.querySelector('.a').textContent, e.querySelector('.o').textContent])),
        [['示範甲', '5,000 元', '逾期 23 天'], ['示範乙 票據在途', '2,000 元', '今天到期'], ['<b>示範丙</b>', '1,500 元', '還有 11 天']], '1-5 未收清單：客戶、金額、逾期天數；HTML 照字面');
      ok(/到期 11\/16/.test(t), '1-6 到期日');
      eq(await pg.$$eval('.otabs a, .otabs span', (x) => x.map((e) => e.textContent)), ['收款', '核可', '排班', '工具'], '1-7 老闆分頁列');
      ok(/會跳出 LINE，用瀏覽器開/.test(t) && /開收款排程（開票、銷帳）/.test(t), '1-8 開票銷帳只給舊頁按鈕並標明跳出 LINE');
      eq(await pg.$$eval('button', (x) => x.map((b) => b.textContent).filter((s) => !/重新整理|開收款排程/.test(s))), [], '1-9 沒有銷帳、開票、改金額按鈕');
      ok(!/示範甲|5000/.test(await stores(pg)), '1-10 不存手機');
      ok(st.calls.length === 1 && st.calls[0].action === 'ownerBilling' && st.calls[0].b.idToken, '1-11 只打一次收款、憑證在內文');
      await shot(pg, 'o5-billing');
      await pg.click('#go'); await pg.waitForTimeout(200);
      eq(await pg.evaluate(() => window.__opened || null), 'https://example.test/billing', '1-12 舊頁用外部瀏覽器開');
      await ctx.close();
    }
    // 2. 鏡像可能落後、清單太長、確定沒有
    {
      const a = await open(browser, 'owner-billing.html', { engine: eng(() => Object.assign({}, FAKE, { stale: true, more: 12 })) });
      const t = await textOf(a.pg);
      ok(/超過 6 小時沒有更新，數字可能落後/.test(t) && /還有 12 筆沒列出/.test(t), '2-1 落後與太長都白話標示');
      await shot(a.pg, 'o5-billing-stale'); await a.ctx.close();
      const z = Object.assign({}, FAKE, { items: [], totals: Object.assign({}, FAKE.totals, { openCount: 0, openAmount: 0, overdueCount: 0, overdueAmount: 0, notDueCount: 0, notDueAmount: 0 }), headline: '目前沒有未收款；本月開立 6,500 元，已收 3,000 元。' });
      const b = await open(browser, 'owner-billing.html', { engine: eng(() => z) });
      ok(/目前沒有未收款。/.test(await textOf(b.pg)), '2-2 確定沒有'); await b.ctx.close();
    }
    // 3. 非老闆、讀不到、回應異常、網路錯、測試身分、逾時、清畫面
    {
      const a = await open(browser, 'owner-billing.html', { engine: () => ({ http: 403, body: { ok: false, error: 'forbidden' } }) });
      ok(/這頁只給 Wayne 看/.test(await textOf(a.pg)) && !(await a.pg.$('.otabs')), '3-1 非老闆'); await a.ctx.close();
      const b = await open(browser, 'owner-billing.html', { engine: () => ({ http: 500, body: { ok: false, error: 'db_error', detail: '收款資料讀不到，請稍後再試。' } }) });
      ok(/收款資料讀不到：收款資料讀不到/.test(await textOf(b.pg)) && /再試一次/.test(await textOf(b.pg)), '3-2 讀不到進錯誤卡'); await b.ctx.close();
      const c = await open(browser, 'owner-billing.html', { engine: eng(() => ({ ok: true, totals: null, items: [] })) });
      ok(/系統回應怪怪的/.test(await textOf(c.pg)) && !/目前沒有未收款/.test(await textOf(c.pg)), '3-3 回應異常'); await c.ctx.close();
      const c2 = await open(browser, 'owner-billing.html', { engine: eng(() => Object.assign({}, FAKE, { items: [null] })) });
      ok(/系統回應怪怪的/.test(await textOf(c2.pg)) && !/載入中/.test(await textOf(c2.pg)), '3-3b 清單有空項目不卡在讀取中'); await c2.ctx.close();
      const d = await open(browser, 'owner-billing.html', { engine: eng(() => ({ abort: true })) });
      ok(/連不上系統/.test(await textOf(d.pg)), '3-4 網路錯'); await d.ctx.close();
      const e = await open(browser, 'owner-billing.html', { engine: eng(), query: '?dev=1&devToken=test-token-for-ui' });
      ok(/測試身分不能看收款/.test(await textOf(e.pg)) && !e.st.calls.some((x) => x.action === 'ownerBilling'), '3-5 測試身分不要收款'); await e.ctx.close();
      const f = await open(browser, 'owner-billing.html', { engine: eng(() => Object.assign({ delay: 2500 }, FAKE)), clock: true });
      await f.pg.clock.fastForward(21000); await f.pg.waitForTimeout(300);
      ok(/收款資料讀不到：連不上系統/.test(await textOf(f.pg)), '3-6 約 20 秒逾時'); await f.ctx.close();
      const h = await open(browser, 'owner-billing.html', { engine: eng() });
      await hide(h.pg);
      ok(/畫面已清空/.test(await textOf(h.pg)) && !/示範甲/.test(await textOf(h.pg)), '3-7 切到背景清畫面'); await h.ctx.close();
    }
    // 4. 數字要是有限數字、加總要對得上；不符整包進錯誤卡（不可顯示成 0 元）
    {
      const T0 = FAKE.totals;
      const cases = [
        ['totals 缺欄位', Object.assign({}, FAKE, { totals: Object.assign({}, T0, { overdueAmount: undefined }) })],
        ['totals 是 null', Object.assign({}, FAKE, { totals: Object.assign({}, T0, { monthPaid: null }) })],
        ['totals 帶逗號字串', Object.assign({}, FAKE, { totals: Object.assign({}, T0, { openAmount: '8,500' }) })],
        ['已逾期加還沒到期對不上', Object.assign({}, FAKE, { totals: Object.assign({}, T0, { notDueAmount: 3000 }) })],
        ['筆數對不上', Object.assign({}, FAKE, { totals: Object.assign({}, T0, { overdueCount: 2 }) })],
        ['已收加還沒收對不上', Object.assign({}, FAKE, { totals: Object.assign({}, T0, { monthUnpaid: 3000 }) })],
        ['金額是 NaN 字串', Object.assign({}, FAKE, { totals: Object.assign({}, T0, { monthBilled: 'NaN' }) })],
        ['項目金額不是數字', Object.assign({}, FAKE, { items: [Object.assign({}, FAKE.items[0], { outstanding: '5,000' })] })],
        ['有到期日但天數不是數字', Object.assign({}, FAKE, { items: [Object.assign({}, FAKE.items[0], { overdueDays: 'x' })] })],
      ];
      for (const [name, body] of cases) {
        const { ctx, pg } = await open(browser, 'owner-billing.html', { engine: eng(() => body) });
        const t = await textOf(pg);
        ok(/收款資料讀不到：系統回應怪怪的/.test(t) && !/0 元/.test(t) && !(await pg.$('.num')), '4 ' + name + ' 進錯誤卡');
        await ctx.close();
      }
      const fine = Object.assign({}, FAKE, { items: [Object.assign({}, FAKE.items[0], { dueDate: '', overdueDays: null })] });
      const { ctx, pg } = await open(browser, 'owner-billing.html', { engine: eng(() => fine) });
      ok(/沒有到期日/.test(await pg.$eval('.ar', (e) => e.innerText)) && !/還有/.test(await pg.$eval('.ar', (e) => e.innerText)), '4 沒有到期日的文字');
      await ctx.close();
    }
  } finally { await browser.close(); }
  for (const f of ['staff/owner-billing.html', 'staff/owner.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ok(!new RegExp(['script\\.google\\.com', 'supabase\\.co', '\\?pa' + 'ge='].join('|')).test(src), f + ' 沒有內部網址');
    ok(!/U[0-9a-f]{32}|api[_-]?key|secret|eyJhbGci/i.test(src), f + ' 沒有帳號或金鑰字樣');
    ok(!/localStorage\.setItem|indexedDB/.test(src), f + ' 不存手機');
    ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src) && !/——|—/.test(src), f + ' 沒有 emoji 與破折號');
  }
  if (!fs.existsSync(DENYLIST)) { skipped++; console.log('SKIP 禁字：找不到 repo 外的禁字清單 ' + DENYLIST); }
  else {
    const deny = fs.readFileSync(DENYLIST, 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
    for (const f of ['staff/owner-billing.html', 'staff/owner.js', 'bin/owner-billing-test.js']) eq(deny.filter((w) => fs.readFileSync(path.join(ROOT, f), 'utf8').indexOf(w) >= 0), [], '禁字 ' + f);
  }
  console.log((fail ? 'FAIL' : 'PASS') + ' owner-billing：' + pass + ' 過、' + fail + ' 失敗' + (skipped ? '、' + skipped + ' 題略過（見上方 SKIP）' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
