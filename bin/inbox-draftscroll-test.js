// 收件匣手機觸控捲動（2026-12-23）：手指放在客服稿、給意見、補充說明這些文字框上也要能上下滑整個對話；點稿仍可改字、滑動後字還在；下拉重新整理照樣擋住
// 用法：node bin/inbox-draftscroll-test.js [inbox/index.html]
// 需要 playwright-core 與本機 Chrome；路徑可用 PW_CORE、CHROME_PATH 指定。觸控用 CDP Input.synthesizeScrollGesture（touch）模擬，不等於真手機
const fs = require('fs'), path = require('path');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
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
const msgs = Array.from({ length: 30 }, (_, i) => ({ id: String(100 + i), ts: ts(300 - i), direction: i % 2 ? 'out' : 'in', kind: 'text', text: '訊息 ' + i + '：內容內容內容', img: '', mediaId: '', senderKind: '', side: i % 2 ? 'out' : 'in', senderName: '' }));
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

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  await ctx.addInitScript(SB);
  await ctx.route('**/*', async (route) => {
    const u = route.request().url();
    if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (route.request().method() === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock(JSON.parse(route.request().postData() || '{}'))) });
    return route.abort();
  });
  const open = async (text) => {
    DRAFT = text;
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.goto(PAGE); await page.waitForTimeout(1200);
    await page.evaluate((c) => { window.__noReload = 1; openThread(c); }, A); await page.waitForTimeout(2500);
    return { page, cdp, errs };
  };
  // 把 sel 那個框放進對話可視範圍（往 dir 方向留至少 room px 可捲），手指放在框上滑 dy（負＝手指往上、內容往下捲）
  const swipe = async (P, sel, dy, room) => {
    const pt = await P.page.evaluate(([s, d, rm]) => {
      const sc = document.getElementById('tcScroll'), el = s === 'chat' ? null : document.querySelector(s), max = sc.scrollHeight - sc.clientHeight;
      const sr = sc.getBoundingClientRect();
      if (el) {
        const er = el.getBoundingClientRect(), top = er.top - sr.top + sc.scrollTop, mid = top + Math.min(er.height, sc.clientHeight - 140) / 2;
        let want = mid - sc.clientHeight / 2; want = d < 0 ? Math.min(want, max - rm) : Math.max(want, rm); sc.scrollTop = Math.max(0, Math.min(max, want));
      } else sc.scrollTop = d < 0 ? Math.min(800, max - rm) : Math.max(800, rm);
      const r = el ? el.getBoundingClientRect() : sr, y0 = Math.max(r.top, sr.top + 70), y1 = Math.min(r.bottom, sr.bottom - 10);
      const x = el ? r.left + r.width / 2 : sr.left + 30, y = (y0 + y1) / 2, hit = document.elementFromPoint(x, y);
      return { x: Math.round(x), y: Math.round(y), hitOk: el ? hit === el : !!(hit && hit.closest('#chat')), st: sc.scrollTop, max };
    }, [sel, dy, room || 200]);
    await P.page.waitForTimeout(150);
    await P.cdp.send('Input.synthesizeScrollGesture', { x: pt.x, y: pt.y, yDistance: dy, gestureSourceType: 'touch', speed: 800 });
    await P.page.waitForTimeout(500);
    const after = await P.page.evaluate(() => ({ st: document.getElementById('tcScroll').scrollTop, win: scrollY, alive: window.__noReload === 1 }));
    return Object.assign(pt, { after: after.st, moved: after.st - pt.st, win: after.win, alive: after.alive });
  };
  const moves = (r, dy) => r.hitOk && r.alive && (dy < 0 ? r.moved >= Math.abs(dy) * 0.5 : r.moved <= -Math.abs(dy) * 0.5);

  // 一、長稿、短稿：手指放在稿上往上、往下都滑得動；手指放在訊息上當對照
  for (const [kind, text] of [['長稿', LONG], ['短稿', SHORT]]) {
    const P = await open(text);
    const h = await P.page.evaluate(() => { const d = document.getElementById('draft'); return { h: d.getBoundingClientRect().height, ob: getComputedStyle(d).overscrollBehaviorY }; });
    ok(kind === '長稿' ? h.h > 600 : h.h < 120, kind + '：稿框高 ' + Math.round(h.h) + 'px（overscroll-behavior ' + h.ob + '）');
    for (const dy of [-200, 200]) {
      const r = await swipe(P, '#draft', dy);
      ok(moves(r, dy), kind + '：手指放在稿上' + (dy < 0 ? '往上' : '往下') + '滑，對話捲動 ' + Math.round(r.moved) + 'px（起點 ' + Math.round(r.st) + '，手指落在稿上 ' + r.hitOk + '）');
      const c = await swipe(P, 'chat', dy);
      ok(moves(c, dy), kind + '：對照，手指放在訊息上' + (dy < 0 ? '往上' : '往下') + '滑，對話捲動 ' + Math.round(c.moved) + 'px');
    }
    ok(!P.errs.length, kind + '：沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    await P.page.close();
  }

  // 二、同一頁其他在對話捲動區裡的文字框：給意見、補充說明（內容沒滿、不會自己捲）
  {
    const P = await open(SHORT);
    await P.page.evaluate(() => { document.getElementById('btnFb').click(); document.getElementById('btnSelf').click(); document.activeElement && document.activeElement.blur(); }); await P.page.waitForTimeout(400);
    for (const id of ['#fbText', '#selfText']) {
      const vis = await P.page.evaluate((s) => { const e = document.querySelector(s); return !!(e && e.offsetParent) && document.getElementById('tcScroll').contains(e); }, id);
      ok(vis, id + ' 打開後在對話捲動區裡');
      for (const dy of [-150, 150]) { const r = await swipe(P, id, dy, 150); ok(moves(r, dy), id + '：手指放在框上' + (dy < 0 ? '往上' : '往下') + '滑，對話捲動 ' + Math.round(r.moved) + 'px'); }
    }
    // 給意見框打很多行（框內自己會捲）：框內捲到底再往上滑，接著捲對話（瀏覽器預設的捲動鏈），不卡住
    await P.page.evaluate(() => { const f = document.getElementById('fbText'); f.value = Array.from({ length: 20 }, (_, i) => '第 ' + (i + 1) + ' 行意見').join('\n'); f.scrollTop = f.scrollHeight; });
    const fr = await swipe(P, '#fbText', -150, 150);
    const fIn = await P.page.evaluate(() => { const f = document.getElementById('fbText'); return f.scrollHeight - f.clientHeight - f.scrollTop; });
    ok(fIn < 2 && fr.moved > 30, '給意見框已捲到底再往上滑：框留在底、改捲對話 ' + Math.round(fr.moved) + 'px');
    await P.page.close();
  }

  // 三、所有文字框：只有有高度上限、會自己捲的框才 contain，其他一律 auto（不擋捲動鏈）；整頁仍是 contain（擋下拉重新整理）
  {
    const P = await open(SHORT);
    const st = await P.page.evaluate(() => {
      const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(box);
      ['fwdText', 'memNote', 'briefText', 'deAnswer', 'deDetail', 'hbAddText', 'calNotes', 'tdDetail'].forEach((id) => { if (!document.getElementById(id)) { const t = document.createElement('textarea'); t.id = id; box.appendChild(t); } });
      const oe = document.createElement('div'); oe.className = 'oc-edit'; oe.innerHTML = '<textarea class="oc-pe-text"></textarea>'; box.appendChild(oe);
      return { root: [getComputedStyle(document.documentElement).overscrollBehaviorY, getComputedStyle(document.body).overscrollBehaviorY], sc: getComputedStyle(document.getElementById('tcScroll')).overscrollBehaviorY,
        tas: [].map.call(document.querySelectorAll('textarea'), (t) => ({ id: t.id || t.className, ob: getComputedStyle(t).overscrollBehaviorY, mh: getComputedStyle(t).maxHeight })) };
    });
    ok(st.root.join() === 'contain,contain' && st.sc === 'contain', '整頁 html、body 與對話捲動區仍是 contain（擋下拉重新整理、對話捲到頭不帶動整頁）');
    const bad = st.tas.filter((t) => (t.ob === 'contain') !== (t.mh !== 'none'));
    ok(!bad.length && st.tas.length >= 10, st.tas.length + ' 個文字框：有高度上限的才 contain（' + st.tas.filter((t) => t.ob === 'contain').map((t) => t.id).join('、') + '）' + (bad.length ? '；不對：' + bad.map((t) => t.id + '=' + t.ob + '/' + t.mh).join('、') : ''));
    // 對話捲到最頂、稿框在頂端時再往下拉：對話不動、整頁不捲、頁面沒有重新載入
    const top = await P.page.evaluate(() => { const d = document.getElementById('draft'), sc = document.getElementById('tcScroll'); sc.scrollTop = Math.max(0, d.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 300); return sc.scrollTop; });
    const d0 = await P.page.evaluate(() => { const r = document.getElementById('draft').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
    await P.cdp.send('Input.synthesizeScrollGesture', { x: d0.x, y: d0.y, yDistance: top + 400, gestureSourceType: 'touch', speed: 1200 }); await P.page.waitForTimeout(600);
    const pull = await P.page.evaluate(() => ({ st: document.getElementById('tcScroll').scrollTop, win: scrollY, alive: window.__noReload === 1 }));
    ok(pull.st === 0 && pull.win === 0 && pull.alive, '從稿框往下拉超過對話頂端：對話停在最頂、整頁不捲、頁面沒重新載入');
    // 手動輸入框（有高度上限、會自己捲）：框內捲動正常，捲到底後不帶動對話
    await P.page.evaluate(() => { const m = document.getElementById('manualText'); m.value = Array.from({ length: 15 }, (_, i) => '第 ' + (i + 1) + ' 行').join('\n'); autoGrow(m); m.scrollTop = 0; document.getElementById('tcScroll').scrollTop = 600; });
    const mp = await P.page.evaluate(() => { const r = document.getElementById('manualText').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), cap: document.getElementById('manualText').scrollHeight - document.getElementById('manualText').clientHeight }; });
    await P.cdp.send('Input.synthesizeScrollGesture', { x: mp.x, y: mp.y, yDistance: -60, gestureSourceType: 'touch', speed: 800 }); await P.page.waitForTimeout(400);
    const m1 = await P.page.evaluate(() => document.getElementById('manualText').scrollTop);
    await P.cdp.send('Input.synthesizeScrollGesture', { x: mp.x, y: mp.y, yDistance: -600, gestureSourceType: 'touch', speed: 1200 }); await P.page.waitForTimeout(500);
    const m2 = await P.page.evaluate(() => ({ in: document.getElementById('manualText').scrollTop, sc: document.getElementById('tcScroll').scrollTop, win: scrollY }));
    ok(mp.cap > 100 && m1 > 20, '手動輸入框打很多行：框內自己會捲（' + Math.round(m1) + 'px）');
    ok(Math.abs(m2.in - mp.cap) < 2 && m2.sc === 600 && m2.win === 0, '手動輸入框捲到底再滑：停在框底、對話不動（' + m2.sc + '）、整頁不捲');
    await P.page.close();
  }

  // 四、點一下稿框可以改字、autoGrow 正常、改過的字滑動後還在
  {
    const P = await open(SHORT);
    const r0 = await swipe(P, '#draft', 200, 200);
    await P.page.tap('#draft'); await P.page.waitForTimeout(300);
    const f = await P.page.evaluate(() => ({ focus: document.activeElement && document.activeElement.id, h: document.getElementById('draft').getBoundingClientRect().height }));
    ok(r0.hitOk && f.focus === 'draft', '點一下稿框：游標進到稿裡可以打字');
    await P.page.evaluate(() => { const d = document.getElementById('draft'); d.setSelectionRange(d.value.length, d.value.length); }); await P.page.keyboard.type('自己補一句');
    for (let i = 0; i < 4; i++) { await P.page.keyboard.press('Enter'); await P.page.keyboard.type('新的一行 ' + (i + 1)); }
    await P.page.waitForTimeout(300);
    const g = await P.page.evaluate(() => { const d = document.getElementById('draft'); return { v: d.value, h: d.getBoundingClientRect().height, sh: d.scrollHeight, ch: d.clientHeight }; });
    ok(g.v.indexOf(SHORT) === 0 && /自己補一句/.test(g.v) && /新的一行 4$/.test(g.v), '打的字進到稿裡');
    ok(g.h > f.h + 60 && g.sh <= g.ch + 1, 'autoGrow：多打四行，框跟著長高（' + Math.round(f.h) + '→' + Math.round(g.h) + 'px），框內沒有藏起來要捲的字');
    await P.page.evaluate(() => document.activeElement.blur()); await P.page.waitForTimeout(200);
    const s1 = await swipe(P, '#draft', -150, 150), s2 = await swipe(P, '#draft', 150, 150);
    const v2 = await P.page.evaluate(() => document.getElementById('draft').value);
    ok(moves(s1, -150) && moves(s2, 150) && v2 === g.v, '改過字後手指放在稿上滑：對話照樣捲（' + Math.round(s1.moved) + '／' + Math.round(s2.moved) + 'px），改的字還在');
    ok(!P.errs.length, '沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    await P.page.close();
  }
  await browser.close();
  console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('✗ 測試中斷：' + (e && e.stack || e)); process.exit(1); });
