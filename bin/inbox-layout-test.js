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
const A = U(1), B = U(2), C = U(3), EK = U(4), EO = U(5), EB = U(6), F = U(7), EP = U(8);
const contacts = [
  { contactId: A, name: '甲客戶', type: 'user', clientId: 'C-1', role: '客戶', isEmp: false, lastTs: ts(12), lastDirection: 'in', lastText: '請問下週可以來嗎', awaitingReply: true, manual: false, tags: [] },
  { contactId: B, name: '乙客戶', type: 'user', clientId: '', role: '', isEmp: false, lastTs: ts(95), lastDirection: 'in', lastText: '想了解方案', awaitingReply: true, manual: false, tags: [] },
  { contactId: C, name: '丙客戶', type: 'user', clientId: 'C-3', role: '客戶', isEmp: false, lastTs: ts(400), lastDirection: 'in', lastText: '我看一下再回', awaitingReply: true, manual: true, tags: [] },
  { contactId: EK, name: '小丁', type: 'user', clientId: '', role: '', isEmp: false, lastTs: ts(75), lastDirection: 'in', lastText: '收到', awaitingReply: true, manual: false, tags: [], emp: { id: 'E5', nick: '小丁', name: '', left: false, label: '小丁' } },
  { contactId: EB, name: '阿戊', type: 'user', clientId: '', role: '員工', isEmp: true, lastTs: ts(600), lastDirection: 'in', lastText: '明天幾點', awaitingReply: true, manual: false, tags: [], emp: { id: 'E6', nick: '阿戊', name: '', left: false, label: '阿戊' } },
  { contactId: F, name: '庚客戶', type: 'user', clientId: 'C-7', role: '客戶', isEmp: false, lastTs: ts(50), lastDirection: 'out', lastText: '好的', awaitingReply: false, manual: false, tags: [] },
  { contactId: EP, name: '阿辛', type: 'user', clientId: '', role: '員工', isEmp: true, lastTs: ts(40), lastDirection: 'in', lastText: '收到', awaitingReply: false, manual: false, tags: [], emp: { id: 'E8', nick: '阿辛', name: '', left: false, label: '阿辛' } },
];
const draft = '您好，下週二下午可以安排，我們預計 14:00 到 16:00 之間到場。\n---\n照片收到後我們會先看一下狀況，到場時一併處理。';
const pend = { id: 'AP-1', contactId: A, name: '甲客戶', type: 'user', ts: ts(10), from: '客服', title: '回覆', text: draft, context: '需你定（信心 70%）：時間是暫定。', brief: '', confidence: 0.7, mods: [], attach: 0, publishAt: '', images: [], quickReplies: [], ownerQuestions: [], alertLines: [], payNotice: null, policy: { level: 'red', label: '改期' }, exec: { label: '建立行事曆事件', short: '建行事曆' } };
const pendF = Object.assign({}, pend, { id: 'AP-2', contactId: F, name: '庚客戶', text: '庚客戶您好，資料已收到。', policy: { level: 'yellow', label: '一般' }, exec: null });
const pendEP = Object.assign({}, pend, { id: 'AP-3', contactId: EP, name: '阿辛', text: '明天八點到。', policy: null, exec: null });
const REVISED = '您好，下週二下午可以，14:00 到 16:00 到場。';
const long5 = '第一行內容比較長一點的客戶訊息，說明目前的狀況與需求，第二行繼續說明細節，第三行補充當天的時間安排，第四行再補充地點與聯絡人，第五行最後收尾謝謝你們幫忙處理，希望可以盡快回覆我們。';
const msgs = (list) => list.map((m, i) => ({ id: String(100 + i), ts: ts(m[0]), direction: m[1], kind: 'text', text: m[2], img: '', mediaId: '', senderKind: '', side: m[1] === 'in' ? 'in' : 'out', senderName: '' }));
const base = (cid, o) => Object.assign({ ok: true, contactId: cid, name: '', type: 'user', clientId: '', kind: 'contact', role: '', roleNote: '', tags: [], manual: false, flags: { awaiting: true }, dossier: { client: null, facts: [], quotes: [], receivables: [], contracts: [], businessAt: '', stale: false }, lastMsgTs: 'x', queue: [], lastJob: null, followup: null, msgTotal: 3, messages: [], members: [], memory: null, empMark: { on: true, manual: false } }, o);
const threads = {
  [A]: base(A, { name: '甲客戶', clientId: 'C-1', role: '客戶', messages: msgs([[3000, 'in', '你好'], [2990, 'out', '您好'], [300, 'in', '謝謝'], [14, 'in', long5], [13, 'in', '請問下週可以來嗎']]) }),
  [B]: base(B, { name: '乙客戶', messages: msgs([[95, 'in', '想了解方案']]) }),
  [F]: base(F, { name: '庚客戶', clientId: 'C-7', role: '客戶', flags: { awaiting: false }, messages: msgs([[60, 'in', '資料寄了'], [50, 'out', '好的']]) }),
  [EK]: base(EK, { name: '小丁', emp: contacts[3].emp, messages: msgs([[75, 'in', '收到']]) }),
  [EO]: base(EO, { name: '阿己', kind: 'employee', emp: { id: 'E7', nick: '阿己', name: '', left: false, label: '阿己' }, messages: msgs([[30000, 'in', '我想請假']]) }),
  [EB]: base(EB, { name: '阿戊', kind: 'employee', isEmp: true, role: '員工', emp: contacts[4].emp, messages: msgs([[30, 'in', '明天幾點']]) }),
};
const CTRL = { ai: 'fail', hold: null };
const PENDS = { [A]: pend, [F]: pendF, [EP]: pendEP };
function mock(b) {
  const ib = b.inbox, app = b.app;
  if (ib) { if (ib.op === 'contacts') return { ok: true, contacts }; if (ib.op === 'thread') return threads[ib.contactId] || { ok: false, error: 'not_found' }; if (ib.op === 'changes') return { ok: true, listTs: 'L', threadTs: 'x', threadCount: 3, queueSig: '' }; }
  if (app) {
    if (app.op === 'overview') return { ok: true, generatedAt: now.getTime(), pending: [pend, pendF, pendEP], scheduled: [], other: [], clients: {} };
    if (app.op === 'extras') return { ok: true, pending: PENDS[app.contactId] || null, scheduled: [] };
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
        if (CTRL.hold) await CTRL.hold;
        if (CTRL.ai === 'ok') return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: ': ok\n\nevent: draft\ndata: {"t":"改好"}\n\nevent: done\ndata: ' + JSON.stringify({ say: '好了', draft: { text: REVISED, version: 1, warnings: [] } }) + '\n\n' });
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
  ok(await page.evaluate(() => document.documentElement.getAttribute('data-theme')) === 'a', '沒選過配色的人預設白色（a）');
  // 首頁三組件數＝點下去篩出的筆數
  for (const g of ['pend', 'reply', 'long']) {
    const r = await page.evaluate((g0) => { const card = document.querySelector('#groupCards [data-g="' + g0 + '"]'); const n = Number(card.querySelector('b').textContent); card.click(); const rows = document.querySelectorAll('#contacts .ct').length; document.querySelector('#groupCards [data-g="' + g0 + '"]').click(); return { n, rows }; }, g);
    ok(r.n === r.rows, '分組「' + g + '」件數 ' + r.n + ' 等於篩出的 ' + r.rows + ' 筆');
  }
  const gr = await page.evaluate(() => [].map.call(document.querySelectorAll('#groupCards b'), (b) => Number(b.textContent)));
  ok(gr[0] === 3 && gr[1] === 3 && gr[2] === 1, '分組件數：等你核可 3（含員工的待核可稿）、等你回覆 3、等很久 1（每項只算一個主狀態）');
  const empG = await page.evaluate(() => { const names = (g) => { document.querySelector('#groupCards [data-g="' + g + '"]').click(); const t = document.getElementById('contacts').innerText; document.querySelector('#groupCards [data-g="' + g + '"]').click(); return t; }; return { reply: names('reply'), long: names('long'), pend: names('pend') }; });
  ok(!/阿戊|阿辛/.test(empG.reply) && !/阿戊|阿辛/.test(empG.long) && /阿辛/.test(empG.pend), '員工（清單 isEmp）不算進等你回覆與等很久，有待核可稿才算進等你核可');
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
  // 快捷修改進行中：送出與預定時間不能按、按送出會明講
  let rel; CTRL.ai = 'ok'; CTRL.hold = new Promise((r) => { rel = r; });
  await page.evaluate(() => document.querySelector('#dmQr [data-qr="1"]').click()); await run(800);
  const lk = await page.evaluate(() => { const b = document.getElementById('btnSend'), w = document.getElementById('btnWhen'); const d = b.disabled && w.disabled; b.disabled = false; b.click(); b.disabled = true; return { d, msg: document.getElementById('pendMsg').textContent }; });
  ok(lk.d && /快捷修改還在跑/.test(lk.msg), '快捷修改中送出與預定時間不能按，硬按也擋下並明講');
  // 進行中他手改了稿：改好後不覆蓋，問要不要換；換了之後還原上一版回到他手改的字
  await page.evaluate(() => { const d = document.getElementById('draft'); d.readOnly = false; d.value = '我自己改的字'; d.dispatchEvent(new Event('input', { bubbles: true })); });
  rel(); CTRL.hold = null; await run(1500);
  const mk = await page.evaluate(() => ({ v: document.getElementById('draft').value, take: !!document.getElementById('dmQrTake'), send: !document.getElementById('btnSend').disabled }));
  ok(mk.v === '我自己改的字' && mk.take && mk.send, '手改過不覆蓋，改成提示要不要換成改好的版本，送出鈕解開');
  const tk = await page.evaluate(() => { document.getElementById('dmQrTake').click(); const a = document.getElementById('draft').value; document.getElementById('dmUndo').click(); return { a, b: document.getElementById('draft').value }; });
  ok(tk.a === REVISED && tk.b === '我自己改的字', '換成改好的版本後，還原上一版回到被蓋掉前手改的字');
  await page.evaluate((d0) => { const d = document.getElementById('draft'); d.value = d0; d.dispatchEvent(new Event('input', { bubbles: true })); }, draft);
  // 後端回完成後串流還開著（後端在做查核）：收到完成就套用，不等關閉
  await page.evaluate((rv) => { const of = window.fetch; window.__of = of; window.fetch = function (u, o) { var b = {}; try { b = JSON.parse(o.body); } catch (e) {} if (!(b.app && b.app.op === 'aiChat')) return of.apply(this, arguments); var enc = new TextEncoder(); var st = new ReadableStream({ start: function (c) { c.enqueue(enc.encode('event: done\ndata: ' + JSON.stringify({ say: '', draft: { text: rv, version: 2, warnings: [] } }) + '\n\n')); } }); return Promise.resolve(new Response(st, { headers: { 'content-type': 'text/event-stream' } })); }; }, REVISED);
  await page.evaluate(() => document.querySelector('#dmQr [data-qr="0"]').click()); await run(2000);
  const dn = await page.evaluate(() => ({ v: document.getElementById('draft').value, ro: document.getElementById('draft').readOnly, send: document.getElementById('btnSend').disabled }));
  ok(dn.v === REVISED && !dn.ro && !dn.send, '完成事件一到就套用（串流沒關也不等），稿框與送出鈕解開');
  await page.evaluate((d0) => { window.fetch = window.__of; const d = document.getElementById('draft'); d.value = d0; d.dispatchEvent(new Event('input', { bubbles: true })); }, draft);
  // 稿被退回：進行中的快捷修改一併中止，改好的稿不寫回
  CTRL.hold = new Promise((r) => { rel = r; });
  await page.evaluate(() => document.querySelector('#dmQr [data-qr="0"]').click()); await run(500);
  const ab = await page.evaluate(() => { const again = document.querySelector('#dmQr [data-qr="1"]'); again.disabled = false; again.click(); const m1 = document.getElementById('dmQst').textContent; apDone(['AP-1'], cur, null); return { m1, run: !!QR.run }; });
  rel(); CTRL.hold = null; await run(1500);
  ok(/正在快捷修改/.test(ab.m1) && !ab.run && !/已「/.test(await page.evaluate(() => (document.getElementById('dmQst') || {}).textContent || '')), '同一張稿重複按會提示；稿被處理掉時快捷修改一併中止');
  await page.evaluate(() => { delete DONE_AP['AP-1']; }); await page.evaluate(() => { document.getElementById('back').click(); }); await run(500); await page.evaluate((c) => openThread(c), A); await run(7000);
  // 正在送出時不可換版或還原
  const sd = await page.evaluate((rv) => { QR.hist['AP-1'] = ['舊版']; const ta = document.getElementById('draft'), v0 = ta.value; localSendOn('AP-1'); qrApply('AP-1', rv, '測試', null); const a1 = ta.value, m1 = document.getElementById('dmQst').textContent; qrUndo(THREAD, SHOWN_P); const a2 = ta.value; localSendOff('AP-1'); QR.hist['AP-1'] = []; return { same: a1 === v0 && a2 === v0, m1 }; }, REVISED);
  ok(sd.same && /正在送出，等結果出來再換/.test(sd.m1), '稿正在送出時，換成改好的版本與還原上一版都不套用並提示');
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
  // 快捷修改進行中換人：中止，不把上一位的鈕與還原寫進別人的稿區
  CTRL.hold = new Promise((r) => { rel = r; });
  await page.evaluate(() => document.querySelector('#dmQr [data-qr="0"]').click()); await run(500);
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate((c) => openThread(c), F); await run(7000);
  rel(); CTRL.hold = null; await run(2000);
  const sw = await page.evaluate(() => ({ v: document.getElementById('draft').value, undo: !!document.getElementById('dmUndo'), off: [].some.call(document.querySelectorAll('#dmQr [data-qr]'), (b) => b.disabled), st: document.getElementById('dmQst').textContent, send: document.getElementById('btnSend').disabled }));
  ok(sw.v === '庚客戶您好，資料已收到。' && !sw.undo && !sw.off && !sw.st && !sw.send, '快捷修改中換人：新對象的稿、快捷鈕、送出鈕都不受影響');
  // 員工對話頁：不出現還沒綁定客戶、未綁定、這位是哪個客戶
  for (const [cid, nm] of [[EK, '清單說不是員工、帶員工暱稱'], [EO, '不在清單裡的員工'], [EB, '後端回 isEmp']]) {
    await page.evaluate(() => document.getElementById('back').click()); await run(500);
    await page.evaluate((c) => openThread(c), cid); await run(7000);
    const t = await page.evaluate(() => document.querySelector('.threadcard').innerText + document.getElementById('manualText').placeholder);
    ok(!/引擎|觸發|佇列|輪詢/.test(t), '員工對話頁（' + nm + '）畫面上沒有工程用語');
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
