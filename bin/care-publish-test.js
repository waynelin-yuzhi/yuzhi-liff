// 月報審閱與總覽頁本機測試（假登入＋假後端；Playwright 用系統已裝的 Chrome）。不連後端、不做任何真的寫入。
// 用法：node bin/care-publish-test.js [截圖資料夾]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const ROOT = path.join(__dirname, '..'), SHOTS = process.argv[2] || '';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'https://waynelin-yuzhi.github.io/yuzhi-liff/', ENGINE = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
const HASH = 'ab'.repeat(32), id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), YM = '2026-11';
const send = (o) => Object.assign({ sendId: id(900), sendNo: 1, try: 1, versionNo: 1, state: 'ok', stateText: '已送達', lineAccepted: false, recipientMask: 'C1**9', finishedAt: '2026-12-02T02:00:00Z' }, o);
const V = { no: 1, pages: 6, at: '2026-12-01T02:00:00Z', matchesContent: true };
const it = (n, status, statusText, actions, o) => Object.assign({ issueId: id(n), siteCode: 'T' + String(n).padStart(3, '0'), siteName: '每週｜示範館' + n + ' | 示範公司', clientId: 'X', clientName: '示範客戶' + n, ym: YM, status, statusText, reportsReady: true, contentHash: HASH, reviewed: true, reviewedBy: 'admin-app:boss@example.com', reviewedAt: '2026-12-01T01:00:00Z', changedAfterReview: false, version: V, sendAfter: null, resendPending: false, sendCount: 0, lastSendNo: null, send: null, stops: [], actions }, o || {});
const NOREV = { reviewed: false, reviewedBy: null, reviewedAt: null, version: null };
const ITEMS = () => [
  it(1, 'waiting_reports', '等回報', ['skip'], Object.assign({}, NOREV, { stops: [{ code: 'waiting_reports', text: '還有回報沒交齊，或照片還在補傳' }] })),
  it(2, 'pending_review', '等人看過', ['review', 'skip'], NOREV),
  it(3, 'issue_failed', '產檔失敗，要按重產', ['reissue', 'skip'], { stops: [{ code: 'pdf_failed', text: '印檔失敗' }] }),
  it(4, 'queued', '已排定，等時間送出', ['reissue', 'skip'], { sendAfter: '2026-12-25T02:00:00Z' }),
  it(5, 'sent', '已送達 LINE', ['reissue', 'resend'], { sendCount: 1, lastSendNo: 1, send: send() }),
  it(6, 'send_unknown', '不確定有沒有送到，要人看對話', ['resolveReceived', 'resolveNotReceived'], { send: send({ state: 'unknown', stateText: '不確定有沒有送到' }), stops: [{ code: 'send_unknown', text: '不知道有沒有送到' }] }),
  it(7, 'send_rejected', '確定沒送成', ['reissue', 'skip', 'resend'], { send: send({ state: 'rejected', stateText: '確定沒送成', lineAccepted: true }), stops: [{ code: 'rejected', text: '紀錄是沒送成，但 LINE 可能已經收下，先看對話再決定' }] }),
  it(8, 'skipped', '已跳過，不會送', ['restore'], { stops: [{ code: 'skip_no_line', text: '沒有綁 LINE' }] }),
  it(9, 'sent', '已送達 LINE', ['review'], { sendCount: 1, lastSendNo: 1, send: send(), reviewed: false, changedAfterReview: true, stops: [{ code: 'changed_after_review', text: '看過之後內容又變了，要重看' }] }),
  it(10, 'not_created', '還沒有月報', [], Object.assign({}, NOREV, { issueId: null, clientName: '<img src=x onerror="window.__xss=1">', stops: [{ code: 'not_created', text: '發行還沒查到這一家' }] })),
];
const ENG = (o) => Object.assign({ issueOn: true, issueWhy: '', jobs: { carePublishIssue: true, carePublishSend: true, carePublishRecover: true }, blockedTruncated: false, sendMode: 'all', sendWhy: '', sendSites: null, sendCheckedAt: new Date(Date.now() - 4 * 60000).toISOString(), pause: null }, o);
const over = (o) => Object.assign({ ok: true, op: 'overview', ym: YM, owner: 'engine', writable: true, items: ITEMS(), others: [], counts: {}, engine: ENG() }, o);
const pic = (n) => ({ url: 'https://files.example.com/' + n + '.png' }), gone = (why) => ({ url: '', why });
const COVER = 'cover-v1:' + 'cd'.repeat(32);
const PRINT = (o) => Object.assign({ siteName: '示範全名公司', address: '示範市示範路 1 號', cycle: '週養護', visitCount: 1, issueCount: 1, missingCount: 1, tasks: [{ name: '澆水', count: 1 }], observation: '示範觀察句', issues: [{ zone: '大廳', desc: '葉片發黃', status: '已處理', reported: '已處理', auto: false }] }, o);
const cont = (o, after) => Object.assign({ ok: true, contentHash: HASH, coverHash: COVER, photosCode: '', recorded: true, reportCount: 1, photosMissing: after && after.why ? [{ date: '2026/11/05', zone: '大廳', side: 'after', no: 1, why: after.why, text: '照片讀取逾時' }] : [], data: { print: PRINT(), monthNote: '示範說明', missing: [{ date: '2026/11/12', reason: '示範店休' }], reports: [{ by: '養護專員：示範', reportDate: '2026/11/05', dayOfWeek: '四', startTime: '09:00', endTime: '10:00', tasks: ['澆水'], notes: '<b>備註</b>', zones: [{ name: '大廳', caption: '修剪', before: [pic(1)], after: [after || pic(2)], issues: [{ desc: '葉片發黃', status: '已處理' }], rep: [], repLabel: '' }] }] } }, o);
/* 舊版後端：沒有封面、指紋、代表照 */
const aged = () => { const c = cont(); delete c.coverHash; delete c.photosCode; delete c.data.print; delete c.data.reports[0].zones[0].rep; delete c.data.reports[0].zones[0].repLabel; return c; };
const detail = (i, o) => Object.assign({ ok: true, op: 'detail', owner: 'engine', item: i, content: cont(), versions: i.version ? [V] : [], sends: i.send ? [i.send] : [], history: [{ at: '2026-12-01T01:00:00Z', actor: 'admin-app:boss@example.com', action: 'review', result: 'ok', reason: '' }], historyTruncated: false, engine: ENG() }, o);
const SB = (inOk) => `window.__in=${inOk};window.supabase={createClient:function(){return{auth:{getSession:function(){var v=function(){return{data:{session:window.__in?{access_token:'tok',user:{email:window.__me||'boss@example.com'}}:null}}};if(window.__hang)return new Promise(function(y){window.__free=function(){y(v())}});return Promise.resolve(v())},signOut:function(){window.__in=false;return Promise.resolve({})},signInWithOtp:function(){return Promise.resolve({})},verifyOtp:function(){window.__in=true;window.__me=document.getElementById('gateEmail').value;return Promise.resolve({})}}}}};`;
const err = (op, error, detail, o) => ({ http: 400, body: Object.assign({ ok: false, op, error, detail }, o) });
const did = (b, o) => ({ body: Object.assign({ ok: true, op: b.op, requestId: b.requestId, outcome: 'applied', status: 'pending_issue', statusText: '已看過，等產檔' }, o) });

async function open(browser, o) {
  o = Object.assign({ w: 390, h: 844, login: true }, o);
  const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: 2 }), st = { reads: [], writes: [], log: [] };
  await ctx.route('**/*', async (route) => {
    const rq = route.request(), u = rq.url(), p0 = u.split('?')[0], cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (p0.indexOf(BASE) === 0) { const f = path.join(ROOT, p0.slice(BASE.length)); return fs.existsSync(f) && fs.statSync(f).isFile() ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(f, 'utf8').replace(/ integrity="[^"]*"/g, '') }) : route.fulfill({ status: 200, contentType: 'text/html', body: 'old' }); }
    if (/@supabase/.test(u) && o.noSb) return route.abort('failed');
    if (/@supabase/.test(u)) return route.fulfill({ contentType: 'application/javascript', body: SB(o.login) + (o.sbExtra || '') });
    if (/files\.example/.test(u) && o.photo) { const r = o.photo(u); if (r === 'hang') return; if (r) return route.abort('failed'); }
    if (/files\.example/.test(u)) return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88"><rect width="88" height="88" fill="#A8B59E"/></svg>' });
    if (p0 === ENGINE) {
      if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const a = new URL(u).searchParams.get('action'), b = JSON.parse(rq.postData() || '{}'); let r;
      if (a === 'adminCareReview') { st.reads.push('content'); r = { http: 500, body: {} }; }
      else if (b.op === 'overview') { st.reads.push('overview'); r = o.over ? (typeof o.over === 'function' ? o.over(b, st) : o.over) : { body: over() }; }
      else if (b.op === 'detail') { st.reads.push('detail'); r = o.detail ? o.detail(b) : { body: detail(ITEMS().find((x) => x.issueId === b.issueId)) }; }
      else { st.writes.push(b); r = o.write ? o.write(b, st.writes.length) : did(b); }
      if (r.hang) return; if (r.abort) return route.abort('failed');
      return route.fulfill({ status: r.http || 200, contentType: r.raw ? 'text/html' : 'application/json', headers: cors, body: r.raw || JSON.stringify(r.body) });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => st.log.push(e.message));
  if (o.clock) await pg.clock.install();
  if (o.init) await pg.addInitScript(o.init);
  await pg.goto(BASE + 'admin/care/publish.html?ym=' + YM); await pg.waitForTimeout(o.wait || 400);
  return { ctx, pg, st };
}
const shot = async (pg, name, full) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: full !== false }); } };
const text = (pg, s) => pg.evaluate((q) => { const e = document.querySelector(q || 'body'); return e ? e.innerText : ''; }, s);
const wait = (pg, ms) => pg.waitForTimeout(ms || 350);
const go = async (pg, n) => { await pg.click('[data-site="T' + String(n).padStart(3, '0') + '"] .btn'); await wait(pg); };
const act = async (pg, a) => { await pg.click('[data-act="' + a + '"]'); await wait(pg, 120); };
const press = async (pg, t) => { await pg.click('#dlg .btn:text-is("' + t + '")'); await wait(pg); };
const wide = (pg) => pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  let r, t;
  for (const [n, w, h] of [['m', 390, 844], ['d', 1280, 900]]) {
    r = await open(browser, { w, h, over: { body: over({ others: [{ code: 'x', text: '有回報對不到案場', siteCode: 'T099' }] }) } }); t = await text(r.pg);
    ok(/全部 10/.test(t) && /對不到下面的案場/.test(t) && /T099：有回報對不到案場/.test(t), n + ' 總覽與對不到的案件'); ok(/全部開放/.test(t), n + ' 系統狀態');
    const nums = await r.pg.evaluate(() => Array.from(document.querySelectorAll('[data-f]')).map((b) => Number(b.textContent.split(' ').pop()))); ok(nums[0] === nums.slice(1).reduce((a, b) => a + b, 0), n + ' 各類加起來等於全部 ' + nums);
    ok(await r.pg.evaluate(() => Array.from(document.querySelectorAll('.row')).every((x) => x.querySelectorAll('.chip').length === 1)), n + ' 每項一個主狀態'); ok(!await wide(r.pg), n + ' 總覽沒有橫向捲動'); await shot(r.pg, 'publish-overview-' + n);
    await r.pg.click('[data-f=fix]'); ok(await r.pg.locator('.row').count() === 3, n + ' 篩要處理'); await r.pg.click('[data-f=review]');
    await go(r.pg, 2); t = await text(r.pg); ok(/養護專員：示範/.test(t) && /沒有到場：2026\/11\/12　示範店休/.test(t) && /<b>備註<\/b>/.test(t) && /葉片發黃/.test(t) && /示範說明/.test(t), n + ' 明細有回報內容'); ok(r.st.reads.join() === 'overview,detail', n + ' 內容與指紋只讀一次，不叫別的動作'); ok(!await wide(r.pg), n + ' 明細沒有橫向捲動');
    ok(!await r.pg.evaluate(() => window.__xss) && await r.pg.evaluate(() => Array.from(document.querySelectorAll('#body a')).every((a) => /^https:/.test(a.href))), n + ' 文字跳脫、網址只收 https'); await shot(r.pg, 'publish-detail-' + n); ok(!r.st.log.length, n + ' 沒有程式錯誤 ' + r.st.log); await r.ctx.close();
  }

  const screens = [
    ['disabled', err('overview', 'disabled', '這個功能還沒開'), /還沒開放/, /讀取失敗|全部 0/],
    ['gas', { body: { ok: true, op: 'overview', ym: YM, owner: 'gas', writable: false, note: '這個月份還是舊系統在管，請到舊的養護後台操作', items: [], others: [], counts: {}, engine: null } }, /還是舊系統在管/, /沒有案場|沒有需要月報/],
    ['readfail', err('overview', 'read_failed', '資料沒有讀齊，請重新整理；不代表沒事', { what: 'zz_part' }), /讀取失敗[\s\S]*沒有讀齊/, /zz_part|全部 0|沒有需要月報/],
    ['owner', err('overview', 'owner_unreadable', '讀不到這個月份歸哪邊，先不動作'), /讀取失敗[\s\S]*歸哪邊/, /沒有需要月報/],
    ['offline', { abort: true }, /讀取失敗/, /沒有需要月報/], ['500', { http: 500, body: {} }, /讀取失敗/, /沒有需要月報/], ['halfbody', { body: { ok: true, ym: YM, owner: 'engine' } }, /讀取失敗/, /沒有需要月報/],
    ['empty', { body: over({ items: [] }) }, /沒有需要月報的案場/, /讀取失敗/], ['403', { http: 403, body: { ok: false, error: 'forbidden' } }, /重新進入/, /沒有需要月報/],
  ];
  for (const [n, o, yes, not] of screens) { r = await open(browser, { over: o }); t = await text(r.pg); ok(yes.test(t) && !not.test(t), '總覽 ' + n + '：' + t.slice(0, 160)); if (['disabled', 'gas', 'readfail'].includes(n)) { await shot(r.pg, 'publish-' + n + '-m'); await r.pg.setViewportSize({ width: 1280, height: 900 }); await shot(r.pg, 'publish-' + n + '-d'); } await r.ctx.close(); }
  r = await open(browser, { login: false }); ok(await r.pg.isVisible('#gate') && !r.st.reads.length, '沒登入先登入'); await shot(r.pg, 'publish-gate-m'); await r.pg.fill('#gateEmail', 'a@example.com'); await r.pg.click('#gateSend'); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg); ok(/全部 10/.test(await text(r.pg)), '登入後看得到總覽'); await r.ctx.close();

  for (const [n, e, yes] of [['off', { sendMode: 'off', sendWhy: 'unset' }, /送給客戶：關著（還沒設定）[\s\S]*送出關著，時間到也不會送/], ['self', { sendMode: 'self' }, /試發中[\s\S]*客戶不會收到/], ['sites', { sendMode: 'sites', sendSites: ['T001'] }, /名單內 1 個[\s\S]*不在這次開放送出的名單/], ['jobs', { issueOn: false, issueWhy: 'off', jobs: {}, blockedTruncated: true }, /產生檔案：沒有開[\s\S]*排程沒有啟用[\s\S]*沒有全部列出來/], ['on', {}, /產檔、送出、回收檢查的排程已啟用/], ['stale', { sendCheckedAt: new Date(Date.now() - 31 * 60000).toISOString() }, /已經超過 30 分鐘/], ['nocheck', { sendCheckedAt: null }, /還沒有檢查過的紀錄/], ['odd', { sendMode: 'zzz' }, /狀態看不懂/], ['expired', { pause: { reasonText: 'LINE 限流', pausedAt: '2026-12-24T01:00:00Z', until: '2026-12-24T02:00:00Z', expired: true } }, /不用按/]]) {
    r = await open(browser, { over: { body: over({ engine: ENG(e) }) } }); t = await text(r.pg); ok(yes.test(t), '系統狀態 ' + n + '：' + t.slice(0, 300)); if (n === 'off' || n === 'jobs') await shot(r.pg, 'publish-engine-' + n + '-m'); await r.ctx.close();
  }
  r = await open(browser, { over: { body: over({ engine: ENG({ pause: { reasonText: 'LINE 金鑰失效', pausedAt: '2026-12-24T01:00:00Z', until: null, expired: false } }) }) }, write: (b) => did(b, { status: undefined, statusText: undefined }) }); await r.pg.click('#engine .btn'); await wait(r.pg, 100); await shot(r.pg, 'publish-unpause-m', false); await press(r.pg, '確定解除'); ok(r.st.writes[0].op === 'unpause' && r.st.writes[0].pausedAt === '2026-12-24T01:00:00Z' && /已記下/.test(await text(r.pg, '#dlg')), '解除暫停'); await r.ctx.close();

  // 不能按看過的各種情況
  const two = (o) => (b) => ({ body: detail(ITEMS()[1], o) });
  for (const [n, o, why] of [['內容有問題', { detail: two({ content: { ok: false, error: 'x', detail: '回報內容有問題，要先修好' } }) }, /要先修好/], ['還沒記到', { detail: two({ content: cont({ recorded: false }) }) }, /3 分鐘/], ['次數不同', { detail: two({ content: cont({ reportCount: 2 }) }) }, /兩邊不同/], ['沒有回報', { detail: two({ content: cont({ reportCount: 0, data: { monthNote: '', missing: [], reports: [] } }) }) }, /沒有任何回報/], ['照片名單對不上', { detail: two({ content: cont({ photosMissing: [{ date: 'x', no: 1 }] }) }) }, /有照片沒有讀到/],
    ['內容讀不到', { detail: two({ content: { ok: true, contentHash: HASH, recorded: true, reportCount: 1 } }) }, /沒有讀到/], ['內容缺一塊', { detail: two({ content: cont({ photosMissing: undefined }) }) }, /沒有讀到/]]) {
    r = await open(browser, o); await go(r.pg, 2); ok(why.test(await text(r.pg, '#why')) && await r.pg.isDisabled('[data-act=review]'), '不能按看過：' + n); if (n === '內容讀不到') { ok(/讀不到內容，不代表沒有回報/.test(await text(r.pg, '#body')) && !r.st.reads.includes('content'), '舊版後端沒有內容：說讀不到，不拿別的動作頂替'); await shot(r.pg, 'publish-contentfail-m'); } await r.ctx.close();
  }
  r = await open(browser, { detail: () => err('detail', 'read_failed', '資料沒有讀齊', { what: 'zz_part' }) }); await go(r.pg, 2); ok(/讀取失敗/.test(await text(r.pg, '#one')) && !await r.pg.locator('[data-act]').count(), '明細讀取失敗沒有按鈕'); await r.ctx.close();

  // 七種操作各走一次
  const UU = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const walk = async (n, a, name, before, want) => {
    r = await open(browser, {}); await go(r.pg, n); await act(r.pg, a); const goBtn = r.pg.locator('#dlg .btn.go'); if (before) { ok(await goBtn.isDisabled(), a + ' 沒勾選前不能按'); await shot(r.pg, 'publish-' + a + '-m', false); await before(r.pg); }
    const say = await text(r.pg, '#dlg'); await goBtn.click(); await wait(r.pg); const w = r.st.writes[0] || {}; const { requestId, ...rest } = w;
    ok(r.st.writes.length === 1 && UU.test(requestId) && JSON.stringify(rest) === JSON.stringify(want), a + ' 送出內容 ' + JSON.stringify(w)); ok(/已記下/.test(await text(r.pg, '#dlg')), a + ' 做成的畫面'); await r.ctx.close(); return say;
  };
  await walk(2, 'review', '', null, { op: 'review', issueId: id(2), contentHash: HASH, coverHash: COVER });
  await walk(3, 'reissue', '', null, { op: 'reissue', issueId: id(3), coverHash: COVER });
  t = await walk(4, 'skip', '', (p) => p.click('#dlg input[value=no_line]'), { op: 'skip', issueId: id(4), reason: 'no_line' }); ok(/已經收到過連結，那個連結也會打不開/.test(t), '跳過寫明連結會打不開');
  await walk(8, 'restore', '', null, { op: 'restore', issueId: id(8) });
  t = await walk(5, 'resend', '', null, { op: 'resend', issueId: id(5), lastSendNo: 1 }); ok(/再多收到一次/.test(t), '再送一次寫明會多收');
  await walk(6, 'resolveReceived', '', null, { op: 'resolve', sendId: id(900), try: 1, received: true });
  await walk(6, 'resolveNotReceived', '', (p) => p.click('#dlg input'), { op: 'resolve', sendId: id(900), try: 1, received: false, confirmNotReceived: true });
  t = await walk(7, 'resend', '', (p) => p.click('#dlg input'), { op: 'resend', issueId: id(7), lastSendNo: null, confirmResend: true }); ok(/客戶可能會收到兩份/.test(t), '有收下線索：先說可能收兩份'); if (SHOTS) fs.renameSync(path.join(SHOTS, 'publish-resend-m.png'), path.join(SHOTS, 'publish-confirmresend-m.png'));

  // 後端才發現可能收兩份：換成新的確認，要勾選
  r = await open(browser, { write: (b) => b.confirmResend ? did(b) : err('reissue', 'confirm_resend_required', '要確認') }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(/客戶可能會收到兩份/.test(await text(r.pg, '#dlg')) && await r.pg.locator('#dlg .go').isDisabled(), '後端要求確認：要先勾'); await r.pg.click('#dlg input'); await r.pg.click('#dlg .go'); await wait(r.pg); ok(r.st.writes.length === 2 && r.st.writes[1].confirmResend === true && r.st.writes[0].requestId !== r.st.writes[1].requestId, '確認後才帶 confirmResend'); await r.ctx.close();

  // 結果不明：同一個編號、原封不動
  for (const [n, first] of [['斷線', { abort: true }], ['500', { http: 500, body: {} }], ['看不懂', { raw: '<html>' }], ['result_unknown', err('reissue', 'result_unknown', '不確定')], ['internal_error', err('reissue', 'internal_error', '系統程式出錯')], ['編號對不上', { body: { ok: true, op: 'reissue', requestId: 'zzz' } }]]) {
    r = await open(browser, { write: (b, k) => k === 1 ? first : k === 2 ? err('reissue', 'lock_timeout', '這次沒做') : did(b, { requestReplayed: true }) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); t = await text(r.pg, '#dlg');
    ok(/結果不明/.test(t) && !/已記下|^沒有做成/m.test(t), n + '：說結果不明'); if (n === '斷線') await shot(r.pg, 'publish-unknown-m', false);
    await press(r.pg, '先關掉'); ok(/有一個動作結果不明/.test(await text(r.pg, '#pend')) && await r.pg.isDisabled('[data-act=skip]'), n + '：留著提醒，其他動作先不能按'); if (n === '斷線') await shot(r.pg, 'publish-pending-m');
    if (n === '斷線') { await r.pg.reload(); await wait(r.pg, 500); ok(await r.pg.isVisible('#pend'), '重新整理後還在'); }
    await r.pg.click('#pend .btn'); await wait(r.pg); ok(/結果不明/.test(await text(r.pg, '#dlg')), n + '：前一次不明，等鎖逾時不能當成沒做'); await press(r.pg, '再確認一次');
    ok(/先前就做好了/.test(await text(r.pg, '#dlg')) && !await r.pg.isVisible('#pend'), n + '：確認後收掉'); ok(r.st.writes.length === 3 && new Set(r.st.writes.map((x) => JSON.stringify(x))).size === 1, n + '：三次內容與編號都相同'); await r.ctx.close();
  }
  r = await open(browser, { write: (b, k) => k === 1 ? err('reissue', 'lock_timeout', '系統正在處理同一份，這次沒做') : did(b) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(/這次沒有做/.test(await text(r.pg, '#dlg')), '等鎖逾時：這次沒做'); await press(r.pg, '再試一次'); ok(r.st.writes[0].requestId === r.st.writes[1].requestId, '等鎖逾時：同一個編號'); await r.ctx.close();
  r = await open(browser, { write: () => err('review', 'content_changed', '內容變了，要重看一次') }); await go(r.pg, 2); await act(r.pg, 'review'); await press(r.pg, '確定'); ok(/沒有做成[\s\S]*內容變了/.test(await text(r.pg, '#dlg')) && !await r.pg.isVisible('#pend'), '明確失敗：直接說原因'); await press(r.pg, '重新讀取'); ok(r.st.reads.filter((x) => x === 'detail').length === 2, '失敗後重讀明細'); await r.ctx.close();
  r = await open(browser, { write: () => ({ hang: true }) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await r.pg.locator('#dlg .go').dblclick().catch(() => {}); await wait(r.pg); await r.pg.keyboard.press('Escape'); await r.pg.keyboard.press('Escape'); ok(r.st.writes.length === 1, '連點只送一次'); await r.pg.reload(); await wait(r.pg, 500); ok(await r.pg.isVisible('#pend'), '送到一半重新整理：提醒結果不明'); await r.ctx.close();
  r = await open(browser, { write: () => ({ http: 403, body: { ok: false } }) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); t = await text(r.pg); ok(/重新進入/.test(t) && /沒有做/.test(t) && !await r.pg.isVisible('#pend'), '登入失效：說明沒有做'); await r.ctx.close();
  r = await open(browser, { write: (b) => did(b, { resendCleared: true, note: '之前按的「再送一次」也清掉了，要再按一次' }) }); await go(r.pg, 5); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(/也清掉了/.test(await text(r.pg, '#dlg')), '顯示後端附註'); await r.ctx.close();

  // 照片：載不到、還沒載完、沒有網址，都不能按看過
  const many = (x) => two({ content: cont({}, x) });
  for (const [n, o, why] of [['載入失敗', { photo: (u) => /2\.png/.test(u) }, /1 張照片讀取失敗/], ['還沒載完', { photo: (u) => /2\.png/.test(u) ? 'hang' : '' }, /還有 1 張/], ['舊照片沒網址', { detail: many(gone('old')) }, /1 張舊照片這裡看不到/], ['簽不到', { detail: many(gone('timeout')) }, /1 張照片讀取失敗/], ['網址不是 https', { detail: many({ url: 'javascript:window.__xss=1' }) }, /1 張照片讀取失敗/]]) {
    r = await open(browser, o); await go(r.pg, 2); ok(why.test(await text(r.pg, '#why')) && await r.pg.isDisabled('[data-act=review]') && await r.pg.isVisible('#rephoto'), '照片' + n + '：擋住並說明 ' + await text(r.pg, '#why')); if (n === '簽不到') ok(/有 1 張照片看不到[\s\S]*2026\/11\/05　大廳　施作後第 1 張：照片讀取逾時/.test(await text(r.pg, '#lost')), '寫明是哪一張看不到'); if (n !== '網址不是 https') await shot(r.pg, 'publish-photo-' + (n === '載入失敗' ? 'bad' : n === '簽不到' ? 'lost' : n === '還沒載完' ? 'wait' : 'old') + '-m'); await r.ctx.close();
  }
  { let bad = true; r = await open(browser, { photo: (u) => bad && /2\.png/.test(u) }); await go(r.pg, 2); bad = false; await r.pg.click('#rephoto .btn'); await wait(r.pg, 500); ok(!await r.pg.isDisabled('[data-act=review]'), '重新讀取照片後可以按'); await r.ctx.close(); }
  { const far = cont(); far.data.reports[0].zones = Array.from({ length: 40 }, (_, k) => ({ name: '區' + k, before: [pic('p' + k)], after: [], issues: [], caption: '' })); const seen = new Set();
    r = await open(browser, { detail: two({ content: far }), photo: (u) => { seen.add(u); return ''; } }); await go(r.pg, 2); await wait(r.pg, 500); ok(seen.size === 40 && !await r.pg.isDisabled('[data-act=review]'), '不用捲動就全部載入 ' + seen.size); await r.ctx.close(); }

  // 前一次不明之後，只有明確沒做的回應才收掉
  const after = async (second, o) => { const x = await open(browser, Object.assign({ write: (b, k) => k === 1 ? { abort: true } : second(b) }, o)); await go(x.pg, 3); await act(x.pg, 'reissue'); await press(x.pg, '確定'); await press(x.pg, '再確認一次'); return x; };
  for (const c of ['lock_timeout', 'read_failed', 'switch_unreadable', 'owner_unreadable', 'content_unreadable', 'disabled', 'person_required', 'params_invalid', 'db_failed', 'bad_request', 'something_new']) { r = await after(() => err('reissue', c, '說明')); ok(/結果不明/.test(await text(r.pg, '#dlg')) && await r.pg.evaluate(() => !!sessionStorage.getItem('care-publish-pending')), '不明後得到 ' + c + '：維持不明、留著編號'); await r.ctx.close(); }
  for (const [c, o] of [['bad_status', {}], ['content_changed', {}], ['something_new', { requestReplayed: true }]]) { r = await after(() => err('reissue', c, '說明', o)); ok(/^沒有做成/m.test(await text(r.pg, '#dlg')) && !await r.pg.isVisible('#pend'), '不明後得到 ' + c + JSON.stringify(o) + '：確定沒做'); await r.ctx.close(); }
  r = await open(browser, { write: () => err('reissue', 'something_new', '沒看過的代碼') }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(/結果不明/.test(await text(r.pg, '#dlg')), '第一次就遇到沒看過的代碼：結果不明'); await r.ctx.close();
  { let down = true; r = await after(() => err('reissue', 'request_id_reused', 'x'), { detail: (b) => down === 'go' ? { http: 500, body: {} } : { body: detail(ITEMS()[2]) } }); t = await text(r.pg, '#dlg'); ok(/這個動作已有處理紀錄，請看現在的狀態/.test(t) && !/^沒有做成/m.test(t), '編號重複：另外說明'); await shot(r.pg, 'publish-reused-m', false);
    down = 'go'; await press(r.pg, '看現在的狀態'); ok(await r.pg.isVisible('#pend'), '編號重複：讀取失敗就留著'); down = false; await r.pg.click('#pend .btn'); await wait(r.pg); ok(!await r.pg.isVisible('#pend') && r.st.writes.length === 2, '編號重複：讀到現在的狀態才收掉'); await r.ctx.close(); }
  r = await after(() => ({ abort: true })); t = await text(r.pg, '#dlg'); ok(/如果還沒做過，按下去就會做/.test(t), '再確認一次寫明可能會做'); await press(r.pg, '先關掉'); ok(/boss@example\.com 按的/.test(await text(r.pg, '#pend')) && /如果還沒做過，按下去就會做/.test(await text(r.pg, '#pend')), '提醒寫明是誰按的');
  await r.pg.evaluate(() => { window.__me = 'other@example.com'; }); await r.pg.click('#pend .btn'); await wait(r.pg); ok(r.st.writes.length === 2 && /不能替他再確認/.test(await text(r.pg, '#pend')), '換人登入：不替前一個人送出'); await shot(r.pg, 'publish-otherperson-m'); await r.ctx.close();

  // 讀登入狀態卡住
  r = await open(browser, { clock: 1 }); await go(r.pg, 3); await act(r.pg, 'reissue'); await r.pg.evaluate(() => { window.__hang = true; }); await press(r.pg, '確定'); ok(/處理中/.test(await text(r.pg, '#dlg')), '登入狀態卡住：處理中'); await r.pg.clock.fastForward(61000); await wait(r.pg); t = await text(r.pg, '#dlg'); ok(/請求沒有送出/.test(t) && !/已記下/.test(t) && !await r.pg.isVisible('#pend'), '登入狀態逾時：說明沒有送出 ' + t); await shot(r.pg, 'publish-unsent-m', false);
  await r.pg.evaluate(() => { window.__hang = false; window.__free(); }); await wait(r.pg); ok(!r.st.writes.length, '逾時後登入狀態才回來：不送出'); await press(r.pg, '再試一次'); ok(r.st.writes.length === 1, '再試一次才送出'); await r.ctx.close();
  r = await open(browser, { clock: 1, write: () => ({ abort: true }) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); await r.pg.evaluate(() => { window.__hang = true; }); await press(r.pg, '再確認一次'); await r.pg.clock.fastForward(61000); await wait(r.pg); ok(/結果不明/.test(await text(r.pg, '#dlg')) && await r.pg.evaluate(() => !!sessionStorage.getItem('care-publish-pending')), '前一次不明、這次沒送出：仍是不明'); await r.ctx.close();
  r = await open(browser, { clock: 1, sbExtra: 'window.__hang=true;' }); await r.pg.clock.fastForward(21000); await wait(r.pg); ok(/載入失敗/.test(await text(r.pg)), '一打開就卡在登入狀態：說載入失敗'); await r.ctx.close();
  r = await open(browser, { noSb: 1 }); t = await text(r.pg); ok(/載入失敗[\s\S]*請重新整理/.test(t) && !r.st.log.length, '登入套件載不到：不空白 ' + r.st.log); await shot(r.pg, 'publish-nolib-m'); await r.ctx.close();

  // 存不進 sessionStorage
  r = await open(browser, { init: 'Storage.prototype.setItem=function(){throw new Error("full")};', write: (b, k) => k === 1 ? { abort: true } : k === 2 ? { http: 403, body: {} } : did(b) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(/請不要關閉或重新整理/.test(await text(r.pg, '#dlg')), '存不下：視窗提示'); await press(r.pg, '先關掉'); ok(/請不要關閉或重新整理/.test(await text(r.pg, '#pend')), '存不下：提醒也寫'); await shot(r.pg, 'publish-unsaved-m');
  await r.pg.click('#pend .btn'); await wait(r.pg); await r.pg.fill('#gateEmail', 'boss@example.com'); await r.pg.click('#gateSend'); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg, 500); ok(await r.pg.isVisible('#pend'), '存不下又重新登入：記憶體裡的紀錄還在'); await r.pg.click('#pend .btn'); await wait(r.pg); ok(r.st.writes.length === 3 && r.st.writes[0].requestId === r.st.writes[2].requestId && /已記下/.test(await text(r.pg, '#dlg')), '重新登入後用同一個編號'); await r.ctx.close();

  r = await open(browser, { detail: () => ({ body: detail(Object.assign(ITEMS()[7], { sendCount: 1 })) }) }); await go(r.pg, 8); await act(r.pg, 'restore'); ok(/會照目前內容回到該有的狀態，不會自動再送/.test(await text(r.pg, '#dlg')), '拉回說明'); await r.ctx.close();

  // 不明動作的提醒：別人的、沒有案場的、關分頁、登出、找誰
  const KEEP = 'care-publish-pending', kept = (pg) => pg.evaluate((k) => !!sessionStorage.getItem(k), KEEP), ME = 'boss@example.com', OTHER = 'other@example.com', PAUSED_AT = '2026-12-24T01:00:00Z';
  const old = (o) => ({ by: OTHER, issueId: id(3), p: { op: 'reissue', issueId: id(3), requestId: id(777) }, at: Date.parse('2026-12-24T03:00:00Z'), act: 'reissue', title: '重新產檔', name: '示範客戶3', site: 'T003', ym: YM, unknown: true, ...o });
  const UNP = { issueId: '', p: { op: 'unpause', pausedAt: PAUSED_AT, requestId: id(778) }, act: 'unpause', title: '解除暫停', name: '', site: '' };
  const put = (x) => 'if(!sessionStorage.getItem("__put")){sessionStorage.setItem("__put","1");sessionStorage.setItem("' + KEEP + '",' + JSON.stringify(JSON.stringify(x)) + ')}';
  const PAUSE = (at) => ({ body: over({ engine: ENG({ pause: at ? { reasonText: 'LINE 限流', pausedAt: at, until: null, expired: false } : null }) }) });
  const pendBtn = async (pg, name) => { await pg.click('#pend .btn:text-is("' + name + '")', { timeout: 3000 }).catch(() => ok(false, '提醒裡沒有按鈕：' + name)); await wait(pg); };
  const has = (pg, name) => pg.locator('#pend .btn:text-is("' + name + '")').count();

  r = await open(browser, { init: put(old()) }); ok(!await has(r.pg, '收掉這則提醒') && !await has(r.pg, '再確認一次'), '別人的：還沒看過狀態，不能收也不能替他確認');
  await pendBtn(r.pg, '看現在的狀態'); ok(await r.pg.isVisible('#pend') && await kept(r.pg) && /提醒先留著/.test(await text(r.pg, '#pend')), '別人的：讀到狀態不會自己收掉'); ok(await r.pg.isDisabled('[data-act=skip]'), '別人的：其他動作還是鎖著'); await shot(r.pg, 'publish-other-seen-m');
  await pendBtn(r.pg, '收掉這則提醒'); ok(await r.pg.locator('#dlg .go').isDisabled().catch(() => false) && /請先問過 other@example\.com/.test(await text(r.pg, '#dlg')), '別人的：收掉前要勾選'); await shot(r.pg, 'publish-dismiss-m', false);
  if (await r.pg.locator('#dlg input').count()) { await press(r.pg, '先不要'); ok(await kept(r.pg), '別人的：按先不要就留著'); await pendBtn(r.pg, '收掉這則提醒'); await r.pg.click('#dlg input'); await press(r.pg, '收掉這則提醒'); }
  ok(!await r.pg.isVisible('#pend') && !await kept(r.pg) && !await r.pg.isDisabled('[data-act=skip]') && !r.st.writes.length, '別人的：人按了才收掉，沒有送出任何動作'); await r.ctx.close();
  r = await open(browser, { init: put(old()), detail: () => ({ http: 500, body: {} }) }); await pendBtn(r.pg, '看現在的狀態'); t = await text(r.pg, '#pend'); ok(await kept(r.pg) && !await has(r.pg, '收掉這則提醒') && /沒有讀到現在的狀態/.test(t) && /請告訴系統管理員[\s\S]*編號 00000000/.test(t), '別人的：讀不到就不能收，寫明找誰 ' + t); ok(/請告訴系統管理員/.test(await text(r.pg, '#one')), '讀取失敗的畫面也寫找誰'); await shot(r.pg, 'publish-look-fail-m'); await r.ctx.close();
  r = await open(browser, { init: put(old({ reused: true })) }); await pendBtn(r.pg, '看現在的狀態'); ok(!await kept(r.pg), '別人的但已有處理紀錄：讀到就收掉'); await r.ctx.close();
  r = await open(browser, { init: put(old({ by: ME })) }); ok(await has(r.pg, '再確認一次') === 1 && !await has(r.pg, '看現在的狀態') && /請告訴系統管理員/.test(await text(r.pg, '#pend')), '自己的：照舊用同一個編號再確認'); await r.ctx.close();

  // 沒有案場的動作：開著明細時先回總覽
  for (const [n, x, at, gone] of [['別人的、暫停已經沒了', old(UNP), '', false], ['別人的、還在暫停', old(UNP), PAUSED_AT, false], ['有處理紀錄、暫停已經沒了', old({ ...UNP, by: ME, reused: true }), '', true], ['有處理紀錄、又停了另一次', old({ ...UNP, by: ME, reused: true }), '2026-12-24T09:00:00Z', true], ['有處理紀錄、還是同一次暫停', old({ ...UNP, by: ME, reused: true }), PAUSED_AT, false]]) {
    r = await open(browser, { init: put(x), over: () => PAUSE(at) }); await go(r.pg, 3); await pendBtn(r.pg, '看現在的狀態');
    ok(await r.pg.isVisible('#engine') && !await r.pg.isVisible('#one'), '解除暫停（' + n + '）：看得到總覽'); ok(await kept(r.pg) === !gone, '解除暫停（' + n + '）：' + (gone ? '收掉' : '留著')); if (!gone) ok(await has(r.pg, '收掉這則提醒') === 1, '解除暫停（' + n + '）：另給按鈕'); if (n === '別人的、還在暫停') await shot(r.pg, 'publish-unpause-seen-m'); await r.ctx.close();
  }
  { let n = 0; r = await open(browser, { init: put(old({ ...UNP, by: ME, reused: true })), over: () => ++n === 1 ? PAUSE('') : { http: 500, body: {} } }); await go(r.pg, 3); await pendBtn(r.pg, '看現在的狀態'); ok(await kept(r.pg) && await r.pg.isVisible('#over') && /讀取失敗/.test(await text(r.pg, '#over')), '解除暫停：總覽讀不到就留著'); await r.ctx.close(); }

  // 關分頁
  const closing = (pg) => pg.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
  r = await open(browser, { write: (b, k) => k === 1 ? { abort: true } : did(b) }); ok(!await closing(r.pg), '沒有不明動作：關分頁不攔'); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(await closing(r.pg) && /不要關掉這個分頁/.test(await text(r.pg, '#dlg')) && /請告訴系統管理員/.test(await text(r.pg, '#dlg')), '結果不明：關分頁要攔，視窗寫明後果與找誰');
  { const seen = []; r.pg.on('dialog', (d) => { seen.push(d.type()); d.dismiss().catch(() => {}); }); await r.pg.close({ runBeforeUnload: true }); await new Promise((y) => setTimeout(y, 600)); ok(seen.join() === 'beforeunload' && !r.pg.isClosed(), '真的關分頁：瀏覽器會問，選留下就不關 ' + seen); if (!r.pg.isClosed()) { await press(r.pg, '再確認一次'); ok(!await closing(r.pg), '確認好了就不再攔'); } await r.ctx.close(); }
  r = await open(browser, { write: () => ({ hang: true }) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(await closing(r.pg), '處理中：關分頁也攔'); await r.ctx.close();
  r = await open(browser, { login: false, init: put(old()) }); ok(await closing(r.pg) && !await r.pg.isVisible('#pend'), '還沒登入但有存下來的紀錄：關分頁也攔'); await r.ctx.close();

  // 登出
  const OUT = "(function(){var o=window.supabase.createClient;window.supabase.createClient=function(){var c=o(),s=c.auth.signOut;c.auth.signOut=function(a){window.__outs=(window.__outs||0)+1;if(window.__out==='hang')return new Promise(function(){});if(window.__out==='err')return Promise.resolve({error:{message:'zz'}});if(window.__out==='throw')return Promise.reject(new Error('zz'));return s(a)};return c}})();";
  for (const m of ['hang', 'err', 'throw']) {
    r = await open(browser, { clock: 1, sbExtra: OUT }); await r.pg.evaluate((v) => { window.__out = v; window.__same = 1; }, m); await r.pg.click('#leave'); await wait(r.pg, 100);
    if (m === 'hang') { ok(/正在登出/.test(await text(r.pg, '#dlg')), '登出中有說明'); await r.pg.keyboard.press('Escape'); await r.pg.clock.fastForward(16000); }
    await wait(r.pg); t = await text(r.pg, '#dlg'); ok(/登出沒有完成[\s\S]*可能還是登入的狀態[\s\S]*請告訴系統管理員/.test(t) && !/zz/.test(t), '登出 ' + m + '：說明沒有完成 ' + t); if (m === 'hang') await shot(r.pg, 'publish-leave-fail-m', false);
    if (/再試一次/.test(t)) { await r.pg.evaluate(() => { window.__out = ''; }); await r.pg.click('#dlg .go'); await r.pg.waitForTimeout(500); ok(await r.pg.evaluate(() => !window.__same), '登出 ' + m + '：再試一次成功就重新整理'); } ok(!r.st.log.length, '登出 ' + m + '：沒有程式錯誤 ' + r.st.log); await r.ctx.close();
  }
  for (const full of [false, true]) {
    const w = full ? '（存不下）' : ''; r = await open(browser, { sbExtra: OUT, init: full ? 'Storage.prototype.setItem=function(){throw new Error("full")};' : '', write: (b, k) => k === 1 ? { abort: true } : did(b) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); await press(r.pg, '先關掉');
    await r.pg.click('#leave'); await wait(r.pg); ok(/還有一個動作結果不明/.test(await text(r.pg, '#dlg')) && !await r.pg.evaluate(() => window.__outs), '有不明動作時登出' + w + '：先問，還沒登出'); if (!full) await shot(r.pg, 'publish-leave-ask-m', false);
    if (await r.pg.isVisible('#dlg')) { await press(r.pg, '還是要登出'); ok(await r.pg.isVisible('#gate') && !await r.pg.isVisible('#pend') && /已經登出/.test(await text(r.pg, '#gateMsg')) && /還有一個動作結果不明/.test(await text(r.pg, '#gatePend')) && await closing(r.pg), '登出後' + w + '：不顯示客戶名稱、關分頁仍會攔');
      await r.pg.fill('#gateEmail', ME); await r.pg.click('#gateSend'); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg, 500); ok(await has(r.pg, '再確認一次') === 1, '重新登入' + w + '：提醒還在'); await pendBtn(r.pg, '再確認一次'); ok(r.st.writes.length === 2 && r.st.writes[0].requestId === r.st.writes[1].requestId, '重新登入' + w + '：同一個編號'); } await r.ctx.close();
  }
  r = await open(browser, { over: err('overview', 'internal_error', '請告訴總管') }); t = await text(r.pg, '#over'); ok(/請告訴系統管理員/.test(t) && !/總管/.test(t), '系統程式出錯：用設定的稱呼'); await r.ctx.close();

  // 登入過期：不管怎麼過期都固定說還有動作不明，藏住客戶名稱與信箱
  const hidden = async (pg, n) => { t = await text(pg); ok(await pg.isVisible('#gate') && await pg.isVisible('#gatePend') && /還有一個動作結果不明[\s\S]*不要關掉這個分頁/.test(await text(pg, '#gatePend')) && !await pg.isVisible('#pend') && !/示範客戶|@example/.test(await pg.evaluate(() => document.querySelector('main').textContent + document.querySelector('#gateEmail').value)), n + '：固定說明、藏住名稱與信箱 ' + t.slice(0, 200)); };
  r = await open(browser, { login: false, init: put(old()) }); await hidden(r.pg, '過期後重新整理'); await shot(r.pg, 'publish-gate-pending-m'); await r.pg.fill('#gateEmail', ME); await r.pg.click('#gateSend'); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg, 500); ok(await r.pg.isVisible('#pend') && /示範客戶3/.test(await text(r.pg, '#pend')), '重新進入後提醒回來'); await r.pg.evaluate(() => { window.__in = false; }); await r.pg.click('#reload'); await wait(r.pg); await hidden(r.pg, '登入過又過期（信箱欄填過）'); await r.ctx.close();
  { let k = 0; r = await open(browser, { init: put(old()), over: () => ++k === 1 ? { body: over() } : { http: 403, body: {} } }); ok(await r.pg.isVisible('#pend'), '過期前看得到提醒'); await r.pg.click('#reload'); await wait(r.pg); await hidden(r.pg, '開著時過期'); await r.ctx.close(); }
  r = await open(browser, { write: (b, k) => k === 1 ? { abort: true } : { http: 403, body: {} } }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); await press(r.pg, '再確認一次'); await hidden(r.pg, '再確認時過期'); ok(await kept(r.pg), '再確認時過期：紀錄還在'); await r.ctx.close();
  r = await open(browser, { login: false }); ok(!await r.pg.isVisible('#gatePend'), '沒有不明動作：不多說'); await r.ctx.close();

  // 寄驗證碼、驗證登入：不回應、斷線、同步丟錯、回錯
  const AUTHX = "(function(){var o=window.supabase.createClient;window.supabase.createClient=function(){var c=o();['signInWithOtp','verifyOtp','getSession','signOut'].forEach(function(k){var f=c.auth[k];c.auth[k]=function(a){var m=(window.__x||{})[k];if(m==='hang')return new Promise(function(y){window.__late=function(){y(f(a))}});if(m==='throw')throw new Error('zz');if(m==='reject')return Promise.reject(new Error('zz'));if(m)return Promise.resolve({data:{session:null},error:m});return f(a)}});return c}})();";
  const setx = (pg, x) => pg.evaluate((v) => { window.__x = v; }, x);
  for (const m of ['hang', 'throw', 'reject']) {
    r = await open(browser, { login: false, clock: 1, sbExtra: AUTHX }); await setx(r.pg, { signInWithOtp: m }); await r.pg.fill('#gateEmail', ME); await r.pg.click('#gateSend'); await wait(r.pg, 100); if (m === 'hang') { ok(/正在寄/.test(await text(r.pg, '#gateMsg')) && await r.pg.isDisabled('#gateSend'), '寄送中有說明'); await r.pg.clock.fastForward(21000); await wait(r.pg, 100); }
    t = await text(r.pg, '#gateMsg'); ok(/不確定驗證碼有沒有寄出[\s\S]*請告訴系統管理員/.test(t) && !await r.pg.isDisabled('#gateSend') && await r.pg.isVisible('#otpRow'), '寄驗證碼 ' + m + '：說明並可再試 ' + t); if (m === 'hang') await shot(r.pg, 'publish-otp-timeout-m');
    await setx(r.pg, { verifyOtp: m }); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg, 100); if (m === 'hang') { ok(/正在確認/.test(await text(r.pg, '#gateMsg')), '驗證中有說明'); await r.pg.clock.fastForward(21000); await wait(r.pg, 100); }
    ok(/還沒有進入/.test(await text(r.pg, '#gateMsg')) && !await r.pg.isDisabled('#gateVerify') && await r.pg.isVisible('#gate'), '驗證登入 ' + m + '：說明並可再試');
    if (m === 'hang') await r.pg.evaluate(() => window.__late()); else { await setx(r.pg, {}); await r.pg.click('#gateVerify'); } await wait(r.pg, 500); ok(/全部 10/.test(await text(r.pg)) && !r.st.log.length, '驗證登入 ' + m + '：之後進得去 ' + r.st.log); await r.ctx.close();
  }
  r = await open(browser, { login: false, sbExtra: AUTHX }); await setx(r.pg, { signInWithOtp: { message: 'zz' }, verifyOtp: { message: 'zz' } }); await r.pg.fill('#gateEmail', ME); await r.pg.click('#gateSend'); await wait(r.pg, 100); ok(/寄送失敗/.test(await text(r.pg, '#gateMsg')) && !await r.pg.isVisible('#otpRow'), '寄送被拒：說失敗'); await setx(r.pg, { verifyOtp: { message: 'zz' } }); await r.pg.click('#gateSend'); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg, 100); ok(/驗證碼不對/.test(await text(r.pg, '#gateMsg')) && await r.pg.isVisible('#gate'), '驗證碼不對：留在登入'); await r.ctx.close();

  // 低度六項
  for (const [c, h] of [['not_found', '找不到這一份'], ['month_not_engine', '這個月份還是舊系統在管'], ['disabled', '這個功能還沒開']]) {
    r = await open(browser, { init: put(old()), detail: () => err('detail', c, h) }); await pendBtn(r.pg, '看現在的狀態'); t = await text(r.pg, '#pend'); ok(/重新讀取也不會有/.test(t) && await kept(r.pg) && await has(r.pg, '收掉這則提醒') === 1, '別人的、' + c + '：可以自己收 ' + t); if (c === 'not_found') await shot(r.pg, 'publish-gone-m');
    await pendBtn(r.pg, '收掉這則提醒'); ok(await r.pg.locator('#dlg .go').isDisabled() && /我確認過了/.test(await text(r.pg, '#dlg')), c + '：收掉前仍要勾選'); await r.pg.click('#dlg input'); await press(r.pg, '收掉這則提醒'); ok(!await kept(r.pg), c + '：收掉了'); await r.ctx.close();
  }
  { let k = 0; const gas = { ok: true, op: 'overview', ym: YM, owner: 'gas', writable: false, note: '舊系統在管', items: [], others: [], counts: {}, engine: null }; r = await open(browser, { init: put(old(UNP)), over: () => ({ body: ++k === 1 ? over() : gas }) }); await pendBtn(r.pg, '看現在的狀態'); ok(await has(r.pg, '收掉這則提醒') === 1 && !r.st.log.length, '解除暫停、月份改歸舊系統：可以自己收 ' + r.st.log); await r.ctx.close(); }
  for (const bad of ['{壞掉', '{"p":{}}', '"x"', '{"p":{"requestId":5,"op":"skip"}}']) {
    const set = 'if(!sessionStorage.getItem("__put")){sessionStorage.setItem("__put","1");sessionStorage.setItem("' + KEEP + '",' + JSON.stringify(bad) + ')}'; r = await open(browser, { init: set }); t = await text(r.pg, '#dlg'); ok(/有一筆紀錄壞掉了/.test(t) && await kept(r.pg) && !r.st.log.length, '紀錄壞掉要說 ' + bad + r.st.log); if (bad === '"x"') await shot(r.pg, 'publish-badkeep-m', false);
    if (/知道了/.test(t)) { await press(r.pg, '知道了'); ok(!await kept(r.pg), '按了知道了才清掉'); } await r.ctx.close();
  }
  for (const [n, x, yes] of [['讀取出錯', { getSession: { message: 'zz' } }, false], ['登入失效', { getSession: { message: 'zz', status: 400 } }, true]]) {
    r = await open(browser, { sbExtra: 'window.__x=' + JSON.stringify(x) + ';' + AUTHX }); t = await text(r.pg); ok(await r.pg.isVisible('#gate') === yes && (yes || /讀不到登入狀態/.test(t)) && !/zz/.test(t), '登入狀態' + n + '：' + (yes ? '重新進入' : '說讀不到，不當成沒登入')); await r.ctx.close();
    r = await open(browser, { sbExtra: AUTHX }); await go(r.pg, 3); await act(r.pg, 'reissue'); await setx(r.pg, x); await press(r.pg, '確定'); ok(await r.pg.isVisible('#gate') === yes && !r.st.writes.length && (yes || /請求沒有送出/.test(await text(r.pg, '#dlg'))), '送出前登入狀態' + n + '：沒有送出'); await r.ctx.close();
  }
  r = await open(browser, { write: () => ({ hang: true }) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); for (let k = 0; k < 4; k++) await r.pg.keyboard.press('Escape'); await wait(r.pg, 100); ok(await r.pg.evaluate(() => document.getElementById('dlg').open) && /處理中/.test(await text(r.pg, '#dlg')), '處理中連按 Esc：視窗還在'); await r.pg.evaluate(() => document.getElementById('dlg').close()); await wait(r.pg, 100); ok(await r.pg.evaluate(() => document.getElementById('dlg').open), '處理中被關掉：自己再打開'); await r.ctx.close();
  for (const m of ['reject', 'throw']) { r = await open(browser, { sbExtra: 'window.__x={signOut:"' + m + '"};window.__un=0;window.addEventListener("unhandledrejection",function(){window.__un++});' + AUTHX, over: { http: 403, body: {} } }); ok(await r.pg.isVisible('#gate') && !await r.pg.evaluate(() => window.__un) && !r.st.log.length, '本機登出失敗 ' + m + '：照樣回登入，沒有漏接 ' + r.st.log); await r.ctx.close(); }
  r = await open(browser, { init: put(old()), over: (b) => ({ body: over({ ym: b.ym }) }) }); await pendBtn(r.pg, '看現在的狀態'); ok(await has(r.pg, '收掉這則提醒') === 1, '換月份前可以收'); await r.pg.selectOption('#ym', await r.pg.evaluate((y) => Array.from(document.querySelectorAll('#ym option')).map((o) => o.value).find((v) => v !== y), YM)); await wait(r.pg); ok(!await has(r.pg, '收掉這則提醒') && await has(r.pg, '看現在的狀態') === 1, '換月份：要重新看過才能收'); await r.ctx.close();

  // 月報會印的都要看得到；舊版後端沒有給的要說沒有資料
  const full = (o, z) => { const c = cont({ coverHash: COVER, photosCode: '' }); c.data.print = PRINT(Object.assign({ issueCount: 3, issues: [{ zone: '大廳', desc: '葉片發黃', status: '已處理', reported: '需換植物', auto: true }, { zone: '大廳', desc: '蟲害', status: '已處理', reported: '', auto: false }] }, o)); Object.assign(c.data.reports[0].zones[0], { rep: [{ side: 'after', no: 1 }], repLabel: '缺水', issues: [{ desc: '葉片發黃', status: '需換植物', type: '缺水' }] }, z); return c; };
  const NODATA = '這項資料讀不到，請到原本的養護後台開預覽確認', times = (x, q) => x.split(q).length - 1;
  for (const [n, w, h] of [['m', 390, 844], ['d', 1280, 900]]) {
    r = await open(browser, { w, h, detail: two({ content: full() }) }); await go(r.pg, 2); t = await text(r.pg, '#body');
    ok(/示範全名公司/.test(t) && /示範市示範路 1 號/.test(t) && /1 次，含 1 次記錄缺漏/.test(t) && /澆水 ×1/.test(t) && /示範觀察句/.test(t) && /3 項/.test(t), n + ' 封面會印的都看得到');
    ok(/大廳｜葉片發黃：已處理\s*系統自動改的狀態：回報寫的是「需換植物」/.test(t) && /大廳｜蟲害：已處理\s*回報沒有填狀態/.test(t) && /封面算 3 項[\s\S]*是 2 列/.test(t), n + ' 異常追蹤頁：自動改過的狀態寫清楚');
    ok(/類型：缺水/.test(t) && /代表照：施作後第 1 張，照片上會標「缺水」/.test(t) && await r.pg.locator('.ph a.main').count() === 1 && await r.pg.locator('.ph a.main img[alt=施作後]').count() === 1, n + ' 異常類型與代表照'); ok(!t.includes(NODATA) && !await wide(r.pg) && !r.st.log.length, n + ' 沒有多說缺資料、沒有橫向捲動、沒有程式錯誤 ' + r.st.log); await shot(r.pg, 'publish-print-' + n);
    if (n === 'm') { await act(r.pg, 'review'); await press(r.pg, '確定'); ok(r.st.writes[0].coverHash === COVER, '看過：帶著看到的封面資料'); } await r.ctx.close();
  }
  r = await open(browser, { detail: (b) => ({ body: detail(ITEMS()[2], { content: full() }) }) }); await go(r.pg, 3); await act(r.pg, 'reissue'); await press(r.pg, '確定'); ok(r.st.writes[0].coverHash === COVER, '重新產檔：帶著看到的封面資料'); await r.ctx.close();
  r = await open(browser, { detail: two({ content: aged() }) }); await go(r.pg, 2); t = await text(r.pg, '#body'); ok(['案場全名', '服務地址', '本月觀察', '異常追蹤'].every((k) => new RegExp(k + '[：\\s]*' + NODATA).test(t)) && t.includes('異常類型與代表照：' + NODATA) && !/沒有異常|沒有代表照/.test(t), '舊版後端：逐項說讀不到 ' + t.slice(0, 300)); ok(await r.pg.isDisabled('[data-act=review]') && /封面或異常追蹤的資料讀不到，不能按看過。請先重新整理頁面/.test(await text(r.pg, '#why')) && await r.pg.isVisible('#why') && !r.st.log.length, '舊版後端：不能按看過，說明先重新整理'); await shot(r.pg, 'publish-print-old-m'); await r.ctx.close();
  r = await open(browser, { detail: two({ content: full({ issues: undefined, address: null }) }) }); await go(r.pg, 2); t = await text(r.pg, '#body'); ok(times(t, NODATA) === 2 && !/沒有異常/.test(t), '只缺其中幾項：只有那幾項說讀不到'); await r.ctx.close();
  r = await open(browser, { detail: two({ content: full({ issues: [], issueCount: 0 }, { issues: [] }) }) }); await go(r.pg, 2); t = await text(r.pg, '#body'); ok(/這個月沒有異常，月報不會有這一頁/.test(t) && !/代表照/.test(t), '真的沒有異常才說沒有'); await r.ctx.close();
  r = await open(browser, { detail: two({ content: full({}, { rep: [], repLabel: '' }) }) }); await go(r.pg, 2); ok(/這一區的異常沒有代表照/.test(await text(r.pg, '#body')), '有異常沒代表照：說清楚'); await r.ctx.close();
  r = await open(browser, { detail: two({ content: full({ siteName: ' ' }) }) }); await go(r.pg, 2); ok(await r.pg.isDisabled('[data-act=review]') && /案場名稱是空的/.test(await text(r.pg, '#why')), '案場名稱空白：不能按看過'); await r.ctx.close();
  for (const [reason, note, yes, not] of [['', '示範說明', /沒有寫原因，月報會改印本月說明當原因：「示範說明」/, /不會有原因/], ['', '', /沒有寫原因，月報不會有原因/, /本月說明當原因/], ['店休', '示範說明', /服務照常進行/, /沒有寫原因/]]) {
    const c = full(); c.data.missing[0].reason = reason; c.data.monthNote = note; r = await open(browser, { detail: two({ content: c }) }); await go(r.pg, 2); t = await text(r.pg, '#body'); ok(yes.test(t) && !not.test(t), '沒到場的原因「' + reason + '」、本月說明「' + note + '」'); if (!reason && note) await shot(r.pg, 'publish-missing-m'); await r.ctx.close();
  }

  // 少了封面指紋或封面任何一項：擋下看過
  const lack = (f) => { const c = cont(); f(c); return c; }, pr = (f) => lack((c) => f(c.data.print));
  for (const [n, c] of [['沒有指紋', lack((c) => { delete c.coverHash; })], ['指紋空白', cont({ coverHash: '' })], ['沒有封面', lack((c) => { delete c.data.print; })], ['封面是 null', lack((c) => { c.data.print = null; })],
    ...['siteName', 'address', 'cycle', 'observation', 'visitCount', 'issueCount', 'missingCount', 'tasks', 'issues'].map((k) => ['缺 ' + k, pr((p) => { delete p[k]; })]), ...['name', 'count'].map((k) => ['項目缺 ' + k, pr((p) => { delete p.tasks[0][k]; })]), ...['zone', 'desc', 'status', 'reported', 'auto'].map((k) => ['異常缺 ' + k, pr((p) => { delete p.issues[0][k]; })]), ['異常是 null', pr((p) => { p.issues[0] = null; })]]) {
    r = await open(browser, { wait: 150, detail: two({ content: c }) }); await go(r.pg, 2); t = await text(r.pg, '#body'); ok(await r.pg.isDisabled('[data-act=review]') && /資料讀不到，不能按看過。請先重新整理頁面/.test(await text(r.pg, '#why')) && !/undefined|null/.test(t) && !r.st.log.length, n + '：擋下看過 ' + r.st.log);
    if (/^缺 missingCount/.test(n)) ok(/1 次，記錄缺漏幾次讀不到/.test(t), n + '：說讀不到');
    if (/^項目缺/.test(n)) ok(/有一項讀不到/.test(t), n + '：說讀不到');
    if (n === '異常缺 status') ok(/葉片發黃：狀態讀不到/.test(t) && !/沒有狀態/.test(t), n + '：不說成沒有狀態');
    if (n === '異常缺 reported' || n === '異常缺 auto') ok(/回報原本填的狀態讀不到/.test(t) && !/沒有填狀態/.test(t), n + '：不說成沒有填');
    if (n === '異常缺 zone' || n === '異常缺 desc') ok(/(區域|狀況)讀不到/.test(t), n + '：說讀不到');
    await r.ctx.close();
  }
  r = await open(browser, { detail: two({ content: pr((p) => { p.issues[0].status = ''; p.missingCount = 0; p.tasks = []; }) }) }); await go(r.pg, 2); t = await text(r.pg, '#body'); ok(/沒有狀態/.test(t) && /養護項目\s*沒有/.test(t) && !/讀不到/.test(t) && !await r.pg.isDisabled('[data-act=review]'), '真的空白才說沒有，照樣可以按'); await r.ctx.close();

  // 重產一直失敗：先重新整理頁面
  r = await open(browser); await go(r.pg, 3); ok(await r.pg.isVisible('#stale') && /一直失敗的話，先重新整理頁面/.test(await text(r.pg, '#stale')), '產檔失敗：說明先重新整理'); await shot(r.pg, 'publish-stale-m'); await act(r.pg, 'reissue'); ok(/先重新整理頁面/.test(await text(r.pg, '#dlg')), '重新產檔視窗：也說明'); await press(r.pg, '先不要'); await r.pg.click('.btn:text-is("回總覽")'); await go(r.pg, 5); ok(!await r.pg.locator('#stale').count(), '沒有失敗：不多說'); await r.ctx.close();

  // 照片只成功幾張
  const PART = '照片有幾張讀不到（成功 1／共 2）';
  r = await open(browser, { detail: two({ content: cont({ photoPartial: { ok: 1, total: 2 } }, gone('failed')) }) }); await go(r.pg, 2); ok(await r.pg.isVisible('#partial') && (await text(r.pg, '#partial')).includes(PART) && await r.pg.isDisabled('[data-act=review]') && !r.st.log.length, '部分照片失敗：寫出張數'); await shot(r.pg, 'publish-partial-m'); await r.ctx.close();
  r = await open(browser, { detail: two({ content: cont({ photoPartial: { ok: 1, total: 2 } }) }) }); await go(r.pg, 2); ok(await r.pg.isDisabled('[data-act=review]') && (await text(r.pg, '#why')).includes(PART), '後端說有失敗、但沒說哪一張：也不能按'); await r.ctx.close();
  r = await open(browser, { detail: two({ content: cont({ photoPartial: { ok: '<b>' } }) }) }); await go(r.pg, 2); ok(/張數不明/.test(await text(r.pg, '#partial')) && !r.st.log.length, '張數看不懂：說不明'); await r.ctx.close();
  r = await open(browser, { detail: two() }); await go(r.pg, 2); ok(!await r.pg.locator('#partial').count() && !await r.pg.isDisabled('[data-act=review]'), '沒有部分失敗：不多說'); await r.ctx.close();

  // 月報會截掉的：先真的跑一次版型 care/print.html 量出上限，再看審閱頁有沒有照同一個數字提示
  const many2 = (n, f) => Array.from({ length: n }, (_, k) => f(k)), task = (k) => ({ name: '項' + k + '號', count: 1 }), issue = (k) => ({ zone: '', desc: '狀況' + k + '號', status: '觀察', reported: '觀察', auto: false }), LONG = 'あ'.repeat(500), SRC = 'https://ytlakkxrbookftluulbo.supabase.co/storage/v1/zz.png';
  const zone0 = (o) => Object.assign({ name: '有照片區', caption: LONG, photos: [{ id: 'a', kind: 'after', rep: false }], showKindLabel: false, hasRepPhoto: false, worstColor: null, issues: [], repIssue: null }, o);
  const model = { v: 1, client: { id: 'T', name: '示範', address: '示範', cycle: '週養護' }, ym: YM, year: '2026', month: '11', coverDate: '2026.12.1', stats: { visitCount: 1, issueCount: 60, issueColor: 'B8893E', missingCount: 0, tasks: many2(30, task) }, observation: { text: '', fallback: '示範' }, visits: [{ kind: 'visit', no: 1, date: '2026/11/05', dayOfWeek: '四', startTime: '', endTime: '', staff: '示範', tasks: [], zones: [zone0(), zone0({ name: '沒照片區', caption: '沒照片說明', photos: [], issues: [{ desc: '沒照片異常', status: '觀察', color: 'B8893E' }] })] }], issues: many2(60, (k) => Object.assign(issue(k), { color: 'B8893E' })), photoIds: ['a'], badPhotoRefs: 0, photoUrls: { a: SRC } };
  const px = await browser.newContext(); await px.route('**/*', (route) => { const u = route.request().url(); return u.indexOf(BASE) === 0 ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(ROOT, 'care/print.html'), 'utf8') }) : u === SRC ? route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"/>' }) : route.fulfill({ status: 204, body: '' }); });
  const pp = await px.newPage(); await pp.addInitScript('window.__YZ_QUOTE_DATA__=' + JSON.stringify(model) + ';Object.defineProperty(document,"fonts",{value:{load:function(){return Promise.resolve([1])},ready:Promise.resolve(),forEach:function(f){f({family:"Noto Sans TC",status:"loaded"})}}});'); await pp.goto(BASE + 'care/print.html'); await pp.waitForSelector('body[data-ready]');
  const printed = await pp.evaluate(() => document.getElementById('doc').textContent); await px.close();
  const nIss = times(printed, '號　— '), nCap = times(printed, 'あ'), nTask = (printed.match(/項\d+號 /g) || []).length;
  ok(nIss === 28 && nCap === 200 && nTask === 12 && printed.includes('還有 32 項') && !/沒照片/.test(printed), '版型實際上限：異常 ' + nIss + '、說明 ' + nCap + '、項目 ' + nTask);
  const cuts = (pg) => pg.evaluate(() => Array.from(document.querySelectorAll('#body [data-cut]')).filter((e) => e.offsetHeight > 0).map((e) => e.getAttribute('data-cut') + '=' + e.textContent));
  const big = (i, c, k) => { const x = cont(); x.data.print = PRINT({ issues: many2(i, issue), issueCount: i, tasks: many2(k, task) }); x.data.reports[0].zones[0].caption = c; return x; };
  r = await open(browser, { detail: two({ content: big(nIss, ' ' + 'あ'.repeat(nCap - 1) + '\r\r' + 'い\n ', nTask) }) }); await go(r.pg, 2); ok(!(await cuts(r.pg)).length && !await r.pg.isDisabled('[data-act=review]'), '剛好到上限：不提示 ' + await cuts(r.pg)); await r.ctx.close();
  for (const [n, w, h] of [['m', 390, 844], ['d', 1280, 900]]) {
    r = await open(browser, { w, h, detail: two({ content: big(nIss + 2, 'あ'.repeat(nCap) + '尾巴<b>', nTask + 1) }) }); await go(r.pg, 2); t = await cuts(r.pg);
    ok(t.length === 3 && t.some((x) => x.startsWith('tasks=養護項目共 ' + (nTask + 1) + ' 種，月報只印前 ' + nTask + ' 種。不會印的：項' + nTask + '號 ×1。')) && t.some((x) => x.startsWith('issues=異常共 ' + (nIss + 2) + ' 列') && x.includes('前 ' + nIss + ' 列') && x.includes('「還有 2 項」')) && t.some((x) => x.startsWith('caption=這一區的說明共 ' + (nCap + 5) + ' 字') && x.includes('前 ' + nCap + ' 字')), n + ' 超過上限：三種都提示 ' + t);
    t = await r.pg.evaluate(() => { const at = (k, d) => { const e = document.querySelector('[data-cut=' + k + ']')[d]; return e ? e.textContent : ''; }; return [at('issues', 'previousElementSibling'), at('issues', 'nextElementSibling'), at('caption', 'previousElementSibling'), at('caption', 'nextElementSibling')]; });
    ok(t[0].includes('狀況' + (nIss - 1) + '號') && t[1].includes('狀況' + nIss + '號') && t[2] === 'あ'.repeat(nCap) && t[3] === '尾巴<b>', n + ' 提示放在截斷的地方，後面的內容還看得到'); ok(!await wide(r.pg) && !await r.pg.isDisabled('[data-act=review]') && !r.st.log.length, n + ' 沒有橫向捲動、只提示不擋 ' + r.st.log); await shot(r.pg, 'publish-cut-' + n); await r.ctx.close();
  }
  { const c = cont(); c.data.reports[0].zones.push({ name: '沒照片區', caption: 'あ'.repeat(nCap + 9), before: [], after: [], issues: [{ desc: '缺水', status: '觀察' }], rep: [], repLabel: '' }, { name: '空的區', caption: '', before: [], after: [], issues: [], rep: [], repLabel: '' });
    r = await open(browser, { detail: two({ content: c }) }); await go(r.pg, 2); t = await cuts(r.pg); ok(t.length === 2 && /不會印這一區，下面的說明與異常也不會印在這裡。異常只列在異常追蹤頁/.test(t[0]) && /^zone=這一區沒有照片，月報的這次紀錄不會印這一區。$/.test(t[1]) && !await wide(r.pg), '沒照片的區域：各提示一句、不再說只印前幾字 ' + t); await shot(r.pg, 'publish-nophoto-m'); await r.ctx.close(); }

  // 紀錄壞掉的視窗開著時，又存了正常的一筆
  { const bad = 'if(!sessionStorage.getItem("__put")){sessionStorage.setItem("__put","1");sessionStorage.setItem("' + KEEP + '","{壞掉")}'; r = await open(browser, { init: bad }); await r.pg.evaluate(([k, v]) => sessionStorage.setItem(k, v), [KEEP, JSON.stringify(old())]); await press(r.pg, '知道了'); ok(await kept(r.pg) && !await r.pg.evaluate(() => document.getElementById('dlg').open), '壞掉的視窗：不刪後來存的正常紀錄'); await r.ctx.close(); }

  // 驗證時斷線不可說成驗證碼不對
  for (const [n, e, yes] of [['斷線（狀態 0）', { name: 'AuthRetryableFetchError', status: 0, message: 'zz' }, /連線中斷[\s\S]*還沒有進入/], ['斷線（沒有狀態）', { name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, /連線中斷/], ['對方出錯', { status: 503, message: 'zz' }, /連線中斷/], ['太多次', { status: 429, message: 'zz' }, /試太多次/], ['真的不對', { status: 403, message: 'Token has expired or is invalid' }, /驗證碼不對/]]) {
    r = await open(browser, { login: false, sbExtra: AUTHX }); await r.pg.fill('#gateEmail', ME); await r.pg.click('#gateSend'); await setx(r.pg, { verifyOtp: e }); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg, 100); t = await text(r.pg, '#gateMsg'); ok(yes.test(t) && (n === '真的不對' || !/^驗證碼不對/.test(t)) && !/zz/.test(t) && !await r.pg.isDisabled('#gateVerify'), '驗證 ' + n + '：' + t); await r.ctx.close();
  }

  // 載入失敗也要提還有結果不明的動作，不露出名稱
  for (const [n, o] of [['登入套件載不到', { noSb: 1 }], ['讀不到登入狀態', { sbExtra: 'window.__x={getSession:{message:"zz"}};' + AUTHX }]]) {
    r = await open(browser, { ...o, init: put(old()) }); t = await text(r.pg); ok(/載入失敗[\s\S]*還有一個動作結果不明[\s\S]*不要關掉這個分頁/.test(t) && !/示範客戶|@example/.test(t) && await kept(r.pg) && !r.st.log.length, n + '：提醒還有不明動作 ' + t.slice(0, 200)); if (o.noSb) await shot(r.pg, 'publish-nolib-pending-m'); await r.ctx.close();
    r = await open(browser, o); ok(!/結果不明/.test(await text(r.pg)), n + '、沒有不明動作：不多說'); await r.ctx.close();
    r = await open(browser, { ...o, init: 'sessionStorage.setItem("' + KEEP + '","{壞掉")' }); ok(/紀錄看不懂/.test(await text(r.pg)), n + '、紀錄壞掉：也要提'); await r.ctx.close();
  }

  // 背景登出卡住：重新進入先等它，最多 15 秒
  { r = await open(browser, { clock: 1, sbExtra: 'window.__x={signOut:"hang"};' + AUTHX + "(function(){var o=window.supabase.createClient;window.supabase.createClient=function(){var c=o(),v=c.auth.verifyOtp;c.auth.verifyOtp=function(a){window.__asked=(window.__asked||0)+1;return v(a)};return c}})();", over: (b, st) => st.reads.length > 1 ? { body: over() } : { http: 403, body: {} } });
    await r.pg.fill('#gateEmail', ME); await r.pg.click('#gateSend'); await r.pg.fill('#gateCode', '1'); await r.pg.click('#gateVerify'); await wait(r.pg, 100); ok(!await r.pg.evaluate(() => window.__asked) && /正在確認/.test(await text(r.pg, '#gateMsg')), '背景登出還沒結束：先不驗證'); await r.pg.clock.fastForward(16000); await wait(r.pg, 500); ok(await r.pg.evaluate(() => window.__asked) === 1 && /全部 10/.test(await text(r.pg)) && !r.st.log.length, '背景登出逾時：照樣進得去 ' + r.st.log); await r.ctx.close(); }

  await browser.close(); console.log('通過 ' + pass + '，失敗 ' + fail); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('測試中斷：' + e.message); process.exit(1); });
