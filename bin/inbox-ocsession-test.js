// AI 討論換登入隔離與自動確認後的刷新：用假後台把 inbox/index.html 在無頭 Chrome 跑起來
// 用法：node bin/inbox-ocsession-test.js [inbox/index.html]
// 需要 playwright-core 與本機 Chrome；路徑可用 PW_CORE、CHROME_PATH 指定
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
let fail = 0, n = 0; const ok = (c, msg) => { n++; if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };
[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => { try { new vm.Script(m[1]); ok(true, 'script #' + i + ' 可解析'); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
let chromium; try { chromium = require(process.env.PW_CORE || 'playwright-core').chromium; } catch (e) { chromium = require(path.join(require('os').homedir(), 'yuzhi-inbox-app/node_modules/playwright-core')).chromium; }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE = 'https://example.test/inbox/index.html', ENGINE = '/functions/v1/cs-run';
const now = new Date('2026-12-25T10:00:00+08:00');
const AI = { tier: 'standard' };
const SB = `window.supabase = { createClient: function () { var ses = window.__ses = { access_token: 't', user: { id: 'u', email: 'owner@example.com' } }; return { auth: { getSession: function () { if (window.__sesWait) { window.__sesWait--; return new Promise(function (r) { (window.__sesQ = window.__sesQ || []).push(function () { r({ data: { session: window.__ses } }); }); }); } if (window.__sesFail) { window.__sesFail--; return Promise.reject(new Error('net')); } return Promise.resolve({ data: { session: window.__ses } }); }, signOut: function () { return Promise.resolve({}); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; } } }; } };
window.Capacitor = { isNativePlatform: function () { return true; }, Plugins: { App: { getInfo: function () { return Promise.resolve({ version: '1' }); }, addListener: function () { return Promise.resolve({}); } }, PushNotifications: { checkPermissions: function () { return Promise.resolve({ receive: 'denied' }); }, requestPermissions: function () { return Promise.resolve({ receive: 'denied' }); }, register: function () { return Promise.resolve(); }, unregister: function () { return Promise.resolve(); }, addListener: function () { return Promise.resolve({ remove: function () {} }); } } } };`;

let browser;
async function scene(opt) {
  opt = opt || {};
  const S = { rows: [], calls: [], onSend: null, errs: [], nextId: 100, holds: [], whoBody: { ok: true, isOwner: true, canAdd: true, tiers: ['standard'], defaultTier: 'standard' }, asksBody: { ok: true, items: [], total: 0 }, hbList: { ok: true, habits: [], canAdd: true } };
  S.add = (role, text, extra) => { const r = Object.assign({ id: String(S.nextId++), role, text, at: new Date(S.t).toISOString() }, extra || {}); S.rows.push(r); return r; };
  // 攔下下一個符合的請求：回應先照當下內容算好，等 release(覆寫內容／'abort'／'auth') 才放行
  S.hold = (op, pred) => { let rel; const h = { op, pred: pred || (() => true), p: new Promise((r) => { rel = r; }), got: false }; h.release = (x) => rel(x); S.holds.push(h); return h; };
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  await ctx.addInitScript(SB);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => S.errs.push(String(e)));
  await ctx.route('**/*', async (route) => {
    const u = route.request().url();
    if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (!u.includes(ENGINE)) return route.abort();
    const b = JSON.parse(route.request().postData() || '{}'), app = b.app || {}, op = app.op || (b.inbox && b.inbox.op) || (b.media ? 'media' : b.compose ? 'compose' : '');
    S.t = await page.evaluate(() => Date.now()).catch(() => S.t);
    S.calls.push({ op, app, at: S.t });
    const json = (o, st) => route.fulfill({ status: st || 200, contentType: 'application/json', body: JSON.stringify(o) }).catch(() => {});
    let body;
    if (op === 'ownerChatSend') { const r = S.onSend ? S.onSend(app) : 'abort'; if (r === 'abort') return route.abort(); if (r === 'hang') return; if (r === 'auth') return json({ ok: false }, 401); body = r; }
    else if (op === 'ownerChatLoad') {
      const lim = app.limit || 30; let seg;
      if (app.before) { let k = S.rows.findIndex((x) => x.at >= app.before); if (k < 0) k = S.rows.length; const a = Math.max(0, k - lim); seg = { rows: S.rows.slice(a, k), more: a > 0 }; }
      else if (app.around) { const k = Math.max(0, S.rows.findIndex((x) => x.id === String(app.around)) - 5); seg = { rows: S.rows.slice(k, k + 11), more: k > 0 }; }
      else { const a = Math.max(0, S.rows.length - lim); seg = { rows: S.rows.slice(a), more: a > 0 }; }
      body = { ok: true, messages: seg.rows.map((x) => Object.assign({}, x)), hasMore: seg.more, tiers: ['standard'], defaultTier: 'standard' };
    }
    else if (op === 'ownerChatWho') { if (S.whoBody === 'abort') return route.abort(); body = S.whoBody; }
    else if (op === 'ownerAskList') body = S.asksBody;
    else if (/^habit/.test(op)) body = app.id ? { ok: true } : S.hbList;   // 習慣頁：讀清單回 S.hbList，寫入類一律成功
    else if (op === 'contacts') body = { ok: true, contacts: [] };
    else if (op === 'changes') body = { ok: true, listTs: 'L', threadTs: 'x', threadCount: 0, queueSig: '' };
    else if (op === 'lastRun') body = { ok: true, run: null, queue: null };
    else if (op === 'overview') body = { ok: true, generatedAt: now.getTime(), pending: [], scheduled: [], other: [], clients: {} };
    else if (op === 'staffFwdPending') body = { ok: true, items: [], recent: [], today: '2026-12-25' };
    else body = { ok: false, error: 'op_invalid' };
    const h = S.holds.find((x) => !x.got && (x.op instanceof RegExp ? x.op.test(op) : x.op === op) && x.pred(app));
    if (h) { h.got = true; const x = await h.p; if (x === 'abort') return route.abort(); if (x === 'auth') return json({ ok: false }, 401); if (x) body = x; }
    return json(body);
  });
  await page.clock.install({ time: now }); S.t = now.getTime();
  await page.goto(PAGE);
  S.run = async (ms) => { const step = 500; for (let t = 0; t < ms; t += step) { await page.clock.runFor(Math.min(step, ms - t)); await page.waitForTimeout(20); } await page.waitForTimeout(150); S.t = await page.evaluate(() => Date.now()); };
  await S.run(5000);
  if (opt.old) { for (let i = 0; i < opt.old; i++) S.add(i % 2 ? 'assistant' : 'user', '舊訊息' + i, Object.assign({ at: new Date(S.t - (opt.old - i) * 60000).toISOString() }, i % 2 ? AI : {})); }
  S.page = page;
  S.open = async () => { await page.evaluate(() => yzOc.open()); await S.run(1500); };
  S.type = (t) => page.evaluate((x) => { document.getElementById('ocText').value = x; document.getElementById('ocSend').click(); }, t);
  S.logout = () => page.evaluate(() => { document.getElementById('gate').style.display = 'block'; document.getElementById('app').style.display = 'none'; });
  S.login = () => page.evaluate(() => { document.getElementById('gate').style.display = 'none'; document.getElementById('app').style.display = 'block'; });
  S.relogin = async () => { await S.logout(); await S.run(300); await S.login(); await S.run(1500); };
  // 打開 AI 討論的那一刻（還沒讀到這次登入的對話前）畫面上有什麼
  S.openNow = () => page.evaluate(() => { yzOc.open(); return document.getElementById('ocList').innerText; });
  S.view = () => page.evaluate(() => { const l = document.getElementById('ocList'); return { txt: l.innerText, chk: !!l.querySelector('.oc-chk'), msg: (document.getElementById('ocMsg') || {}).textContent || '', input: document.getElementById('ocText').value, chips: document.getElementById('ocChips').innerHTML, quotes: document.getElementById('ocQuotes').innerHTML, asks: document.getElementById('ocAsks').innerHTML, owner: yzOc.isOwner(), cls: document.documentElement.classList.contains('oc-owner'), cache: localStorage.getItem('yz_oc_owner') }; });
  S.count = (txt) => page.evaluate((t) => [].filter.call(document.querySelectorAll('#ocList .msg .oc-text'), (e) => e.textContent === t).length, txt);
  S.ops = (op, since, pred) => S.calls.filter((c) => c.op === op && c.at >= (since || 0) && (!pred || pred(c.app))).length;
  S.hb = () => S.page.evaluate(() => { const b = document.getElementById('hbBody'); return { txt: b.innerText, html: b.innerHTML, open: yzHb.isOpen(), loading: !!b.querySelector('.loading'), edit: !!b.querySelector('.oc-edit') }; });
  S.hbOps = (since, pred) => S.calls.filter((c) => /^habit/.test(c.op) && c.at >= (since || 0) && (!pred || pred(c.app))).length;
  // 背景請求吃到登入失效：主程式自己登出（登入失效式登出）
  S.authOut = async () => { const ha = S.hold(/^(?!habit)/); await page.evaluate(() => { yzOc.loadAsks(); }); await S.run(300); ha.release('auth'); await S.run(300); return page.evaluate(() => document.getElementById('gate').style.display === 'block'); };
  S.close = async (tag) => { ok(!S.errs.length, tag + '. 沒有頁面例外' + (S.errs.length ? '：' + S.errs[0] : '')); await ctx.close(); };
  return S;
}

(async () => {
  browser = await chromium.launch({ executablePath: CHROME, headless: true });

  // 1. 換登入後才回來的讀最新一段：成功不套上畫面
  {
    const S = await scene();
    S.add('user', '前一位的話'); S.add('assistant', '前一位的回覆。', AI);
    const h = S.hold('ownerChatLoad', (a) => !a.before && !a.around);
    await S.page.evaluate(() => yzOc.open()); await S.run(500);
    ok(h.got, '1. 讀最新一段已出發、被攔住');
    await S.page.evaluate(() => yzOc.close()); await S.run(300);
    await S.relogin();
    S.rows = [];
    h.release(); await S.run(800);
    const t = await S.openNow();
    ok(!/前一位/.test(t), '1. 換登入後才回來的那一段沒有套上畫面（打開時看到：' + t.replace(/\s+/g, ' ').slice(0, 40) + '）');
    await S.run(1500);
    ok(!(await S.count('前一位的話')) && !(await S.count('前一位的回覆。')), '1. 這次登入讀完後也沒有前一位的對話');
    await S.close('1');
  }
  // 1b. 讀最新一段失敗：換登入後才回來的錯誤不寫提示
  {
    const S = await scene();
    const h = S.hold('ownerChatLoad', (a) => !a.before && !a.around);
    await S.page.evaluate(() => yzOc.open()); await S.run(500);
    await S.page.evaluate(() => yzOc.close()); await S.run(300);
    await S.relogin();
    h.release('abort'); await S.run(800);
    const v = await S.view();
    ok(h.got && v.msg === '', '1b. 換登入後才回來的讀取失敗：不寫錯誤提示（提示「' + v.msg + '」）');
    await S.close('1b');
  }
  // 1c. 往前載入：換登入後才回來的那一段不接到畫面上
  {
    const S = await scene({ old: 40 });
    await S.open();
    ok((await S.count('舊訊息39')) === 1 && !(await S.count('舊訊息5')), '1c. 先讀到最新一段');
    const h = S.hold('ownerChatLoad', (a) => !!a.before);
    await S.page.evaluate(() => document.getElementById('ocMore').click()); await S.run(500);
    ok(h.got, '1c. 往前載入已出發、被攔住');
    await S.relogin();
    h.release(); await S.run(800);
    const t = await S.openNow();
    ok(!/舊訊息/.test(t), '1c. 換登入後才回來的較早一段沒有接到畫面上（打開時看到：' + t.replace(/\s+/g, ' ').slice(0, 40) + '）');
    await S.close('1c');
  }
  // 1d. 往前載入失敗：換登入後才回來的錯誤不寫提示
  {
    const S = await scene({ old: 40 });
    await S.open();
    const h = S.hold('ownerChatLoad', (a) => !!a.before);
    await S.page.evaluate(() => document.getElementById('ocMore').click()); await S.run(500);
    await S.relogin();
    h.release('abort'); await S.run(800);
    ok(h.got && (await S.view()).msg === '', '1d. 往前載入失敗晚回：不寫錯誤提示');
    await S.close('1d');
  }

  // 2. 換登入後才回來的身分回應：不把入口打開
  {
    const S = await scene();
    ok((await S.view()).owner, '2. 起始是核可人');
    const h = S.hold('ownerChatWho');
    await S.relogin();
    ok(h.got, '2. 第二次登入的身分詢問被攔住');
    await S.logout(); await S.run(300);
    S.whoBody = { ok: true, isOwner: false };
    await S.login(); await S.run(1500);
    let v = await S.view();
    ok(!v.owner && !v.cls, '2. 第三次登入不是核可人：入口收著');
    h.release({ ok: true, isOwner: true, canAdd: true, tiers: ['standard'], defaultTier: 'standard' }); await S.run(1500);
    v = await S.view();
    ok(!v.owner && !v.cls && v.cache === null && !S.ops('ownerAskList', S.t - 1000), '2. 前一次登入晚回的「是核可人」被丟掉：入口沒打開、沒有快取、沒有去讀提問');
    await S.close('2');
  }
  // 2b. 身分詢問失敗晚回：不把入口打開
  {
    const S = await scene();
    const h = S.hold('ownerChatWho');
    await S.relogin();
    await S.logout(); await S.run(300);
    S.whoBody = { ok: true, isOwner: false };
    await S.login(); await S.run(1500);
    h.release('abort'); await S.run(1500);
    const v = await S.view();
    ok(h.got && !v.owner && !v.cls, '2b. 前一次登入的身分詢問失敗晚回：入口仍收著');
    await S.close('2b');
  }

  // 3. 換登入後才回來的提問清單：不顯示
  {
    const S = await scene();
    const h = S.hold('ownerAskList');
    await S.page.evaluate(() => { yzOc.loadAsks(); }); await S.run(300);
    ok(h.got, '3. 提問清單已出發、被攔住');
    await S.relogin();
    h.release({ ok: true, items: [{ id: 'q1', name: '前一位的客戶', contactId: 'c1', messageId: '5', status: 'open' }], total: 1 }); await S.run(800);
    const v = await S.view(), asks = await S.page.evaluate(() => yzOc.asks().length);
    ok(!asks && !/前一位/.test(v.asks), '3. 前一次登入晚回的提問清單被丟掉：等你回答列是空的（' + asks + ' 件）');
    await S.close('3');
  }

  // 4. 跳去看舊提問：換登入後才回來的那一段不套上畫面
  {
    const S = await scene({ old: 40 });
    await S.open();
    const mid = S.rows[3].id;
    const h = S.hold('ownerChatLoad', (a) => !!a.around);
    await S.page.evaluate((x) => { const b = document.createElement('button'); b.setAttribute('data-askgo', 'zz'); b.setAttribute('data-mid', x); document.getElementById('ocAsks').appendChild(b); b.click(); b.remove(); }, mid);
    await S.run(500);
    ok(h.got, '4. 跳去舊提問的讀取已出發、被攔住');
    await S.relogin();
    h.release(); await S.run(800);
    const t = await S.openNow();
    ok(!/舊訊息/.test(t), '4. 換登入後才回來的舊提問那一段沒有套上畫面（打開時看到：' + t.replace(/\s+/g, ' ').slice(0, 40) + '）');
    await S.close('4');
  }
  // 4b. 跳去看舊提問失敗晚回：不寫「一時讀不到」
  {
    const S = await scene({ old: 40 });
    await S.open();
    const mid = S.rows[3].id;
    const h = S.hold('ownerChatLoad', (a) => !!a.around);
    await S.page.evaluate((x) => { const b = document.createElement('button'); b.setAttribute('data-askgo', 'zz'); b.setAttribute('data-mid', x); document.getElementById('ocAsks').appendChild(b); b.click(); b.remove(); }, mid);
    await S.run(500);
    await S.relogin();
    h.release('abort'); await S.run(800);
    const v = await S.view();
    ok(h.got && v.msg === '', '4b. 舊提問讀取失敗晚回：不寫錯誤提示（提示「' + v.msg + '」）');
    await S.close('4b');
  }
  // 4c. 同一次登入：跳去看舊提問照常（共用的那層不會誤擋）
  {
    const S = await scene({ old: 40 });
    await S.open();
    await S.page.evaluate((x) => { const b = document.createElement('button'); b.setAttribute('data-askgo', 'zz'); b.setAttribute('data-mid', x); document.getElementById('ocAsks').appendChild(b); b.click(); b.remove(); }, S.rows[3].id);
    await S.run(800);
    ok((await S.count('舊訊息3')) === 1, '4c. 同一次登入跳去舊提問：照常換成那一段');
    await S.close('4c');
  }

  // 5. 登出、再登入：畫面與輸入狀態全部清空
  {
    const S = await scene();
    S.add('user', '登出前的話'); S.add('assistant', '登出前的回覆。', AI);
    await S.open();
    await S.page.evaluate(() => { document.getElementById('ocText').value = '打到一半'; });
    await S.page.evaluate(() => yzOc.open({ mention: 'c1' }));
    await S.page.evaluate(() => { const ms = document.querySelectorAll('#ocList .oc-q'); if (ms[0]) ms[0].click(); });
    await S.run(300);
    let v = await S.view();
    ok(v.input === '打到一半' && /oc-chip/.test(v.chips) && /oc-qcard/.test(v.quotes) && v.owner && v.cache === 'u' && (await S.count('登出前的話')) === 1, '5. 登出前：有輸入、有引用、是核可人、身分快取記著這位登入者（快取 ' + v.cache + '）');
    await S.logout(); await S.run(300);
    v = await S.view();
    ok(v.input === '' && v.chips === '' && !/oc-qcard/.test(v.quotes) && !v.owner && !v.cls && v.msg === '', '5. 登出：輸入框、點名、引用、核可人旗標都清掉、入口收起（輸入「' + v.input + '」）');
    // 登出期間有東西留在輸入框、快取是舊版留下的（沒有記登入者）：再登入輸入框清掉、不用那份快取
    await S.page.evaluate(() => { document.getElementById('ocText').value = '登出期間留下的字'; localStorage.setItem('yz_oc_owner', '1'); });
    const hw = S.hold('ownerChatWho');
    const r = await S.page.evaluate(async () => { document.getElementById('gate').style.display = 'none'; document.getElementById('app').style.display = 'block'; await Promise.resolve(); return { input: document.getElementById('ocText').value }; });
    await S.run(300);
    v = await S.view();
    ok(r.input === '' && v.cache === null && !v.cls, '5. 再登入：輸入框清掉、舊版快取不用並清掉，身分回來前入口不先打開（輸入「' + r.input + '」、快取 ' + v.cache + '）');
    hw.release(); await S.run(1500);
    const t = await S.openNow();
    ok(!/登出前/.test(t), '5. 再登入打開時：沒有前一次登入的對話（看到：' + t.replace(/\s+/g, ' ').slice(0, 40) + '）');
    await S.close('5');
  }
  // 5b. 自動確認中登出：確認停掉、再登入不繼續
  {
    const S = await scene();
    await S.open();
    S.onSend = (app) => { S.add('user', app.text); return 'abort'; };
    await S.type('確認中那句'); await S.run(1000);
    ok((await S.view()).chk, '5b. 斷線後在自動確認');
    await S.logout(); await S.run(300);
    await S.login(); await S.run(1500);
    const l0 = S.ops('ownerChatLoad'); await S.run(100000);
    ok(S.ops('ownerChatLoad') === l0, '5b. 登出再登入後，前一次的自動確認不再讀取');
    await S.close('5b');
  }

  // 6. 登入失效：同一次登入把草稿放回
  {
    const S = await scene();
    await S.open();
    S.onSend = () => 'auth';
    await S.type('失效那句'); await S.run(1000);
    const v = await S.view();
    ok(v.input === '失效那句' && /登入已失效/.test(v.msg), '6. 送出時登入失效（同一次登入）：字放回輸入框、提示登入已失效（輸入「' + v.input + '」）');
    await S.close('6');
  }
  // 6b. 送出在路上時登出再登入，之後才回登入失效：不放回
  {
    const S = await scene();
    await S.open();
    const h = S.hold('ownerChatSend'); S.onSend = () => ({ ok: true });
    await S.type('換人前那句'); await S.run(500);
    ok(h.got, '6b. 送出已出發、被攔住');
    await S.relogin();
    h.release('auth'); await S.run(800);
    const v = await S.view();
    ok(v.input === '' && !/登入已失效/.test(v.msg), '6b. 換過登入才回登入失效：不把前一次的草稿放回（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    await S.close('6b');
  }
  // 6c. 送出在路上時已經登出（還沒再登入），之後才回登入失效：記下那句，同一位重新登入才放回
  {
    const S = await scene();
    await S.open();
    const h = S.hold('ownerChatSend'); S.onSend = () => ({ ok: true });
    await S.type('登出前那句'); await S.run(500);
    await S.logout(); await S.run(300);
    h.release('auth'); await S.run(800);
    await S.login(); await S.run(1500);
    await S.open();
    const v = await S.view();
    ok(v.input === '登出前那句' && /沒有送出/.test(v.msg), '6c. 已經登出才回登入失效、同一位重新登入：那句放回並提示沒有送出（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    ok(S.ops('ownerChatSend') === 1, '6c. 沒有自動重送');
    await S.close('6c');
  }

  // 6d. 登入失效後同一個人重新登入：那句放回輸入框，打開 AI 討論看得到「沒有送出」的提示
  {
    const S = await scene();
    await S.open();
    S.onSend = () => 'auth';
    await S.type('失效後重登那句'); await S.run(1000);
    ok(await S.page.evaluate(() => document.getElementById('gate').style.display === 'block'), '6d. 登入失效後停在登入畫面');
    await S.login(); await S.run(1500);
    let v = await S.view();
    ok(v.input === '失效後重登那句', '6d. 同一個人重新登入：那句還在輸入框（輸入「' + v.input + '」）');
    await S.open();
    v = await S.view();
    ok(v.input === '失效後重登那句' && /沒有送出/.test(v.msg), '6d. 打開 AI 討論：輸入框有那句、提示說那句沒有送出（提示「' + v.msg + '」）');
    ok(S.ops('ownerChatSend') === 1, '6d. 沒有自動重送');
    await S.close('6d');
  }
  // 6e. 登入失效後換另一個人登入：那句丟掉、不留提示
  {
    const S = await scene();
    await S.open();
    S.onSend = () => 'auth';
    await S.type('換人不可看到那句'); await S.run(1000);
    await S.page.evaluate(() => { window.__ses.user = { id: 'v', email: 'other@example.com' }; });
    await S.login(); await S.run(1500);
    let v = await S.view();
    ok(v.input === '' && !/換人不可看到/.test(v.msg), '6e. 換人登入：輸入框是空的、沒有前一位的字（輸入「' + v.input + '」）');
    await S.open();
    v = await S.view();
    ok(v.input === '' && !/換人不可看到|沒有送出/.test(v.msg + v.txt), '6e. 換人登入後打開 AI 討論：看不到前一位那句，也沒有提示（提示「' + v.msg + '」）');
    await S.close('6e');
  }
  // 6f. 放回只有一次：放回之後再登出登入，不再出現
  {
    const S = await scene();
    await S.open();
    S.onSend = () => 'auth';
    await S.type('只放回一次那句'); await S.run(1000);
    await S.login(); await S.run(1500);
    await S.relogin();
    const v = await S.view();
    ok(v.input === '' && !/沒有送出/.test(v.msg), '6f. 放回之後再登出登入：不再放回（輸入「' + v.input + '」）');
    await S.close('6f');
  }

  // 6g. 本機 session 已經不見（走「請先進入」）時按送出，同一個人重新登入：那句放回並提示
  {
    const S = await scene();
    await S.open();
    S.onSend = () => ({ ok: true });
    const keep = await S.page.evaluate(() => { const k = window.__ses; window.__ses = null; return k; });
    await S.type('請先進入那句'); await S.run(1000);
    ok(await S.page.evaluate(() => document.getElementById('gate').style.display === 'block') && !S.ops('ownerChatSend'), '6g. 本機 session 不見：停在登入畫面、請求沒有送出');
    await S.page.evaluate((k) => { window.__ses = k; }, keep);
    await S.login(); await S.run(1500);
    await S.open();
    const v = await S.view();
    ok(v.input === '請先進入那句' && /沒有送出/.test(v.msg), '6g. 同一個人重新登入：那句放回輸入框、提示沒有送出（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    await S.close('6g');
  }
  // 6h. 同上，但換另一個人登入：不放回、不顯示前一位的字
  {
    const S = await scene();
    await S.open();
    S.onSend = () => ({ ok: true });
    await S.page.evaluate(() => { window.__ses = null; });
    await S.type('請先進入換人那句'); await S.run(1000);
    await S.page.evaluate(() => { window.__ses = { access_token: 't', user: { id: 'v', email: 'other@example.com' } }; });
    await S.login(); await S.run(1500);
    await S.open();
    const v = await S.view();
    ok(v.input === '' && !/請先進入換人那句/.test(v.msg + v.txt), '6h. 換人登入：看不到前一位那句（輸入「' + v.input + '」）');
    await S.close('6h');
  }
  // 6i. 認不出送出時的登入者（這次登入一直沒拿到登入者）：字不放回，但一定提示有一句沒送出
  {
    const S = await scene();
    await S.page.evaluate(() => { window.__ses.user = {}; });
    await S.relogin();
    await S.open();
    S.onSend = () => ({ ok: true });
    await S.page.evaluate(() => { window.__ses = null; });
    await S.type('認不出那句'); await S.run(1000);
    await S.page.evaluate(() => { window.__ses = { access_token: 't', user: { id: 'u', email: 'owner@example.com' } }; });
    await S.login(); await S.run(1500);
    await S.open();
    const v = await S.view();
    ok(v.input === '' && /有一句沒有送出/.test(v.msg) && !/認不出那句/.test(v.msg + v.txt), '6i. 認不出登入者：不放回、不顯示那句，但提示有一句沒有送出（提示「' + v.msg + '」）');
    await S.close('6i');
  }
  // 6j. 送出時認得出登入者，重新登入這次卻認不出（查登入者失敗、或沒拿到登入者）：字不放回，但一定提示有一句沒送出
  for (const mode of ['fail', 'noid']) {
    const S = await scene();
    await S.open();
    S.onSend = () => 'auth';
    await S.type('這次認不出' + mode + '那句'); await S.run(1000);
    if (mode === 'fail') await S.page.evaluate(() => { window.__sesFail = 1; });
    else await S.page.evaluate(() => { window.__ses.user = {}; });
    await S.login(); await S.run(1500);
    await S.open();
    const v = await S.view();
    ok(v.input === '' && /有一句沒有送出/.test(v.msg) && !new RegExp('這次認不出' + mode + '那句').test(v.msg + v.txt), '6j-' + mode + '. 這次認不出登入者：不放回、不顯示那句，但提示有一句沒有送出（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    await S.close('6j-' + mode);
  }

  // 8. 重新登入時身分查詢斷線（沒有快取）：自己重查，查到後入口回來
  {
    const S = await scene();
    await S.page.evaluate(() => localStorage.removeItem('yz_oc_owner'));
    S.whoBody = 'abort';
    const t0 = S.t;
    await S.relogin();
    let v = await S.view();
    ok(S.ops('ownerChatWho', t0) === 1 && !v.owner && !v.cls, '8. 身分查詢斷線、沒有快取：入口先收著');
    await S.run(5000);
    ok(S.ops('ownerChatWho', t0) === 2, '8. 5 秒後重查（' + S.ops('ownerChatWho', t0) + ' 次）');
    await S.run(20000);
    ok(S.ops('ownerChatWho', t0) === 3, '8. 再 20 秒後重查（' + S.ops('ownerChatWho', t0) + ' 次）');
    await S.run(60000);
    ok(S.ops('ownerChatWho', t0) === 4, '8. 再 60 秒後重查（' + S.ops('ownerChatWho', t0) + ' 次）');
    await S.run(60000);
    ok(S.ops('ownerChatWho', t0) === 5, '8. 之後每 60 秒重查（' + S.ops('ownerChatWho', t0) + ' 次）');
    S.whoBody = { ok: true, isOwner: true, canAdd: true, tiers: ['standard'], defaultTier: 'standard' };
    const t1 = S.t;
    await S.run(61000);
    v = await S.view();
    ok(v.owner && v.cls && v.cache === 'u' && S.ops('ownerAskList', t1) >= 1, '8. 查到是核可人：入口回來、記下這位登入者、讀提問清單');
    const n1 = S.ops('ownerChatWho', t0); await S.run(200000);
    ok(S.ops('ownerChatWho', t0) === n1, '8. 有答案之後不再重查');
    await S.close('8');
  }
  // 8b. 明確回不是核可人：收入口、不重查
  for (const [tag, body] of [['8b', { ok: true, isOwner: false }], ['8c', { ok: false, error: 'owner_only' }]]) {
    const S = await scene();
    S.whoBody = body;
    const t0 = S.t;
    await S.relogin();
    await S.run(150000);
    const v = await S.view();
    ok(S.ops('ownerChatWho', t0) === 1 && !v.owner && !v.cls && v.cache === null, tag + '. 明確回不是核可人：入口收著、快取清掉、不重查（' + S.ops('ownerChatWho', t0) + ' 次）');
    await S.close(tag);
  }
  // 8d. 同一位重新登入、身分查詢斷線：用快取先把入口打開，並照樣重查
  {
    const S = await scene();
    S.whoBody = 'abort';
    const t0 = S.t;
    await S.relogin();
    const v = await S.view();
    ok(v.owner && v.cls && v.cache === 'u', '8d. 同一位登入者：用快取打開入口');
    await S.run(5000);
    ok(S.ops('ownerChatWho', t0) === 2, '8d. 有快取也照樣重查（' + S.ops('ownerChatWho', t0) + ' 次）');
    await S.close('8d');
  }
  // 8e. 換登入者：不沿用前一位的快取、並清掉；同一位：沿用
  {
    const S = await scene();
    let h = S.hold('ownerChatWho');
    await S.logout(); await S.run(300);
    await S.page.evaluate(() => { window.__ses.user = { id: 'v', email: 'other@example.com' }; });
    await S.login(); await S.run(300);
    let v = await S.view();
    ok(h.got && !v.cls && !v.owner && v.cache === null, '8e. 換另一位登入：身分回來前入口不打開、前一位的快取清掉（快取 ' + v.cache + '）');
    h.release(); await S.run(1000);
    v = await S.view();
    ok(v.cls && v.cache === 'v', '8e. 這位也是核可人：快取改記這位（快取 ' + v.cache + '）');
    h = S.hold('ownerChatWho');
    await S.logout(); await S.run(300);
    await S.login(); await S.run(300);
    v = await S.view();
    ok(h.got && v.cls && v.cache === 'v', '8e. 同一位重新登入：身分回來前就用快取打開入口');
    h.release(); await S.run(500);
    // 認不出登入者：不用快取
    h = S.hold('ownerChatWho');
    await S.logout(); await S.run(300);
    await S.page.evaluate(() => { window.__ses.user = {}; });
    await S.login(); await S.run(300);
    v = await S.view();
    ok(h.got && !v.cls, '8e. 認不出登入者：不用快取，入口先收著');
    h.release(); await S.run(500);
    await S.close('8e');
  }

  // 9. 背景請求先吃到登入失效、觸發登出，送出的登入失效晚一輪才回：那句記下
  const bgFirst = async (tag, other) => {
    const S = await scene();
    await S.open();
    const hs = S.hold('ownerChatSend'); S.onSend = () => ({ ok: true });
    await S.type(tag + '那句'); await S.run(500);
    const ha = S.hold('ownerAskList');
    await S.page.evaluate(() => { yzOc.loadAsks(); }); await S.run(300);
    ok(hs.got && ha.got, tag + '. 送出與背景讀取都被攔住');
    ha.release('auth'); await S.run(300);
    ok(await S.page.evaluate(() => document.getElementById('gate').style.display === 'block'), tag + '. 背景讀取登入失效：已登出');
    hs.release('auth'); await S.run(800);
    if (other) await S.page.evaluate(() => { window.__ses.user = { id: 'v', email: 'other@example.com' }; });
    await S.login(); await S.run(1500);
    await S.open();
    const v = await S.view();
    if (!other) ok(v.input === tag + '那句' && /沒有送出/.test(v.msg), tag + '. 同一位重新登入：那句放回、提示沒有送出（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    else ok(v.input === '' && !new RegExp(tag + '那句|沒有送出').test(v.msg + v.txt), tag + '. 換人登入：不放回、看不到那句（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    ok(S.ops('ownerChatSend') === 1, tag + '. 沒有自動重送');
    await S.close(tag);
  };
  await bgFirst('9a', false);
  await bgFirst('9b', true);

  // 9c～9e. 送出的登入失效回來時已經有人重新登入：不默默丟掉，照登入者比對
  const lateAfter = async (tag, mode) => {
    const S = await scene();
    if (mode === 'unknown') { await S.page.evaluate(() => { window.__ses.user = {}; }); await S.relogin(); }
    await S.open();
    const hs = S.hold('ownerChatSend'); S.onSend = () => ({ ok: true });
    await S.type(tag + '那句'); await S.run(500);
    ok(hs.got, tag + '. 送出已出發、被攔住');
    await S.logout(); await S.run(300);
    if (mode === 'other') await S.page.evaluate(() => { window.__ses.user = { id: 'v', email: 'other@example.com' }; });
    if (mode === 'unknown') await S.page.evaluate(() => { window.__ses.user = { id: 'u', email: 'owner@example.com' }; });
    await S.login(); await S.run(1500);
    hs.release('auth'); await S.run(800);
    // 晚到的 401 會讓主程式把現在的登入也登出：再登入一次後看結果
    if (await S.page.evaluate(() => document.getElementById('gate').style.display === 'block')) { await S.login(); await S.run(1500); }
    await S.open();
    const v = await S.view();
    if (mode === 'same') ok(v.input === tag + '那句' && /沒有送出/.test(v.msg), tag + '. 同一位：那句放回並提示（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    if (mode === 'other') ok(v.input === '' && !new RegExp(tag + '那句|沒有送出').test(v.msg + v.txt), tag + '. 換人：丟掉、不提示（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    if (mode === 'unknown') ok(v.input === '' && /有一句沒有送出/.test(v.msg) && !new RegExp(tag + '那句').test(v.msg + v.txt), tag + '. 認不出送出時的登入者：不放回，但提示有一句沒送出（提示「' + v.msg + '」）');
    ok(S.ops('ownerChatSend') === 1, tag + '. 沒有自動重送');
    await S.close(tag);
  };
  await lateAfter('9c', 'same');
  await lateAfter('9d', 'other');
  await lateAfter('9e', 'unknown');

  // 10. 我的習慣：換人登入後看不到前一位的清單，前一位晚到的清單不寫進來
  const HB = (who) => ({ ok: true, canAdd: true, habits: [{ id: who + '1', content: who + '的第一條習慣', category: '其他', status: 'confirmed' }, { id: who + '2', content: who + '的第二條習慣', category: '其他', status: 'pending' }] });
  {
    const S = await scene();
    S.hbList = HB('甲');
    await S.page.evaluate(() => yzHb.open()); await S.run(800);
    let v = await S.hb();
    ok(v.open && /甲的第一條習慣/.test(v.txt) && /甲的第二條習慣/.test(v.txt), '10. 甲登入打開我的習慣：看到甲的清單');
    const hA = S.hold(/^habit/, (a) => !a.id);
    await S.page.evaluate(() => yzHb.open()); await S.run(300);
    ok(hA.got, '10. 甲重讀清單已出發、被攔住');
    ok(await S.authOut(), '10. 背景讀取登入失效：已登出');
    v = await S.hb();
    ok(!v.open && !/甲的/.test(v.html), '10. 登出後：習慣頁收起、畫面上沒有甲的習慣');
    await S.page.evaluate(() => { window.__ses.user = { id: 'v', email: 'other@example.com' }; });
    S.hbList = HB('乙');
    const hB = S.hold(/^habit/, (a) => !a.id);
    await S.login(); await S.run(1500);
    v = await S.hb();
    ok(!/甲的/.test(v.html), '10. 乙登入、還沒打開習慣頁：畫面上沒有甲的習慣');
    await S.page.evaluate(() => yzHb.open()); await S.run(300);
    v = await S.hb();
    ok(hB.got && v.open && v.loading && !/甲的|乙的/.test(v.html), '10. 乙打開習慣頁、乙的清單還沒回來：只顯示讀取中，沒有甲的任何一條（記憶體裡的清單也已清空才會畫讀取中）');
    hA.release(HB('甲')); await S.run(800);
    v = await S.hb();
    ok(v.loading && !/甲的/.test(v.html), '10. 甲在路上的清單晚到：沒有寫進來（看到：' + v.txt.replace(/\s+/g, ' ').slice(0, 40) + '）');
    hB.release(); await S.run(800);
    v = await S.hb();
    ok(/乙的第一條習慣/.test(v.txt) && !/甲的/.test(v.html), '10. 乙的清單回來：只有乙的習慣');
    await S.close('10');
  }
  // 10b. 甲送出的修改在換登入後才回來：不改畫面、不重讀、不重送、不跳提示
  for (const res of ['ok', 'err', 'abort']) {
    const S = await scene();
    S.hbList = HB('甲');
    await S.page.evaluate(() => yzHb.open()); await S.run(800);
    await S.page.evaluate(() => { const b = document.querySelector('#hbBody .hb-it[data-hb="甲1"] [data-ha="edit"]'); b.click(); document.querySelector('#hbBody .hb-e-text').value = '甲改到一半的習慣'; });
    const hw = S.hold(/^habit/, (a) => !!a.id);
    await S.page.evaluate(() => document.querySelector('#hbBody [data-ha="save"]').click()); await S.run(300);
    ok(hw.got, '10b-' + res + '. 甲的修改已送出、被攔住');
    ok(await S.authOut(), '10b-' + res + '. 背景讀取登入失效：已登出');
    let v = await S.hb();
    ok(!/甲的|甲改到一半/.test(v.html) && !v.edit, '10b-' + res + '. 登出後：畫面上沒有甲的習慣、也沒有編輯中的內容');
    await S.page.evaluate(() => { window.__ses.user = { id: 'v', email: 'other@example.com' }; });
    S.hbList = HB('乙');
    await S.login(); await S.run(1500);
    await S.page.evaluate(() => yzHb.open()); await S.run(800);
    const t0 = S.t, l0 = S.hbOps(0);
    hw.release(res === 'ok' ? { ok: true } : res === 'err' ? { ok: false, error: 'db_error' } : 'abort'); await S.run(1500);
    v = await S.hb();
    ok(/乙的第一條習慣/.test(v.txt) && !/甲的|甲改到一半/.test(v.html) && !v.edit && !/ns-msg err/.test(v.html), '10b-' + res + '. 甲的修改晚回：乙的畫面不變、沒有甲的內容、沒有錯誤提示（看到：' + v.txt.replace(/\s+/g, ' ').slice(0, 40) + '）');
    ok(S.hbOps(t0) === 0 && S.hbOps(0) === l0 && S.hbOps(0, (a) => !!a.id) === 1, '10b-' + res + '. 晚回之後沒有重讀、修改沒有重送（寫入 ' + S.hbOps(0, (a) => !!a.id) + ' 次）');
    await S.close('10b-' + res);
  }

  // 11. 重新登入後還在等登入者身分時又登出：那句留到下一次登入照登入者比對
  for (const [tag, other, late] of [['11a', false, false], ['11b', false, true], ['11c', true, false], ['11d', true, true]]) {
    const S = await scene();
    await S.open();
    S.onSend = () => 'auth';
    await S.type(tag + '那句'); await S.run(1000);
    ok(await S.page.evaluate(() => document.getElementById('gate').style.display === 'block'), tag + '. 送出時登入失效：停在登入畫面');
    await S.page.evaluate(() => { window.__sesWait = 1; window.__sesQ = []; });
    await S.login(); await S.run(300);
    ok(await S.page.evaluate(() => window.__sesQ.length === 1), tag + '. 重新登入：查這次登入者被攔住');
    await S.logout(); await S.run(300);
    if (other) await S.page.evaluate(() => { window.__ses.user = { id: 'v', email: 'other@example.com' }; });
    // late＝查登入者在下一次登入之後才回；否則在登出期間就回
    if (!late) { await S.page.evaluate(() => window.__sesQ.shift()()); await S.run(300); }
    await S.login(); await S.run(300);
    if (late) { await S.page.evaluate(() => window.__sesQ.shift()()); await S.run(300); }
    await S.run(1200);
    await S.open();
    const v = await S.view();
    if (!other) ok(v.input === tag + '那句' && /沒有送出/.test(v.msg), tag + '. 同一位再登入：那句放回並提示（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    else ok(v.input === '' && !new RegExp(tag + '那句|沒有送出').test(v.msg + v.txt), tag + '. 換人登入：不放回、看不到那句（輸入「' + v.input + '」、提示「' + v.msg + '」）');
    const sent = S.calls.filter((c) => c.app && c.app.text === tag + '那句').length;
    ok(sent === 1, tag + '. 沒有自動重送（送出 ' + sent + ' 次）');
    await S.close(tag);
  }

  // 7. 自動確認認到回覆後的刷新
  const recog = async (tag, reply, expect) => {
    const S = await scene();
    await S.open();
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', reply.text, Object.assign({}, AI, reply.extra)); return 'abort'; };
    await S.type(tag + '那句'); await S.run(1000);
    ok((await S.view()).chk, '7' + tag + '. 斷線後在自動確認');
    const t0 = S.t;
    await S.run(3000);
    ok(!(await S.view()).chk && (await S.count(reply.text)) === 1, '7' + tag + '. 認到回覆並顯示');
    const t1 = S.t;
    const asks = S.ops('ownerAskList', t0), inbox = S.ops('overview', t0, (a) => a.fresh === true), l1 = S.ops('ownerChatLoad', t1);
    ok(asks >= 1, '7' + tag + '. 認到後刷新提問清單（' + asks + ' 次）');
    ok(expect.inbox ? inbox >= 1 : inbox === 0, '7' + tag + '. ' + (expect.inbox ? '回覆有做事：刷新收件匣' : '回覆沒做事：不刷新收件匣') + '（' + inbox + ' 次）');
    await S.run(31000);
    const late = S.ops('ownerChatLoad', t1) - l1;
    ok(expect.late ? late === 3 : late === 0, '7' + tag + '. ' + (expect.late ? '有還在跑的動作：排上晚到補讀 3 次' : '沒有還在跑的動作：不排補讀') + '（' + late + ' 次）');
    await S.close('7' + tag);
  };
  await recog('a', { text: '只是回答。', extra: {} }, { inbox: false, late: false });
  await recog('b', { text: '已照發。', extra: { actions: ['decide:AP-1'], actionItems: [{ kind: 'approve', ok: true, apId: 'AP-1' }] } }, { inbox: true, late: false });
  await recog('c', { text: '照發處理中。', extra: { pendingActions: ['decide:AP-2'], pendingActionItems: [{ kind: 'decide', apId: 'AP-2', pending: true }] } }, { inbox: true, late: true });
  await recog('d', { text: '照發沒成功。', extra: { actionItems: [{ kind: 'approve', ok: false, apId: 'AP-3', note: '狀態不對' }] } }, { inbox: false, late: false });
  // 7e. 正常送出成功：照舊刷新（共用同一個小函式）
  {
    const S = await scene();
    await S.open();
    S.onSend = () => ({ ok: true, messageId: '960', reply: '處理中。', tier: 'standard', pendingActions: ['decide:AP-9'], pendingActionItems: [{ kind: 'decide', apId: 'AP-9', pending: true }] });
    const t0 = S.t;
    await S.type('照發 AP-9'); await S.run(1000);
    const t1 = S.t, l1 = S.ops('ownerChatLoad', t1);
    ok(S.ops('ownerAskList', t0) >= 1 && S.ops('overview', t0, (a) => a.fresh === true) >= 1, '7e. 正常送出成功：刷新提問清單與收件匣');
    await S.run(31000);
    ok(S.ops('ownerChatLoad', t1) - l1 === 3, '7e. 正常送出成功、有還在跑的動作：排上晚到補讀 3 次');
    await S.close('7e');
  }

  await browser.close();
  console.log(fail ? '\n' + fail + ' 項沒過（共 ' + n + ' 項）' : '\n全部通過（' + n + ' 項）');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
