// approve/index.html「點進去要找得到要做的事」本機測試（假引擎＋假主系統，全部攔截、不連線上、不送出任何核可）
// 用法：node bin/approve-findable-test.js [截圖資料夾]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'approve', 'index.html'), 'utf8');
const SHOTS = process.argv[2] || '';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE = 'http://127.0.0.1:8799/approve/index.html';
const GW = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const GAS_RE = /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/;
const H = 'h'.repeat(32);
const GI = 'https://script.google.com/macros/s/AKfycbynzrz0je8qvKDVPboArvJqvl0M6L9Xr0cZL5t0lyo/exec';
const CORS = { 'access-control-allow-origin': '*' };
const SB_KEY = 'sb-ytlakkxrbookftluulbo-auth-token';
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GI0 = 'https://script.google.com/macros/s/AKfycbynzrz0je8qvKDVPboArvJqvl0M6L9Xr0cZL5t0lyo/exec';
const PAY_TEXT = '示範月份 薪資待核發 1 人，另 4 人已核發\n明細：' + GI0 + '?page=payroll\n外站：https://example.com/detail\n按核可＝這批金額你已看過；核發與匯款請在薪資頁自己按';
const item = (o) => Object.assign({ id: 'AP-9301', title: '示範月份 薪資待核發', status: '待核可', type: 'generic', from: '薪資', ts: '2026-12-10 10:04', viewOnly: true,
  payload: { text: PAY_TEXT, toolUrl: GI + '?page=payroll', toolLabel: '開薪資頁', toolSubLabel: '核發與匯款在薪資頁按' }, result: {} }, o || {});
const frags = { ok: true, id: 'AP-9301', status: '待核可', fp: 'fp1234', serverVersion: 'v-test', fragments: { stage: '', media: '', conv: '', attach: '', calendar: '' } };

async function open(browser, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const st = { posts: 0, errors: [], list: 0, reqs: [] };
  if (o.session) await ctx.addInitScript(([k]) => { localStorage.setItem(k, JSON.stringify({ access_token: 'tok', expires_at: Math.floor(Date.now() / 1000) + 3600, user: { email: 'boss@example.com' } })); }, [SB_KEY]);
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = req.url();
    st.reqs.push(u);
    if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SRC });
    if (u.split('?')[0] === GW) {
      const action = new URL(u).searchParams.get('action');
      if (action === 'adminApprovals') { st.list++; return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(o.list || { ok: true, pending: [] }) }); }
      await sleep(150);
      return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, item: o.item || item() }) });
    }
    if (GAS_RE.test(u)) {
      if (req.method() !== 'GET') { st.posts++; return route.abort('failed'); }
      await sleep(200);
      return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(o.frags || frags) });
    }
    return route.abort('blockedbyclient');
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => st.errors.push(String(e)));
  page.on('dialog', (d) => d.dismiss());
  await page.goto(PAGE + '?h=' + H);
  await sleep(o.wait || 900);
  return { ctx, page, st };
}
async function shot(page, name) { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); } }

(async () => {
  ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(SRC), '0-1 沒有 emoji');
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    // 1 系統通知卡（薪資）：內文攤開、連結可點、說清楚按核可代表什麼、工具頁直連
    let { ctx, page, st } = await open(browser, { session: true });
    await shot(page, '1-payroll');
    ok(!st.errors.length, '1-0 沒有腳本錯誤：' + st.errors.join(' | '));
    ok(!(await page.$('textarea[name=text]')), '1-1 系統通知卡不給編輯框');
    const tb = await page.$eval('.textbox', (e) => e.innerText);
    ok(tb.indexOf('核發與匯款請在薪資頁自己按') >= 0, '1-2 整段內文攤開，最後一行看得到');
    ok(JSON.stringify(await page.$$eval('.textbox a.txt-btn', (x) => x.map((a) => a.textContent + '|' + a.getAttribute('href')))) === JSON.stringify(['開啟連結 1|' + GI0 + '?page=payroll']), '1-3 內文裡過了白名單的網址才變成可點的按鈕');
    ok(tb.indexOf('外站：https://example.com/detail') >= 0 && !(await page.$('.textbox a[href*="example.com"]')), '1-3b 沒過白名單的網址照純文字顯示、不可點');
    ok(await page.$eval('input[type=hidden][name=text]', (i) => i.value) === PAY_TEXT, '1-4 表單帶原文不變（核可不會被當成改過字）');
    const means = await page.$eval('.means', (e) => e.innerText);
    ok(means.indexOf('按核可代表你看過了') >= 0 && means.indexOf('不會動到錢或資料') >= 0 && means.indexOf('「開薪資頁」') >= 0, '1-5 核可鈕上方寫明按核可代表什麼：' + means);
    ok((await page.$eval('#btnApprove', (b) => b.getAttribute('data-confirm'))).indexOf('按核可代表你看過了') >= 0, '1-6 確認視窗同一句');
    const tool = await page.$eval('a.btn-tune[target=_blank]', (a) => [a.textContent, a.getAttribute('href')]);
    ok(/^開薪資頁/.test(tool[0]) && /^https:\/\/script\.google\.com\/a\/macros\/example\.com\/s\/AKfycbynzrz0je8qvKDVPboArvJqvl0M6L9Xr0cZL5t0lyo\/exec\?page=payroll&authuser=boss%40example\.com$/.test(tool[1]), '1-7 工具鈕直連工具頁、指定公司帳號、不帶核可通行碼：' + JSON.stringify(tool));
    ok(!(await page.$('button[name=decision][value=tool]')), '1-8 不再經舊系統轉場頁');
    ok(st.posts === 0, '1-9 沒有送出任何表單');
    await ctx.close();

    // 2 沒登入資料時：工具鈕照樣直連（不補帳號）
    ({ ctx, page, st } = await open(browser));
    ok(await page.$eval('a.btn-tune[target=_blank]', (a) => a.getAttribute('href')) === GI + '?page=payroll', '2-1 沒有登入資料時用原網址');
    await ctx.close();

    // 3 有核可即執行動作的系統卡（對帳）：不寫「不會動到錢」
    ({ ctx, page, st } = await open(browser, { item: item({ payload: { text: '本輪入帳 1 筆', execAction: 'bankSettle', execArgs: { choices: [{ key: 'k1', date: '2026-12-21', amount: 2625, candidates: [{ label: '示範分店 A', arIds: ['AR-1'] }] }] } } }) }));
    ok(!(await page.$('.means')), '3-1 有執行動作的卡不寫「只代表看過」');
    ok(!!(await page.$('#chbox')), '3-2 對帳選項照舊');
    await ctx.close();

    // 3b 沒收件人、也沒工具頁或執行動作的一般稿：照舊給文字框（不是系統通知卡）
    ({ ctx, page, st } = await open(browser, { item: item({ from: '投稿方', payload: { text: '一般內部稿\n第二行' } }) }));
    ok(!!(await page.$('textarea[name=text]')), '3b-1 一般稿照舊可改：投稿方送來沒收件人的稿不可被當成系統通知卡');
    ok(await page.$eval('textarea[name=text]', (t) => t.value) === '一般內部稿\n第二行', '3b-2 文字框帶原文');
    ok(!(await page.$('input[type=hidden][name=text]')), '3b-3 不是用隱藏欄位送原文');
    const m3b = (await page.$eval('.means', (e) => e.innerText).catch(() => '')) || '';
    ok(m3b.indexOf('不會動到錢或資料') < 0 && m3b.indexOf('按核可代表你看過了') < 0, '3b-4 一般稿不可寫「不會動到錢或資料」：投稿方核可後會去發佈或寄出：' + m3b);
    ok(m3b.indexOf('核可後會通知投稿方照這個版本去做後續') >= 0, '3b-5 一般稿照實寫核可後會發生什麼：' + m3b);
    const c3b = await page.$eval('#btnApprove', (b) => b.getAttribute('data-confirm'));
    ok(c3b.indexOf('不會動到錢或資料') < 0 && c3b.indexOf('通知投稿方') >= 0, '3b-6 確認視窗同樣照實寫：' + c3b);
    await ctx.close();
    // 3c 只有執行動作、沒有工具頁的系統卡：攤開不給編輯
    ({ ctx, page, st } = await open(browser, { item: item({ payload: { text: '本輪入帳 1 筆', execAction: 'bankSettle', execArgs: { choices: [] } } }) }));
    ok(!(await page.$('textarea[name=text]')) && !!(await page.$('input[type=hidden][name=text]')), '3c-1 有執行動作的系統卡攤開、不給編輯框');
    await ctx.close();

    // 4 客服稿：照舊可編輯；收件匣連結在按的當下才算時間
    const LINE_U = 'U' + 'ab12'.repeat(8);
    ({ ctx, page, st } = await open(browser, { item: item({ type: 'copy', payload: { text: '您好', lineReplyTo: LINE_U } }) }));
    ok(!!(await page.$('textarea[name=text]')), '4-1 客服稿照舊可改');
    ok(!(await page.$('.means')), '4-2 客服稿不加系統卡說明');
    const t1 = await page.evaluate(() => Date.now());
    await sleep(300);
    const href = await page.evaluate(() => { const a = document.querySelector('a.js-inbox'); a.addEventListener('click', (e) => e.preventDefault()); a.click(); return a.getAttribute('href'); });
    const tq = Number(new URL(href).searchParams.get('t'));
    ok(tq > t1 && new URL(href).searchParams.get('cid') === LINE_U, '4-3 收件匣連結的時間是按下去那一刻：' + href);
    await ctx.close();

    // 5 剪片卡的工具鈕照舊走表單（要先存修改），但連結要是公司的頁
    ({ ctx, page, st } = await open(browser, { item: item({ type: 'reels', payload: { caption: 'x', toolUrl: 'https://waynelin-yuzhi.github.io/yuzhi-liff/admin/proposals/', toolLabel: '開排刀台' } }) }));
    ok(!!(await page.$('button[name=decision][value=tool]')), '5-1 剪片卡工具鈕照舊');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { item: item({ type: 'reels', payload: { caption: 'x', toolUrl: 'https://waynelin-yuzhi.github.io/yuzhi-liff/previews/cover-studio.html?v=' + encodeURIComponent('https://evil.example.com/v.mp4') } }) }));
    ok(!(await page.$('button[name=decision][value=tool]')), '5-2 剪片卡的連結是會載入外部檔案的預覽頁：不畫工具鈕');
    ok((await page.$eval('#toolBlocked', (e) => e.innerText).catch(() => '')).indexOf('不是公司的頁面，已經擋下') >= 0, '5-3 改寫一句白話');
    await ctx.close();
    // 5-4 起：剪片送審卡掛封面工作台（文件規定的通用頁，影片在公司的影片儲存）照舊開得了
    const COVER = 'https://waynelin-yuzhi.github.io/yuzhi-liff/previews/cover-studio.html?v=' + encodeURIComponent('https://ytlakkxrbookftluulbo.supabase.co/storage/v1/object/public/reels-publish/demo-v3.mp4');
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ from: '剪輯師', payload: { text: 'G3 風格', toolUrl: COVER, toolLabel: '開封面工作台', toolSubLabel: '換封面那格畫面（存起來，件留在待核可）' } }) }));
    const cs = await page.$eval('a.btn-tune[target=_blank]', (a) => [a.innerText, a.getAttribute('href')]).catch(() => ['', '']);
    ok(/^開封面工作台/.test(cs[0]) && cs[1] === COVER && !(await page.$('#toolBlocked')) && !(await page.$('button[name=decision][value=tool]')), '5-4 一般送審卡：直接開封面工作台、不經轉場頁：' + JSON.stringify(cs));
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { item: item({ type: 'reels', payload: { caption: 'x', toolUrl: COVER } }) }));
    ok(/^開處理頁/.test(await page.$eval('button[name=decision][value=tool]', (b) => b.innerText).catch(() => '')) && !(await page.$('#toolBlocked')), '5-5 發佈卡：照舊走表單（先存修改），沒帶按鈕字寫「開處理頁」不寫排刀台');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { item: item({ type: 'reels', payload: { caption: 'x', toolUrl: 'https://waynelin-yuzhi.github.io/yuzhi-liff/reels-tuner.html', toolLabel: '開排刀台' } }) }));
    ok(!(await page.$('button[name=decision][value=tool]')) && !!(await page.$('#toolBlocked')), '5-6 沒點名的剪片工具頁照舊擋下');
    await ctx.close();

    // 8 系統卡的工具連結沒過白名單：不畫任何工具鈕（舊系統會把通行碼接在後面轉過去），改寫一句白話
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ payload: { text: 'x', toolUrl: 'https://evil.example.com/', toolLabel: '開薪資頁', execAction: 'demoAction' } }) }));
    ok(!(await page.$('button[name=decision][value=tool]')) && !(await page.$('a.btn-tune[target=_blank]')), '8-1 別人的網址：不畫工具鈕');
    ok((await page.$eval('#toolBlocked', (e) => e.innerText).catch(() => '')) === '這張卡附的連結不是公司的頁面，已經擋下。', '8-2 白話說明');
    ok(!(await page.evaluate(() => document.body.innerText.indexOf('開薪資頁') >= 0)), '8-3 投稿方寫的按鈕字不出現');
    await ctx.close();
    for (const [u, m] of [['https://waynelin-yuzhi.github.io/yuzhi-liff/pdf-view.html?pdf=' + encodeURIComponent('https://evil.example.com/x.pdf'), '8-4 預覽頁指外部'], [GI + '?page=approve&next=' + encodeURIComponent('https://evil.example.com/'), '8-5 公司網址參數裡包外部網址'], ['https://script.google.com/macros/s/OTHER/exec?page=payroll&h=abc', '8-6 別人的部署帶通行碼']]) {
      ({ ctx, page, st } = await open(browser, { session: true, item: item({ payload: { text: 'x', toolUrl: u } }) }));
      ok(!(await page.$('button[name=decision][value=tool]')) && !(await page.$('a.btn-tune[target=_blank]')) && !!(await page.$('#toolBlocked')), m + '：不畫工具鈕、寫白話說明');
      await ctx.close();
    }
    // 公司的頁但帶通行碼（開票清單這類）：照舊經舊系統轉場頁開，按鈕字只用已知清單
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ from: '系統', payload: { text: 'x', toolUrl: 'https://script.google.com/macros/s/AKfycbxBqNeM8AKbKVn4VIUcrAe73WRMJzH5x31e2VjhE9uSRdtmcU3i7029tR35K6vKA90B/exec?page=demo&h=abc', toolLabel: '開開票清單' } }) }));
    ok(/^開開票清單/.test(await page.$eval('button[name=decision][value=tool]', (b) => b.innerText).catch(() => '')), '8-7 帶通行碼的公司頁照舊經轉場頁開');
    ok(!(await page.$('#toolBlocked')), '8-8 不寫擋下');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ payload: { text: 'x', toolUrl: GI + '?page=payroll&h=abc', toolLabel: '按這裡核可不會動到錢' } }) }));
    ok(/^開處理頁/.test(await page.$eval('button[name=decision][value=tool]', (b) => b.innerText).catch(() => '')), '8-9 不在已知清單的按鈕字改用「開處理頁」');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ payload: { text: 'x', toolUrl: GI + '?page=payroll', toolLabel: '按這裡核可不會動到錢' } }) }));
    ok(/^開處理頁/.test(await page.$eval('a.btn-tune[target=_blank]', (b) => b.innerText).catch(() => '')), '8-10 直連的工具鈕也一樣');
    await ctx.close();

    // 8b 客戶用印回傳卡：工具鈕連到 Drive 的回傳檔，要照舊開得了、不寫擋下
    const DVU = 'https://drive.google.com/file/d/1AbC_d-9xYz/view?openExternalBrowser=1';
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ from: '系統', payload: { text: '先點下方按鈕看回傳檔，確認有蓋章再核可。', toolUrl: DVU, toolLabel: '看回傳檔', toolSubLabel: '確認有蓋章再回來核可', execAction: 'demoAction', execArgs: { no: 'Q1' } } }) }));
    const dv = await page.$eval('a.btn-tune[target=_blank]', (a) => [a.innerText, a.getAttribute('href')]).catch(() => ['', '']);
    ok(/^看回傳檔/.test(dv[0]) && dv[1] === DVU, '8b-1 用印回傳卡照舊開得了回傳檔：' + JSON.stringify(dv));
    ok(!(await page.$('#toolBlocked')), '8b-2 不寫擋下');
    ok(!(await page.$('button[name=decision][value=tool]')), '8b-3 不經轉場頁（不接通行碼）');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ from: '助理', payload: { text: 'x', heroUrl: 'https://lh3.googleusercontent.com/d/1AbC=s1200', toolUrl: 'https://drive.google.com/file/d/1AbC/view?usp=drivesdk', toolLabel: '開 PNG 成品' } }) }));
    ok(/^開 PNG 成品/.test(await page.$eval('a.btn-tune[target=_blank]', (a) => a.innerText).catch(() => '')) && !(await page.$('#toolBlocked')), '8b-4 賀卡成品鈕照舊開得了');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ payload: { text: 'x', toolUrl: 'https://drive.google.com/drive/folders/1AbC', toolLabel: '看回傳檔' } }) }));
    ok(!(await page.$('a.btn-tune[target=_blank]')) && !!(await page.$('#toolBlocked')), '8b-5 Drive 的資料夾不收');
    await ctx.close();

    // 8c 行事曆格式巡檢卡：「開 Google 日曆」直接開日曆首頁，不經轉場頁、不接通行碼、不寫擋下
    const CALU = 'https://calendar.google.com/calendar/r';
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ from: '總管', payload: { text: '要你自己裁示的那幾筆', toolUrl: CALU, toolLabel: '開 Google 日曆', toolSubLabel: '要你自己裁示的那幾筆在這裡改', execAction: 'demoAction', execArgs: { token: 'x' } } }) }));
    const cv = await page.$eval('a.btn-tune[target=_blank]', (a) => [a.innerText, a.getAttribute('href')]).catch(() => ['', '']);
    ok(/^開 Google 日曆/.test(cv[0]) && cv[1] === CALU, '8c-1 巡檢卡照舊開得了日曆：' + JSON.stringify(cv));
    ok(!(await page.$('#toolBlocked')) && !(await page.$('button[name=decision][value=tool]')), '8c-2 不寫擋下、不經轉場頁');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { session: true, item: item({ from: '總管', payload: { text: 'x', toolUrl: CALU + '?h=abc', toolLabel: '開 Google 日曆' } }) }));
    ok(!(await page.$('a.btn-tune[target=_blank]')) && !(await page.$('button[name=decision][value=tool]')) && !!(await page.$('#toolBlocked')), '8c-3 日曆網址多帶參數就擋下');
    await ctx.close();

    // 5c 已決定的卡、單據卡的原始文字：同樣只有過了白名單的網址變按鈕
    for (const [o, m] of [[{ status: '已核可', decidedAt: '2026-12-24 09:00' }, '5c-1 已決定的卡'], [{ payload: { text: PAY_TEXT, onApprove: { action: 'materialReceiptApply', receiptId: 'R-1' } } }, '5c-2 單據卡原始文字']]) {
      ({ ctx, page, st } = await open(browser, { session: true, item: item(o) }));
      const bs = await page.$$eval('.textbox a.txt-btn', (x) => x.map((a) => a.getAttribute('href')));
      const tx = await page.$$eval('.textbox', (x) => x.map((e) => e.textContent).join('\n'));
      ok(JSON.stringify(bs) === JSON.stringify([GI0 + '?page=payroll']) && tx.indexOf('https://example.com/detail') >= 0, m + '：只有公司的頁變按鈕、外站照純文字：' + JSON.stringify(bs));
      await ctx.close();
    }

    // 6 下一張待核可：跳過打不開的卡與測試件
    const go = (id) => 'https://script.google.com/macros/s/X/exec?page=go&id=' + id;
    ({ ctx, page, st } = await open(browser, { session: true, wait: 1500, item: item({ status: '已核可', decidedAt: '2026-12-24 09:00' }), list: { ok: true, pending: [
      { id: 'AP-9310', status: '待核可', title: '沒建完', goUrl: go('AP-9310'), health: { kind: 'ghost' } },
      { id: 'AP-9309', status: '待核可', title: '測試', goUrl: go('AP-9309'), health: { kind: 'test' } },
      { id: 'AP-9308', status: '待核可', title: '正常', goUrl: go('AP-9308'), health: { kind: 'wait' } }] } }));
    const nx = await page.$eval('a.js-next', (a) => [a.innerText, a.getAttribute('href')]);
    ok(/id=AP-9308/.test(nx[1]) && nx[0].indexOf('AP-9308') >= 0 && nx[0].indexOf('後面還有') < 0, '6-1 下一張指到正常的卡：' + JSON.stringify(nx));
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { session: true, wait: 1500, item: item({ status: '已核可' }), list: { ok: true, pending: [{ id: 'AP-9310', status: '待核可', title: '沒建完', goUrl: go('AP-9310'), health: { kind: 'ghost' } }] } }));
    ok((await page.$eval('a.js-next', (a) => a.innerText)).indexOf('待核可都處理完了') >= 0, '6-2 只剩打不開的卡時說處理完了');
    await ctx.close();

    // 7 「只代表看過」明確符合才給；工具連結沒過白名單不給直達、不帶信箱
    const viewOnlyNo = async (o, m) => {
      ({ ctx, page, st } = await open(browser, Object.assign({ session: true }, o)));
      const mt = (await page.$eval('.means', (e) => e.innerText).catch(() => '')) || '';
      const cf = (await page.$eval('#btnApprove', (b) => b.getAttribute('data-confirm')).catch(() => '')) || '';
      ok(mt.indexOf('不會動到錢或資料') < 0 && cf.indexOf('不會動到錢或資料') < 0, m + '：' + mt);
      const r = { page, ctx };
      return r;
    };
    let r7 = await viewOnlyNo({ item: item({ payload: { text: 'x', toolUrl: 'https://script.google.com/macros/s/OTHER/exec?page=payroll', toolLabel: '開薪資頁' } }) }, '7-1 別人的部署：不寫只代表看過');
    ok(!(await r7.page.$('a.btn-tune[target=_blank]')), '7-2 別人的部署：不給直達連結');
    ok(!(await r7.page.evaluate(() => Array.prototype.some.call(document.querySelectorAll('a'), (a) => /authuser=/.test(a.href) && /OTHER/.test(a.href)))), '7-3 沒過白名單不帶信箱轉址');
    await r7.ctx.close();
    for (const [u, m] of [[GI + '?page=x&H=abc', '7-4 大寫通行碼'], [GI + '?page=x#t=abc', '7-5 井號後通行碼'], ['https://liff.line.me/1234567890-Other/x.html', '7-6 別的 LIFF'], ['https://waynelin-yuzhi.github.io/other/x.html', '7-7 本站以外的路徑'], ['https://user:pw@waynelin-yuzhi.github.io/yuzhi-liff/x.html', '7-8 帶帳密']]) {
      r7 = await viewOnlyNo({ item: item({ payload: { text: 'x', toolUrl: u } }) }, m + '：不寫只代表看過');
      ok(!(await r7.page.$('a.btn-tune[target=_blank]')), m + '：不給直達連結');
      await r7.ctx.close();
    }
    r7 = await viewOnlyNo({ item: item({ payload: { text: 'x', toolUrl: GI + '?page=payroll', calendar: { title: '記行事曆' } } }) }, '7-9 有不在純顯示清單的欄位（行事曆）：不寫只代表看過');
    await r7.ctx.close();
    r7 = await viewOnlyNo({ item: item({ payload: { text: 'x', toolUrl: GI + '?page=payroll', onApprove: { action: 'demoAction' } } }) }, '7-10 有核可後動作：不寫只代表看過');
    await r7.ctx.close();
    r7 = await viewOnlyNo({ item: item({ from: '投稿方', payload: { text: 'x', onApprove: { action: 'demoAction' } } }) }, '7-11 一般稿帶核可後動作：也不寫');
    ok(((await r7.page.$eval('.means', (e) => e.innerText).catch(() => '')) || '') === '', '7-12 一般稿帶核可後動作：不套「通知投稿方」那句');
    await r7.ctx.close();
    // 附掛區有表單欄位：載入後拿掉「只代表看過」
    ({ ctx, page, st } = await open(browser, { session: true, wait: 1200, frags: Object.assign({}, frags, { fragments: { stage: '', media: '', conv: '', attach: '<label><input type="checkbox" name="pick" value="1"> 一起處理</label>', calendar: '' } }) }));
    ok(!(await page.$('.means')), '7-13 附掛區有勾選欄位：拿掉只代表看過');
    ok((await page.$eval('#btnApprove', (b) => b.getAttribute('data-confirm'))).indexOf('不會動到錢或資料') < 0, '7-14 確認視窗也拿掉');
    await ctx.close();
    // 10 「只代表看過」還要新平台標明是系統自己投的卡；人或 AI 助理投的卡照實寫會通知投稿方
    for (const [o, m] of [[{ from: '總管', viewOnly: undefined }, '10-1 助理投、帶工具頁'], [{ from: '薪資', viewOnly: undefined }, '10-2 新平台沒標明']]) {
      ({ ctx, page, st } = await open(browser, { session: true, item: item(Object.assign({ payload: { text: 'x', toolUrl: GI + '?page=payroll', toolLabel: '開薪資頁' } }, o)) }));
      const mt = (await page.$eval('.means', (e) => e.innerText).catch(() => '')) || '';
      const cf = (await page.$eval('#btnApprove', (b) => b.getAttribute('data-confirm')).catch(() => '')) || '';
      ok(mt.indexOf('不會動到錢或資料') < 0 && mt.indexOf('核可後會通知投稿方照這個版本去做後續') >= 0, m + '：照實寫會通知投稿方：' + mt);
      ok(cf.indexOf('不會動到錢或資料') < 0 && cf.indexOf('通知投稿方') >= 0, m + '：確認視窗同一句');
      ok(!!(await page.$('a.btn-tune[target=_blank]')), m + '：工具鈕照舊');
      await ctx.close();
    }

    // 9 排班審核頁：過了白名單才跳轉，沒過不跳並講白話
    const rv = (u) => item({ from: '員工排班', payload: { text: 'x', reviewUrl: u, reviewLabel: '看月曆審核' } });
    for (const [u, m] of [['https://script.google.com/macros/s/OTHER/exec?page=evil', '9-1 別人的舊系統部署'], ['https://evil.example.com/schedule.html', '9-2 別人的網址'], ['https://liff.line.me/1234567890-Other/schedule.html', '9-3 別的 LIFF'], ['https://waynelin-yuzhi.github.io/yuzhi-liff/pdf-view.html?src=' + encodeURIComponent('https://evil.example.com/x'), '9-4 本站的預覽頁'], ['https://waynelin-yuzhi.github.io/yuzhi-liff/staff/schedule.html?next=' + encodeURIComponent('https://evil.example.com/'), '9-5 排班頁參數包外部網址']]) {
      ({ ctx, page, st } = await open(browser, { item: rv(u) }));
      const host = new URL(u).host;
      ok(!st.reqs.some((x) => new URL(x).host === host && x.indexOf('evil') >= 0) && page.url().indexOf(PAGE) === 0, m + '：沒有跳轉');
      ok((await page.$eval('#reviewBlocked', (e) => e.innerText).catch(() => '')).indexOf('不是公司的排班頁，已經擋下') >= 0, m + '：白話說明');
      await ctx.close();
    }
    ({ ctx, page, st } = await open(browser, { item: rv('https://waynelin-yuzhi.github.io/yuzhi-liff/staff/schedule.html?ym=2026-12&emp=E1') }));
    ok(st.reqs.some((x) => x.indexOf('https://waynelin-yuzhi.github.io/yuzhi-liff/staff/schedule.html?ym=2026-12') === 0), '9-6 本站的排班頁照舊自動跳轉');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { item: rv('https://liff.line.me/2010719321-ArHcF3Kx/schedule.html?ym=2026-12&emp=E1') }));
    ok(await page.$eval('a.btn-home', (a) => a.getAttribute('href')).catch(() => '') === 'https://liff.line.me/2010719321-ArHcF3Kx/schedule.html?ym=2026-12&emp=E1', '9-7 員工 LIFF 的排班頁照舊給按鈕');
    ok(!(await page.$('#reviewBlocked')), '9-8 不寫擋下');
    await ctx.close();
    ({ ctx, page, st } = await open(browser, { item: rv('https://waynelin-yuzhi.github.io/yuzhi-liff/staff/schedule.html?ym=2026-12&dev=1&devToken=X1') }));
    ok(!st.reqs.some((x) => /devToken=X1/.test(x)) && page.url().indexOf(PAGE) === 0, '9-9 排班頁帶換身分參數：沒有跳轉');
    ok(!!(await page.$('#reviewBlocked')), '9-10 排班頁帶換身分參數：寫擋下');
    await ctx.close();
  } finally { await browser.close(); }
  console.log((fail ? 'FAIL' : 'OK') + '  pass=' + pass + ' fail=' + fail);
  process.exit(fail ? 1 : 0);
})();
