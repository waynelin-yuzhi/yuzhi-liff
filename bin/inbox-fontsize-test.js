// 收件匣設定頁「文字大小」小／中／大（2026-12-23）：只改對話頁訊息文字與客服稿的字；中＝原本大小、畫面不變；選了記在本機、出畫面前就套用
// 用法：node bin/inbox-fontsize-test.js [inbox/index.html]
// 需要 playwright-core 與本機 Chrome；路徑可用 PW_CORE、CHROME_PATH 指定。BASE_REF 指定修改前的版本（預設下面那筆），拿來比「中」跟原本一模一樣；讀不到就只比寫死的原字級
const fs = require('fs'), path = require('path'), cp = require('child_process');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const BASE_REF = process.env.BASE_REF || '64db8c56b1b12d295d4e85697ebd5b4c3b682835';
let baseHtml = null; try { baseHtml = cp.execFileSync('git', ['show', BASE_REF + ':inbox/index.html'], { cwd: path.join(__dirname, '..'), maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'); } catch (e) {}
let fail = 0; const ok = (c, msg) => { if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };
let chromium; try { chromium = require(process.env.PW_CORE || 'playwright-core').chromium; } catch (e) { chromium = require(path.join(require('os').homedir(), 'yuzhi-inbox-app/node_modules/playwright-core')).chromium; }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE = 'https://example.test/inbox/index.html';
const A = 'U' + '1'.padStart(32, '0');
const ts = (m) => new Date(Date.now() - m * 60000 + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const LONG = Array.from({ length: 40 }, (_, i) => '第 ' + (i + 1) + ' 行：稿的內容，說明到場安排與細節。').join('\n');
const SHORT = '您好，下週二下午可以安排。';
let DRAFT = LONG;
const contacts = [{ contactId: A, name: '甲客戶', type: 'user', clientId: 'C-1', role: '客戶', isEmp: false, lastTs: ts(12), lastDirection: 'in', lastText: '請問', awaitingReply: true, manual: false, tags: [] }];
const msgs = Array.from({ length: 30 }, (_, i) => ({ id: String(100 + i), ts: ts(300 - i), direction: i % 2 ? 'out' : 'in', kind: i === 3 ? 'card' : 'text', text: (i === 3 ? '[卡片] ' : '') + '訊息 ' + i + '：內容內容內容', img: '', mediaId: '', senderKind: '', side: i % 2 ? 'out' : 'in', senderName: '' }));
const thread = () => ({ ok: true, contactId: A, name: '甲客戶', type: 'user', clientId: 'C-1', kind: 'contact', role: '客戶', roleNote: '', tags: [], manual: false, flags: { awaiting: true }, dossier: { client: null, facts: [], quotes: [], receivables: [], contracts: [], businessAt: '', stale: false }, lastMsgTs: 'x', queue: [], lastJob: null, followup: null, msgTotal: msgs.length, messages: msgs, members: [], memory: null });
const pend = () => ({ id: 'AP-1', contactId: A, name: '甲客戶', type: 'user', ts: ts(10), from: '客服', title: '回覆', text: DRAFT, context: '', brief: '', confidence: 0.9, mods: [], attach: 0, publishAt: '', images: [], quickReplies: [], ownerQuestions: [], alertLines: [], payNotice: null, policy: { level: 'yellow', label: '一般' }, exec: null });
function mock(b) {
  const ib = b.inbox, app = b.app;
  if (ib && ib.op === 'contacts') return { ok: true, contacts };
  if (ib && ib.op === 'thread') return thread();
  if (ib && ib.op === 'changes') return { ok: true, listTs: 'L', threadTs: 'x', threadCount: 1, queueSig: '' };
  if (app && app.op === 'overview') return { ok: true, generatedAt: Date.now(), pending: [pend()], scheduled: [], other: [], clients: {} };
  if (app && app.op === 'extras') return { ok: true, pending: pend(), scheduled: [] };
  return { ok: false, error: 'op_invalid' };
}
const SB = `window.supabase = { createClient: function () { var ses = { access_token: 't', user: { id: 'u', email: 'owner@example.com' } }; return { auth: { getSession: function () { return Promise.resolve({ data: { session: ses } }); }, signOut: function () { return Promise.resolve({}); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; } } }; } };`;
// 第一個 body 元素出現時記下 html 上的 data-fs：證明出畫面前就套好了
const FIRST = `new MutationObserver(function (l, o) { if (document.body) { window.__fsAtBody = document.documentElement.getAttribute('data-fs'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });`;
const NO_LS = `Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { throw new Error('denied'); } });`;

// 不跟著變的字：按鈕、標籤、時間、稿的標題列、設定頁
const FIXED = ['.draft .actions .btn', '.msg .who', '.msg .ts', '.msg .pill', '.dm-h', '.dm-split', '#stTheme button', '#stFs button', '.st-info', 'button.tc-round'];

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const mkCtx = async (body, extra) => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
    await ctx.addInitScript(SB); await ctx.addInitScript(FIRST); if (extra) await ctx.addInitScript(extra);
    await ctx.route('**/*', async (route) => {
      const u = route.request().url();
      if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
      if (route.request().method() === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock(JSON.parse(route.request().postData() || '{}'))) });
      return route.abort();
    });
    return ctx;
  };
  const open = async (ctx, text) => {
    DRAFT = text;
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.goto(PAGE); await page.waitForTimeout(1200);
    await page.evaluate((c) => { window.__noReload = 1; openThread(c); }, A); await page.waitForTimeout(2500);
    return { page, cdp, errs };
  };
  const swipe = async (P, sel, dy, room) => {
    const pt = await P.page.evaluate(([s, d, rm]) => {
      const sc = document.getElementById('tcScroll'), el = document.querySelector(s), max = sc.scrollHeight - sc.clientHeight, sr = sc.getBoundingClientRect();
      const er = el.getBoundingClientRect(), top = er.top - sr.top + sc.scrollTop, mid = top + Math.min(er.height, sc.clientHeight - 140) / 2;
      let want = mid - sc.clientHeight / 2; want = d < 0 ? Math.min(want, max - rm) : Math.max(want, rm); sc.scrollTop = Math.max(0, Math.min(max, want));
      const r = el.getBoundingClientRect(), y0 = Math.max(r.top, sr.top + 70), y1 = Math.min(r.bottom, sr.bottom - 10);
      const x = r.left + r.width / 2, y = (y0 + y1) / 2;
      return { x: Math.round(x), y: Math.round(y), hitOk: document.elementFromPoint(x, y) === el, st: sc.scrollTop };
    }, [sel, dy, room || 200]);
    await P.page.waitForTimeout(150);
    await P.cdp.send('Input.synthesizeScrollGesture', { x: pt.x, y: pt.y, yDistance: dy, gestureSourceType: 'touch', speed: 800 });
    await P.page.waitForTimeout(500);
    const after = await P.page.evaluate(() => ({ st: document.getElementById('tcScroll').scrollTop, alive: window.__noReload === 1 }));
    return Object.assign(pt, { moved: after.st - pt.st, alive: after.alive });
  };
  const moves = (r, dy) => r.hitOk && r.alive && (dy < 0 ? r.moved >= Math.abs(dy) * 0.5 : r.moved <= -Math.abs(dy) * 0.5);
  const measure = (P) => P.page.evaluate((fixed) => {
    const fz = (e) => e ? parseFloat(getComputedStyle(e).fontSize) : null, d = document.getElementById('draft');
    const msg = document.querySelector('#chat .msg.in:not(.event)'), live = document.getElementById('dmLive');
    const fx = {}; fixed.forEach((s) => { fx[s] = fz(document.querySelector(s)); });
    return { fs: document.documentElement.getAttribute('data-fs'), atBody: window.__fsAtBody, msg: fz(msg), msgLh: msg && parseFloat(getComputedStyle(msg).lineHeight), draft: fz(d), live: fz(live), fixed: fx,
      dh: d.getBoundingClientRect().height, hidden: d.scrollHeight - d.clientHeight };
  }, FIXED).then(async (r) => {   // 設定頁打開時標示目前選的（跟配色那排一樣），看完關掉、回到對話
    r.on = await P.page.evaluate(() => { const was = yzSt.isOpen(); if (!was) yzSt.open(); const v = [].map.call(document.querySelectorAll('#stFs .on'), (b) => b.getAttribute('data-fs')).join(); if (!was) yzSt.close(); return v; });
    await P.page.waitForTimeout(300); return r;
  });
  const pick = (P, v) => P.page.evaluate((x) => { document.querySelector('#stFs [data-fs="' + x + '"]').click(); }, v).then(() => P.page.waitForTimeout(300));

  // 一、預設是中，跟修改前一模一樣（對話區每個元素的字級與稿框高度）
  {
    const ctx = await mkCtx(html), P = await open(ctx, LONG), m = await measure(P);
    ok(m.fs === 'm' && m.atBody === 'm' && m.on === 'm', '預設是中：data-fs=' + m.fs + '，body 出現時已是 ' + m.atBody + '，設定頁標示 ' + m.on);
    ok(m.msg === 16 && m.draft === 16 && m.live === 15, '中：訊息 ' + m.msg + 'px、稿 ' + m.draft + 'px、稿預覽 ' + m.live + 'px（原本 16／16／15）');
    const snap = (Q) => Q.page.evaluate(() => ({ fz: [].map.call(document.querySelectorAll('#tcScroll *'), (e) => e.tagName + ':' + getComputedStyle(e).fontSize + '/' + getComputedStyle(e).lineHeight).join('|'), dh: Math.round(document.getElementById('draft').getBoundingClientRect().height), sh: document.getElementById('tcScroll').scrollHeight }));
    if (baseHtml) {
      const bctx = await mkCtx(baseHtml), B = await open(bctx, LONG), b = await snap(B), n = await snap(P);
      ok(b.fz === n.fz && b.dh === n.dh && b.sh === n.sh, '中跟修改前比：對話區 ' + n.fz.split('|').length + ' 個元素字級與行高相同、稿框高 ' + n.dh + '／' + b.dh + 'px、對話總高 ' + n.sh + '／' + b.sh + 'px');
      await bctx.close();
    } else console.log('（讀不到修改前的版本 ' + BASE_REF + '，略過逐元素比對）');
    ok(!P.errs.length, '沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    await ctx.close();
  }

  // 二、切小、切大：訊息與稿的字確實變、按鈕標籤不變、稿框高度重算、三種大小手指放在稿上都能捲對話；重新載入還記得
  {
    const ctx = await mkCtx(html), P = await open(ctx, LONG), m = await measure(P);
    const res = { m };
    for (const v of ['s', 'l', 'm']) {
      await pick(P, v); const r = await measure(P); res[v] = r;
      const name = { s: '小', m: '中', l: '大' }[v];
      ok(r.fs === v && r.on === v, name + '：點了立刻生效、設定頁標示在「' + name + '」');
      const same = Object.keys(m.fixed).filter((k) => r.fixed[k] !== m.fixed[k]);
      ok(!same.length, name + '：按鈕、標籤、時間、設定頁字級不變' + (same.length ? '；變了：' + same.map((k) => k + ' ' + m.fixed[k] + '→' + r.fixed[k]).join('、') : ''));
      ok(r.hidden <= 1, name + '：稿框高 ' + Math.round(r.dh) + 'px、框內沒有藏起來要捲的字（' + r.hidden + '）');
      for (const dy of [-200, 200]) { const s = await swipe(P, '#draft', dy); ok(moves(s, dy), name + '：手指放在稿上' + (dy < 0 ? '往上' : '往下') + '滑，對話捲動 ' + Math.round(s.moved) + 'px'); }
    }
    ok(res.s.msg === 14 && res.s.draft === 14 && res.s.live === 13, '小：訊息 ' + res.s.msg + '、稿 ' + res.s.draft + '、預覽 ' + res.s.live + 'px（約 0.875 倍）');
    ok(res.l.msg === 18.5 && res.l.draft === 18.5 && res.l.live === 17.5, '大：訊息 ' + res.l.msg + '、稿 ' + res.l.draft + '、預覽 ' + res.l.live + 'px（約 1.15 倍）');
    ok(res.s.dh < m.dh - 40 && res.l.dh > m.dh + 40 && Math.abs(res.m.dh - m.dh) < 1, '稿框高跟著字重算：小 ' + Math.round(res.s.dh) + '、中 ' + Math.round(m.dh) + '、大 ' + Math.round(res.l.dh) + '，切回中 ' + Math.round(res.m.dh) + 'px');
    ok(Math.abs(res.s.msgLh / res.s.msg - 1.55) < 0.02 && Math.abs(res.l.msgLh / res.l.msg - 1.55) < 0.02, '行高跟著字級（' + res.s.msgLh + '／' + res.l.msgLh + 'px）');
    await pick(P, 'l'); await P.page.close();
    const Q = await open(ctx, SHORT), q = await measure(Q);
    ok(q.fs === 'l' && q.atBody === 'l' && q.on === 'l' && q.msg === 18.5 && q.draft === 18.5 && q.hidden <= 1, '重新載入仍是大，body 出現時已套上（' + q.atBody + '），不會先閃中');
    await pick(Q, 's'); await Q.page.reload(); await Q.page.waitForTimeout(1200);
    const q2 = await Q.page.evaluate(() => [document.documentElement.getAttribute('data-fs'), window.__fsAtBody].join());
    ok(q2 === 's,s', '改小後再重新載入仍是小（' + q2 + '）');
    ok(!P.errs.length && !Q.errs.length, '沒有頁面錯誤' + ((P.errs[0] || Q.errs[0]) ? '：' + (P.errs[0] || Q.errs[0]) : ''));
    await ctx.close();
  }

  // 三、小字時點進稿框：打字中的稿回到 16px（iPhone 不會自動放大）、框高重算；離開後回小字；滑動不會換字級
  {
    const ctx = await mkCtx(html), P = await open(ctx, SHORT);
    await pick(P, 's');
    const sw = await swipe(P, '#draft', -150, 150);
    const afterSwipe = await P.page.evaluate(() => { const d = document.getElementById('draft'); return { cls: d.classList.contains('fs-tap'), fz: parseFloat(getComputedStyle(d).fontSize) }; });
    ok(moves(sw, -150) && !afterSwipe.cls && afterSwipe.fz === 14, '小：手指放在稿上滑動不換字級（' + afterSwipe.fz + 'px）、對話照捲');
    await P.page.tap('#draft'); await P.page.waitForTimeout(300);
    await P.page.evaluate(() => { const d = document.getElementById('draft'); d.setSelectionRange(d.value.length, d.value.length); });
    for (let i = 0; i < 3; i++) { await P.page.keyboard.press('Enter'); await P.page.keyboard.type('新的一行 ' + (i + 1)); }
    const f = await P.page.evaluate(() => { const d = document.getElementById('draft'); return { focus: document.activeElement === d, fz: parseFloat(getComputedStyle(d).fontSize), hidden: d.scrollHeight - d.clientHeight }; });
    ok(f.focus && f.fz >= 16 && f.hidden <= 1, '小：點進稿框打字時字級 ' + f.fz + 'px（不低於 16）、框內沒有藏字（' + f.hidden + '）');
    await P.page.evaluate(() => document.activeElement.blur()); await P.page.waitForTimeout(200);
    const b = await P.page.evaluate(() => { const d = document.getElementById('draft'); return { fz: parseFloat(getComputedStyle(d).fontSize), hidden: d.scrollHeight - d.clientHeight, gap: d.clientHeight - d.scrollHeight, v: d.value }; });
    ok(b.fz === 14 && b.hidden <= 1 && /新的一行 3$/.test(b.v), '小：離開稿框回到 ' + b.fz + 'px、框高重算沒藏字、打的字還在');
    ok(!P.errs.length, '沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    await ctx.close();
  }

  // 四、讀不到本機儲存（隱私模式丟例外）：當成中、頁面照常、點選項不壞
  {
    const ctx = await mkCtx(html, NO_LS), page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(PAGE); await page.waitForTimeout(1200);
    const r = await page.evaluate(() => { const a = document.documentElement.getAttribute('data-fs'); document.querySelector('#stFs [data-fs="l"]').click(); return [a, document.documentElement.getAttribute('data-fs'), document.querySelector('#stFs .on') && document.querySelector('#stFs .on').getAttribute('data-fs')].join(); });
    const fsErr = errs.filter((e) => /fs|stFs|data-fs/.test(e));
    ok(r === 'm,l,l' && !fsErr.length, '讀不到本機儲存：開頁是中、點大照樣生效（' + r + '）' + (fsErr.length ? '；錯誤：' + fsErr[0] : ''));
    await ctx.close();
  }
  await browser.close();
  console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('✗ 測試中斷：' + (e && e.stack || e)); process.exit(1); });
