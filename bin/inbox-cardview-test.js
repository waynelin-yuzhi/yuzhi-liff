// 收件匣對話裡點開我方卡片看內容（2026-12-28）：引擎在對得回文件的卡片帶 open: 1，點「看內容」走既有讀對話請求多帶 open，回 opened 畫在頁內彈層
// 用法：node bin/inbox-cardview-test.js [inbox/index.html]
// 需要 playwright-core 與本機 Chrome；路徑可用 PW_CORE、CHROME_PATH 指定。BASE_REF 指定修改前的版本（預設下面那筆），拿來比「沒有 open 的卡片畫面一個字都不變」與新增字串
const fs = require('fs'), path = require('path'), cp = require('child_process'), vm = require('vm');
const file = process.argv[2] || path.join(__dirname, '..', 'inbox', 'index.html');
const html = fs.readFileSync(file, 'utf8');
const BASE_REF = process.env.BASE_REF || '348f2f8';
let baseHtml = null; try { baseHtml = cp.execFileSync('git', ['show', BASE_REF + ':inbox/index.html'], { cwd: path.join(__dirname, '..'), maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'); } catch (e) {}
let fail = 0; const ok = (c, msg) => { if (c) console.log('✓', msg); else { fail++; console.log('✗', msg); } };

// 一、靜態檢查
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
let parseOk = true; scripts.forEach((s, i) => { try { new vm.Script(s); } catch (e) { parseOk = false; ok(false, 'script #' + i + ' 解析失敗：' + e.message); } });
ok(parseOk, '每段 script 都能解析（' + scripts.length + ' 段）');
const cvJs = scripts.find((s) => /window\.yzCv\s*=/.test(s)) || '';
ok(!!cvJs, '彈層有自己一段腳本，對外只露 window.yzCv');
ok(/window\.yzCv\s*=\s*\{\s*isOpen:\s*isOpen,\s*hide:\s*hide\s*\}/.test(cvJs), 'yzCv 只有 isOpen 與 hide');
ok(/api\(\{ inbox: \{ op: 'thread', contactId: S\.cid, limit: 1, open: S\.mid \} \}, true\)/.test(cvJs), '點開走既有讀對話請求（inbox、thread），多帶 open，安靜模式');
ok(!/localStorage|sessionStorage/.test(cvJs), '彈層腳本不碰 localStorage、sessionStorage');
ok(/history\.pushState\(\{ cardView: 1 \}, ''\)/.test(cvJs) && (cvJs.match(/pushState|replaceState/g) || []).length === 1, 'history 狀態只放一個旗標');
ok(/referrerpolicy', 'no-referrer'/.test(cvJs), 'iframe 帶 referrerpolicy=no-referrer');
const back = html.slice(html.indexOf("APP.addListener('backButton'"), html.indexOf("APP.addListener('backButton'") + 900);
ok(/imgZoomBox[\s\S]*history\.back\(\); return; \}\n\s*if \(window\.yzCv && yzCv\.isOpen\(\)\) \{ history\.back\(\); return; \}/.test(back), 'App 殼返回鍵：照片放大之後就是卡片彈層');
ok(/objClose\(\); actClose\(\); if \(window\.yzCv\) yzCv\.hide\(\);/.test(html.slice(html.indexOf('function openThread('), html.indexOf('function openThread(') + 3000)), '換客戶時收掉彈層');
ok(/getElementById\('back'\)\.onclick = function \(\) \{ qrAbort\(\); objClose\(\); actClose\(\); if \(window\.yzCv\) yzCv\.hide\(\);/.test(html), '回清單時收掉彈層');
ok(/var HOSTS = \{[^}]*file: \['drive\.google\.com'\]/.test(html), 'Google 主機白名單多一個 file 種類（雲端硬碟檢視主機）');
ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(cvJs), '彈層腳本沒有 emoji');
const cvCss = (html.match(/^#cardViewBox[^\n]*$|^\.cv-[^\n]*$/gm) || []).join('\n');
ok(cvCss.length > 0 && !/box-shadow|--shadow/.test(cvCss), '彈層樣式沒有陰影');
ok(!/settings\.cardView/.test(html), '頁面裡沒有後台設定鍵名');
{
  let dv = ''; try { dv = fs.readFileSync(path.join(__dirname, '..', 'doc-view.html'), 'utf8'); } catch (e) {}
  const dvJs = [...dv.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const keys = [...new Set((dvJs.match(/qs\.get\('([^']+)'\)/g) || []).map((x) => x.slice(8, -2)))].sort().join();
  ok(!!dv && !/<script[^>]*\bsrc=/.test(dv) && keys === 'id,k' && !/fetch|XMLHttpRequest|sendBeacon|script\.run|WebSocket|navigator\.|document\.cookie|localStorage|sessionStorage/.test(dvJs), '文件檢視頁在站台根目錄、只吃 id 與 k、沒有任何回報後台的呼叫（' + keys + '）');
}
if (baseHtml) {
  const lits = (h) => new Set(h.match(/https?:\/\/[^'"\s)<>]+/g) || []);
  const hostStr = (h) => new Set(h.match(/'[a-z0-9-]+(\.[a-z0-9-]+)+\.(com|net|io|co|tw|app|dev|test)'/g) || []);
  const b0 = lits(baseHtml), n0 = [...lits(html)].filter((x) => !b0.has(x));
  ok(!n0.length, '沒有新增任何寫死的 https 網址' + (n0.length ? '：' + n0.join('、') : ''));
  const bh = hostStr(baseHtml), nh = [...hostStr(html)].filter((x) => !bh.has(x));
  ok(nh.length === 1 && nh[0] === "'drive.google.com'", '新增的主機字串只有雲端硬碟檢視主機（' + nh.join('、') + '）');
  const cnt = (h, re) => (h.match(re) || []).length;
  ok(cnt(html, /script\.google\.com/g) === cnt(baseHtml, /script\.google\.com/g), '沒有新增舊系統網址');
  const ops = (h) => new Set(h.match(/\bop: '[A-Za-z]+'/g) || []);
  const bo = ops(baseHtml), no = [...ops(html)].filter((x) => !bo.has(x));
  ok(!no.length, '沒有新增動作名' + (no.length ? '：' + no.join('、') : ''));
  const calls = cvJs.match(/api\(\{[^\n]*?\}\s*\}/g) || [];
  const ck = calls.map((c) => (c.match(/\b[a-zA-Z]+(?=: )/g) || []).join());
  ok(calls.length === 1 && ck[0] === 'inbox,op,contactId,limit,open', '彈層只發一種請求，欄位是 inbox、op、contactId、limit、open（' + ck.join(' / ') + '）');
} else console.log('（讀不到修改前的版本 ' + BASE_REF + '，略過與修改前比對）');

// 二、瀏覽器
let chromium; try { chromium = require(process.env.PW_CORE || 'playwright-core').chromium; } catch (e) { chromium = require(path.join(require('os').homedir(), 'yuzhi-inbox-app/node_modules/playwright-core')).chromium; }
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://example.test', PAGE = ORIGIN + '/inbox/index.html';
const A = 'U' + '1'.padStart(32, '0'), B = 'U' + '2'.padStart(32, '0');
const FID = 'AbCdEfGhIj0123456789', FID2 = 'ZyXwVuTsRq9876543210';
const FRAME = ORIGIN + '/doc-view.html?id=' + FID, FRAME2 = ORIGIN + '/doc-view.html?id=' + FID2;
const EXT = 'https://drive.google.com/file/d/' + FID + '/view';
const T0 = Date.now(), ts = (m) => new Date(T0 - m * 60000 + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
let WITH_OPEN = true;
const msgsFor = (cid) => [
  { id: '100', ts: ts(60), direction: 'in', kind: 'text', text: '請問報價', side: 'in', senderName: '' },
  { id: '201', ts: ts(50), direction: 'out', kind: 'card', text: '[卡片] 報價單 Q-0001（測試案）', side: 'out', senderName: '', ...(WITH_OPEN ? { open: 1 } : {}) },
  { id: '202', ts: ts(40), direction: 'out', kind: 'card', text: '[卡片] 停車資訊', side: 'out', senderName: '' },
  { id: '103', ts: ts(30), direction: 'in', kind: 'text', text: '收到 ' + cid.slice(-1), side: 'in', senderName: '' },
];
const contacts = [A, B].map((c, i) => ({ contactId: c, name: i ? '乙客戶' : '甲客戶', type: 'user', clientId: 'C-' + (i + 1), role: '客戶', isEmp: false, lastTs: ts(30), lastDirection: 'in', lastText: '收到', awaitingReply: false, manual: false, tags: [] }));
const thread = (cid) => ({ ok: true, contactId: cid, name: cid === A ? '甲客戶' : '乙客戶', type: 'user', clientId: 'C-1', kind: 'contact', role: '客戶', roleNote: '', tags: [], manual: false, flags: { awaiting: false }, dossier: { client: null, facts: [], quotes: [], receivables: [], contracts: [], businessAt: '', stale: false }, lastMsgTs: 'x', queue: [], lastJob: null, followup: null, msgTotal: 4, messages: msgsFor(cid), members: [], memory: null });
const docQ = { title: '報價單 Q-0001', rows: [{ k: '單號', v: 'Q-0001' }, { k: '金額', v: '12,000' }, { k: '狀態', v: '已送出' }], frame: FRAME, ext: EXT };
let OPEN = null;          // (body) => { body, delay } 或 'hang'
const SEEN = [];
function mock(b) {
  const ib = b.inbox, app = b.app;
  if (ib && ib.op === 'thread' && ib.open !== undefined) { SEEN.push(b); return OPEN ? OPEN(b) : { body: { ok: true, opened: { id: ib.open, state: 'ok', label: '報價單', sentAt: ts(50), guessed: false, say: '', more: '', docs: [docQ] } } }; }
  if (ib && ib.op === 'contacts') return { body: { ok: true, contacts } };
  if (ib && ib.op === 'thread') return { body: thread(ib.contactId) };
  if (ib && ib.op === 'changes') return { body: { ok: true, listTs: 'L', threadTs: 'x', threadCount: 1, queueSig: '' } };
  if (app && app.op === 'overview') return { body: { ok: true, generatedAt: Date.now(), pending: [], scheduled: [], other: [], clients: {} } };
  if (app && app.op === 'extras') return { body: { ok: true, pending: null, scheduled: [] } };
  return { body: { ok: false, error: 'op_invalid' } };
}
const SB = `window.supabase = { createClient: function () { var ses = { access_token: 't', user: { id: 'u', email: 'owner@example.com' } }; return { auth: { getSession: function () { return Promise.resolve({ data: { session: ses } }); }, signOut: function () { return Promise.resolve({}); }, onAuthStateChange: function () { return { data: { subscription: { unsubscribe: function () {} } } }; } } }; } };`;

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const mkCtx = async (body) => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
    await ctx.addInitScript(SB);
    await ctx.route('**/*', async (route) => {
      const u = route.request().url();
      if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
      if (route.request().method() === 'POST') {
        const r = mock(JSON.parse(route.request().postData() || '{}'));
        if (r === 'hang') return;   // 不回應：模擬後台卡住
        if (r.delay) await new Promise((res) => setTimeout(res, r.delay));
        try { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.body) }); } catch (e) {}
        return;
      }
      return route.abort();
    });
    return ctx;
  };
  const open = async (ctx) => {
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(PAGE); await page.waitForTimeout(1200);
    await page.evaluate((c) => { window.__noReload = 1; openThread(c); }, A); await page.waitForTimeout(1500);
    return { page, errs };
  };
  const st = (P) => P.page.evaluate(() => {
    const box = document.getElementById('cardViewBox'), f = box && box.querySelector('iframe'), x = document.getElementById('cvExt');
    return { on: !!(box && box.classList.contains('on')), yz: !!(window.yzCv && yzCv.isOpen()), text: box ? box.innerText : '', frame: f ? f.getAttribute('src') : null, frames: box ? box.querySelectorAll('iframe').length : 0,
      rp: f ? f.getAttribute('referrerpolicy') : null, ext: x && !x.hidden ? x.getAttribute('href') : null, extRel: x ? x.getAttribute('rel') : '', cands: box ? box.querySelectorAll('.cv-cand').length : 0,
      more: (box && box.querySelector('.cv-more')) ? box.querySelector('.cv-more').getAttribute('href') : null, chatN: document.querySelectorAll('#chat .msg').length, thread: document.body.classList.contains('view-thread') };
  });
  const clickOpen = (P) => P.page.evaluate(() => { document.querySelector('#chat .msg[data-mid="201"] .cardOpen:not(.q-btn)').click(); }).then(() => P.page.waitForTimeout(500));

  // 1. 沒有 open 的卡片：畫面跟修改前一模一樣、沒有「看內容」
  {
    WITH_OPEN = false;
    const ctx = await mkCtx(html), P = await open(ctx);
    const n = await P.page.evaluate(() => document.getElementById('chat').innerHTML);
    ok(!/cardOpen|看內容|看卡片內容/.test(n), '沒有 open：對話裡沒有「看內容」');
    if (baseHtml) {
      const bctx = await mkCtx(baseHtml), Q = await open(bctx), b = await Q.page.evaluate(() => document.getElementById('chat').innerHTML);
      if (b !== n) { let i = 0; while (b[i] === n[i]) i++; console.log('  修改前：' + JSON.stringify(b.slice(Math.max(0, i - 60), i + 80)) + '\n  修改後：' + JSON.stringify(n.slice(Math.max(0, i - 60), i + 80))); }
      ok(b === n, '沒有 open：對話區 HTML 跟修改前逐字相同（' + n.length + ' 字）');
      await bctx.close();
    }
    const menu = await P.page.evaluate(() => { document.querySelector('#chat .msg[data-mid="201"] .msg-act').click(); return [].map.call(document.querySelectorAll('#actSheet .act-it'), (b) => b.textContent).join('|'); });
    ok(!/看卡片內容/.test(menu), '沒有 open：三個點選單沒有「看卡片內容」（' + menu + '）');
    ok(!P.errs.length, '沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    WITH_OPEN = true; await ctx.close();
  }

  // 2. 有 open：泡泡有按鈕、只有帶 open 的那張有；選單多一項；點了彈層打開、請求形狀、iframe、另開
  {
    const ctx = await mkCtx(html), P = await open(ctx);
    const btn = await P.page.evaluate(() => ({ a: !!document.querySelector('#chat .msg[data-mid="201"] .cardOpen:not(.q-btn)'), aT: (document.querySelector('#chat .msg[data-mid="201"] .cardOpen:not(.q-btn)') || {}).textContent, b: !!document.querySelector('#chat .msg[data-mid="202"] .cardOpen'), n: document.querySelectorAll('#chat .cardOpen').length }));
    ok(btn.a && btn.aT === '看內容' && !btn.b && btn.n === 2, '帶 open 的卡片泡泡有「看內容」，其他卡片沒有');
    const menu = await P.page.evaluate(() => { document.querySelector('#chat .msg[data-mid="201"] .msg-act').click(); return [].map.call(document.querySelectorAll('#actSheet .act-it'), (b) => b.textContent).join('|'); });
    ok(/看卡片內容/.test(menu), '三個點選單多一項「看卡片內容」（' + menu + '）');
    SEEN.length = 0;
    await P.page.evaluate(() => { [].filter.call(document.querySelectorAll('#actSheet .act-it'), (b) => b.textContent === '看卡片內容')[0].click(); });
    await P.page.waitForTimeout(600);
    let s = await st(P);
    ok(s.on && s.yz, '從選單點也會打開彈層');
    const rq = SEEN[0] || {}, ib = rq.inbox || {};
    ok(SEEN.length === 1 && ib.op === 'thread' && ib.contactId === A && ib.limit === 1 && ib.open === '201' && Object.keys(ib).sort().join() === 'contactId,limit,op,open' && Object.keys(rq).sort().join() === 'inbox,tenant', '請求：{ inbox: { op: thread, contactId, limit: 1, open: "201" } }');
    ok(s.frame === FRAME && s.frames === 1 && s.rp === 'no-referrer', '同網域 frame 放進 iframe、帶 no-referrer（' + s.frame + '）');
    ok(s.ext === EXT && /noopener/.test(s.extRel) && /noreferrer/.test(s.extRel), '雲端硬碟主機的 ext 有「另開」');
    ok(/顯示的是文件目前的版本。你在這裡查看不會算進客戶已讀。/.test(s.text) && /Q-0001/.test(s.text) && /12,000/.test(s.text), '固定小字與摘要欄都在');
    await P.page.evaluate(() => { renderThread(THREAD); }); await P.page.waitForTimeout(200);
    s = await st(P);
    ok(s.on && s.frame === FRAME, '彈層開著時對話重畫（輪詢），彈層不消失');
    await P.page.keyboard.press('Escape'); await P.page.waitForTimeout(300);
    s = await st(P);
    ok(!s.on && !s.yz && s.frames === 0 && s.chatN >= 4 && s.thread, 'Esc 只關彈層、清掉 iframe，對話還在');
    await clickOpen(P); s = await st(P); ok(s.on, '泡泡上的「看內容」也打得開');
    await P.page.evaluate(() => history.back()); await P.page.waitForTimeout(400);
    s = await st(P);
    ok(!s.on && s.chatN >= 4 && s.thread && P.page.url().split('?')[0] === PAGE, '瀏覽器返回只關彈層、還在對話');
    await clickOpen(P);
    await P.page.evaluate(() => document.getElementById('cvClose').click()); await P.page.waitForTimeout(400);
    s = await st(P); ok(!s.on && s.thread, '按「關閉」收掉彈層');
    ok(!P.errs.length, '沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    await ctx.close();
  }

  // 3. 網址檢查、many、none、舊版引擎、ok:false、標籤不執行
  {
    const ctx = await mkCtx(html), P = await open(ctx);
    const one = (doc, extra) => () => ({ body: { ok: true, opened: Object.assign({ id: '201', state: 'ok', label: '報價單', sentAt: '', guessed: false, say: '', more: '', docs: [doc] }, extra || {}) } });
    const run = async (fn) => { OPEN = fn; await clickOpen(P); const r = await st(P); await P.page.keyboard.press('Escape'); await P.page.waitForTimeout(250); return r; };
    let s = await run(one({ title: 'x', rows: [], frame: 'https://evil.test/doc-view.html?id=' + FID, ext: 'https://evil.test/file/d/' + FID }));
    ok(s.frames === 0 && s.ext === null, '別的網域的 frame 不產生 iframe、別的網域的 ext 不給另開');
    s = await run(one({ title: 'x', rows: [], frame: FRAME + '&h=abc' }));
    ok(s.frames === 0, '帶 h 參數的 frame 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: ORIGIN + '/doc-view.html?id=' + FID + '&token=abc' }));
    ok(s.frames === 0, '帶 token 參數的 frame 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: 'https://u:p@example.test/doc-view.html?id=' + FID }));
    ok(s.frames === 0, '帶帳密的 frame 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: 'javascript:alert(1)', ext: 'javascript:alert(1)' }));
    ok(s.frames === 0 && s.ext === null, 'javascript: 網址兩種都不用');
    s = await run(one({ title: 'x', rows: [], frame: '/doc-view.html?id=' + FID }));
    ok(s.frames === 0, '相對字串的 frame 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: '../doc-view.html?id=' + FID }));
    ok(s.frames === 0, '相對路徑（../）的 frame 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: 'blob:' + ORIGIN + '/0b0b0b0b-0000-0000-0000-000000000000' }));
    ok(s.frames === 0, 'blob: 網址不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: ORIGIN + '/pdf-view.html?u=' + encodeURIComponent('https://evil.test/x.pdf') }));
    ok(s.frames === 0, '同網域 pdf-view 帶外部網址不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: PAGE }));
    ok(s.frames === 0, '同網域收件匣頁不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: ORIGIN + '/inbox/doc-view.html?id=' + FID }));
    ok(s.frames === 0, '別的資料夾裡同名的 doc-view 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: FRAME + '&x=1' }));
    ok(s.frames === 0, '多一個不在白名單的參數不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: FRAME + '&id=' + FID2 }));
    ok(s.frames === 0, 'id 出現兩次不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: ORIGIN + '/doc-view.html?id=abc' }));
    ok(s.frames === 0, 'id 太短不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: ORIGIN + '/doc-view.html?k=word' }));
    ok(s.frames === 0, '沒有 id 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: FRAME + '#x' }));
    ok(s.frames === 0, '帶 # 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: 'http://example.test/doc-view.html?id=' + FID }));
    ok(s.frames === 0, 'http 不產生 iframe');
    s = await run(one({ title: 'x', rows: [], frame: FRAME + '&k=word' }));
    ok(s.frames === 1 && s.frame === FRAME + '&k=word', 'doc-view 加合法 id 與 k 可內嵌（' + s.frame + '）');
    s = await run(one({ title: 'x', rows: [], frame: FRAME + '&k=bad-value!' }));
    ok(s.frames === 0, 'k 不是短英數字不產生 iframe');
    s = await run(one({ title: 'x', rows: [], ext: FRAME }));
    ok(s.ext === null, '同網域網址不給另開');
    s = await run(one({ title: 'x', rows: [], ext: 'https://drive.google.com/file/d/' + FID + '/preview' }));
    ok(s.ext === 'https://drive.google.com/file/d/' + FID + '/preview', '雲端硬碟 /preview 可另開');
    s = await run(one({ title: 'x', rows: [], ext: EXT + '?usp=sharing' }));
    ok(s.ext === null, '雲端硬碟網址帶查詢參數不給另開');
    s = await run(one({ title: 'x', rows: [], ext: 'https://drive.google.com/drive/folders/' + FID }));
    ok(s.ext === null, '雲端硬碟不是 /file/d/編號/view 的路徑不給另開');
    s = await run(one({ title: 'x', rows: [], ext: 'https://drive.google.com/file/d/' + FID + '/edit' }));
    ok(s.ext === null, '雲端硬碟 /edit 不給另開');
    s = await run(one({ title: '發票', rows: [{ k: '抬頭', v: '測試公司' }], ext: EXT }, { guessed: true }));
    ok(s.frames === 0 && s.ext === EXT && /系統依客戶與日期推測/.test(s.text), '只有 ext：沒有內嵌、有另開、推測有標明');

    OPEN = () => ({ body: { ok: true, opened: { id: '201', state: 'many', label: '養護報告', sentAt: '', guessed: true, say: '超過 6 份，只列最近 6 份', more: '', docs: [
      { title: '甲案場 2026-11', rows: [{ k: '案場', v: '甲' }, { k: '年月', v: '2026-11' }, { k: '狀態', v: '已送' }], frame: FRAME },
      { title: '乙案場 2026-11', rows: [{ k: '案場', v: '乙' }, { k: '年月', v: '2026-11' }], frame: FRAME2 }] } } });
    await clickOpen(P); s = await st(P);
    ok(/超過 6 份，只列最近 6 份/.test(s.text), 'many：say 不是空的會顯示出來');
    ok(s.cands === 2 && s.frames === 0 && /可能是這幾份/.test(s.text) && /甲案場 2026-11/.test(s.text) && /案場：乙/.test(s.text), 'many：先列候選（標題加前兩欄）、沒點之前不載任何 iframe');
    await P.page.evaluate(() => document.querySelectorAll('#cardViewBox .cv-cand')[1].click()); await P.page.waitForTimeout(250);
    s = await st(P);
    ok(s.frame === FRAME2 && s.frames === 1, 'many：點第二份才載第二份');
    await P.page.keyboard.press('Escape'); await P.page.waitForTimeout(250);

    s = await run(() => ({ body: { ok: true, opened: { id: '201', state: 'many', label: '養護報告', sentAt: '', guessed: true, say: '系統依客戶與日期推測，可能是這幾份。', more: '', docs: [{ title: 'a', rows: [], frame: FRAME }, { title: 'b', rows: [], frame: FRAME2 }] } } }));
    ok((s.text.match(/系統依客戶與日期推測，可能是這幾份/g) || []).length === 1, 'many：say 跟畫面那行一樣時不重複顯示');
    s = await run(one({ title: 'x', rows: [], frame: FRAME }, { say: '結果可能不完整，請到後台清單確認。' }));
    ok(/結果可能不完整/.test(s.text) && s.frames === 1, 'ok：say 不是空的也會顯示');
    s = await run(() => ({ body: { ok: true, opened: { id: '201', state: 'none', label: '報價單', sentAt: '', guessed: false, say: '目前對不到這張卡的文件', more: 'quotes', docs: [] } } }));
    ok(/目前對不到這張卡的文件/.test(s.text) && s.more === '/admin/quotes/' && s.frames === 0, 'none：顯示 say 與去後台清單的按鈕（' + s.more + '）');
    s = await run(() => ({ body: { ok: true, opened: { id: '201', state: 'none', label: '', sentAt: '', guessed: false, say: '', more: 'https://evil.test/', docs: [] } } }));
    ok(s.more === null && /目前對不到/.test(s.text), 'none：more 不在對照表就不給按鈕、say 空的有預設白話');
    s = await run((b) => ({ body: thread(b.inbox.contactId) }));
    ok(/現在讀不到，請稍後再試/.test(s.text) && /重試/.test(s.text) && s.frames === 0, '舊版引擎回整串對話：顯示「現在讀不到」加重試');
    s = await run(() => ({ body: { ok: false, error: 'card_lookup_failed' } }));
    ok(/現在讀不到，請稍後再試/.test(s.text), 'ok:false：顯示「現在讀不到」');
    s = await run(() => ({ body: { ok: true, opened: { id: '201', state: 'none', label: '<b>x</b>', sentAt: '', guessed: false, say: '<img src=x onerror="window.__xss=1">', more: '', docs: [] } } }));
    const xss = await P.page.evaluate(() => window.__xss === 1 || !!document.querySelector('#cardViewBox img, #cardViewBox b'));
    ok(!xss && /<img src=x/.test(s.text), '文字裡的標籤當字顯示、不被執行');
    s = await run(() => ({ body: { ok: true, opened: { id: '201', state: 'ok', label: '報價單', sentAt: '', guessed: false, say: '', more: '', docs: [{ title: 't', rows: [{ k: '<i>k</i>', v: '<script>window.__xss=2</script>' }], note: '<u>n</u>' }] } } }));
    const xss2 = await P.page.evaluate(() => window.__xss === 2 || !!document.querySelector('#cardViewBox i, #cardViewBox u, #cardViewBox script'));
    ok(!xss2 && /<i>k<\/i>/.test(s.text) && /<u>n<\/u>/.test(s.text), '摘要欄與說明的標籤也當字');
    const stor = await P.page.evaluate(() => JSON.stringify([Object.keys(localStorage).map((k) => localStorage.getItem(k)), Object.keys(sessionStorage).map((k) => sessionStorage.getItem(k)), history.state, location.href]));
    ok(!/Q-0001|doc-view|drive\.google|12,000/.test(stor), '點開拿到的內容沒有進 localStorage、sessionStorage、history 狀態與網址');
    OPEN = null;
    ok(!P.errs.length, '沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    await ctx.close();
  }

  // 4. 讀取太久、重試；換客戶後舊回應不畫
  {
    const ctx = await mkCtx(html), P = await open(ctx);
    OPEN = () => 'hang';
    await clickOpen(P);
    let s = await st(P);
    ok(s.on && /讀取中/.test(s.text), '先顯示「讀取中」');
    await P.page.waitForTimeout(12300);
    s = await st(P);
    ok(/讀取太久，請再試一次/.test(s.text) && /重試/.test(s.text), '12 秒沒回：顯示「讀取太久」與重試');
    OPEN = null;
    await P.page.evaluate(() => document.getElementById('cvRetry').click()); await P.page.waitForTimeout(600);
    s = await st(P);
    ok(s.frame === FRAME && !/讀取太久/.test(s.text), '按重試重新讀到內容');
    await P.page.keyboard.press('Escape'); await P.page.waitForTimeout(250);

    OPEN = () => ({ delay: 1500, body: { ok: true, opened: { id: '201', state: 'ok', label: '報價單', sentAt: '', guessed: false, say: '', more: '', docs: [docQ] } } });
    await clickOpen(P);
    await P.page.evaluate((c) => openThread(c), B); await P.page.waitForTimeout(2500);
    s = await st(P);
    ok(!s.on && s.frames === 0 && !/Q-0001/.test(s.text), '換客戶時彈層收掉，晚到的舊回應不會畫出來');
    await P.page.evaluate((c) => openThread(c), A); await P.page.waitForTimeout(1500);
    OPEN = () => ({ delay: 1500, body: { ok: true, opened: { id: '201', state: 'ok', label: '報價單', sentAt: '', guessed: false, say: '', more: '', docs: [docQ] } } });
    await clickOpen(P);
    await P.page.evaluate(() => document.getElementById('back').click()); await P.page.waitForTimeout(2000);
    s = await st(P);
    ok(!s.on && s.frames === 0 && !/Q-0001/.test(s.text), '回清單時彈層收掉，舊回應不畫');
    OPEN = null;
    ok(!P.errs.length, '沒有頁面錯誤' + (P.errs.length ? '：' + P.errs[0] : ''));
    await ctx.close();
  }
  await browser.close();
  console.log(fail ? '\n' + fail + ' 項失敗' : '\n全部通過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('✗ 測試中斷：' + (e && e.stack || e)); process.exit(1); });
