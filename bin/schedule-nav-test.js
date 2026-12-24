// 班表頁切月與切週本機測試（假 liff 物件＋假後端；Playwright 用系統已裝的 Chrome）。不連 LINE、不連後端。
// 涵蓋：員工開頁先看本週、連按只畫最後一個月、舊回應不蓋新畫面、載入失敗按鈕列還在可重試、看過的月份先畫、
//       暫存改動不跨月也不會不見、假日表缺年份提示（有資料、沒資料、欄位不存在）、排班總覽同一套
// 用法：node bin/schedule-nav-test.js [截圖資料夾]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs'), vm = require('vm');
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.argv[2] || '';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'https://waynelin-yuzhi.github.io/yuzhi-liff/';
const ENGINE = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const NOW = new Date('2026-12-24T10:00:00+08:00');
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + '\n  got=' + JSON.stringify(a) + '\n  want=' + JSON.stringify(b)); }

// 靜態：兩頁的 script 可解析、新加的提示文字沒有破折號與 emoji
['schedule.html', 'admin-schedule.html'].forEach((f) => {
  const html = fs.readFileSync(path.join(ROOT, 'staff', f), 'utf8');
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m, i) => { try { new vm.Script(m[1]); ok(true, ''); } catch (e) { ok(false, f + ' script #' + i + ' 解析失敗：' + e.message); } });
  ok(/這一年的假日表還沒建好，橘底先不會出現/.test(html), f + ' 有假日表缺年份提示');
  ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{2712}\u{2714}-\u{27BF}\u{FE0F}]/u.test(html), f + ' 沒有 emoji（打勾記號除外）');
});

function jwt(expSec) { const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return b({ alg: 'none' }) + '.' + b({ exp: expSec }) + '.sig'; }
const LIFF_STUB = `window.liff = {
  init: function () { return Promise.resolve(); }, isInClient: function () { return true; }, isLoggedIn: function () { return true; },
  login: function () {}, logout: function () {}, getIDToken: function () { return ${JSON.stringify(jwt(Math.floor(Date.parse('2030-01-01') / 1000)))}; }, openWindow: function () {}
};`;
const tag = (ym) => '示範' + ym.slice(5) + '月站';

// 假後端狀態：每個月一班（10 號上午），名字帶月份，畫面上看得出是哪個月
function server() {
  const S = { st: {}, approveDelay: 0, rows: {}, rename: {}, gasDelay: {}, gasFail: {}, engFlag: {}, engHolErr: {}, engFail: {}, engDelay: {}, moveDelay: 0, calls: [], acts: {} };
  S.rowsOf = (ym) => S.rows[ym] || (S.rows[ym] = [{ date: ym + '-10', slot: '上午', order: 1, siteCode: 'S' + ym.slice(5), siteName: tag(ym), shortName: tag(ym), startTime: '', source: '手動', note: '', fixedStart: '', noDays: [], holiday: '' }]);
  S.month = (ym, as) => {
    const rows = S.rowsOf(ym).map((r) => Object.assign({}, r, { shortName: r.shortName + (S.rename[ym] || '') }));
    const o = { ok: true, ym, thisYm: '2026-12', today: '2026-12-24', mode: ym < '2026-12' ? 'past' : 'plan', status: S.st[ym] || '草稿', apId: '', rows, holidays: {}, mySites: [{ siteCode: 'S' + ym.slice(5), shortName: tag(ym), freq: '每週', weekday: 4, slot: '', noDays: [], fixedStart: '' }], habits: {}, coverage: [], changes: [], extra: [], stormHold: [], done: {}, evidence: 'punch', punches: {} };
    if (as) o.actingFor = { empId: as, name: '示範員工' };
    return o;
  };
  S.overview = (ym) => ({ ok: true, ym, today: '2026-12-24', emps: { EMP002: '示範員工' }, rows: S.rowsOf(ym).map((r) => Object.assign({ empId: 'EMP002', empName: '示範員工' }, r, { shortName: r.shortName + (S.rename[ym] || '') })), status: [{ empId: 'EMP002', status: S.st[ym] || '草稿', apId: '' }], holidays: {}, sites: [], changes: (S.chg && S.chg[ym]) || [], coverage: {}, notices: [], done: {}, evidence: {} });
  S.move = (p) => { const rows = S.rowsOf(p.ym); const r = rows.find((x) => x.siteCode === p.siteCode && x.date === p.date && x.slot === p.slot); if (r) { r.date = p.newDate; r.slot = p.newSlot; } };
  return S;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(browser, page, query, S, o) {
  o = o || {};
  const ctx = o.ctx || await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  if (!o.ctx) await ctx.route('**/*', async (route) => {
    const req = route.request(), u = req.url(), p0 = u.split('?')[0];
    const J = (x) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(x) });
    if (p0.indexOf(BASE) === 0) { const f = path.join(ROOT, p0.slice(BASE.length)); if (fs.existsSync(f) && fs.statSync(f).isFile()) return route.fulfill({ status: 200, contentType: /\.html$/.test(f) ? 'text/html; charset=utf-8' : (/\.json$/.test(f) ? 'application/json' : (/\.css$/.test(f) ? 'text/css' : 'application/javascript')), body: fs.readFileSync(f, 'utf8') }); return route.fulfill({ status: 404, body: '' }); }
    if (/static\.line-scdn\.net\/liff/.test(u)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: LIFF_STUB });
    if (p0 === ENGINE) {
      const action = new URL(u).searchParams.get('action'); let b = {}; try { b = JSON.parse(req.postData() || '{}'); } catch (e) {}
      if (action === 'staffSchedMonth' || action === 'staffSchedOverview') {
        S.calls.push({ where: 'engine', fn: action, ym: b.ym });
        if (S.engDelay[b.ym]) await wait(S.engDelay[b.ym]);
        if (S.engFail[b.ym]) return J({ ok: false, error: 'db_error', detail: S.engFail[b.ym] });   // 新平台讀班表或班表狀態失敗（內容不顯示）
        const out = action === 'staffSchedMonth' ? S.month(b.ym) : S.overview(b.ym); out.partial = true;
        const f = S.engFlag[b.ym.slice(0, 4)]; if (typeof f === 'boolean') { out.holidayYearReady = f; out.holidaysState = f ? 'ok' : 'year_missing'; }
        if (S.engHolErr[b.ym]) { delete out.holidayYearReady; out.holidaysState = 'error'; }   // 新平台當月假日讀失敗
        return J(out);
      }
      if (action === 'staffCall' && b.fn === 'schedApprove') {   // 核可沒回應（連線斷掉）
        S.calls.push({ where: 'engine', fn: 'schedApprove', ym: b.params.ym });
        await wait(S.approveDelay); if (S.approvedOnTimeout) S.st[b.params.ym] = '已核可'; return route.abort('failed');   // 後台其實核可成功了，只是回應沒送到
      }
      if (action === 'staffCall' && S.acts[b.fn]) {   // 其他寫入動作：照設定的延遲回應
        const a = S.acts[b.fn]; S.calls.push({ where: 'engine', fn: b.fn, ym: b.params.ym });
        if (a.delay) await wait(a.delay); return J(a.resp(b.params));
      }
      if (action === 'staffCall' && b.fn === 'schedMove') {
        const p = b.params; S.calls.push({ where: 'engine', fn: 'schedMove', ym: p.ym, p });
        if (S.moveDelay) await wait(S.moveDelay);
        if (S.moveFail) return J(Object.assign({ ok: false }, S.moveFail));
        S.move(p); return J({ ok: true, view: S.month(p.ym, p.asEmp) });
      }
      return J({ ok: false, error: 'fn_not_allowed' });
    }
    if (/script\.google\.com/.test(u)) {
      const q = new URLSearchParams(req.postData() || ''); const fn = q.get('fn'), ym = q.get('ym');
      S.calls.push({ where: 'gas', fn, ym });
      if (fn === 'whoami') return J({ ok: true, empId: 'EMP002', emp: { empId: 'EMP002', name: '示範員工' } });
      if (fn === 'schedMonth' || fn === 'schedOverview') {
        const snap = fn === 'schedMonth' ? S.month(ym, q.get('asEmp')) : S.overview(ym);   // 照真的後台：讀的是送出當下的資料，晚回來也是舊的
        if (S.gasDelay[ym]) await wait(S.gasDelay[ym]);
        if (S.gasFail[ym] === 'abort') return route.abort('failed');
        if (S.gasFail[ym]) return J({ ok: false, error: S.gasFail[ym] === 'err' ? 'exception' : S.gasFail[ym] });
        return J(snap);
      }
      return J({ ok: false, error: 'unknown' });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  if (o.init) await ctx.addInitScript(o.init);
  const pg = await ctx.newPage();
  await pg.clock.setFixedTime(NOW);
  await pg.goto(BASE + 'staff/' + page + (query || ''));
  await pg.waitForTimeout(o.wait || 900);
  return { ctx, pg };
}
const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); } };
const h1 = (pg) => pg.$eval('#sc-nav h1', (e) => e.firstChild.textContent.trim());
const bodyText = (pg) => pg.$eval('#sc-body', (e) => e.innerText);
const isStale = (pg) => pg.$eval('#sc-body', (e) => e.classList.contains('stale'));
const navBtns = (pg) => pg.$$eval('#sc-nav #prev, #sc-nav #next', (x) => x.map((e) => e.textContent));
const loads = (S, fn) => S.calls.filter((c) => c.where === 'gas' && c.fn === fn).map((c) => c.ym);
const tripleNext = (pg) => pg.evaluate(() => { for (let i = 0; i < 3; i++) document.getElementById('next').click(); });
const AS = '?ym=2026-12&emp=EMP002';

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    // 1. 員工自己開頁：照舊先看本週（週一 12/21 起）、上週下週鈕、本月假日表有資料不顯示提示
    {
      const S = server(); S.engFlag['2026'] = true;
      const { ctx, pg } = await open(browser, 'schedule.html', '', S);
      eq(await h1(pg), '2026 / 12', '1-1 開本月');
      eq(await navBtns(pg), ['‹ 上週', '下週 ›'], '1-2 週檢視的上週下週');
      eq(await pg.$eval('.wk .day', (e) => e.getAttribute('data-d')), '2026-12-21', '1-3 本週從週一開始');
      eq(await pg.$$eval('#sc-nav .seg button.on', (x) => x.map((e) => e.textContent)), ['週檢視'], '1-4 週檢視亮著');
      eq(await pg.$$eval('#holmiss', (x) => x.length), 0, '1-5 假日表有資料：不顯示提示');
      eq(S.calls.filter((c) => c.fn === 'staffSchedMonth').map((c) => c.ym), ['2026-12'], '1-6 新平台先畫一次');
      await shot(pg, '1-employee-week'); await ctx.close();
    }
    // 2. 老闆代看（月檢視）連按三次下個月：按鈕列一直在、只載也只畫最後那個月
    {
      const S = server();
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      ok(/示範12月站/.test(await bodyText(pg)), '2-1 先畫 12 月');
      S.calls.length = 0;
      await tripleNext(pg);
      eq(await h1(pg), '2027 / 03', '2-2 標題馬上跳到三個月後');
      eq(await navBtns(pg), ['‹ 上個月', '下個月 ›'], '2-3 載入中按鈕列還在');
      ok(await pg.$eval('#sc-st .spin', () => true).catch(() => false), '2-4 標題旁有載入記號');
      ok(await isStale(pg) && /示範12月站/.test(await bodyText(pg)), '2-5 下面先留舊的、變淡');
      await pg.waitForTimeout(800);
      eq(loads(S, 'schedMonth'), ['2027-03'], '2-6 只去載最後那個月');
      ok(/示範03月站/.test(await bodyText(pg)) && !(await isStale(pg)), '2-7 畫出三個月後');
      eq(await pg.$$eval('#sc-st .spin', (x) => x.length), 0, '2-8 載完記號消失');
      await shot(pg, '2-triple-next'); await ctx.close();
    }
    // 3. 較早送出的請求晚回來：不蓋掉較新的畫面
    {
      const S = server(); S.gasDelay['2027-01'] = 1800;
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('#next'); await pg.waitForTimeout(500);
      eq(loads(S, 'schedMonth').slice(-1), ['2027-01'], '3-1 1 月的請求已送出');
      await pg.click('#next'); await pg.waitForTimeout(700);
      ok(/示範02月站/.test(await bodyText(pg)), '3-2 2 月先回來先畫');
      await pg.waitForTimeout(1500);
      eq(await h1(pg), '2027 / 02', '3-3 1 月晚回來後標題還是 2 月');
      ok(/示範02月站/.test(await bodyText(pg)) && !/示範01月站/.test(await bodyText(pg)), '3-4 1 月晚回來沒有蓋掉 2 月');
      await ctx.close();
    }
    // 4. 載入失敗：原地講白、按鈕列還在、重試成功；網路斷掉也一樣
    {
      const S = server(); S.gasFail['2027-01'] = 'err';
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('#next'); await pg.waitForTimeout(700);
      eq(await navBtns(pg), ['‹ 上個月', '下個月 ›'], '4-1 失敗後按鈕列還在');
      ok(/後台暫時出錯/.test(await pg.$eval('#sc-err', (e) => e.innerText)), '4-2 錯誤寫在按鈕列下');
      ok(/1 月的班表還沒載到/.test(await bodyText(pg)) && !/示範12月站/.test(await bodyText(pg)), '4-3 下面不留上個月的班（免得看錯月）');
      eq(await pg.$$eval('#sc-retry', (x) => x.length), 1, '4-4 有重試鈕');
      await shot(pg, '4-load-fail');
      delete S.gasFail['2027-01']; await pg.click('#sc-retry'); await pg.waitForTimeout(500);
      ok(/示範01月站/.test(await bodyText(pg)) && !(await pg.$('#sc-err')), '4-5 重試成功、錯誤收掉');
      S.gasFail['2027-02'] = 'abort'; await pg.click('#next'); await pg.waitForTimeout(700);
      ok(/網路不穩/.test(await pg.$eval('#sc-err', (e) => e.innerText)) && (await navBtns(pg)).length === 2, '4-6 連不上也講白、按鈕列還在');
      await pg.click('#prev'); await pg.waitForTimeout(50);
      ok(/示範01月站/.test(await bodyText(pg)) && !(await pg.$('#sc-err')), '4-7 從失敗的月份按上個月：記憶中的 1 月馬上出來');
      await ctx.close();
    }
    // 4b. 舊系統卡住一直沒回應：時間到講白、給重試，小圈不再轉；卡住期間被擋的背景更新也會補跑；晚到的回應照樣畫上
    for (const page of ['schedule.html', 'admin-schedule.html']) {
      const S = server(); S.gasDelay['2027-01'] = 2500;
      const fn = page === 'schedule.html' ? 'schedMonth' : 'schedOverview';
      const { ctx, pg } = await open(browser, page, page === 'schedule.html' ? AS : '?ym=2026-12', S, { init: 'window.SCHED_LOAD_TIMEOUT_MS = 800;' });
      await pg.click('#next'); await pg.waitForTimeout(500);
      if (page === 'schedule.html') await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await pg.waitForTimeout(800);
      const e4b = await pg.$eval('#sc-err', (e) => e.innerText).catch(() => ''); ok(/讀取太久沒回應/.test(e4b) && /請按重試/.test(e4b), '4b-1 ' + page + '：逾時講白（got ' + JSON.stringify(e4b) + '）');
      eq(await pg.$$eval('#sc-st .spin', (x) => x.length), 0, '4b-2 ' + page + '：小圈停了');
      ok(!!(await pg.$('#sc-retry')) && (await navBtns(pg)).length === 2, '4b-3 ' + page + '：有重試、按鈕列還在');
      if (page === 'schedule.html') eq(loads(S, fn).filter((y) => y === '2027-01').length, 2, '4b-4 卡住時被擋的背景更新，逾時後補跑');
      await pg.waitForTimeout(1800);
      ok(/示範01月站/.test(await bodyText(pg)) && !(await pg.$('#sc-err')), '4b-5 ' + page + '：晚到的回應畫上、錯誤收掉');
      await ctx.close();
    }
    // 4c. 按重試也不會好的錯（沒綁員工、沒權限）：不給重試鈕，原地寫白話原因
    {
      const S = server(); S.gasFail['2027-01'] = 'not_staff';
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('#next'); await pg.waitForTimeout(700);
      eq(await pg.$$eval('#sc-retry', (x) => x.length), 0, '4c-1 沒綁員工：沒有重試鈕');
      ok(/還沒綁定員工/.test(await bodyText(pg)) && !/按上面的「重試」/.test(await bodyText(pg)), '4c-2 下面寫白話原因，不叫人按重試');
      eq(await navBtns(pg), ['‹ 上個月', '下個月 ›'], '4c-3 按鈕列還在');
      S.gasFail['2027-02'] = 'err'; await pg.click('#next'); await pg.waitForTimeout(700);
      eq(await pg.$$eval('#sc-retry', (x) => x.length), 1, '4c-4 一般錯誤照樣給重試');
      await ctx.close();
    }
    {
      const S = server(); S.gasFail['2026-12'] = 'forbidden';
      const { ctx, pg } = await open(browser, 'admin-schedule.html', '?ym=2026-12', S);
      ok(/這頁只給 Wayne 看/.test(await pg.$eval('#app', (e) => e.innerText)), '4c-5 總覽不是老闆：整頁一句話');
      eq(await pg.$$eval('#prev, #next, #sc-retry', (x) => x.length), 0, '4c-6 總覽不是老闆：不留切月與重試');
      await ctx.close();
    }
    // 4d. 核可沒回應、老闆在等確認時切到別的月份：只查按核可的那個月，別月剛好已核可也不可跳出假的「已核可」
    for (const page of ['admin-schedule.html', 'schedule.html']) {
      const S = server(); S.st['2026-12'] = '待核可'; S.st['2027-01'] = '已核可'; S.approveDelay = 900;
      const { ctx, pg } = await open(browser, page, page === 'schedule.html' ? AS : '?ym=2026-12', S);
      pg.on('dialog', (d) => d.accept());
      await pg.click(page === 'schedule.html' ? '#b-approve' : '[data-approve]'); await pg.waitForTimeout(50);
      await pg.click('#next'); await pg.waitForTimeout(1500);
      eq(await h1(pg), '2027 / 01', '4d-1 ' + page + '：停在切到的 1 月');
      const after = S.calls.slice(S.calls.findIndex((c) => c.fn === 'schedApprove') + 1).filter((c) => c.where === 'gas' && /^sched(Month|Overview)$/.test(c.fn)).map((c) => c.ym);
      ok(after.indexOf('2026-12') >= 0, '4d-2 ' + page + '：確認查的是 12 月（got ' + JSON.stringify(after) + '）');
      ok(!/已核可。客戶通知/.test(await pg.$eval('#msg', (e) => e.textContent).catch(() => '')), '4d-3 ' + page + '：1 月畫面沒有假的「已核可」');
      await ctx.close();
    }
    // 4e. 核可沒回應、確認期間切到別的月份：確認到成功或 90 秒都查不到，都要寫進通知列（寫明月份），切月不清，按知道了才收
    for (const page of ['schedule.html', 'admin-schedule.html']) {
      for (const done of [true, false]) {
        const S = server(); S.st['2026-12'] = '待核可'; S.approveDelay = 400; S.approvedOnTimeout = done;
        const { ctx, pg } = await open(browser, page, page === 'schedule.html' ? AS : '?ym=2026-12', S, { init: 'window.SCHED_APPROVE_RECHECK_MS = 120;' });
        pg.on('dialog', (d) => d.accept());
        const tagT = '4e ' + page + (done ? ' 成功' : ' 查不到') + '：';
        await pg.click(page === 'schedule.html' ? '#b-approve' : '[data-approve]'); await pg.waitForTimeout(50);
        await pg.click('#next'); await pg.waitForTimeout(done ? 1500 : 2600);
        const note = () => pg.$eval('#sc-notice', (e) => e.innerText).catch(() => '');
        eq(await h1(pg), '2027 / 01', tagT + '停在切到的 1 月');
        if (done) ok(/已核可.*12 月班表。客戶通知會在 15 分內自動排好/.test(await note()), tagT + '通知列寫出 12 月已核可（got ' + JSON.stringify(await note()) + '）');
        else ok(/還沒確認到.*12 月班表核可成功/.test(await note()) && /請回到 12 月看狀態/.test(await note()), tagT + '通知列寫出 12 月沒確認到與下一步（got ' + JSON.stringify(await note()) + '）');
        await pg.click('#next'); await pg.waitForTimeout(400);
        ok(/12 月/.test(await note()), tagT + '再切月通知還在');
        await pg.evaluate(() => { const k = document.getElementById('sc-notice-ok'); if (k) k.click(); }); await pg.waitForTimeout(50);
        eq(await pg.$$eval('#sc-notice', (x) => x.length), 0, tagT + '按知道了才收');
        await ctx.close();
      }
    }
    // 4f. 按下去的動作還沒回來就切月：結果寫明月份放進通知列，不寫到別月的訊息列；回到原月份不先畫動作前的記憶
    {
      const cases = [
        { name: '撤回', page: 'schedule.html', q: '?ym=2026-12', st: '待核可', fn: 'schedWithdraw', go: async (pg) => { await pg.click('#withdraw'); }, sw: '#go-next', want: /12 月已撤回，回到草稿/ },
        { name: '照慣例排', page: 'schedule.html', q: '?ym=2026-12', st: '草稿', fn: 'schedDraft', resp: (p, S) => ({ ok: true, count: 3, warn: [], view: S.month(p.ym) }), go: async (pg) => { await pg.click('#draft'); }, sw: '#go-next', want: /12 月已照慣例排 3 場/ },
        { name: '代看退回', page: 'schedule.html', q: AS, st: '待核可', fn: 'schedReject', resp: () => ({ ok: true, notified: true }), go: async (pg) => { await pg.click('#b-reject'); await pg.fill('#b-rj-why', '請改週一'); await pg.click('#b-rj-go'); }, sw: '#next', want: /已退回 12 月班表/ },
        { name: '總覽退回', page: 'admin-schedule.html', q: '?ym=2026-12', st: '待核可', fn: 'schedReject', resp: () => ({ ok: true, notified: true }), go: async (pg) => { await pg.click('[data-rj]'); await pg.fill('#rjb-EMP002 textarea', '請改週一'); await pg.click('[data-rjgo]'); }, sw: '#next', want: /已退回 示範員工 的 12 月班表/ },
      ];
      for (const c of cases) {
        for (const away of [true, false]) {
          const S = server(); S.st['2026-12'] = c.st; S.acts[c.fn] = { delay: 700, resp: (p) => (c.resp ? c.resp(p, S) : { ok: true }) };
          const { ctx, pg } = await open(browser, c.page, c.q, S);
          pg.on('dialog', (d) => d.accept());
          const tagT = '4f ' + c.name + (away ? ' 切走' : ' 留著') + '：';
          await c.go(pg); await pg.waitForTimeout(50);
          if (!away) {
            await pg.waitForTimeout(1500);
            ok(c.want.test(await pg.$eval('#msg', (e) => e.textContent).catch(() => '')), tagT + '原月份訊息帶月份');
            eq(await pg.$$eval('#sc-notice', (x) => x.length), 0, tagT + '沒切走不用通知列');
            await ctx.close(); continue;
          }
          await pg.click(c.sw); await pg.waitForTimeout(1300);
          eq(await h1(pg), '2027 / 01', tagT + '停在切到的 1 月');
          ok(c.want.test(await pg.$eval('#sc-notice', (e) => e.innerText).catch(() => '')), tagT + '通知列寫出 12 月的結果');
          ok(!c.want.test(await pg.$eval('#msg', (e) => e.textContent).catch(() => '')), tagT + '1 月的訊息列沒有 12 月的結果');
          S.gasDelay['2026-12'] = 800;
          await pg.click('#prev'); await pg.waitForTimeout(80);
          ok(await isStale(pg), tagT + '回到 12 月不先畫動作前的記憶');
          await ctx.close();
        }
      }
    }
    // 4g. 沒存到、改回後台版本的那次重讀也失敗：講白畫面可能不是最新，不說已改回
    {
      const S = server(); S.st['2026-12'] = '待核可'; S.moveDelay = 300; S.moveFail = { error: 'not_found', detail: '找不到這個班' };
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      S.gasFail['2026-12'] = 'err';
      await pg.click('.day[data-d="2026-12-10"] .chip[data-k]'); await pg.waitForTimeout(150);
      await pg.selectOption('#sh-date', '2026-12-16'); await pg.click('#sh-save'); await pg.waitForTimeout(1200);
      ok(/重新讀取失敗，畫面可能不是最新/.test(await pg.$eval('#sc-err', (e) => e.innerText).catch(() => '')), '4g-1 重讀失敗講白');
      const m = await pg.$eval('#msg', (e) => e.textContent).catch(() => '');
      ok(/12 月剛才那筆沒存到（找不到這個班）/.test(m) && !/畫面改為後台/.test(m), '4g-2 訊息不說已改回後台版本（got ' + JSON.stringify(m) + '）');
      ok(!!(await pg.$('#sc-retry')), '4g-3 有重試鈕');
      eq(await pg.$eval('#declock', (e) => e.innerText).catch(() => ''), '班表這次沒讀到，按重試讀到最新的才能核可或退回。', '4g-5 老闆代看：沒存到又重讀失敗，核可鎖住並寫明按重試');
      ok(await pg.$eval('#b-approve', (e) => e.disabled), '4g-6 老闆代看：核可鈕鎖住');
      await pg.evaluate(() => { const b = document.getElementById('b-approve'); b.disabled = false; b.click(); }); await pg.waitForTimeout(200);
      eq(S.calls.filter((c) => c.fn === 'schedApprove').length, 0, '4g-7 老闆代看：樣式被繞過也送不出核可');
      delete S.gasFail['2026-12']; await pg.evaluate(() => { const k = document.getElementById('sc-retry'); if (k) k.click(); }); await pg.waitForTimeout(700);
      ok(await pg.$eval('.day[data-d="2026-12-10"]', (e) => /示範12月站/.test(e.innerText)) && !(await pg.$('#sc-err')), '4g-4 重試後是後台的樣子');
      ok(await pg.$$eval('#declock', (x) => x.length) === 0 && await pg.$eval('#b-approve', (e) => !e.disabled), '4g-8 老闆代看：重試讀到後解鎖');
      await ctx.close();
    }
    // 4h. 其他背景重讀失敗（回到前景那次）：也要留一行，不擋操作
    {
      const S = server();
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      S.gasFail['2026-12'] = 'err';
      await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(700);
      ok(/重新讀取失敗，畫面可能不是最新/.test(await pg.$eval('#sc-err', (e) => e.innerText).catch(() => '')), '4h-1 背景重讀失敗有一行提示');
      ok(/示範12月站/.test(await bodyText(pg)) && !(await isStale(pg)) && !(await pg.$eval('#sc-body', (e) => e.classList.contains('partial'))), '4h-2 下面照樣可以操作');
      delete S.gasFail['2026-12']; await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(700);
      eq(await pg.$$eval('#sc-err', (x) => x.length), 0, '4h-3 下一次讀到就收掉');
      await ctx.close();
    }
    // 4h2. 背景重讀失敗後，動作回傳了新畫面（移班存好）：「畫面可能不是最新」那一行也要收掉（員工自己的班表；老闆代看這時會鎖改班，見 4g）
    {
      const S = server();
      const { ctx, pg } = await open(browser, 'schedule.html', '?ym=2026-12', S);
      await pg.evaluate(() => { const b = document.querySelector('[data-view="month"]'); if (b) b.click(); }); await pg.waitForTimeout(100);
      S.gasFail['2026-12'] = 'err';
      await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await pg.waitForTimeout(700);
      ok(/畫面可能不是最新/.test(await pg.$eval('#sc-err', (e) => e.innerText).catch(() => '')), '4h2-1 重讀失敗先留一行');
      await pg.click('.day[data-d="2026-12-10"] .chip[data-k]'); await pg.waitForTimeout(150);
      await pg.selectOption('#sh-date', '2026-12-16'); await pg.click('#sh-save'); await pg.waitForTimeout(900);
      ok(await pg.$eval('.day[data-d="2026-12-16"]', (e) => /示範12月站/.test(e.innerText)), '4h2-2 移班存好、畫的是後台回的新畫面');
      eq(await pg.$$eval('#sc-err', (x) => x.length), 0, '4h2-3 拿到新畫面後那一行收掉');
      await ctx.close();
    }
    // 4i. 讀取太久沒回應、下面是新平台先畫的部分資料：只講一件事，不再並排「同步中」
    for (const page of ['schedule.html', 'admin-schedule.html']) {
      const S = server(); S.gasDelay['2026-12'] = 2500;
      const { ctx, pg } = await open(browser, page, page === 'schedule.html' ? '' : '?ym=2026-12', S, { init: 'window.SCHED_LOAD_TIMEOUT_MS = 800;', wait: 1300 });
      const e4i = await pg.$eval('#sc-err', (e) => e.innerText).catch(() => '');
      ok(/讀取太久沒回應/.test(e4i), '4i-1 ' + page + '：逾時講白');
      ok(/下面是還沒補齊的資料/.test(e4i) && /請按重試/.test(e4i), '4i-1b ' + page + '：講明下面是還沒補齊的資料（got ' + JSON.stringify(e4i) + '）');
      ok(await pg.$eval('#sc-body', (e) => e.classList.contains('partial')), '4i-2 ' + page + '：下面是先畫的部分資料');
      eq(await pg.$eval('#sc-body', (e) => getComputedStyle(e, '::before').display), 'none', '4i-3 ' + page + '：不再並排「同步中」');
      await pg.waitForTimeout(1800);
      ok(!(await pg.$('#sc-err')) && !(await pg.$eval('#sc-body', (e) => e.classList.contains('lag'))), '4i-4 ' + page + '：晚到的回應畫上後恢復');
      await ctx.close();
    }
    // 4j. 送出前檢查還沒回來就切月：不在別的月份開確認或送出，結果寫明是哪個月；檢查沒過也不去重讀別的月份
    for (const resp of [{ ok: true, count: 0, holidayN: 0 }, { ok: false, error: 'too_early', detail: '還不能送' }]) {
      const S = server(); S.acts.schedSubmit = { delay: 600, resp: () => resp };
      const { ctx, pg } = await open(browser, 'schedule.html', '?ym=2026-12', S);
      const dialogs = []; pg.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
      const tagT = '4j ' + (resp.ok ? '檢查通過' : '檢查沒過') + '：';
      await pg.click('#submit'); await pg.waitForTimeout(50);
      await pg.click('#go-next'); await pg.waitForTimeout(1300);
      eq(await h1(pg), '2027 / 01', tagT + '停在切到的 1 月');
      eq(dialogs, [], tagT + '沒有跳出送出確認');
      eq(S.calls.filter((c) => c.fn === 'schedSubmit').map((c) => c.ym), ['2026-12'], tagT + '只檢查過 12 月、沒有送出別的月份');
      const note = await pg.$eval('#sc-notice', (e) => e.innerText).catch(() => '');
      ok(/12 月的送出前檢查/.test(note) && /請回到 12 月再按一次送出/.test(note), tagT + '通知列寫出 12 月（got ' + JSON.stringify(note) + '）');
      ok(!/還不能送/.test(await pg.$eval('#msg', (e) => e.textContent).catch(() => '')), tagT + '1 月的訊息列沒有 12 月的結果');
      await ctx.close();
    }
    // 4k. 新平台讀班表失敗、舊系統也太久沒回應：講白「班表這次沒讀到」，不可畫成沒排班或未建立；舊系統晚到照樣畫上
    for (const page of ['schedule.html', 'admin-schedule.html']) {
      const S = server(); S.engFail['2026-12'] = 'read failed'; S.gasDelay['2026-12'] = 2500;
      const { ctx, pg } = await open(browser, page, page === 'schedule.html' ? '' : '?ym=2026-12', S, { init: 'window.SCHED_LOAD_TIMEOUT_MS = 800;', wait: 1300 });
      const e4k = await pg.$eval('#sc-err', (e) => e.innerText).catch(() => '');
      ok(/班表這次沒讀到，請按重試/.test(e4k), '4k-1 ' + page + '：講白班表這次沒讀到（got ' + JSON.stringify(e4k) + '）');
      const b4k = await bodyText(pg);
      ok(/還沒載到/.test(b4k) && !/未建立|還沒有人排班|示範12月站/.test(b4k + (await pg.$eval('#sc-nav', (e) => e.innerText))), '4k-2 ' + page + '：不畫成沒排班或未建立');
      ok(!!(await pg.$('#sc-retry')), '4k-3 ' + page + '：有重試鈕');
      await pg.waitForTimeout(3000);
      { const bt = await bodyText(pg), et = await pg.$eval('#sc-err', (e) => e.innerText).catch(() => ''); ok(!et && !/還沒載到/.test(bt) && (page === 'schedule.html' ? /送出核可/.test(bt) : /示範12月站/.test(bt)), '4k-4 ' + page + '：舊系統晚到照樣畫上、提示收掉（got ' + JSON.stringify(et) + '）'); }
      await ctx.close();
    }
    // 4l. 看過的月份切回來，這次新平台讀失敗、舊系統也太久沒回應：保留上一次讀到的班表，並標明不是最新
    for (const page of ['schedule.html', 'admin-schedule.html']) {
      const S = server();
      const { ctx, pg } = await open(browser, page, page === 'schedule.html' ? '?ym=2026-12' : '?ym=2026-12', S, { init: 'window.SCHED_LOAD_TIMEOUT_MS = 800;' });
      if (page === 'schedule.html') await pg.evaluate(() => { const b = document.querySelector('[data-view="month"]'); if (b) b.click(); });
      await pg.click('#next'); await pg.waitForTimeout(900);
      S.engFail['2026-12'] = 'status read failed'; S.gasDelay['2026-12'] = 2500;
      await pg.click('#prev'); await pg.waitForTimeout(1300);
      const e4l = await pg.$eval('#sc-err', (e) => e.innerText).catch(() => '');
      ok(/班表這次沒讀到/.test(e4l) && /下面是上一次讀到的班表，不是最新/.test(e4l), '4l-1 ' + page + '：講白不是最新（got ' + JSON.stringify(e4l) + '）');
      ok(/示範12月站/.test(await bodyText(pg)), '4l-2 ' + page + '：上一次讀到的班表還在');
      await ctx.close();
    }
    // 5. 看過的月份：先用記憶立刻畫，背景再更新一次
    {
      const S = server();
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 1200; S.rename['2026-12'] = '（新）';
      await pg.click('#prev'); await pg.waitForTimeout(80);
      ok(/示範12月站/.test(await bodyText(pg)) && !(await isStale(pg)), '5-1 回到 12 月馬上畫出記憶中的');
      ok(!/（新）/.test(await bodyText(pg)), '5-2 背景還沒回來');
      ok(await pg.$eval('#sc-st .spin', () => true).catch(() => false), '5-3 背景更新中有記號');
      await pg.waitForTimeout(1700);
      ok(/示範12月站（新）/.test(await bodyText(pg)), '5-4 背景回來換成新的');
      await ctx.close();
    }
    // 6. 暫存改動：存到一半切月，不套到新月份；回來改動還在；存的回應不會畫到別的月份
    {
      const S = server(); S.moveDelay = 1500;
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('.day[data-d="2026-12-10"] .chip[data-k]'); await pg.waitForTimeout(150);
      await pg.selectOption('#sh-date', '2026-12-11'); await pg.click('#sh-save'); await pg.waitForTimeout(50);
      ok(/示範12月站/.test(await pg.$eval('.day[data-d="2026-12-11"]', (e) => e.innerText)), '6-1 先畫改好的樣子');
      await pg.click('#next'); await pg.waitForTimeout(700);
      eq(await pg.$$eval('.chip[data-k]', (x) => x.map((e) => e.getAttribute('data-k'))), ['S01|2027-01-10|上午'], '6-2 1 月只有自己的班，沒被套到 12 月的改動');
      const mv = S.calls.filter((c) => c.fn === 'schedMove');
      eq(mv.map((c) => [c.p.ym, c.p.date, c.p.newDate]), [['2026-12', '2026-12-10', '2026-12-11']], '6-3 存的是 12 月那一筆');
      await pg.waitForTimeout(1200);
      eq(await h1(pg), '2027 / 01', '6-4 12 月存好的回應沒有把畫面拉回 12 月');
      ok(!/示範12月站/.test(await bodyText(pg)), '6-5 1 月畫面沒有 12 月的班');
      S.gasDelay['2026-12'] = 1500;
      await pg.click('#prev'); await pg.waitForTimeout(80);
      ok(/示範12月站/.test(await pg.$eval('.day[data-d="2026-12-11"]', (e) => e.innerText)) && !/示範12月站/.test(await pg.$eval('.day[data-d="2026-12-10"]', (e) => e.innerText)), '6-6 回到 12 月改動還在（記憶中是存好的版本）');
      await ctx.close();
    }
    // 6b. 存到一半切走又切回：舊系統回的「存好前」資料不可蓋掉畫面上的改動
    {
      const S = server(); S.moveDelay = 2200;
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('.day[data-d="2026-12-10"] .chip[data-k]'); await pg.waitForTimeout(150);
      await pg.selectOption('#sh-date', '2026-12-12'); await pg.click('#sh-save'); await pg.waitForTimeout(50);
      await pg.click('#next'); await pg.waitForTimeout(500);
      await pg.click('#prev'); await pg.waitForTimeout(700);
      ok(loads(S, 'schedMonth').filter((y) => y === '2026-12').length >= 2, '6b-1 回到 12 月有去後台重讀');
      ok(/示範12月站/.test(await pg.$eval('.day[data-d="2026-12-12"]', (e) => e.innerText)), '6b-2 還沒存好時，重讀的舊資料沒蓋掉改動');
      await pg.waitForTimeout(1500);
      ok(/示範12月站/.test(await pg.$eval('.day[data-d="2026-12-12"]', (e) => e.innerText)) && !/示範12月站/.test(await pg.$eval('.day[data-d="2026-12-10"]', (e) => e.innerText)), '6b-3 存好後以後台為準，班在 12 號');
      await ctx.close();
    }
    // 6c. 切回看過的月份、背景讀取還沒回來就拖班：存好之後那趟較早的讀取才回來，不可把畫面蓋回存之前
    //     （員工自己的班表；老闆代看時讀到最新的才能改班，見 9）
    {
      const S = server(); S.moveDelay = 300;
      const { ctx, pg } = await open(browser, 'schedule.html', '?ym=2026-12', S);
      await pg.evaluate(() => { const b = document.querySelector('[data-view="month"]'); if (b) b.click(); });
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 2500;
      await pg.click('#prev'); await pg.waitForTimeout(400);
      ok(await pg.$eval('#sc-st .spin', () => true).catch(() => false), '6c-1 背景讀取中');
      await pg.click('.day[data-d="2026-12-10"] .chip[data-k]'); await pg.waitForTimeout(150);
      await pg.selectOption('#sh-date', '2026-12-14'); await pg.click('#sh-save'); await pg.waitForTimeout(900);
      eq(S.calls.filter((c) => c.fn === 'schedMove').length, 1, '6c-2 這筆已存好');
      const at = (d) => pg.$eval('.day[data-d="' + d + '"]', (e) => /示範12月站/.test(e.innerText));
      ok(await at('2026-12-14') && !(await at('2026-12-10')), '6c-3 存好後畫面是 14 號');
      S.gasDelay['2026-12'] = 0;
      await pg.waitForTimeout(2200);
      ok(await at('2026-12-14') && !(await at('2026-12-10')), '6c-4 較早送出的讀取回來後，班還在 14 號沒跳回 10 號');
      ok(loads(S, 'schedMonth').filter((y) => y === '2026-12').length >= 3, '6c-5 丟掉舊回應後有再讀一次');
      eq(await pg.$$eval('#sc-st .spin', (x) => x.length), 0, '6c-6 讀完記號消失');
      await ctx.close();
    }
    // 6d. 讀取中回到前景（背景更新被擋）：那趟回來後要補一次更新，不是直接略過
    {
      const S = server();
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 900;
      await pg.click('#prev'); await pg.waitForTimeout(400);
      const n0 = loads(S, 'schedMonth').length;
      await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await pg.waitForTimeout(200);
      eq(loads(S, 'schedMonth').length, n0, '6d-1 讀取中不另外再送');
      S.gasDelay['2026-12'] = 0; S.rename['2026-12'] = '（後）';
      await pg.waitForTimeout(1200);
      eq(loads(S, 'schedMonth').length, n0 + 1, '6d-2 那趟回來後補一次更新');
      ok(/示範12月站（後）/.test(await bodyText(pg)), '6d-3 補的那次畫上去');
      await ctx.close();
    }
    // 6e. 存到一半切到別的月份，那筆最後沒存到：馬上講是哪個月，切月也不會被清掉，按「知道了」才收
    for (const [name, fail] of [['找不到', { error: 'not_found', detail: '找不到這個班' }], ['規則', { error: 'rule', detail: '客戶不可排週二' }]]) {
      const S = server(); S.moveDelay = 800; S.moveFail = fail;
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      await pg.click('.day[data-d="2026-12-10"] .chip[data-k]'); await pg.waitForTimeout(150);
      await pg.selectOption('#sh-date', '2026-12-15'); await pg.click('#sh-save'); await pg.waitForTimeout(50);
      await pg.click('#next'); await pg.waitForTimeout(1300);
      const note = () => pg.$eval('#sc-notice', (e) => e.innerText).catch(() => '');
      ok(/12 月那筆沒存到（/.test(await note()) && (await note()).indexOf(fail.detail) >= 0 && /請回到 12 月確認/.test(await note()), '6e-1 ' + name + '：在 1 月馬上看到 12 月那筆沒存到與原因');
      await pg.click('#next'); await pg.waitForTimeout(400);
      ok(/12 月那筆沒存到/.test(await note()), '6e-2 ' + name + '：再切月通知還在');
      eq(await h1(pg), '2027 / 02', '6e-3 ' + name + '：畫面停在員工切到的月份');
      await pg.click('#sc-notice-ok'); await pg.waitForTimeout(50);
      eq(await pg.$$eval('#sc-notice', (x) => x.length), 0, '6e-4 ' + name + '：按知道了才收');
      await pg.click('#prev'); await pg.waitForTimeout(80); await pg.click('#prev'); await pg.waitForTimeout(900);
      ok(await pg.$eval('.day[data-d="2026-12-10"]', (e) => /示範12月站/.test(e.innerText)), '6e-5 ' + name + '：回到 12 月是後台的樣子（班在 10 號）');
      await ctx.close();
    }
    // 7. 假日表缺年份提示：沒資料顯示、舊系統回來不會把它弄掉、有資料不顯示；老闆代看同一支手機也看得到
    {
      const S = server(); S.engFlag['2026'] = true; S.engFlag['2027'] = false; S.gasDelay['2027-02'] = 600;
      const { ctx, pg } = await open(browser, 'schedule.html', '', S);
      await pg.click('#go-next'); await pg.waitForTimeout(700);
      await pg.click('#next'); await pg.waitForTimeout(400);
      ok(/這一年的假日表還沒建好，橘底先不會出現/.test(await pg.$eval('#holmiss', (e) => e.innerText).catch(() => '')), '7-1 2027 年沒資料：圖例旁有提示');
      await pg.waitForTimeout(800);
      ok(!(await pg.$eval('#sc-body', (e) => e.classList.contains('partial'))) && !!(await pg.$('#holmiss')), '7-2 舊系統（沒這個欄位）回來後提示還在');
      await shot(pg, '7-holiday-missing');
      await pg.click('#prev'); await pg.waitForTimeout(80); await pg.click('#prev'); await pg.waitForTimeout(800);
      eq(await pg.$$eval('#holmiss', (x) => x.length), 0, '7-3 回到 2026 年：有資料不顯示');
      const b = await open(browser, 'schedule.html', '?ym=2027-02&emp=EMP002', S, { ctx });
      ok(!!(await b.pg.$('#holmiss')), '7-4 老闆代看（只走舊系統）用手機記住的結果也顯示');
      await ctx.close();
    }
    {
      const S = server(); S.engFlag['2026'] = undefined;
      const { ctx, pg } = await open(browser, 'schedule.html', '', S);
      await pg.click('#go-next'); await pg.waitForTimeout(700); await pg.click('#next'); await pg.waitForTimeout(900);
      eq(await h1(pg), '2027 / 02', '7-5 到 2 月');
      eq(await pg.$$eval('#holmiss', (x) => x.length), 0, '7-6 後端沒有這個欄位（舊版）：不顯示提示');
      await ctx.close();
    }
    // 7c. 新平台當月假日讀失敗：講白「這次沒讀到」，跟「這一年的假日表還沒建」分開；舊系統帶完整資料回來就收掉
    for (const page of ['schedule.html', 'admin-schedule.html']) {
      const S = server(); S.engFlag['2027'] = false; S.engHolErr['2026-12'] = true; S.gasDelay['2026-12'] = 900; S.gasDelay['2027-02'] = 900;
      const q = page === 'schedule.html' ? '' : '?ym=2026-12';
      const { ctx, pg } = await open(browser, page, q, S, { wait: 500 });
      const err = () => pg.$eval('#holerr', (e) => e.innerText).catch(() => '');
      ok(/假日資料這次沒讀到，畫面上沒標假日不代表沒有假日/.test(await err()), '7c-1 ' + page + '：讀失敗講白');
      eq(await pg.$$eval('#holmiss', (x) => x.length), 0, '7c-2 ' + page + '：讀失敗不說成假日表還沒建');
      await pg.waitForTimeout(900);
      eq(await pg.$$eval('#holerr', (x) => x.length), 0, '7c-3 ' + page + '：舊系統資料回來後收掉');
      if (page === 'admin-schedule.html') {
        await pg.click('#next'); await pg.waitForTimeout(80); await pg.click('#next'); await pg.waitForTimeout(700);
        ok(/這一年的假日表還沒建好/.test(await pg.$eval('#holmiss', (e) => e.innerText).catch(() => '')) && !(await pg.$('#holerr')), '7c-4 2027 年沒建表：講的是還沒建，不是讀失敗');
      }
      await ctx.close();
    }
    // 8. 排班總覽：連按只畫最後一個月、失敗可重試按鈕列還在、假日提示
    {
      const S = server(); S.engFlag['2026'] = true; S.engFlag['2027'] = false;
      const { ctx, pg } = await open(browser, 'admin-schedule.html', '?ym=2026-12', S);
      ok(/示範12月站/.test(await bodyText(pg)), '8-1 總覽先畫 12 月');
      eq(await pg.$$eval('#holmiss', (x) => x.length), 0, '8-2 2026 年不顯示提示');
      S.calls.length = 0;
      await tripleNext(pg);
      eq(await h1(pg), '2027 / 03', '8-3 標題馬上跳到三個月後');
      ok(await isStale(pg) && (await navBtns(pg)).length === 2, '8-4 載入中按鈕列還在、下面變淡');
      await pg.waitForTimeout(900);
      eq(loads(S, 'schedOverview'), ['2027-03'], '8-5 只去載最後那個月');
      ok(/示範03月站/.test(await bodyText(pg)), '8-6 畫出三個月後');
      ok(!!(await pg.$('#holmiss')), '8-7 2027 年沒資料：有提示');
      S.gasFail['2027-04'] = 'err'; S.engFlag['2027'] = undefined;
      await pg.click('#next'); await pg.waitForTimeout(800);
      ok(!!(await pg.$('#sc-err #sc-retry')) && (await navBtns(pg)).length === 2, '8-8 失敗：錯誤加重試鈕、按鈕列還在');
      await shot(pg, '8-admin-fail');
      delete S.gasFail['2027-04']; await pg.click('#sc-retry'); await pg.waitForTimeout(700);
      ok(/示範04月站/.test(await bodyText(pg)) && !(await pg.$('#sc-err')), '8-9 重試成功');
      eq(await pg.$$eval('.otabs span.on', (x) => x.map((e) => e.textContent)), ['排班'], '8-10 老闆分頁列照舊');
      await ctx.close();
    }
    // 9. 畫面上是記憶裡或上一次讀到的班表：核可、退回、變更決定、改班鎖住，看得出鎖住、寫一句白話；讀到最新的自動解鎖；樣式被繞過也送不出去
    const WAIT_T = '正在讀最新的班表，讀到才能核可或退回。', FAIL_T = '班表這次沒讀到，按重試讀到最新的才能核可或退回。', FATAL_T = '班表這次沒讀到，請關掉這頁重新開啟，讀到最新的才能核可或退回。';
    const sent = (S, fns) => S.calls.filter((c) => fns.indexOf(c.fn) >= 0).length;
    const lockNote = (pg) => pg.$eval('#declock', (e) => e.innerText).catch(() => '');
    {
      const S = server(); S.st['2026-12'] = '待核可'; S.chg = { '2026-12': [{ reqId: 'RQ-1', empId: 'EMP002', empName: '示範員工', apId: 'AP-1', desc: '示範12月站：12/10 上午 → 12/11 上午', reason: '客戶要求' }] };
      S.acts.schedApprove = { resp: () => ({ ok: true, apId: 'AP-1' }) }; S.acts.schedReject = { resp: () => ({ ok: true }) }; S.acts.schedChangeDecide = { resp: () => ({ ok: true }) };
      const { ctx, pg } = await open(browser, 'admin-schedule.html', '?ym=2026-12', S);
      pg.on('dialog', (d) => d.accept());
      const dis = () => pg.$$eval('[data-approve],[data-rj],[data-chg],[data-chgno],[data-rjgo],[data-chgno2]', (x) => x.map((e) => e.disabled));
      eq(await lockNote(pg), '', '9-1 總覽：這次讀到的：不鎖');
      ok((await dis()).length === 6 && (await dis()).every((d) => !d), '9-2 總覽：按鈕可按');
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 1500;
      await pg.click('#prev'); await pg.waitForTimeout(150);
      ok(/示範12月站/.test(await bodyText(pg)) && !(await isStale(pg)), '9-3 總覽：切回來先用記憶畫');
      eq(await lockNote(pg), WAIT_T, '9-4 總覽：重讀中寫明讀到才能核可或退回');
      ok((await dis()).every((d) => d), '9-5 總覽：核可、退回、變更決定都鎖住');
      await shot(pg, '9-admin-locked');
      await pg.evaluate(() => document.querySelectorAll('[data-approve],[data-rjgo],[data-chg],[data-chgno2]').forEach((b) => { b.disabled = false; const ta = b.parentNode.querySelector('textarea'); if (ta) ta.value = '示範原因'; b.click(); }));
      await pg.waitForTimeout(300);
      eq(sent(S, ['schedApprove', 'schedReject', 'schedChangeDecide']), 0, '9-6 總覽：樣式被繞過也送不出去');
      eq(await pg.$eval('#msg', (e) => e.textContent), WAIT_T, '9-7 總覽：按了講白為什麼不能按');
      await pg.waitForTimeout(1600);
      eq(await lockNote(pg), '', '9-8 總覽：讀到最新的自動解鎖');
      ok((await dis()).every((d) => !d), '9-9 總覽：按鈕恢復可按');
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 0; S.gasFail['2026-12'] = 'err';
      await pg.click('#prev'); await pg.waitForTimeout(700);
      ok(/示範12月站/.test(await bodyText(pg)) && !!(await pg.$('#sc-retry')), '9-10 總覽：讀失敗保留上一次、有重試');
      eq(await lockNote(pg), FAIL_T, '9-11 總覽：讀失敗寫明按重試讀到最新的才能核可或退回');
      ok((await dis()).every((d) => d), '9-12 總覽：讀失敗也鎖住');
      ok(await pg.$eval('#prev', (e) => !e.disabled) && await pg.$eval('#sc-retry', (e) => !e.disabled), '9-13 總覽：切月與重試不受影響');
      delete S.gasFail['2026-12']; await pg.click('#sc-retry'); await pg.waitForTimeout(700);
      ok(await lockNote(pg) === '' && (await dis()).every((d) => !d), '9-14 總覽：重試讀到後解鎖');
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasFail['2026-12'] = 'not_staff';
      await pg.click('#prev'); await pg.waitForTimeout(700);
      ok(/示範12月站/.test(await bodyText(pg)) && !(await pg.$('#sc-retry')), '9-16 總覽：讀取被拒保留上一次、沒有重試鈕');
      eq(await lockNote(pg), FATAL_T, '9-17 總覽：讀取被拒的鎖住提示不叫人按重試');
      ok(!/重試/.test(await lockNote(pg)) && (await dis()).every((d) => d), '9-18 總覽：讀取被拒也鎖住、提示沒有重試兩個字');
      delete S.gasFail['2026-12']; await pg.click('#next'); await pg.waitForTimeout(700); await pg.click('#prev'); await pg.waitForTimeout(700);
      ok(await lockNote(pg) === '' && (await dis()).every((d) => !d), '9-19 總覽：重新讀到後解鎖');
      await pg.click('[data-approve]'); await pg.waitForTimeout(400);
      eq(sent(S, ['schedApprove']), 1, '9-15 總覽：解鎖後核可照常送出');
      await ctx.close();
    }
    {
      const S = server(); S.st['2026-12'] = '待核可'; S.acts.schedApprove = { resp: () => ({ ok: true, apId: 'AP-1' }) }; S.acts.schedReject = { resp: () => ({ ok: true }) };
      const { ctx, pg } = await open(browser, 'schedule.html', AS, S);
      pg.on('dialog', (d) => d.accept());
      const dis = () => pg.$$eval('#b-approve,#b-reject,#b-rj-go', (x) => x.map((e) => e.disabled));
      eq(await lockNote(pg), '', '9-21 代看：這次讀到的：不鎖');
      ok((await dis()).length === 3 && (await dis()).every((d) => !d), '9-22 代看：按鈕可按');
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 1500;
      await pg.click('#prev'); await pg.waitForTimeout(150);
      ok(/示範12月站/.test(await bodyText(pg)), '9-23 代看：切回來先用記憶畫');
      eq(await lockNote(pg), WAIT_T, '9-24 代看：重讀中寫明讀到才能核可或退回');
      ok((await dis()).every((d) => d), '9-25 代看：核可、退回鎖住');
      ok(await pg.$eval('.chip[data-k]', (e) => getComputedStyle(e).pointerEvents === 'none'), '9-26 代看：月曆上的班不能點改');
      await shot(pg, '9-as-locked');
      await pg.evaluate(() => { ['b-approve', 'b-rj-go'].forEach((id) => { const b = document.getElementById(id); b.disabled = false; }); document.getElementById('b-rj-why').value = '示範原因'; document.getElementById('b-approve').click(); document.getElementById('b-rj-go').click(); });
      await pg.evaluate(() => document.querySelector('.day[data-d="2026-12-10"] .chip[data-k]').click()); await pg.waitForTimeout(150);
      ok(!(await pg.$('#sh-save')), '9-28 代看：鎖住時點班不開改班表單');
      eq(await pg.$eval('#msg', (e) => e.textContent), WAIT_T, '9-28b 代看：點班講白為什麼不能改');
      await pg.evaluate(() => document.querySelector('.day[data-d="2026-12-15"]').click()); await pg.waitForTimeout(150);
      ok(!(await pg.$('#ad-save')) && !(await pg.$('#sheet.on')), '9-28c 代看：鎖住時點空白日不開加班表單');
      await pg.waitForTimeout(300);
      eq(sent(S, ['schedApprove', 'schedReject', 'schedMove']), 0, '9-27 代看：樣式被繞過也送不出核可、退回、改班');
      await pg.evaluate(() => { const m = document.getElementById('mask'); if (m) m.click(); });
      await pg.waitForTimeout(1600);
      ok(await lockNote(pg) === '' && (await dis()).every((d) => !d), '9-29 代看：讀到最新的自動解鎖');
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 0; S.gasFail['2026-12'] = 'err';
      await pg.click('#prev'); await pg.waitForTimeout(700);
      eq(await lockNote(pg), FAIL_T, '9-30 代看：讀失敗寫明按重試讀到最新的才能核可或退回');
      ok((await dis()).every((d) => d) && !!(await pg.$('#sc-retry')), '9-31 代看：讀失敗鎖住、重試還在');
      delete S.gasFail['2026-12']; await pg.click('#sc-retry'); await pg.waitForTimeout(700);
      ok(await lockNote(pg) === '' && (await dis()).every((d) => !d), '9-32 代看：重試讀到後解鎖');
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasFail['2026-12'] = 'not_staff';
      await pg.click('#prev'); await pg.waitForTimeout(700);
      eq(await lockNote(pg), FATAL_T, '9-34 代看：讀取被拒的鎖住提示不叫人按重試');
      ok(!/重試/.test(await lockNote(pg)) && (await dis()).every((d) => d) && !(await pg.$('#sc-retry')), '9-35 代看：讀取被拒鎖住、沒有重試鈕、提示沒有重試兩個字');
      delete S.gasFail['2026-12']; await pg.click('#next'); await pg.waitForTimeout(700); await pg.click('#prev'); await pg.waitForTimeout(700);
      ok(await lockNote(pg) === '' && (await dis()).every((d) => !d), '9-36 代看：重新讀到後解鎖');
      await pg.click('#b-approve'); await pg.waitForTimeout(400);
      eq(sent(S, ['schedApprove']), 1, '9-33 代看：解鎖後核可照常送出');
      await ctx.close();
    }
    {
      const S = server();
      const { ctx, pg } = await open(browser, 'schedule.html', '?ym=2026-12', S);
      await pg.evaluate(() => { const b = document.querySelector('[data-view="month"]'); if (b) b.click(); });
      await pg.click('#next'); await pg.waitForTimeout(700);
      S.gasDelay['2026-12'] = 1500;
      await pg.click('#prev'); await pg.waitForTimeout(150);
      eq(await pg.$$eval('#declock', (x) => x.length), 0, '9-41 員工自己的班表：不套這個鎖');
      await ctx.close();
    }
  } catch (e) { fail++; console.log('FAIL 例外：' + (e && e.stack || e)); }
  await browser.close();
  console.log((fail ? 'FAIL' : 'PASS') + ' schedule-nav：' + pass + ' 過、' + fail + ' 失敗');
  process.exit(fail ? 1 : 0);
})();
