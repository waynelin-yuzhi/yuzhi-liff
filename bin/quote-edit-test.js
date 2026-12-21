// 後台改單（admin/quotes 改單、Q5a）本機測試：金額算法單元題＋假引擎走畫面。不連引擎、不連主系統。
// 用法：node bin/quote-edit-test.js [截圖檔名前綴，例 /tmp/q5-shot]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
const SHOT = process.argv[2] || '';
const QE = require(path.join(ROOT, 'admin/quotes/quote-edit.js'));
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), m + '\n  got=' + JSON.stringify(a) + '\n  want=' + JSON.stringify(b)); }

// ── 單元：算法照報價單製作原頁 ──
const land = { mode: 'landscape', isTaxEnabled: true, items: [{ name: '甲', spec: '30 公分', qty: 2, price: 1000, total: 2000 }, { name: '乙', qty: 3, price: 333, total: 999 }], fees: [{ name: '運費', price: 500 }], grandTotal: 3674 };
eq(QE.totals(land).grand, 3674, '一般單含稅：(2000+999+500)*1.05 四捨五入');
ok(QE.reproducible(land), '一般單重算對得上');
ok(!QE.reproducible({ ...land, grandTotal: 3675 }), '檔內總額不同就不給改');
const e1 = QE.applyEdits(land, { 0: { qty: 3 }, 1: { removed: true } });
eq(e1.items.map((x) => [x.name, x.qty, x.total]), [['甲', 3, 3000]], '改數量重算小計、刪行');
eq(e1.grandTotal, Math.round(3500 * 1.05), '改完總額');
eq(land.items.length, 2, '原檔不動');
eq(QE.diff(land, e1).changes, ['甲 數量 2→3', '移除 乙'], '差異同舊系統字樣');
const e2 = QE.applyEdits(land, { 0: { spec: '40 公分' } });
eq(QE.diff(land, e2).changes, ['新增 甲', '移除 甲'], '改規格說明在舊系統差異會顯示成新增與移除（同鍵規則）');
eq(e2.grandTotal, 3674, '只改規格說明總額不變');
const sub = { mode: 'subscription', isTaxEnabled: true, items: [{ name: 'M 植栽月租', qty: 4, price: 600, total: 2400 }], fees: [{ name: '押金', price: 5000 }, { name: '佈置費', price: 1000 }], grandTotal: 0 };
sub.grandTotal = Math.round((2400 + 1000) * 1.05) + 5000;
ok(QE.reproducible(sub), '訂閱押金不課稅');
const subFp = { ...sub, firstPeriod: { from: '2026/12/20', to: '2026/12/31', days: 12, monthDays: 31, amount: 0 } };
subFp.firstPeriod.amount = Math.round(2400 * 1.05 * 12 / 31);
subFp.grandTotal = subFp.firstPeriod.amount + Math.round(1000 * 1.05) + 5000;
ok(QE.reproducible(subFp), '訂閱首期畸零');
const e3 = QE.applyEdits(subFp, { 0: { qty: 5 } });
eq(e3.firstPeriod.amount, Math.round(3000 * 1.05 * 12 / 31), '改數量首期畸零跟著重算');
eq(e3.grandTotal, e3.firstPeriod.amount + 1050 + 5000, '首期總額');
const rent = { mode: 'rental', rentalDays: 5, rentalModel: 'base3', isTaxEnabled: false, items: [{ name: '租', qty: 2, price: 300, extraDay: 50, total: 800 }], fees: [], grandTotal: 800 };
ok(QE.reproducible(rent), '租賃新律');
eq(QE.applyEdits(rent, { 0: { qty: 3 } }).items[0].total, 1200, '租賃新律改數量');
const rentOld = { mode: 'rental', rentalDays: 3, isTaxEnabled: false, items: [{ name: '租', qty: 2, price: 100, total: 600 }], fees: [], grandTotal: 600 };
eq(QE.applyEdits(rentOld, { 0: { price: 200 } }).items[0].total, 1200, '租賃舊律 price×days');
eq(QE.validate(land, { 0: { removed: true }, 1: { removed: true } }).length, 1, '全刪擋下');
eq(QE.validate(land, { 0: { qty: 0 } }).length, 1, '數量 0 擋下');
eq(QE.validate(land, { 0: { qty: NaN } }).length, 1, '數量非數字擋下');
eq(QE.validate(land, { 0: { price: 0 } }).length, 1, '單價改 0 擋下');
eq(QE.validate(land, { 0: { qty: 5, price: 900 } }), [], '正常改放行');
eq(QE.classify(200, { ok: true, total: 1 }, null).kind, 'ok', '成功');
eq(QE.classify(200, { ok: false, error: 'ambiguous' }, null).kind, 'unknown', 'ambiguous 結果不明');
eq(QE.classify(502, { ok: false, error: 'backend_error' }, null).kind, 'unknown', '轉舊系統逾時 結果不明');
eq(QE.classify(200, { ok: false, error: 'internal_error' }, null).kind, 'unknown', '舊系統 internal_error 結果不明');
eq(QE.classify(0, null, true).kind, 'unknown', '連線中斷 結果不明');
eq(QE.classify(200, null, null).kind, 'unknown', '回應不是 JSON 結果不明');
eq(QE.classify(200, { ok: false, error: 'request_reused' }, null).kind, 'reused', 'request_reused');
eq(QE.classify(200, { ok: false, error: 'already_signed' }, null).kind, 'fail', '明確失敗');
ok(/簽回/.test(QE.classify(200, { ok: false, error: 'already_signed' }, null).text), '失敗原因白話');
const qe = { statuses: ['報價中', '待簽回'], statementWord: '請款單' };
ok(QE.listable({ status: '報價中', quoteNo: 'Q', jsonId: 'J', type: '植栽' }, qe), '報價中可改');
ok(QE.listable({ status: '待簽回', quoteNo: 'Q', jsonId: 'J' }, qe), '待簽回可改');
ok(!QE.listable({ status: '已成交', quoteNo: 'Q', jsonId: 'J' }, qe), '已成交不列');
ok(!QE.listable({ status: '報價中', quoteNo: 'Q', jsonId: 'J', type: '養護請款單' }, qe), '請款單不列');
ok(!QE.listable({ status: '待簽回', quoteNo: 'Q', jsonId: 'J', signedAt: 'x' }, qe), '已簽不列');
ok(!QE.listable({ status: '報價中', quoteNo: 'Q', jsonId: 'J', arId: 'AR' }, qe), '已轉應收不列');
ok(/^[A-Za-z0-9._:-]{8,80}$/.test(QE.newRequestId()), 'requestId 合閘道格式');

// 靜態：不可有破折號、emoji、innerHTML 塞後端字串
const src = fs.readFileSync(path.join(ROOT, 'admin/quotes/quote-edit.js'), 'utf8');
const page = fs.readFileSync(path.join(ROOT, 'admin/quotes/index.html'), 'utf8');
ok(!/[\u2014\u2013\u2500]/.test(src), 'quote-edit.js 沒有破折號');
ok(!/[\u{1F000}-\u{1FFFF}]/u.test(src + page), '沒有 emoji');
ok(!/\.innerHTML\s*=\s*[^'";]/.test(src.replace(/innerHTML = ''/g, '')), 'quote-edit.js 只用 innerHTML 清空');
ok(!/新增品項<\/button>|>新增<|addItem/.test(src), '沒有新增品項按鈕');

// ── 畫面（假引擎） ──
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const BASE = 'https://waynelin-yuzhi.github.io/yuzhi-liff/';
const ENGINE = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const SB_STUB = `window.supabase = { createClient: function () { return { auth: {
  getSession: function () { return Promise.resolve({ data: { session: window.__noSession ? null : { access_token: 'tok' } } }); },
  signOut: function () { return Promise.resolve({}); }, signInWithOtp: function () { return Promise.resolve({}); }, verifyOtp: function () { return Promise.resolve({}); } } }; } };`;
const ITEMS = [
  { row: 3, quoteNo: 'Q-T-001', status: '報價中', customer: '測試客戶甲', subtitle: '辦公室植栽', type: '植栽', total: 3674, jsonId: 'J1', shareUrl: 'https://example.test/quote-view?h=fake1', date: '2026/12/20' },
  { row: 4, quoteNo: 'Q-T-002', status: '已成交', customer: '測試客戶乙', type: '植栽', total: 1000, jsonId: 'J2', signedAt: '2026/12/01 10:00', shareUrl: 'https://example.test/quote-view?h=fake2' },
  { row: 5, quoteNo: 'Q-T-003', status: '待簽回', customer: '測試客戶丙', type: '養護請款單', total: 2100, jsonId: 'J3', shareUrl: 'https://example.test/quote-view?h=fake3' },
];
function engineFor(o) {
  return (action, b) => {
    if (action === 'adminQuotes' && b.op === 'doc') return { ok: true, quoteNo: b.quoteNo, status: '報價中', editable: true, reason: '', shareUrl: ITEMS[0].shareUrl, doc: JSON.parse(JSON.stringify(land)), docUpdatedMs: 1 };
    if (action === 'adminQuotes') return { ok: true, count: ITEMS.length, items: ITEMS, ...(o.flag ? { quoteEdit: { statuses: ['報價中', '待簽回'], statementWord: '請款單' } } : {}) };
    if (action === 'adminCall' && b.params && b.params.dryRun) {
      const next = JSON.parse(b.params.json);
      const d = QE.diff(land, next); if (o.stale) d.totalFrom = 9999;
      return { ok: true, dryRun: true, quoteNo: b.params.quoteNo, total: next.grandTotal, diff: d, note: '試跑', stamp: 'kept', ...(o.dryDelay ? { __delay: o.dryDelay } : {}) };
    }
    if (action === 'adminCall') return o.save ? o.save(b) : { ok: true, quoteNo: b.params.quoteNo, total: JSON.parse(b.params.json).grandTotal, pdfRegen: true, diff: {} };
    return { ok: false, error: 'forbidden' };
  };
}
async function openPage(browser, o) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const st = { calls: [], files: [], errors: [] };
  await ctx.route('**/*', async (route) => {
    const u = route.request().url(); const p0 = u.split('?')[0];
    if (o.noEditor && /quote-edit\.js$/.test(p0)) return route.fulfill({ status: 404, body: '' });
    if (p0.indexOf(BASE) === 0) { let f = path.join(ROOT, p0.slice(BASE.length)); if (/\/$/.test(p0)) f = path.join(f, 'index.html'); st.files.push(p0.slice(BASE.length)); if (fs.existsSync(f)) return route.fulfill({ status: 200, contentType: /\.html$/.test(f) ? 'text/html; charset=utf-8' : 'application/javascript', body: fs.readFileSync(f, 'utf8').replace(/ integrity="[^"]*"/, '') }); return route.fulfill({ status: 404, body: '' }); }
    if (/supabase-js/.test(u)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: SB_STUB });
    if (p0 === ENGINE) {
      const action = new URL(u).searchParams.get('action'); let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      st.calls.push({ action, b });
      const r = engineFor(o)(action, b);
      if (r.__abort) return route.abort('failed');
      if (r.__delay) { await new Promise((res) => setTimeout(res, r.__delay)); delete r.__delay; }
      return route.fulfill({ status: r.__http || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r) });
    }
    return route.fulfill({ status: 204, body: '' });
  });
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => st.errors.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) st.errors.push(m.text()); });   // 假引擎故意斷線或回 502 時瀏覽器會記資源錯誤，不算頁面錯
  await pg.goto(BASE + 'admin/quotes/');
  await pg.waitForTimeout(600);
  return { ctx, pg, st };
}
const shot = async (pg, name) => { if (SHOT) await pg.screenshot({ path: SHOT + '-' + name + '.png', fullPage: true }); };
const text = (pg) => pg.evaluate(() => document.body.innerText);

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    // 旗標關：看不到改單、quote-edit.js 不下載
    let { ctx, pg, st } = await openPage(browser, { flag: false });
    ok(!(await text(pg)).includes('改單'), '旗標關：頁面沒有改單字樣');
    ok(!st.files.some((f) => /quote-edit/.test(f)), '旗標關：quote-edit.js 沒被下載');
    eq(st.calls.map((c) => c.action), ['adminQuotes'], '旗標關：只打清單一次');
    eq(st.errors, [], '旗標關：沒有錯誤');
    await shot(pg, 'off'); await ctx.close();

    // 旗標開：只有可改的單有按鈕
    ({ ctx, pg, st } = await openPage(browser, { flag: true }));
    eq(await pg.$$eval('button[data-edit]', (bs) => bs.map((b) => b.getAttribute('data-edit'))), ['Q-T-001'], '旗標開：只有報價中、非請款單、未簽的有改單');
    await shot(pg, 'list');
    await pg.click('button[data-edit="Q-T-001"]'); await pg.waitForTimeout(300);
    let t = await text(pg);
    ok(t.includes('只能改原單已有的品項'), '編輯畫面說明');
    ok(!/新增品項<|＋|加入明細/.test(await pg.content()) && !(await pg.$('button:text("新增")')), '沒有新增按鈕');
    ok(t.includes('NT$ 3,674'), '原總額');
    ok(await pg.$('.qe-btn[disabled]'), '沒改動時試跑鈕鎖住');
    const inputs = await pg.$$('.qe input');
    await inputs[0].fill('3'); await pg.waitForTimeout(100);
    t = await text(pg);
    ok(t.includes('NT$ 3,000'), '小計即時重算');
    ok(t.includes(Math.round((3000 + 999 + 500) * 1.05).toLocaleString('zh-TW')), '含稅總額即時重算');
    await shot(pg, 'edit');
    await pg.click('.qe-btn:text("先試跑")'); await pg.waitForTimeout(300);
    t = await text(pg);
    ok(t.includes('試跑結果') && t.includes('甲 數量 2→3'), '試跑顯示差異');
    const dry = st.calls.find((c) => c.action === 'adminCall');
    ok(dry && dry.b.fn === 'quoteUpdateJson' && dry.b.params.dryRun === true && !dry.b.params.requestId, '試跑帶 dryRun、不帶 requestId');
    await shot(pg, 'dry');
    await pg.click('.qe-btn:text("確認存檔")'); await pg.waitForTimeout(300);
    const sv = st.calls.filter((c) => c.action === 'adminCall')[1];
    ok(sv && !sv.b.params.dryRun && /^qe:/.test(sv.b.params.requestId), '存檔帶 requestId、不帶 dryRun');
    eq(JSON.parse(sv.b.params.json).items[0].qty, 3, '存檔內容');
    ok(!('stampDataUrl' in JSON.parse(sv.b.params.json)), '不送章圖');
    t = await text(pg);
    ok(t.includes('已存好') && t.includes('https://example.test/quote-view?h=fake1'), '成功顯示同一條分享連結');
    ok(st.calls.filter((c) => c.action === 'adminQuotes').length >= 3, '存完重讀清單');
    eq(st.errors, [], '旗標開：沒有錯誤');
    await shot(pg, 'saved'); await ctx.close();

    const flow = async (o, name) => {
      const r = await openPage(browser, { flag: true, ...o });
      await r.pg.click('button[data-edit="Q-T-001"]'); await r.pg.waitForTimeout(300);
      await (await r.pg.$$('.qe input'))[1].fill('1200'); await r.pg.waitForTimeout(80);
      await r.pg.click('.qe-btn:text("先試跑")'); await r.pg.waitForTimeout(300);
      if (await r.pg.$('.qe-btn:text("確認存檔")')) { await r.pg.click('.qe-btn:text("確認存檔")'); await r.pg.waitForTimeout(400); }
      const tt = await text(r.pg); await shot(r.pg, name); eq(r.st.errors, [], name + '：沒有錯誤'); await r.ctx.close(); return tt;
    };
    t = await flow({ save: () => ({ ok: false, error: 'ambiguous', reason: 'timeout' }) }, 'ambiguous');
    ok(t.includes('結果不明，先別重按') && t.includes('請到報價紀錄確認'), 'ambiguous 顯示結果不明');
    ok(!t.includes('確認存檔'), '結果不明後沒有可重按的存檔鈕');
    t = await flow({ save: () => ({ __abort: true }) }, 'netfail');
    ok(t.includes('結果不明，先別重按'), '斷線算結果不明');
    t = await flow({ save: () => ({ __http: 502, ok: false, error: 'backend_error' }) }, 'backend');
    ok(t.includes('結果不明，先別重按'), '舊系統逾時算結果不明');
    t = await flow({ save: () => ({ ok: false, error: 'request_reused' }) }, 'reused');
    ok(t.includes('編號已經用在別的內容上'), 'request_reused');
    t = await flow({ save: () => ({ ok: false, error: 'already_signed' }) }, 'fail');
    ok(t.includes('沒有存') && t.includes('已經簽回'), '明確失敗顯示原因');
    ok(t.includes('先試跑'), '明確失敗後可回去重來');
    t = await flow({ stale: true }, 'stale');
    ok(t.includes('雲端上的單跟這裡讀到的不一樣') && !t.includes('確認存檔'), '試跑差異對不上不給存');
    t = await flow({ save: () => ({ ok: true, replay: true, total: Math.round((2400 + 999 + 500) * 1.05), pdfRegen: true }) }, 'replay');
    ok(t.includes('同一次送出'), 'replay 白話');

    // 存檔回的總額跟試跑不同或沒回：不可顯示綠色已存好
    const grand1200 = Math.round((2400 + 999 + 500) * 1.05);
    t = await flow({ save: () => ({ ok: true, total: grand1200, pdfRegen: true }) }, 'save-match');
    ok(t.includes('已存好') && t.includes('總額現在是 NT$ ' + grand1200.toLocaleString('zh-TW')), '總額相符顯示已存好');
    t = await flow({ save: () => ({ ok: true, total: String(grand1200), pdfRegen: true }) }, 'save-match-str');
    ok(t.includes('已存好') && !t.includes('總額跟試跑不同'), '回的總額是字串也算相符');
    t = await flow({ save: () => ({ ok: true, total: 1, pdfRegen: true }) }, 'save-mismatch');
    ok(t.includes('已存，但總額跟試跑不同') && t.includes('試跑 NT$ ' + grand1200.toLocaleString('zh-TW')) && t.includes('實存 NT$ 1') && !t.includes('已存好'), '總額不同顯示黃色提醒');
    t = await flow({ save: () => ({ ok: true, pdfRegen: true }) }, 'save-nototal');
    ok(t.includes('已存，但總額跟試跑不同') && t.includes('系統沒有回總額') && !t.includes('NT$ 0') && !t.includes('已存好'), '沒回總額不顯示 NT$ 0');

    // 試跑等回應時輸入與刪除鈕鎖住；回應回來時內容若變了就丟棄結果
    {
      const r = await openPage(browser, { flag: true, dryDelay: 800 });
      await r.pg.click('button[data-edit="Q-T-001"]'); await r.pg.waitForTimeout(300);
      await (await r.pg.$$('.qe input'))[0].fill('3'); await r.pg.waitForTimeout(80);
      await r.pg.click('.qe-btn:text("先試跑")'); await r.pg.waitForTimeout(200);
      const lk = await r.pg.$$eval('.qe-it input, .qe-it textarea, .qe-it button', (els) => els.map((e) => e.disabled));
      ok(lk.length >= 5 && lk.every(Boolean), '試跑中輸入框、規格說明、刪除鈕全部鎖住');
      await r.pg.evaluate(() => { const el = document.querySelector('.qe-it input'); el.disabled = false; el.value = '7'; el.dispatchEvent(new Event('input')); });
      await r.pg.waitForTimeout(900);
      const tt = await text(r.pg);
      ok(tt.includes('內容已變更，請重新試跑') && !tt.includes('確認存檔'), '試跑回來內容已變就丟棄結果、不給存');
      const unl = await r.pg.$$eval('.qe-it input, .qe-it textarea, .qe-it button', (els) => els.every((e) => !e.disabled));
      ok(unl, '試跑結束後解鎖');
      eq(r.st.errors, [], '試跑鎖：沒有錯誤'); await shot(r.pg, 'dry-changed'); await r.ctx.close();
    }
    {
      const r = await openPage(browser, { flag: true, save: () => ({ ok: true, total: Math.round((3000 + 999 + 500) * 1.05), pdfRegen: true, __delay: 800 }) });
      await r.pg.click('button[data-edit="Q-T-001"]'); await r.pg.waitForTimeout(300);
      await (await r.pg.$$('.qe input'))[0].fill('3'); await r.pg.waitForTimeout(80);
      await r.pg.click('.qe-btn:text("先試跑")'); await r.pg.waitForTimeout(300);
      await r.pg.click('.qe-btn:text("確認存檔")'); await r.pg.waitForTimeout(200);
      ok(await r.pg.$$eval('.qe-it input, .qe-it textarea, .qe-it button', (els) => els.length > 0 && els.every((e) => e.disabled)), '存檔中輸入與刪除鈕鎖住');
      await r.pg.waitForTimeout(900);
      ok((await text(r.pg)).includes('已存好'), '存檔延遲後顯示已存好');
      ok(await r.pg.$$eval('.qe-it input, .qe-it textarea, .qe-it button', (els) => els.every((e) => e.disabled)), '存好後輸入維持鎖住');
      eq(r.st.errors, [], '存檔鎖：沒有錯誤'); await r.ctx.close();
    }
    // 沒有登入（session 過期）時沒送出：歸「沒有存」，不是結果不明
    {
      const r = await openPage(browser, { flag: true });
      await r.pg.click('button[data-edit="Q-T-001"]'); await r.pg.waitForTimeout(300);
      await (await r.pg.$$('.qe input'))[0].fill('3'); await r.pg.waitForTimeout(80);
      await r.pg.click('.qe-btn:text("先試跑")'); await r.pg.waitForTimeout(300);
      await r.pg.evaluate(() => { window.__noSession = true; });
      await r.pg.click('.qe-btn:text("確認存檔")'); await r.pg.waitForTimeout(300);
      const tt = await text(r.pg);
      ok(tt.includes('登入已過期') && tt.includes('沒有存') && !tt.includes('結果不明'), '沒 session 歸沒有存');
      eq(r.st.calls.filter((c) => c.action === 'adminCall').length, 1, '沒 session 不送出存檔');
      eq(r.st.errors, [], '沒 session：沒有錯誤'); await r.ctx.close();
    }
    // quote-edit.js 載入失敗：提示並可重試
    {
      const r = await openPage(browser, { flag: true, noEditor: true });
      const tt = await text(r.pg);
      ok(tt.includes('改單功能載入失敗'), '載入失敗有提示');
      ok(!(await r.pg.$('button[data-edit]')), '載入失敗不出改單鈕');
      ok(await r.pg.evaluate(() => !document.querySelector('script[src*="quote-edit"]')), '失敗的 script 已移除，下次可重載');
      await r.ctx.close();
    }
  } finally { await browser.close(); }
  console.log((fail ? 'FAIL' : 'PASS') + ' ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
