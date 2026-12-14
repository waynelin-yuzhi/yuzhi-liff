// 收件匣改版版面測試（2026-12-14）：用假後台把 inbox/index.html 在無頭 Chrome 跑起來，量對話區高度、員工對話用字、首頁分組件數、快捷修改失敗保留原稿、舊按鈕都找得到
// 用法：node bin/inbox-layout-test.js [inbox/index.html]
// 需要 playwright-core 與本機 Chrome；路徑可用 PW_CORE、CHROME_PATH 指定
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
let fail = 0; const ok = (c, msg) => { if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };
[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].forEach((m, i) => { try { new vm.Script(m[1]); ok(true, 'script #' + i + ' 可解析'); } catch (e) { ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
let chromium; try { chromium = require(process.env.PW_CORE || 'playwright-core').chromium; } catch (e) { chromium = require(path.join(require('os').homedir(), 'yuzhi-inbox-app/node_modules/playwright-core')).chromium; }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE = 'https://example.test/inbox/index.html', ENGINE = '/functions/v1/cs-run';
const now = new Date('2026-12-14T10:30:00+08:00');
const ts = (minAgo) => new Date(now.getTime() - minAgo * 60000 + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
const U = (n) => 'U' + String(n).padStart(32, '0');
const A = U(1), B = U(2), C = U(3), EK = U(4), EO = U(5), EB = U(6);
const contacts = [
  { contactId: A, name: '甲客戶', type: 'user', clientId: 'C-1', role: '客戶', isEmp: false, lastTs: ts(12), lastDirection: 'in', lastText: '請問下週可以來嗎', awaitingReply: true, manual: false, tags: [] },
  { contactId: B, name: '乙客戶', type: 'user', clientId: '', role: '', isEmp: false, lastTs: ts(95), lastDirection: 'in', lastText: '想了解方案', awaitingReply: true, manual: false, tags: [] },
  { contactId: C, name: '丙客戶', type: 'user', clientId: 'C-3', role: '客戶', isEmp: false, lastTs: ts(400), lastDirection: 'in', lastText: '我看一下再回', awaitingReply: true, manual: true, tags: [] },
  { contactId: EK, name: '小丁', type: 'user', clientId: '', role: '', isEmp: false, lastTs: ts(75), lastDirection: 'in', lastText: '收到', awaitingReply: true, manual: false, tags: [], emp: { id: 'E5', nick: '小丁', name: '', left: false, label: '小丁' } },
  { contactId: EB, name: '阿戊', type: 'user', clientId: '', role: '員工', isEmp: true, lastTs: ts(30), lastDirection: 'in', lastText: '明天幾點', awaitingReply: false, manual: false, tags: [], emp: { id: 'E6', nick: '阿戊', name: '', left: false, label: '阿戊' } },
];
const draft = '您好，下週二下午可以安排，我們預計 14:00 到 16:00 之間到場。\n---\n照片收到後我們會先看一下狀況，到場時一併處理。';
const pend = { id: 'AP-1', contactId: A, name: '甲客戶', type: 'user', ts: ts(10), from: '客服', title: '回覆', text: draft, context: '需你定（信心 70%）：時間是暫定。', brief: '', confidence: 0.7, mods: [], attach: 0, publishAt: '', images: [], quickReplies: [], ownerQuestions: [], alertLines: [], payNotice: null, policy: { level: 'red', label: '改期' }, exec: { label: '建立行事曆事件', short: '建行事曆' } };
const long5 = '第一行內容比較長一點的客戶訊息，說明目前的狀況與需求，第二行繼續說明細節，第三行補充當天的時間安排，第四行再補充地點與聯絡人，第五行最後收尾謝謝你們幫忙處理，希望可以盡快回覆我們。';
const msgs = (list) => list.map((m, i) => ({ id: String(100 + i), ts: ts(m[0]), direction: m[1], kind: 'text', text: m[2], img: '', mediaId: '', senderKind: '', side: m[1] === 'in' ? 'in' : 'out', senderName: '' }));
const base = (cid, o) => Object.assign({ ok: true, contactId: cid, name: '', type: 'user', clientId: '', kind: 'contact', role: '', roleNote: '', tags: [], manual: false, flags: { awaiting: true }, dossier: { client: null, facts: [], quotes: [], receivables: [], contracts: [], businessAt: '', stale: false }, lastMsgTs: 'x', queue: [], lastJob: null, followup: null, msgTotal: 3, messages: [], members: [], memory: null, empMark: { on: true, manual: false } }, o);
const threads = {
  [A]: base(A, { name: '甲客戶', clientId: 'C-1', role: '客戶', messages: msgs([[3000, 'in', '你好'], [2990, 'out', '您好'], [300, 'in', '謝謝'], [14, 'in', long5], [13, 'in', '請問下週可以來嗎']]) }),
  [B]: base(B, { name: '乙客戶', messages: msgs([[95, 'in', '想了解方案']]) }),
  [EK]: base(EK, { name: '小丁', emp: contacts[3].emp, messages: msgs([[75, 'in', '收到']]) }),
  [EO]: base(EO, { name: '阿己', kind: 'employee', emp: { id: 'E7', nick: '阿己', name: '', left: false, label: '阿己' }, messages: msgs([[30000, 'in', '我想請假']]) }),
  [EB]: base(EB, { name: '阿戊', kind: 'employee', isEmp: true, role: '員工', emp: contacts[4].emp, messages: msgs([[30, 'in', '明天幾點']]) }),
};
const CTRL = { ai: 'fail' };
function mock(b) {
  const ib = b.inbox, app = b.app;
  if (ib) { if (ib.op === 'contacts') return { ok: true, contacts }; if (ib.op === 'thread') return threads[ib.contactId] || { ok: false, error: 'not_found' }; if (ib.op === 'changes') return { ok: true, listTs: 'L', threadTs: 'x', threadCount: 3, queueSig: '' }; }
  if (app) {
    if (app.op === 'overview') return { ok: true, generatedAt: now.getTime(), pending: [pend], scheduled: [], other: [], clients: {} };
    if (app.op === 'extras') return { ok: true, pending: app.contactId === A ? pend : null, scheduled: [] };
    if (app.op === 'staffFwdPending') return { ok: true, items: [], recent: [], today: '2026-12-14' };
    if (app.op === 'ownerChatWho') return { ok: true, isOwner: true, canAdd: true, tiers: ['standard'], defaultTier: 'standard' };
  }
  return { ok: false, error: 'op_invalid' };   // appConfig、csStats 等新接口：模擬後端還沒上線
}
const SB = `window.supabase = { createClient: function () { var ses = { access_token: 't', user: { id: 'u', email: 'owner@example.com' } }; return { auth: { getSession: function () { return Promise.resolve({ data: { session: ses } }); }, signOut: function () { return Promise.resolve({}); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; } } }; } };
window.Capacitor = { isNativePlatform: function () { return true; }, Plugins: { App: { getInfo: function () { return Promise.resolve({ version: '1' }); }, addListener: function () { return Promise.resolve({}); } } } };`;
(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  await ctx.addInitScript(SB);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('dialog', (d) => d.dismiss());
  await ctx.route('**/*', async (route) => {
    const u = route.request().url();
    if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (u.includes(ENGINE)) {
      const b = JSON.parse(route.request().postData() || '{}');
      if (b.app && b.app.op === 'aiChat') {
        if (CTRL.ai === 'old') return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'op_invalid' }) });
        return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: ': ok\n\nevent: draft\ndata: {"t":"半截"}\n\nevent: error\ndata: {"ok":false,"error":"model_timeout","message":"AI 這次沒有回應，稿沒有改。"}\n\n' });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock(b)) });
    }
    return route.abort();
  });
  await page.clock.install({ time: now });
  await page.goto(PAGE); const run = async (ms) => { await page.clock.runFor(ms); await page.waitForTimeout(300); };
  await run(5000);
  // 首頁三組件數＝點下去篩出的筆數
  for (const g of ['pend', 'reply', 'long']) {
    const r = await page.evaluate((g0) => { const card = document.querySelector('#groupCards [data-g="' + g0 + '"]'); const n = Number(card.querySelector('b').textContent); card.click(); const rows = document.querySelectorAll('#contacts .ct').length; document.querySelector('#groupCards [data-g="' + g0 + '"]').click(); return { n, rows }; }, g);
    ok(r.n === r.rows, '分組「' + g + '」件數 ' + r.n + ' 等於篩出的 ' + r.rows + ' 筆');
  }
  const gr = await page.evaluate(() => [].map.call(document.querySelectorAll('#groupCards b'), (b) => Number(b.textContent)));
  ok(gr[0] === 1 && gr[1] === 3 && gr[2] === 1, '分組件數：等你核可 1、等你回覆 3、等很久 1（每項只算一個主狀態）');
  // 對話頁有稿：高度
  await page.evaluate((c) => openThread(c), A); await run(7000);
  const m = await page.evaluate(() => {
    const sc = document.getElementById('tcScroll'), top = document.querySelector('.threadcard .tc-top .tc-cap').getBoundingClientRect(), mb = document.getElementById('manualBox').getBoundingClientRect();
    const tall = Math.max.apply(null, [].map.call(document.querySelectorAll('#chat .msg:not(.event)'), (x) => x.getBoundingClientRect().height));
    sc.scrollTop = sc.scrollHeight; const s = document.getElementById('btnSend').getBoundingClientRect();
    return { vis: mb.top - top.bottom, client: sc.clientHeight, tall, send: s.top >= 0 && s.bottom <= innerHeight, docH: document.documentElement.scrollHeight, docW: document.documentElement.scrollWidth, why: document.getElementById('dmWhy').innerText, btn: document.getElementById('btnSend').textContent, exec: !!document.getElementById('execBox') };
  });
  ok(m.vis >= 700, '412×915 對話區可視高度 ' + m.vis + 'px（下限 700）');
  ok(m.tall < m.client, '5 行訊息（' + Math.round(m.tall) + 'px）不用捲就看得完');
  ok(m.send, '捲到對話最底，送出鈕在畫面內（不用捲整頁）');
  ok(m.docH <= 915 && m.docW <= 412, '整頁不捲、沒有橫向溢出');
  ok(/紅燈/.test(m.why) && m.exec && /建行事曆/.test(m.btn), '第一次打開就看得到放行等級、送出同時與送出鈕文字');
  // 快捷修改失敗：原稿還在、明講
  for (const mode of ['fail', 'old']) {
    CTRL.ai = mode;
    await page.evaluate(() => document.querySelector('#dmQr [data-qr="0"]').click()); await run(2000);
    const q = await page.evaluate(() => ({ v: document.getElementById('draft').value, st: document.getElementById('dmQst').textContent, ro: document.getElementById('draft').readOnly }));
    ok(q.v === draft && /沒有改成/.test(q.st) && !q.ro, '快捷修改失敗（' + mode + '）：原稿還在、明講沒改成、可以再編輯');
  }
  // 舊按鈕都找得到（收進選單或面板後打開看得到）
  const reach = await page.evaluate(() => {
    const vis = (id) => { const e = document.getElementById(id); return !!(e && e.getClientRects().length); };
    const out = {}; ['btnSend', 'btnWhen', 'btnFb', 'manualSend', 'manualText', 'composePlus'].forEach((id) => out[id] = vis(id));
    document.getElementById('dmMore').click(); ['btnAtt', 'btnReject', 'btnSelf', 'btnManual'].forEach((id) => out[id] = vis(id));
    document.getElementById('composePlus').click(); ['manualWhen', 'manualAtt', 'manualOn', 'btnSelf2', 'btnNoReply', 'btnBrief'].forEach((id) => out[id] = vis(id));
    document.getElementById('tcCap').click(); ['redraftBtn', 'threadReload', 'roleSave', 'memSave', 'pillTags'].forEach((id) => out[id] = vis(id));
    document.getElementById('objClose').click();
    document.querySelector('#chat .msg.in .msg-act').click(); out.msgMenu = [].map.call(document.querySelectorAll('#actSheet .act-it'), (b) => b.textContent).join('、');
    document.getElementById('actMask').click();
    return out;
  });
  const miss = Object.keys(reach).filter((k) => reach[k] === false);
  ok(!miss.length, '舊按鈕打開對應選單後都看得到' + (miss.length ? '（找不到：' + miss.join('、') + '）' : ''));
  ok(/轉給員工/.test(reach.msgMenu) && /問 AI/.test(reach.msgMenu), '泡泡動作選單有轉給員工、問 AI');
  // 員工對話頁：不出現還沒綁定客戶、未綁定、這位是哪個客戶
  for (const [cid, nm] of [[EK, '清單說不是員工、帶員工暱稱'], [EO, '不在清單裡的員工'], [EB, '後端回 isEmp']]) {
    await page.evaluate(() => document.getElementById('back').click()); await run(500);
    await page.evaluate((c) => openThread(c), cid); await run(7000);
    const t = await page.evaluate(() => document.querySelector('.threadcard').innerText + document.getElementById('manualText').placeholder);
    ok(!/還沒綁定客戶|未綁定|這位是哪個客戶|給客戶/.test(t), '員工對話頁（' + nm + '）沒有「還沒綁定客戶」「未綁定」「這位是哪個客戶」與「給客戶」');
  }
  // 後端新接口還沒上線：設定頁成效寫還沒有資料、不顯示 0
  await page.evaluate(() => document.getElementById('stOpen2').click()); await run(2000);
  const st = await page.evaluate(() => document.getElementById('stStats').innerText);
  ok(st.trim() === '還沒有資料', '成效拿不到時寫「還沒有資料」');
  ok(!errs.length, '沒有頁面例外' + (errs.length ? '：' + errs[0] : ''));
  await browser.close();
  console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
