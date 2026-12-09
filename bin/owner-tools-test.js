// 老闆 LINE 內工具總覽本機測試（假 liff 物件＋假後端；Playwright 用系統已裝的 Chrome）。不連 LINE、不連後端。
// 用法：node bin/owner-tools-test.js [截圖資料夾]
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
// 假資料：形狀照新平台工具清單（網址都是假的）
const FAKE = { ok: true, groups: [
  { name: '每天要看', items: [
    { name: '核可清單', desc: '待核可的件', url: 'https://liff.line.me/2010719321-ArHcF3Kx/owner-approvals.html', open: 'line' },
    { name: '示範內部頁', desc: '要登入的內部頁', url: 'https://example.test/inside', open: 'browser' } ] },
  { name: '錢與發票', items: [ { name: '示範收款頁', desc: '開票與銷帳在這頁', url: 'https://example.test/billing', open: 'browser' } ] },
  { name: '空組', items: [] },
] };
const eng = (over) => (action, b) => action === 'ownerTools' ? (over ? over(b) : FAKE) : { ok: false, error: 'action_required' };
(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const hide = (pg) => pg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  try {
    // 1. 老闆：分組、標示、分頁列
    {
      const { ctx, pg, st } = await open(browser, 'owner-tools.html', { engine: eng() });
      const t = await textOf(pg);
      eq(await pg.$$eval('.grp', (x) => x.map((e) => e.textContent)), ['每天要看', '錢與發票'], '1-1 分組（空組不畫）');
      eq(await pg.$$eval('.otabs a, .otabs span', (x) => x.map((e) => e.textContent)), ['收款', '核可', '排班', '工具'], '1-2 老闆分頁列');
      eq(await pg.$$eval('.otabs span.on', (x) => x.map((e) => e.textContent)), ['工具'], '1-3 目前在工具');
      eq(await pg.$$eval('.tl .w', (x) => x.map((e) => e.textContent)), ['在 LINE 裡開', '會跳出 LINE，用瀏覽器開', '會跳出 LINE，用瀏覽器開'], '1-4 每項標示開法');
      ok(st.calls.length === 1 && st.calls[0].action === 'ownerTools' && st.calls[0].method === 'POST' && st.calls[0].b.idToken, '1-5 只打一次工具清單、憑證在內文');
      ok(!/example\.test/.test(await stores(pg)) && !/example\.test/.test(t), '1-6 網址不顯示在畫面、不存手機');
      await shot(pg, 'o3-tools'); 
      await pg.click('.tl >> nth=1'); await pg.waitForTimeout(200);
      eq(await pg.evaluate(() => window.__opened || null), 'https://example.test/inside', '1-7 跳出 LINE 的用外部瀏覽器開');
      await pg.click('.tl >> nth=0'); await pg.waitForTimeout(400);
      eq(st.nav || pg.url(), 'https://liff.line.me/2010719321-ArHcF3Kx/owner-approvals.html', '1-8 在 LINE 裡開的同一個視窗導過去');
      await ctx.close();
    }
    // 2. 不合格的連結：不導走、顯示提示
    {
      const bad = { ok: true, groups: [{ name: '每天要看', items: [{ name: '假 LINE', desc: 'x', url: 'https://example.test/x', open: 'line' }, { name: '非 https', desc: 'x', url: 'http://example.test/x', open: 'browser' }] }] };
      const { ctx, pg } = await open(browser, 'owner-tools.html', { engine: eng(() => bad) });
      await pg.click('.tl >> nth=0'); await pg.waitForTimeout(200);
      ok(/假 LINE 的連結不對/.test(await textOf(pg)) && /owner-tools\.html/.test(pg.url()), '2-1 在 LINE 裡開卻不是 LIFF：不導');
      await pg.click('.tl >> nth=1'); await pg.waitForTimeout(200);
      ok(/非 https 的連結不對/.test(await textOf(pg)) && !(await pg.evaluate(() => window.__opened || null)), '2-2 非 https：不開');
      await ctx.close();
    }
    // 3. 非老闆、還沒開通、讀不到、空清單、回應異常
    {
      const a = await open(browser, 'owner-tools.html', { engine: () => ({ http: 403, body: { ok: false, error: 'forbidden' } }) });
      ok(/這頁只給 Wayne 看/.test(await textOf(a.pg)) && !(await a.pg.$('.otabs')), '3-1 非老闆'); await a.ctx.close();
      const b = await open(browser, 'owner-tools.html', { engine: () => ({ http: 500, body: { ok: false, error: 'db_error' } }) });
      ok(/工具清單讀不到/.test(await textOf(b.pg)) && /再試一次/.test(await textOf(b.pg)), '3-2 讀不到進錯誤卡'); await b.ctx.close();
      const c = await open(browser, 'owner-tools.html', { engine: eng(() => ({ ok: true, groups: [] })) });
      ok(/目前沒有可以開的工具/.test(await textOf(c.pg)), '3-3 確定沒有'); await c.ctx.close();
      const d = await open(browser, 'owner-tools.html', { engine: eng(() => ({ ok: true, groups: 'x' })) });
      ok(/工具清單讀不到：系統回應怪怪的/.test(await textOf(d.pg)), '3-4 回應異常'); await d.ctx.close();
      const e = await open(browser, 'owner-tools.html', { engine: eng(() => ({ abort: true })) });
      ok(/工具清單讀不到：連不上系統/.test(await textOf(e.pg)), '3-5 網路錯'); await e.ctx.close();
    }
    // 4. 測試身分：不打後端、白話說明
    {
      const { ctx, pg, st } = await open(browser, 'owner-tools.html', { engine: eng(), query: '?dev=1&devToken=test-token-for-ui' });
      ok(/測試身分不能看工具連結/.test(await textOf(pg)) && !st.calls.some((c) => c.action === 'ownerTools'), '4-1 測試身分不要工具清單');
      await ctx.close();
    }
    // 5. 逾時、清畫面
    {
      const { ctx, pg } = await open(browser, 'owner-tools.html', { engine: eng(() => Object.assign({ delay: 2500 }, FAKE)), clock: true });
      await pg.clock.fastForward(21000); await pg.waitForTimeout(300);
      ok(/工具清單讀不到：連不上系統/.test(await textOf(pg)), '5-1 約 20 秒逾時');
      await ctx.close();
      const f = await open(browser, 'owner-tools.html', { engine: eng() });
      await hide(f.pg);
      ok(/畫面已清空/.test(await textOf(f.pg)) && !(await f.pg.$('.tl')), '5-2 切到背景清畫面');
      await f.ctx.close();
    }
    // 7. 形狀不對整包進錯誤卡；空組才丟；空項目不卡在讀取中
    {
      for (const [name, groups] of [['組不是物件', ['x']], ['items 不是陣列', [{ name: 'a', items: 'x' }]], ['空項目', [{ name: '每天要看', items: [null] }]], ['項目不是物件', [{ name: '每天要看', items: ['x'] }]]]) {
        const { ctx, pg } = await open(browser, 'owner-tools.html', { engine: eng(() => ({ ok: true, groups })) });
        const t = await textOf(pg);
        ok(/工具清單讀不到：系統回應怪怪的/.test(t) && !/目前沒有可以開的工具/.test(t) && !/載入中/.test(t), '7 ' + name + ' 進錯誤卡');
        await ctx.close();
      }
      const ok2 = await open(browser, 'owner-tools.html', { engine: eng(() => ({ ok: true, groups: [{ name: '空組', items: [] }, { name: '每天要看', items: [FAKE.groups[0].items[0]] }] })) });
      eq(await ok2.pg.$$eval('.grp', (x) => x.map((e) => e.textContent)), ['每天要看'], '7 只丟真的空陣列的組');
      await ok2.ctx.close();
    }
  } finally { await browser.close(); }
  // 6. 靜態掃描
  for (const f of ['staff/owner-tools.html', 'staff/owner.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    ok(!new RegExp(['script\\.google\\.com', 'supabase\\.co', '\\?pa' + 'ge='].join('|')).test(src), f + ' 沒有內部網址');
    ok(!/U[0-9a-f]{32}|api[_-]?key|secret|eyJhbGci/i.test(src), f + ' 沒有帳號或金鑰字樣');
    ok(!/localStorage\.setItem|indexedDB/.test(src), f + ' 不存手機');
    ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(src) && !/——|—/.test(src), f + ' 沒有 emoji 與破折號');
  }
  if (!fs.existsSync(DENYLIST)) { skipped++; console.log('SKIP 6-禁字：找不到 repo 外的禁字清單 ' + DENYLIST); }
  else {
    const deny = fs.readFileSync(DENYLIST, 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
    for (const f of ['staff/owner-tools.html', 'staff/owner.js', 'bin/owner-tools-test.js']) eq(deny.filter((w) => fs.readFileSync(path.join(ROOT, f), 'utf8').indexOf(w) >= 0), [], '6-禁字 ' + f);
  }
  console.log((fail ? 'FAIL' : 'PASS') + ' owner-tools：' + pass + ' 過、' + fail + ' 失敗' + (skipped ? '、' + skipped + ' 題略過（見上方 SKIP）' : ''));
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
