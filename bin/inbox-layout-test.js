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
pend.askIds = ['q-A']; pend.ownerQuestions = ['下週二<b>下午</b>可以嗎？', '要帶盆器嗎？'];
const pendF = Object.assign({}, pend, { askIds: [], ownerQuestions: ['資料要寄到哪裡？'], id: 'AP-2', contactId: F, name: '庚客戶', text: '庚客戶您好，資料已收到。', policy: { level: 'yellow', label: '一般' }, exec: null });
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
const CTRL = { ai: 'fail', hold: null, todo: 'off', learned: 'ok', exOff: 0, todoHold: null, big: false, reqs: [] };
let TODO = [['t1', 'promise', '回覆時間', '2026-12-13'], ['t2', 'quote_unsigned', '報價沒簽回', '2026-12-16'], ['t3', 'payment', '款項未收', '2026-12-10'], ['t4', 'manual', '自己的事', null]].map((x) => ({ id: x[0], kind: x[1], title: x[2], detail: '', contactId: '', contactName: '', clientName: '', status: 'open', dueDate: x[3], snoozeUntil: null, auto: x[1] !== 'manual' }));
function todoCounts() { const c = { open: { promise: 0, quote_unsigned: 0, no_reply: 0, payment: 0, invoice: 0, manual: 0 }, overdue: 0 }; TODO.filter((x) => x.status === 'open').forEach((x) => { c.open[x.kind]++; if (x.dueDate && x.dueDate < '2026-12-14') c.overdue++; }); return c; }
const ASKMSGS = [
  { id: '501', role: 'assistant', text: '甲客戶的問題', at: '2026-12-14T01:00:00Z', ask: { id: 'q-A', contactId: A, name: '甲客戶', customerMessageId: '104', customerText: '請問下週可以來嗎', questions: ['下週二下午可以嗎？', '要帶盆器嗎？'], status: 'open' } },
  { id: '502', role: 'assistant', text: '庚客戶的問題', at: '2026-12-14T01:05:00Z', ask: { id: 'q-F', contactId: F, name: '庚客戶', customerText: '資料寄了', questions: ['資料要寄到哪裡？'], status: 'open' } },
  { id: '503', role: 'assistant', text: '乙客戶的問題', at: '2026-12-13T01:05:00Z', ask: { id: 'q-B', contactId: B, name: '乙客戶', customerText: '想了解方案', questions: ['要報哪個方案？'], status: 'expired' } },
];
CTRL.attReqs = []; CTRL.sendFail = false; CTRL.acceptDialogs = false; CTRL.sends = []; CTRL.learns = []; CTRL.extraMsgs = []; CTRL.arounds = []; CTRL.sendHold = null; CTRL.askFail = false;
const PENDS = { [A]: pend, [F]: pendF, [EP]: pendEP };
function mock(b) {
  const ib = b.inbox, app = b.app;
  if (ib && ib.op === 'lastRun') return { ok: true, run: CTRL.briefRun || null, queue: null };
  if (ib) { if (ib.op === 'contacts') return { ok: true, contacts }; if (ib.op === 'thread') { const t0 = threads[ib.contactId]; if (t0 && CTRL.drafting === ib.contactId) return Object.assign({}, t0, { queue: [{ id: 'q1', kind: 'feedback', state: 'running', tries: 1, startedAt: '' }] }); return t0 || { ok: false, error: 'not_found' }; } if (ib.op === 'changes') return { ok: true, listTs: 'L', threadTs: 'x', threadCount: 3, queueSig: '' }; }
  if (app) {
    if (app.op === 'overview') return { ok: true, generatedAt: now.getTime(), pending: [pend, pendF, pendEP].filter((x) => x.contactId !== CTRL.drafting), scheduled: [], other: [], clients: {} };
    if (app.op === 'extras') return { ok: true, pending: CTRL.drafting === app.contactId ? null : (PENDS[app.contactId] || null), scheduled: [] };
    if (app.op === 'staffFwdPending') return { ok: true, items: [], recent: [], today: '2026-12-14' };
    if (app.op === 'ownerChatWho') return { ok: true, isOwner: true, canAdd: true, tiers: ['standard'], defaultTier: 'standard' };
  }
  if (app && /^todo/.test(app.op)) {
    if (CTRL.todo === 'off') return { ok: false, error: 'op_invalid' };
    if (app.op === 'todoList') {   // 照後端：一次最多 100 筆、回 total 與 more；closed＝已完成加不用追
      const st = app.status || 'open', lim = Math.min(100, app.limit || 50), off = app.offset || 0;
      const rows = TODO.filter((x) => (st === 'open' ? x.status === 'open' : st === 'closed' ? (x.status === 'done' || x.status === 'dismissed') : x.status === 'done') && (!app.kind || x.kind === app.kind));
      return { ok: true, total: rows.length, more: off + lim < rows.length, counts: todoCounts(), items: rows.slice(off, off + lim).map((x) => Object.assign({}, x)), sources: { billing: { at: '2026-12-14T00:05:00Z', stale: true } } };
    }
    if (app.op === 'todoUpdate') {
      CTRL.reqs.push(app);
      if (CTRL.todo === 'fail') return { ok: false, error: 'save_failed', message: '沒有改成功' };
      const it = TODO.find((x) => x.id === app.id); if (it) it.status = app.status === 'snoozed' ? 'snoozed' : app.status; return { ok: true, item: it };
    }
  }
  if (app && app.op === 'learnedOverview') return CTRL.learned === 'fail' ? { ok: false, error: 'data_read_failed', message: '讀不到' } : { ok: true, habits: { store: 4, contact: 1, pending: 0 }, notes: 2, examples: { active: 10 - CTRL.exOff, disabled: CTRL.exOff } };
  if (app && app.op === 'exampleList') return { ok: true, total: 1, items: [{ id: '00000000-0000-4000-8000-000000000001', date: '2026-12-10T02:00:00Z', status: 'approved', customer: '可以換盆嗎', draft: 'A', final: 'B', edited: true, disabled: CTRL.exOff > 0 }], more: false };
  if (app && app.op === 'exampleSetDisabled') { CTRL.exOff = app.disabled ? 1 : 0; return { ok: true, id: app.id, disabled: app.disabled }; }
  if (app && (app.op === 'pushRegister' || app.op === 'pushViewing')) return { ok: true };
  if (app && app.op === 'pushSettingsGet' && CTRL.nsOn) return { ok: true, settings: { mode: 'normal', kinds: { msg: true, approval: true, overdue: true, task: true, ack: false, ask: true }, quietEnabled: false, quietStart: '22:00', quietEnd: '08:00', urgentBypass: true, preview: true, overdueMin: 120, workStart: '09:00', workEnd: '18:00', workDays: [1, 2, 3, 4, 5], ackRelay: true, askPreview: true }, modeDefaults: {} };
  if (app && app.op === 'ownerChatLoad') { if (app.around) CTRL.arounds.push(app.around); return { ok: true, messages: ASKMSGS.concat(CTRL.extraMsgs), hasMore: false, tiers: ['standard'], defaultTier: 'standard' }; }
  if (app && app.op === 'ownerAskList' && CTRL.askFail) return { ok: false, error: 'data_read_failed', message: '讀不到' };
  if (app && app.op === 'ownerAskList' && CTRL.noA) return { ok: true, items: [{ id: 'q-F', contactId: F, name: '庚客戶', question: '資料要寄到哪裡？', askedAt: '2026-12-14T01:05:00Z', messageId: '502' }], total: 1 };
  if (app && app.op === 'ownerAskList') return { ok: true, items: [{ id: 'q-A', contactId: A, name: '甲客戶', question: '下週二下午可以嗎？', customerText: '請問下週可以來嗎', apId: 'AP-1', askedAt: '2026-12-14T01:00:00Z', messageId: '501' }, { id: 'q-F', contactId: F, name: '庚客戶', question: '資料要寄到哪裡？', customerText: '資料寄了', apId: 'AP-2', askedAt: '2026-12-14T01:05:00Z', messageId: '502' }], total: 2 };
  if (app && app.op === 'ownerChatSend') { CTRL.sends.push(app); if (CTRL.askClosedOk && app.askId) return { ok: true, messageId: '990', reply: '這件已經處理了', ask: { closed: true } }; if (CTRL.askClosed && app.askId) return { ok: false, error: 'ask_closed', message: '這件已經處理了，這句還沒送出。' }; if (!app.askId && !app.noAsk && app.text === '好') return { ok: true, messageId: '601', reply: '你是在回答哪一位？', ask: { needPick: true, choices: [{ askId: 'q-A', name: '甲客戶', question: '下週二下午可以嗎？' }, { askId: 'q-F', name: '庚客戶', question: '資料要寄到哪裡？' }, { askId: 'none', name: '都不是，我在講別的事' }] } }; return { ok: true, messageId: String(700 + CTRL.sends.length), reply: '好，我照這樣重擬。', learnOffer: app.askId ? { askId: app.askId, offerId: 'o' + CTRL.sends.length } : null }; }
  if (app && app.op === 'ownerAskLearn') { CTRL.learns.push(app); return { ok: true, status: 'saved' }; }
  if (app && app.op === 'send') { CTRL.attReqs.push(app); return CTRL.sendMode === 'unknown' ? { ok: false, error: 'weird_error' } : CTRL.sendMode === 'bad' ? { ok: false, error: 'bad_status', detail: '目前狀態 已核可' } : CTRL.sendMode === 'bad2' ? { ok: false, error: 'bad_status', detail: '目前狀態 已退回' } : CTRL.sendFail ? { ok: false, error: 'not_found', detail: '找不到這張稿' } : { ok: true, status: '已核可' }; }
  if (app && app.op === 'reply' && CTRL.quiet && !app.nightOk && !app.scheduleAt) { CTRL.attReqs.push(app); return { ok: false, error: 'quiet_hours', suggestAt: '2026-12-15 09:00' }; }
  if (app && app.op === 'reply') { CTRL.attReqs.push(app); return CTRL.replyMode === 'unknown' ? { ok: false, error: 'weird_error' } : CTRL.replyMode === 'partial' ? { ok: true, sentTo: app.contactId, imagesSent: 1 } : { ok: true, sentTo: app.contactId, imagesSent: (app.attachments || []).length }; }
  if (app && app.op === 'reject') return { ok: true };
  if (b.compose) { CTRL.composeReqs = (CTRL.composeReqs || []).concat([b.compose]); return { ok: true, runId: 'r-brief' }; }
  if (b.media && b.media.op === 'upload' && CTRL.dupUrl) return { ok: true, url: CTRL.dupUrl, preview: CTRL.dupUrl, kind: 'image', name: 'dup.jpg' };
  if (b.media && b.media.op === 'upload') { CTRL.up = (CTRL.up || 0) + 1; return { ok: true, url: 'https://example.test/u' + CTRL.up + '.jpg', preview: 'https://example.test/u' + CTRL.up + '.jpg', kind: 'image', name: 'u' + CTRL.up + '.jpg' }; }
  return { ok: false, error: 'op_invalid' };   // appConfig、csStats 等新接口：模擬後端還沒上線
}
const SB = `window.supabase = { createClient: function () { var ses = { access_token: 't', user: { id: 'u', email: 'owner@example.com' } }; return { auth: { getSession: function () { return Promise.resolve({ data: { session: ses } }); }, signOut: function () { return Promise.resolve({}); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; } } }; } };
window.__pn = {}; window.Capacitor = { isNativePlatform: function () { return true; }, Plugins: { App: { getInfo: function () { return Promise.resolve({ version: '1' }); }, addListener: function () { return Promise.resolve({}); } }, PushNotifications: { checkPermissions: function () { return Promise.resolve({ receive: 'granted' }); }, requestPermissions: function () { return Promise.resolve({ receive: 'granted' }); }, register: function () { setTimeout(function () { (window.__pn.registration || []).forEach(function (f) { f({ value: 'tok' }); }); }, 10); return Promise.resolve(); }, unregister: function () { return Promise.resolve(); }, addListener: function (n, f) { (window.__pn[n] = window.__pn[n] || []).push(f); return Promise.resolve({ remove: function () {} }); } } } };`;
(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  await ctx.addInitScript(SB);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  const dialogs = []; page.on('dialog', (d) => { dialogs.push(d.message()); if (CTRL.acceptDialogs) d.accept(); else d.dismiss(); });
  await ctx.route('**/*', async (route) => {
    const u = route.request().url();
    if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
    if (u.includes(ENGINE)) {
      const b = JSON.parse(route.request().postData() || '{}');
      if (b.app && b.app.op === 'todoUpdate' && CTRL.todoHold) await CTRL.todoHold;
      if (b.app && /^(send|reply)$/.test(b.app.op)) (CTRL.seen = CTRL.seen || []).push(b.app);   // 請求一發出就記（等後台回之前）
      if (b.app && b.app.op === 'send' && CTRL.sendHold2) await CTRL.sendHold2;
      if (b.app && b.app.op === 'reply' && CTRL.replyHold) await CTRL.replyHold;
      if (b.app && b.app.op === 'ownerChatSend' && CTRL.sendAbort) { CTRL.sendAbort = false; return route.abort(); }
      if (b.app && b.app.op === 'ownerChatSend' && CTRL.sendHold) await CTRL.sendHold;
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
  // 底部導覽四顆、清單篩選搬到收件匣頂端：行為跟搬家前一樣（各篩選的清單筆數）
  const nav = await page.evaluate(() => [].filter.call(document.querySelectorAll('#yz-bottomnav button'), (b) => b.getBoundingClientRect().width > 0).map((b) => b.textContent.trim()).join('、'));
  ok(nav === '收件匣、待辦、AI 討論、設定', '底部導覽四顆：' + nav);
  const tabsR = await page.evaluate(() => { const r = {}; ['all', 'staff', 'sched', 'todo'].forEach((t) => { const b = document.querySelector('.tabs button[data-tab="' + t + '"]'); r[t + 'Vis'] = b.getBoundingClientRect().height >= 36; b.click(); r[t] = t === 'sched' ? document.querySelectorAll('#contacts .sched').length : document.querySelectorAll('#contacts .ct').length; r[t + 'On'] = b.classList.contains('on'); }); return r; });
  const isEmpN = contacts.filter((c) => c.isEmp).length;
  ok(tabsR.allVis && tabsR.staffVis && tabsR.schedVis && tabsR.todoVis && tabsR.todoOn, '四個清單篩選在手機上看得到、點了會亮');
  ok(tabsR.staff === isEmpN && tabsR.all === contacts.length - isEmpN && tabsR.sched === 0, '篩選結果跟搬家前同一套：員工 ' + tabsR.staff + '、全部 ' + tabsR.all + '、已排程 ' + tabsR.sched);
  // 後端還沒有待辦與摘要：首頁不顯示入口與摘要卡，待辦頁寫準備中，不壞
  await page.evaluate(() => document.getElementById('tdOpen2').click()); await run(1500);
  const tdOff = await page.evaluate(() => ({ off: !!document.getElementById('tdOff'), entry: document.getElementById('tdEntry').innerHTML, dg: document.getElementById('digestCard').innerHTML }));
  ok(tdOff.off && !tdOff.entry && !tdOff.dg, '待辦接口不存在：待辦頁寫準備中，首頁入口與摘要卡不顯示');
  // 待辦件數＝清單筆數；改狀態失敗會還原
  CTRL.todo = 'on'; await page.evaluate(() => document.getElementById('tdReload').click()); await run(1500);
  const tdc = {};
  for (const k of ['all', 'promise', 'payment', 'manual', 'overdue']) { tdc[k] = await page.evaluate((k0) => { const b = document.querySelector('[data-tdkind="' + k0 + '"]'); const n0 = Number(b.querySelector('b').textContent); b.click(); return n0; }, k); await run(800); tdc[k + 'Rows'] = await page.evaluate(() => document.querySelectorAll('#tdList .td-it').length); }
  await page.evaluate(() => document.querySelector('[data-tdkind="all"]').click()); await run(800);
  ok(['all', 'promise', 'payment', 'manual', 'overdue'].every((k) => tdc[k] === tdc[k + 'Rows']) && tdc.all === 4 && tdc.overdue === 2, '待辦各分類件數等於清單筆數（全部 ' + tdc.all + '、逾期 ' + tdc.overdue + '）');
  CTRL.todo = 'fail';
  await page.evaluate(() => document.querySelector('[data-tdst="done"][data-id="t1"]').click()); await run(1000);
  const tdf = await page.evaluate(() => ({ back: !!document.querySelector('[data-tdid="t1"]'), n: Number(document.querySelector('[data-tdkind="all"] b').textContent), msg: document.getElementById('tdMsg').textContent }));
  ok(tdf.back && tdf.n === 4 && /沒有改成.*還原/.test(tdf.msg), '改狀態失敗：那一筆回到清單、件數還原、明講沒改成');
  CTRL.todo = 'on';
  // 送出後還沒回就切到已處理：失敗時不把那筆塞進已處理清單
  let relT; CTRL.todo = 'fail'; CTRL.todoHold = new Promise((r) => { relT = r; });
  await page.evaluate(() => document.querySelector('[data-tdst="done"][data-id="t1"]').click()); await run(300);
  await page.evaluate(() => document.querySelector('[data-tdview="done"]').click()); await run(800);
  relT(); CTRL.todoHold = null; await run(1500);
  const sv = await page.evaluate(() => ({ inClosed: !!document.querySelector('[data-tdid="t1"]'), msg: (document.getElementById('tdMsg') || {}).textContent || '' }));
  ok(!sv.inClosed && /沒有改成/.test(sv.msg), '切到已處理後才失敗：那筆不會被塞進已處理清單，結果照講');
  CTRL.todo = 'on'; await page.evaluate(() => document.querySelector('[data-tdview="open"]').click()); await run(1000);
  // 不用追：已處理看得到並可重新打開
  await page.evaluate(() => document.querySelector('[data-tdst="dismissed"][data-id="t2"]').click()); await run(1500);
  await page.evaluate(() => document.querySelector('[data-tdview="done"]').click()); await run(1000);
  const dm = await page.evaluate(() => { const r = document.querySelector('[data-tdid="t2"]'); return { has: !!r, txt: r ? r.innerText : '' }; });
  await page.evaluate(() => document.querySelector('[data-tdst="open"][data-id="t2"]').click()); await run(1500);
  ok(dm.has && /不用追/.test(dm.txt) && CTRL.reqs.slice(-1)[0].status === 'open' && CTRL.reqs.slice(-1)[0].id === 't2', '不用追的在已處理看得到，可以重新打開');
  // 延後：從待處理消失，逾期件數照後端
  await page.evaluate(() => document.querySelector('[data-tdview="open"]').click()); await run(1000);
  await page.evaluate(() => { document.querySelector('[data-tdsnz="t1"]').click(); }); await run(200);
  const minOk = await page.evaluate(() => document.getElementById('tdSnzDate').min > '2026-12-14');
  await page.evaluate(() => document.querySelector('[data-tdday]').click()); await run(1500);
  const sz = await page.evaluate(() => ({ gone: !document.querySelector('[data-tdid="t1"]'), over: Number((document.querySelector('[data-tdkind="overdue"] b') || { textContent: '0' }).textContent), all: Number(document.querySelector('[data-tdkind="all"] b').textContent) }));
  ok(minOk && sz.gone && sz.over === 1 && sz.all === 3, '延後只能選明天以後；延後後從待處理消失，件數與逾期照後端（逾期 ' + sz.over + '）');
  // 超過 100 筆：件數用後端的，清單底寫只列出前 N 件並可載入更多
  const saved = TODO; TODO = saved.concat(Array.from({ length: 127 }, (_, i) => ({ id: 'b' + i, kind: 'manual', title: '大量 ' + i, detail: '', contactId: '', contactName: '', clientName: '', status: 'open', dueDate: null, snoozeUntil: null, auto: false })));
  await page.evaluate(() => document.getElementById('tdReload').click()); await run(1500);
  const bg = await page.evaluate(() => ({ n: Number(document.querySelector('[data-tdkind="all"] b').textContent), rows: document.querySelectorAll('#tdList .td-it').length, note: (document.getElementById('tdMoreBox') || {}).textContent || '' }));
  let relM; CTRL.todo = 'fail'; CTRL.todoHold = new Promise((r) => { relM = r; });
  await page.evaluate(() => document.querySelector('[data-tdst="done"][data-id="b0"]').click()); await run(300);
  const mOff = await page.evaluate(() => { const b = document.getElementById('tdMore'); const d = b.disabled; b.disabled = false; b.click(); return d; }); await run(800);
  relM(); CTRL.todoHold = null; await run(1500); CTRL.todo = 'on';
  await page.evaluate(() => document.getElementById('tdMore').click()); await run(1500);
  const bg2 = await page.evaluate(() => ({ rows: document.querySelectorAll('#tdList .td-it').length, more: !!document.getElementById('tdMore'), msg: (document.getElementById('tdMsg') || {}).textContent, has0: !!document.querySelector('[data-tdid="b0"]'), note: (document.getElementById('tdMoreBox') || {}).textContent }));
  const dup = await page.evaluate(() => { const ids = [].map.call(document.querySelectorAll('#tdList .td-it'), (e) => e.getAttribute('data-tdid')); return ids.length - new Set(ids).size; });
  ok(mOff && dup === 0, '改狀態還沒回來時載入更多不能按；失敗放回後再載入，同一筆不會出現兩次');
  ok(bg.n === 130 && bg.rows === 100 && /只列出前 100 件，共 130 件/.test(bg.note) && bg2.rows === 130 && !bg2.more, '超過 100 筆：件數用後端的 ' + bg.n + '、先列 100 件並寫明，載入更多後 ' + bg2.rows + ' 件');
  // 待辦按鈕講清楚（2026-12-15 回饋）：標記做完＋說明小字；交辦中標籤；對到待核可的稿給去核可；來源標籤不重複
  const tdUntil = async (pred, max = 15000) => { for (let t = 0; t < max; t += 250) { if (await pred()) return true; await page.clock.runFor(250); await page.waitForTimeout(150); } return !!(await pred()); };
  TODO = saved.concat([
    { id: 't5', kind: 'manual', title: '某案收據登錄、標到貨', detail: '品項成本進材料資料庫，已派小助手 AN-1', contactId: '', contactName: '', clientName: '', status: 'open', dueDate: null, snoozeUntil: null, auto: false },
    { id: 't6', kind: 'promise', title: '確認 12/16 下午 2 點是否有空', detail: '', contactId: A, contactName: '甲客戶', clientName: '', status: 'open', dueDate: null, snoozeUntil: null, auto: true },
  ]);
  await page.evaluate(() => document.getElementById('tdReload').click());
  await tdUntil(() => page.evaluate(() => !!document.querySelector('[data-tdid="t6"]')));
  const tdb = await page.evaluate(() => {
    const rows = [].slice.call(document.querySelectorAll('#tdList .td-it')), r = (id) => document.querySelector('[data-tdid="' + id + '"]');
    const doneBtn = (id) => r(id).querySelector('[data-tdst="done"]'), hint = (id) => r(id).querySelector('.td-hint');
    const hs = getComputedStyle(hint('t4'));
    return {
      n: rows.length,
      allDone: rows.every((e) => { const b = e.querySelector('[data-tdst="done"]'); return b && b.textContent === '標記做完'; }),
      noOld: ![].some.call(document.querySelectorAll('#tdList button'), (b) => b.textContent.trim() === '完成'),
      allHint: rows.every((e) => { const h = e.querySelector('.td-hint'); return h && h.textContent === '標記做完只是收起來，不會送出，也不算核可' && h.getBoundingClientRect().height > 0; }),
      hintPx: parseFloat(hs.fontSize),
      t5tag: /交辦中，不用你按/.test(r('t5').querySelector('.td-m').innerText), t5ghost: doneBtn('t5').classList.contains('ghost'), t5ap: !!r('t5').querySelector('[data-tdap]'),
      t4tag: /交辦中/.test(r('t4').innerText), t4ghost: doneBtn('t4').classList.contains('ghost'), t4ap: !!r('t4').querySelector('[data-tdap]'),
      t4self: (r('t4').querySelector('.td-m').innerText.match(/自己加的/g) || []).length,
      t2sys: (r('t2').querySelector('.td-m').innerText.match(/系統抓的/g) || []).length,
      t6ap: (r('t6').querySelector('[data-tdap]') || {}).textContent || '', t6first: r('t6').querySelector('.td-a button').hasAttribute('data-tdap'), t6ghost: doneBtn('t6').classList.contains('ghost'),
    };
  });
  ok(tdb.n === TODO.filter((x) => x.status === 'open').length && tdb.n >= 4 && tdb.allDone && tdb.noOld, '待辦每一項的按鈕寫「標記做完」，沒有只寫「完成」的鈕');
  ok(tdb.allHint && tdb.hintPx >= 12, '每一項按鈕下都有小字：標記做完只是收起來，不會送出，也不算核可（' + tdb.hintPx + 'px）');
  ok(tdb.t5tag && tdb.t5ghost && !tdb.t5ap && !tdb.t4tag && !tdb.t4ghost && !tdb.t4ap, '說明寫已派小助手加板件編號：標籤列有「交辦中，不用你按」、標記做完改次要樣式；一般自己加的不受影響');
  ok(tdb.t4self === 1 && tdb.t2sys === 1, '標籤不重複：自己加的只出現一次，系統來的寫「系統抓的」');
  ok(tdb.t6ap === '去核可' && tdb.t6first && tdb.t6ghost, '綁的那位有待核可的稿：最前面是「去核可」、標記做完改次要樣式');
  if (process.env.SHOT_DIR) { await page.evaluate(() => { const e = document.querySelector('[data-tdid="t5"]'); if (e) e.scrollIntoView({ block: 'start' }); }); await page.waitForTimeout(200); await page.screenshot({ path: process.env.SHOT_DIR + '/after-412x915-todo.png' }); }
  const nReq0 = CTRL.reqs.length;
  await page.evaluate(() => document.querySelector('[data-tdid="t6"] [data-tdap]').click());
  const gone = await tdUntil(() => page.evaluate((c) => cur === c && !!document.getElementById('btnSend') && !document.getElementById('tdBox').classList.contains('on'), A));
  ok(gone && CTRL.reqs.length === nReq0, '按「去核可」開那位的對話到稿，不會改待辦狀態');
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  TODO = saved;
  await page.evaluate(() => yzTd.open()); await tdUntil(() => page.evaluate(() => !!document.querySelector('[data-tdid="t4"]') && !document.querySelector('[data-tdid="t6"]')));
  await page.evaluate(() => document.getElementById('tdClose').click()); await run(300);
  // 學到的東西：讀失敗不顯示 0；範例停用後頂端數字同步
  CTRL.learned = 'fail'; await page.evaluate(() => { document.getElementById('stOpen2').click(); }); await run(800); await page.evaluate(() => document.getElementById('stLn').click()); await run(1500);
  const lf = await page.evaluate(() => ({ err: !!document.getElementById('lnOvErr'), ov: !!document.getElementById('lnOv'), txt: document.getElementById('lnBody').innerText }));
  ok(lf.err && !lf.ov && !/\b0\b/.test(lf.txt.split('習慣')[0]), '學到的東西讀不到：寫讀不到加重試，不顯示 0');
  CTRL.learned = 'ok'; await page.evaluate(() => document.getElementById('lnOvRetry').click()); await run(1000);
  await page.evaluate(() => document.querySelector('[data-lnseg="examples"]').click()); await run(1000);
  const ex0 = await page.evaluate(() => document.getElementById('lnOv').innerText);
  await page.evaluate(() => document.querySelector('[data-lnex]').click()); await run(1500);
  const ex1 = await page.evaluate(() => ({ ov: document.getElementById('lnOv').innerText, btn: document.querySelector('[data-lnex]').textContent }));
  ok(/10\s*定稿範例/.test(ex0) && /9\s*定稿範例（停用 1）/.test(ex1.ov) && ex1.btn === '恢復使用', '範例停用後按鈕變恢復使用、頂端數字同步');
  await page.evaluate(() => { document.getElementById('lnClose').click(); }); await run(300); await page.evaluate(() => { if (window.yzSt && yzSt.isOpen()) yzSt.close(); }); await run(300);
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
  // 類別代號顯示中文；360 寬、字體放大一級時稿標題一行不斷、不跟更多鈕重疊
  const il = await page.evaluate(() => [intentLabel('care_question'), intentLabel('schedule'), intentLabel('weird_code'), intentLabel('notice:請假'), intentLabel('改期')]);
  ok(il.join('、') === '養護問題、排班、其他、告知：請假、改期', '類別代號轉中文，對不到的寫其他：' + il.join('、'));
  await page.setViewportSize({ width: 360, height: 780 });
  await page.evaluate(() => { const st = document.createElement('style'); st.id = 'zoomT'; st.textContent = '.dm-h{font-size:15px !important}.dm-h .dm-id{font-size:14px !important}'; document.head.appendChild(st); }); await run(300);
  const hd = await page.evaluate(() => { const t = document.querySelector('.dm-t'), m = document.getElementById('dmMore'), a = t.getBoundingClientRect(), b = m.getBoundingClientRect(); return { lines: a.height / (parseFloat(getComputedStyle(t).fontSize) * 1.4), full: t.scrollWidth <= t.clientWidth + 1, overlap: a.right > b.left }; });
  ok(hd.lines < 1.5 && hd.full && !hd.overlap, '360 寬字體放大：稿標題一行、字沒被截、不跟更多鈕重疊');
  await page.evaluate(() => document.getElementById('zoomT').remove()); await page.setViewportSize({ width: 412, height: 915 }); await run(300);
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
  // 客服提問（對話式）：首頁一行、清單小籤、稿上一行（沒有 askIds 時表格還在）、兩件不送錯、needPick、學不學、已過期、通知分流
  await page.evaluate(() => document.getElementById('back').click()); await run(1500);
  await page.evaluate(() => { const b = document.querySelector('.tabs button[data-tab="todo"]'); if (b) b.click(); }); await run(300);
  const home = await page.evaluate(() => ({ entry: (document.getElementById('askEntryBtn') || {}).textContent || '', tag: [].some.call(document.querySelectorAll('#contacts .ct'), (r) => /甲客戶/.test(r.innerText) && /想問你/.test(r.innerText)) }));
  ok(/客服在等你回答 2 件/.test(home.entry) && home.tag, '首頁「客服在等你回答 2 件」與清單「想問你」小籤');
  await page.evaluate((c) => openThread(c), A); await run(7000);
  const dA = await page.evaluate(() => { const r = { line: !!document.getElementById('dmAsk'), table: !!document.getElementById('oqBox'), txt: (document.getElementById('dmAsk') || {}).innerText || '', html: (document.getElementById('dmAsk') || {}).innerHTML || '' }; const m = document.getElementById('dmAskMore'); if (m) m.click(); r.items = [].filter.call(document.querySelectorAll('#dmAskAll li'), (x) => x.offsetParent !== null).length; return r; });
  ok(/客服想問你：下週二<b>下午<\/b>可以嗎？/.test(dA.txt) && /等 2 題/.test(dA.txt) && /&lt;b&gt;/.test(dA.html) && dA.items === 2, '稿上那一行直接寫出問題（跳脫、等 N 題、可展開看全部）');
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate((c) => openThread(c), F); await run(7000);
  const dF = await page.evaluate(() => ({ line: !!document.getElementById('dmAsk'), table: !!document.getElementById('oqBox') }));
  ok(dA.line && !dA.table && !dF.line && dF.table, '稿帶 askIds 只留一行「去討論」；沒有 askIds 的舊稿表格照舊在');
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate(() => document.getElementById('askEntryBtn').click()); await run(2000);
  const oc = await page.evaluate(() => ({ open: document.getElementById('ocBox').classList.contains('on'), tags: document.getElementById('ocAsks').innerText, cards: document.querySelectorAll('#ocList .oc-ask').length, expiredBtn: !!document.querySelector('.oc-ask[data-askid="q-B"] [data-askans]'), expiredTxt: (document.querySelector('.oc-ask[data-askid="q-B"]') || {}).innerText || '' }));
  ok(oc.open && /甲客戶/.test(oc.tags) && /庚客戶/.test(oc.tags) && oc.cards === 3, '首頁點進來打開 AI 討論，上方列出等你回答的兩件');
  ok(!oc.expiredBtn && /已過期/.test(oc.expiredTxt), '已過期的提問淡色、寫已過期、不能再回答');
  const sendAs = async (ask, text) => { await page.evaluate((o) => { if (o.a) document.querySelector('[data-askans="' + o.a + '"]').click(); document.getElementById('ocText').value = o.t; document.getElementById('ocSend').click(); }, { a: ask, t: text }); await run(1500); };
  await sendAs('q-F', '寄到公司'); await sendAs('q-A', '可以，下午兩點');
  ok(CTRL.sends[0].askId === 'q-F' && CTRL.sends[1].askId === 'q-A' && !(await page.evaluate(() => document.getElementById('ocAnswering').textContent)), '兩位各一件：回答各自帶對的 askId，送出後回答條收掉');
  await sendAs('', '好');
  const pk = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-askpick]'), (b) => b.getAttribute('data-askpick')).join(','));
  await page.evaluate(() => document.querySelector('[data-askpick="q-F"]').click()); await run(1500);
  const last = CTRL.sends[CTRL.sends.length - 1];
  ok(pk === 'q-A,q-F,none' && !CTRL.sends[2].askId && last.askId === 'q-F' && last.text === '好', '分不清是哪一位：畫出選擇鈕，點了用同一句話加 askId 重送');
  await page.evaluate(() => { const b = [].slice.call(document.querySelectorAll('[data-learn="always"]')).pop(); b.click(); }); await run(1000);
  const ln = await page.evaluate(() => [].map.call(document.querySelectorAll('.oc-learned'), (e) => e.textContent).join('|'));
  ok(CTRL.learns.length === 1 && CTRL.learns[0].askId === 'q-F' && CTRL.learns[0].scope === 'always' && /以後都這樣回/.test(ln), '答完「以後都這樣回」綁在那一件的 askId，按過變成結果字');
  await page.evaluate(() => document.getElementById('ocClose').click()); await run(300);
  await page.evaluate((c) => (window.__pn.pushNotificationActionPerformed || []).forEach((f) => f({ notification: { data: { kind: 'ask', askId: 'q-F', messageId: '502', contactId: c } } })), F); await run(700);
  const pa = await page.evaluate(() => ({ oc: document.getElementById('ocBox').classList.contains('on'), flash: !!document.querySelector('.oc-ask[data-askid="q-F"].oc-flash') }));
  await page.evaluate(() => document.getElementById('ocClose').click()); await run(300);
  await page.evaluate((c) => (window.__pn.pushNotificationActionPerformed || []).forEach((f) => f({ notification: { data: { kind: 'msg', contactId: c } } })), B); await run(7000);
  const pm = await page.evaluate(() => ({ oc: document.getElementById('ocBox').classList.contains('on'), cur: cur }));
  ok(pa.oc && pa.flash && !pm.oc && pm.cur === B, '通知分流：ask 類打開 AI 討論並跳到那一件，其他類別照舊開對話');
  // 修正輪：進入另一件後回答條不殘留、重讀後選擇鈕不重現、等回覆時不換掉對話、清單讀失敗不說已處理
  await page.evaluate(() => { yzOc.open(); }); await run(1500);
  await page.evaluate(() => document.querySelector('[data-askans="q-A"]').click()); await run(200);
  await page.evaluate(() => document.getElementById('ocClose').click()); await run(300);
  const clr = await page.evaluate(() => document.getElementById('ocAnswering').textContent);
  await page.evaluate((c) => (window.__pn.pushNotificationActionPerformed || []).forEach((f) => f({ notification: { data: { kind: 'ask', askId: 'q-F', messageId: '502', contactId: c } } })), F); await run(700);
  const ans = await page.evaluate(() => ({ bar: document.getElementById('ocAnswering').textContent, flash: !!document.querySelector('.oc-ask[data-askid="q-F"].oc-flash') }));
  const nSend = CTRL.sends.length; await page.evaluate(() => { document.getElementById('ocText').value = '隨口問一下'; document.getElementById('ocSend').click(); }); await run(1500);
  ok(!clr && !ans.bar && ans.flash && !CTRL.sends[nSend].askId, '關掉後回答條清掉；從通知進來只捲到那件並標亮，不自動綁定，沒按回答這件就不帶編號');
  // 換回答對象時輸入框有字先問，他不同意就不換
  await page.evaluate(() => { document.querySelector('[data-askans="q-A"]').click(); document.getElementById('ocText').value = '這是給甲的答案'; document.querySelector('[data-askans="q-F"]').click(); }); await run(200);
  const sw2 = await page.evaluate(() => document.getElementById('ocAnswering').textContent);
  ok(dialogs.some((x) => /輸入框的內容要改成回答「庚客戶」/.test(x)) && /甲客戶/.test(sw2) && !/庚客戶/.test(sw2), '換回答對象時輸入框有字會先問，不同意就維持原本那件');
  // 回的那件已關（後端回 ask_closed）：不改走一般對話、字放回、按「照一般對話送出」才送而且帶 noAsk
  CTRL.askClosed = true; const nS2 = CTRL.sends.length;
  await page.evaluate(() => document.getElementById('ocSend').click()); await run(1500);
  const cl = await page.evaluate(() => ({ txt: document.getElementById('ocText').value, note: document.getElementById('ocAnswering').innerText, btn: !!document.getElementById('ocAnsPlain') }));
  const afterBlocked = CTRL.sends.length;
  CTRL.askClosed = false; await page.evaluate(() => document.getElementById('ocAnsPlain').click()); await run(1500);
  const plain = CTRL.sends[CTRL.sends.length - 1];
  await page.evaluate(() => { document.querySelector('[data-askans="q-F"]').click(); document.getElementById('ocText').value = '給庚的答案'; }); await run(100);
  CTRL.askClosedOk = true; await page.evaluate(() => document.getElementById('ocSend').click()); await run(1500); CTRL.askClosedOk = false;
  const co = await page.evaluate(() => ({ txt: document.getElementById('ocText').value, note: document.getElementById('ocAnswering').innerText, bar: /正在回/.test(document.getElementById('ocAnswering').innerText) }));
  ok(co.txt === '給庚的答案' && /這件已經處理了/.test(co.note) && !co.bar, '後端回 ok 但搶不到那件（ask.closed）：當成沒回答成功，字留著、顯示那句');
  await page.evaluate(() => { const x = document.getElementById('ocAnsOk'); if (x) x.click(); document.getElementById('ocText').value = '這是給甲的答案'; document.querySelector('[data-askans="q-A"]').click(); }); await run(100);
  ok(CTRL.sends[nS2].askId === 'q-A' && afterBlocked === nS2 + 1 && cl.txt === '這是給甲的答案' && /已經處理/.test(cl.note) && cl.btn && plain.noAsk === true && !plain.askId && plain.text === '這是給甲的答案', '那件已關：字留在輸入框、不自己改走一般對話；按「照一般對話送出」才送並帶 noAsk');
  CTRL.extraMsgs = [{ id: '801', role: 'assistant', text: '你是在回答哪一位？', at: '2026-12-14T02:00:00Z', ask: { needPick: true, pickedAskId: 'q-F', choices: [{ askId: 'q-A', name: '甲客戶' }, { askId: 'q-F', name: '庚客戶' }] } },
    { id: '802', role: 'assistant', text: '你是在回答哪一位？', at: '2026-12-14T02:01:00Z', ask: { needPick: true, choices: [{ askId: 'q-A', name: '甲客戶' }, { askId: 'q-F', name: '庚客戶' }] } },
    { id: '803', role: 'user', text: '好', askId: 'q-A', at: '2026-12-14T02:02:00Z' },
    { id: '805', role: 'assistant', text: '你是在回答哪一位？', at: '2026-12-14T02:02:30Z', ask: { needPick: true, choices: [{ askId: 'q-A', name: '甲客戶' }, { askId: 'none', name: '都不是，我在講別的事' }] } },
    { id: '806', role: 'user', text: '另外一件', askId: 'q-Z', at: '2026-12-14T02:02:40Z' },
    { id: '804', role: 'assistant', text: '', at: '2026-12-14T02:03:00Z', ask: { id: 'q-Q', contactId: B, name: '乙客戶', questions: ['要報哪個方案？'], status: 'open' } }];
  await page.evaluate(() => document.getElementById('ocClose').click()); await run(300); await page.evaluate(() => yzOc.open()); await run(1500);
  const rp = await page.evaluate(() => ({ btns: document.querySelectorAll('[data-askpick]').length, picked: document.querySelectorAll('.oc-picked').length }));
  const qq = await page.evaluate(() => ({ btn: !!document.querySelector('[data-askans="q-Q"]'), txt: (document.querySelector('.oc-ask[data-askid="q-Q"]') || {}).innerText || '' }));
  ok(!qq.btn && /已處理/.test(qq.txt), '提問清單裡已經沒有的那件：卡片淡色寫已處理、不能再按回答');
  const p805 = await page.evaluate(() => { const u = document.querySelectorAll('.oc-pick-ask [data-askpick]'); return [].map.call(u, (b) => b.getAttribute('data-askpick')).join(','); });
  ok(p805 === 'q-A,none', 'needPick 沒選過：後面那句帶的編號不在這則選項裡就不算已選，選擇鈕照樣在（含「都不是」）');
  ok(rp.btns === 2 && rp.picked === 2, '重新讀取後已選過的選擇鈕不再長出來（後端記的已選、或之後已有帶編號的那句）');
  await page.evaluate(() => document.querySelector('.oc-pick-ask [data-askpick="none"]').click()); await run(1500);
  ok(CTRL.sends[CTRL.sends.length - 1].askId === 'none', '選「都不是，我在講別的事」：用同一句話帶 askId none 重送');
  CTRL.extraMsgs = [];
  let relS; CTRL.sendHold = new Promise((r) => { relS = r; }); CTRL.arounds = [];
  await page.evaluate(() => { document.getElementById('ocText').value = '先問一下'; document.getElementById('ocSend').click(); }); await run(300);
  await page.evaluate(() => yzOc.openAsk('q-Z', '900')); await run(500);
  const bz = await page.evaluate(() => ({ think: !!document.querySelector('#ocList .oc-think'), mine: /先問一下/.test(document.getElementById('ocList').innerText) }));
  const aroundDuring = CTRL.arounds.length;
  relS(); CTRL.sendHold = null; await run(1500);
  const bzAns = await page.evaluate(() => document.getElementById('ocAnswering').textContent);
  ok(bz.think && bz.mine && aroundDuring === 0 && CTRL.arounds.indexOf('900') >= 0 && !/正在回/.test(bzAns), '等回覆時跳到不在畫面上的那件：不換掉對話，回覆回來後才載入那一段');
  await page.evaluate(() => document.getElementById('ocClose').click()); await run(300);
  CTRL.askFail = true; await page.evaluate(() => yzOc.loadAsks()); await run(500);
  await page.evaluate(() => yzOc.openAsk('q-Y', '')); await run(1500);
  const af = await page.evaluate(() => document.getElementById('ocMsg').innerText);
  ok(/一時讀不到這件提問/.test(af) && !/已經處理/.test(af) && !!(await page.evaluate(() => document.getElementById('ocAskRetry'))), '提問清單讀失敗時不說已處理，照實說讀不到並給重試');
  CTRL.extraMsgs = [{ id: '804', role: 'assistant', text: '', at: '2026-12-14T02:03:00Z', ask: { id: 'q-Q', contactId: B, name: '乙客戶', questions: ['要報哪個方案？'], status: 'open' } }];
  await page.evaluate(() => document.getElementById('ocClose').click()); await run(300); await page.evaluate(() => yzOc.open()); await run(1500);
  const stale = await page.evaluate(() => ({ btn: !!document.querySelector('[data-askans="q-Q"]'), txt: (document.querySelector('.oc-ask[data-askid="q-Q"]') || {}).innerText || '' }));
  ok(stale.btn && !/已處理/.test(stale.txt), '這次打開後清單讀不到（過期）：不把清單外的那件說成已處理');
  CTRL.extraMsgs = []; CTRL.askFail = false; await page.evaluate(() => document.getElementById('ocClose').click()); await run(300);
  CTRL.nsOn = true; await page.evaluate(() => yzNs.open()); await run(1500);
  const nsT = await page.evaluate(() => { const b = document.getElementById('nsBody').innerText; return { ask: b.indexOf('客服有事想問你'), prev: b.indexOf('通知上顯示提問內容') }; });
  ok(nsT.ask >= 0 && nsT.prev > nsT.ask, '通知設定：有「客服有事想問你」，下面接「通知上顯示提問內容」（後端有欄位才顯示）');
  await page.evaluate(() => yzNs.close()); await run(300); CTRL.nsOn = false;
  // 第三次修正輪：清單已關那件時「再送一次」不動狀態、照一般對話送出空字不留狀態、等回覆保險收尾
  await page.evaluate(() => yzOc.open()); await run(1500);
  await page.evaluate(() => { document.querySelector('[data-askans="q-A"]').click(); document.getElementById('ocText').value = '甲的答案（會斷線）'; }); CTRL.sendAbort = true;
  await page.evaluate(() => document.getElementById('ocSend').click()); await run(96000);   // 斷線後先自動確認，確認完紀錄裡沒有這一句才給「再送一次」
  const hasRetry = await page.evaluate(() => !!document.querySelector('#ocList .oc-retry'));
  CTRL.noA = true; await page.evaluate(() => yzOc.loadAsks()); await run(800);
  const nR = CTRL.sends.length;
  await page.evaluate(() => { document.getElementById('ocText').value = ''; [].slice.call(document.querySelectorAll('#ocList .oc-retry')).pop().click(); }); await run(800);
  const rb = await page.evaluate(() => ({ btnOff: document.getElementById('ocSend').disabled, think: !!document.querySelector('#ocList .oc-think'), txt: document.getElementById('ocText').value, note: document.getElementById('ocAnswering').innerText, failedStill: /甲的答案（會斷線）/.test(document.getElementById('ocList').innerText) }));
  ok(hasRetry && CTRL.sends.length === nR && !rb.btnOff && !rb.think && rb.txt === '甲的答案（會斷線）' && /這件已經處理了，這句還沒送出/.test(rb.note) && rb.failedStill, '那件已關時按「再送一次」：沒送出、送出鍵沒停用、沒有思考泡泡、字放回輸入框、原本那則還在');
  const nX = CTRL.sends.length;
  await page.evaluate(() => { document.getElementById('ocText').value = '輸入框裡的新字'; [].slice.call(document.querySelectorAll('#ocList .oc-retry')).pop().click(); }); await run(800);
  const nb = await page.evaluate(() => ({ btn: !!document.getElementById('ocAnsPlain'), note: document.getElementById('ocAnswering').innerText, txt: document.getElementById('ocText').value }));
  ok(CTRL.sends.length === nX && !nb.btn && /原句是：「甲的答案（會斷線）」/.test(nb.note) && nb.txt === '輸入框裡的新字', '重送被擋而原句沒放回時：不給「照一般對話送出」（免得送出新字），提示列出原句，輸入框的新字不動');
  await page.evaluate(() => { document.getElementById('ocText').value = ''; [].slice.call(document.querySelectorAll('#ocList .oc-retry')).pop().click(); }); await run(800);
  await page.evaluate(() => { document.getElementById('ocText').value = ''; document.getElementById('ocAnsPlain').click(); }); await run(500);
  const nP = CTRL.sends.length;
  await page.evaluate(() => { document.querySelector('[data-askans="q-F"]').click(); document.getElementById('ocText').value = '庚的答案'; document.getElementById('ocSend').click(); }); await run(1500);
  const lastF = CTRL.sends[CTRL.sends.length - 1];
  ok(CTRL.sends.length === nP + 1 && lastF.askId === 'q-F' && !lastF.noAsk, '「照一般對話送出」在輸入框空的時候不送也不留狀態，之後回答別件照樣帶編號');
  CTRL.noA = false;
  await page.evaluate(() => { const of = window.fetch; window.__of2 = of; window.fetch = function (u, o) { try { if (JSON.parse(o.body).app.op === 'ownerChatSend') return new Promise(function () {}); } catch (e) {} return of.apply(this, arguments); }; });   // 連逾時中止都不回應的請求
  await page.evaluate(() => { document.getElementById('ocText').value = '這句會卡住'; document.getElementById('ocSend').click(); }); await run(1000);
  const stuck = await page.evaluate(() => document.getElementById('ocSend').disabled);
  await run(86000);
  const wd = await page.evaluate(() => ({ btnOff: document.getElementById('ocSend').disabled, think: !!document.querySelector('#ocList .oc-think'), txt: document.getElementById('ocList').innerText }));
  ok(stuck && !wd.btnOff && !wd.think && /連線中斷了，正在確認 AI 有沒有回覆/.test(wd.txt) && !/這句沒有送出/.test(wd.txt) && /看看有沒有回覆/.test(wd.txt), '等回覆超過時間沒結束：保險自動收尾，改走自動確認並留「看看有沒有回覆」');
  await run(60000);
  const wd2 = await page.evaluate(() => ({ chk: !!document.querySelector('#ocList .oc-chk'), txt: document.getElementById('ocList').innerText }));
  ok(!wd2.chk && /確認過了，對話紀錄裡沒有這一句/.test(wd2.txt), '保險收尾後的自動確認讀完：紀錄裡沒有這一句，說可以再送一次');
  await page.evaluate(() => { window.fetch = window.__of2; document.getElementById('ocClose').click(); }); await run(300);
  // 附件只有一份清單（Wayne 實案）：不在測試裡手動補畫，全部走真的按鈕與上傳
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const addPhotos = async (btnId, n) => { for (let k = 0; k < n; k++) { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate((b) => document.getElementById(b).click(), btnId)]); await fc.setFiles([{ name: 'p' + k + '.png', mimeType: 'image/png', buffer: PNG }]); await run(800); } };
  const until = async (pred, max = 20000) => { for (let t = 0; t < max; t += 250) { if (await pred()) return true; await run(250); } return !!(await pred()); };   // 輪詢到條件成立或逾時（假時鐘 20 秒）
  const thumbs2 = () => page.evaluate(() => ({ d: document.querySelectorAll('#att-draft .it').length, c: document.querySelectorAll('#att-compose .it').length, btn: (document.getElementById('btnSend') || {}).textContent || '' }));
  await page.evaluate(() => { if (window.yzSt && yzSt.isOpen()) yzSt.close(); }); await run(300);
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  CTRL.acceptDialogs = true; CTRL.attReqs = [];
  await page.evaluate((c) => openThread(c), F); await run(7000);
  await addPhotos('manualAtt', 2);
  const t1 = await thumbs2();
  ok(t1.d === 2 && t1.c === 0 && /（含 2 張照片）/.test(t1.btn), '有稿時用＋加的照片：縮圖在稿裡、送出鈕寫「含 2 張照片」');
  await page.evaluate(() => document.getElementById('btnReject').click()); await run(2500);
  const t1b = await thumbs2();
  const dl0 = dialogs.length;
  await page.evaluate(() => { document.getElementById('manualText').value = '照片給您'; document.getElementById('manualSend').click(); }); await run(2000);
  const rq1 = CTRL.attReqs.filter((x) => x.op === 'reply').pop() || {};
  ok(t1b.d === 0 && t1b.c === 2 && dialogs.slice(dl0).some((x) => /會一起送 2 張照片/.test(x)) && (rq1.attachments || []).length === 2, '稿被退回：輸入列看得到同樣兩張；按發送時確認框寫張數，送出的就是畫面上那兩張');
  ok(await page.evaluate(() => ATT.list.length === 0 && !document.querySelector('#att-draft .it, #att-compose .it')), '發送成功後清單與畫面都空');
  // 稿送出結果不明 → 判定已送到：清單空、不會再被發送帶走
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate((c) => openThread(c), A); await run(7000);
  await page.evaluate(() => { const m = document.getElementById('dmMenu'); if (m) m.classList.add('on'); }); await addPhotos('btnAtt', 1);
  CTRL.sendMode = 'unknown'; CTRL.attReqs = [];
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(5000);
  await run(8000);   // 結果不明的提示等背景重抓後才畫出來
  const u1 = await page.evaluate(() => ({ n: ATT.list.length, th: document.querySelectorAll('#att-draft .it, #att-compose .it').length, note: (document.getElementById('unsureNote') || {}).innerText || '' }));
  ok(((CTRL.attReqs[0] || {}).attachments || []).length === 1 && u1.n === 0 && u1.th === 0 && /這次含 1 張照片/.test(u1.note), '稿送出結果不明：照片不放回清單，結果不明提示寫這次含幾張');
  await page.evaluate(() => document.getElementById('unsDOk').click()); await run(1500);
  CTRL.attReqs = [];
  await page.evaluate(() => { document.getElementById('manualText').value = '再補一句'; document.getElementById('manualSend').click(); }); await run(2000);
  ok(await page.evaluate(() => ATT.list.length === 0 && !document.querySelector('#att-draft .it, #att-compose .it')) && ((CTRL.attReqs.filter((x) => x.op === 'reply').pop() || {}).attachments || []).length === 0, '之後判定已送到：清單空、畫面沒縮圖，再按發送不帶任何附件');
  // 結果不明 → 判定沒送出：照片回到清單與畫面
  await addPhotos('manualAtt', 2); CTRL.replyMode = 'unknown'; CTRL.attReqs = [];
  await page.evaluate(() => { document.getElementById('manualText').value = '這段會不明'; document.getElementById('manualSend').click(); }); await run(2000);
  const u2 = await page.evaluate(() => ATT.list.length);
  await page.evaluate(() => document.getElementById('unsMBack').click()); await run(500);
  const u3 = await page.evaluate(() => ({ n: ATT.list.length, th: document.querySelectorAll('#att-draft .it, #att-compose .it').length, msg: (document.getElementById('manualMsg') || {}).textContent || '' }));
  ok(u2 === 0 && u3.n === 0 && u3.th === 0 && /這次附的 2 張照片沒有放回，要附請重新附加/.test(u3.msg), '結果不明之後按「沒送到，貼回框裡」：只貼回文字，照片不自動帶回並寫明');
  CTRL.replyMode = ''; CTRL.sendMode = '';
  await page.evaluate(() => { ATT.list = []; }); await page.evaluate(() => document.getElementById('back').click()); await run(500);
  // 稿送出還在等時按底部發送：不會送第二次
  pend.id = 'AP-9'; await page.evaluate((c) => { OV.at = 0; openThread(c); }, A); await run(7000);
  let relW; CTRL.sendHold2 = new Promise((r) => { relW = r; }); CTRL.attReqs = [];
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(500);
  await page.evaluate(() => { document.getElementById('manualText').value = '第二顆'; document.getElementById('manualSend').click(); }); await run(500);
  const w2 = await page.evaluate(() => (document.getElementById('manualMsg') || {}).textContent || '');
  relW(); CTRL.sendHold2 = null; await run(2000);
  ok(CTRL.attReqs.length === 1 && CTRL.attReqs[0].op === 'send' && /上一則還在送/.test(w2), '稿送出還在等結果時按底部發送：不送第二次，提示上一則還在送');
  // 稿換新、擬稿中再變回有稿：縮圖一直看得到、張數不變
  pend.id = 'AP-10'; await page.evaluate((c) => { OV.at = 0; openThread(c); }, A);
  await until(() => page.evaluate(() => { const m = document.getElementById('manualSend'); return !!m && !m.disabled && !!document.getElementById('btnSend'); }));
  await addPhotos('manualAtt', 2); await until(async () => (await thumbs2()).d === 2);
  CTRL.drafting = A; await page.evaluate(() => { OV.at = 0; refreshAll(true); });   // 後台變成擬稿中（稿收掉、工作執行中），走 App 自己的重新整理
  const k1 = await until(async () => { const k = await thumbs2(); return k.d === 0 && k.c === 2 && !(await page.evaluate(() => !!document.getElementById('btnSend'))); });
  const k2 = await thumbs2();
  CTRL.drafting = null; await page.evaluate(() => { OV.at = 0; refreshAll(true); });   // 後台變回有稿
  await until(async () => { const k = await thumbs2(); return k.d === 2 && k.c === 0; });
  const k3 = await thumbs2();
  ok(k1 && k2.d === 0 && k2.c === 2 && k3.d === 2 && k3.c === 0, '稿區變成擬稿中再變回有稿：縮圖一直看得到（輸入列兩張→稿裡兩張）');
  await page.evaluate(() => { ATT.list = []; });
  // 主動聯繫：需求交出去後照片移出清單；稿自帶的照片不會再被清單重複送
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate((c) => openThread(c), B); await run(7000);
  await addPhotos('manualAtt', 1);
  CTRL.briefRun = { id: 'r-brief', status: 'error', error: 'model_error' };
  await page.evaluate(() => { document.getElementById('btnBrief').click(); document.getElementById('briefText').value = '提醒明天到場，附照片'; document.getElementById('briefSend').click(); }); await run(7000);
  const brF = await page.evaluate(() => ({ n: ATT.list.length, th: document.querySelectorAll('#att-draft .it, #att-compose .it').length, msg: document.getElementById('briefMsg').textContent }));
  ok(((CTRL.composeReqs || [])[0] || {}).attachments.length === 1 && brF.n === 1 && brF.th === 1 && /照片還在附件裡/.test(brF.msg), '主動聯繫擬稿失敗：照片留在清單與畫面，訊息寫明照片還在');
  CTRL.briefRun = { id: 'r-brief', status: 'ok', ap_id: 'AP-30' };
  await page.evaluate(() => document.getElementById('briefSend').click()); await run(7000);
  const brS = await page.evaluate(() => ({ n: ATT.list.length, th: document.querySelectorAll('#att-draft .it, #att-compose .it').length }));
  ok(brS.n === 0 && brS.th === 0, '主動聯繫擬稿確定成功：照片才移出清單');
  CTRL.briefRun = null;
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  pend.id = 'AP-21'; pend.images = ['https://example.test/dup.jpg']; await page.evaluate((c) => { OV.at = 0; openThread(c); }, A); await run(7000);
  CTRL.dupUrl = 'https://example.test/dup.jpg'; await addPhotos('manualAtt', 1); CTRL.dupUrl = '';
  CTRL.attReqs = []; await page.evaluate(() => document.getElementById('btnSend').click()); await run(2000);
  const dupN = await page.evaluate(() => ATT.list.length);
  ok(dupN === 0 && ((CTRL.attReqs[0] || {}).attachments || []).length === 0, '清單裡跟稿自帶照片相同的不再重複送');
  pend.images = [];
  // 結果回來前切到別位、而且確定失敗：照片存進那位自己的暫存，回來時放回
  pend.id = 'AP-22'; await page.evaluate((c) => { OV.at = 0; openThread(c); }, A); await run(7000);
  await addPhotos('manualAtt', 2);
  let relX; CTRL.sendHold2 = new Promise((r) => { relX = r; }); CTRL.sendFail = true;
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(500);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), B); await run(3000);
  relX(); CTRL.sendHold2 = null; await run(2000); CTRL.sendFail = false;
  const away = await page.evaluate((c) => ({ here: ATT.list.length, note: sessionStorage.getItem('yz_note:' + c) || '' }), A);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), A); await run(7000);
  const backA = await page.evaluate(() => ({ n: ATT.list.length, th: document.querySelectorAll('#att-draft .it, #att-compose .it').length }));
  ok(away.here === 0 && /2 張照片還在/.test(away.note) && backA.n === 2 && backA.th === 2, '已切走時確定失敗：照片不進別位的清單，留言寫明還在；回到那位時放回畫面');
  // 結果不明 → 確定沒送出：每次畫紅框都把照片放回（換人再回來也在），紅框寫張數；送出鈕字尾跟著清單
  CTRL.sendMode = 'unknown';
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(1000);
  const sfx = await page.evaluate(() => document.getElementById('btnSend') ? document.getElementById('btnSend').textContent : '');
  ok(!/（含/.test(sfx), '稿送出結果不明而稿還在：送出鈕不再寫含幾張（清單已空）');
  CTRL.sendMode = '';
  await run(8 * 60000);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), B); await run(3000);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), A); await run(9000);
  const ns2 = await page.evaluate(() => ({ txt: (document.getElementById('unsureNote') || {}).innerText || '', st: document.getElementById('unsureNote') ? document.getElementById('unsureNote').getAttribute('data-st') : '', n: ATT.list.length, th: document.querySelectorAll('#att-draft .it, #att-compose .it').length }));
  ok(ns2.st === 'notSent' && /這次含 2 張照片也沒有送出。再送一次只會送文字/.test(ns2.txt) && !/再送一次（含/.test(ns2.txt) && ns2.n === 0 && ns2.th === 0, '確定沒送出：照片不自動放回，紅框照實寫再送一次只會送文字');
  // 「再送一次」不帶紀錄裡的照片
  CTRL.attReqs = [];
  await page.evaluate(() => document.getElementById('unsDAgain').click()); await run(300);
  const hasBack = await page.evaluate(() => !!document.getElementById('unsDAttBack'));
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(3000);
  const rs = (CTRL.attReqs.filter((x) => x.op === 'send')[0]) || {};
  ok(hasBack, '按了「再送一次」後紅框換內容，「把照片放回附件」照樣在');
  ok(rs.op === 'send' && (rs.attachments || []).length === 0 && await page.evaluate(() => ATT.list.length === 0), '「再送一次」送出時不帶紀錄裡的照片');
  await page.evaluate((c) => { ATT.list = []; localStorage.removeItem('yz_unsure:' + c); }, A);
  // 「把照片放回附件」只在確定沒送出時出現，按了放回一次、再按沒有第二次
  pend.id = 'AP-23'; await page.evaluate((c) => { OV.at = 0; document.getElementById('back').click(); }); await run(300);
  await page.evaluate((c) => openThread(c), A); await run(7000);
  await addPhotos('manualAtt', 2); CTRL.sendMode = 'unknown';
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(9000); CTRL.sendMode = '';
  const pb0 = await page.evaluate(() => ({ st: document.getElementById('unsureNote') ? document.getElementById('unsureNote').getAttribute('data-st') : '', btn: !!document.getElementById('unsDAttBack') }));
  await run(8 * 60000);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), A); await run(9000);
  const pb1 = await page.evaluate(() => ({ st: document.getElementById('unsureNote') ? document.getElementById('unsureNote').getAttribute('data-st') : '', btn: !!document.getElementById('unsDAttBack') }));
  await page.evaluate(() => document.getElementById('unsDAttBack').click()); await run(300);
  const pb2 = await page.evaluate(() => ({ n: ATT.list.length, btn: !!document.getElementById('unsDAttBack') }));
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), A); await run(9000);
  const pb3 = await page.evaluate(() => ({ n: ATT.list.length, btn: !!document.getElementById('unsDAttBack') }));
  ok(pb0.st !== 'notSent' && !pb0.btn && pb1.st === 'notSent' && pb1.btn && pb2.n === 2 && !pb2.btn && !pb3.btn && pb3.n === 0, '「把照片放回附件」只在確定沒送出時出現；按了放回一次，之後不會再出現或再放回');
  await page.evaluate((c) => { ATT.list = []; localStorage.removeItem('yz_unsure:' + c); }, A);
  // 擋件情境：帶照片送出逾時 → 直接再按稿的送出 → 後台回先前已送出 → 清單裡沒有第一次那批 → 下一則手動回覆不帶照片
  pend.id = 'AP-24'; await page.evaluate(() => { OV.at = 0; document.getElementById('back').click(); }); await run(300);
  await page.evaluate((c) => openThread(c), A); await run(7000);
  await addPhotos('manualAtt', 2); CTRL.sendMode = 'unknown';
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(9000);
  CTRL.sendMode = 'bad'; CTRL.attReqs = [];
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(3000); CTRL.sendMode = '';
  const bs2 = ((CTRL.attReqs.filter((x) => x.op === 'send')[0]) || {}).attachments || [];
  const left = await page.evaluate(() => ATT.list.length);
  CTRL.attReqs = [];
  await page.evaluate(() => { document.getElementById('manualText').value = '下一則'; document.getElementById('manualSend').click(); }); await run(2000);
  const nx = (CTRL.attReqs.filter((x) => x.op === 'reply').pop() || {});
  ok(bs2.length === 0 && left === 0 && nx.op === 'reply' && (nx.attachments || []).length === 0, '擋件情境：逾時後直接再按送出、後台回先前已送出：第一次那批不會回到清單，下一則不帶照片');
  await page.evaluate((c) => { ATT.list = []; localStorage.removeItem('yz_unsure:' + c); }, A);
  CTRL.acceptDialogs = false;
  const thumbs = [...html.matchAll(/render\/image\/public\/'\) \+ '\?width=\d+([^']*)'/g)];
  ok(thumbs.length >= 2 && thumbs.every((m) => /&resize=contain/.test(m[1])) && !/\.att \.it img\{[^}]*object-fit:cover/.test(html), '自己組的縮圖網址都帶 resize=contain（照片不裁切），附件縮圖不用 cover');
  // 加號面板的「預定時間」：展開的時間列緊接在按鈕下、在面板可見範圍內，游標在時間欄；填了時間按鈕寫出時間、收合不清掉
  await page.evaluate(() => { if (window.yzSt && yzSt.isOpen()) yzSt.close(); }); await run(300);
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate((c) => openThread(c), EB); await run(7000);
  await page.evaluate(() => document.getElementById('composePlus').click()); await run(200);
  const mw = await page.evaluate(() => { document.getElementById('manualWhen').click(); const p = document.getElementById('composePanel').getBoundingClientRect(), w = document.getElementById('manualWhenBox').getBoundingClientRect(); return { inView: w.height > 0 && w.top >= p.top - 1 && w.bottom <= p.bottom + 1, focus: document.activeElement && document.activeElement.id, next: document.getElementById('manualWhen').nextElementSibling.id }; });
  const mw2 = await page.evaluate(() => { const a = document.getElementById('manualAt'); a.value = '2026-12-16T10:00'; a.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('manualWhen').click(); return { label: document.getElementById('manualWhen').textContent, val: a.value, on: document.getElementById('manualWhenBox').classList.contains('on') }; });
  ok(mw.inView && mw.focus === 'manualAt' && mw.next === 'manualWhenBox' && mw2.label === '預定 2026-12-16 10:00' && mw2.val === '2026-12-16T10:00' && !mw2.on, '按預定時間後時間列在面板可見範圍內、游標在時間欄；收合不清掉時間，按鈕寫出所選時間');
  await page.evaluate(() => { const a = document.getElementById('manualAt'); a.value = ''; a.dispatchEvent(new Event('input', { bubbles: true })); });
  const svBox = await page.evaluate(() => { const r = (id) => { const p = document.getElementById('composePanel').getBoundingClientRect(), e = document.getElementById(id).getBoundingClientRect(); return e.height > 0 && e.top >= p.top - 1 && e.bottom <= p.bottom + 1; }; document.getElementById('btnSelf2').click(); const a = r('selfBox2'); document.getElementById('selfCancel2').click(); document.getElementById('btnBrief').click(); const b = r('briefBox'); document.getElementById('briefCancel').click(); return a && b; });
  ok(svBox, '補記與主動聯繫的框展開時捲到面板看得到的地方');
  // 加號面板一定關得掉（2026-12-17）：還原草稿時只有裡面的框是展開的，面板本身沒有記號，以前按加號收不起來
  const shut = await page.evaluate(() => {
    const p = document.getElementById('composePanel'), plus = document.getElementById('composePlus'), bb = document.getElementById('briefBox'), bt = document.getElementById('briefText');
    const shown = () => getComputedStyle(p).display !== 'none';
    p.classList.remove('on'); bb.classList.add('on'); bt.value = '還原回來的需求';
    const before = shown(); plus.click();
    const o = { before, afterPlus: shown(), boxOff: !bb.classList.contains('on'), kept: bt.value, dot: plus.classList.contains('has') };
    plus.click(); o.reopen = shown(); bb.classList.add('on'); p.classList.remove('on');
    o.back = window.yzV2.back(); o.afterBack = shown();
    bt.value = ''; plus.click(); plus.click(); o.dotOff = !plus.classList.contains('has'); o.end = shown();
    return o;
  });
  const shutMsg = await page.evaluate(async () => {
    const p = document.getElementById('composePanel'), bb = document.getElementById('briefBox'), bm = document.getElementById('briefMsg'), shown = () => getComputedStyle(p).display !== 'none';
    const tick = () => new Promise((r) => setTimeout(r, 30));
    bm.textContent = '客服擬稿中，好了會自己出現在對話最下面'; await tick(); const quiet = !shown();
    bm.textContent = '沒有擬出來：測試'; await tick(); const o = { quiet, opened: shown() && bb.classList.contains('on') };
    bm.textContent = ''; document.getElementById('composePlus').click(); o.end = shown();
    document.getElementById('back').click(); await tick(); o.listBack = document.getElementById('manualBox').cpShown();
    return o;
  });
  ok(shutMsg.quiet && shutMsg.opened && !shutMsg.end && shutMsg.listBack === false, '加號面板收起來後：擬稿進行中不打擾，擬稿失敗的訊息會自己把框打開；回到清單時不算面板還開著');
  await page.evaluate((c) => openThread(c), EB); await run(7000);
  ok(shut.before && !shut.afterPlus && shut.boxOff && shut.kept === '還原回來的需求' && shut.dot && shut.reopen && shut.back === true && !shut.afterBack && shut.dotOff && !shut.end, '加號面板：裡面有展開的框時按加號與返回鍵都收得起來，打的字留著、加號亮小圓點，再按可打開');
  // 程式回填與清空時間後：按鈕文字、加號小圓點、時間欄的值三者一致
  await page.evaluate(() => { const a = document.getElementById('manualAt'); a.value = '2026-12-16T15:30'; a.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('manualWhen').click(); });   // 填好再收起
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate((c) => openThread(c), B); await run(3000);
  await page.evaluate(() => document.getElementById('back').click()); await run(500);
  await page.evaluate((c) => openThread(c), EB); await run(7000);
  const rs6 = await page.evaluate(() => ({ v: document.getElementById('manualAt').value, label: document.getElementById('manualWhen').textContent, dot: document.getElementById('composePlus').classList.contains('has') }));
  ok(rs6.v === '2026-12-16T15:30' && rs6.label === '預定 2026-12-16 15:30' && rs6.dot, '草稿還原時間後：按鈕寫出時間、加號小圓點亮');
  CTRL.acceptDialogs = true;
  await page.evaluate(() => { document.getElementById('manualText').value = '明天下午見'; document.getElementById('manualSend').click(); }); await run(2500);
  CTRL.acceptDialogs = false;
  const cl6 = await page.evaluate(() => ({ v: document.getElementById('manualAt').value, label: document.getElementById('manualWhen').textContent, dot: document.getElementById('composePlus').classList.contains('has') }));
  ok(cl6.v === '' && cl6.label === '預定時間' && !cl6.dot, '送出成功清空時間後：按鈕回到「預定時間」、小圓點熄掉');
  // 送出鎖每位客戶一把（AN-3673）：A 送出中切到 B 照樣能送、附件不串；同時最多 3 則；離開後沒送出與結果不明留在常駐列、不自動重送
  const sendsOf = (op, cid) => (CTRL.seen || []).filter((x) => x.op === op && x.contactId === cid);
  await page.evaluate(() => { if (window.yzSt && yzSt.isOpen()) yzSt.close(); document.getElementById('back').click(); }); await run(500);
  pend.id = 'AP-41'; await page.evaluate((c) => { OV.at = 0; openThread(c); }, A); await run(7000);
  await addPhotos('manualAtt', 2);
  let relA; CTRL.sendHold2 = new Promise((r) => { relA = r; }); let relR; CTRL.replyHold = new Promise((r) => { relR = r; }); CTRL.seen = []; CTRL.acceptDialogs = true;
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(500);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), B); await run(5000);
  const bList = await page.evaluate(() => ATT.list.length);
  await page.evaluate(() => { document.getElementById('manualText').value = '純文字給乙'; document.getElementById('manualSend').click(); }); await run(500);
  const aReq = sendsOf('send', A)[0] || {}, bReq = sendsOf('reply', B)[0] || {};
  ok(aReq.op === 'send' && bReq.op === 'reply', 'A 送出中切到 B 再送：兩則都立刻發出請求');
  ok(bList === 0 && (bReq.attachments || []).length === 0 && (aReq.attachments || []).length === 2, 'A 帶照片送出中、B 送純文字：B 的請求不含任何附件，A 的兩張只在 A 那則');
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), EK); await run(5000);
  await page.evaluate(() => { document.getElementById('manualText').value = '第三則'; document.getElementById('manualSend').click(); }); await run(500);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), EB); await run(5000);
  const n4 = CTRL.seen.length;
  await page.evaluate(() => { document.getElementById('manualText').value = '第四則'; document.getElementById('manualSend').click(); }); await run(500);
  const m4 = await page.evaluate(() => document.getElementById('manualMsg').textContent);
  ok(n4 === 3 && CTRL.seen.length === 3 && /有 3 則正在送，等一則出來再送/.test(m4), '同時已有 3 則在送：第 4 則不送並提示');
  const barOpen = async () => { await page.evaluate(() => { const t = document.querySelector('#sendBar:not(.open) [data-sbtog]'); if (t) t.click(); }); await run(300); };
  const barAll = async () => { await barOpen(); return page.evaluate(() => document.getElementById('sendBar').innerText); };
  const barClear = async () => { await barOpen(); await page.evaluate(() => { for (let k = 0; k < 50; k++) { const b = document.querySelector('#sendBar [data-sbx]'); if (!b) break; b.click(); } }); await run(500); };
  const sum3 = await page.evaluate(() => document.getElementById('sendBar').innerText);
  await barOpen();
  const run3 = await page.evaluate(() => [].filter.call(document.querySelectorAll('#sendBar .sb-row.run'), (x) => x.offsetParent !== null).length);
  await page.evaluate(() => { const t = document.querySelector('#sendBar.open [data-sbtog]'); if (t) t.click(); });
  ok(/3 則送出中/.test(sum3) && !/正在送給/.test(sum3), '超過 2 列收合成一行（3 則送出中），點開才看到每一則');
  CTRL.sendFail = true; CTRL.replyMode = 'unknown'; relA(); relR(); CTRL.sendHold2 = null; CTRL.replyHold = null; await run(3000); CTRL.sendFail = false; CTRL.replyMode = '';
  const nAfter = CTRL.seen.length; await run(30000);
  const barSum = await page.evaluate(() => document.getElementById('sendBar').innerText);
  const bar = await barAll();
  ok(/有 \d+ 則要處理/.test(barSum) && !/正在送給|結果不明：/.test(barSum), '收合時只寫一行「有 N 則要處理」：' + barSum.replace(/\s+/g, ' ').slice(0, 40));
  ok(run3 === 3 && /沒送出/.test(bar) && /結果不明/.test(bar) && CTRL.seen.length === nAfter && sendsOf('send', A).length === 1 && sendsOf('reply', B).length === 1, '常駐列列出送出中 3 則；離開後沒送出與結果不明留在列上，30 秒後也沒有自動重送');
  await barClear();
  await page.evaluate((c) => { localStorage.removeItem('yz_unsure:' + c[0]); localStorage.removeItem('yz_unsure:' + c[1]); localStorage.removeItem('yz_unsure:' + c[2]); }, [A, B, EK]);
  // 結果列修正輪：先前已送出不寫沒送出、照片部分送出要按知道了、要處理的一律保留、重新載入轉結果不明、結果列佔位
  // 這段都等條件成立再檢查（輪詢到成立或逾時），不靠固定毫秒數：機器忙時回應晚到也不會誤判
  const shotDir = process.env.SHOT_DIR || '';
  const logOf = (pg) => (pg || page).evaluate(() => JSON.parse(localStorage.getItem('yz_send_log') || '[]'));
  const noRun = () => until(async () => !(await logOf()).some((x) => x.state === 'run'));
  const nSeen = (op, cid) => (CTRL.seen || []).filter((x) => x.op === op && x.contactId === cid).length;
  const openAt = async (cid, draft) => { await page.evaluate(() => { const b = document.getElementById('back'); if (document.body.classList.contains('view-thread')) b.click(); }); await page.evaluate((c) => { OV.at = 0; openThread(c); }, cid); return until(() => page.evaluate((o) => { const m = document.getElementById('manualSend'); return cur === o.c && !!m && !m.disabled && (!o.d || !!document.getElementById('btnSend')); }, { c: cid, d: !!draft })); };
  pend.id = 'AP-43'; ok(await openAt(A, true), '甲的稿載入完成');
  let relP; CTRL.sendHold2 = new Promise((r) => { relP = r; }); CTRL.acceptDialogs = true;
  let s0 = nSeen('send', A); await page.evaluate(() => document.getElementById('btnSend').click()); await until(() => nSeen('send', A) > s0);
  await openAt(B);
  CTRL.sendMode = 'bad'; relP(); CTRL.sendHold2 = null; await noRun(); CTRL.sendMode = '';
  const pr1 = await barAll(), pr1n = await page.evaluate(() => document.querySelectorAll('#sendBar .sb-row.prior [data-sbx]').length);
  ok(/先前已送出或排好/.test(pr1) && /這次沒有再送一次，請看對話紀錄，不要補發/.test(pr1) && !/沒送出/.test(pr1) && pr1n === 1, '已切走時後台回狀態已核可：結果列寫「先前已送出或排好」、要按知道了，不寫沒送出');
  await run(30000);
  ok(/先前已送出或排好/.test(await barAll()), '先前已送出或排好的那列 30 秒後還在，等他按知道了');
  await barClear();
  pend.id = 'AP-44'; await openAt(A, true);
  CTRL.sendMode = 'bad'; s0 = nSeen('send', A); await page.evaluate(() => document.getElementById('btnSend').click()); await until(() => nSeen('send', A) > s0); await noRun();
  await until(() => page.evaluate(() => /先前已經送出或排好/.test((document.getElementById('pendMsg') || {}).textContent || ''))); CTRL.sendMode = '';
  const pr2 = await barAll(), pm2 = await page.evaluate(() => document.getElementById('pendMsg').textContent), pr2n = await page.evaluate(() => document.querySelectorAll('#sendBar .sb-row.prior').length);
  ok(!/沒送出/.test(pr2) && pr2n === 1 && /先前已經送出或排好/.test(pm2), '還在那位時：稿區與結果列都寫先前已送出或排好（說法一致），不寫沒送出');
  await barClear();
  pend.id = 'AP-45'; await openAt(A, true);
  CTRL.sendHold2 = new Promise((r) => { relP = r; });
  s0 = nSeen('send', A); await page.evaluate(() => document.getElementById('btnSend').click()); await until(() => nSeen('send', A) > s0);
  await openAt(B);
  CTRL.sendMode = 'bad2'; relP(); CTRL.sendHold2 = null; await noRun(); CTRL.sendMode = '';
  const pr3 = await barAll();
  ok(/結果不明/.test(pr3) && !/沒送出/.test(pr3), '其他狀態不對（已退回）：結果列寫結果不明，不寫沒送出');
  await barClear();
  // 照片部分送出：要按知道了，不寫沒送出
  await addPhotos('manualAtt', 2); await until(() => page.evaluate(() => ATT.list.length === 2)); CTRL.replyMode = 'partial';
  s0 = nSeen('reply', B); await page.evaluate(() => { document.getElementById('manualText').value = '附照片給乙'; document.getElementById('manualSend').click(); }); await until(() => nSeen('reply', B) > s0); await noRun(); CTRL.replyMode = '';
  await run(30000);
  const pt = await barAll();
  ok(/照片可能沒有全部送到/.test(pt) && /文字已送出；照片確認送到 1／2 張/.test(pt) && !/沒送出/.test(pt) && !/已送出給/.test(pt), '照片部分送出：列上寫文字已送出、照片確認送到 1／2 張，30 秒後還在，不寫沒送出、也不當成單純已送出');
  await barClear();
  // 保留：1 則結果不明之後再成功送 25 則，結果不明那列還在
  CTRL.replyMode = 'unknown';
  s0 = nSeen('reply', B); await page.evaluate(() => { document.getElementById('manualText').value = '不明的一則'; document.getElementById('manualSend').click(); }); await until(() => nSeen('reply', B) > s0); await noRun(); CTRL.replyMode = '';
  await openAt(EK);
  const seen0 = CTRL.seen.length;
  for (let i = 0; i < 25; i++) { const k0 = nSeen('reply', EK); await page.evaluate((k) => { document.getElementById('manualText').value = '第 ' + k + ' 則好的'; document.getElementById('manualSend').click(); }, i); await until(() => nSeen('reply', EK) > k0); await noRun(); }
  const kept = await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('yz_send_log') || '[]'); return { unsure: a.filter((x) => x.state === 'unsure').length, n: a.length }; });
  ok(CTRL.seen.length - seen0 === 25 && kept.unsure === 1 && kept.n <= 21 && /結果不明/.test(await barAll()), '1 則結果不明之後成功送 25 則：結果不明那列還在（共存 ' + kept.n + ' 筆）');
  await barClear();
  // 另一個畫面或重新載入：別次頁面留下的送出中轉成結果不明，不會自動重送
  let relQ; CTRL.replyHold = new Promise((r) => { relQ = r; });
  s0 = nSeen('reply', EK); await page.evaluate(() => { document.getElementById('manualText').value = '重新載入那則'; document.getElementById('manualSend').click(); }); await until(() => nSeen('reply', EK) > s0);
  const seenR = CTRL.seen.length;
  const page2 = await ctx.newPage(); page2.on('dialog', (d) => d.dismiss()); page2.on('pageerror', (e) => errs.push(String(e)));
  await page2.goto(PAGE);
  const p2bar = () => page2.evaluate(() => document.getElementById('sendBar') ? document.getElementById('sendBar').innerText : '');
  await until(async () => /結果不明/.test(await p2bar()));
  const rl = await p2bar();
  ok(/結果不明/.test(rl) && /這則是在另一個畫面或重新載入前送出的，結果不明，請看對話紀錄再決定，不會自動重送/.test(rl) && !/正在送給/.test(rl) && !/沒送出/.test(rl) && CTRL.seen.length === seenR, '另一個畫面或重新載入後：上次頁面的送出中變成結果不明，不會自動重送');
  await page2.close(); relQ(); CTRL.replyHold = null; await noRun();
  await barClear();
  // 佔位：結果列把清單與對話往下推，不蓋住內容；超過 2 列收合成一行
  CTRL.replyMode = 'unknown';
  for (const c of [EK, EB, B]) { await openAt(c); const k0 = nSeen('reply', c); await page.evaluate(() => { document.getElementById('manualText').value = '佔位測試'; document.getElementById('manualSend').click(); }); await until(() => nSeen('reply', c) > k0); await noRun(); }
  CTRL.replyMode = '';
  await page.evaluate(() => document.getElementById('back').click());
  const lyList = () => page.evaluate(() => { const b = document.getElementById('sendBar').getBoundingClientRect(), w = document.querySelector('.wrap').getBoundingClientRect(); return { vis: b.height > 0, below: w.top >= b.bottom - 1, txt: document.getElementById('sendBar').innerText, pos: getComputedStyle(document.getElementById('sendBar')).position }; });
  await until(async () => { const l = await lyList(); return l.vis && /有 3 則要處理/.test(l.txt); });
  const ly1 = await lyList();
  if (shotDir) await page.screenshot({ path: shotDir + '/after-412x915-sendbar-list.png' });
  await openAt(EK);
  const lyTh = () => page.evaluate(() => { const b = document.getElementById('sendBar').getBoundingClientRect(), s = document.getElementById('tcScroll').getBoundingClientRect(), t = document.querySelector('.tc-top .tc-cap').getBoundingClientRect(); return { vis: b.height > 0, inCard: document.getElementById('sendBar').parentNode === document.querySelector('.threadcard'), below: s.top >= b.bottom - 1, head: b.top >= t.bottom - 1 }; });
  await until(async () => (await lyTh()).inCard);
  const ly2 = await lyTh();
  if (shotDir) await page.screenshot({ path: shotDir + '/after-412x915-sendbar-thread.png' });
  await barOpen();
  if (shotDir) await page.screenshot({ path: shotDir + '/after-412x915-sendbar-thread-open.png' });
  ok(ly1.vis && ly1.below && ly1.pos === 'static' && /有 3 則要處理/.test(ly1.txt) && ly2.vis && ly2.inCard && ly2.below && ly2.head, '結果列佔位：清單畫面在清單上方、對話畫面在標題下對話上方，都不蓋住內容；3 列收合成「有 3 則要處理」');
  await barClear();
  await page.evaluate((cs) => { cs.forEach((x) => localStorage.removeItem('yz_unsure:' + x)); }, [A, B, EK, EB]);
  // 夜間確認每一則都會問（稿與底部發送各一則）
  await page.clock.setSystemTime(new Date('2026-12-15T22:30:00+08:00')); CTRL.quiet = true; await page.evaluate(() => document.getElementById('back').click()); await run(500);
  pend.id = 'AP-42'; await page.evaluate((c) => { OV.at = 0; openThread(c); }, A); await run(7000);
  const d0 = dialogs.length;
  await page.evaluate(() => document.getElementById('btnSend').click()); await run(2000);
  await page.evaluate(() => document.getElementById('back').click()); await run(300);
  await page.evaluate((c) => openThread(c), B); await run(5000);
  await page.evaluate(() => { document.getElementById('manualText').value = '晚上的一則'; document.getElementById('manualSend').click(); }); await run(2000);
  const nd = dialogs.slice(d0).filter((x) => /靜默時段/.test(x)).length;
  ok(nd >= 2, '夜間 21 到 09：稿與底部發送每一則都問靜默時段（共問了 ' + nd + ' 次）');
  CTRL.quiet = false; CTRL.acceptDialogs = false;
  // 後端新接口還沒上線：設定頁成效寫還沒有資料、不顯示 0
  await page.evaluate(() => document.getElementById('stOpen2').click()); await run(2000);
  const st = await page.evaluate(() => document.getElementById('stStats').innerText);
  ok(st.trim() === '還沒有資料', '成效拿不到時寫「還沒有資料」');
  ok(!errs.length, '沒有頁面例外' + (errs.length ? '：' + errs[0] : ''));
  await browser.close();
  console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
