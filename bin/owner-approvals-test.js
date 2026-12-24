// 老闆 LINE 內核可清單本機測試（假 liff 物件＋假後端；Playwright 用系統已裝的 Chrome）。不連 LINE、不連後端。
// 用法：node bin/owner-approvals-test.js [截圖資料夾]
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

// 假資料（不含真實客戶內容）：形狀照新平台唯讀清單
const H = 'c3'.repeat(16);
const FAKE = {
  ok: true,
  pending: [
    { id: 'AP-9101', ts: '2026-12-09 14:20', from: '客服站', type: '文字稿', title: '示範花店 回覆稿 需你定', status: '待核可', open: 'page', sendTo: { name: '王小姐', clientShort: '示範花店', kind: '個人' }, hasRecipient: true, sendAt: '2026-12-11 10:30', preview: '您好，週五下午可以到場，請問三點方便嗎？', previewMax: 200, context: '示範花店 既有養護客戶' },
    { id: 'AP-9102', ts: '2026-12-09 14:22', from: '開票', type: '一般', title: '示範公司 開立發票 需你定', status: '待核可', open: 'page', execLabel: '開立電子發票' },
    { id: 'AP-9103', ts: '2026-12-09 14:25', from: '客服站', type: '文字稿', title: '示範診所 回覆稿', status: '待核可', open: 'page', hasRecipient: true, preview: '您好' },
    { id: 'AP-9104', ts: '2026-12-09 14:30', from: '員工排班', type: '一般', title: '示範員工 12 月班表 需你定', status: '待核可', open: 'schedule', reviewUrl: 'https://liff.line.me/2010719321-ArHcF3Kx/schedule.html?ym=2026-12' },
    { id: 'AP-9105', ts: '2026-12-09 14:31', from: '剪輯師', type: '影片', title: '<img src=x onerror="window.__xss=1"> 示範影片', status: '待核可', open: 'page' }
  ],
  recent: [{ id: 'AP-9001', ts: '2026-12-08 10:00', from: '客服站', type: '文字稿', title: '示範診所 回覆稿', status: '已核可', lineSent: true, sentAt: '2026-12-08 10:05', decidedAt: '2026-12-08 10:04' }]
};
function jwt(expSec) { const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return b({ alg: 'none' }) + '.' + b({ exp: expSec }) + '.sig'; }
const LIFF_STUB = (o) => `window.__t = { logins: 0 };
window.liff = {
  init: function () { return Promise.resolve(); },
  isInClient: function () { return true; },
  isLoggedIn: function () { return ${o.loggedIn !== false}; },
  login: function () { window.__t.logins++; }, logout: function () {},
  getIDToken: function () { return ${JSON.stringify(jwt(Math.floor(Date.now() / 1000) + 3600))}; },
  openWindow: function () {}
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
const GOOD_URL = BASE + 'approve/?h=' + H + '&from=owner';
const ownerEngine = (link) => (action, b) => {
  if (action === 'ownerApprovals') return FAKE;
  if (action === 'ownerApprovalLink') return link ? link(b) : { ok: true, url: GOOD_URL };
  return { ok: false, error: 'action_required' };
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const hide = (pg) => pg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  const show = (pg) => pg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  const listN = (pg) => pg.$$eval('.it', (x) => x.length);
  try {
    // 1. 擋掉 LIFF 腳本：顯示錯誤、完全不打後端、畫面沒有任何核可資料
    {
      const { ctx, pg, st } = await open(browser, 'owner-approvals.html', { blockLiff: true, engine: ownerEngine() });
      const t = await textOf(pg);
      ok(/LIFF SDK 載入失敗/.test(t), '1-1 擋掉 LIFF 顯示錯誤');
      eq(st.calls.filter((c) => c.action !== 'GAS').length, 0, '1-2 沒打後端');
      ok(!/AP-9/.test(t), '1-3 畫面沒有核可資料');
      await shot(pg, '1-liff-blocked'); await ctx.close();
    }
    // 2. 沒登入：轉去 LINE 登入、不打後端
    {
      const { ctx, pg, st } = await open(browser, 'owner-approvals.html', { loggedIn: false, engine: ownerEngine() });
      eq(await pg.evaluate(() => window.__t.logins), 1, '2-1 轉去 LINE 登入');
      eq(st.calls.length, 0, '2-2 沒打後端');
      await ctx.close();
    }
    // 3. 不是老闆
    {
      const { ctx, pg, st } = await open(browser, 'owner-approvals.html', { engine: () => ({ http: 403, body: { ok: false, error: 'forbidden', detail: '這頁只給 Wayne 看。' } }) });
      const t = await textOf(pg);
      ok(/這頁只給 Wayne 看/.test(t), '3-1 非老闆訊息');
      eq(await pg.$$eval('.otabs', (x) => x.length), 0, '3-2 沒有老闆分頁列');
      eq(st.calls.map((c) => c.action), ['ownerApprovals'], '3-3 只打新平台一次，不退回舊系統');
      ok(st.calls[0].method === 'POST' && typeof st.calls[0].b.idToken === 'string' && st.calls[0].b.idToken.length > 10, '3-4 POST、憑證在內文');
      await shot(pg, '3-not-owner'); await ctx.close();
    }
    // 4. 還沒開通
    {
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: () => ({ http: 403, body: { ok: false, error: 'not_ready' } }) });
      ok(/老闆頁還在設定中/.test(await textOf(pg)), '4-1 還沒開通訊息');
      await ctx.close();
    }
    // 5. 老闆：唯讀清單、每件一顆主要按鈕、資料不進手機、跳脫
    {
      const { ctx, pg, st } = await open(browser, 'owner-approvals.html', { engine: ownerEngine() });
      const t = await textOf(pg);
      ok(/待核可 5 件/.test(t), '5-1 清單標題');
      eq(await pg.$$eval('.otabs a, .otabs span', (x) => x.map((e) => e.textContent)), ['收款', '核可', '排班', '工具'], '5-2 老闆分頁列');
      const r1 = await pg.$eval('.it[data-id="AP-9101"]', (e) => e.innerText);
      ok(/送給：王小姐（示範花店・個人）/.test(r1) && /排程 2026-12-11 10:30 送出/.test(r1), '5-3 送給誰與排程時間');
      ok(/內文預覽（前 200 字，完整內容請開核可頁）/.test(r1), '5-4 預覽有標明');
      ok(/收件對象請看完整核可頁/.test(await pg.$eval('.it[data-id="AP-9103"]', (e) => e.innerText)), '5-5 查不到名稱時請看完整核可頁');
      ok(/核可後會：開立電子發票/.test(await pg.$eval('.it[data-id="AP-9102"]', (e) => e.innerText)), '5-6 白話動作標籤');
      eq(await pg.$eval('.it[data-id="AP-9104"] a', (a) => [a.textContent, a.getAttribute('href')]), ['開排班審核頁', 'https://liff.line.me/2010719321-ArHcF3Kx/schedule.html?ym=2026-12'], '5-7 排班件開排班審核頁');
      eq(await pg.$$eval('.it [data-act=page]', (x) => x.length), 4, '5-8 其他每件一顆開核可頁');
      eq(await pg.$$eval('.it button, .it a', (x) => x.map((e) => e.textContent).filter((t2) => !/開核可頁|開排班審核頁/.test(t2))), [], '5-9 沒有核可、退回、略過這類按鈕');
      eq(await pg.evaluate(() => window.__xss || 0), 0, '5-10 標題有 HTML 也不會執行');
      ok(!/AP-9/.test(await stores(pg)), '5-11 核可資料沒存進手機');
      ok(!st.calls.some((c) => c.action === 'GAS'), '5-12 沒打舊系統');
      await shot(pg, '5-owner-list');
      await pg.click('[data-act=page] >> nth=0'); await pg.waitForTimeout(600);
      ok(new RegExp('/approve/\\?h=' + H + '&from=owner$').test(pg.url()), '5-13 開核可頁在同一個視窗導到核可頁');
      eq(st.calls.filter((c) => c.action === 'ownerApprovalLink').map((c) => c.b.id), ['AP-9101'], '5-14 只帶件號要連結');
      await ctx.close();
    }
    // 6. 要連結失敗：顯示後端白話；網址不對顯示錯誤、不導
    for (const [name, link, want] of [
      ['未部署', () => ({ ok: false, error: 'link_not_deployed', detail: '舊系統還沒支援從這裡開，請先從聊天室那張卡開完整核可頁。' }), /舊系統還沒支援從這裡開/],
      ['金鑰不夠', () => ({ ok: false, error: 'link_key_insufficient', detail: '請先從聊天室那張卡開完整核可頁。' }), /請先從聊天室那張卡開/],
      ['非待核可', () => ({ ok: false, error: 'not_pending', detail: '這件已經不是待核可了，請重新整理清單。' }), /已經不是待核可/],
      ['網址不對', () => ({ ok: true, url: 'https://evil.test/yuzhi-liff/approve/?from=owner' }), /連結不對/],
      ['少 from', () => ({ ok: true, url: BASE + 'approve/?h=' + H }), /連結不對/],
      ['網路錯', () => ({ abort: true }), /連不上系統/],
    ]) {
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: ownerEngine(link) });
      await pg.click('.it[data-id="AP-9101"] [data-act=page]'); await pg.waitForTimeout(500);
      ok(/owner-approvals\.html/.test(pg.url()) && want.test(await pg.$eval('.it[data-id="AP-9101"]', (e) => e.innerText)), '6 ' + name);
      await ctx.close();
    }
    // 7. 閒置 5 分鐘清畫面；閒置當下有清單請求在途也不畫回；重新載入後閒置計時照常
    {
      let slow = false;
      const eng = (action, b) => { const r = ownerEngine()(action, b); return action === 'ownerApprovals' && slow ? Object.assign({ delay: 1500 }, r) : r; };
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: eng, clock: true });
      ok((await listN(pg)) > 0, '7-1 開頁有清單');
      slow = true; await pg.click('#rl');
      await pg.clock.fastForward('05:05');
      ok(/5 分鐘沒有操作，畫面已清空/.test(await textOf(pg)) && (await listN(pg)) === 0, '7-2 閒置清掉');
      await shot(pg, '7-idle-cleared');
      await pg.waitForTimeout(2200); await pg.clock.runFor(100);
      eq(await listN(pg), 0, '7-3 在途的清單回來也不畫回');
      slow = false; await pg.click('#o-reload'); await pg.waitForTimeout(500); await pg.clock.runFor(100);
      ok((await listN(pg)) > 0, '7-4 按重新載入回來');
      await pg.clock.fastForward('05:05');
      ok(/5 分鐘沒有操作/.test(await textOf(pg)) && (await listN(pg)) === 0, '7-5 重新載入之後閒置計時照常');
      await ctx.close();
    }
    // 8. 切到背景清畫面、回來重載
    {
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: ownerEngine() });
      await hide(pg);
      const t = await textOf(pg);
      ok(/畫面已清空/.test(t) && !/示範/.test(t) && (await listN(pg)) === 0, '8-1 切到背景清掉畫面資料');
      await show(pg); await pg.waitForTimeout(500);
      ok((await listN(pg)) > 0, '8-2 回來重新載入');
      await ctx.close();
    }
    // 9. 清單載入失敗：錯誤卡一直留著，下次成功才回清單
    {
      let fail = false;
      const eng = (action, b) => action === 'ownerApprovals' && fail ? { http: 500, body: { ok: false, error: 'db_error' } } : ownerEngine()(action, b);
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: eng });
      fail = true; await pg.click('#rl'); await pg.waitForTimeout(400);
      ok(/清單沒有更新成功/.test(await textOf(pg)) && /再試一次/.test(await textOf(pg)) && (await listN(pg)) === 0, '9-1 錯誤卡、舊清單不留著假裝最新');
      fail = false; await pg.click('#rl2'); await pg.waitForTimeout(400);
      ok((await listN(pg)) > 0 && !/清單沒有更新成功/.test(await textOf(pg)), '9-2 再試成功回清單');
      await ctx.close();
    }
    // 10. 兩個清單載入同時在途：只處理最後一次發出的
    {
      let n = 0;
      const older = JSON.parse(JSON.stringify(FAKE)); older.pending = [Object.assign({}, FAKE.pending[0], { id: 'AP-9999', title: '舊的那次' })];
      const eng = (action, b) => { if (action !== 'ownerApprovals') return ownerEngine()(action, b); n++; return n === 2 ? Object.assign({ delay: 1500 }, older) : FAKE; };
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: eng });
      await pg.click('#rl'); await pg.waitForTimeout(100); await pg.click('#rl');
      await pg.waitForTimeout(2000);
      ok(!/舊的那次/.test(await textOf(pg)) && /AP-9101/.test(await textOf(pg)), '10-1 先發出、晚回來的舊結果被丟掉');
      await ctx.close();
    }
    // 11. 搜尋與分頁
    {
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: ownerEngine() });
      await pg.fill('#q', '開立發票'); await pg.waitForTimeout(100);
      eq(await pg.$$eval('.it', (x) => x.map((e) => e.getAttribute('data-id'))), ['AP-9102'], '11-1 搜尋');
      await pg.fill('#q', ''); await pg.click('.flt button[data-v=recent]');
      ok(/已送給客戶 12-08 10:05/.test(await textOf(pg)), '11-2 最近結果分頁');
      await ctx.close();
    }
    // 12. 排班總覽：老闆看得到分頁列；非老闆沒有
    {
      const ov = { ok: true, ym: '2026-12', today: '2026-12-09', emps: {}, rows: [], status: [], holidays: {}, sites: [] };
      const a = await open(browser, 'admin-schedule.html', { engine: (action) => action === 'staffSchedOverview' ? ov : { ok: false }, gasDelay: 3000 });
      eq(await a.pg.$$eval('.otabs span.on', (x) => x.map((e) => e.textContent)), ['排班'], '12-1 老闆在排班頁看得到分頁列');
      await a.ctx.close();
      const b = await open(browser, 'admin-schedule.html', { engine: () => ({ http: 403, body: { ok: false, error: 'forbidden' } }) });
      eq(await b.pg.$$eval('.otabs', (x) => x.length), 0, '12-2 非老闆沒有分頁列');
      await b.ctx.close();
    }
    // 15. 請求逾時（約 20 秒）：清單進錯誤卡、開核可頁顯示連不上；已有清單時按重新整理有載入中
    {
      let slow = false;
      const eng = (action, b) => { const r = ownerEngine()(action, b); return slow ? Object.assign({ delay: 2500 }, r) : r; };
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: eng, clock: true });
      slow = true; await pg.click('#rl'); await pg.waitForTimeout(100);
      eq(await pg.$eval('#rl', (b) => [b.textContent, b.disabled]), ['更新中…', true], '15-1 已有清單時按重新整理有載入中');
      await pg.clock.fastForward(21000); await pg.waitForTimeout(300);
      ok(/清單沒有更新成功：連不上系統/.test(await textOf(pg)) && (await listN(pg)) === 0, '15-2 清單逾時進錯誤卡');
      await pg.waitForTimeout(2600); await pg.clock.runFor(100);
      ok(/清單沒有更新成功/.test(await textOf(pg)), '15-3 晚到的回應不會蓋掉錯誤卡');
      await ctx.close();
      const o2 = await open(browser, 'owner-approvals.html', { engine: ownerEngine(() => ({ delay: 2500, ok: true, url: GOOD_URL })), clock: true });
      await o2.pg.click('.it[data-id="AP-9101"] [data-act=page]'); await o2.pg.waitForTimeout(100);
      await o2.pg.clock.fastForward(21000); await o2.pg.waitForTimeout(300);
      ok(/連不上系統/.test(await o2.pg.$eval('.it[data-id="AP-9101"]', (e) => e.innerText)) && /owner-approvals\.html/.test(o2.pg.url()), '15-4 開核可頁逾時顯示連不上、不導走');
      await o2.ctx.close();
    }
    // 16. 測試身分：只能看清單，開核可頁按鈕停用並標示，不會去要連結
    {
      const { ctx, pg, st } = await open(browser, 'owner-approvals.html', { engine: ownerEngine(), query: '?dev=1&devToken=test-token-for-ui' });
      ok((await listN(pg)) > 0 && st.calls.some((c) => c.action === 'ownerApprovals' && c.b.devToken === 'test-token-for-ui'), '16-1 測試身分讀得到清單');
      eq(await pg.$$eval('.it[data-id="AP-9101"] button', (x) => x.map((b) => [b.textContent, b.disabled])), [['開核可頁', true]], '16-2 開核可頁按鈕停用');
      ok(/測試身分不能開核可頁/.test(await pg.$eval('.it[data-id="AP-9101"]', (e) => e.innerText)), '16-3 標示測試身分不能開核可頁');
      await pg.click('.it[data-id="AP-9101"] button', { force: true }).catch(() => {}); await pg.waitForTimeout(300);
      ok(!st.calls.some((c) => c.action === 'ownerApprovalLink'), '16-4 沒有去要連結');
      ok(/開排班審核頁/.test(await pg.$eval('.it[data-id="AP-9104"]', (e) => e.innerText)), '16-5 排班審核頁連結照常（那頁自己要 LINE 登入）');
      await ctx.close();
    }
    // 17. 排班審核頁連結要檢查網址：不符合或沒有值就不畫按鈕
    {
      const f = JSON.parse(JSON.stringify(FAKE));
      f.pending.push({ id: 'AP-9201', ts: '2026-12-09 15:00', from: '員工排班', type: '一般', title: '假排班頁', status: '待核可', open: 'schedule', reviewUrl: 'https://evil.test/x/schedule.html' });
      f.pending.push({ id: 'AP-9202', ts: '2026-12-09 15:01', from: '員工排班', type: '一般', title: '空排班頁', status: '待核可', open: 'schedule', reviewUrl: '' });
      f.pending.push({ id: 'AP-9203', ts: '2026-12-09 15:02', from: '員工排班', type: '一般', title: '腳本排班頁', status: '待核可', open: 'schedule', reviewUrl: 'javascript:alert(1)' });
      f.pending.push({ id: 'AP-9205', ts: '2026-12-09 15:03', from: '員工排班', type: '一般', title: '別的 LIFF 排班頁', status: '待核可', open: 'schedule', reviewUrl: 'https://liff.line.me/1234567890-Other/schedule.html' });
      f.pending.push({ id: 'AP-9206', ts: '2026-12-09 15:04', from: '員工排班', type: '一般', title: '換身分排班頁', status: '待核可', open: 'schedule', reviewUrl: 'https://liff.line.me/2010719321-ArHcF3Kx/schedule.html?ym=2026-12&dev=1&devToken=X1' });
      f.pending.push({ id: 'AP-9207', ts: '2026-12-09 15:05', from: '員工排班', type: '一般', title: '換身分排班頁二', status: '待核可', open: 'schedule', reviewUrl: 'https://liff.line.me/2010719321-ArHcF3Kx/schedule.html#DevToken=X1' });
      // 17-4 起：換身分參數包在 liff.state 裡層、網址裡再包網址、大小寫與編碼變形（安全檢查第 10 條）
      const LF = 'https://liff.line.me/2010719321-ArHcF3Kx/', SP = BASE + 'staff/schedule.html', enc = encodeURIComponent;
      const wrapped = [
        ['AP-9211', LF + 'schedule.html?liff.state=' + enc('?dev=1&devToken=X')],
        ['AP-9212', SP + '?liff.state=' + enc('?dev=1&devToken=X')],
        ['AP-9213', LF + '?liff.state=' + enc('/schedule.html?ym=2026-12&devToken=X')],
        ['AP-9214', LF + '?liff.state=' + enc('/schedule.html?liff.state=' + enc('/schedule.html?DEV=1'))],
        ['AP-9215', LF + '?LIFF.STATE=' + enc('/schedule.html?DevToken=X')],
        ['AP-9216', LF + '?liff.state=' + enc(enc('/schedule.html?dev=1'))],
        ['AP-9217', LF + 'schedule.html?liff.state=' + enc('//evil.example.com')],
        ['AP-9218', LF + 'schedule.html?back=' + enc('https://evil.example.com/')],
        ['AP-9219', SP + '?next=' + enc(LF + 'schedule.html?dev=1')],
        ['AP-9220', LF + 'schedule.html?h=abc'],
        ['AP-9221', LF + 'schedule.html?ym=2026-12#liff.state=' + enc('?dev=1')],
        ['AP-9222', LF + 'schedule.html?d%65v=1'],
        ['AP-9223', BASE + 'pdf-view.html?src=' + enc(SP)]
      ];
      wrapped.forEach(([id, u]) => f.pending.push({ id, ts: '2026-12-09 15:10', from: '員工排班', type: '一般', title: '包裝排班頁 ' + id, status: '待核可', open: 'schedule', reviewUrl: u }));
      f.pending.push({ id: 'AP-9230', ts: '2026-12-09 15:11', from: '員工排班', type: '一般', title: '本站排班頁', status: '待核可', open: 'schedule', reviewUrl: SP + '?ym=2026-12' });
      f.pending.push({ id: 'AP-9231', ts: '2026-12-09 15:12', from: '員工排班', type: '一般', title: '轉頁排班頁', status: '待核可', open: 'schedule', reviewUrl: LF + 'schedule.html?liff.state=' + enc('?ym=2026-12') });
      f.pending.push({ id: 'AP-9240', ts: '2026-12-09 15:13', from: '投稿方', type: '一般', title: '工具連結被擋', status: '待核可', linkBlocked: true });
      f.pending.push({ id: 'AP-9241', ts: '2026-12-09 15:14', from: '員工排班', type: '一般', title: '後台標擋下的排班頁', status: '待核可', open: 'schedule', reviewUrl: SP + '?ym=2026-12', linkBlocked: true });
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: (action, b) => action === 'ownerApprovals' ? f : ownerEngine()(action, b) });
      {
        const t40 = await pg.$eval('.it[data-id="AP-9240"]', (e) => e.innerText);
        ok(/附的連結沒通過檢查，已擋下。/.test(t40), '17-9 後台標了擋下的工具連結卡多寫一句已擋下');
        eq(await pg.$$eval('.it[data-id="AP-9240"] [data-act=page]', (x) => x.length), 1, '17-10 擋下的卡照樣給開核可頁');
        const t41 = await pg.$eval('.it[data-id="AP-9241"]', (e) => e.innerText);
        ok(/排班審核頁連結沒通過檢查，已擋下，請開核可頁處理/.test(t41) && !/聊天室/.test(t41), '17-11 後台標了擋下的排班卡寫明擋下、請開核可頁');
        eq(await pg.$$eval('.it[data-id="AP-9241"] a', (x) => x.length), 0, '17-12 後台標了擋下的排班卡不畫排班審核頁連結');
        ok(!/已擋下/.test(await pg.$eval('.it[data-id="AP-9101"]', (e) => e.innerText)), '17-13 一般卡不寫擋下');
      }
      for (const id of ['AP-9201', 'AP-9202', 'AP-9203', 'AP-9205', 'AP-9206', 'AP-9207'].concat(wrapped.map((w) => w[0]))) {
        eq(await pg.$$eval('.it[data-id="' + id + '"] a', (x) => x.length), 0, '17-1 ' + id + ' 不畫連結');
        const tx = await pg.$eval('.it[data-id="' + id + '"]', (e) => e.innerText);
        if (id === 'AP-9202') { ok(/排班審核頁請從聊天室那張卡開/.test(tx), '17-2 ' + id + ' 沒附連結照舊請從聊天室開'); continue; }
        ok(/排班審核頁連結沒通過檢查，已擋下，請開核可頁處理/.test(tx) && !/聊天室/.test(tx), '17-2 ' + id + ' 寫明連結被擋下、請開核可頁，不叫他去聊天室開');
        eq(await pg.$$eval('.it[data-id="' + id + '"] [data-act=page]', (x) => x.length), 1, '17-2b ' + id + ' 給開核可頁按鈕');
      }
      ok(!/附的連結沒通過檢查，已擋下。/.test(await pg.$eval('.it[data-id="AP-9104"]', (e) => e.innerText)), '17-3b 正確的排班頁不寫擋下');
      eq(await pg.$$eval('.it[data-id="AP-9104"] a', (x) => x.length), 1, '17-3 正確的 LIFF 排班頁照常');
      eq(await pg.$$eval('.it[data-id="AP-9230"] a', (x) => x.length), 1, '17-5 本站的排班頁照常');
      eq(await pg.$$eval('.it[data-id="AP-9231"] a', (x) => x.length), 1, '17-6 liff.state 裡層只帶月份照常');
      await ctx.close();
      // 17-7 排班鈕的白名單跟核可頁、核可中心清單是同一段，一字不差
      const blk = (fl) => { const t = fs.readFileSync(path.join(ROOT, fl), 'utf8'); const a = t.indexOf('  /* 工具連結白名單'), b = t.indexOf('    return u.href;\n  }\n', a); return a >= 0 && b > a ? t.slice(a, b) : 'missing:' + fl; };
      ok(blk('staff/owner-approvals.html') === blk('approve/index.html') && blk('staff/owner-approvals.html') === blk('admin/approvals/index.html'), '17-7 三頁的白名單一字不差');
      ok(!/function scheduleUrlOk/.test(fs.readFileSync(path.join(ROOT, 'staff/owner-approvals.html'), 'utf8').replace(blk('staff/owner-approvals.html'), '')), '17-8 這頁沒有另一份排班頁檢查');
    }
    // 18. 開核可頁的訊息：清單重畫後寫到新的那一列；那一件不見了就寫到頁面頂端
    {
      let gone = false;
      const f2 = JSON.parse(JSON.stringify(FAKE)); f2.pending = f2.pending.filter((x) => x.id !== 'AP-9101');
      const eng = (action, b) => {
        if (action === 'ownerApprovals') return gone ? f2 : FAKE;
        if (action === 'ownerApprovalLink') return { delay: 1200, ok: false, error: 'not_pending', detail: '這件已經不是待核可了，請重新整理清單。' };
        return ownerEngine()(action, b);
      };
      const a = await open(browser, 'owner-approvals.html', { engine: eng });
      await a.pg.click('.it[data-id="AP-9101"] [data-act=page]'); await a.pg.waitForTimeout(100);
      await a.pg.click('#rl'); await a.pg.waitForTimeout(1500);
      ok(/已經不是待核可/.test(await a.pg.$eval('.it[data-id="AP-9101"]', (e) => e.innerText)), '18-1 清單重畫後訊息寫到新的那一列');
      await a.ctx.close();
      const b2 = await open(browser, 'owner-approvals.html', { engine: eng });
      await b2.pg.click('.it[data-id="AP-9101"] [data-act=page]'); await b2.pg.waitForTimeout(100);
      gone = true; await b2.pg.click('#rl'); await b2.pg.waitForTimeout(1500);
      ok(/AP-9101[\s\S]*已經不是待核可了/.test(await b2.pg.$eval('#topmsg', (e) => e.innerText)), '18-2 那一件不見了就寫到頁面頂端');
      await b2.ctx.close();
    }
    // 19. 錯誤卡的再試一次也有載入中；回成功但清單不是陣列當成回應異常
    {
      let mode = 'ok';
      const eng = (action, b) => {
        if (action !== 'ownerApprovals') return ownerEngine()(action, b);
        if (mode === 'fail') return { http: 500, body: { ok: false, error: 'db_error' } };
        if (mode === 'slow') return Object.assign({ delay: 1500 }, FAKE);
        if (mode === 'weird') return { ok: true, pending: 'oops', recent: [] };
        return FAKE;
      };
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: eng });
      mode = 'fail'; await pg.click('#rl'); await pg.waitForTimeout(400);
      mode = 'slow'; await pg.click('#rl2'); await pg.waitForTimeout(100);
      eq(await pg.$eval('#rl2', (b) => [b.textContent, b.disabled]), ['更新中…', true], '19-1 再試一次顯示更新中並停用');
      await pg.waitForTimeout(1700);
      ok((await listN(pg)) > 0, '19-2 再試成功回清單');
      mode = 'weird'; await pg.click('#rl'); await pg.waitForTimeout(400);
      const t = await textOf(pg);
      ok(/清單沒有更新成功：系統回應怪怪的/.test(t) && !/目前沒有待處理的件/.test(t), '19-3 清單不是陣列進錯誤卡');
      await ctx.close();
    }
    // 20. 收件對象暫時查不到：頂端提示
    {
      const f = Object.assign({}, FAKE, { recipientLookupFailed: true });
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: (action, b) => action === 'ownerApprovals' ? f : ownerEngine()(action, b) });
      ok(/收件對象暫時查不到，送給誰請在完整核可頁確認/.test(await textOf(pg)), '20-1 顯示收件對象暫時查不到');
      await ctx.close();
      const n = await open(browser, 'owner-approvals.html', { engine: ownerEngine() });
      ok(!/收件對象暫時查不到/.test(await textOf(n.pg)), '20-2 平常不顯示');
      await n.ctx.close();
    }
    // 13. 完整核可頁帶 from=owner：回清單回到 LINE 內清單
    {
      const src = fs.readFileSync(path.join(ROOT, 'approve/index.html'), 'utf8');
      ok(src.includes("var LIST = FROM_OWNER ? 'https://liff.line.me/2010719321-ArHcF3Kx/owner-approvals.html'") && src.includes('回清單看下一張'), '13-1 核可頁 from=owner 回 LINE 清單');
    }
    // 20. 每張卡的處境（2026-12-24）：打不開的卡不給開核可頁、不算件數、排最後；掛太久與測試件講清楚
    {
      const HF = JSON.parse(JSON.stringify(FAKE));
      HF.pending = [
        { id: 'AP-9120', ts: '2026-12-08 15:58', from: '客服站', type: '文字稿', title: '示範主動聯繫稿', status: '待核可', open: 'page', hasRecipient: true, health: { kind: 'ghost', ageH: 380 } },
        { id: 'AP-9121', ts: '2026-12-21 10:00', from: '對帳', type: '一般', title: '示範對帳', status: '待核可', open: 'page', health: { kind: 'stale', ageH: 70 } },
        { id: 'AP-9122', ts: '2026-12-24 08:00', from: '投稿方', type: '一般', title: '[測試] 示範', status: '待核可', open: 'page', health: { kind: 'test', ageH: 1 } },
        { id: 'AP-9123', ts: '2026-12-24 06:00', from: '薪資', type: '一般', title: '示範薪資', status: '待核可', open: 'page', health: { kind: 'wait', ageH: 30, expireAt: '2026-12-25 10:00' } },
      ];
      const { ctx, pg } = await open(browser, 'owner-approvals.html', { engine: (a, b) => a === 'ownerApprovals' ? HF : ownerEngine()(a, b) });
      const t = await textOf(pg);
      ok(/待核可 2 件/.test(t), '20-1 打不開與測試件不算件數');
      const ids = await pg.$$eval('.it', (x) => x.map((e) => e.getAttribute('data-id')));
      eq(ids.slice(0, 4), ['AP-9123', 'AP-9121', 'AP-9122', 'AP-9120'], '20-2 正常的在前、掛太久、測試、打不開排最後');
      ok(!(await pg.$('.it[data-id="AP-9120"] [data-act=page]')), '20-3 打不開的卡不給開核可頁');
      const gt = await pg.$eval('.it[data-id="AP-9120"]', (e) => e.innerText);
      ok(/沒建完，打不開，不會送出任何東西；目前要請總管收掉/.test(gt) && /已掛 15 天 20 小時/.test(gt), '20-4 打不開的卡寫明原因與掛多久、要請總管收');
      ok(!/可以收掉|不用你處理/.test(gt), '20-4b 不寫那裡可以收掉（開關關著時沒有按鈕）');
      ok(/可能不用處理了/.test(await pg.$eval('.it[data-id="AP-9121"]', (e) => e.innerText)), '20-5 掛太久的卡講清楚');
      ok(/已掛 1 天 6 小時，沒處理的話大約 12\/25 10:00 自動收掉/.test(await pg.$eval('.it[data-id="AP-9123"]', (e) => e.innerText)), '20-6 正常卡寫掛多久與何時自動收');
      await shot(pg, '20-health'); await ctx.close();
    }
  } finally { await browser.close(); }

  // 14. 結構與靜態檢查（不含內部名稱的部分留在 repo；內部名稱從 repo 外的禁字清單讀）
  const files = ['staff/owner.js', 'staff/owner-approvals.html'];
  // 排班鈕的白名單是核可頁那一段原封不動的複本（17-7 鎖住一字不差），裡面的網域比對與通行碼參數名不是這頁自己打出去的網址或金鑰：
  // 只有跟核可頁那段完全相同時才從靜態掃描拿掉，其餘照掃；禁字掃描仍掃整頁
  const sharedBlk = (() => { const t = fs.readFileSync(path.join(ROOT, 'approve/index.html'), 'utf8'); const a = t.indexOf('  /* 工具連結白名單'), b = t.indexOf('    return u.href;\n  }\n', a); return a >= 0 && b > a ? t.slice(a, b) : '\u0000none'; })();
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8').split(sharedBlk).join('');
    ok(!/U[0-9a-f]{32}/.test(src), f + ' 沒有 LINE 帳號樣式字串');
    ok(!/api[_-]?key|secret|eyJhbGci/i.test(src), f + ' 沒有金鑰字樣');
    ok(!/script\.google\.com|supabase\.co/.test(src), f + ' 不直打舊系統或資料庫網址');
    ok(!/localStorage\.setItem|indexedDB/.test(src), f + ' 不把資料存手機');
    ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src), f + ' 沒有 emoji');
    ok(!/——|—/.test(src), f + ' 沒有破折號');
  }
  const pageSrc = fs.readFileSync(path.join(ROOT, 'staff/owner-approvals.html'), 'utf8');
  eq((pageSrc.match(/O\.api\('([A-Za-z]+)'/g) || []).map((x) => x.slice(7, -1)).sort(), ['ownerApprovalLink', 'ownerApprovals'], '14-1 頁面只呼叫兩個唯讀入口');
  if (!fs.existsSync(DENYLIST)) {
    skipped += 2; console.log('SKIP 14-2、14-3 禁字掃描：找不到 repo 外的禁字清單 ' + DENYLIST + '（設 OWNER_DENYLIST 指定）');
  } else {
    const deny = fs.readFileSync(DENYLIST, 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
    ok(deny.length >= 5, '14-2 禁字清單有內容');
    for (const f of files) { const src = fs.readFileSync(path.join(ROOT, f), 'utf8'); const hit = deny.filter((w) => src.indexOf(w) >= 0); eq(hit, [], '14-3 ' + f + ' 沒有內部名稱'); }
    const self = fs.readFileSync(__filename, 'utf8'); eq(deny.filter((w) => self.indexOf(w) >= 0), [], '14-4 這支測試本身也不含內部名稱');
  }
  console.log((fail ? 'FAIL' : 'PASS') + ' owner-approvals：' + pass + ' 過、' + fail + ' 失敗' + (skipped ? '、' + skipped + ' 題略過（見上方 SKIP）' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
