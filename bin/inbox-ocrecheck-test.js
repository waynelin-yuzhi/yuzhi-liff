// AI 討論斷線後自己讀對話紀錄確認：用假後台把 inbox/index.html 在無頭 Chrome 跑起來，假時鐘走完每一次確認
// 用法：node bin/inbox-ocrecheck-test.js [inbox/index.html]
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
const AI = { tier: 'standard' };   // 一般回覆帶 tier；提問通知、系統補記、late 補記不帶
const OLD = '沒有收到回應，不確定 AI 有沒有收到這一句。';
const T_WAIT = 'AI 有收到這一句，但還沒看到回覆。先不要再送一次，免得同一件事做兩次；等一下再按「看看有沒有回覆」。';
const T_NONE = '確認過了，對話紀錄裡沒有這一句，AI 應該沒有收到，可以再送一次。';
const T_GONE = '這句還沒確認完你就送了新的一句，不再自動確認。請按「看看有沒有回覆」；確定沒有的話，請重新打一次。';
const T_SAME = '剛才那句還在確認 AI 有沒有收到，先等一下，免得同一件事交代兩次。';
const READ_OPS = { ownerChatWho: 1, ownerChatLoad: 1, ownerAskList: 1, ownerChatUsage: 1, ownerChatDraftStatus: 1, contacts: 1, thread: 1, changes: 1, lastRun: 1, overview: 1, extras: 1, staffFwdPending: 1, pushRegister: 1, pushViewing: 1, pushSettingsGet: 1, appConfig: 1, todoList: 1, digestLatest: 1, clients: 1 };
const SB = `window.supabase = { createClient: function () { var ses = { access_token: 't', user: { id: 'u', email: 'owner@example.com' } }; return { auth: { getSession: function () { return Promise.resolve({ data: { session: ses } }); }, signOut: function () { return Promise.resolve({}); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; } } }; } };
window.Capacitor = { isNativePlatform: function () { return true; }, Plugins: { App: { getInfo: function () { return Promise.resolve({ version: '1' }); }, addListener: function () { return Promise.resolve({}); } }, PushNotifications: { checkPermissions: function () { return Promise.resolve({ receive: 'denied' }); }, requestPermissions: function () { return Promise.resolve({ receive: 'denied' }); }, register: function () { return Promise.resolve(); }, unregister: function () { return Promise.resolve(); }, addListener: function () { return Promise.resolve({ remove: function () {} }); } } } };`;
const HOLD_SEND = () => { const of = window.fetch; window.fetch = function (u, o) { try { if (JSON.parse(o.body).app.op === 'ownerChatSend') { window.__held = (window.__held || 0) + 1; return new Promise(function (res) { window.__rel = function (body) { res(new Response(JSON.stringify(body), { status: 200 })); }; }); } } catch (e) {} return of.apply(this, arguments); }; };

let browser, sceneNo = 0;
async function scene(opt) {
  opt = opt || {};
  const S = { rows: [], calls: [], onSend: null, loadDown: !!opt.loadDownAtStart, errs: [], nextId: 100, pressed: 0, no: ++sceneNo };
  S.add = (role, text, extra) => { const r = Object.assign({ id: String(S.nextId++), role, text, at: new Date(S.t).toISOString() }, extra || {}); S.rows.push(r); return r; };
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
    if (op === 'ownerChatSend') { const r = S.onSend ? S.onSend(app) : 'abort'; if (r === 'abort') return route.abort(); if (r === 'hang') return; if (r === 'auth') return json({ ok: false }, 401); return json(r); }
    if (op === 'ownerChatLoad') {
      if (S.loadDown) return route.abort();
      const lim = app.limit || 30; let seg;
      if (app.before) { let k = S.rows.findIndex((x) => x.at >= app.before); if (k < 0) k = S.rows.length; const a = Math.max(0, k - lim); seg = { rows: S.rows.slice(a, k), more: a > 0 }; }
      else if (app.around) { const k = Math.max(0, S.rows.findIndex((x) => x.id === String(app.around)) - 5); seg = { rows: S.rows.slice(k, k + 11), more: k > 0 }; }
      else { const a = Math.max(0, S.rows.length - lim); seg = { rows: S.rows.slice(a), more: a > 0 }; }
      const body = { ok: true, messages: seg.rows.map((x) => Object.assign({}, x)), hasMore: seg.more, tiers: ['standard'], defaultTier: 'standard' };
      if (S.loadHold && !app.before && !app.around) { const h = S.loadHold; S.loadHold = null; await h; }
      return json(body);
    }
    if (op === 'ownerChatWho') return json({ ok: true, isOwner: true, canAdd: true, tiers: ['standard'], defaultTier: 'standard' });
    if (op === 'ownerAskList') return json({ ok: true, items: [], total: 0 });
    if (op === 'contacts') return json({ ok: true, contacts: [] });
    if (op === 'changes') return json({ ok: true, listTs: 'L', threadTs: 'x', threadCount: 0, queueSig: '' });
    if (op === 'lastRun') return json({ ok: true, run: null, queue: null });
    if (op === 'overview') return json({ ok: true, generatedAt: now.getTime(), pending: [], scheduled: [], other: [], clients: {} });
    if (op === 'staffFwdPending') return json({ ok: true, items: [], recent: [], today: '2026-12-25' });
    return json({ ok: false, error: 'op_invalid' });
  });
  await page.clock.install({ time: now }); S.t = now.getTime();
  await page.goto(PAGE);
  S.run = async (ms) => { const step = 500; for (let t = 0; t < ms; t += step) { await page.clock.runFor(Math.min(step, ms - t)); await page.waitForTimeout(20); } await page.waitForTimeout(150); S.t = await page.evaluate(() => Date.now()); };
  await S.run(5000);
  if (opt.old) { for (let i = 0; i < opt.old; i++) S.add(i % 2 ? 'assistant' : 'user', '舊訊息' + i, Object.assign({ at: new Date(S.t - (opt.old - i) * 60000).toISOString() }, i % 2 ? AI : {})); }
  if (opt.pre) opt.pre(S);
  await page.evaluate(() => yzOc.open()); await S.run(1500);
  S.page = page;
  S.type = (t) => { S.pressed++; return page.evaluate((x) => { document.getElementById('ocText').value = x; document.getElementById('ocSend').click(); }, t); };
  S.reload = () => page.evaluate(() => document.querySelector('#ocList .oc-reload').click());
  S.logout = () => page.evaluate(() => { document.getElementById('gate').style.display = 'block'; document.getElementById('app').style.display = 'none'; });
  S.login = () => page.evaluate(() => { document.getElementById('gate').style.display = 'none'; document.getElementById('app').style.display = 'block'; });
  S.view = () => page.evaluate(() => { const l = document.getElementById('ocList'); return { txt: l.innerText, chk: !!l.querySelector('.oc-chk'), err: [].map.call(l.querySelectorAll('.oc-err'), (e) => e.textContent).join('|'), retry: !!l.querySelector('.oc-retry'), reload: !!l.querySelector('.oc-reload'), think: !!l.querySelector('.oc-think'), sendOff: document.getElementById('ocSend').disabled, msg: (document.getElementById('ocMsg') || {}).textContent || '', input: document.getElementById('ocText').value }; });
  S.count = (txt) => page.evaluate((t) => [].filter.call(document.querySelectorAll('#ocList .msg .oc-text'), (e) => e.textContent === t).length, txt);
  S.under = (txt) => page.evaluate((x) => { const ms = [].slice.call(document.querySelectorAll('#ocList .msg')); let k = -1; ms.forEach((e, i) => { if ((e.querySelector('.oc-text') || {}).textContent === x) k = i; }); if (k < 0) return null; let nx = ms[k].nextElementSibling, t = ''; while (nx && !nx.classList.contains('msg')) { t += nx.innerText + (nx.querySelector('.oc-retry') ? '[RETRY]' : '') + (nx.querySelector('.oc-reload') ? '[RELOAD]' : '') + (nx.querySelector('.oc-chk') ? '[CHK]' : '') + '|'; nx = nx.nextElementSibling; } return t; }, txt);
  S.sends = () => S.calls.filter((c) => c.op === 'ownerChatSend').map((c) => c.app.text);
  S.loads = () => S.calls.filter((c) => c.op === 'ownerChatLoad').length;
  S.writes = () => S.calls.filter((c) => !READ_OPS[c.op] && c.op !== 'ownerChatSend').map((c) => c.op);
  S.close = async (tag) => {
    const held = await page.evaluate(() => window.__held || 0);
    ok(S.sends().length + held === S.pressed && !S.writes().length, tag + '. 送出類呼叫 ' + (S.sends().length + held) + ' 次＝本人按的 ' + S.pressed + ' 次，確認只有讀取' + (S.writes().length ? '：' + S.writes().join(',') : ''));
    ok(!S.errs.length, tag + '. 沒有頁面例外' + (S.errs.length ? '：' + S.errs[0] : ''));
    await ctx.close();
  };
  return S;
}

(async () => {
  browser = await chromium.launch({ executablePath: CHROME, headless: true });

  // 1. 斷線，第 3 秒那次就認到回覆
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', '甲的狀況是這樣。', AI); return 'abort'; };
    await S.type('甲現在怎樣'); await S.run(1000);
    const v0 = await S.view();
    ok(v0.chk && /連線中斷了，正在確認 AI 有沒有回覆…/.test(v0.txt) && v0.reload && !v0.err && !v0.retry && !v0.think && !v0.sendOff, '1. 斷線後先是灰字「正在確認」加「看看有沒有回覆」，沒有紅字、沒有「再送一次」');
    await S.run(2500);
    const v1 = await S.view();
    ok(!v1.chk && !v1.err && !v1.retry && (await S.count('甲的狀況是這樣。')) === 1 && (await S.count('甲現在怎樣')) === 1, '1. 第 3 秒就認到：回覆照正常樣子出現，那句與回覆各一次，沒有紅字、沒有確認中的字');
    const l1 = S.loads(); await S.run(100000);
    ok(S.loads() === l1, '1. 收尾後不再讀取');
    await S.close('1');
  }

  // 2. 第二次之後才認到
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); return 'abort'; };
    await S.type('幫我重擬乙那張'); await S.run(4000);
    const v0 = await S.view();
    ok(v0.chk && !v0.err, '2. 第一次讀到這一句還沒回：繼續確認中');
    await S.run(7000);
    ok((await S.view()).chk, '2. 第二次還沒回：仍在確認');
    S.add('assistant', '已交給客服重擬。', AI); await S.run(15000);
    const v1 = await S.view();
    ok(!v1.chk && !v1.err && (await S.count('已交給客服重擬。')) === 1 && (await S.count('幫我重擬乙那張')) === 1, '2. 第三次才認到：回覆出現一次，確認的字收掉');
    await S.close('2');
  }

  // 3. 一直是 wait
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); return 'abort'; };
    await S.type('丁那件'); await S.run(85000);
    ok((await S.view()).chk, '3. 85 秒時還在確認（最後一次在送出後 90 秒）');
    await S.run(10000);
    const u = await S.under('丁那件'), v = await S.view();
    ok(!v.chk && u && u.includes(T_WAIT) && !u.includes('[RETRY]') && u.includes('[RELOAD]'), '3. 一直有收到沒回覆：紅字「有收到還沒回」，只給「看看有沒有回覆」（' + u + '）');
    await S.close('3');
  }

  // 4. 一直是 none
  {
    const S = await scene({ old: 4 });
    await S.type('丙那件'); await S.run(60000);
    let v = await S.view();
    ok(v.chk && !v.err && !v.retry, '4. 60 秒還在確認');
    await S.run(28000);
    v = await S.view();
    ok(v.chk && !v.err, '4. 88 秒（第四次讀取之前）還沒下結論');
    await S.run(5000);
    const u = await S.under('丙那件');
    ok(u && u.includes(T_NONE) && u.includes('[RETRY]') && u.includes('[RELOAD]') && !u.includes('[CHK]'), '4. 過了 90 秒、紀錄裡都沒有：「可以再送一次」的紅字與兩顆連結（' + u + '）');
    const loadsAt = S.calls.filter((c) => c.op === 'ownerChatLoad').map((c) => c.at);
    ok(loadsAt.length === 5 && loadsAt[4] - loadsAt[0] >= 90000, '4. 確認讀取 4 次，最後一次在送出後 90 秒以後');
    await S.close('4');
  }

  // 4b. 前三次是 none、最後一次讀失敗：沒有 90 秒以後的結果，不說「可以再送一次」
  {
    const S = await scene();
    await S.type('丙二'); await S.run(80000);
    S.loadDown = true; await S.run(15000);
    const u = await S.under('丙二');
    ok(u && u.includes(OLD) && !u.includes(T_NONE), '4b. 90 秒以後那次讀不到：落到原本那句紅字（' + u + '）');
    await S.close('4b');
  }

  // 5. 每次都讀失敗
  {
    const S = await scene();
    S.loadDown = true;
    await S.type('戊那件'); await S.run(12000);
    ok((await S.view()).chk, '5. 讀取失敗時繼續等下一次');
    await S.run(85000);
    const u = await S.under('戊那件'), v = await S.view();
    ok(!v.chk && u && u.includes(OLD) && u.includes('[RETRY]') && u.includes('[RELOAD]') && !v.sendOff, '5. 全部讀不到：原本那句紅字與兩顆連結，沒有卡在確認中（' + u + '）');
    await S.close('5');
  }

  // 6. 中間插提問通知、系統補記、late 補記：不算回覆
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', '客服想問你：甲客戶要不要改時間？', { ask: { id: 'q1', questions: ['要不要改時間？'] } }); S.add('assistant', '剛剛交給客服擬的稿沒有出來：乙', { actionItems: [{ kind: 'compose', ok: false, name: '乙' }] }); S.add('assistant', '補回的結果', { late: true, lateFor: 'decide:AP-1' }); return 'abort'; };
    await S.type('今天有什麼事'); await S.run(4000);
    const v0 = await S.view();
    ok(v0.chk && !v0.err && !(await S.count('客服想問你：甲客戶要不要改時間？')), '6. 提問通知與系統補記不算回覆：繼續確認，畫面沒換');
    S.add('assistant', '今天有三件事。', AI); await S.run(7000);
    const v1 = await S.view();
    ok(!v1.chk && !v1.err && (await S.count('今天有三件事。')) === 1, '6. 真回覆出現後才收尾，顯示真回覆');
    await S.close('6');
  }

  // 6b. 回答提問那條路：回覆不帶 tier 也算；late 補記不算
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text, { askAnswer: 'q9' }); S.add('assistant', '補回的結果', { late: true, lateFor: 'decide:AP-2' }); return 'abort'; };
    await S.type('週二下午可以'); await S.run(4000);
    ok((await S.view()).chk && !(await S.count('補回的結果')), '6b. 回答提問的句子後面只有 late 補記：不算回覆，繼續確認');
    S.rows.pop(); S.add('assistant', '這件已經處理了，這句我先不當成答案。', { actions: [] }); await S.run(7000);
    ok((await S.view()).chk, '6b. 緊接在後但沒有交出重擬的回覆：不算收尾，繼續確認');
    S.rows.pop(); S.add('assistant', '好，我照這樣重擬。', { actions: ['redraft:AP-3'], actionItems: [{ kind: 'redraft', ok: true, apId: 'AP-3' }] }); await S.run(15000);
    ok(!(await S.view()).chk && (await S.count('好，我照這樣重擬。')) === 1, '6b. 回答提問那條路的回覆（不帶 tier）：認到並顯示');
    await S.close('6b');
  }
  // 6e. 回答提問那條路，這一句與真回覆中間插一則系統補記（帶重擬或擬稿項目、沒有 actions、不帶 tier）：不算回覆
  for (const kind of ['compose', 'redraft']) {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text, { askAnswer: 'q8' }); S.add('assistant', '剛剛交給客服的稿沒有出來：乙', { actionItems: [{ kind, ok: false, name: '乙' }] }); return 'abort'; };
    await S.type('週三可以' + kind); await S.run(4000);
    ok((await S.view()).chk && !(await S.count('剛剛交給客服的稿沒有出來：乙')), '6e. 回答提問後面先是系統補記（' + kind + '）：不算回覆，繼續確認');
    S.add('assistant', '不確定有沒有交出去重擬乙的回覆，先不用再送一次。', { actions: [], actionItems: [{ kind: 'redraft', ok: false, apId: 'AP-4' }] });
    const l0 = S.loads(); await S.run(96000);
    const u = await S.under('週三可以' + kind);
    ok(S.loads() - l0 === 3 && u && u.includes(T_WAIT) && !u.includes('[RETRY]'), '6e. 系統補記不會讓確認提早結束：讀滿次數，最後是「有收到還沒回」、沒有「再送一次」（' + u + '）');
    await S.close('6e-' + kind);
  }
  // 6f. 回答提問那條路：交出重擬的回覆不是緊接在這一句後面（中間隔一則系統補記）就不認
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text, { askAnswer: 'q7' }); S.add('assistant', '剛剛交給客服的重擬沒有出稿：丙', { actionItems: [{ kind: 'redraft', ok: false, name: '丙' }] }); S.add('assistant', '已交給客服重擬 AP-7。', { actions: ['redraft:AP-7'], actionItems: [{ kind: 'redraft', ok: true, apId: 'AP-7' }] }); return 'abort'; };
    await S.type('週四可以'); await S.run(96000);
    const u = await S.under('週四可以');
    ok(u && u.includes(T_WAIT) && !(await S.count('已交給客服重擬 AP-7。')), '6f. 中間隔了一則：不當成這一句的回覆，最後是「有收到還沒回」（' + u + '）');
    await S.close('6f');
  }
  // 6c. 「你是在回答哪一位」的選單也是這一句的回覆
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', '你是在回答哪一位？', { ask: { needPick: true, choices: [{ askId: 'q1', name: '甲' }, { askId: 'none', name: '都不是' }] } }); return 'abort'; };
    await S.type('好'); await S.run(4000);
    ok(!(await S.view()).chk && (await S.count('你是在回答哪一位？')) === 1, '6c. 選單回覆：認到並顯示');
    await S.close('6c');
  }
  // 6d. 這一句之後先有別的老闆句子才有回覆：那個回覆不是這一句的
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); S.add('user', '另一台手機打的'); S.add('assistant', '另一句的回覆。', AI); return 'abort'; };
    await S.type('亥句'); await S.run(96000);
    const u = await S.under('亥句');
    ok(u && u.includes(T_WAIT) && !(await S.count('另一句的回覆。')), '6d. 回覆在下一句老闆的話之後：不算這一句的，最後是「有收到還沒回」（' + u + '）');
    await S.close('6d');
  }

  // 7. 冷啟動、兩分鐘內前後兩句同文字：都落到 ambig
  {
    const S = await scene({ loadDownAtStart: true });
    S.loadDown = false;
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', '前一句的回覆。', AI); return 'abort'; };
    await S.type('同一句'); await S.run(96000);
    let u = await S.under('同一句');
    ok(u && u.includes(OLD) && u.includes('[RETRY]') && !(await S.count('前一句的回覆。')), '7. 冷啟動（最新一段沒讀成功過）：就算有回覆也不認，落到原本那句紅字（' + u + '）');
    S.onSend = (app) => { S.add('user', app.text); return 'abort'; };
    await S.page.evaluate(() => document.querySelector('#ocList .oc-retry').click()); S.pressed++; await S.run(96000);
    u = await S.under('同一句');
    ok(u && u.includes(OLD) && !(await S.count('前一句的回覆。')), '7. 第二句同文字：不把前一句的回覆當成這一句的，仍落到原本那句紅字');
    await S.close('7');
  }
  // 7b. 已讀過、最新一段有兩則同文字的新句：認不出
  {
    const S = await scene({ old: 2 });
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', '回覆一。', AI); S.add('user', app.text); return 'abort'; };
    await S.type('同字'); await S.run(96000);
    const u = await S.under('同字');
    ok(u && u.includes(OLD) && !(await S.count('回覆一。')), '7b. 兩則同文字的新句：認不出，原本那句紅字（' + u + '）');
    await S.close('7b');
  }

  // 7c. 送出前畫面上已有同一句（快照裡）：不算這一句
  {
    const S = await scene({ pre: (S) => { S.add('user', '再一次', { at: new Date(S.t - 30000).toISOString() }); S.add('assistant', '上一次的回覆。', AI); } });
    await S.type('再一次'); await S.run(96000);
    const u = await S.under('再一次');
    ok(u && u.includes(T_NONE) && (await S.count('再一次')) === 2, '7c. 快照裡的同一句不算：紀錄裡沒有這一句（' + u + '）');
    await S.close('7c');
  }
  // 7d. 編號比快照新、但時間早於送出前 2 分鐘：不算這一句
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text, { at: new Date(S.t - 180000).toISOString() }); S.add('assistant', '很早那句的回覆。', AI); return 'abort'; };
    await S.type('很早那句'); await S.run(96000);
    const u = await S.under('很早那句');
    ok(u && u.includes(OLD) && u.includes('[RETRY]') && u.includes('[RELOAD]') && !u.includes(T_NONE) && !(await S.count('很早那句的回覆。')), '7d. 編號較新、時間早於送出前 2 分鐘的同字句（手機時鐘可能不準）：認不出，原本那句紅字（' + u + '）');
    await S.close('7d');
  }
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text, { at: new Date(S.t - 150000).toISOString() }); return 'abort'; };
    await S.type('時鐘快的那句'); await S.run(100000);
    const u = await S.under('時鐘快的那句');
    ok(u && u.includes(OLD) && !u.includes(T_NONE), '7d. 時間對不上、還沒回覆：不說「可以再送一次」，原本那句紅字（' + u + '）');
    await S.close('7d2');
  }
  // 7e. 最新一段整段都比送出前新、還有更早的：不確定涵蓋到送出時間，認不出
  {
    const S = await scene({ old: 2 });
    S.onSend = () => { for (let i = 0; i < 31; i++) S.add(i % 2 ? 'assistant' : 'user', '別的事' + i, i % 2 ? AI : {}); return 'abort'; };
    await S.type('戌句'); await S.run(96000);
    const u = await S.under('戌句');
    ok(u && u.includes(OLD), '7e. 最新一段沒涵蓋到送出時間：原本那句紅字（' + u + '）');
    await S.close('7e');
  }
  // 7f. 送出前讀過舊訊息，最新一段卻看不到任何一則（整段空的、或只剩比送出前新的）且說沒有更早的：資料矛盾，認不出
  for (const kind of ['空的一段', '只剩較新的']) {
    const S = await scene({ old: 4 });
    S.onSend = () => { S.rows = []; if (kind !== '空的一段') { S.add('user', '別人的事'); S.add('assistant', '別人的回覆。', AI); } return 'abort'; };
    await S.type('亥句'); await S.run(96000);
    const u = await S.under('亥句');
    ok(u && u.includes(OLD) && u.includes('[RETRY]') && u.includes('[RELOAD]') && !u.includes(T_NONE), '7f. 最新一段' + kind + '、沒有更早的：不說「可以再送一次」，原本那句紅字（' + u + '）');
    await S.close('7f-' + kind);
  }

  // 8. 確認中送不同的一句
  {
    const S = await scene();
    S.onSend = () => 'abort';
    await S.type('第一句'); await S.run(1000);
    S.onSend = (app) => { S.add('user', app.text); const r = S.add('assistant', '第二句的回覆。', AI); return { ok: true, messageId: r.id, reply: r.text, tier: 'standard' }; };
    const l0 = S.loads();
    await S.type('第二句'); await S.run(1000);
    let u = await S.under('第一句');
    ok(u && u.includes(T_GONE) && !u.includes('[RETRY]') && u.includes('[RELOAD]') && (await S.count('第二句的回覆。')) === 1, '8. 舊那一則變固定的保守紅字、沒有「再送一次」，新的一句照常送出（' + u + '）');
    S.add('user', '第一句'); S.add('assistant', '第一句的回覆。', AI);
    await S.run(100000);
    u = await S.under('第一句');
    ok(S.loads() === l0 && u && u.includes(T_GONE) && !(await S.count('第一句的回覆。')), '8. 之後計時器不再為它讀取，文字不變');
    await S.close('8');
  }

  // 9. 確認中送同一句
  {
    const S = await scene();
    S.onSend = () => 'abort';
    await S.type('同一件事'); await S.run(1000);
    await S.type('同一件事'); S.pressed--; await S.run(300);
    const v = await S.view();
    ok(S.sends().length === 1 && v.msg === T_SAME && v.input === '同一件事' && v.chk, '9. 擋下不送、提示原因、輸入框的字保留、原本那句仍在確認');
    await S.close('9');
  }

  // 10. 確認中手動重讀
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); return 'abort'; };
    await S.type('庚那件'); await S.run(1000);
    S.add('assistant', '庚的回覆。', AI);
    await S.reload(); await S.run(800);
    const v = await S.view(), l0 = S.loads();
    ok(!v.chk && !v.err && (await S.count('庚那件')) === 1 && (await S.count('庚的回覆。')) === 1, '10. 手動重讀認到：收尾，那句與回覆各一次');
    await S.run(100000);
    ok(S.loads() === l0, '10. 收尾後計時器不再讀');
    await S.close('10');
  }
  {
    const S = await scene({ old: 2 });
    S.onSend = () => 'abort';
    await S.type('辛那件'); await S.run(1000);
    await S.reload(); await S.run(800);
    const v = await S.view();
    ok(v.chk && (await S.count('辛那件')) === 1 && (await S.count('舊訊息0')) === 1, '10. 手動重讀沒認到：清單換成後台那份，本機那一則放回末端，仍在確認');
    await S.run(1500);
    ok((await S.view()).chk && (await S.count('辛那件')) === 1, '10. 之後的確認讀取照排、不重複');
    await S.close('10b');
  }

  // 11. 確認中往上翻舊訊息、跳去看舊提問
  {
    const S = await scene({ old: 40 });
    S.onSend = () => 'abort';
    await S.type('壬那件'); await S.run(1000);
    const mid = S.rows[3].id;
    await S.page.evaluate((x) => { const b = document.createElement('button'); b.setAttribute('data-askgo', 'zz'); b.setAttribute('data-mid', x); document.getElementById('ocAsks').appendChild(b); b.click(); b.remove(); }, mid);
    await S.run(800);
    let v = await S.view();
    ok(v.chk && !v.err && (await S.count('壬那件')) === 1 && (await S.count('舊訊息3')) === 1 && (await S.count('舊訊息39')) === 0, '11. 跳去看舊提問：換成那一段，本機那一則還在、仍在確認');
    await S.page.evaluate(() => yzOc.close()); await S.run(300); await S.page.evaluate(() => yzOc.open()); await S.run(1500);
    ok((await S.view()).chk && (await S.count('壬那件')) === 1, '11. 重新打開 AI 討論（讀最新一段沒認到）：本機那一則放回、仍在確認');
    await S.page.evaluate(() => document.getElementById('ocMore').click()); await S.run(800);
    v = await S.view();
    ok(v.chk && !v.err && (await S.count('壬那件')) === 1 && (await S.count('舊訊息9')) === 1, '11. 往上翻舊訊息：不下結論、本機那一則還在');
    await S.close('11');
  }

  // 11b. 跳去看舊提問之後送出：畫面不是最新一段，快照當冷啟動，不會把兩分鐘內較早的同一句當成這一句
  for (const more of [false, true]) {
    const S = await scene({ old: 60, pre: (S) => { S.add('user', '可以', { askAnswer: 'qA', at: new Date(S.t - 30000).toISOString() }); S.add('assistant', '收到，照這個重擬甲的回覆。', { actions: ['redraft:AP-5'] }); } });
    await S.page.evaluate((x) => { const b = document.createElement('button'); b.setAttribute('data-askgo', 'zz'); b.setAttribute('data-mid', x); document.getElementById('ocAsks').appendChild(b); b.click(); b.remove(); }, S.rows[15].id);
    await S.run(800);
    if (more) { await S.page.evaluate(() => document.getElementById('ocMore').click()); await S.run(800); }
    ok((await S.count('舊訊息15')) === 1 && !(await S.count('收到，照這個重擬甲的回覆。')), '11b. 跳去看舊提問' + (more ? '再往上翻' : '') + '：畫面換成舊的那一段');
    await S.type('可以'); await S.run(96000);
    const u = await S.under('可以');
    ok(u && u.includes(OLD) && u.includes('[RETRY]') && u.includes('[RELOAD]'), '11b. ' + (more ? '跳去再往上翻' : '跳去') + '後送出、後台沒收到：本機那一句還在，原本那句紅字與兩顆連結（' + u + '）');
    await S.close('11b' + (more ? '-more' : ''));
  }

  // 12. 確認的讀取在路上時送了新的一句
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', '子的回覆。', AI); return 'abort'; };
    await S.type('子句'); await S.run(1000);
    let open; S.loadHold = new Promise((r) => { open = r; });
    await S.run(2500);
    S.onSend = (app) => ({ ok: true, messageId: '900', reply: '丑的回覆。', tier: 'standard' });
    await S.type('丑句'); await S.run(500);
    open(); await S.run(1000);
    const u = await S.under('子句');
    ok(u && u.includes(T_GONE) && !(await S.count('子的回覆。')) && (await S.count('丑的回覆。')) === 1, '12. 晚到的確認結果被丟掉：畫面沒換，新的一句與回覆還在');
    await S.close('12');
  }
  // 12b. 確認的讀取在路上時登出
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); S.add('assistant', '寅的回覆。', AI); return 'abort'; };
    await S.type('寅句'); await S.run(1000);
    let open; S.loadHold = new Promise((r) => { open = r; });
    await S.run(2500);
    const before = await S.page.evaluate(() => document.getElementById('ocList').innerHTML);
    await S.logout(); await S.run(300);
    open(); await S.run(1000);
    const after = await S.page.evaluate(() => document.getElementById('ocList').innerHTML);
    ok(after === before && !(await S.count('寅的回覆。')), '12b. 登出後晚到的確認結果被丟掉，不換畫面');
    await S.close('12b');
  }

  // 13. 確認中登出再登入
  {
    const S = await scene();
    S.onSend = () => 'abort';
    await S.type('卯句'); await S.run(1000);
    await S.logout(); await S.run(300);
    const l0 = S.loads(); await S.run(100000);
    ok(S.loads() === l0, '13. 登出後計時器到點不讀取');
    await S.login(); await S.run(1500);
    await S.page.evaluate(() => yzOc.open()); await S.run(1500);
    const v = await S.view();
    ok(!v.chk && (await S.count('卯句')) === 0, '13. 再登入：畫面沒有前一位的那一句');
    const l1 = S.loads(); await S.run(100000);
    ok(S.loads() === l1 && (await S.count('卯句')) === 0, '13. 之後計時器也不讀、不把它放回來');
    await S.close('13');
  }
  {
    const S = await scene();
    await S.page.evaluate(HOLD_SEND);
    await S.type('辰句'); await S.run(1000);
    await S.logout(); await S.run(300);
    await S.page.evaluate(() => window.__rel({ ok: true, messageId: '950', reply: '辰的回覆。', tier: 'standard' })); await S.run(800);
    ok(!(await S.count('辰的回覆。')), '13. 登出當下還在路上的送出：晚到的回應不進畫面');
    await S.login(); await S.run(1500);
    await S.page.evaluate(() => yzOc.open()); await S.run(1500);
    const v = await S.view();
    ok(!(await S.count('辰的回覆。')) && !(await S.count('辰句')) && !v.sendOff && !v.chk, '13. 再登入：沒有前一位的句子與回覆，送出鍵可按');
    await S.close('13b');
  }

  // 13c. 送出成功、有動作在跑（排了補讀），登出：補讀全部取消
  {
    const S = await scene();
    S.onSend = () => ({ ok: true, messageId: '960', reply: '處理中。', tier: 'standard', pendingActions: ['decide:AP-9'], pendingActionItems: [{ kind: 'decide', apId: 'AP-9', pending: true }] });
    await S.type('照發 AP-9'); await S.run(1000);
    await S.logout(); await S.run(300);
    const l0 = S.loads(); await S.run(40000);
    ok(S.loads() === l0, '13c. 登出後排好的補讀不再讀（' + (S.loads() - l0) + ' 次）');
    await S.close('13c');
  }

  // 14. 登入失效：跟改版前一樣
  {
    const S = await scene();
    S.onSend = () => 'auth';
    const l0 = S.loads();
    await S.type('登入失效那句'); await S.run(100000);
    const v = await S.view();
    ok(S.loads() === l0 && !v.chk && v.input === '登入失效那句' && /登入已失效/.test(v.msg), '14. 登入失效：不走自動確認、字放回輸入框、提示登入已失效（輸入框「' + v.input + '」、提示「' + v.msg + '」）');
    await S.close('14');
  }

  // 15. 85 秒保險也走自動確認；75 秒逾時不會重複啟動
  {
    const S = await scene();
    await S.page.evaluate(() => { const of = window.fetch; window.fetch = function (u, o) { try { if (JSON.parse(o.body).app.op === 'ownerChatSend') { window.__held = (window.__held || 0) + 1; return new Promise(function () {}); } } catch (e) {} return of.apply(this, arguments); }; });
    await S.type('巳句'); await S.run(80000);
    ok((await S.view()).sendOff && !(await S.view()).chk, '15. 請求完全沒回應：80 秒時還在等回覆');
    await S.run(6000);
    const v = await S.view();
    ok(v.chk && !v.err && !v.think && !v.sendOff, '15. 85 秒保險：走自動確認（灰字），送出鍵可按');
    const l0 = S.loads(); await S.run(60000);
    const u = await S.under('巳句');
    ok(S.loads() - l0 === 4 && u && u.includes(T_NONE), '15. 保險那條路讀 4 次後下結論（讀 ' + (S.loads() - l0) + ' 次）');
    await S.close('15');
  }
  {
    const S = await scene();
    S.onSend = () => 'hang';
    await S.type('午句'); await S.run(76000);
    const v = await S.view();
    ok(v.chk && !v.sendOff, '15. 75 秒逾時：走自動確認');
    const l0 = S.loads(); await S.run(120000);
    const u = await S.under('午句');
    ok(S.loads() - l0 === 4 && u && u.includes(T_NONE), '15. 之後 85 秒保險不再啟動第二次：總共只讀 4 次（' + (S.loads() - l0) + ' 次）');
    await S.close('15b');
  }

  // 17. 確認的讀取卡住不回：照時間收尾，不會一直停在確認中
  {
    const S = await scene();
    S.onSend = () => 'abort';
    await S.page.evaluate(() => { const of = window.fetch; window.__lh = 0; window.fetch = function (u, o) { try { if (window.__stuck && JSON.parse(o.body).app.op === 'ownerChatLoad') { window.__lh++; return new Promise(function () {}); } } catch (e) {} return of.apply(this, arguments); }; window.__stuck = true; });
    await S.type('讀取卡住那句'); await S.run(100000);
    ok((await S.view()).chk, '17. 讀取都卡住：送出後 100 秒還在等最後一次');
    await S.run(7000);
    const u = await S.under('讀取卡住那句'), v = await S.view(), lh = await S.page.evaluate(() => window.__lh);
    ok(!v.chk && lh === 4 && u && u.includes(OLD) && u.includes('[RETRY]') && u.includes('[RELOAD]'), '17. 送出後約 105 秒收尾：原本那句紅字與兩顆連結，讀取出發 4 次（' + lh + ' 次，' + u + '）');
    await S.type('讀取卡住那句'); await S.run(300);
    ok(S.sends().length === 2, '17. 收尾後同一句不再被擋');
    await S.close('17');
  }
  // 17b. 早出發的讀取比晚出發的晚回來：不拿舊結果蓋掉新結果
  {
    const S = await scene();
    S.onSend = () => 'abort';
    await S.type('晚回那句'); await S.run(5000);
    let open; S.loadHold = new Promise((r) => { open = r; });
    await S.run(10000);
    S.add('user', '晚回那句'); await S.run(12000);
    open(); await S.run(1000);
    S.loadDown = true; await S.run(70000);
    const u = await S.under('晚回那句');
    ok(u && u.includes(T_WAIT), '17b. 第 10 秒那次（沒有這一句）比第 25 秒那次（有收到）晚回來：仍照較新的結果，最後一次讀失敗後是「有收到還沒回」（' + u + '）');
    await S.close('17b');
  }

  // 切回 App 時多讀一次
  {
    const S = await scene();
    S.onSend = (app) => { S.add('user', app.text); return 'abort'; };
    await S.type('未句'); await S.run(4000);
    for (let i = 0; i < 4; i++) { await S.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await S.run(300); }
    ok((await S.view()).chk, '16. 切回 App 多讀的那幾次沒認到：不算次數，仍在確認');
    S.add('assistant', '未的回覆。', AI);
    await S.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await S.run(500);
    const v = await S.view();
    ok(!v.chk && (await S.count('未的回覆。')) === 1, '16. 切回 App：馬上多讀一次，認到就收尾');
    await S.close('16');
  }

  await browser.close();
  console.log(fail ? '\n' + fail + ' 項沒過（共 ' + n + ' 項）' : '\n全部通過（' + n + ' 項）');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
