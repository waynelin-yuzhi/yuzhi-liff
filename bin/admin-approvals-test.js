// 後台核可中心清單本機測試（假登入＋假後端；Playwright 用系統已裝的 Chrome）。不連後端、不送出任何核可。
// 用法：node bin/admin-approvals-test.js [截圖資料夾]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.argv[2] || '';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'https://waynelin-yuzhi.github.io/yuzhi-liff/';
const ENGINE = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }

const tpe = (ms) => new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const NOW = Date.now(), H = 3600000;
const GO = 'https://script.google.com/macros/s/X/exec?page=go&id=';
const GI = 'https://script.google.com/macros/s/AKfycbynzrz0je8qvKDVPboArvJqvl0M6L9Xr0cZL5t0lyo/exec';
const LINE_U = 'U' + 'ab12'.repeat(8);
const it = (id, o) => Object.assign({ id, ts: tpe(NOW - 3 * H), from: '投稿方', type: 'generic', title: '示範卡 ' + id, status: '待核可', goUrl: GO + id }, o || {});
function fake(o) {
  o = o || {};
  const pending = [
    it('AP-9201', { type: 'copy', title: '示範花店 回覆稿', hasCustomer: true, contactId: LINE_U, health: { kind: 'wait', ageH: 3, expireAt: tpe(NOW + 45 * H) } }),
    it('AP-9202', { title: '示範月份 薪資待核發', toolUrl: GI + '?page=payroll', toolLabel: '開薪資頁', viewOnly: true, health: { kind: 'wait', ageH: 30, expireAt: tpe(NOW + 18 * H), nudged: true } }),
    it('AP-9203', { from: '員工排班', title: '示範員工 班表', reviewUrl: 'https://liff.line.me/2010719321-ArHcF3Kx/schedule.html?ym=2026-12', health: { kind: 'wait', ageH: 200, noExpire: true } }),
    it('AP-9204', { type: 'copy', title: '主動聯繫稿', hasCustomer: true, contactId: LINE_U, ts: tpe(NOW - 380 * H), health: { kind: 'ghost', ageH: 380, why: 'x' } }),
    it('AP-9205', { title: '銀行對帳', ts: tpe(NOW - 60 * H), health: { kind: 'stale', ageH: 60, expireAt: tpe(NOW - 12 * H) } }),
    it('AP-9206', { title: '[測試] 投稿路徑', health: { kind: 'test', ageH: 20 } }),
    it('AP-9207', { type: 'copy', title: '<img src=x onerror="window.__xss=1"> 代碼收件人', hasCustomer: true, contactId: 'CL-0012', health: { kind: 'wait', ageH: 1 } }),
    it('AP-9208', { title: '沒有處境欄位的舊回應', ts: tpe(NOW - 72 * H) }),
  ];
  return { ok: true, pending: o.pending || pending, recent: [it('AP-9001', { status: '已核可', decidedAt: tpe(NOW - H) })], dismissOn: o.dismissOn !== false };
}
const SB_STUB = `window.supabase = { createClient: function () { return { auth: {
  getSession: function () { return Promise.resolve({ data: { session: { access_token: 'tok', user: { email: 'boss@example.com' } } } }); },
  signOut: function () { window.__signedOut = (window.__signedOut || 0) + 1; return Promise.resolve({}); },
  signInWithOtp: function () { return Promise.resolve({}); }, verifyOtp: function () { return Promise.resolve({}); } } }; } };`;

async function open(browser, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const st = { calls: [] };
  await ctx.route('**/*', async (route) => {
    const u = route.request().url(), p0 = u.split('?')[0];
    if (p0.indexOf(BASE) === 0) {
      let f = path.join(ROOT, p0.slice(BASE.length)); if (/\/$/.test(p0)) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
      let body = fs.readFileSync(f, 'utf8');
      if (/\.html$/.test(f)) body = body.replace(/ integrity="[^"]*"/g, '');   // 假的 supabase-js 對不上 SRI
      return route.fulfill({ status: 200, contentType: /\.html$/.test(f) ? 'text/html; charset=utf-8' : 'application/javascript', body });
    }
    if (/cdn\.jsdelivr\.net\/npm\/@supabase/.test(u)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: SB_STUB });
    if (p0 === ENGINE) {
      let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      st.calls.push({ action: new URL(u).searchParams.get('action'), b });
      const r = o.engine ? o.engine(b, st) : fake(o);
      if (r.delay) await new Promise((res) => setTimeout(res, r.delay));
      return route.fulfill({ status: r.http || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.body || r) });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => { st.err = (st.err || '') + e.message; });
  await pg.goto(BASE + 'admin/approvals/' + (o.query || ''));
  await pg.waitForTimeout(o.wait || 700);
  return { ctx, pg, st };
}
const shot = async (pg, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); } };
const txt = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
const rowText = (pg, id) => pg.evaluate((i) => { const e = document.querySelector('[data-row="' + i + '"]'); return e ? e.innerText : ''; }, id);
const rowSec = (pg, id) => pg.evaluate((i) => { const e = document.querySelector('[data-row="' + i + '"]'); return e ? e.parentNode.id : ''; }, id);
const hrefs = (pg, id) => pg.evaluate((i) => Array.prototype.map.call(document.querySelectorAll('[data-row="' + i + '"] .acts a'), (a) => [a.textContent, a.getAttribute('href')]), id);

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    // 1 分區與件數
    let { ctx, pg, st } = await open(browser);
    await shot(pg, '1-list');
    ok(!st.err, '1-0 沒有腳本錯誤：' + st.err);
    const meta = await txt(pg, '#meta');
    ok(meta.indexOf('要你處理 4 件') >= 0, '1-1 要你處理只算正常的卡（4 張）：' + meta);
    ok(meta.indexOf('可能已失效 2 件') >= 0, '1-2 可能失效 2 件（含沒處境欄位但已掛 3 天的）：' + meta);
    ok(meta.indexOf('打不開 1 件') >= 0 && meta.indexOf('測試 1 件') >= 0, '1-3 打不開、測試各 1：' + meta);
    ok(await rowSec(pg, 'AP-9204') === 'ghost', '1-4 沒建完的卡在「打不開」區');
    ok(await rowSec(pg, 'AP-9205') === 'stale' && await rowSec(pg, 'AP-9208') === 'stale', '1-5 過期沒收與舊回應掛 3 天的卡在「可能失效」區');
    ok(await rowSec(pg, 'AP-9206') === 'test', '1-6 測試件在測試區');
    ok(await pg.evaluate(() => !document.querySelector('#testWrap details').open), '1-7 測試區預設收合');
    // 2 每張都有「要你做」與掛多久
    const r2 = await rowText(pg, 'AP-9202');
    ok(r2.indexOf('要你做：按「開薪資頁」去處理；這張卡按核可只代表你看過了') >= 0, '2-1 薪資卡講清楚要按哪顆與核可代表什麼：' + r2);
    ok(r2.indexOf('已掛 1 天 6 小時') >= 0 && r2.indexOf('自動收掉') >= 0 && r2.indexOf('提醒過一次') >= 0, '2-2 掛多久、何時自動收、提醒過：' + r2);
    ok((await rowText(pg, 'AP-9203')).indexOf('不會自動過期，要你決定') >= 0, '2-3 排班卡寫不會自動過期');
    ok((await rowText(pg, 'AP-9205')).indexOf('早就該自動收掉了') >= 0, '2-4 過期沒收的卡寫明');
    // 3 按鈕直達
    const t2 = await hrefs(pg, 'AP-9202');
    ok(t2.some((x) => x[0] === '開薪資頁' && /\/a\/macros\/example\.com\/s\/AKfycbynzrz0je8qvKDVPboArvJqvl0M6L9Xr0cZL5t0lyo\/exec\?page=payroll&authuser=boss%40example\.com/.test(x[1])), '3-1 工具鈕直接連工具頁並指定公司帳號：' + JSON.stringify(t2));
    const t3 = await hrefs(pg, 'AP-9203');
    ok(t3.some((x) => x[0] === '開排班審核頁' && x[1].indexOf('https://liff.line.me/') === 0), '3-2 排班卡直接給排班審核頁：' + JSON.stringify(t3));
    ok((await hrefs(pg, 'AP-9201')).some((x) => x[0] === '收件匣'), '3-3 LINE 代號的客服稿有收件匣');
    ok(!(await hrefs(pg, 'AP-9207')).some((x) => x[0] === '收件匣'), '3-4 收件人是客戶代碼就不給收件匣（收件匣認不出人）');
    ok(!(await hrefs(pg, 'AP-9204')).length, '3-5 沒建完的卡不給開核可頁與收件匣');
    ok(await pg.evaluate(() => /\/a\/macros\/example\.com\//.test(document.getElementById('gasLink').href)), '3-6 後台操作也指定公司帳號');
    ok(await pg.evaluate(() => !window.__xss), '3-7 標題有標籤不會執行');
    // 4 剛開過
    await pg.evaluate(() => { const a = document.querySelector('[data-row="AP-9201"] a[data-open]'); a.removeAttribute('target'); a.setAttribute('href', '#'); a.click(); });
    await pg.waitForTimeout(200);
    ok((await rowText(pg, 'AP-9201')).indexOf('剛開過，等結果') >= 0, '4-1 按開核可頁後標「剛開過，等結果」');
    // 5 收掉沒建完的卡：要按兩次
    await pg.click('[data-row="AP-9204"] button[data-arm]');
    ok(!st.calls.some((c) => c.b.op === 'dismiss'), '5-1 第一次按不送出');
    ok((await rowText(pg, 'AP-9204')).indexOf('確定收掉 AP-9204') >= 0, '5-2 第一次按後出現確定鈕');
    await pg.click('[data-row="AP-9204"] button[data-disarm]');
    ok(!(await rowText(pg, 'AP-9204')).includes('確定收掉'), '5-3 先不要可以取消');
    await pg.click('[data-row="AP-9204"] button[data-arm]');
    const before = st.calls.length;
    await pg.click('[data-row="AP-9204"] button[data-dismiss]');
    await pg.waitForTimeout(400);
    const dc = st.calls.filter((c) => c.b.op === 'dismiss');
    ok(dc.length === 1 && dc[0].b.id === 'AP-9204' && dc[0].b.confirm === 'AP-9204' && dc[0].action === 'adminApprovals', '5-4 第二次按才送，帶件號確認、沿用同一個動作：' + JSON.stringify(dc));
    ok(st.calls.length > before + 1, '5-5 收掉後重抓清單');
    await ctx.close();

    // 6 收掉失敗要講原因、不登出
    ({ ctx, pg, st } = await open(browser, { engine: (b) => b.op === 'dismiss' ? { http: 400, body: { ok: false, error: 'still_in_sheet', detail: '舊系統核可表其實有這張，請開核可頁處理' } } : fake() }));
    await pg.click('[data-row="AP-9204"] button[data-arm]');
    await pg.click('[data-row="AP-9204"] button[data-dismiss]');
    await pg.waitForTimeout(400);
    ok((await rowText(pg, 'AP-9204')).indexOf('沒有收掉：舊系統核可表其實有這張') >= 0, '6-1 收不掉時把原因寫在那一列');
    ok(!(await pg.evaluate(() => window.__signedOut)), '6-2 收不掉不會被登出');
    await ctx.close();

    // 7 開關沒開：不給收掉鈕，寫白話
    ({ ctx, pg, st } = await open(browser, { dismissOn: false }));
    ok(!(await pg.$('[data-row="AP-9204"] button')), '7-1 開關沒開不畫收掉鈕');
    const r7 = await rowText(pg, 'AP-9204');
    ok(r7.indexOf('不會送出任何東西；目前要請總管收掉') >= 0, '7-2 開關沒開：寫實話，要請總管收掉：' + r7);
    ok(r7.indexOf('系統管理者會收掉') < 0 && r7.indexOf('不用你處理') < 0, '7-3 不寫沒人會做的承諾');
    await ctx.close();

    // 8 網址帶搜尋字（從收件匣點件號過來）
    ({ ctx, pg, st } = await open(browser, { query: '?q=AP-9202' }));
    ok(await pg.evaluate(() => document.getElementById('q').value) === 'ap-9202', '8-1 搜尋框帶入件號');
    ok(await pg.evaluate(() => document.querySelectorAll('#pending [data-row]').length) === 1 && await rowSec(pg, 'AP-9202') === 'pending', '8-2 只列那一張');
    await ctx.close();

    // 9 全部只剩沒建完的卡：上面寫「目前沒有要你處理的件」
    ({ ctx, pg, st } = await open(browser, { pending: [it('AP-9204', { health: { kind: 'ghost', ageH: 300 } })] }));
    ok((await txt(pg, '#pending')).indexOf('目前沒有要你處理的件') >= 0, '9-1 只剩打不開的卡時，要你處理區是空的');
    await shot(pg, '9-only-ghost');
    await ctx.close();

    // 10 好幾個請求同時在跑：舊的晚回來不可蓋掉新的
    let n10 = 0;
    ({ ctx, pg, st } = await open(browser, { engine: (b) => {
      if (b.op) return fake();
      n10++;
      if (n10 === 2) return Object.assign(fake(), { delay: 1500 });   // 第二次（舊）慢回、還帶著那張
      if (n10 >= 3) return fake({ pending: [it('AP-9201', { health: { kind: 'wait', ageH: 3 } })] });   // 第三次（新）快回、那張已經收掉
      return fake();
    } }));
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await pg.waitForTimeout(150);
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await pg.waitForTimeout(2200);
    ok(n10 >= 3, '10-0 真的發了三次以上：' + n10);
    ok(!(await pg.$('[data-row="AP-9204"]')), '10-1 舊回應晚到不會把收掉的卡畫回來');
    ok(!!(await pg.$('[data-row="AP-9201"]')), '10-2 畫的是最後一次的回應');
    const src10 = fs.readFileSync(path.join(ROOT, 'admin/approvals/index.html'), 'utf8');
    ok(/var my = \+\+loadSeq;[\s\S]{0,80}if \(my !== loadSeq\) return;/.test(src10), '10-3 load 帶序號');
    await ctx.close();

    // 11 「只代表看過」要後台明確標了才寫；核可會執行或送出的卡優先講實話；工具與排班連結鎖到已知部署與 LIFF
    ({ ctx, pg, st } = await open(browser, { pending: [
      it('AP-9221', { title: '核可即執行又有工具頁', toolUrl: GI + '?page=equipment', toolLabel: '開設備文件庫', execAction: 'x', viewOnly: false, health: { kind: 'wait', ageH: 1 } }),
      it('AP-9222', { title: '有工具頁但後台沒標純顯示', toolUrl: GI + '?page=payroll', toolLabel: '開薪資頁', health: { kind: 'wait', ageH: 1 } }),
      it('AP-9223', { type: 'copy', title: '客服稿也帶了工具頁', hasCustomer: true, contactId: LINE_U, toolUrl: GI + '?page=quote', viewOnly: true, health: { kind: 'wait', ageH: 1 } }),
      it('AP-9224', { title: '別人的部署', toolUrl: 'https://script.google.com/macros/s/OTHER/exec?page=payroll', toolLabel: '開薪資頁', viewOnly: true, health: { kind: 'wait', ageH: 1 } }),
      it('AP-9225', { title: '大寫通行碼', toolUrl: GI + '?page=x&H=abc', viewOnly: true, health: { kind: 'wait', ageH: 1 } }),
      it('AP-9226', { title: '井號後通行碼', toolUrl: GI + '?page=x#token=abc', viewOnly: true, health: { kind: 'wait', ageH: 1 } }),
      it('AP-9227', { title: '別的 LIFF 的排班頁', reviewUrl: 'https://liff.line.me/1234567890-Other/schedule.html', health: { kind: 'wait', ageH: 1, noExpire: true } }),
      it('AP-9228', { title: 'liff.state 內層', toolUrl: 'https://liff.line.me/2010719321-ArHcF3Kx/x.html?liff.state=' + encodeURIComponent('/y.html?h=abc'), viewOnly: true, health: { kind: 'wait', ageH: 1 } }),
    ] }));
    const r11a = await rowText(pg, 'AP-9221');
    ok(r11a.indexOf('核可後系統會照卡上的內容執行') >= 0 && r11a.indexOf('只代表你看過了') < 0, '11-1 核可即執行的卡不寫只代表看過：' + r11a);
    const r11b = await rowText(pg, 'AP-9222');
    ok(r11b.indexOf('只代表你看過了') < 0 && r11b.indexOf('看細節，再開核可頁核可或退回') >= 0, '11-2 後台沒標純顯示就不寫只代表看過：' + r11b);
    ok((await rowText(pg, 'AP-9223')).indexOf('看客服擬的回覆') >= 0, '11-3 客服稿先講會送給客戶');
    for (const id of ['AP-9224', 'AP-9225', 'AP-9226', 'AP-9228']) {
      const hs = await hrefs(pg, id);
      ok(!hs.some((x) => /authuser=/.test(x[1]) && x[0] !== '開核可頁') && hs.length === 1, '11-4 ' + id + ' 連結沒過白名單：不給工具鈕、不帶信箱轉址：' + JSON.stringify(hs));
      ok((await rowText(pg, id)).indexOf('只代表你看過了') < 0, '11-5 ' + id + ' 連結沒過就不寫只代表看過');
    }
    ok(!(await hrefs(pg, 'AP-9227')).some((x) => x[0] === '開排班審核頁'), '11-6 別的 LIFF 的排班頁不給');
    const r11g = await rowText(pg, 'AP-9227');
    ok(r11g.indexOf('附的連結沒通過檢查，已擋下') >= 0 && r11g.indexOf('改用備用頁面') >= 0 && r11g.indexOf('到排班審核頁看班表') < 0, '11-7 排班審核頁被擋下：看得出是擋下，不叫他去排班審核頁：' + r11g);
    ok((await rowText(pg, 'AP-9222')).indexOf('已擋下') < 0, '11-8 連結沒問題的卡不寫擋下');
    await ctx.close();
    // 11-9 起：後台讀卡時標了工具連結被擋下（清單拿不到網址），要寫一句白話，不是只有按鈕不見
    ({ ctx, pg, st } = await open(browser, { pending: [
      it('AP-9231', { title: '附了別人網址的卡', linkBlocked: true, health: { kind: 'wait', ageH: 1 } }),
      it('AP-9232', { title: '核可即執行、連結被擋下', linkBlocked: true, execAction: 'x', health: { kind: 'wait', ageH: 1 } }),
    ] }));
    const r11i = await rowText(pg, 'AP-9231');
    ok(r11i.indexOf('附的連結沒通過檢查，已擋下') >= 0 && (await hrefs(pg, 'AP-9231')).length === 1, '11-9 工具連結被擋下：寫一句白話、只留開核可頁：' + r11i);
    const r11j = await rowText(pg, 'AP-9232');
    ok(r11j.indexOf('已擋下') >= 0 && r11j.indexOf('核可後系統會照卡上的內容執行') >= 0, '11-10 擋下的說明不蓋掉核可會執行的實話：' + r11j);
    await ctx.close();
    // 11-11 起：工具鈕字只用已知清單裡的字，投稿方寫的其他字一律換成「開處理頁」（按鈕與說明句都一樣）
    ({ ctx, pg, st } = await open(browser, { pending: [
      it('AP-9241', { title: '按鈕字不在清單（純顯示）', toolUrl: GI + '?page=payroll', toolLabel: '核可並送出', viewOnly: true, health: { kind: 'wait', ageH: 1 } }),
      it('AP-9242', { title: '按鈕字不在清單', toolUrl: GI + '?page=payroll', toolLabel: '核可並送出', health: { kind: 'wait', ageH: 1 } }),
      it('AP-9243', { title: '按鈕字在清單', toolUrl: GI + '?page=payroll', toolLabel: '開薪資頁', viewOnly: true, health: { kind: 'wait', ageH: 1 } }),
    ] }));
    for (const id of ['AP-9241', 'AP-9242']) {
      const hs = await hrefs(pg, id), tx = await rowText(pg, id);
      ok(hs.some((x) => x[0] === '開處理頁') && !hs.some((x) => x[0] === '核可並送出'), '11-11 ' + id + ' 工具鈕字不在清單就用開處理頁：' + JSON.stringify(hs));
      ok(tx.indexOf('按「開處理頁」') >= 0 && tx.indexOf('核可並送出') < 0, '11-12 ' + id + ' 說明句也用開處理頁：' + tx);
    }
    ok((await hrefs(pg, 'AP-9243')).some((x) => x[0] === '開薪資頁') && (await rowText(pg, 'AP-9243')).indexOf('按「開薪資頁」') >= 0, '11-13 清單裡的字照用');
    await ctx.close();

    // 12 重新整理失敗：其他區塊不留舊資料
    let n12 = 0;
    ({ ctx, pg, st } = await open(browser, { engine: () => (++n12 === 1 ? fake() : { http: 500, body: { ok: false, error: 'boom' } }) }));
    ok(await pg.evaluate(() => document.getElementById('staleWrap').style.display) === 'block', '12-0 第一次有掛太久區');
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await pg.waitForTimeout(600);
    ok(await pg.evaluate(() => ['staleWrap', 'ghostWrap', 'testWrap'].every((k) => document.getElementById(k).style.display === 'none')), '12-1 失敗後掛太久、打不開、測試區都收起來');
    ok((await txt(pg, '#meta')).indexOf('載入失敗，下面沒有最新資料') >= 0, '12-2 件數那行講清楚不是最新：' + (await txt(pg, '#meta')));
    await pg.fill('#q', 'AP');
    await pg.waitForTimeout(100);
    ok(!(await pg.$('[data-row]')), '12-3 打字搜尋也不會把舊資料畫回來');
    await ctx.close();
    // 12b 成功載入、再失敗、按篩選：畫面維持失敗字樣，不出現舊件數
    let n12b = 0;
    ({ ctx, pg, st } = await open(browser, { engine: () => (++n12b === 1 ? fake() : { http: 500, body: { ok: false, error: 'boom' } }) }));
    await pg.evaluate(() => { window.__fb = document.querySelector('#filters button[data-f="待核可"]'); });
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await pg.waitForTimeout(600);
    ok(!(await pg.$('#filters button')), '12b-1 失敗後篩選鈕上的舊件數一起收掉');
    await pg.evaluate(() => { window.__fb.onclick(); });   // 失敗前就綁好的篩選鈕（或同一刻點下去的）
    await pg.waitForTimeout(100);
    const m12b = await txt(pg, '#meta');
    ok(m12b.indexOf('載入失敗，下面沒有最新資料') >= 0 && m12b.indexOf('要你處理') < 0, '12b-2 按篩選後維持失敗字樣：' + m12b);
    ok(!(await pg.$('[data-row]')), '12b-3 按篩選不會把舊的卡畫回來');
    await ctx.close();
    // 12c 收掉的回應在失敗之後才回來：不把舊資料畫回來
    let n12c = 0;
    ({ ctx, pg, st } = await open(browser, { engine: (b) => b.op === 'dismiss' ? { delay: 900, http: 400, body: { ok: false, error: 'still_in_sheet', detail: '舊系統核可表其實有這張' } } : (++n12c === 1 ? fake() : { http: 500, body: { ok: false, error: 'boom' } }) }));
    await pg.click('[data-row="AP-9204"] button[data-arm]');
    await pg.click('[data-row="AP-9204"] button[data-dismiss]');
    await pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await pg.waitForTimeout(1400);
    const m12c = await txt(pg, '#meta');
    ok(m12c.indexOf('載入失敗，下面沒有最新資料') >= 0 && m12c.indexOf('要你處理') < 0 && !(await pg.$('[data-row]')), '12c-1 收掉的回應晚回來也不畫回舊資料：' + m12c);
    await ctx.close();

    // 13 工具連結白名單：核可頁與清單用同一段
    const blk = (f) => { const t = fs.readFileSync(path.join(ROOT, f), 'utf8'); const a = t.indexOf('  /* 工具連結白名單'), b = t.indexOf('    return u.href;\n  }\n', a); return a >= 0 && b > a ? t.slice(a, b) : 'missing:' + f; };
    ok(blk('admin/approvals/index.html') === blk('approve/index.html'), '13-1 兩頁的白名單一字不差');

    // 14 白名單規則本身（直接跑共用那一段）：參數裡包網址的繞法、預覽頁、liff.state 深度
    const L = new Function(blk('approve/index.html') + '    return u.href;\n  }\n  return { appLinkOk: appLinkOk, appLinkPlace: appLinkPlace, scheduleUrlOk: scheduleUrlOk, toolLabelOk: toolLabelOk };')();
    const PG = BASE, LF = 'https://liff.line.me/2010719321-ArHcF3Kx/', EV = encodeURIComponent('https://evil.example.com/x.pdf');
    const ls = (x) => 'liff.state=' + encodeURIComponent(x);
    const no = [
      [PG + 'pdf-view.html?src=' + EV, '14-1 預覽頁 src 指外部'], [PG + 'pdf-view.html?pdf=' + EV, '14-2 預覽頁 pdf 指外部'], [PG + 'pdf-view.html', '14-3 預覽頁本身'],
      [PG + 'share.html', '14-4 會讀外部網址的分享頁'], [PG + 'x.html', '14-5 沒點名的頁'], [LF + 'pdf-view.html?src=' + EV, '14-6 LIFF 沒點名的頁'],
      [PG + 'admin/billing/?src=' + EV, '14-7 值是網址'], [PG + 'admin/billing/?src=' + encodeURIComponent('//evil.example.com/x'), '14-8 值是 // 開頭'],
      [PG + 'admin/billing/?next=' + encodeURIComponent(GI + '?page=approve&h=abc'), '14-9 值是帶通行碼的舊系統網址'],
      [PG + 'admin/billing/?next=' + encodeURIComponent('x?h=abc'), '14-10 值含巢狀參數'], [PG + 'admin/billing/#src=' + EV, '14-11 # 後面也查'],
      [LF + '?' + ls('/pdf-view.html?src=x'), '14-12 liff.state 裡層的頁也要點名'], [LF + '?' + ls('/schedule.html?src=' + EV), '14-13 liff.state 裡層值是網址'],
      [LF + '?' + ls('/schedule.html?' + ls('/schedule.html?src=' + EV)), '14-14 巢狀兩層裡面包外部網址'],
      [LF + '?' + ls('/schedule.html?' + ls('/schedule.html?' + ls('/schedule.html'))), '14-15 超過深度上限'],
      [PG + 'admin/billing/?' + ls('/schedule.html?ym=2026-12'), '14-16 不是 LIFF 的網址 liff.state 不算例外'],
    ];
    for (const [u, m] of no) ok(L.appLinkOk(u) === '' && L.appLinkPlace(u) === '', m + '：' + u);
    ok(!!L.appLinkOk(LF + '?' + ls('/schedule.html?' + ls('/schedule.html?ym=2026-12'))), '14-17 巢狀兩層剛好到深度上限照收');
    ok(L.appLinkOk(PG + 'admin/billing/?ar=AR0012&ym=2026-12') === PG + 'admin/billing/?ar=AR0012&ym=2026-12', '14-18 點名的頁帶一般參數照收');
    ok(L.appLinkOk(GI + '?page=demo&h=abc') === '' && L.appLinkPlace(GI + '?page=demo&h=abc') === GI + '?page=demo&h=abc', '14-19 帶通行碼的公司頁：不可直連，但認得是公司的頁');
    ok(L.appLinkPlace(GI + '?page=quote&back=' + EV) === '', '14-20 舊系統網址的參數也查');
    ok(L.scheduleUrlOk(LF + 'schedule.html?ym=2026-12&emp=E1') !== '' && L.scheduleUrlOk(PG + 'staff/schedule.html?ym=2026-12') !== '', '14-21 排班頁兩種寫法都收');
    ok(L.scheduleUrlOk(LF + 'admin-schedule.html') === '' && L.scheduleUrlOk(PG + 'staff/schedule.html?next=' + EV) === '', '14-22 排班頁以外或參數包網址不收');
    ok(L.toolLabelOk('開薪資頁') === '開薪資頁' && L.toolLabelOk('核可不會動到錢') === '', '14-23 按鈕字只用已知清單');

    // 15 系統存進 Drive 的檔（客戶用印回傳、賀卡成品）照舊開得了；Drive 只收單一檔案的檢視頁
    const DV = 'https://drive.google.com/file/d/1AbC_d-9xYz/view';
    ok(L.appLinkOk(DV + '?openExternalBrowser=1') === DV + '?openExternalBrowser=1', '15-1 用印回傳檔的檢視頁照收');
    ok(L.appLinkOk(DV + '?usp=drivesdk') === DV + '?usp=drivesdk', '15-2 賀卡成品的檢視頁照收');
    ok(L.toolLabelOk('看回傳檔') === '看回傳檔' && L.toolLabelOk('開 PNG 成品') === '開 PNG 成品', '15-3 兩張卡的按鈕字在清單裡');
    const dno = [
      [DV + '?openExternalBrowser=1&next=' + EV, '15-4 Drive 多帶別的參數'], [DV + '#x', '15-5 Drive 帶 # 後面'], ['https://drive.google.com/drive/folders/1AbC', '15-6 Drive 資料夾'],
      ['https://drive.google.com/file/d/1AbC/edit', '15-7 Drive 編輯頁'], ['https://drive.google.com/uc?id=1AbC&export=download', '15-8 Drive 下載網址'], ['https://drive.google.com.evil.example.com/file/d/1AbC/view', '15-9 假冒網域'],
      ['https://docs.google.com/document/d/1AbC/edit', '15-10 其他 Google 服務'], [DV + '?h=abc', '15-11 Drive 帶通行碼'],
    ];
    for (const [u, m] of dno) ok(L.appLinkOk(u) === '' && L.appLinkPlace(u) === '', m + '：' + u);
    // 16 dev、devtoken 會讓員工頁換成別人的身分：不管直連或經轉場頁都不收；值開頭是空白也不收
    for (const [u, m] of [
      [PG + 'staff/schedule.html?dev=1&devToken=X1', '16-1 本站排班頁帶換身分參數'], [LF + 'schedule.html?DEV=1', '16-2 LIFF 排班頁大寫也擋'],
      [LF + '?' + ls('/schedule.html?devtoken=X1'), '16-3 liff.state 裡層也擋'], [GI + '?page=demo&h=abc&devToken=X1', '16-4 帶通行碼的公司頁也擋'],
      [PG + 'admin/billing/?src=+javascript:alert(1)', '16-5 值開頭是空白'], [PG + 'admin/billing/?src=%20javascript:alert(1)', '16-6 值開頭是編碼過的空白'], [PG + 'admin/billing/?src=%09x', '16-7 值含控制字元'],
    ]) ok(L.appLinkOk(u) === '' && L.appLinkPlace(u) === '' && L.scheduleUrlOk(u) === '', m + '：' + u);
    ok(L.appLinkOk(PG + 'admin/billing/?q=a+b') !== '', '16-8 值中間有空白照收');
    // 17 行事曆格式巡檢卡的 Google 日曆首頁：只收那一個固定網址，其他 Google 網址不收
    const CAL = 'https://calendar.google.com/calendar/r';
    ok(L.appLinkOk(CAL) === CAL && L.toolLabelOk('開 Google 日曆') === '開 Google 日曆', '17-1 巡檢卡的日曆首頁照收、按鈕字在清單裡');
    for (const u of [CAL + '?', CAL + '?h=abc', CAL + '?tab=mc', CAL + '#x', CAL + '#', CAL + '/', 'https://calendar.google.com/calendar/u/0/r', 'https://calendar.google.com/', 'https://CALENDAR.google.com/calendar/r',
      'https://calendar.google.com:443/calendar/r', 'https://calendar.google.com/calendar/%72', 'http://calendar.google.com/calendar/r', 'https://u:p@calendar.google.com/calendar/r', 'https://calendar.google.com.evil.example.com/calendar/r',
      'https://www.google.com/calendar/r', 'https://mail.google.com/', 'https://docs.google.com/calendar/r']) ok(L.appLinkOk(u) === '' && L.appLinkPlace(u) === '', '17-2 其他 Google 網址不收：' + u);
    // 18 剪片送審卡的封面工作台：點名收，只收影片網址 v，影片只收公司自己的影片儲存；排刀台不收
    const CS = PG + 'previews/cover-studio.html', VB = 'https://ytlakkxrbookftluulbo.supabase.co/storage/v1/object/public/reels-publish/', en = encodeURIComponent;
    const csOk = CS + '?v=' + en(VB + 'zw01-v6.mp4');
    ok(L.appLinkOk(csOk) === csOk && L.appLinkPlace(csOk) === csOk, '18-1 封面工作台帶公司影片網址照收');
    ok(L.appLinkOk(CS + '?v=' + en(VB + 'zw01-v6.mp4?t=1735000000')) !== '', '18-2 影片網址帶快取戳照收');
    ok(L.toolLabelOk('開封面工作台') === '開封面工作台' && L.toolLabelOk('開排刀台') === '', '18-3 按鈕字收「開封面工作台」、拿掉「開排刀台」');
    for (const [u, m] of [
      [CS, '18-4 沒帶影片網址'], [CS + '?v=' + en('https://evil.example.com/v.mp4'), '18-5 影片在別的網域'], [CS + '?v=' + en('http://ytlakkxrbookftluulbo.supabase.co/storage/v1/object/public/reels-publish/a.mp4'), '18-6 影片不是 https'],
      [CS + '?v=' + en('https://ytlakkxrbookftluulbo.supabase.co/storage/v1/object/public/other/a.mp4'), '18-7 公司儲存的別的桶'], [CS + '?v=' + en('https://ytlakkxrbookftluulbo.supabase.co.evil.example.com/storage/v1/object/public/reels-publish/a.mp4'), '18-8 假冒網域'],
      [CS + '?v=' + en('https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api?action=x'), '18-9 公司網域的其他路徑'], [CS + '?v=' + en(VB + '..%2Fother%2Fa.mp4'), '18-10 編碼過的上一層'],
      [CS + '?v=' + en(VB + '%2e%2e/%2e%2e/x'), '18-11 編碼過的 ..'], [CS + '?v=' + en(VB + 'a.mp4#x'), '18-12 影片網址帶 #'], [CS + '?v=' + en(VB + 'a.mp4') + '#x', '18-13 工作台帶 #'],
      [CS + '?v=' + en(VB + 'a.mp4') + '&c=' + en('https://evil.example.com/c.png'), '18-14 多帶別的參數'], [CS + '?V=' + en(VB + 'a.mp4'), '18-15 參數名大寫'], [CS + '?v=' + en(VB + 'a.mp4') + '&v=' + en(VB + 'b.mp4'), '18-16 帶兩次'],
      [CS + '?v=' + en(VB + 'a.mp4?h=abc'), '18-17 影片網址裡帶通行碼'], [CS + '?v=' + en(VB + 'a.mp4?next=' + en('https://evil.example.com/')), '18-18 網址裡再包網址'], [CS + '?v=' + en(en(VB + 'a.mp4')), '18-19 編碼兩次'],
      [CS + '?v=' + en('https://u:p@ytlakkxrbookftluulbo.supabase.co/storage/v1/object/public/reels-publish/a.mp4'), '18-20 影片網址帶帳密'], [CS + '?v=' + en(' ' + VB + 'a.mp4'), '18-21 值開頭是空白'],
      [CS + '?v=' + en('javascript:alert(1)'), '18-22 腳本'], [CS + '?v=' + en(VB + 'a.mp4') + '&dev=1', '18-23 帶換身分參數'], [CS + '?v=' + en(LF + 'schedule.html?dev=1'), '18-24 影片網址換成員工頁'],
      [PG + 'previews/pov02-editor.html', '18-25 單支片寫死的頁'], [PG + 'reels-tuner.html', '18-26 舊微調台'], [PG + 'panel/index.html', '18-27 排刀台'], [PG + 'studio.html', '18-28 沒點名的工作台'],
    ]) ok(L.appLinkOk(u) === '' && L.appLinkPlace(u) === '', m + '：' + u);
  } finally { await browser.close(); }
  console.log((fail ? 'FAIL' : 'OK') + '  pass=' + pass + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
})();
