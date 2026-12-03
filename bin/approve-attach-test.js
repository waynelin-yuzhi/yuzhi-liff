// approve/index.html 附掛與預覽圖本機測試（假引擎＋假主系統，全部攔截、不連線上、不送出任何核可）
// 用法：node bin/approve-attach-test.js [approve/index.html 路徑] [截圖資料夾]
//   環境變數 PW_CORE＝playwright-core 位置（預設 /tmp/inbox-redraw-test/node_modules/playwright-core）
const path = require('path'), fs = require('fs');
const FILE = process.argv[2] || path.join(__dirname, '..', 'approve', 'index.html');
const SHOTS = process.argv[3] || '';
const SRC = fs.readFileSync(FILE, 'utf8');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGE = 'http://127.0.0.1:8799/approve/index.html';
const GW = 'https://ytlakkxrbookftluulbo.supabase.co/functions/v1/api';
const GAS_RE = /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/;
const H = 'h'.repeat(32);
const A = 'A'.repeat(33), B = 'B'.repeat(33), C = 'C'.repeat(33);
const CORS = { 'access-control-allow-origin': '*' };
const PNG1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const PNG2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const script = (SRC.match(/<script>([\s\S]*?)<\/script>/) || [])[1] || '';
ok(script.indexOf('drive.google.com/thumbnail') < 0 && script.indexOf('lh3.googleusercontent.com') < 0, '頁面不直連 Drive 縮圖網址（私有檔要經主系統帶授權取）');
ok(/&respond=json&lite=1'/.test(script), '片段請求帶 lite=1');
ok(/EXTRAS_FIRST = fetchExtras\(\);[\s\S]*fetch\(GW \+ '\?action=approvalView/.test(script), '片段請求在打引擎之前就發出（平行）');
ok(/btnApprove" disabled/.test(script) && /EXTRAS_OK = true; syncApprove\(\);/.test(script), '核可鈕仍等指紋與附掛片段');
ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(SRC), '沒有 emoji');

function item(o) {
  return Object.assign({ id: 'AP-9001', title: '合成圖渲染結果：測試案', status: '待核可', type: 'generic', from: '系統', ts: '2026-12-03 10:00',
    payload: { text: '案名：測試案\n成功 1 張', previewImages: [{ label: '前 a.png', fileId: A }, { label: '後 a_r.png', fileId: B }], execAction: 'proposalRenderAccept', execArgs: { batchId: 'X' } },
    result: {} }, o || {});
}
function frags(o) {
  return Object.assign({ ok: true, id: 'AP-9001', status: '待核可', fp: 'fp1234', serverVersion: 'v-test',
    fragments: { stage: '', media: '', conv: '', attach: '', calendar: '', previewImages: [{ label: '前 a.png', fileId: A }, { label: '後 a_r.png', fileId: B }] } }, o || {});
}

async function open(browser, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const st = { t0: Date.now(), extras: [], imgs: [], posts: 0, gwDoneAt: 0, errors: [] };
  let extrasCalls = 0;
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = req.url();
    if (u.split('?')[0] === PAGE) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: SRC });
    if (u.split('?')[0] === GW) {
      await sleep(o.gwDelay || 300);
      st.gwDoneAt = Date.now();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify({ ok: true, item: o.item || item() }) });
    }
    if (GAS_RE.test(u)) {
      if (req.method() !== 'GET') { st.posts++; return route.abort('failed'); }
      const q = new URL(u).searchParams;
      if (q.get('img')) {
        const rec = { fid: q.get('img'), w: q.get('w'), at: Date.now() - st.t0 }; st.imgs.push(rec);
        const fn = o.img || (() => ({ delay: 1500, body: { ok: true, src: rec.w === '1600' ? PNG2 : PNG1 } }));
        const r = fn(rec, st.imgs.filter((x) => x.fid === rec.fid && x.w === rec.w).length);
        await sleep(r.delay || 0);
        if (r.abort) return route.abort('failed');
        return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(r.body) });
      }
      extrasCalls++;
      st.extras.push({ at: Date.now() - st.t0, lite: q.get('lite'), sentBeforeGw: !st.gwDoneAt });
      const ex = o.extras ? o.extras(extrasCalls) : { delay: 600, body: frags() };
      await sleep(ex.delay || 0);
      if (ex.abort) return route.abort('failed');
      return route.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(ex.body) });
    }
    return route.abort('blockedbyclient');
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => st.errors.push(String(e)));
  page.on('dialog', (d) => d.dismiss());
  await page.goto(PAGE + '?h=' + H);
  return { ctx, page, st };
}
const disabled = (page) => page.$eval('#btnApprove', (b) => b.disabled);
async function shot(page, name) { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } }

(async () => {
  const { chromium } = require(process.env.PW_CORE || '/tmp/inbox-redraw-test/node_modules/playwright-core');
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  try {
    // 1. 核可鈕等片段（指紋）但不等縮圖；片段請求跟引擎平行；縮圖載完可點開大圖、左右切換、關閉
    {
      const { ctx, page, st } = await open(browser, { gwDelay: 500, extras: () => ({ delay: 1500, body: frags() }) });
      await page.waitForSelector('#btnApprove');
      ok(await disabled(page), '片段還沒回：核可鈕鎖住');
      ok(st.extras.length === 1 && st.extras[0].sentBeforeGw && st.extras[0].lite === '1', '片段請求在引擎回來前就發出、帶 lite=1');
      await page.waitForFunction(() => { var b = document.getElementById('btnApprove'); return !!b && !b.disabled; }, null, { timeout: 5000 });
      const tilesLoading = await page.$$eval('#ph-preview .pbox', (els) => els.map((e) => e.textContent));
      ok(tilesLoading.every((t) => /縮圖載入中/.test(t)), '片段回來、縮圖還在載：核可鈕已可按，預覽格顯示載入中');
      ok((await page.$eval('#fp', (i) => i.value)) === 'fp1234', '指紋已放進表單');
      ok(!(await page.$('#approveHint')), '提示字已拿掉');
      await shot(page, '1-button-ready-thumbs-loading');
      await page.waitForFunction(() => document.querySelectorAll('#ph-preview .pbox img').length === 2, null, { timeout: 8000 });
      ok(st.imgs.filter((x) => x.w === '720').length === 2 && st.imgs.every((x) => x.w === '720'), '卡上只載 720 寬小圖');
      await shot(page, '2-thumbs-loaded');
      await page.tap('#ph-preview [data-pv="0"]');
      await page.waitForSelector('#viewer:not([hidden])');
      ok(/^1／2/.test(await page.textContent('#vwCap')) && /前 a\.png/.test(await page.textContent('#vwCap')), '點第一張開大圖檢視，標示 1／2 與標籤');
      ok(/大圖載入中/.test(await page.textContent('#vwMsg')), '大圖載入中先顯示小圖與提示');
      await page.waitForFunction((p) => document.getElementById('vwImg').src === p, PNG2, { timeout: 5000 });
      ok(st.imgs.some((x) => x.fid === A && x.w === '1600'), '點開才載 1600 寬大圖');
      await shot(page, '3-viewer');
      await page.tap('#vwNext');
      ok(/^2／2/.test(await page.textContent('#vwCap')) && /後 a_r\.png/.test(await page.textContent('#vwCap')), '下一張切到後圖');
      ok(await page.$eval('#vwNext', (b) => b.disabled), '最後一張時下一張鈕停用');
      await page.tap('#vwZoom');
      ok(await page.$eval('#vwStage', (e) => e.classList.contains('zoom')), '放大鈕可切換放大');
      await page.tap('#vwPrev');
      ok(/^1／2/.test(await page.textContent('#vwCap')), '上一張回前圖');
      await page.tap('#vwClose');
      ok(await page.$eval('#viewer', (e) => e.hidden), '關閉鈕關掉檢視');
      await sleep(200);
      ok(page.url().indexOf('h=' + H) > 0, '關閉後還在同一頁');
      await page.tap('#ph-preview [data-pv="1"]');
      await page.waitForSelector('#viewer:not([hidden])');
      ok(/^2／2/.test(await page.textContent('#vwCap')), '直接點後圖開在 2／2');
      await page.goBack();
      await page.waitForSelector('#viewer', { state: 'hidden' });
      ok(page.url().indexOf('h=' + H) > 0, '手機返回鍵只關掉大圖、不離開核可頁');
      ok(st.posts === 0, '沒有送出任何核可');
      ok(!st.errors.length, '沒有腳本錯誤 ' + st.errors.join(' | '));
      await ctx.close();
    }
    // 2. 縮圖失敗：明確顯示失敗與重試，重試成功換成圖；核可鈕不受影響
    {
      const { ctx, page, st } = await open(browser, { img: (r, n) => (r.fid === B && r.w === '720' && n === 1) ? { delay: 200, body: { ok: false, error: 'no_thumb' } } : { delay: 200, body: { ok: true, src: PNG1 } } });
      await page.waitForFunction(() => /縮圖載入失敗/.test((document.querySelector('#ph-preview [data-pv="1"]') || {}).textContent || ''), null, { timeout: 6000 });
      ok(!(await disabled(page)), '縮圖失敗不影響核可鈕');
      ok(!!(await page.$('#ph-preview [data-pv-retry="1"]')), '失敗格有重試鈕');
      await shot(page, '4-thumb-fail');
      await page.tap('#ph-preview [data-pv-retry="1"]');
      ok(await page.$eval('#viewer', (e) => e.hidden), '按重試不會開大圖');
      await page.waitForFunction(() => !!document.querySelector('#ph-preview [data-pv="1"] img'), null, { timeout: 5000 });
      ok(true, '重試成功換成圖');
      ok(!st.errors.length, '沒有腳本錯誤 ' + st.errors.join(' | '));
      await ctx.close();
    }
    // 3. 大圖失敗：檢視裡顯示失敗與重試
    {
      const { ctx, page } = await open(browser, { img: (r, n) => (r.w === '1600' && n === 1) ? { delay: 100, abort: true } : { delay: 100, body: { ok: true, src: r.w === '1600' ? PNG2 : PNG1 } } });
      await page.waitForFunction(() => document.querySelectorAll('#ph-preview .pbox img').length === 2, null, { timeout: 6000 });
      await page.tap('#ph-preview [data-pv="0"]');
      await page.waitForFunction(() => /大圖載入失敗/.test(document.getElementById('vwMsg').textContent), null, { timeout: 5000 });
      ok(!!(await page.$('#vwMsg [data-vw-retry]')), '大圖失敗有重試鈕');
      await page.tap('#vwMsg [data-vw-retry]');
      await page.waitForFunction((p) => document.getElementById('vwImg').src === p, PNG2, { timeout: 5000 });
      ok(true, '大圖重試成功');
      await ctx.close();
    }
    // 4. 片段失敗：明確顯示失敗、核可鈕鎖住、有重試；重試成功才解鎖
    {
      const { ctx, page, st } = await open(browser, { extras: (n) => n === 1 ? { delay: 200, abort: true } : { delay: 200, body: frags() } });
      await page.waitForFunction(() => /附掛項目載入失敗/.test((document.getElementById('ph-attach') || {}).textContent || ''), null, { timeout: 5000 });
      ok(await disabled(page), '片段失敗：核可鈕維持鎖住');
      ok(/沒載到/.test(await page.textContent('#approveHint')), '鈕上提示這裡不能核可');
      ok(/縮圖載入失敗/.test(await page.textContent('#ph-preview')), '預覽格也標成失敗、不當成沒有圖');
      await shot(page, '5-extras-fail');
      await page.tap('[data-extras-retry]');
      await page.waitForFunction(() => { var b = document.getElementById('btnApprove'); return !!b && !b.disabled; }, null, { timeout: 5000 });
      ok(st.extras.length === 2, '重試再打一次片段');
      ok(!/載入失敗/.test(await page.textContent('#ph-attach')), '重試成功後失敗訊息消失');
      await page.waitForFunction(() => document.querySelectorAll('#ph-preview .pbox img').length === 2, null, { timeout: 6000 });
      ok(true, '重試成功後縮圖補載');
      ok(st.posts === 0, '沒有送出任何核可');
      await ctx.close();
    }
    // 5. 附掛圖片（imageFileIds，伺服器內嵌縮圖、在表單裡）：點圖開大圖、勾選不變
    {
      const attach = '<div class="editbox"><input type="hidden" name="imagePresent" value="1"><label><input type="checkbox" name="imageSel" value="' + C + '" checked><span>photo.jpg</span><img src="' + PNG1 + '" alt=""></label></div>';
      const it = item({ title: '客服回覆', payload: { text: '您好', lineReplyTo: 'U' + 'x'.repeat(32), imageFileIds: [C] } });
      const { ctx, page, st } = await open(browser, { item: it, extras: () => ({ delay: 100, body: frags({ fragments: { stage: '', media: '', conv: '', attach: attach, calendar: '', previewImages: [] } }) }) });
      await page.waitForFunction(() => { var b = document.getElementById('btnApprove'); return !!b && !b.disabled; }, null, { timeout: 5000 });
      await page.tap('#ph-attach label img');
      await page.waitForSelector('#viewer:not([hidden])');
      ok(await page.$eval('#ph-attach input[name=imageSel]', (i) => i.checked), '點附掛圖開大圖、不會取消勾選');
      await page.waitForFunction((p) => document.getElementById('vwImg').src === p, PNG2, { timeout: 5000 });
      ok(st.imgs.some((x) => x.fid === C && x.w === '1600'), '附掛圖大圖走同一個逐張載圖');
      await page.tap('#vwClose');
      await page.tap('#ph-attach label span');
      ok(!(await page.$eval('#ph-attach input[name=imageSel]', (i) => i.checked)), '點檔名仍可取消勾選');
      await ctx.close();
    }
    // 6. 主系統還是舊版（不認 lite、回內嵌縮圖）：照用內嵌縮圖、不另外逐張打
    {
      const { ctx, page, st } = await open(browser, { extras: () => ({ delay: 100, body: frags({ fragments: { stage: '', media: '', conv: '', attach: '', calendar: '', previewImages: [{ label: '前 a.png', src: PNG1 }, { label: '後 a_r.png', src: PNG1 }] } }) }) });
      await page.waitForFunction(() => document.querySelectorAll('#ph-preview .pbox img').length === 2, null, { timeout: 5000 });
      await sleep(300);
      ok(st.imgs.length === 0, '舊版主系統：用回傳的內嵌縮圖、不逐張打');
      await ctx.close();
    }
    // 7. 採購單據卡（明細卡）：預覽區藏著時不載縮圖
    {
      const it = item({ title: '採購單據入庫', payload: { text: 'x', previewImages: [{ label: '1. 盆', fileId: A }], onApprove: { action: 'materialReceiptApply', receiptId: 'R1' } } });
      const det = { ok: true, kind: 'materialReceipt', supplier: 'S', date: '2026-12-01', receiptId: 'R1', total: 100, summary: { update: 1, lineSum: 100 }, rows: [], editable: false, ver: 'v1' };
      const { ctx, page, st } = await open(browser, { item: it, extras: () => ({ delay: 100, body: frags({ detail: det, fragments: { stage: '', media: '', conv: '', attach: '', calendar: '', previewImages: [{ label: '1. 盆', fileId: A }] } }) }) });
      await page.waitForFunction(() => { var b = document.getElementById('btnApprove'); return !!b && !b.disabled; }, null, { timeout: 5000 });
      await sleep(400);
      ok(st.imgs.length === 0, '明細卡預覽藏著：不載縮圖');
      await ctx.close();
    }
  } finally { await browser.close(); }
  console.log((fail ? 'FAIL ' : 'PASS ') + pass + ' 過、' + fail + ' 不過');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
